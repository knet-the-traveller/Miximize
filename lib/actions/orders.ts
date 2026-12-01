"use server";

import { db } from "@/lib/db";
import {
  orders,
  invoices,
  payments,
  products,
  auditLogs,
  profiles,
  orderMessages,
  notifications,
  type OrderStatusEntry,
} from "@/lib/db/schema";
import {
  submitPaymentSchema,
  updateOrderStatusSchema,
} from "@/lib/validators/orders";
import { getSessionProfile, requireAdmin, requireOwner } from "@/lib/auth/server";
import { eq, desc, sql } from "drizzle-orm";

const CLOSED_ORDER_STATUSES = new Set(["Delivered", "Completed", "Cancelled"]);

function isOrderClosedForCustomer(status: string | null | undefined): boolean {
  return Boolean(status && CLOSED_ORDER_STATUSES.has(status));
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatOrderForUi<T extends { history?: OrderStatusEntry[] | null; invoices?: any[] }>(o: T) {
  const sortedHistory = [...(o.history || [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return {
    ...o,
    history: sortedHistory,
    invoice: o.invoices?.[0] ?? null,
  };
}

/**
 * Fetches all orders for customer or admin/owner.
 */
export async function getOrdersAction() {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    if (!isStaff && !user) {
      return { success: true, orders: [] };
    }

    const results = await db.query.orders.findMany({
      where: isStaff ? undefined : eq(orders.email, user!.email),
      orderBy: [desc(orders.createdAt)],
      with: {
        invoices: true,
        payments: true,
        documents: true,
      },
    });

    const filtered = isStaff
      ? results
      : results.filter((o) => !isOrderClosedForCustomer(o.status));

    return { success: true, orders: filtered.map(formatOrderForUi) };
  } catch (err: any) {
    return { success: false, orders: [], error: err?.message || "Unable to load orders." };
  }
}

/**
 * Looks up an order by ID from the My Requests tab.
 * Blocks access if the order is completed/delivered/cancelled.
 */
export async function lookupOrderByIdAction(rawOrderId: string) {
  const orderId = rawOrderId.trim().toUpperCase();
  if (!orderId) {
    return { success: false, error: "Please enter an Order ID." };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    const o = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      columns: { id: true, status: true },
    });

    if (!o) {
      return {
        success: false,
        error: `No order found with ID "${orderId}". Please double-check your Order ID.`,
      };
    }

    if (!isStaff && isOrderClosedForCustomer(o.status)) {
      return {
        success: false,
        closed: true,
        status: o.status,
        error: `Order ${o.id} is marked as ${o.status} and is now closed. Customer access to order details and chat is no longer available.`,
      };
    }

    return { success: true, orderId: o.id, status: o.status };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to look up order." };
  }
}

/**
 * Fetches single order by ID with history, invoice, and payment details.
 * Enforces closed-order lockout for non-staff users.
 */
export async function getOrderByIdAction(rawOrderId: string) {
  const orderId = rawOrderId.trim();
  if (!orderId) {
    return { success: false, error: "Order ID is required." };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    const o = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: {
        invoices: true,
        payments: true,
        documents: true,
      },
    });

    if (!o) {
      return { success: false, error: "Order not found." };
    }

    if (!isStaff && isOrderClosedForCustomer(o.status)) {
      return {
        success: false,
        closed: true,
        orderId: o.id,
        status: o.status,
        error: `Order ${o.id} has been ${o.status.toLowerCase()} and closed. Access to order details and chat is no longer available.`,
      };
    }

    return { success: true, order: formatOrderForUi(o) };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load order." };
  }
}

/**
 * Customer submits simulated payment details and optional proof upload.
 */
export async function submitSimulatedPaymentAction(formData: any) {
  const parsed = submitPaymentSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const data = parsed.data;
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, data.orderId),
      with: { invoices: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "This order is already closed." };
    }

    const primaryInvoice = order.invoices?.[0];

    await db.insert(payments).values({
      orderId: order.id,
      invoiceId: primaryInvoice?.id || null,
      method: data.method,
      referenceNumber: data.referenceNumber,
      amount: order.grandTotal,
      status: "Pending",
      submittedAt: new Date(),
    });

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: order.status,
        note: `Customer submitted payment via ${data.method} (Ref: ${data.referenceNumber}). Awaiting admin verification.`,
        createdAt: new Date().toISOString(),
      },
    ];

    await db
      .update(orders)
      .set({ history: nextHistory, updatedAt: new Date() })
      .where(eq(orders.id, order.id));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit payment." };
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

    // Preserve the transaction record while ending access for temporary accounts.
    if (
      (parsed.data.status === "Delivered" || parsed.data.status === "Completed") &&
      order.customerId
    ) {
      const customer = await db.query.profiles.findFirst({
        where: eq(profiles.id, order.customerId),
      });
      if (
        customer &&
        customer.temporaryAccess
      ) {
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

/** Customer (by Order ID) or staff reads the order conversation. Closed orders block non-staff access. */
export async function getOrderMessagesAction(orderId: string) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) return { success: false, error: "Order not found." };

    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return {
        success: false,
        closed: true,
        error: "This order has been completed and closed. Chat is no longer available.",
      };
    }

    const messages = await db.query.orderMessages.findMany({
      where: eq(orderMessages.orderId, orderId),
      orderBy: [orderMessages.createdAt],
    });
    return { success: true, messages };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load messages." };
  }
}

