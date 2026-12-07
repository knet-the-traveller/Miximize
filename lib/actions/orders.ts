"use server";

import { revalidatePath } from "next/cache";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  notifications,
  orderDocuments,
  orderMessages,
  orders,
  payments,
  quotations,
  uploads,
  type ChatAttachment,
  type OrderStatusEntry,
} from "@/lib/db/schema";
import { confirmDeliveryReviewSchema, submitPaymentSchema } from "@/lib/validators/orders";
import { getSessionProfile } from "@/lib/auth/server";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import {
  generateAccessToken,
  getGrantedClientRequests,
  hasClientRequestAccess,
} from "@/lib/auth/client-token";
import {
  cleanupOrderMediaAndMetrics,
  loadReferenceImagesForItems,
  sanitizeAttachments,
} from "@/lib/chat-media";
import { isTrustedUploadUrl } from "@/lib/upload-validation";
import { profiles } from "@/lib/db/schema";

const CLOSED_ORDER_STATUSES = new Set(["Completed", "Cancelled"]);

function isOrderClosedForCustomer(status: string | null | undefined): boolean {
  return Boolean(status && CLOSED_ORDER_STATUSES.has(status));
}

function formatOrderForUi<T extends { history?: OrderStatusEntry[] | null; invoices?: any[] }>(
  o: T
) {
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
export async function getOrdersAction(options?: { clientOnly?: boolean }) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = !options?.clientOnly && (user?.role === "admin" || user?.role === "owner");

    if (isStaff) {
      const results = await db.query.orders.findMany({
        orderBy: [desc(orders.createdAt)],
        with: {
          invoices: true,
          payments: { with: { proofUpload: true } },
          documents: { with: { upload: true } },
        },
      });
      return { success: true, orders: results.map(formatOrderForUi) };
    }

    const { orderIds } = await getGrantedClientRequests();
    if (orderIds.length === 0) {
      return { success: true, orders: [] };
    }

    const results = await db.query.orders.findMany({
      where: inArray(orders.id, orderIds),
      orderBy: [desc(orders.createdAt)],
      with: {
        invoices: true,
        payments: { with: { proofUpload: true } },
        documents: { with: { upload: true } },
      },
    });

    const filtered = results.filter((o) => !isOrderClosedForCustomer(o.status));
    return {
      success: true,
      orders: filtered.map((o) => ({
        ...formatOrderForUi(o),
        accessToken: generateAccessToken("order", o.id),
      })),
    };
  } catch (err: any) {
    return { success: false, orders: [], error: err?.message || "Unable to load orders." };
  }
}

/**
 * Fetches single order by ID with history, invoice, and payment details.
 */
export async function getOrderByIdAction(rawOrderId: string, accessToken?: string | null) {
  const orderId = rawOrderId.trim();
  if (!orderId) {
    return { success: false, error: "Order ID is required." };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));

    if (!hasAccess) {
      return {
        success: false,
        unauthorized: true,
        error:
          "Access denied. Please verify your email with an access code on My Requests or use your secret tracking link.",
      };
    }

    const o = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: {
        invoices: true,
        payments: { with: { proofUpload: true } },
        documents: { with: { upload: true } },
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

    return {
      success: true,
      order: {
        ...formatOrderForUi(o),
        accessToken: generateAccessToken("order", o.id),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load order." };
  }
}

/**
 * Customer submits payment details and optional proof upload.
 */
export async function submitSimulatedPaymentAction(formData: any) {
  const parsed = submitPaymentSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const data = parsed.data;
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("order", data.orderId, data.accessToken));
    if (!hasAccess) {
      return { success: false, error: "Access denied. Please verify access to this order." };
    }

    if (!isTrustedUploadUrl(data.proofKey)) {
      return { success: false, error: "Invalid payment proof upload URL." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, data.orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status === "Pending Review") {
      return { success: false, error: "This order is still pending admin review before payment." };
    }
    if (isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "This order is already closed." };
    }

    const primaryInvoice = order.invoices?.[0];
    const grandTotalNum = Number(order.grandTotal || 0);
    const alreadyPaid = (order.payments || [])
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remainingBalance = Math.max(0, grandTotalNum - alreadyPaid);

    if (remainingBalance <= 0.01) {
      return { success: false, error: "This order is already fully paid." };
    }

    const terms = data.terms || order.paymentArrangement?.terms || "Full Payment";
    const paymentAmount =
      terms === "50% Downpayment / 50% Upon Delivery" && alreadyPaid === 0
        ? Math.round(grandTotalNum * 0.5 * 100) / 100
        : remainingBalance || grandTotalNum;

    let proofUploadId: string | null = null;
    if (data.proofKey) {
      let uploadRow = await db.query.uploads.findFirst({
        where: eq(uploads.objectKey, data.proofKey),
      });
      if (!uploadRow) {
        const [inserted] = await db
          .insert(uploads)
          .values({
            ownerId: order.customerId || null,
            objectKey: data.proofKey,
            fileName: data.proofFileName || `payment-proof-${order.id}`,
            fileSize: 0,
            contentType: "image/jpeg",
            category: "proof_of_payment",
          })
          .returning();
        uploadRow = inserted;
      }
      proofUploadId = uploadRow?.id || null;
    }

    const existingPending = (order.payments || []).find((p) => p.status === "Pending");

    if (existingPending) {
      await db
        .update(payments)
        .set({
          method: data.method,
          scheduleLabel: terms,
          referenceNumber: data.referenceNumber,
          proofUploadId,
          amount: paymentAmount.toFixed(2),
          submittedAt: new Date(),
        })
        .where(eq(payments.id, existingPending.id));
    } else {
      await db.insert(payments).values({
        orderId: order.id,
        invoiceId: primaryInvoice?.id || null,
        method: data.method,
        scheduleLabel: terms,
        referenceNumber: data.referenceNumber,
        proofUploadId,
        amount: paymentAmount.toFixed(2),
        status: "Pending",
        submittedAt: new Date(),
      });
    }

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: order.status,
        note: existingPending
          ? `Customer updated ${terms} payment proof via ${data.method} (Ref: ${data.referenceNumber}). Awaiting admin verification.`
          : `Customer submitted ${terms} payment of ${paymentAmount.toFixed(2)} via ${data.method} (Ref: ${data.referenceNumber}). Awaiting admin verification.`,
        createdAt: new Date().toISOString(),
      },
    ];

    await db
      .update(orders)
      .set({
        paymentArrangement: {
          method: data.method,
          terms,
        },
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    await publishEntityUpdate("order", order.id, "payment_submitted");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit payment." };
  }
}

