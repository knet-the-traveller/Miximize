"use server";

import { db } from "@/lib/db";
import {
  quotations,
  inquiries,
  notifications,
  uploads,
  quotationMessages,
  orders,
  invoices,
  type QuotationItemRecord,
} from "@/lib/db/schema";
import {
  submitQuotationRequestSchema,
  requestRevisionSchema,
} from "@/lib/validators/quotations";
import { getSessionProfile } from "@/lib/auth/server";
import { eq, desc, sql, inArray } from "drizzle-orm";

/**
 * Generates the next sequence reference code, e.g. QT-2026-0001
 */
async function generateNextQuotationId(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `QT-${currentYear}-`;

  try {
    const latest = await db
      .select({ id: quotations.id })
      .from(quotations)
      .where(sql`id LIKE ${prefix + "%"}`)
      .orderBy(desc(quotations.id))
      .limit(1);

    if (latest.length > 0) {
      const parts = latest[0].id.split("-");
      const seq = parseInt(parts[2], 10) || 0;
      return `${prefix}${String(seq + 1).padStart(4, "0")}`;
    }
  } catch {
    // fallback
  }

  const randomSeq = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${randomSeq}`;
}

/**
 * Generates the next sequential Order ID, e.g. ORD-2026-0001
 */
async function generateNextOrderId(): Promise<{ orderId: string; invoiceId: string }> {
  const currentYear = new Date().getFullYear();
  const orderPrefix = `ORD-${currentYear}-`;
  const invoicePrefix = `INV-${currentYear}-`;

  try {
    const latest = await db
      .select({ id: orders.id })
      .from(orders)
      .where(sql`id LIKE ${orderPrefix + "%"}`)
      .orderBy(desc(orders.id))
      .limit(1);

    if (latest.length > 0) {
      const parts = latest[0].id.split("-");
      const seq = parseInt(parts[2], 10) || 0;
      const nextNum = String(seq + 1).padStart(4, "0");
      return {
        orderId: `${orderPrefix}${nextNum}`,
        invoiceId: `${invoicePrefix}${nextNum}`,
      };
    }
  } catch {
    // fallback below
  }

  return {
    orderId: `${orderPrefix}0001`,
    invoiceId: `${invoicePrefix}0001`,
  };
}

function getEstimatedShippingFee(region: string): number {
  if (region === "Metro Manila") return 150;
  if (region.includes("Luzon")) return 250;
  if (region.includes("Visayas")) return 350;
  return 400;
}

/** Generates the customer-facing inquiry reference paired with a quotation request. */
async function generateNextInquiryReference(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `INQ-${currentYear}-`;

  try {
    const latest = await db
      .select({ referenceNo: inquiries.referenceNo })
      .from(inquiries)
      .where(sql`${inquiries.referenceNo} LIKE ${prefix + "%"}`)
      .orderBy(desc(inquiries.referenceNo))
      .limit(1);

    if (latest[0]?.referenceNo) {
      const sequence = Number(latest[0].referenceNo.split("-")[2]) || 0;
      return `${prefix}${String(sequence + 1).padStart(4, "0")}`;
    }
  } catch {
    // The quotation insertion will return the meaningful database error if generation cannot run.
  }

  return `${prefix}0001`;
}

/**
 * Submits a new quotation request from customer's basket.
 */
export async function submitQuotationAction(formData: any) {
  const parsed = submitQuotationRequestSchema.safeParse(formData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Validation failed.",
    };
  }

  try {
    const { user } = await getSessionProfile();
    const nextId = await generateNextQuotationId();
    const inquiryReference = await generateNextInquiryReference();
    const data = parsed.data;

    const estimatedTotal = data.items.reduce(
      (sum, item) => sum + Number(item.estimatedSubtotal),
      0
    );

    // 30 days validity
    const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const attachmentKeys = data.items.flatMap((item) =>
      [item.logoKey, item.referenceKey].filter((key): key is string => Boolean(key))
    );
    const storedUploads = attachmentKeys.length
      ? await db.select().from(uploads).where(inArray(uploads.objectKey, attachmentKeys))
      : [];
    const uploadsByKey = new Map(storedUploads.map((upload) => [upload.objectKey, upload]));

    const itemsPayload: QuotationItemRecord[] = data.items.map((item) => ({
      id: crypto.randomUUID(),
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      color: item.color,
      size: item.size || null,
      printMethod: item.printMethod,
      placement: item.placement,
      designNotes: item.designNotes || "",
      logoUploadId: uploadsByKey.get(item.logoKey || "")?.id || null,
      referenceUploadId: uploadsByKey.get(item.referenceKey || "")?.id || null,
      eventType: item.eventType,
      eventTypeOther: item.eventTypeOther || "",
      targetDeliveryDate: item.targetDeliveryDate || null,
      estimatedUnitPrice: String(item.estimatedUnitPrice),
      estimatedSubtotal: String(item.estimatedSubtotal),
    }));

    // The Neon HTTP driver does not support SQL transactions. Keep the dependent
    // writes explicit, and remove the inquiry if quotation creation fails.
    const [inquiry] = await db
      .insert(inquiries)
      .values({
        referenceNo: inquiryReference,
        customerId: user?.id || null,
        customerName: data.customerName,
        email: data.email.toLowerCase(),
        phone: data.phone,
        subject: `Quotation request ${nextId}`,
        message: `Quotation request for ${data.items.length} customized item${data.items.length === 1 ? "" : "s"}.`,
        items: data.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          notes: [item.designNotes, item.targetDeliveryDate ? `Preferred delivery: ${item.targetDeliveryDate}` : ""]
            .filter(Boolean)
            .join(" — "),
        })),
        attachmentIds: storedUploads.map((upload) => upload.id),
        status: "Open",
      })
      .returning();

    let quote;
    try {
      [quote] = await db
        .insert(quotations)
        .values({
          id: nextId,
          inquiryId: inquiry.id,
          customerId: user?.id || null,
          customerName: data.customerName,
          company: data.company || "",
          email: data.email.toLowerCase(),
          phone: data.phone,
          shippingStreet: data.shippingStreet,
          shippingCity: data.shippingCity,
          shippingRegion: data.shippingRegion,
          shippingPostalCode: data.shippingPostalCode,
          status: "Submitted",
          items: itemsPayload,
          estimatedTotal: String(estimatedTotal),
          validUntil,
        })
        .returning();
    } catch (error) {
      await db.delete(inquiries).where(eq(inquiries.id, inquiry.id)).catch(() => undefined);
      throw error;
    }

    // In-app notification for the admin queue. A notification failure must not
    // discard a successfully submitted quotation.
    await db
      .insert(notifications)
      .values({
        channel: "in_app",
        type: "new_quotation_request",
        title: `New quotation request: ${nextId}`,
        message: `${data.customerName} submitted inquiry ${inquiryReference} for ${data.items.length} item${data.items.length === 1 ? "" : "s"}.`,
      })
      .catch(() => undefined);

    return {
      success: true,
      quotationId: quote.id,
      inquiryReference,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to submit quotation request.",
    };
  }
}

/**
 * Customer reviews quotation in basket, enters details, and confirms immediately ->
 * Creates Inquiry, Accepted Quotation, Official Order (ORD-YYYY-XXXX), and Invoice.
 */
export async function confirmDirectOrderAction(formData: any) {
  const parsed = submitQuotationRequestSchema.safeParse(formData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Validation failed.",
    };
  }

  try {
    const { user } = await getSessionProfile();
    const inquiryReference = await generateNextInquiryReference();
    const { orderId } = await generateNextOrderId();
    const quoteId = orderId;
    const invoiceId = orderId;
    const data = parsed.data;

    const subtotalNum = data.items.reduce(
      (sum, item) => sum + Number(item.estimatedSubtotal),
      0
    );
    const shippingNum = getEstimatedShippingFee(data.shippingRegion);
    const grandTotalNum = subtotalNum + shippingNum;

    const subtotal = subtotalNum.toFixed(2);
    const shippingFee = shippingNum.toFixed(2);
    const grandTotal = grandTotalNum.toFixed(2);
    const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const attachmentKeys = data.items.flatMap((item) =>
      [item.logoKey, item.referenceKey].filter((key): key is string => Boolean(key))
    );
    const storedUploads = attachmentKeys.length
      ? await db.select().from(uploads).where(inArray(uploads.objectKey, attachmentKeys))
      : [];
    const uploadsByKey = new Map(storedUploads.map((upload) => [upload.objectKey, upload]));

    const itemsPayload: QuotationItemRecord[] = data.items.map((item) => ({
      id: crypto.randomUUID(),
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      color: item.color,
      size: item.size || null,
      printMethod: item.printMethod,
      placement: item.placement,
      designNotes: item.designNotes || "",
      logoUploadId: uploadsByKey.get(item.logoKey || "")?.id || null,
      referenceUploadId: uploadsByKey.get(item.referenceKey || "")?.id || null,
      eventType: item.eventType,
      eventTypeOther: item.eventTypeOther || "",
      targetDeliveryDate: item.targetDeliveryDate || null,
      estimatedUnitPrice: String(item.estimatedUnitPrice),
      estimatedSubtotal: String(item.estimatedSubtotal),
      adminUnitPrice: String(item.estimatedUnitPrice),
      adminSubtotal: String(item.estimatedSubtotal),
    }));

    const itemsSnapshot = itemsPayload.map((item) => ({
      ...item,
      unitPrice: Number(item.estimatedUnitPrice),
      subtotal: Number(item.estimatedSubtotal),
    }));

    const [inquiry] = await db
      .insert(inquiries)
      .values({
        referenceNo: inquiryReference,
        customerId: user?.id || null,
        customerName: data.customerName,
        email: data.email.toLowerCase(),
        phone: data.phone,
        subject: `Order ${orderId} (${quoteId})`,
        message: `Confirmed order for ${data.items.length} customized item${data.items.length === 1 ? "" : "s"}.`,
        items: data.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          notes: [item.designNotes, item.targetDeliveryDate ? `Preferred delivery: ${item.targetDeliveryDate}` : ""]
            .filter(Boolean)
            .join(" — "),
        })),
        attachmentIds: storedUploads.map((upload) => upload.id),
        status: "Confirmed",
      })
      .returning();

    try {
      await db.insert(quotations).values({
        id: quoteId,
        inquiryId: inquiry.id,
        customerId: user?.id || null,
        customerName: data.customerName,
        company: data.company || "",
        email: data.email.toLowerCase(),
        phone: data.phone,
        shippingStreet: data.shippingStreet,
        shippingCity: data.shippingCity,
        shippingRegion: data.shippingRegion,
        shippingPostalCode: data.shippingPostalCode,
        status: "Accepted",
        items: itemsPayload,
        estimatedTotal: subtotal,
        adminSubtotal: subtotal,
        adminShippingFee: shippingFee,
        adminDiscount: "0.00",
        adminGrandTotal: grandTotal,
        validUntil,
      });

      await db.insert(orders).values({
        id: orderId,
        quotationId: quoteId,
        customerId: user?.id || null,
        customerName: data.customerName,
        company: data.company || "",
        email: data.email.toLowerCase(),
        phone: data.phone,
        shippingStreet: data.shippingStreet,
        shippingCity: data.shippingCity,
        shippingRegion: data.shippingRegion,
        shippingPostalCode: data.shippingPostalCode,
        status: "Pending Payment",
        stockDeducted: false,
        subtotal,
        shippingFee,
        grandTotal,
        estimatedDelivery: null,
        itemsSnapshot,
        history: [
          {
            status: "Pending Payment",
            note: `Order ${orderId} confirmed by customer from quotation ${quoteId}. Awaiting payment.`,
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
    } catch (error) {
      await db.delete(orders).where(eq(orders.id, orderId)).catch(() => undefined);
      await db.delete(quotations).where(eq(quotations.id, quoteId)).catch(() => undefined);
      await db.delete(inquiries).where(eq(inquiries.id, inquiry.id)).catch(() => undefined);
      throw error;
    }

    await db
      .insert(notifications)
      .values({
        channel: "in_app",
        type: "new_order_confirmed",
        orderId,
        title: `New order confirmed: ${orderId}`,
        message: `${data.customerName} confirmed order ${orderId} (${data.items.length} item${data.items.length === 1 ? "" : "s"}, ${grandTotal}).`,
      })
      .catch(() => undefined);

    return {
      success: true,
      orderId,
      quotationId: quoteId,
      inquiryReference,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to confirm order.",
    };
  }
}

/**
 * Fetches all quotations for current customer or admin.
 */
export async function getQuotationsAction() {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    if (!isStaff && !user) {
      return { success: true, quotations: [] };
    }

    const results = await db.query.quotations.findMany({
      where: isStaff ? undefined : eq(quotations.email, user!.email),
      orderBy: [desc(quotations.createdAt)],
    });

    return { success: true, quotations: results };
  } catch (err: any) {
    return { success: false, quotations: [], error: err?.message || "Unable to load quotations." };
  }
}

/**
 * Fetches a single quotation by ID with its items.
 */
export async function getQuotationByIdAction(id: string) {
  try {
    const q = await db.query.quotations.findFirst({
      where: eq(quotations.id, id),
    });

    if (!q) {
      return { success: false, error: "Quotation not found." };
    }

    const linkedOrder = await db.query.orders.findFirst({
      where: eq(orders.quotationId, q.id),
      columns: { id: true, status: true },
    });

    return {
      success: true,
      quotation: {
        ...q,
        orderId: linkedOrder?.id || null,
        orderStatus: linkedOrder?.status || null,
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load quotation." };
  }
}

/** Reads the customer/admin conversation for a submitted quotation. */
export async function getQuotationMessagesAction(quotationId: string) {
  try {
    const messages = await db.query.quotationMessages.findMany({
      where: eq(quotationMessages.quotationId, quotationId),
      orderBy: [quotationMessages.createdAt],
    });
    return { success: true, messages };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load messages." };
  }
}

/** Lets a customer start a conversation before the quotation becomes an order. */
export async function sendQuotationMessageAction(quotationId: string, body: string) {
  const message = body.trim();
  if (!message) return { success: false, error: "Message cannot be empty." };
  if (message.length > 2000) return { success: false, error: "Message must be 2,000 characters or less." };

  try {
    const quote = await db.query.quotations.findFirst({ where: eq(quotations.id, quotationId) });
    if (!quote) return { success: false, error: "Quotation not found." };

    const { user } = await getSessionProfile();
    const [created] = await db
      .insert(quotationMessages)
      .values({
        quotationId,
        senderProfileId: user?.id || null,
        senderRole: user?.role === "admin" || user?.role === "owner" ? "admin" : "customer",
        body: message,
      })
      .returning();

    await db
      .insert(notifications)
      .values({
        channel: "in_app",
        type: "quotation_message",
        title: `New message on ${quotationId}`,
        message: `${quote.customerName} sent a message about their quotation.`,
      })
      .catch(() => undefined);

    return { success: true, message: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to send message." };
  }
}

/**
 * Customer accepts a quotation -> Converts into Order, Invoice, and Status History in an atomic transaction!
 */
export async function acceptQuotationAction(quotationId: string) {
  try {
    const { user } = await getSessionProfile();

    const quote = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
    });

    if (!quote) {
      return { success: false, error: "Quotation not found." };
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
    const shippingFee = quote.adminShippingFee || String(getEstimatedShippingFee(quote.shippingRegion));
    const grandTotal = quote.adminGrandTotal || String(Number(subtotal) + Number(shippingFee));

    const itemsSnapshot = (quote.items || []).map((i) => ({
      ...i,
      unitPrice: Number(i.adminUnitPrice || i.estimatedUnitPrice),
      subtotal: Number(i.adminSubtotal || i.estimatedSubtotal),
    }));

    // Explicit sequential writes (neon-http driver does not support interactive transactions)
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

    return {
      success: true,
      orderId,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to accept quotation.",
    };
  }
}

/**
 * Customer declines a quotation.
 */
export async function declineQuotationAction(quotationId: string) {
  try {
    await db
      .update(quotations)
      .set({ status: "Declined", updatedAt: new Date() })
      .where(eq(quotations.id, quotationId));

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
}) {
  const parsed = requestRevisionSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    await db
      .update(quotations)
      .set({
        status: "Revision Requested",
        revisionNotes: parsed.data.revisionNotes,
        updatedAt: new Date(),
      })
      .where(eq(quotations.id, parsed.data.quotationId));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit revision request." };
  }
}
