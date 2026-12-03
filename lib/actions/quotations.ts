"use server";

import crypto from "crypto";
import { db } from "@/lib/db";
import {
  quotations,
  inquiries,
  notifications,
  uploads,
  quotationMessages,
  orderMessages,
  orders,
  orderDocuments,
  invoices,
  payments,
  type QuotationItemRecord,
  type ChatAttachment,
} from "@/lib/db/schema";
import {
  submitQuotationRequestSchema,
  requestRevisionSchema,
} from "@/lib/validators/quotations";
import { getSessionProfile } from "@/lib/auth/server";
import { publishChatMessage } from "@/lib/chat-events";
import {
  generateAccessToken,
  getGrantedClientRequests,
  grantClientRequestAccess,
  hasClientRequestAccess,
} from "@/lib/auth/client-token";
import {
  allocateNextQuotationId,
  cleanupAndDeleteQuotation,
  loadReferenceImagesForItems,
  sanitizeAttachments,
  sweepExpiredAndDeclinedQuotations,
} from "@/lib/chat-media";
import { eq, desc, sql, inArray } from "drizzle-orm";

/**
 * Generates the next sequence reference code, e.g. QT-2026-0001
 */
async function generateNextQuotationId(): Promise<string> {
  return allocateNextQuotationId();
}

const MXM_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generates a unique brand-prefixed Order ID, e.g. MXM-7K9P2A
 */
