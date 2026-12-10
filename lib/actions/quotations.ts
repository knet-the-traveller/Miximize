"use server";

import { and, desc, eq, gte, inArray, ne, or } from "drizzle-orm";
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
  type QuotationHistoryEntry,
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
  loadReferenceImagesForItems,
  sanitizeAttachments,
  sweepExpiredAndDeclinedQuotations,
} from "@/lib/chat-media";
import { formatPHP } from "@/lib/utils";
import { getOrderCompletionDate } from "@/components/admin/types";
import { generateNextOrderId, getEstimatedShippingFee } from "./order-helpers";

const QUOTATION_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,49}$/i;
const MAX_REASON_LENGTH = 1000;

function getNextStepForAcceptedOrder(orderStatus: string | null | undefined): string {
  if (orderStatus === "Payment") {
    return "Proceed to submit your payment on your order page.";
  }
  if (orderStatus === "Pre-Production") {
    return "Our team is preparing your pre-production mockup and proof.";
  }
  return "Please review and sign your Purchase Order (PO) on your order page so our team can proceed to payment and production.";
}

function buildPricingSnapshotEntry(
  quote: typeof quotations.$inferSelect,
  fallbackIso: string
): QuotationHistoryEntry | null {
  if (!quote.adminGrandTotal) return null;
  return {
    action: "quoted",
    status: "Quoted",
    actorRole: "admin",
    actorName: "Miximize Marketing",
    note: quote.adminNotes || null,
    subtotal: quote.adminSubtotal || quote.estimatedTotal,
    shippingFee: quote.adminShippingFee ?? "0",
    discount: quote.adminDiscount ?? "0",
    grandTotal: quote.adminGrandTotal,
    validUntil: quote.validUntil ? new Date(quote.validUntil).toISOString() : null,
    estimatedDelivery: quote.estimatedDelivery || null,
    itemPricings: (quote.items || []).map((item) => ({
      itemId: item.id,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: String(item.adminUnitPrice || item.estimatedUnitPrice || "0"),
      subtotal: String(item.adminSubtotal || item.estimatedSubtotal || "0"),
    })),
    createdAt: quote.updatedAt ? new Date(quote.updatedAt).toISOString() : fallbackIso,
  };
}

async function postBuyerQuoteChatMessagesWithRetry(params: {
  quotationId: string;
  orderId: string | null;
  senderProfileId: string | null;
  body: string;
}): Promise<{
  quotationChatMessage: typeof quotationMessages.$inferSelect | null;
  orderChatMessage: typeof orderMessages.$inferSelect | null;
  failed: boolean;
}> {
  let quotationChatMessage: typeof quotationMessages.$inferSelect | null = null;
  let orderChatMessage: typeof orderMessages.$inferSelect | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (!quotationChatMessage) {
        const [createdQuoteMsg] = await db
          .insert(quotationMessages)
          .values({
            quotationId: params.quotationId,
            senderProfileId: params.senderProfileId,
            senderRole: "customer",
            body: params.body,
            attachments: [],
          })
          .returning();
        if (!createdQuoteMsg) {
          throw new Error("Failed to insert quotation chat message.");
        }
        quotationChatMessage = createdQuoteMsg;
        await publishChatMessage({
          kind: "quotation",
          entityId: params.quotationId,
          message: createdQuoteMsg,
        });
      }

      if (params.orderId && !orderChatMessage) {
        const [createdOrderMsg] = await db
          .insert(orderMessages)
          .values({
            orderId: params.orderId,
            senderProfileId: params.senderProfileId,
            senderRole: "customer",
            body: params.body,
            attachments: [],
          })
          .returning();
        if (!createdOrderMsg) {
          throw new Error("Failed to insert order chat message.");
        }
        orderChatMessage = createdOrderMsg;
        await publishChatMessage({
          kind: "order",
          entityId: params.orderId,
          message: createdOrderMsg,
        });
      }

      return { quotationChatMessage, orderChatMessage, failed: false };
    } catch (err) {
      if (attempt === 1) {
        console.error(
          `[postBuyerQuoteChatMessagesWithRetry] Failed to post buyer quote chat message for ${params.quotationId}:`,
          err
        );
      }
    }
  }

  return { quotationChatMessage, orderChatMessage, failed: true };
}

