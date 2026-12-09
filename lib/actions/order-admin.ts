"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  invoices,
  orderMessages,
  orders,
  payments,
  products,
  profiles,
  quotations,
  type ChatAttachment,
  type OrderStatusEntry,
} from "@/lib/db/schema";
import { updateOrderStatusSchema } from "@/lib/validators/orders";
import { requireAdmin } from "@/lib/auth/server";
import { cleanupOrderMediaAndMetrics, sanitizeAttachments } from "@/lib/chat-media";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import { formatDate } from "@/lib/utils";
import { getCustomerOrderStatusLabel } from "@/components/admin/types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRODUCTION_AND_LATER_STATUSES = new Set([
  "In Production",
  "Quality Check",
  "Ready for Shipping",
  "Shipped",
  "Delivered",
  "Completed",
]);

/**
 * Atomically claims `stockDeducted = true` on an order and deducts inventory once,
 * preventing TOCTOU double-deductions or skipped deductions on COD/upfront approvals.
 */
async function deductOrderStockOnce(orderId: string, itemsSnapshot: unknown): Promise<void> {
  const [claimed] = await db
    .update(orders)
    .set({ stockDeducted: true, updatedAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.stockDeducted, false)))
    .returning({ id: orders.id });

  if (!claimed || !Array.isArray(itemsSnapshot)) return;

  const stockUpdates = (itemsSnapshot as any[])
    .filter(
      (item) =>
        item.productId && item.productId !== "custom" && !item.isCustom && item.quantity
    )
    .map((item) =>
      db
        .update(products)
        .set({
          stock: sql`GREATEST(0, ${products.stock} - ${item.quantity})`,
          updatedAt: new Date(),
        })
        .where(eq(products.id, item.productId))
    );

  if (stockUpdates.length > 0) {
    await Promise.all(stockUpdates);
  }
}

const DEFAULT_STATUS_NOTE_REGEX = /^status updated by admin console\.?$/i;

function sanitizeCustomAdminNote(note: string | undefined | null): string {
  const trimmed = (note || "").trim();
  if (!trimmed || DEFAULT_STATUS_NOTE_REGEX.test(trimmed)) return "";
  return trimmed;
}

function buildStageUpdateChatBody(params: {
  orderId: string;
  nextStatus: string;
  stageChanged: boolean;
  customNote?: string;
  estimatedDelivery?: string;
  carrier?: string;
  trackingNumber?: string;
}): string {
  const lines: string[] = [];

  if (params.stageChanged) {
    if (params.nextStatus === "Cancelled") {
      lines.push(`Order update: Your order ${params.orderId} has been cancelled.`);
    } else {
      lines.push(
        `Order update: Your order ${params.orderId} is now ${getCustomerOrderStatusLabel(params.nextStatus)}.`
      );
    }
  } else {
    lines.push(`Miximize Marketing shared new photos for your order ${params.orderId}.`);
  }

  const cleanNote = sanitizeCustomAdminNote(params.customNote);
  if (cleanNote) {
    lines.push(cleanNote);
  }

  const cleanDelivery = (params.estimatedDelivery || "").trim();
  const cleanCarrier = (params.carrier || "").trim();
  const cleanTracking = (params.trackingNumber || "").trim();

  if (cleanDelivery) {
    lines.push(`Estimated Delivery: ${formatDate(cleanDelivery)}`);
  }
  if (cleanCarrier) {
    lines.push(`Courier: ${cleanCarrier}`);
  }
  if (cleanTracking) {
    lines.push(`Tracking Number: ${cleanTracking}`);
  }

  return lines.join("\n").slice(0, 2000);
}

/**
 * Retries sending an order status notification chat message if the initial notification failed.
 */
export async function retryOrderNotificationAction(input: {
  orderId: string;
  body: string;
  attachments?: ChatAttachment[];
}) {
  try {
    const actor = await requireAdmin();
    const orderId = (input.orderId || "").trim();
    const body = (input.body || "").trim().slice(0, 2000);
    const attachments = sanitizeAttachments(input.attachments, 5);

    if (!orderId || (!body && attachments.length === 0)) {
      return { success: false, error: "Invalid notification payload." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      columns: { id: true },
    });
    if (!order) {
      return { success: false, error: "Order not found." };
    }

    const [created] = await db
      .insert(orderMessages)
      .values({
        orderId,
        senderProfileId: actor.id,
        senderRole: "admin",
        body,
        attachments,
      })
      .returning();

    if (!created) {
      return { success: false, error: "Failed to create customer notification message." };
    }

    await publishChatMessage({
      kind: "order",
      entityId: orderId,
      message: created,
    });

    return { success: true, chatMessage: created };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to retry customer notification.",
    };
  }
}