/**
 * Customer (by Order ID) or staff reads the order conversation.
 */
export async function getOrderMessagesAction(orderId: string, accessToken?: string | null) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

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

    const [messages, refImagesFromSnapshot] = await Promise.all([
      db.query.orderMessages.findMany({
        where: eq(orderMessages.orderId, orderId),
        orderBy: [orderMessages.createdAt],
      }),
      loadReferenceImagesForItems(order.itemsSnapshot),
    ]);

    let referenceImages = refImagesFromSnapshot;
    if (
      referenceImages.length === 0 &&
      order.quotationId &&
      !isOrderClosedForCustomer(order.status)
    ) {
      const linkedQuote = await db.query.quotations.findFirst({
        where: eq(quotations.id, order.quotationId),
        columns: { items: true },
      });
      if (linkedQuote) {
        referenceImages = await loadReferenceImagesForItems(linkedQuote.items);
      }
    }

    return { success: true, messages, referenceImages };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load messages." };
  }
}

/**
 * Customer (by Order ID) or staff sends text and/or images on an active order.
 */
export async function sendOrderMessageAction(
  orderId: string,
  body: string,
  accessToken?: string | null,
  rawAttachments?: ChatAttachment[],
  preferredRole?: "customer" | "admin"
) {
  const message = (body || "").trim();
  const attachments = sanitizeAttachments(rawAttachments);
  if (!message && attachments.length === 0) {
    return { success: false, error: "Message or image attachment is required." };
  }
  if (message.length > 2000) {
    return { success: false, error: "Message must be 2,000 characters or less." };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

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

    const senderRole = isStaff && preferredRole !== "customer" ? "admin" : "customer";
    const [created] = await db
      .insert(orderMessages)
      .values({
        orderId,
        senderProfileId: user?.id || null,
        senderRole,
        body: message,
        attachments,
      })
      .returning();

    await publishChatMessage({
      kind: "order",
      entityId: orderId,
      message: created,
    });

    if (senderRole === "customer") {
      const preview =
        message || `Sent ${attachments.length} image${attachments.length === 1 ? "" : "s"}`;
      await db
        .insert(notifications)
        .values({
          channel: "in_app",
          type: "order_message",
          orderId,
          title: `New message on ${orderId}`,
          message: `${order.customerName}: ${preview.slice(0, 120)}`,
        })
        .catch(() => undefined);
    }

    return { success: true, message: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to send message." };
  }
}

/**
 * Customer attaches an optional Purchase Order (PO) document to an existing order.
 */
export async function uploadOrderPoAction(input: {
  orderId: string;
  url: string;
  publicId?: string | null;
  fileName?: string | null;
  accessToken?: string | null;
}) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("order", input.orderId, input.accessToken));
    if (!hasAccess) {
      return { success: false, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, input.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "Order is already closed." };
    }
    if (!isTrustedUploadUrl(input.url)) {
      return { success: false, error: "Invalid Purchase Order upload URL." };
    }

    let uploadRow = await db.query.uploads.findFirst({
      where: eq(uploads.objectKey, input.url),
    });
    if (!uploadRow) {
      const [inserted] = await db
        .insert(uploads)
        .values({
          ownerId: user?.id || order.customerId || null,
          objectKey: input.url,
          publicId: input.publicId || null,
          fileName: input.fileName || `PO-${order.id}`,
          fileSize: 0,
          contentType: "application/octet-stream",
          category: "purchase_order",
        })
        .returning();
      uploadRow = inserted;
    }

    if (uploadRow) {
      await db.insert(orderDocuments).values({
        orderId: order.id,
        type: "po",
        title: input.fileName || "Purchase Order",
        uploadId: uploadRow.id,
        status: "pending",
        uploadedBy: user?.id || order.customerId || null,
      });
    }

    await publishEntityUpdate("order", order.id, "po_uploaded");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to attach Purchase Order." };
  }
}