/**
 * Fetches all quotations for current customer or admin.
 */
export async function getQuotationsAction(options?: { clientOnly?: boolean }) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = !options?.clientOnly && (user?.role === "admin" || user?.role === "owner");

    await sweepExpiredAndDeclinedQuotations().catch(() => 0);

    if (isStaff) {
      const [results, orderRows] = await Promise.all([
        db.query.quotations.findMany({
          orderBy: [desc(quotations.createdAt)],
        }),
        db
          .select({
            id: orders.id,
            quotationId: orders.quotationId,
            status: orders.status,
            history: orders.history,
            updatedAt: orders.updatedAt,
          })
          .from(orders),
      ]);

      const orderByQuoteId = new Map<string, (typeof orderRows)[number]>();
      for (const o of orderRows) {
        if (o.quotationId) orderByQuoteId.set(o.quotationId, o);
        if (!orderByQuoteId.has(o.id)) orderByQuoteId.set(o.id, o);
      }

      return {
        success: true,
        quotations: results.map((q) => {
          const linked = orderByQuoteId.get(q.id) || null;
          return {
            ...q,
            orderId: linked?.id || null,
            orderStatus: linked?.status || null,
            orderCompletedAt: getOrderCompletionDate(linked),
          };
        }),
      };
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
export async function getQuotationByIdAction(id: string, _accessToken?: string | null) {
  try {
    const quotationId = (id || "").trim();
    if (!quotationId || !QUOTATION_ID_REGEX.test(quotationId)) {
      return { success: false, error: "Invalid quotation ID." };
    }

    const [q, linkedOrder] = await Promise.all([
      db.query.quotations.findFirst({
        where: eq(quotations.id, quotationId),
      }),
      db.query.orders.findFirst({
        where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
        columns: { id: true, status: true, history: true, updatedAt: true },
      }),
    ]);

    if (!q) {
      return { success: false, error: "Quotation not found." };
    }

    const isExpired =
      q.status === "Expired" ||
      (q.status === "Quoted" &&
        Boolean(q.validUntil) &&
        new Date(q.validUntil!).getTime() < Date.now());

    return {
      success: true,
      quotation: {
        ...q,
        status: isExpired ? "Expired" : q.status,
        isExpired,
        history: Array.isArray(q.history) ? q.history : [],
        accessToken: generateAccessToken("quotation", q.id),
        orderId: linkedOrder?.id || null,
        orderStatus: linkedOrder?.status || null,
        orderCompletedAt: getOrderCompletionDate(linkedOrder),
        orderAccessToken: linkedOrder ? generateAccessToken("order", linkedOrder.id) : null,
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
      return {
        success: false,
        unauthorized: true,
        error: "Access denied.",
      };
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
      return {
        success: false,
        unauthorized: true,
        error: "Access denied.",
      };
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
 * Customer accepts a quotation -> Updates status to Accepted, advances/creates linked order,
 * and posts a buyer-side "QUOTE UPDATE" chat message.
 */
export async function acceptQuotationAction(
  rawQuotationId: string,
  _accessToken?: string | null,
  options?: { expectedUpdatedAt?: string | null; requireQuoted?: boolean }
) {
  try {
    const quotationId = (rawQuotationId || "").trim();
    if (!quotationId || !QUOTATION_ID_REGEX.test(quotationId)) {
      return { success: false, error: "Invalid quotation ID." };
    }

    const [quote, linkedOrder] = await Promise.all([
      db.query.quotations.findFirst({
        where: eq(quotations.id, quotationId),
      }),
      db.query.orders.findFirst({
        where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
        with: { invoices: true },
      }),
    ]);

    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    // Idempotent handling: accepting an already-accepted quote returns current state without duplicating
    if (quote.status === "Accepted") {
      const existingOrderId = linkedOrder?.id || null;
      const existingOrderToken = existingOrderId
        ? generateAccessToken("order", existingOrderId)
        : null;
      return {
        success: true,
        alreadyAccepted: true,
        orderId: existingOrderId,
        accessToken: existingOrderToken,
        nextStep: getNextStepForAcceptedOrder(linkedOrder?.status),
        quotation: {
          ...quote,
          history: Array.isArray(quote.history) ? quote.history : [],
          orderId: existingOrderId,
          orderStatus: linkedOrder?.status || null,
          orderAccessToken: existingOrderToken,
        },
        quotationChatMessage: null,
        orderChatMessage: null,
        notificationFailed: false,
        notificationRetryPayload: null,
      };
    }

    if (
      quote.status === "Expired" ||
      (quote.validUntil && new Date(quote.validUntil).getTime() < Date.now())
    ) {
      return { success: false, expired: true, error: "This quotation has expired." };
    }

    const allowedStatuses = options?.requireQuoted ? ["Quoted"] : ["Quoted", "Submitted"];
    if (!allowedStatuses.includes(quote.status)) {
      return {
        success: false,
        stale: true,
        currentStatus: quote.status,
        error: "This quote was updated. Please review the latest version",
      };
    }

    if (
      options?.expectedUpdatedAt &&
      new Date(quote.updatedAt).getTime() !== new Date(options.expectedUpdatedAt).getTime()
    ) {
      return {
        success: false,
        stale: true,
        error: "This quote was updated. Please review the latest version",
      };
    }

    const now = new Date();
    const subtotal = quote.adminSubtotal || quote.estimatedTotal;
    const shippingFee =
      quote.adminShippingFee || String(getEstimatedShippingFee(quote.shippingRegion));
    const discount = quote.adminDiscount || "0";
    const grandTotal =
      quote.adminGrandTotal ||
      String(Math.max(0, Number(subtotal) + Number(shippingFee) - Number(discount)));

    const existingHistory: QuotationHistoryEntry[] = Array.isArray(quote.history)
      ? [...quote.history]
      : [];
    if (!existingHistory.some((h) => h.action === "quoted" || h.action === "revised")) {
      const snap = buildPricingSnapshotEntry(quote, now.toISOString());
      if (snap) existingHistory.push(snap);
    }

    const nextQuoteHistory: QuotationHistoryEntry[] = [
      ...existingHistory,
      {
        action: "accepted",
        status: "Accepted",
        actorRole: "customer",
        actorName: "Customer",
        subtotal,
        shippingFee,
        discount,
        grandTotal,
        createdAt: now.toISOString(),
      },
    ];

    const itemsSnapshot = (quote.items || []).map((i) => ({
      ...i,
      unitPrice: Number(i.adminUnitPrice || i.estimatedUnitPrice),
      subtotal: Number(i.adminSubtotal || i.estimatedSubtotal),
    }));

    const claimConditions = [
      eq(quotations.id, quotationId),
      inArray(quotations.status, allowedStatuses as ("Quoted" | "Submitted")[]),
      ...(options?.expectedUpdatedAt ? [eq(quotations.updatedAt, quote.updatedAt)] : []),
    ];

    // Case 1: Linked order already exists (e.g., direct checkout quotation)
    if (linkedOrder && linkedOrder.status !== "Cancelled") {
      const nextStep = getNextStepForAcceptedOrder(linkedOrder.status);
      const nextOrderHistory: OrderStatusEntry[] = [
        ...(linkedOrder.history || []),
        {
          status: linkedOrder.status,
          note: `Customer accepted formal quotation ${quote.id} (${formatPHP(grandTotal)}).`,
          createdAt: now.toISOString(),
        },
      ];

      const primaryInvoice = linkedOrder.invoices?.[0];
      const [updatedQuoteRows] = await db.batch([
        db
          .update(quotations)
          .set({
            status: "Accepted",
            history: nextQuoteHistory,
            updatedAt: now,
          })
          .where(and(...claimConditions))
          .returning(),
        db
          .update(orders)
          .set({
            subtotal,
            shippingFee,
            grandTotal,
            itemsSnapshot,
            history: nextOrderHistory,
            ...(quote.estimatedDelivery ? { estimatedDelivery: quote.estimatedDelivery } : {}),
            updatedAt: now,
          })
          .where(eq(orders.id, linkedOrder.id))
          .returning(),
        ...(primaryInvoice
          ? [
              db
                .update(invoices)
                .set({
                  amountDue: grandTotal,
                  items: itemsSnapshot.map((i) => ({
                    productId: i.productId || undefined,
                    productName: i.productName,
                    quantity: i.quantity,
                    unitPrice: i.unitPrice,
                    totalPrice: i.subtotal,
                  })),
                  updatedAt: now,
                })
                .where(eq(invoices.id, primaryInvoice.id)),
            ]
          : []),
        ...(quote.inquiryId
          ? [
              db
                .update(inquiries)
                .set({ status: "Confirmed", updatedAt: now })
                .where(eq(inquiries.id, quote.inquiryId)),
            ]
          : []),
      ]);

      const updatedQuote = updatedQuoteRows?.[0];
      if (!updatedQuote || updatedQuote.status !== "Accepted") {
        // Re-check if a concurrent double-click already accepted this quote
        const latest = await db.query.quotations.findFirst({
          where: eq(quotations.id, quotationId),
        });
        if (latest?.status === "Accepted") {
          const existingToken = generateAccessToken("order", linkedOrder.id);
          return {
            success: true,
            alreadyAccepted: true,
            orderId: linkedOrder.id,
            accessToken: existingToken,
            nextStep,
            quotation: {
              ...latest,
              orderId: linkedOrder.id,
              orderStatus: linkedOrder.status,
              orderAccessToken: existingToken,
            },
            quotationChatMessage: null,
            orderChatMessage: null,
            notificationFailed: false,
            notificationRetryPayload: null,
          };
        }
        return {
          success: false,
          stale: true,
          error: "This quote was updated. Please review the latest version",
        };
      }

      const acceptChatBody = [
        `Quote update: ${quotationId} was accepted by the customer.`,
        `Total: ${formatPHP(grandTotal)}`,
        `Next step: ${nextStep}`,
      ].join("\n");

      const chatResult = await postBuyerQuoteChatMessagesWithRetry({
        quotationId,
        orderId: linkedOrder.id,
        senderProfileId: null,
        body: acceptChatBody,
      });

      await grantClientRequestAccess("order", linkedOrder.id);
      await publishEntityUpdate("quotation", quotationId, "quotation_accepted");
      await publishEntityUpdate("order", linkedOrder.id, "order_updated");

      return {
        success: true,
        orderId: linkedOrder.id,
        accessToken: generateAccessToken("order", linkedOrder.id),
        nextStep,
        quotation: {
          ...updatedQuote,
          orderId: linkedOrder.id,
          orderStatus: linkedOrder.status,
          orderAccessToken: generateAccessToken("order", linkedOrder.id),
        },
        quotationChatMessage: chatResult.quotationChatMessage,
        orderChatMessage: chatResult.orderChatMessage,
        notificationFailed: chatResult.failed,
        notificationRetryPayload: chatResult.failed
          ? { quotationId, orderId: linkedOrder.id, body: acceptChatBody }
          : null,
      };
    }

    // Case 2: Standalone quotation -> create new order, invoice, and migrate chat messages
    const [claimed] = await db
      .update(quotations)
      .set({ status: "Accepted", history: nextQuoteHistory, updatedAt: now })
      .where(and(...claimConditions))
      .returning();

    if (!claimed) {
      const latest = await db.query.quotations.findFirst({
        where: eq(quotations.id, quotationId),
      });
      if (latest?.status === "Accepted") {
        const createdOrder = await db.query.orders.findFirst({
          where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
          columns: { id: true, status: true },
        });
        const existingToken = createdOrder ? generateAccessToken("order", createdOrder.id) : null;
        return {
          success: true,
          alreadyAccepted: true,
          orderId: createdOrder?.id || null,
          accessToken: existingToken,
          nextStep: getNextStepForAcceptedOrder(createdOrder?.status),
          quotation: {
            ...latest,
            orderId: createdOrder?.id || null,
            orderStatus: createdOrder?.status || null,
            orderAccessToken: existingToken,
          },
          quotationChatMessage: null,
          orderChatMessage: null,
          notificationFailed: false,
          notificationRetryPayload: null,
        };
      }
      return {
        success: false,
        stale: true,
        error: "This quote was updated. Please review the latest version",
      };
    }

    const { orderId, invoiceId } = await generateNextOrderId();
    const nextStep = getNextStepForAcceptedOrder("Agreement and Purchase Order");
    const acceptChatBody = [
      `Quote update: ${quotationId} was accepted by the customer.`,
      `Total: ${formatPHP(grandTotal)}`,
      `Next step: ${nextStep}`,
    ].join("\n");

    try {
      if (quote.inquiryId) {
        await db
          .update(inquiries)
          .set({ status: "Confirmed", updatedAt: now })
          .where(eq(inquiries.id, quote.inquiryId))
          .catch(() => undefined);
      }

      await db.insert(orders).values({
        id: orderId,
        quotationId: quote.id,
        customerId: null,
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
            createdAt: now.toISOString(),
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
        .set({ status: quote.status, history: quote.history || [], updatedAt: quote.updatedAt })
        .where(eq(quotations.id, quotationId))
        .catch(() => undefined);
      throw error;
    }

    const chatResult = await postBuyerQuoteChatMessagesWithRetry({
      quotationId,
      orderId,
      senderProfileId: null,
      body: acceptChatBody,
    });

    await grantClientRequestAccess("order", orderId);
    await publishEntityUpdate("quotation", quotationId, "quotation_accepted");
    await publishEntityUpdate("order", orderId, "order_created");

    return {
      success: true,
      orderId,
      accessToken: generateAccessToken("order", orderId),
      nextStep,
      quotation: {
        ...claimed,
        orderId,
        orderStatus: "Agreement and Purchase Order",
        orderAccessToken: generateAccessToken("order", orderId),
      },
      quotationChatMessage: chatResult.quotationChatMessage,
      orderChatMessage: chatResult.orderChatMessage,
      notificationFailed: chatResult.failed,
      notificationRetryPayload: chatResult.failed
        ? { quotationId, orderId, body: acceptChatBody }
        : null,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to accept quotation.",
    };
  }
}

/**
 * Buyer declines the current formal price quote -> moves quote to "Revision Requested"
 * (NOT terminal "Declined", does NOT cancel linked order), preserves old pricing in history,
 * and posts a buyer-side "QUOTE UPDATE" message in the chat thread.
 */
export async function declineQuoteForRevisionAction(input: {
  quotationId: string;
  reason?: string | null;
  accessToken?: string | null;
  expectedUpdatedAt?: string | null;
}) {
  try {
    const quotationId = (input.quotationId || "").trim();
    if (!quotationId || !QUOTATION_ID_REGEX.test(quotationId)) {
      return { success: false, error: "Invalid quotation ID." };
    }

    if (typeof input.reason === "string" && input.reason.trim().length > MAX_REASON_LENGTH) {
      return {
        success: false,
        error: `Reason must be ${MAX_REASON_LENGTH} characters or less.`,
      };
    }

    const [quote, linkedOrder] = await Promise.all([
      db.query.quotations.findFirst({
        where: eq(quotations.id, quotationId),
      }),
      db.query.orders.findFirst({
        where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
        columns: { id: true, status: true, history: true, updatedAt: true },
      }),
    ]);

    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    if (
      quote.status === "Expired" ||
      (quote.validUntil && new Date(quote.validUntil).getTime() < Date.now())
    ) {
      return { success: false, expired: true, error: "This quotation has expired." };
    }

    if (quote.status !== "Quoted") {
      return {
        success: false,
        stale: true,
        currentStatus: quote.status,
        error: "This quote was updated. Please review the latest version",
      };
    }

    if (
      input.expectedUpdatedAt &&
      new Date(quote.updatedAt).getTime() !== new Date(input.expectedUpdatedAt).getTime()
    ) {
      return {
        success: false,
        stale: true,
        error: "This quote was updated. Please review the latest version",
      };
    }

    const now = new Date();
    const cleanReason =
      typeof input.reason === "string" && input.reason.trim().length > 0
        ? input.reason.trim().slice(0, MAX_REASON_LENGTH)
        : null;

    const existingHistory: QuotationHistoryEntry[] = Array.isArray(quote.history)
      ? [...quote.history]
      : [];

    // Ensure the declined quote's pricing is preserved in quote history
    const lastEntry = existingHistory[existingHistory.length - 1];
    const hasCurrentPricingRecorded =
      lastEntry &&
      (lastEntry.action === "quoted" || lastEntry.action === "revised") &&
      String(lastEntry.grandTotal || "") === String(quote.adminGrandTotal || "");
    if (!hasCurrentPricingRecorded) {
      const snap = buildPricingSnapshotEntry(quote, now.toISOString());
      if (snap) existingHistory.push(snap);
    }

    const nextHistory: QuotationHistoryEntry[] = [
      ...existingHistory,
      {
        action: "revision_requested",
        status: "Revision Requested",
        actorRole: "customer",
        actorName: "Customer",
        note: cleanReason,
        subtotal: quote.adminSubtotal || quote.estimatedTotal,
        shippingFee: quote.adminShippingFee ?? "0",
        discount: quote.adminDiscount ?? "0",
        grandTotal: quote.adminGrandTotal || quote.estimatedTotal,
        createdAt: now.toISOString(),
      },
    ];

    const claimConditions = [
      eq(quotations.id, quotationId),
      eq(quotations.status, "Quoted"),
      ...(input.expectedUpdatedAt ? [eq(quotations.updatedAt, quote.updatedAt)] : []),
    ];

    const [updated] = await db
      .update(quotations)
      .set({
        status: "Revision Requested",
        revisionNotes: cleanReason,
        history: nextHistory,
        updatedAt: now,
      })
      .where(and(...claimConditions))
      .returning();

    if (!updated || updated.status !== "Revision Requested") {
      return {
        success: false,
        stale: true,
        error: "This quote was updated. Please review the latest version",
      };
    }

    const declineLines = [
      `Quote update: The customer declined the current price quote for ${quotationId} and is requesting a new one.`,
    ];
    if (cleanReason) {
      declineLines.push(`Reason: ${cleanReason}`);
    }
    const chatBody = declineLines.join("\n").slice(0, 2000);

    const activeLinkedOrderId =
      linkedOrder && linkedOrder.status !== "Cancelled" ? linkedOrder.id : null;

    const chatResult = await postBuyerQuoteChatMessagesWithRetry({
      quotationId,
      orderId: activeLinkedOrderId,
      senderProfileId: null,
      body: chatBody,
    });

    await publishEntityUpdate("quotation", quotationId, "revision_requested");

    return {
      success: true,
      quotation: {
        ...updated,
        orderId: linkedOrder?.id || null,
        orderStatus: linkedOrder?.status || null,
        orderCompletedAt: getOrderCompletionDate(linkedOrder),
        orderAccessToken: linkedOrder ? generateAccessToken("order", linkedOrder.id) : null,
      },
      linkedOrderId: activeLinkedOrderId,
      quotationChatMessage: chatResult.quotationChatMessage,
      orderChatMessage: chatResult.orderChatMessage,
      notificationFailed: chatResult.failed,
      notificationRetryPayload: chatResult.failed
        ? { quotationId, orderId: activeLinkedOrderId, body: chatBody }
        : null,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to decline price quote.",
    };
  }
}

/**
 * Silent retry for buyer-side quote accept/decline chat messages if the status update
 * succeeded but the initial chat insert failed.
 */
export async function retryBuyerQuoteNotificationAction(input: {
  quotationId: string;
  orderId?: string | null;
  body: string;
  accessToken?: string | null;
}) {
  try {
    const quotationId = (input.quotationId || "").trim();
    const body = (input.body || "").trim().slice(0, 2000);
    if (!quotationId || !QUOTATION_ID_REGEX.test(quotationId) || !body) {
      return { success: false, error: "Invalid notification payload." };
    }

    const [quote, linkedOrder] = await Promise.all([
      db.query.quotations.findFirst({
        where: eq(quotations.id, quotationId),
        columns: { id: true },
      }),
      db.query.orders.findFirst({
        where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
        columns: { id: true, status: true, history: true, updatedAt: true },
      }),
    ]);

    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    const recentCutoff = new Date(Date.now() - 2 * 60 * 1000);
    const existingRecent = await db
      .select()
      .from(quotationMessages)
      .where(
        and(
          eq(quotationMessages.quotationId, quotationId),
          eq(quotationMessages.senderRole, "customer"),
          eq(quotationMessages.body, body),
          gte(quotationMessages.createdAt, recentCutoff)
        )
      )
      .limit(1);

    if (existingRecent.length > 0) {
      return { success: true, quotationChatMessage: existingRecent[0], orderChatMessage: null };
    }

    const targetOrderId =
      input.orderId ||
      (linkedOrder && linkedOrder.status !== "Cancelled" ? linkedOrder.id : null);

    const chatResult = await postBuyerQuoteChatMessagesWithRetry({
      quotationId,
      orderId: targetOrderId,
      senderProfileId: null,
      body,
    });

    return {
      success: !chatResult.failed,
      quotationChatMessage: chatResult.quotationChatMessage,
      orderChatMessage: chatResult.orderChatMessage,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to retry notification." };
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
      return {
        success: false,
        unauthorized: true,
        error: "Access denied.",
      };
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

    const nextQuoteHistory: QuotationHistoryEntry[] = [
      ...(Array.isArray(quote.history) ? quote.history : []),
      {
        action: "declined",
        status: "Declined",
        actorRole: isStaff ? "admin" : "customer",
        actorName: declinedBy,
        note: cleanReason,
        grandTotal: quote.adminGrandTotal || quote.estimatedTotal,
        createdAt: now.toISOString(),
      },
    ];

    // Execute quotation decline and linked order cancellation atomically in a single transaction
    const [updatedQuotes, ...cancelledOrderRows] = await db.batch([
      db
        .update(quotations)
        .set({
          status: "Declined",
          declinedAt: now,
          declinedBy,
          declineReason: cleanReason,
          history: nextQuoteHistory,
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

    let quotationChatMessage: typeof quotationMessages.$inferSelect | null = null;
    const orderChatMessages: Array<{
      orderId: string;
      message: typeof orderMessages.$inferSelect;
    }> = [];
    let notificationFailed = false;
    let notificationRetryPayload:
      | { quotationId: string; orderId: string | null; body: string }
      | null = null;

    if (isStaff) {
      const declineLines = [`Quote update: Your quotation ${quotationId} was declined.`];
      if (cleanReason) {
        declineLines.push(`Reason: ${cleanReason}`);
      }
      const declineBody = declineLines.join("\n").slice(0, 2000);

      try {
        const [createdQuoteMsg] = await db
          .insert(quotationMessages)
          .values({
            quotationId,
            senderProfileId: user?.id || null,
            senderRole: "admin",
            body: declineBody,
            attachments: [],
          })
          .returning();

        if (!createdQuoteMsg) {
          throw new Error("Failed to insert quotation decline message.");
        }
        quotationChatMessage = createdQuoteMsg;
        await publishChatMessage({
          kind: "quotation",
          entityId: quotationId,
          message: createdQuoteMsg,
        });

        for (const linkedOrder of linkedOrders) {
          const [createdOrderMsg] = await db
            .insert(orderMessages)
            .values({
              orderId: linkedOrder.id,
              senderProfileId: user?.id || null,
              senderRole: "admin",
              body: declineBody,
              attachments: [],
            })
            .returning();

          if (!createdOrderMsg) {
            throw new Error(`Failed to insert order decline message for ${linkedOrder.id}.`);
          }
          orderChatMessages.push({ orderId: linkedOrder.id, message: createdOrderMsg });
          await publishChatMessage({
            kind: "order",
            entityId: linkedOrder.id,
            message: createdOrderMsg,
          });
        }
      } catch (notifyErr) {
        console.error(
          `[declineQuotationAction] Quotation ${quotationId} declined, but buyer chat notification failed:`,
          notifyErr
        );
        notificationFailed = true;
        notificationRetryPayload = {
          quotationId,
          orderId: linkedOrders[0]?.id || null,
          body: declineBody,
        };
      }
    }

    return {
      success: true,
      affectedRows: updatedQuotes.length,
      quotation: updated,
      cancelledOrders,
      linkedOrderIds: linkedOrders.map((o) => o.id),
      quotationChatMessage,
      orderChatMessages,
      notificationFailed,
      notificationRetryPayload,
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
    const quotationId = parsed.data.quotationId.trim();
    if (!QUOTATION_ID_REGEX.test(quotationId)) {
      return { success: false, error: "Invalid quotation ID." };
    }

    const existing = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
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