/**
 * Admin updates order status along the 8-stage pipeline, optionally attaching photos
 * and automatically notifying the buyer in the Order Chat thread.
 */
export async function updateOrderStatusAction(data: {
  orderId: string;
  status: any;
  note?: string;
  customNote?: string;
  carrier?: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
  attachments?: ChatAttachment[];
}) {
  const parsed = updateOrderStatusSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const actor = await requireAdmin();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, parsed.data.orderId),
      with: { payments: true },
    });
    if (!order) return { success: false, error: "Order not found." };

    if (PRODUCTION_AND_LATER_STATUSES.has(parsed.data.status)) {
      const hasConfirmedPayment = (order.payments || []).some((p) => p.status === "Confirmed");
      const alreadyPassedPaymentConfirmed =
        order.status === "Payment Confirmed" ||
        PRODUCTION_AND_LATER_STATUSES.has(order.status) ||
        (order.history || []).some((h) => h.status === "Payment Confirmed");

      if (!hasConfirmedPayment && !alreadyPassedPaymentConfirmed) {
        return {
          success: false,
          error: `Payment must be confirmed (or COD order approved) before updating status to ${parsed.data.status}.`,
        };
      }
    }

    const now = new Date();
    const cleanAttachments = sanitizeAttachments(parsed.data.attachments, 5);
    const stageChanged = parsed.data.status !== order.status;
    const hasPhotos = cleanAttachments.length > 0;
    const shouldNotify = stageChanged || hasPhotos;

    const cleanCustomNote = sanitizeCustomAdminNote(
      parsed.data.customNote !== undefined ? parsed.data.customNote : parsed.data.note
    );
    const cleanCarrier = (parsed.data.carrier || "").trim();
    const cleanTracking = (parsed.data.trackingNumber || "").trim();
    const cleanEstimatedDelivery = (parsed.data.estimatedDelivery || "").trim();

    const baseTimelineNote =
      cleanCustomNote ||
      (stageChanged
        ? `Order stage updated to ${getCustomerOrderStatusLabel(parsed.data.status)}.`
        : hasPhotos
        ? `Shared ${cleanAttachments.length} photo${cleanAttachments.length === 1 ? "" : "s"}.`
        : parsed.data.note?.trim() || `Order details updated.`);

    const timelineLines: string[] = [baseTimelineNote];
    if (cleanEstimatedDelivery) {
      timelineLines.push(`Estimated Delivery: ${formatDate(cleanEstimatedDelivery)}`);
    }
    if (cleanCarrier) {
      timelineLines.push(`Courier: ${cleanCarrier}`);
    }
    if (cleanTracking) {
      timelineLines.push(`Tracking Number: ${cleanTracking}`);
    }
    const timelineNote = timelineLines.join("\n");

    const newTimelineEntry: OrderStatusEntry = {
      status: parsed.data.status,
      note: timelineNote,
      createdAt: now.toISOString(),
      actorId: actor.id,
      ...(cleanAttachments.length > 0 ? { attachments: cleanAttachments } : {}),
    };

    const nextHistory: OrderStatusEntry[] = [...(order.history || []), newTimelineEntry];

    const deliveryUpdate =
      parsed.data.estimatedDelivery !== undefined
        ? { estimatedDelivery: cleanEstimatedDelivery || null }
        : {};

    const chatBody = shouldNotify
      ? buildStageUpdateChatBody({
          orderId: order.id,
          nextStatus: parsed.data.status,
          stageChanged,
          customNote: cleanCustomNote,
          estimatedDelivery: cleanEstimatedDelivery,
          carrier: cleanCarrier,
          trackingNumber: cleanTracking,
        })
      : "";

    let declinedQuotation: typeof quotations.$inferSelect | null = null;
    let createdMessage: typeof orderMessages.$inferSelect | null = null;
    let notificationFailed = false;
    const isTerminal =
      parsed.data.status === "Completed" || parsed.data.status === "Cancelled";

    if (parsed.data.status === "Cancelled") {
      const quoteLookupIds = Array.from(
        new Set([order.quotationId, order.id].filter((id): id is string => Boolean(id)))
      );
      const linkedQuote =
        quoteLookupIds.length > 0
          ? await db.query.quotations.findFirst({
              where:
                quoteLookupIds.length === 1
                  ? eq(quotations.id, quoteLookupIds[0])
                  : or(eq(quotations.id, quoteLookupIds[0]), eq(quotations.id, quoteLookupIds[1])),
            })
          : null;

      const shouldDeclineQuote = Boolean(linkedQuote && linkedQuote.status !== "Declined");
      const declinedBy = actor.fullName || actor.email || actor.id;
      const declineReason = cleanCustomNote || "Order cancelled.";

      if (shouldDeclineQuote && linkedQuote) {
        const [, declinedQuoteRows] = await db.batch([
          db
            .update(orders)
            .set({
              status: parsed.data.status,
              history: nextHistory,
              ...deliveryUpdate,
              updatedAt: now,
            })
            .where(eq(orders.id, parsed.data.orderId)),
          db
            .update(quotations)
            .set({
              status: "Declined",
              declinedAt: now,
              declinedBy,
              declineReason,
              updatedAt: now,
            })
            .where(and(eq(quotations.id, linkedQuote.id), ne(quotations.status, "Declined")))
            .returning(),
        ]);
        declinedQuotation = declinedQuoteRows?.[0] ?? null;
      } else {
        await db
          .update(orders)
          .set({
            status: parsed.data.status,
            history: nextHistory,
            ...deliveryUpdate,
            updatedAt: now,
          })
          .where(eq(orders.id, parsed.data.orderId));
      }
    } else if (!isTerminal && shouldNotify) {
      // Atomic batch: update order stage + timeline entry AND post buyer Order Chat message
      const [, insertedMessages] = await db.batch([
        db
          .update(orders)
          .set({
            status: parsed.data.status,
            history: nextHistory,
            ...deliveryUpdate,
            ...(parsed.data.status === "In Production" && !order.productionAuthorizedBy
              ? { productionAuthorizedBy: actor.id, productionAuthorizedAt: now }
              : {}),
            updatedAt: now,
          })
          .where(eq(orders.id, parsed.data.orderId)),
        db
          .insert(orderMessages)
          .values({
            orderId: order.id,
            senderProfileId: actor.id,
            senderRole: "admin",
            body: chatBody,
            attachments: cleanAttachments,
          })
          .returning(),
      ]);
      createdMessage = insertedMessages?.[0] ?? null;
      if (!createdMessage) {
        notificationFailed = true;
      }
    } else {
      await db
        .update(orders)
        .set({
          status: parsed.data.status,
          history: nextHistory,
          ...deliveryUpdate,
          ...(parsed.data.status === "In Production" && !order.productionAuthorizedBy
            ? { productionAuthorizedBy: actor.id, productionAuthorizedAt: now }
            : {}),
          updatedAt: now,
        })
        .where(eq(orders.id, parsed.data.orderId));
    }

    if (isTerminal) {
      await cleanupOrderMediaAndMetrics(order.id, parsed.data.status as "Completed" | "Cancelled", order.status, order);

      if (order.customerId) {
        await db
          .update(profiles)
          .set({ accessRevokedAt: new Date(), updatedAt: new Date() })
          .where(and(eq(profiles.id, order.customerId), eq(profiles.temporaryAccess, true)));
      }

      // Post final terminal notification AFTER prior-media cleanup so new photos & notice are preserved
      if (shouldNotify) {
        try {
          const [inserted] = await db
            .insert(orderMessages)
            .values({
              orderId: order.id,
              senderProfileId: actor.id,
              senderRole: "admin",
              body: chatBody,
              attachments: cleanAttachments,
            })
            .returning();
          createdMessage = inserted ?? null;
          if (!createdMessage) notificationFailed = true;
        } catch {
          notificationFailed = true;
        }
      }
    }

    await publishEntityUpdate("order", order.id, "status_updated");
    if (declinedQuotation) {
      await publishEntityUpdate("quotation", declinedQuotation.id, "quotation_declined");
    }
    if (createdMessage) {
      await publishChatMessage({
        kind: "order",
        entityId: order.id,
        message: createdMessage,
      });
    }

    return {
      success: true,
      historyEntry: newTimelineEntry,
      declinedQuotation,
      chatMessage: createdMessage,
      notificationFailed,
      notificationRetryPayload: notificationFailed
        ? {
            orderId: order.id,
            body: chatBody,
            attachments: cleanAttachments,
          }
        : undefined,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update order status." };
  }
}

