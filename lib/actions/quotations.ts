"use server";

import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  inquiries,
  invoices,
  notifications,
  orderMessages,
  orders,
  quotationMessages,
  quotations,
  type ChatAttachment,
} from "@/lib/db/schema";
import { requestRevisionSchema } from "@/lib/validators/quotations";
import { getSessionProfile } from "@/lib/auth/server";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import {
  generateAccessToken,
  getGrantedClientRequests,
  grantClientRequestAccess,
  hasClientRequestAccess,
} from "@/lib/auth/client-token";
import {
  cleanupAndDeleteQuotation,
  loadReferenceImagesForItems,
  sanitizeAttachments,
  sweepExpiredAndDeclinedQuotations,
} from "@/lib/chat-media";
import { generateNextOrderId, getEstimatedShippingFee } from "./order-helpers";

/**
 * Fetches all quotations for current customer or admin.
 */
export async function getQuotationsAction(options?: { clientOnly?: boolean }) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = !options?.clientOnly && (user?.role === "admin" || user?.role === "owner");

    await sweepExpiredAndDeclinedQuotations().catch(() => 0);

    if (isStaff) {
      const results = await db.query.quotations.findMany({
        orderBy: [desc(quotations.createdAt)],
      });
      return { success: true, quotations: results };
    }

    const { quotationIds } = await getGrantedClientRequests();
    if (quotationIds.length === 0) {
      return { success: true, quotations: [] };
    }

    const results = await db.query.quotations.findMany({
      where: inArray(quotations.id, quotationIds),
      orderBy: [desc(quotations.createdAt)],
    });

    return {
      success: true,
      quotations: results.map((q) => ({
        ...q,
        accessToken: generateAccessToken("quotation", q.id),
      })),
    };
  } catch (err: any) {
    return { success: false, quotations: [], error: err?.message || "Unable to load quotations." };
  }
}

/**
 * Fetches a single quotation by ID with its items.
 */
export async function getQuotationByIdAction(id: string, accessToken?: string | null) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("quotation", id, accessToken));

    if (!hasAccess) {
      return {
        success: false,
        unauthorized: true,
        error:
          "Access denied. Please verify your email with an access code on My Requests or use your secret tracking link.",
      };
    }

    const q = await db.query.quotations.findFirst({
      where: eq(quotations.id, id),
    });

    if (!q) {
      return { success: false, error: "Quotation not found." };
    }

    if (
      q.status !== "Accepted" &&
      (q.status === "Declined" ||
        q.status === "Expired" ||
        (q.validUntil && new Date(q.validUntil).getTime() < Date.now()))
    ) {
      const reason = q.status === "Declined" ? "Declined" : "Expired";
      await cleanupAndDeleteQuotation(q.id, reason).catch(() => undefined);
      return {
        success: false,
        error: `This quotation has ${reason.toLowerCase()} and been removed.`,
      };
    }

    const linkedOrder = await db.query.orders.findFirst({
      where: eq(orders.quotationId, q.id),
      columns: { id: true, status: true },
    });

    return {
      success: true,
      quotation: {
        ...q,
        accessToken: generateAccessToken("quotation", q.id),
        orderId: linkedOrder?.id || null,
        orderStatus: linkedOrder?.status || null,
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load quotation." };
  }
}

/** Reads the customer/admin conversation for a submitted quotation. */
export async function getQuotationMessagesAction(quotationId: string, accessToken?: string | null) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const quote = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
    });
    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    const [messages, referenceImages] = await Promise.all([
      db.query.quotationMessages.findMany({
        where: eq(quotationMessages.quotationId, quotationId),
        orderBy: [quotationMessages.createdAt],
      }),
      loadReferenceImagesForItems(quote.items),
    ]);
    return { success: true, messages, referenceImages };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load messages." };
  }
}

/** Lets a customer or admin send text and/or images on a quotation before it becomes an order. */
export async function sendQuotationMessageAction(
  quotationId: string,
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
    const hasAccess =
      isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const quote = await db.query.quotations.findFirst({ where: eq(quotations.id, quotationId) });
    if (!quote) return { success: false, error: "Quotation not found." };

    const senderRole = isStaff && preferredRole !== "customer" ? "admin" : "customer";
    const [created] = await db
      .insert(quotationMessages)
      .values({
        quotationId,
        senderProfileId: user?.id || null,
        senderRole,
        body: message,
        attachments,
      })
      .returning();

    await publishChatMessage({
      kind: "quotation",
      entityId: quotationId,
      message: created,
    });

    if (senderRole === "customer") {
      const preview =
        message || `Sent ${attachments.length} image${attachments.length === 1 ? "" : "s"}`;
      await db
        .insert(notifications)
        .values({
          channel: "in_app",
          type: "quotation_message",
          title: `New message on ${quotationId}`,
          message: `${quote.customerName}: ${preview.slice(0, 120)}`,
        })
        .catch(() => undefined);
    }

    return { success: true, message: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to send message." };
  }
}

/**
 * Customer accepts a quotation -> Converts into Order, Invoice, and Status History.
 */
