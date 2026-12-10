"use server";

import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  inquiries,
  invoices,
  orderMessages,
  orders,
  quotationMessages,
  quotations,
  type ChatAttachment,
  type OrderStatusEntry,
} from "@/lib/db/schema";
import { requestRevisionSchema } from "@/lib/validators/quotations";
import { getSessionProfile } from "@/lib/auth/server";
import { resolveEntityAccess } from "@/lib/auth/entity-access";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import { sendOrderUpdateEmail } from "@/lib/email/mailer";
import {
  generateAccessToken,
  getGrantedClientRequests,
  grantClientRequestAccess,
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
    const { hasAccess } = await resolveEntityAccess("quotation", id, accessToken);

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
      q.status !== "Declined" &&
      (q.status === "Expired" ||
        (q.validUntil && new Date(q.validUntil).getTime() < Date.now()))
    ) {
      await cleanupAndDeleteQuotation(q.id, "Expired").catch(() => undefined);
      return {
        success: false,
        error: "This quotation has expired and been removed.",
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
    const { hasAccess } = await resolveEntityAccess("quotation", quotationId, accessToken);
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
    const { user, isStaff, hasAccess } = await resolveEntityAccess(
      "quotation",
      quotationId,
      accessToken
    );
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
    const { user, hasAccess } = await resolveEntityAccess("quotation", quotationId, accessToken);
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

    const [claimed] = await db
      .update(quotations)
      .set({ status: "Accepted", updatedAt: new Date() })
      .where(
        and(
          eq(quotations.id, quotationId),
          inArray(quotations.status, ["Quoted", "Submitted"])
        )
      )
      .returning({ id: quotations.id });

    if (!claimed) {
      return {
        success: false,
        error: "Quotation has already been accepted or can no longer be accepted.",
      };
    }

    const { orderId, invoiceId } = await generateNextOrderId();

    const subtotal = quote.adminSubtotal || quote.estimatedTotal;
    const shippingFee =
      quote.adminShippingFee || String(getEstimatedShippingFee(quote.shippingRegion));
    const grandTotal = quote.adminGrandTotal || String(Number(subtotal) + Number(shippingFee));

    const itemsSnapshot = (quote.items || []).map((i) => ({
      ...i,
      unitPrice: Number(i.adminUnitPrice || i.estimatedUnitPrice),
      subtotal: Number(i.adminSubtotal || i.estimatedSubtotal),
    }));

    try {
      if (quote.inquiryId) {
        await db
          .update(inquiries)
          .set({ status: "Confirmed", updatedAt: new Date() })
          .where(eq(inquiries.id, quote.inquiryId))
          .catch(() => undefined);
      }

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
        status: "Agreement and Purchase Order",
        stockDeducted: false,
        subtotal,
        shippingFee,
        grandTotal,
        estimatedDelivery: quote.estimatedDelivery || null,
        itemsSnapshot,
        history: [
          {
            status: "Agreement and Purchase Order",
            note: `Order generated from accepted quotation ${quote.id}. Awaiting agreement & PO verification.`,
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

      const welcomeBody = `Order update: Order ${orderId} has been created from your accepted quotation.\nNext step: Please sign your Purchase Order (PO) using the Sign / Submit PO button at the top (or in the Purchase Order & Signature section) so our team can proceed.`;
      await db.insert(orderMessages).values({
        orderId,
        senderProfileId: null,
        senderRole: "admin",
        body: welcomeBody,
        attachments: [],
      });

      void sendOrderUpdateEmail({
        to: quote.email,
        orderId,
        subject: `Order ${orderId} Created — Action Required: Sign Purchase Order`,
        heading: `Order ${orderId} Created`,
        message: welcomeBody,
        ctaLabel: "Open Order & Sign PO",
        ctaPath: `/orders/${orderId}`,
      }).catch(() => undefined);
    } catch (error) {
      await db.delete(orders).where(eq(orders.id, orderId)).catch(() => undefined);
      await db
        .update(quotations)
        .set({ status: quote.status, updatedAt: new Date() })
        .where(eq(quotations.id, quotationId))
        .catch(() => undefined);
      throw error;
    }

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
 * Customer or staff declines a quotation -> updates status to "Declined" and records
 * declinedAt, declinedBy, and optional declineReason while preserving all quotation data.
 */
export async function declineQuotationAction(
  quotationId: string,
  accessToken?: string | null,
  reason?: string | null
) {
  try {
    const { user, isStaff, hasAccess } = await resolveEntityAccess(
      "quotation",
      quotationId,
      accessToken
    );
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const quote = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
    });

    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    if (quote.status === "Accepted") {
      return { success: false, error: "Accepted quotations cannot be declined." };
    }

    if (quote.status === "Declined") {
      return { success: false, error: "This quotation is already declined." };
    }

    const now = new Date();
    const cleanReason =
      typeof reason === "string" && reason.trim().length > 0
        ? reason.trim().slice(0, 1000)
        : null;
    const declinedBy =
      isStaff && user
        ? user.fullName || user.email || user.id
        : user
        ? user.fullName || user.email || "Customer"
        : quote.customerName || "Customer";

    // Find any linked orders (via quotationId or matching ID) that are not already Cancelled
    const linkedOrders = await db
      .select()
      .from(orders)
      .where(or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)));

    const ordersToCancel = linkedOrders
      .filter((o) => o.status !== "Cancelled")
      .map((o) => {
        const noteParts = [`Cancelled – quotation declined by ${declinedBy}`];
        if (cleanReason) {
          noteParts.push(`Reason: ${cleanReason}`);
        }
        const cancelEntry: OrderStatusEntry = {
          status: "Cancelled",
          note: noteParts.join(". "),
          createdAt: now.toISOString(),
          actorId: user?.id,
        };
        const nextHistory: OrderStatusEntry[] = [...(o.history || []), cancelEntry];
        return { order: o, nextHistory };
      });

    // Execute quotation decline and linked order cancellation atomically in a single transaction
    const [updatedQuotes, ...cancelledOrderRows] = await db.batch([
      db
        .update(quotations)
        .set({
          status: "Declined",
          declinedAt: now,
          declinedBy,
          declineReason: cleanReason,
          updatedAt: now,
        })
        .where(and(eq(quotations.id, quotationId), ne(quotations.status, "Declined")))
        .returning(),
      ...ordersToCancel.map(({ order: linkedOrder, nextHistory }) =>
        db
          .update(orders)
          .set({
            status: "Cancelled",
            history: nextHistory,
            updatedAt: now,
          })
          .where(and(eq(orders.id, linkedOrder.id), ne(orders.status, "Cancelled")))
          .returning()
      ),
    ]);

    const updated = updatedQuotes?.[0];
    if (!updated || updated.status !== "Declined") {
      return {
        success: false,
        affectedRows: 0,
        error: "Failed to persist quotation decline in the database (0 rows updated).",
      };
    }

    const cancelledOrders = cancelledOrderRows
      .flatMap((rows) => rows || [])
      .filter(Boolean);

    await publishEntityUpdate("quotation", quotationId, "quotation_declined");
    for (const cancelledOrder of cancelledOrders) {
      await publishEntityUpdate("order", cancelledOrder.id, "order_cancelled");
    }

    return {
      success: true,
      affectedRows: updatedQuotes.length,
      quotation: updated,
      cancelledOrders,
    };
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
    const { hasAccess } = await resolveEntityAccess(
      "quotation",
      parsed.data.quotationId,
      parsed.data.accessToken
    );
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const existing = await db.query.quotations.findFirst({
      where: eq(quotations.id, parsed.data.quotationId),
      columns: { id: true, status: true },
    });
    if (!existing) {
      return { success: false, error: "Quotation not found." };
    }
    if (existing.status === "Declined" || existing.status === "Accepted") {
      return {
        success: false,
        error: `Cannot request a revision on a ${existing.status.toLowerCase()} quotation.`,
      };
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