/**
 * Admin confirms payment -> marks invoice Paid, moves order to Payment Confirmed, and deducts inventory.
 */
export async function confirmOrderPaymentAction(
  paymentId: string,
  orderId: string,
  expectedRef?: string
) {
  try {
    const admin = await requireAdmin();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };

    const primaryInvoice = order.invoices?.[0];
    const grandTotalNum = Number(order.grandTotal || 0);
    const alreadyPaid = (order.payments || [])
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remainingBalance = Math.max(0, grandTotalNum - alreadyPaid);
    const pendingPayments = (order.payments || []).filter((p) => p.status === "Pending");
    const isCod = order.paymentArrangement?.method === "Cash on Delivery";

    let newlyConfirmedAmount = 0;
    if (paymentId && UUID_REGEX.test(paymentId)) {
      const targetPayment = (order.payments || []).find((p) => p.id === paymentId);
      if (!targetPayment) {
        return { success: false, error: "Payment record not found." };
      }
      if (targetPayment.status !== "Pending") {
        return { success: false, error: `Payment is already ${targetPayment.status.toLowerCase()}.` };
      }
      if (expectedRef !== undefined && (targetPayment.referenceNumber || "") !== expectedRef) {
        return {
          success: false,
          error:
            "Customer updated their payment proof while you were viewing it. Please review the latest proof.",
        };
      }
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(eq(payments.id, paymentId));
      newlyConfirmedAmount = Number(targetPayment.amount || 0);
    } else if (pendingPayments.length > 0) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(and(eq(payments.orderId, orderId), eq(payments.status, "Pending")));
      newlyConfirmedAmount = pendingPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    } else {
      const collectAmount = remainingBalance > 0 ? remainingBalance : grandTotalNum;
      await db.insert(payments).values({
        orderId: order.id,
        invoiceId: primaryInvoice?.id || null,
        method: isCod ? "Cash on Delivery" : "Manual Verification",
        scheduleLabel: isCod ? "Collected on Delivery" : "Manual Verification",
        referenceNumber: isCod ? `COD-${order.id}` : `ADMIN-${Date.now()}`,
        amount: collectAmount.toFixed(2),
        status: "Confirmed",
        submittedAt: new Date(),
        confirmedAt: new Date(),
        confirmedBy: admin.id,
      });
      newlyConfirmedAmount = collectAmount;
    }

    const totalConfirmed = alreadyPaid + newlyConfirmedAmount;
    const invoiceStatus = totalConfirmed + 0.01 >= grandTotalNum ? "Paid" : "Partial";

    if (primaryInvoice?.id) {
      await db
        .update(invoices)
        .set({ status: invoiceStatus, updatedAt: new Date() })
        .where(eq(invoices.id, primaryInvoice.id));
    }

    if (order.status === "Pending Payment" || order.status === "Pending Review") {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: "Payment Confirmed",
          note: isCod
            ? `Cash on Delivery payment collected and confirmed by ${admin.fullName}.`
            : `Payment verified by administrator (${admin.fullName}). Queued for production.`,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];

      await db
        .update(orders)
        .set({
          status: "Payment Confirmed",
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId));
    } else if (isCod) {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: order.status,
          note: `Cash on Delivery payment of ${
            remainingBalance > 0 ? remainingBalance.toFixed(2) : grandTotalNum.toFixed(2)
          } marked collected by ${admin.fullName}.`,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];
      await db
        .update(orders)
        .set({ history: nextHistory, updatedAt: new Date() })
        .where(eq(orders.id, orderId));
    }

    await deductOrderStockOnce(order.id, order.itemsSnapshot);

    const paymentChatBody = isCod
      ? `Order update: Your Cash on Delivery payment for order ${order.id} has been confirmed.`
      : `Order update: Your payment for order ${order.id} has been confirmed.`;

    let createdMessage: typeof orderMessages.$inferSelect | null = null;
    let notificationFailed = false;
    try {
      const [inserted] = await db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: paymentChatBody,
          attachments: [],
        })
        .returning();
      createdMessage = inserted ?? null;
      if (!createdMessage) notificationFailed = true;
    } catch {
      notificationFailed = true;
    }

    await publishEntityUpdate("order", order.id, "payment_confirmed");
    if (createdMessage) {
      await publishChatMessage({
        kind: "order",
        entityId: order.id,
        message: createdMessage,
      });
    }

    return {
      success: true,
      chatMessage: createdMessage,
      notificationFailed,
      notificationRetryPayload: notificationFailed
        ? { orderId: order.id, body: paymentChatBody, attachments: [] }
        : undefined,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to confirm payment." };
  }
}