/** Customer (by Order ID) or staff sends a message on an active order. Closed orders block non-staff messaging. */
export async function sendOrderMessageAction(orderId: string, body: string) {
  const message = body.trim();
  if (!message) return { success: false, error: "Message cannot be empty." };
  if (message.length > 2000) return { success: false, error: "Message must be 2,000 characters or less." };

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) return { success: false, error: "Order not found." };

    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return {
        success: false,
        closed: true,
        error: "This order has been completed and closed. Chat is no longer available.",
      };
    }

    const senderRole = isStaff ? "admin" : "customer";
    const [created] = await db
      .insert(orderMessages)
      .values({
        orderId,
        senderProfileId: user?.id || null,
        senderRole,
        body: message,
      })
      .returning();

    if (senderRole === "customer") {
      await db
        .insert(notifications)
        .values({
          channel: "in_app",
          type: "order_message",
          orderId,
          title: `New message on ${orderId}`,
          message: `${order.customerName}: ${message.slice(0, 120)}`,
        })
        .catch(() => undefined);
    }

    return { success: true, message: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to send message." };
  }
}

/**
 * Admin confirms payment -> marks invoice Paid, moves order to Payment Confirmed, and deducts inventory.
 */
export async function confirmOrderPaymentAction(paymentId: string, orderId: string) {
  try {
    const admin = await requireAdmin();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };

    const primaryInvoice = order.invoices?.[0];

    // 1. Confirm existing payment row or create a confirmed manual payment record
    if (paymentId && UUID_REGEX.test(paymentId)) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(eq(payments.id, paymentId));
    } else if (order.payments && order.payments.length > 0) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(eq(payments.orderId, orderId));
    } else {
      await db.insert(payments).values({
        orderId: order.id,
        invoiceId: primaryInvoice?.id || null,
        method: "Manual Verification",
        referenceNumber: `ADMIN-${Date.now()}`,
        amount: order.grandTotal,
        status: "Confirmed",
        submittedAt: new Date(),
        confirmedAt: new Date(),
        confirmedBy: admin.id,
      });
    }

    // 2. Mark invoice as Paid
    if (primaryInvoice?.id) {
      await db
        .update(invoices)
        .set({ status: "Paid", updatedAt: new Date() })
        .where(eq(invoices.id, primaryInvoice.id));
    }

    // 3. Move order to Payment Confirmed if still Pending Payment
    if (order.status === "Pending Payment") {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: "Payment Confirmed",
          note: `Payment verified by administrator (${admin.fullName}). Inventory reserved and queued for production.`,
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
    }

    // 4. Deduct inventory if not already deducted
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
 * OWNER ONLY (Phase 7): Authorize an order to enter Mass Production.
 */
export async function authorizeOrderProductionAction(orderId: string, note?: string) {
  try {
    const owner = await requireOwner();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order) return { success: false, error: "Order not found." };

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: "In Production",
        note: note || `Mass production authorized by Owner (${owner.fullName}).`,
        createdAt: new Date().toISOString(),
        actorId: owner.id,
      },
    ];

    await db
      .update(orders)
      .set({
        status: "In Production",
        productionAuthorizedBy: owner.id,
        productionAuthorizedAt: new Date(),
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: owner.id,
      actorRole: owner.role,
      action: "AUTHORIZE_PRODUCTION",
      entityType: "order",
      entityId: orderId,
      details: { note: note || null },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to authorize production." };
  }
}

/**
 * OWNER ONLY (Phase 6): Approve a revised payment arrangement.
 */
export async function approvePaymentArrangementAction(orderId: string) {
  try {
    const owner = await requireOwner();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order || !order.paymentArrangement) {
      return { success: false, error: "Order or payment arrangement not found." };
    }

    const updatedArrangement = {
      ...order.paymentArrangement,
      ownerApprovedBy: owner.id,
      ownerApprovedAt: new Date().toISOString(),
    };

    await db
      .update(orders)
      .set({ paymentArrangement: updatedArrangement, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: owner.id,
      actorRole: owner.role,
      action: "APPROVE_PAYMENT_ARRANGEMENT",
      entityType: "order",
      entityId: orderId,
      details: updatedArrangement,
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to approve payment arrangement." };
  }
}

/**
 * Phase 10: Archive a completed and financially settled order.
 */
export async function archiveOrderAction(orderId: string, reason: string) {
  try {
    const actor = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { invoices: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Completed" && order.status !== "Delivered") {
      return { success: false, error: "Only completed or delivered orders can be archived." };
    }

    const hasUnpaidInvoice = (order.invoices || []).some((inv) => inv.status !== "Paid");
    if (hasUnpaidInvoice) {
      return { success: false, error: "Order has an unpaid balance and cannot be archived." };
    }

    await db
      .update(orders)
      .set({
        archivedAt: new Date(),
        archivedBy: actor.id,
        archiveReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "ARCHIVE_ORDER",
      entityType: "order",
      entityId: orderId,
      details: { reason },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to archive order." };
  }
}

/**
 * OWNER ONLY (Phase 10): Restore an archived order within 3 calendar days of archival.
 */
export async function restoreOrderAction(orderId: string) {
  try {
    const owner = await requireOwner();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order || !order.archivedAt) {
      return { success: false, error: "Archived order not found." };
    }

    const msSinceArchive = Date.now() - new Date(order.archivedAt).getTime();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    if (msSinceArchive > threeDaysMs) {
      return {
        success: false,
        error: "Restoration window expired: orders can only be restored within 3 calendar days of archival.",
      };
    }

    await db
      .update(orders)
      .set({
        archivedAt: null,
        restoredAt: new Date(),
        restoredBy: owner.id,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: owner.id,
      actorRole: owner.role,
      action: "RESTORE_ARCHIVED_ORDER",
      entityType: "order",
      entityId: orderId,
      details: { archivedAt: order.archivedAt },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to restore order." };
  }
}
