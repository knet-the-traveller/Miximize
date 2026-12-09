"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  invoices,
  orders,
  payments,
  products,
  profiles,
  quotations,
  type OrderStatusEntry,
} from "@/lib/db/schema";
import { updateOrderStatusSchema } from "@/lib/validators/orders";
import { requireAdmin } from "@/lib/auth/server";
import { cleanupOrderMediaAndMetrics } from "@/lib/chat-media";
import { publishEntityUpdate } from "@/lib/chat-events";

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

/**
 * Admin updates order status along the 8-stage pipeline.
 */
export async function updateOrderStatusAction(data: {
  orderId: string;
  status: any;
  note: string;
  estimatedDelivery?: string;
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

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: parsed.data.status,
        note: parsed.data.note,
        createdAt: new Date().toISOString(),
        actorId: actor.id,
      },
    ];

    const now = new Date();
    const deliveryUpdate =
      parsed.data.estimatedDelivery !== undefined
        ? { estimatedDelivery: parsed.data.estimatedDelivery.trim() || null }
        : {};

    let declinedQuotation: typeof quotations.$inferSelect | null = null;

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
      const declineReason = parsed.data.note?.trim() || "Order cancelled.";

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

    if (parsed.data.status === "Completed" || parsed.data.status === "Cancelled") {
      await cleanupOrderMediaAndMetrics(order.id, parsed.data.status, order.status, order);
    }

    if (
      (parsed.data.status === "Completed" || parsed.data.status === "Cancelled") &&
      order.customerId
    ) {
      await db
        .update(profiles)
        .set({ accessRevokedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(profiles.id, order.customerId), eq(profiles.temporaryAccess, true)));
    }

    await publishEntityUpdate("order", order.id, "status_updated");
    if (declinedQuotation) {
      await publishEntityUpdate("quotation", declinedQuotation.id, "quotation_declined");
    }

    return { success: true, declinedQuotation };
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

    await publishEntityUpdate("order", order.id, "payment_confirmed");

    return { success: true };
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
      await publishEntityUpdate("order", order.id, "order_rejected");
      if (declinedQuotation) {
        await publishEntityUpdate("quotation", declinedQuotation.id, "quotation_declined");
      }
      return { success: true, declinedQuotation };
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

    await db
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
      .where(eq(orders.id, order.id));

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

    return { success: true };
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
