"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  invoices,
  orderDocuments,
  orderMessages,
  orders,
  payments,
  products,
  profiles,
  quotations,
  uploads,
  type ChatAttachment,
  type OrderStatusEntry,
} from "@/lib/db/schema";
import { updateOrderStatusSchema } from "@/lib/validators/orders";
import { requireAdmin } from "@/lib/auth/server";
import { ensureUploadRecord } from "@/lib/db/upload-helpers";
import { isTrustedCloudinaryUrl } from "@/lib/upload-validation";
import { deleteFromCloudinary, extractCloudinaryPublicId } from "@/lib/cloudinary";
import { cleanupOrderMediaAndMetrics, sanitizeAttachments } from "@/lib/chat-media";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import { sendOrderUpdateEmail } from "@/lib/email/mailer";
import { formatDate, formatPHP } from "@/lib/utils";
import { getCustomerOrderStatusLabel } from "@/components/admin/types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    if (order.status === "Archive") {
      return {
        success: false,
        error: "Restore this order first to edit it",
      };
    }

    if (order.status === "Completion") {
      return {
        success: false,
        error:
          "Completed orders cannot have their status updated directly. Use Verify Payment or Archive instead.",
      };
    }

    if (
      parsed.data.status === "Archive" &&
      order.status !== "Cancelled"
    ) {
      return {
        success: false,
        error: "Only orders in Completion or Cancelled status can be archived.",
      };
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
      parsed.data.status === "Completion" || parsed.data.status === "Cancelled";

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
            ...(parsed.data.status === "Mass Production" && !order.productionAuthorizedBy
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
          ...(parsed.data.status === "Mass Production" && !order.productionAuthorizedBy
            ? { productionAuthorizedBy: actor.id, productionAuthorizedAt: now }
            : {}),
          updatedAt: now,
        })
        .where(eq(orders.id, parsed.data.orderId));
    }

    if (parsed.data.status === "Mass Production") {
      await deductOrderStockOnce(order.id, order.itemsSnapshot);
    }

    if (isTerminal) {
      await cleanupOrderMediaAndMetrics(
        order.id,
        parsed.data.status as "Completion" | "Cancelled",
        order.status,
        order
      );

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
    if (shouldNotify && chatBody) {
      void sendOrderUpdateEmail({
        to: order.email,
        orderId: order.id,
        subject: `Order ${order.id} Update: ${getCustomerOrderStatusLabel(parsed.data.status)}`,
        heading: `Order ${order.id} — ${getCustomerOrderStatusLabel(parsed.data.status)}`,
        message: chatBody,
        ctaLabel: "View Order Progress",
        ctaPath: `/orders/${order.id}`,
      }).catch(() => undefined);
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

    if (
      order.status === "Agreement and Purchase Order" ||
      order.status === "Pre-Production" ||
      order.status === "Payment"
    ) {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: "Payment",
          note: isCod
            ? `Cash on Delivery payment collected and confirmed by ${admin.fullName}.`
            : `Payment verified by administrator (${admin.fullName}).`,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];

      await db
        .update(orders)
        .set({
          status: "Payment",
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId));
    } else {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: order.status,
          note: isCod
            ? `Cash on Delivery payment of ${
                remainingBalance > 0 ? remainingBalance.toFixed(2) : grandTotalNum.toFixed(2)
              } marked collected by ${admin.fullName}.`
            : `Payment verified by administrator (${admin.fullName}).`,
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
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Payment Confirmed for Order ${order.id}`,
      heading: `Payment Confirmed — ${order.id}`,
      message: paymentChatBody,
      ctaLabel: "View Order",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);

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

    const [, insertedMsgs] = await db.batch([
      db
        .update(orders)
        .set({
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: `Order update: Your payment proof (Ref: ${targetPayment.referenceNumber || "N/A"}) for order ${order.id} was declined.\nReason: ${cleanReason}\nPlease upload a clear, valid payment proof on your order page.`,
          attachments: [],
        })
        .returning(),
    ]);

    await publishEntityUpdate("order", order.id, "payment_declined");
    if (insertedMsgs?.[0]) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
    }
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Action Required: Payment Proof Declined for Order ${order.id}`,
      heading: `Payment Proof Declined — ${order.id}`,
      message: `Your payment proof (Ref: ${targetPayment.referenceNumber || "N/A"}) was declined.\nReason: ${cleanReason}\nPlease upload a clear, valid payment proof on your order page.`,
      ctaLabel: "Upload Payment Proof",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);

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
    if (order.status !== "Agreement and Purchase Order") {
      return {
        success: false,
        error: "Only orders in Agreement and Purchase Order can be reviewed.",
      };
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
      void sendOrderUpdateEmail({
        to: order.email,
        orderId: order.id,
        subject: `Order ${order.id} Cancelled`,
        heading: `Order ${order.id} Cancelled`,
        message: cancelChatBody,
        ctaLabel: "View Order",
        ctaPath: `/orders/${order.id}`,
      }).catch(() => undefined);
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
    const nextStatus = "Pre-Production" as const;

    const approveNote =
      input.note?.trim() ||
      (isCod
        ? `COD order approved by ${admin.fullName}. Moved to Pre-Production; cash to be collected on delivery.`
        : shouldVerifyUpfront
        ? `Order approved and upfront payment verified by ${admin.fullName}. Moved to Pre-Production.`
        : `Agreement & PO verified by ${admin.fullName}. Moved to Pre-Production.`);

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

    const alreadyPaid = (order.payments || [])
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const newlyVerifiedAmount = shouldVerifyUpfront
      ? pendingPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
      : 0;
    const remainingDue = Math.max(0, nextGrandTotal - (alreadyPaid + newlyVerifiedAmount));

    const approveCustomNote = sanitizeCustomAdminNote(input.note);
    const approveLines: string[] = [
      isCod
        ? `Order update: Your order ${order.id} has been approved (Cash on Delivery) and is now in Pre-Production.`
        : shouldVerifyUpfront
        ? `Order update: Your order ${order.id} has been approved, payment verified, and is now in Pre-Production.`
        : `Order update: Your order ${order.id} has been approved and is now in Pre-Production.`,
      `Total Amount: ${formatPHP(nextGrandTotal)}${
        remainingDue > 0.01 && alreadyPaid + newlyVerifiedAmount > 0
          ? ` (Remaining Balance: ${formatPHP(remainingDue)})`
          : ""
      }`,
    ];
    if (!isCod && remainingDue > 0.01) {
      approveLines.push(
        "Your order is now ready for payment — please proceed to pay and submit your payment proof on your order page."
      );
    } else if (isCod) {
      approveLines.push("Payment will be collected upon delivery (Cash on Delivery).");
    }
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
      db
        .update(orderDocuments)
        .set({ status: "approved", updatedAt: new Date() })
        .where(
          and(
            eq(orderDocuments.orderId, order.id),
            eq(orderDocuments.type, "po"),
            eq(orderDocuments.status, "pending")
          )
        ),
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

    if (shouldVerifyUpfront) {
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
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Order ${order.id} Approved — Payment Details`,
      heading: `Order ${order.id} Approved`,
      message: approveChatBody,
      ctaLabel: "Open Order & Pay",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);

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
        entry.status === "Completion" &&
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

/**
 * Admin removes an inappropriate customer review photo from the order review,
 * completion timeline entry, and Cloudinary storage while preserving the rating.
 */
export async function removeOrderReviewPhotoAction(orderId: string, photoUrl: string) {
  try {
    await requireAdmin();
    const targetUrl = (photoUrl || "").trim();
    if (!targetUrl) {
      return { success: false, error: "Photo URL is required." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) {
      return { success: false, error: "Order not found." };
    }
    if (!order.customerReview) {
      return { success: false, error: "This order does not have a customer review." };
    }

    const existingPhotos = Array.isArray(order.customerReview.photos)
      ? order.customerReview.photos
      : [];
    const removedPhoto = existingPhotos.find((p) => p.url === targetUrl);
    if (!removedPhoto) {
      return { success: false, error: "Review photo not found." };
    }

    const remainingPhotos = existingPhotos.filter((p) => p.url !== targetUrl);
    const updatedReview = {
      ...order.customerReview,
      photos: remainingPhotos,
    };

    const sanitizedHistory = (order.history || []).map((entry) => {
      if (!Array.isArray(entry.attachments) || entry.attachments.length === 0) return entry;
      const filteredAtts = entry.attachments.filter((att) => att.url !== targetUrl);
      if (filteredAtts.length === entry.attachments.length) return entry;
      return {
        ...entry,
        attachments: filteredAtts,
      };
    });

    await db
      .update(orders)
      .set({
        customerReview: updatedReview,
        history: sanitizedHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    const publicId = removedPhoto.publicId || extractCloudinaryPublicId(removedPhoto.url);
    if (publicId) {
      await deleteFromCloudinary(publicId, "image").catch(() => undefined);
    }
    if (removedPhoto.uploadId && UUID_REGEX.test(removedPhoto.uploadId)) {
      await db
        .delete(uploads)
        .where(eq(uploads.id, removedPhoto.uploadId))
        .catch(() => undefined);
    }

    revalidatePath("/");
    await publishEntityUpdate("order", order.id, "review_photo_removed");

    return { success: true, customerReview: updatedReview, history: sanitizedHistory };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to remove review photo." };
  }
}

/**
 * Admin archives an eligible order (Completion or Cancelled) to Stage 10 (Archive).
 */
export async function archiveOrderAction(orderId: string) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Completion" && order.status !== "Cancelled") {
      return {
        success: false,
        error: "Only orders in Completion or Cancelled status can be archived.",
      };
    }

    const now = new Date();
    const entry: OrderStatusEntry = {
      status: "Archive",
      note: `Order archived from ${order.status} by ${admin.fullName}.`,
      createdAt: now.toISOString(),
      actorId: admin.id,
    };

    const nextHistory = [...(order.history || []), entry];
    const [, insertedMsgs] = await db.batch([
      db
        .update(orders)
        .set({ status: "Archive", history: nextHistory, updatedAt: now })
        .where(eq(orders.id, order.id)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: `Order update: Order ${order.id} has been moved to Archive.`,
          attachments: [],
        })
        .returning(),
    ]);

    await publishEntityUpdate("order", order.id, "order_archived");
    if (insertedMsgs?.[0]) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
    }
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Order ${order.id} Archived`,
      heading: `Order ${order.id} Moved to Archive`,
      message: `Your order ${order.id} has been archived for record keeping.`,
      ctaLabel: "View My Requests",
      ctaPath: "/requests",
    }).catch(() => undefined);
    return { success: true, historyEntry: entry };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to archive order." };
  }
}