export async function acceptQuotationAction(quotationId: string, accessToken?: string | null) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const quote = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
    });

    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    if (quote.validUntil && new Date(quote.validUntil).getTime() < Date.now()) {
      return { success: false, error: "This quotation has expired." };
    }

    if (quote.status !== "Quoted" && quote.status !== "Submitted") {
      return {
        success: false,
        error: `Quotation cannot be accepted while in '${quote.status}' status.`,
      };
    }

    const { orderId } = await generateNextOrderId();
    const invoiceId = orderId;

    const subtotal = quote.adminSubtotal || quote.estimatedTotal;
    const shippingFee =
      quote.adminShippingFee || String(getEstimatedShippingFee(quote.shippingRegion));
    const grandTotal = quote.adminGrandTotal || String(Number(subtotal) + Number(shippingFee));

    const itemsSnapshot = (quote.items || []).map((i) => ({
      ...i,
      unitPrice: Number(i.adminUnitPrice || i.estimatedUnitPrice),
      subtotal: Number(i.adminSubtotal || i.estimatedSubtotal),
    }));

    await db
      .update(quotations)
      .set({ status: "Accepted", updatedAt: new Date() })
      .where(eq(quotations.id, quotationId));

    if (quote.inquiryId) {
      await db
        .update(inquiries)
        .set({ status: "Confirmed", updatedAt: new Date() })
        .where(eq(inquiries.id, quote.inquiryId))
        .catch(() => undefined);
    }

    try {
      await db.insert(orders).values({
        id: orderId,
        quotationId: quote.id,
        customerId: quote.customerId || user?.id || null,
        customerName: quote.customerName,
        company: quote.company,
        email: quote.email,
        phone: quote.phone,
        shippingStreet: quote.shippingStreet,
        shippingCity: quote.shippingCity,
        shippingRegion: quote.shippingRegion,
        shippingPostalCode: quote.shippingPostalCode,
        status: "Pending Payment",
        stockDeducted: false,
        subtotal,
        shippingFee,
        grandTotal,
        estimatedDelivery: quote.estimatedDelivery || null,
        itemsSnapshot,
        history: [
          {
            status: "Pending Payment",
            note: `Order generated from accepted quotation ${quote.id}. Awaiting payment.`,
            createdAt: new Date().toISOString(),
            actorId: user?.id,
          },
        ],
      });

      await db.insert(invoices).values({
        id: invoiceId,
        orderId,
        amountDue: grandTotal,
        status: "Unpaid",
        items: itemsSnapshot.map((i) => ({
          productId: i.productId || undefined,
          productName: i.productName,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          totalPrice: i.subtotal,
        })),
      });

      const priorMessages = await db.query.quotationMessages.findMany({
        where: eq(quotationMessages.quotationId, quotationId),
        orderBy: [quotationMessages.createdAt],
      });
      if (priorMessages.length > 0) {
        await db.insert(orderMessages).values(
          priorMessages.map((msg) => ({
            orderId,
            senderProfileId: msg.senderProfileId,
            senderRole: msg.senderRole,
            body: msg.body,
            attachments: msg.attachments || [],
            readAt: msg.readAt,
            createdAt: msg.createdAt,
          }))
        );
      }
    } catch (error) {
      await db.delete(orders).where(eq(orders.id, orderId)).catch(() => undefined);
      await db
        .update(quotations)
        .set({ status: quote.status, updatedAt: new Date() })
        .where(eq(quotations.id, quotationId))
        .catch(() => undefined);
      throw error;
    }

    await db
      .insert(notifications)
      .values({
        channel: "in_app",
        type: "new_order_confirmed",
        orderId,
        title: `New order confirmed: ${orderId}`,
        message: `${quote.customerName} accepted quotation ${quote.id} and created order ${orderId}.`,
      })
      .catch(() => undefined);

    await grantClientRequestAccess("order", orderId);
    await publishEntityUpdate("quotation", quotationId, "quotation_accepted");
    await publishEntityUpdate("order", orderId, "order_created");

    return {
      success: true,
      orderId,
      accessToken: generateAccessToken("order", orderId),
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to accept quotation.",
    };
  }
}

/**
 * Customer (or staff) declines a quotation -> permanently deletes the quotation,
 * inquiry, chat, and images while recording the declined count in business_metrics.
 */
export async function declineQuotationAction(quotationId: string, accessToken?: string | null) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const res = await cleanupAndDeleteQuotation(quotationId, "Declined");
    if (!res.deleted) {
      return { success: false, error: "Quotation could not be declined or was already accepted." };
    }

    await publishEntityUpdate("quotation", quotationId, "quotation_declined");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to decline quotation." };
  }
}

/**
 * Customer requests a revision with notes.
 */
export async function requestRevisionAction(data: {
  quotationId: string;
  revisionNotes: string;
  accessToken?: string | null;
}) {
  const parsed = requestRevisionSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess =
      isStaff ||
      (await hasClientRequestAccess(
        "quotation",
        parsed.data.quotationId,
        parsed.data.accessToken
      ));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    await db
      .update(quotations)
      .set({
        status: "Revision Requested",
        revisionNotes: parsed.data.revisionNotes,
        updatedAt: new Date(),
      })
      .where(eq(quotations.id, parsed.data.quotationId));

    await publishEntityUpdate("quotation", parsed.data.quotationId, "revision_requested");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit revision request." };
  }
}