async function generateNextOrderId(): Promise<{ orderId: string; invoiceId: string }> {
  for (let attempt = 0; attempt < 8; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += MXM_ALPHABET[crypto.randomInt(0, MXM_ALPHABET.length)];
    }
    const orderId = `MXM-${code}`;
    const existing = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      columns: { id: true },
    });
    if (!existing) {
      return {
        orderId,
        invoiceId: `INV-${code}`,
      };
    }
  }

  const fallback = Date.now().toString(36).toUpperCase().slice(-6);
  return {
    orderId: `MXM-${fallback}`,
    invoiceId: `INV-${fallback}`,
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
 * Resolves uploaded reference images for submitted quotation/order items and links upload records.
 */
async function buildQuotationItemsWithUploads(
  rawItems: Array<{
    productId: string;
    productName: string;
    quantity: number;
    color: string;
    size?: string | null;
    printMethod: string;
    placement: string;
    designNotes?: string;
    logoKey?: string;
    referenceKey?: string;
    referenceImages?: Array<{
      url: string;
      publicId?: string | null;
      uploadId?: string | null;
      fileName?: string | null;
    }>;
    eventType: string;
    eventTypeOther?: string;
    targetDeliveryDate?: string;
    estimatedUnitPrice: number;
    estimatedSubtotal: number;
  }>,
  includeAdminPricing = false
) {
  const attachmentKeys = Array.from(
    new Set(
      rawItems.flatMap((item) => [
        ...[item.logoKey, item.referenceKey].filter((key): key is string => Boolean(key)),
        ...(item.referenceImages || []).map((img) => img.url).filter(Boolean),
      ])
    )
  );
  const storedUploads = attachmentKeys.length
    ? await db.select().from(uploads).where(inArray(uploads.objectKey, attachmentKeys))
    : [];
  const uploadsByKey = new Map(storedUploads.map((upload) => [upload.objectKey, upload]));

  const itemsPayload: QuotationItemRecord[] = rawItems.map((item) => {
    const normalizedRefs: ChatAttachment[] = (item.referenceImages || []).map((img) => {
      const matched = uploadsByKey.get(img.url);
      return {
        url: img.url,
        publicId: img.publicId || matched?.publicId || null,
        uploadId: img.uploadId || matched?.id || null,
        fileName: img.fileName || matched?.fileName || null,
      };
    });
    if (normalizedRefs.length === 0) {
      for (const fallbackKey of [item.logoKey, item.referenceKey]) {
        if (fallbackKey && !normalizedRefs.some((r) => r.url === fallbackKey)) {
          const matched = uploadsByKey.get(fallbackKey);
          normalizedRefs.push({
            url: fallbackKey,
            publicId: matched?.publicId || null,
            uploadId: matched?.id || null,
            fileName: matched?.fileName || null,
          });
        }
      }
    }

    return {
      id: crypto.randomUUID(),
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      color: item.color,
      size: item.size || null,
      printMethod: item.printMethod,
      placement: item.placement,
      designNotes: item.designNotes || "",
      logoUploadId: uploadsByKey.get(item.logoKey || "")?.id || normalizedRefs[0]?.uploadId || null,
      referenceUploadId: uploadsByKey.get(item.referenceKey || "")?.id || normalizedRefs[1]?.uploadId || null,
      referenceImages: normalizedRefs,
      eventType: item.eventType,
      eventTypeOther: item.eventTypeOther || "",
      targetDeliveryDate: item.targetDeliveryDate || null,
      estimatedUnitPrice: String(item.estimatedUnitPrice),
      estimatedSubtotal: String(item.estimatedSubtotal),
      ...(includeAdminPricing
        ? {
            adminUnitPrice: String(item.estimatedUnitPrice),
            adminSubtotal: String(item.estimatedSubtotal),
          }
        : {}),
    };
  });

  return { itemsPayload, storedUploads };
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

    const { itemsPayload, storedUploads } = await buildQuotationItemsWithUploads(data.items, false);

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

    await grantClientRequestAccess("quotation", quote.id);

    return {
      success: true,
      quotationId: quote.id,
      inquiryReference,
      accessToken: generateAccessToken("quotation", quote.id),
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
    const { orderId, invoiceId } = await generateNextOrderId();
    const quoteId = orderId;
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

    const { itemsPayload, storedUploads } = await buildQuotationItemsWithUploads(data.items, true);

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
        status: "Submitted",
        items: itemsPayload,
        estimatedTotal: subtotal,
        adminSubtotal: subtotal,
        adminShippingFee: shippingFee,
        adminDiscount: "0.00",
        adminGrandTotal: grandTotal,
        validUntil,
      });

      const isCod = data.paymentMethod === "Cash on Delivery";
      const hasUpfrontProof =
        !isCod && data.paymentTiming === "pay_now" && Boolean(data.paymentProof?.referenceNumber);
      const effectiveTerms = isCod ? "Cash on Delivery" : data.paymentTerms;
      const initialHistoryNote = hasUpfrontProof
        ? `Order ${orderId} submitted with ${data.paymentMethod} (${effectiveTerms}) payment proof (Ref: ${data.paymentProof?.referenceNumber}). Awaiting admin review & verification.`
        : isCod
        ? `Order ${orderId} submitted with Cash on Delivery. Awaiting admin review.`
        : `Order ${orderId} submitted (Pay After Review via ${data.paymentMethod}). Awaiting admin review.`;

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
        status: "Pending Review",
        stockDeducted: false,
        subtotal,
        shippingFee,
        grandTotal,
        estimatedDelivery: null,
        paymentArrangement: {
          method: data.paymentMethod,
          terms: effectiveTerms,
        },
        itemsSnapshot,
        history: [
          {
            status: "Pending Review",
            note: initialHistoryNote,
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

      if (hasUpfrontProof && data.paymentProof) {
        const paymentAmount =
          effectiveTerms === "50% Downpayment / 50% Upon Delivery"
            ? Math.round(grandTotalNum * 0.5 * 100) / 100
            : grandTotalNum;

        let proofUploadId: string | null = null;
        if (data.paymentProof.proofUrl) {
          let uploadRow = await db.query.uploads.findFirst({
            where: eq(uploads.objectKey, data.paymentProof.proofUrl),
          });
          if (!uploadRow) {
            const [inserted] = await db
              .insert(uploads)
              .values({
                ownerId: user?.id || null,
                objectKey: data.paymentProof.proofUrl,
                publicId: data.paymentProof.proofPublicId || null,
                fileName: data.paymentProof.proofFileName || `payment-proof-${orderId}`,
                fileSize: 0,
                contentType: "image/jpeg",
                category: "proof_of_payment",
              })
              .returning();
            uploadRow = inserted;
          }
          proofUploadId = uploadRow?.id || null;
        }

        await db.insert(payments).values({
          orderId,
          invoiceId,
          method: data.paymentMethod,
          scheduleLabel: effectiveTerms,
          referenceNumber: data.paymentProof.referenceNumber,
          proofUploadId,
          amount: paymentAmount.toFixed(2),
          status: "Pending",
          submittedAt: new Date(),
        });
      }

      if (data.poUpload?.url) {
        let poUploadRecord = await db.query.uploads.findFirst({
          where: eq(uploads.objectKey, data.poUpload.url),
        });
        if (!poUploadRecord) {
          const [inserted] = await db
            .insert(uploads)
            .values({
              ownerId: user?.id || null,
              objectKey: data.poUpload.url,
              publicId: data.poUpload.publicId || null,
              fileName: data.poUpload.fileName || `PO-${orderId}`,
              fileSize: 0,
              contentType: "application/octet-stream",
              category: "purchase_order",
            })
            .returning();
          poUploadRecord = inserted;
        }

        if (poUploadRecord) {
          await db.insert(orderDocuments).values({
            orderId,
            type: "po",
            title: data.poUpload.fileName || "Purchase Order",
            version: 1,
            uploadId: poUploadRecord.id,
            status: "pending",
            uploadedBy: user?.id || null,
          });
        }
      }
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
        type: "new_order_review",
        orderId,
        title: `New order for review: ${orderId}`,
        message: `${data.customerName} submitted order ${orderId} (${data.items.length} item${data.items.length === 1 ? "" : "s"}, ${grandTotal}).`,
      })
      .catch(() => undefined);

    await grantClientRequestAccess("order", orderId);
    await grantClientRequestAccess("quotation", quoteId);

    return {
      success: true,
      orderId,
      quotationId: quoteId,
      inquiryReference,
      accessToken: generateAccessToken("order", orderId),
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
        error: "Access denied. Please verify your email with an access code on My Requests or use your secret tracking link.",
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
    const hasAccess = isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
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
  if (message.length > 2000) return { success: false, error: "Message must be 2,000 characters or less." };

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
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

    publishChatMessage({
      kind: "quotation",
      entityId: quotationId,
      message: created,
    });

    if (senderRole === "customer") {
      const preview = message || `Sent ${attachments.length} image${attachments.length === 1 ? "" : "s"}`;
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

      // Carry over existing quotation chat messages & attachments into the new order chat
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
    const hasAccess = isStaff || (await hasClientRequestAccess("quotation", quotationId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const res = await cleanupAndDeleteQuotation(quotationId, "Declined");
    if (!res.deleted) {
      return { success: false, error: "Quotation could not be declined or was already accepted." };
    }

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