/**
 * Admin restores an archived order back to its previous pre-archive status.
 */
export async function restoreOrderAction(orderId: string) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Archive") {
      return { success: false, error: "Only archived orders can be restored." };
    }

    const previousEntry = [...(order.history || [])]
      .reverse()
      .find((h) => h.status && h.status !== "Archive");
    const restoredStatus =
      previousEntry?.status === "Cancelled" ? "Cancelled" : "Completion";

    const now = new Date();
    const entry: OrderStatusEntry = {
      status: restoredStatus,
      note: `Order restored from Archive to ${restoredStatus} by ${admin.fullName}.`,
      createdAt: now.toISOString(),
      actorId: admin.id,
    };

    const nextHistory = [...(order.history || []), entry];
    const [, insertedMsgs] = await db.batch([
      db
        .update(orders)
        .set({ status: restoredStatus, history: nextHistory, updatedAt: now })
        .where(eq(orders.id, order.id)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: `Order update: Order ${order.id} has been restored from Archive to ${restoredStatus}.`,
          attachments: [],
        })
        .returning(),
    ]);

    await publishEntityUpdate("order", order.id, "order_restored");
    if (insertedMsgs?.[0]) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
    }
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Order ${order.id} Restored from Archive`,
      heading: `Order ${order.id} Restored`,
      message: `Your order ${order.id} has been restored from Archive to ${restoredStatus}.`,
      ctaLabel: "View Order",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);
    return { success: true, restoredStatus, historyEntry: entry };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to restore order." };
  }
}

/**
 * Admin permanently deletes an archived order record from the database.
 * Only orders in "Archive" status can be permanently deleted; aggregate KPIs in
 * business_metrics are preserved.
 */
export async function permanentlyDeleteArchivedOrderAction(orderId: string) {
  try {
    await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Archive") {
      return {
        success: false,
        error: "Only archived orders can be permanently deleted.",
      };
    }

    await db.delete(orders).where(eq(orders.id, order.id));
    await publishEntityUpdate("order", order.id, "order_deleted");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to permanently delete order." };
  }
}

/**
 * Admin uploads/issues a custom Purchase Order document for the customer to download and sign.
 */
export async function issueOrderPoAction(input: {
  orderId: string;
  url: string;
  publicId?: string | null;
  fileName?: string | null;
}) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, input.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (!isTrustedCloudinaryUrl(input.url)) {
      return { success: false, error: "Invalid Purchase Order upload URL." };
    }

    const cleanFileName = (input.fileName || `PO-${order.id}`).trim();
    const uploadRow = await ensureUploadRecord({
      ownerId: admin.id,
      objectKey: input.url,
      publicId: input.publicId || null,
      fileName: cleanFileName,
      contentType: input.url.toLowerCase().endsWith(".pdf")
        ? "application/pdf"
        : "application/octet-stream",
      category: "purchase_order",
    });

    if (!uploadRow) {
      return { success: false, error: "Failed to save Purchase Order upload." };
    }

    const [createdDoc] = await db
      .insert(orderDocuments)
      .values({
        orderId: order.id,
        type: "po",
        title: `Issued PO — ${cleanFileName}`,
        uploadId: uploadRow.id,
        status: "approved",
        uploadedBy: admin.id,
      })
      .returning();

    const now = new Date();
    const entry: OrderStatusEntry = {
      status: order.status,
      note: `Admin issued Purchase Order (${cleanFileName}) for customer signature.`,
      createdAt: now.toISOString(),
      actorId: admin.id,
    };

    const [, insertedMsgs] = await db.batch([
      db
        .update(orders)
        .set({ history: [...(order.history || []), entry], updatedAt: now })
        .where(eq(orders.id, order.id)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: `Order update: A Purchase Order (${cleanFileName}) has been issued for your signature on order ${order.id}.`,
          attachments: [],
        })
        .returning(),
    ]);

    await publishEntityUpdate("order", order.id, "po_issued");
    if (insertedMsgs?.[0]) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
    }
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Purchase Order Issued for Order ${order.id}`,
      heading: `Purchase Order Ready for Signature`,
      message: `A Purchase Order (${cleanFileName}) has been issued for your signature on order ${order.id}.`,
      ctaLabel: "Review & Sign PO",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);

    return { success: true, document: createdDoc };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to issue Purchase Order." };
  }
}