/**
 * Admin declines a pending payment proof with a reason so the customer can resubmit.
 */
export async function declineOrderPaymentAction(
  paymentId: string,
  orderId: string,
  reason: string
) {
  try {
    const admin = await requireAdmin();

    if (!paymentId || !UUID_REGEX.test(paymentId)) {
      return { success: false, error: "Invalid payment ID." };
    }

    const cleanReason =
      (reason || "").trim() ||
      "Payment proof could not be verified. Please upload a valid screenshot.";

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };

    const targetPayment = (order.payments || []).find((p) => p.id === paymentId);
    if (!targetPayment) {
      return { success: false, error: "Payment record not found." };
    }
    if (targetPayment.status !== "Pending") {
      return { success: false, error: `Payment is already ${targetPayment.status.toLowerCase()}.` };
    }

    await db
      .update(payments)
      .set({
        status: "Declined",
        rejectionReason: cleanReason,
        confirmedAt: new Date(),
        confirmedBy: admin.id,
      })
      .where(eq(payments.id, paymentId));

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: order.status,
        note: `Payment proof (Ref: ${targetPayment.referenceNumber || "N/A"}) declined by ${admin.fullName}: ${cleanReason}`,
        createdAt: new Date().toISOString(),
        actorId: admin.id,
      },
    ];

    await db
      .update(orders)
      .set({
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await publishEntityUpdate("order", order.id, "payment_declined");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to decline payment proof." };
  }
}