/**
 * Customer confirms order delivery and submits their star rating & review,
 * marking the order Completed and recording the review.
 */
export async function confirmOrderDeliveryAndReviewAction(input: {
  orderId: string;
  rating: number;
  comment?: string;
  accessToken?: string | null;
}) {
  const parsed = confirmDeliveryReviewSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid review input." };
  }

  try {
    const data = parsed.data;
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("order", data.orderId, data.accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, data.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Shipped" && order.status !== "Delivered") {
      return {
        success: false,
        error: "Delivery confirmation and review are available once your order has shipped.",
      };
    }

    const cleanComment = (data.comment || "").trim();
    const submittedAt = new Date().toISOString();
    const reviewRecord = {
      rating: data.rating,
      comment: cleanComment,
      submittedAt,
      approvedForPublic: false,
    };

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: "Completed",
        note: cleanComment
          ? `Customer confirmed receipt and submitted a ${data.rating}/5 review: "${cleanComment}"`
          : `Customer confirmed order receipt and rated ${data.rating}/5 stars.`,
        createdAt: submittedAt,
        actorId: user?.id,
      },
    ];

    await db
      .update(orders)
      .set({
        status: "Completed",
        customerReview: reviewRecord,
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    await cleanupOrderMediaAndMetrics(order.id, "Completed", order.status);

    if (order.customerId) {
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

    await db
      .insert(notifications)
      .values({
        channel: "in_app",
        type: "order_reviewed",
        orderId: order.id,
        title: `Order ${order.id} confirmed & reviewed (${data.rating}★)`,
        message: cleanComment
          ? `${order.customerName}: "${cleanComment.slice(0, 120)}"`
          : `${order.customerName} confirmed delivery with a ${data.rating}/5 rating.`,
      })
      .catch(() => undefined);

    await revalidatePath("/");
    await publishEntityUpdate("order", order.id, "order_completed_reviewed");

    return { success: true, review: reviewRecord };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit order confirmation & review." };
  }
}

/**
 * Customer cancels an order before payment confirmation / production begins.
 * Allowed while status is "Pending Review" or "Pending Payment".
 */
export async function cancelCustomerOrderAction(input: {
  orderId: string;
  reason?: string;
  accessToken?: string | null;
}) {
  try {
    const orderId = (input.orderId || "").trim();
    if (!orderId) {
      return { success: false, error: "Order ID is required." };
    }

    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("order", orderId, input.accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { payments: true },
    });
    if (!order) {
      return { success: false, error: "Order not found." };
    }

    if (order.status !== "Pending Review" && order.status !== "Pending Payment") {
      return {
        success: false,
        error: `Orders in "${order.status}" status can no longer be cancelled online. Please message our team in the order chat.`,
      };
    }

    const hasConfirmedPayment = (order.payments || []).some((p) => p.status === "Confirmed");
    if (hasConfirmedPayment) {
      return {
        success: false,
        error: "This order already has a confirmed payment. Please message our team in the order chat for assistance.",
      };
    }

    const cleanReason = (input.reason || "").trim().slice(0, 500);
    const nowIso = new Date().toISOString();
    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: "Cancelled",
        note: cleanReason
          ? `Order cancelled by customer: ${cleanReason}`
          : "Order cancelled by customer.",
        createdAt: nowIso,
        actorId: user?.id,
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

    if (order.customerId) {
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

    await db
      .insert(notifications)
      .values({
        channel: "in_app",
        type: "order_cancelled",
        orderId: order.id,
        title: `Order ${order.id} cancelled by customer`,
        message: cleanReason
          ? `${order.customerName} cancelled: ${cleanReason.slice(0, 120)}`
          : `${order.customerName} cancelled their order.`,
      })
      .catch(() => undefined);

    await publishEntityUpdate("order", order.id, "order_cancelled");
    if (order.quotationId) {
      await publishEntityUpdate("quotation", order.quotationId, "quotation_declined");
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to cancel order." };
  }
}