/**
 * Admin approves or declines a customer-submitted PO signature / signed PO document.
 */
export async function reviewOrderPoAction(input: {
  orderId: string;
  documentId: string;
  decision: "approve" | "decline";
  reason?: string;
  advanceToPreProduction?: boolean;
}) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { payments: true },
    });
    if (!order) return { success: false, error: "Order not found." };

    const doc = await db.query.orderDocuments.findFirst({
      where: and(eq(orderDocuments.id, input.documentId), eq(orderDocuments.orderId, order.id)),
    });
    if (!doc) return { success: false, error: "Purchase Order document not found." };

    const now = new Date();
    if (input.decision === "approve") {
      const shouldAdvance =
        Boolean(input.advanceToPreProduction) && order.status === "Agreement and Purchase Order";
      const nextStatus = shouldAdvance ? "Pre-Production" : order.status;

      const entry: OrderStatusEntry = {
        status: nextStatus,
        note: shouldAdvance
          ? `Signed Purchase Order approved by ${admin.fullName}. Order moved to Pre-Production.`
          : `Signed Purchase Order approved by ${admin.fullName}.`,
        createdAt: now.toISOString(),
        actorId: admin.id,
      };

      const grandTotalNum = Number(order.grandTotal || 0);
      const confirmedPaid = (order.payments || [])
        .filter((p) => p.status === "Confirmed")
        .reduce((sum, p) => sum + Number(p.amount || 0), 0);
      const remainingDue = Math.max(0, grandTotalNum - confirmedPaid);
      const isCod = order.paymentArrangement?.method === "Cash on Delivery";

      const poApproveLines = [
        shouldAdvance
          ? `Order update: Your signed Purchase Order for ${order.id} has been approved! Your order is now in Pre-Production.`
          : `Order update: Your signed Purchase Order for ${order.id} has been approved!`,
        `Total Amount: ${formatPHP(grandTotalNum)}${
          remainingDue > 0.01 && confirmedPaid > 0
            ? ` (Remaining Balance: ${formatPHP(remainingDue)})`
            : ""
        }`,
      ];
      if (!isCod && remainingDue > 0.01) {
        poApproveLines.push(
          "Please proceed with your payment now and upload your payment proof on your order page."
        );
      } else if (isCod) {
        poApproveLines.push("Payment will be collected upon delivery (Cash on Delivery).");
      }

      const [, , insertedMsgs] = await db.batch([
        db
          .update(orderDocuments)
          .set({ status: "approved", updatedAt: now })
          .where(eq(orderDocuments.id, doc.id)),
        db
          .update(orders)
          .set({
            status: nextStatus,
            history: [...(order.history || []), entry],
            updatedAt: now,
          })
          .where(eq(orders.id, order.id)),
        db
          .insert(orderMessages)
          .values({
            orderId: order.id,
            senderProfileId: admin.id,
            senderRole: "admin",
            body: poApproveLines.join("\n"),
            attachments: [],
          })
          .returning(),
      ]);

      await publishEntityUpdate("order", order.id, "po_approved");
      if (insertedMsgs?.[0]) {
        await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
      }
      void sendOrderUpdateEmail({
        to: order.email,
        orderId: order.id,
        subject: `Purchase Order Approved — Order ${order.id}`,
        heading: `Purchase Order Approved`,
        message: poApproveLines.join("\n"),
        ctaLabel: "Open Order & Pay",
        ctaPath: `/orders/${order.id}`,
      }).catch(() => undefined);
      return { success: true, nextStatus };
    }

    const cleanReason =
      (input.reason || "").trim() ||
      "Signature unclear or invalid document. Please re-sign or upload a valid Purchase Order.";
    const baseTitle = doc.title.split(" — Declined:")[0];
    const nextDocTitle = `${baseTitle} — Declined: ${cleanReason}`.slice(0, 240);

    const entry: OrderStatusEntry = {
      status: order.status,
      note: `Signed Purchase Order declined by ${admin.fullName}: ${cleanReason}`,
      createdAt: now.toISOString(),
      actorId: admin.id,
    };

    const [, , insertedMsgs] = await db.batch([
      db
        .update(orderDocuments)
        .set({ status: "rejected", title: nextDocTitle, updatedAt: now })
        .where(eq(orderDocuments.id, doc.id)),
      db
        .update(orders)
        .set({ history: [...(order.history || []), entry], updatedAt: now })
        .where(eq(orders.id, order.id)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: `Order update: Your Purchase Order submission for ${order.id} was declined (${cleanReason}). Please submit a clear signature or valid signed PO.`,
          attachments: [],
        })
        .returning(),
    ]);

    await publishEntityUpdate("order", order.id, "po_declined");
    if (insertedMsgs?.[0]) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
    }
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Action Required: Purchase Order Declined for Order ${order.id}`,
      heading: `Purchase Order Declined — ${order.id}`,
      message: `Your Purchase Order submission for ${order.id} was declined.\nReason: ${cleanReason}\nPlease submit a clear signature or valid signed PO on your order page.`,
      ctaLabel: "Re-submit PO",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to review Purchase Order." };
  }
}

/**
 * Admin approves, declines, or changes the customer's proposed delivery date.
 */
export async function reviewOrderDeliveryDateAction(input: {
  orderId: string;
  decision: "approve" | "decline" | "change";
  newDate?: string;
  reason?: string;
}) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, input.orderId) });
    if (!order) return { success: false, error: "Order not found." };

    const now = new Date();
    const cleanReason = (input.reason || "").trim();
    const cleanNewDate = (input.newDate || "").trim();

    let nextEstimatedDelivery: string | null = order.estimatedDelivery || null;
    let historyNote = "";
    let chatBody = "";

    if (input.decision === "approve") {
      if (!order.estimatedDelivery) {
        return { success: false, error: "No proposed delivery date to approve." };
      }
      nextEstimatedDelivery = order.estimatedDelivery;
      historyNote = `Delivery date approved (${formatDate(order.estimatedDelivery)}) by ${admin.fullName}.`;
      chatBody = `Order update: Your proposed delivery date (${formatDate(order.estimatedDelivery)}) for order ${order.id} has been approved.`;
    } else if (input.decision === "decline") {
      const prevLabel = order.estimatedDelivery
        ? formatDate(order.estimatedDelivery)
        : "proposed date";
      nextEstimatedDelivery = null;
      historyNote = cleanReason
        ? `Proposed delivery date (${prevLabel}) declined by ${admin.fullName}: ${cleanReason}`
        : `Proposed delivery date (${prevLabel}) declined by ${admin.fullName}.`;
      chatBody = cleanReason
        ? `Order update: Your proposed delivery date (${prevLabel}) for order ${order.id} was declined.\nReason: ${cleanReason}`
        : `Order update: Your proposed delivery date (${prevLabel}) for order ${order.id} was declined. Please coordinate a new date in chat.`;
    } else {
      if (!cleanNewDate) {
        return { success: false, error: "Please select a new delivery date." };
      }
      nextEstimatedDelivery = cleanNewDate;
      historyNote = cleanReason
        ? `Delivery date changed to ${formatDate(cleanNewDate)} by ${admin.fullName}: ${cleanReason}`
        : `Delivery date changed to ${formatDate(cleanNewDate)} by ${admin.fullName}.`;
      chatBody = cleanReason
        ? `Order update: Your confirmed delivery date for order ${order.id} has been updated to ${formatDate(cleanNewDate)}.\nNote: ${cleanReason}`
        : `Order update: Your confirmed delivery date for order ${order.id} has been updated to ${formatDate(cleanNewDate)}.`;
    }

    const entry: OrderStatusEntry = {
      status: order.status,
      note: historyNote,
      createdAt: now.toISOString(),
      actorId: admin.id,
    };

    const [, insertedMsgs] = await db.batch([
      db
        .update(orders)
        .set({
          estimatedDelivery: nextEstimatedDelivery,
          history: [...(order.history || []), entry],
          updatedAt: now,
        })
        .where(eq(orders.id, order.id)),
      db
        .insert(orderMessages)
        .values({
          orderId: order.id,
          senderProfileId: admin.id,
          senderRole: "admin",
          body: chatBody,
          attachments: [],
        })
        .returning(),
    ]);

    if (order.quotationId) {
      await db
        .update(quotations)
        .set({ estimatedDelivery: nextEstimatedDelivery, updatedAt: now })
        .where(eq(quotations.id, order.quotationId));
    }

    await publishEntityUpdate("order", order.id, "delivery_date_reviewed");
    if (insertedMsgs?.[0]) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: insertedMsgs[0] });
    }
    void sendOrderUpdateEmail({
      to: order.email,
      orderId: order.id,
      subject: `Delivery Date Update for Order ${order.id}`,
      heading: `Delivery Date Update — ${order.id}`,
      message: chatBody,
      ctaLabel: "View Order",
      ctaPath: `/orders/${order.id}`,
    }).catch(() => undefined);

    return {
      success: true,
      estimatedDelivery: nextEstimatedDelivery,
      historyEntry: entry,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update delivery date." };
  }
}