/**
 * Admin reviews a newly submitted order (anti-spam / validation gate).
 */
export async function reviewOrderAction(input: {
  orderId: string;
  decision: "approve" | "reject";
  note?: string;
  estimatedDelivery?: string;
  verifyUpfrontPayment?: boolean;
}) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Pending Review") {
      return { success: false, error: "Only orders in Pending Review can be reviewed." };
    }

    if (input.decision === "reject") {
      const rejectNote =
        input.note?.trim() || `Order rejected during admin review by ${admin.fullName}.`;
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: "Cancelled",
          note: rejectNote,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];

      const declinedNow = new Date();
      const quoteLookupIds = Array.from(
        new Set([order.quotationId, order.id].filter((id): id is string => Boolean(id)))
      );
      const linkedQuote =
        quoteLookupIds.length > 0
          ? await db.query.quotations.findFirst({
              where:
                quoteLookupIds.length === 1
                  ? eq(quotations.id, quoteLookupIds[0])
                  : or(eq(quotations.id, quoteLookupIds[0]), eq(quotations.id, quoteLookupIds[1])),
            })
          : null;

      let declinedQuotation: typeof quotations.$inferSelect | null = null;
      if (linkedQuote && linkedQuote.status !== "Declined") {
        const [, declinedQuoteRows] = await db.batch([
          db
            .update(orders)
            .set({
              status: "Cancelled",
              history: nextHistory,
              updatedAt: declinedNow,
            })
            .where(eq(orders.id, order.id)),
          db
            .update(quotations)
            .set({
              status: "Declined",
              declinedAt: declinedNow,
              declinedBy: admin.fullName || admin.email || admin.id,
              declineReason: rejectNote,
              updatedAt: declinedNow,
            })
            .where(and(eq(quotations.id, linkedQuote.id), ne(quotations.status, "Declined")))
            .returning(),
        ]);
        declinedQuotation = declinedQuoteRows?.[0] ?? null;
      } else {
        await db
          .update(orders)
          .set({
            status: "Cancelled",
            history: nextHistory,
            updatedAt: declinedNow,
          })
          .where(eq(orders.id, order.id));
      }

      await cleanupOrderMediaAndMetrics(order.id, "Cancelled", order.status, order);

      const customRejectReason = sanitizeCustomAdminNote(input.note);
      const cancelChatBody = customRejectReason
        ? `Order update: Your order ${order.id} has been cancelled.\n${customRejectReason}`
        : `Order update: Your order ${order.id} has been cancelled.`;

      let createdMessage: typeof orderMessages.$inferSelect | null = null;
      let notificationFailed = false;
      try {
        const [inserted] = await db
          .insert(orderMessages)
          .values({
            orderId: order.id,
            senderProfileId: admin.id,
            senderRole: "admin",
            body: cancelChatBody,
            attachments: [],
          })
          .returning();
        createdMessage = inserted ?? null;
        if (!createdMessage) notificationFailed = true;
      } catch {
        notificationFailed = true;
      }

      await publishEntityUpdate("order", order.id, "order_rejected");
      if (declinedQuotation) {
        await publishEntityUpdate("quotation", declinedQuotation.id, "quotation_declined");
      }
      if (createdMessage) {
        await publishChatMessage({
          kind: "order",
          entityId: order.id,
          message: createdMessage,
        });
      }
      return {
        success: true,
        declinedQuotation,
        chatMessage: createdMessage,
        notificationFailed,
        notificationRetryPayload: notificationFailed
          ? { orderId: order.id, body: cancelChatBody, attachments: [] }
          : undefined,
      };
    }

    const hasUnpricedItems =
      Number(order.subtotal || 0) <= 0 ||
      (Array.isArray(order.itemsSnapshot) &&
        order.itemsSnapshot.some(
          (item: any) => Number(item.subtotal || item.adminSubtotal || item.estimatedSubtotal || 0) <= 0
        ));

    if (hasUnpricedItems) {
      return {
        success: false,
        error: "Please price this order in the Quotations tab before approving.",
      };
    }

    const nextSubtotal = Number(order.subtotal);
    const nextShipping = Number(order.shippingFee);
    const nextGrandTotal = Number(order.grandTotal || nextSubtotal + nextShipping);

    const isCod = order.paymentArrangement?.method === "Cash on Delivery";
    const pendingPayments = (order.payments || []).filter((p) => p.status === "Pending");
    const shouldVerifyUpfront = Boolean(input.verifyUpfrontPayment && pendingPayments.length > 0);
    const nextStatus = isCod || shouldVerifyUpfront ? "Payment Confirmed" : "Pending Payment";

    const approveNote =
      input.note?.trim() ||
      (isCod
        ? `COD order approved by ${admin.fullName}. Queued for production; cash to be collected on delivery.`
        : shouldVerifyUpfront
        ? `Order approved and upfront payment verified by ${admin.fullName}. Queued for production.`
        : `Order verified and approved by ${admin.fullName}. Payment instructions unlocked.`);

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: nextStatus,
        note: approveNote,
        createdAt: new Date().toISOString(),
        actorId: admin.id,
      },
    ];

    const deliveryUpdate =
      input.estimatedDelivery !== undefined
        ? { estimatedDelivery: input.estimatedDelivery.trim() || null }
        : {};

    const approveCustomNote = sanitizeCustomAdminNote(input.note);
    const approveLines: string[] = [
      isCod
        ? `Order update: Your order ${order.id} has been approved (Cash on Delivery) and is now Payment Confirmed.`
        : shouldVerifyUpfront
        ? `Order update: Your order ${order.id} has been approved and your payment has been confirmed.`
        : `Order update: Your order ${order.id} has been approved. Payment instructions are now available.`,
    ];
    if (approveCustomNote) {
      approveLines.push(approveCustomNote);
    }
    if (input.estimatedDelivery?.trim()) {
      approveLines.push(`Estimated Delivery: ${formatDate(input.estimatedDelivery.trim())}`);
    }
    const approveChatBody = approveLines.join("\n").slice(0, 2000);

    const [, insertedApproveMessages] = await db.batch([
      db
        .update(orders)
        .set({
          status: nextStatus,
          subtotal: nextSubtotal.toFixed(2),
          shippingFee: nextShipping.toFixed(2),
          grandTotal: nextGrandTotal.toFixed(2),
          ...deliveryUpdate,
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: approveChatBody,
          attachments: [],
        })
        .returning(),
    ]);
    const createdApproveMessage = insertedApproveMessages?.[0] ?? null;

    const primaryInvoice = order.invoices?.[0];

    if (shouldVerifyUpfront) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(and(eq(payments.orderId, order.id), eq(payments.status, "Pending")));

      const totalConfirmed = pendingPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      if (primaryInvoice) {
        await db
          .update(invoices)
          .set({
            amountDue: nextGrandTotal.toFixed(2),
            status: totalConfirmed + 0.01 >= nextGrandTotal ? "Paid" : "Partial",
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, primaryInvoice.id));
      }
    } else if (primaryInvoice) {
      await db
        .update(invoices)
        .set({ amountDue: nextGrandTotal.toFixed(2), updatedAt: new Date() })
        .where(eq(invoices.id, primaryInvoice.id));
    }

    if (nextStatus === "Payment Confirmed") {
      await deductOrderStockOnce(order.id, order.itemsSnapshot);
    }

    if (order.quotationId) {
      await db
        .update(quotations)
        .set({
          status: "Accepted",
          adminSubtotal: nextSubtotal.toFixed(2),
          adminShippingFee: nextShipping.toFixed(2),
          adminGrandTotal: nextGrandTotal.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(quotations.id, order.quotationId));
    }

    await publishEntityUpdate("order", order.id, "order_approved");
    if (order.quotationId) {
      await publishEntityUpdate("quotation", order.quotationId, "quotation_accepted");
    }
    if (createdApproveMessage) {
      await publishChatMessage({
        kind: "order",
        entityId: order.id,
        message: createdApproveMessage,
      });
    }

    return {
      success: true,
      chatMessage: createdApproveMessage,
      notificationFailed: !createdApproveMessage,
      notificationRetryPayload: !createdApproveMessage
        ? { orderId: order.id, body: approveChatBody, attachments: [] }
        : undefined,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to review order." };
  }
}

