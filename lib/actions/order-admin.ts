"use server";

import { and, eq, sql } from "drizzle-orm";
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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    });
    if (!order) return { success: false, error: "Order not found." };

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: parsed.data.status,
        note: parsed.data.note,
        createdAt: new Date().toISOString(),
        actorId: actor.id,
      },
    ];

    const deliveryUpdate =
      parsed.data.estimatedDelivery !== undefined
        ? { estimatedDelivery: parsed.data.estimatedDelivery.trim() || null }
        : {};

    await db
      .update(orders)
      .set({
        status: parsed.data.status,
        history: nextHistory,
        ...deliveryUpdate,
        ...(parsed.data.status === "In Production" && !order.productionAuthorizedBy
          ? { productionAuthorizedBy: actor.id, productionAuthorizedAt: new Date() }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, parsed.data.orderId));

    if (parsed.data.status === "Completed" || parsed.data.status === "Cancelled") {
      await cleanupOrderMediaAndMetrics(order.id, parsed.data.status, order.status);
    }

    if (
      (parsed.data.status === "Delivered" ||
        parsed.data.status === "Completed" ||
        parsed.data.status === "Cancelled") &&
      order.customerId
    ) {
      const customer = await db.query.profiles.findFirst({
        where: eq(profiles.id, order.customerId),
      });
      if (customer && customer.temporaryAccess) {
        await db
          .update(profiles)
          .set({ accessRevokedAt: new Date(), updatedAt: new Date() })
          .where(eq(profiles.id, customer.id));
      }
    }

    return { success: true };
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
    } else if (pendingPayments.length > 0) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(and(eq(payments.orderId, orderId), eq(payments.status, "Pending")));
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
    }

    const updatedPayments = await db.query.payments.findMany({
      where: eq(payments.orderId, orderId),
    });
    const totalConfirmed = updatedPayments
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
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
          stockDeducted: true,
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

    if (!order.stockDeducted && Array.isArray(order.itemsSnapshot)) {
      for (const item of order.itemsSnapshot as any[]) {
        if (item.productId && item.quantity) {
          await db
            .update(products)
            .set({
              stock: sql`GREATEST(0, ${products.stock} - ${item.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));
        }
      }
    }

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
  subtotal?: number;
  shippingFee?: number;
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

      await db
        .update(orders)
        .set({
          status: "Cancelled",
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      if (order.quotationId) {
        await db
          .update(quotations)
          .set({ status: "Declined", updatedAt: new Date() })
          .where(eq(quotations.id, order.quotationId));
      }

      await cleanupOrderMediaAndMetrics(order.id, "Cancelled", order.status);
      return { success: true };
    }

    const nextSubtotal =
      input.subtotal !== undefined && input.subtotal >= 0
        ? input.subtotal
        : Number(order.subtotal);
    const nextShipping =
      input.shippingFee !== undefined && input.shippingFee >= 0
        ? input.shippingFee
        : Number(order.shippingFee);
    const nextGrandTotal = nextSubtotal + nextShipping;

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

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to review order." };
  }
}