/**
 * Admin toggles whether a verified customer review is featured publicly on the homepage.
 */
export async function setOrderReviewVisibilityAction(
  orderId: string,
  approvedForPublic: boolean
) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) {
      return { success: false, error: "Order not found." };
    }
    if (!order.customerReview) {
      return { success: false, error: "This order does not have a customer review." };
    }

    if (approvedForPublic && order.customerReview.commentRemovedAt) {
      return {
        success: false,
        error: "Reviews with removed comments cannot be featured on the homepage.",
      };
    }

    const updatedReview = {
      ...order.customerReview,
      approvedForPublic,
      approvedAt: approvedForPublic ? new Date().toISOString() : null,
      approvedBy: approvedForPublic ? admin.fullName : null,
    };

    await db
      .update(orders)
      .set({
        customerReview: updatedReview,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    revalidatePath("/");
    await publishEntityUpdate("order", order.id, "review_visibility_updated");

    return { success: true, customerReview: updatedReview };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update review visibility." };
  }
}

/**
 * Admin removes an explicit, sensitive, or inappropriate review comment from an order
 * while preserving the delivery completion and numeric rating.
 */
export async function removeOrderReviewCommentAction(orderId: string) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) {
      return { success: false, error: "Order not found." };
    }
    if (!order.customerReview) {
      return { success: false, error: "This order does not have a customer review." };
    }

    const updatedReview = {
      ...order.customerReview,
      comment: "",
      approvedForPublic: false,
      approvedAt: null,
      approvedBy: null,
      commentRemovedAt: new Date().toISOString(),
      commentRemovedBy: admin.fullName,
    };

    const sanitizedHistory = (order.history || []).map((entry) => {
      if (
        entry.status === "Completed" &&
        typeof entry.note === "string" &&
        entry.note.includes("review:")
      ) {
        return {
          ...entry,
          note: `Customer confirmed order receipt and rated ${order.customerReview!.rating}/5 stars (review comment removed by ${admin.fullName}).`,
        };
      }
      return entry;
    });

    await db
      .update(orders)
      .set({
        customerReview: updatedReview,
        history: sanitizedHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    revalidatePath("/");
    await publishEntityUpdate("order", order.id, "review_comment_removed");

    return { success: true, customerReview: updatedReview, history: sanitizedHistory };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to remove review comment." };
  }
}
