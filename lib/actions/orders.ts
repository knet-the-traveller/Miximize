"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, gte, inArray, isNull, like, ne, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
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
import { resolveEntityAccess } from "@/lib/auth/entity-access";
import { ensureUploadRecord } from "@/lib/db/upload-helpers";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import { getAdminNotificationEmail, sendOrderUpdateEmail } from "@/lib/email/mailer";
import {
  generateAccessToken,
  getGrantedClientRequests,
} from "@/lib/auth/client-token";
import {
  cleanupOrderMediaAndMetrics,
  loadReferenceImagesForItems,
  sanitizeAttachments,
} from "@/lib/chat-media";
import { isTrustedCloudinaryUrl } from "@/lib/upload-validation";
import { profiles } from "@/lib/db/schema";

const CLOSED_ORDER_STATUSES = new Set(["Completion", "Archive", "Cancelled"]);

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
    const { isStaff, hasAccess } = await resolveEntityAccess("order", orderId, accessToken);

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

    const linkedQuotationId = (o.quotationId || o.id || "").trim();
    const linkedQuotationRow = linkedQuotationId
      ? await db.query.quotations.findFirst({
          where: eq(quotations.id, linkedQuotationId),
        })
      : null;

    const isLinkedQuoteExpired =
      linkedQuotationRow?.status === "Expired" ||
      (linkedQuotationRow?.status === "Quoted" &&
        Boolean(linkedQuotationRow.validUntil) &&
        new Date(linkedQuotationRow.validUntil!).getTime() < Date.now());

    const linkedQuotation = linkedQuotationRow
      ? {
          id: linkedQuotationRow.id,
          status: isLinkedQuoteExpired ? "Expired" : linkedQuotationRow.status,
          isExpired: isLinkedQuoteExpired,
          validUntil: linkedQuotationRow.validUntil,
          history: Array.isArray(linkedQuotationRow.history) ? linkedQuotationRow.history : [],
          updatedAt: linkedQuotationRow.updatedAt,
          accessToken: generateAccessToken("quotation", linkedQuotationRow.id),
        }
      : null;

    if (!isStaff && isOrderClosedForCustomer(o.status)) {
      return {
        success: false,
        closed: true,
        orderId: o.id,
        status: o.status,
        linkedQuotation: o.status === "Cancelled" ? linkedQuotation : null,
        error: `Order ${o.id} has been ${o.status.toLowerCase()} and closed. Access to order details and chat is no longer available.`,
      };
    }

    return {
      success: true,
      order: {
        ...formatOrderForUi(o),
        accessToken: generateAccessToken("order", o.id),
        linkedQuotation,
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
    const { hasAccess } = await resolveEntityAccess("order", data.orderId, data.accessToken);
    if (!hasAccess) {
      return { success: false, error: "Access denied. Please verify access to this order." };
    }

    if (!isTrustedCloudinaryUrl(data.proofKey)) {
      return { success: false, error: "Invalid payment proof upload URL." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, data.orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status === "Agreement and Purchase Order") {
      return {
        success: false,
        error: "This order is still in Agreement and Purchase Order review before payment.",
      };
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
      const uploadRow = await ensureUploadRecord({
        ownerId: order.customerId || null,
        objectKey: data.proofKey,
        fileName: data.proofFileName || `payment-proof-${order.id}`,
        contentType: "image/jpeg",
        category: "proof_of_payment",
      });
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

    const [payMsg] = await db
      .insert(orderMessages)
      .values({
        orderId: order.id,
        senderProfileId: null,
        senderRole: "admin",
        body: `Order update: Payment proof (${terms} via ${data.method}, Ref: ${data.referenceNumber}) was submitted and is awaiting admin verification.`,
        attachments: [],
      })
      .returning();

    await publishEntityUpdate("order", order.id, "payment_submitted");
    if (payMsg) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: payMsg });
    }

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
    const { isStaff, hasAccess } = await resolveEntityAccess("order", orderId, accessToken);
    if (!hasAccess) {
      return {
        success: false,
        unauthorized: true,
        error: "Access denied.",
      };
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
    const { user, isStaff, hasAccess } = await resolveEntityAccess("order", orderId, accessToken);
    if (!hasAccess) {
      return {
        success: false,
        unauthorized: true,
        error: "Access denied.",
      };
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
    const { user, isStaff, hasAccess } = await resolveEntityAccess(
      "order",
      input.orderId,
      input.accessToken
    );
    if (!hasAccess) {
      return { success: false, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, input.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "Order is already closed." };
    }
    if (!isTrustedCloudinaryUrl(input.url)) {
      return { success: false, error: "Invalid Purchase Order upload URL." };
    }

    const uploadRow = await ensureUploadRecord({
      ownerId: user?.id || order.customerId || null,
      objectKey: input.url,
      publicId: input.publicId || null,
      fileName: input.fileName || `PO-${order.id}`,
      contentType: "application/octet-stream",
      category: "purchase_order",
    });

    if (uploadRow) {
      const existingPos = await db.query.orderDocuments.findMany({
        where: and(eq(orderDocuments.orderId, order.id), eq(orderDocuments.type, "po")),
      });
      const customerPos = existingPos.filter((d) => !d.title?.startsWith("Issued PO"));

      if (customerPos.some((d) => d.status === "approved")) {
        return {
          success: false,
          error: "Your Purchase Order has already been approved and can no longer be updated.",
        };
      }

      if (customerPos.length > 0) {
        const primaryPo = customerPos[0];
        await db
          .update(orderDocuments)
          .set({
            title: input.fileName || "Purchase Order",
            uploadId: uploadRow.id,
            status: "pending",
            uploadedBy: user?.id || order.customerId || null,
            updatedAt: new Date(),
          })
          .where(eq(orderDocuments.id, primaryPo.id));

        if (customerPos.length > 1) {
          const extraIds = customerPos.slice(1).map((d) => d.id);
          await db.delete(orderDocuments).where(inArray(orderDocuments.id, extraIds));
        }
      } else {
        await db.insert(orderDocuments).values({
          orderId: order.id,
          type: "po",
          title: input.fileName || "Purchase Order",
          uploadId: uploadRow.id,
          status: "pending",
          uploadedBy: user?.id || order.customerId || null,
        });
      }
    }

    await publishEntityUpdate("order", order.id, "po_uploaded");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to attach Purchase Order." };
  }
}

/**
 * Customer submits a signed Purchase Order via drawn signature, uploaded e-signature image,
 * or an uploaded signed PO document (PDF/image). Only 1 customer PO is kept per order;
 * subsequent submissions update the existing one unless already approved.
 */
export async function submitOrderPoSignatureAction(input: {
  orderId: string;
  method: "drawn" | "uploaded_esig" | "signed_file";
  signerName?: string;
  signerTitle?: string;
  url: string;
  publicId?: string | null;
  fileName?: string | null;
  accessToken?: string | null;
}) {
  try {
    const { user, isStaff, hasAccess } = await resolveEntityAccess(
      "order",
      input.orderId,
      input.accessToken
    );
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, input.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "Order is already closed." };
    }
    if (!isTrustedCloudinaryUrl(input.url)) {
      return { success: false, error: "Invalid signature or PO upload URL." };
    }

    const cleanSigner = (input.signerName || "").trim();
    const cleanTitle = (input.signerTitle || "").trim();
    if ((input.method === "drawn" || input.method === "uploaded_esig") && cleanSigner.length < 2) {
      return { success: false, error: "Please enter the authorized signer's full name." };
    }

    const methodLabel =
      input.method === "drawn"
        ? "Drawn Signature"
        : input.method === "uploaded_esig"
        ? "E-Signature"
        : "Signed PO File";

    const docTitle =
      input.method === "signed_file"
        ? `Signed PO (File) — ${input.fileName || order.id}`
        : `Signed PO (${methodLabel}) — ${cleanSigner}${cleanTitle ? ` (${cleanTitle})` : ""}`;

    const uploadRow = await ensureUploadRecord({
      ownerId: user?.id || order.customerId || null,
      objectKey: input.url,
      publicId: input.publicId || null,
      fileName: input.fileName || `signed-po-${order.id}.png`,
      contentType: input.url.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png",
      category: "purchase_order",
    });

    if (!uploadRow) {
      return { success: false, error: "Failed to save uploaded signature record." };
    }

    const now = new Date();
    const existingPos = await db.query.orderDocuments.findMany({
      where: and(eq(orderDocuments.orderId, order.id), eq(orderDocuments.type, "po")),
    });
    const customerPos = existingPos.filter((d) => !d.title?.startsWith("Issued PO"));

    if (customerPos.some((d) => d.status === "approved")) {
      return {
        success: false,
        error: "Your Purchase Order has already been approved and can no longer be updated.",
      };
    }

    let savedDoc: typeof orderDocuments.$inferSelect;
    const isUpdate = customerPos.length > 0;

    if (isUpdate) {
      const primaryPo = customerPos[0];
      const [updated] = await db
        .update(orderDocuments)
        .set({
          title: docTitle,
          uploadId: uploadRow.id,
          status: "pending",
          uploadedBy: user?.id || order.customerId || null,
          updatedAt: now,
        })
        .where(eq(orderDocuments.id, primaryPo.id))
        .returning();
      savedDoc = updated;

      if (customerPos.length > 1) {
        const extraIds = customerPos.slice(1).map((d) => d.id);
        await db.delete(orderDocuments).where(inArray(orderDocuments.id, extraIds));
      }
    } else {
      const [inserted] = await db
        .insert(orderDocuments)
        .values({
          orderId: order.id,
          type: "po",
          title: docTitle,
          uploadId: uploadRow.id,
          status: "pending",
          uploadedBy: user?.id || order.customerId || null,
        })
        .returning();
      savedDoc = inserted;
    }

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: order.status,
        note: `${isUpdate ? "Customer updated" : "Customer submitted"} ${methodLabel}${cleanSigner ? ` by ${cleanSigner}` : ""}. Awaiting admin PO verification.`,
        createdAt: now.toISOString(),
        actorId: user?.id,
      },
    ];

    await db
      .update(orders)
      .set({ history: nextHistory, updatedAt: now })
      .where(eq(orders.id, order.id));

    const [poMsg] = await db
      .insert(orderMessages)
      .values({
        orderId: order.id,
        senderProfileId: null,
        senderRole: "admin",
        body: `Order update: Purchase Order (${methodLabel}${cleanSigner ? ` by ${cleanSigner}` : ""}) has been ${isUpdate ? "updated" : "submitted"} and is awaiting admin verification.`,
        attachments: [],
      })
      .returning();

    await publishEntityUpdate("order", order.id, "po_signed");
    if (poMsg) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: poMsg });
    }

    return { success: true, document: savedDoc };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit PO signature." };
  }
}

const ALLOWED_REVIEW_PHOTO_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_REVIEW_PHOTO_BYTES = 5 * 1024 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Customer confirms order delivery and submits their star rating, review, and optional photos,
 * marking the order Completed and recording the review atomically.
 */
export async function confirmOrderDeliveryAndReviewAction(input: {
  orderId: string;
  rating: number;
  comment?: string;
  photos?: ChatAttachment[];
  accessToken?: string | null;
}) {
  const parsed = confirmDeliveryReviewSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid review input." };
  }

  try {
    const data = parsed.data;
    const { user, hasAccess } = await resolveEntityAccess("order", data.orderId, data.accessToken);
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, data.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (order.customerReview) {
      return {
        success: false,
        error: "A review has already been submitted for this order.",
      };
    }
    if (order.status !== "Delivery") {
      return {
        success: false,
        error: "Delivery confirmation and review are available once your order is in Delivery.",
      };
    }

    // Server-side validation of uploaded review photos (count, trusted Cloudinary URL, type, size)
    const rawPhotos = Array.isArray(data.photos) ? data.photos : [];
    if (rawPhotos.length > 5) {
      return { success: false, error: "You can attach up to 5 photos per review." };
    }

    const cleanPhotos: ChatAttachment[] = [];
    const seenUrls = new Set<string>();
    const uploadIdsToVerify: string[] = [];

    for (const item of rawPhotos) {
      const url = typeof item?.url === "string" ? item.url.trim() : "";
      if (!url || !isTrustedCloudinaryUrl(url)) {
        return {
          success: false,
          error: "One or more review photo URLs are invalid or not from our storage.",
        };
      }
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);

      const uploadId =
        typeof item?.uploadId === "string" && UUID_REGEX.test(item.uploadId.trim())
          ? item.uploadId.trim()
          : null;
      if (uploadId) uploadIdsToVerify.push(uploadId);

      cleanPhotos.push({
        url,
        publicId: typeof item?.publicId === "string" ? item.publicId.trim() : null,
        uploadId,
        fileName: typeof item?.fileName === "string" ? item.fileName.trim().slice(0, 120) : null,
      });
    }

    if (uploadIdsToVerify.length > 0) {
      const uploadRows = await db
        .select({
          id: uploads.id,
          objectKey: uploads.objectKey,
          contentType: uploads.contentType,
          fileSize: uploads.fileSize,
          category: uploads.category,
        })
        .from(uploads)
        .where(inArray(uploads.id, uploadIdsToVerify));
      const byId = new Map(uploadRows.map((u) => [u.id, u]));

      for (const photo of cleanPhotos) {
        if (!photo.uploadId) continue;
        const row = byId.get(photo.uploadId);
        if (!row || row.objectKey !== photo.url) {
          return {
            success: false,
            error: "Review photo upload record could not be verified.",
          };
        }
        if (!ALLOWED_REVIEW_PHOTO_MIME_TYPES.has((row.contentType || "").toLowerCase())) {
          return {
            success: false,
            error: "Review photos must be JPG, PNG, or WEBP images.",
          };
        }
        if (Number(row.fileSize || 0) > MAX_REVIEW_PHOTO_BYTES) {
          return {
            success: false,
            error: "Each review photo must be 5 MB or smaller.",
          };
        }
      }
    }

    const cleanComment = (data.comment || "").trim();
    const submittedAt = new Date().toISOString();
    const reviewRecord = {
      rating: data.rating,
      comment: cleanComment,
      ...(cleanPhotos.length > 0 ? { photos: cleanPhotos } : {}),
      submittedAt,
      approvedForPublic: false,
    };

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: "Completion",
        note: cleanComment
          ? `Customer confirmed receipt and submitted a ${data.rating}/5 review: "${cleanComment}"`
          : `Customer confirmed order receipt and rated ${data.rating}/5 stars.`,
        createdAt: submittedAt,
        actorId: user?.id,
        ...(cleanPhotos.length > 0 ? { attachments: cleanPhotos } : {}),
      },
    ];

    // Atomic single update guarded by Delivery status & null customerReview to prevent duplicates
    const [updatedOrder] = await db
      .update(orders)
      .set({
        status: "Completion",
        customerReview: reviewRecord,
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(orders.id, order.id),
          eq(orders.status, "Delivery"),
          isNull(orders.customerReview)
        )
      )
      .returning();

    if (!updatedOrder) {
      return {
        success: false,
        error: "This order has already been confirmed and reviewed.",
      };
    }

    await cleanupOrderMediaAndMetrics(order.id, "Completion", order.status, updatedOrder);

    if (order.customerId) {
      await db
        .update(profiles)
        .set({ accessRevokedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(profiles.id, order.customerId), eq(profiles.temporaryAccess, true)));
    }

    revalidatePath("/");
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

    const { user, hasAccess } = await resolveEntityAccess("order", orderId, input.accessToken);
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

    const cancellableStatuses = new Set([
      "Agreement and Purchase Order",
      "Pre-Production",
      "Payment",
    ]);
    if (!cancellableStatuses.has(order.status)) {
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

    let declinedQuoteId: string | null = null;
    if (linkedQuote && linkedQuote.status !== "Declined") {
      await db.batch([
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
            declinedBy: user?.fullName || user?.email || order.customerName || "Customer",
            declineReason: cleanReason || "Order cancelled.",
            updatedAt: declinedNow,
          })
          .where(and(eq(quotations.id, linkedQuote.id), ne(quotations.status, "Declined"))),
      ]);
      declinedQuoteId = linkedQuote.id;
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

    if (order.customerId) {
      await db
        .update(profiles)
        .set({ accessRevokedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(profiles.id, order.customerId), eq(profiles.temporaryAccess, true)));
    }

    await publishEntityUpdate("order", order.id, "order_cancelled");
    if (declinedQuoteId) {
      await publishEntityUpdate("quotation", declinedQuoteId, "quotation_declined");
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to cancel order." };
  }
}

const NUDGE_PREFIX = "🔔 Nudge:";
const NUDGE_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours
const MAX_NUDGES_PER_WINDOW = 3;

/**
 * Rings the other party (admin <-> customer) in Order Chat and via email,
 * enforcing a strict limit of 3 nudges every 3 hours per sender role per order.
 */
export async function nudgeOrderPartyAction(input: {
  orderId: string;
  accessToken?: string | null;
  preferredRole?: "customer" | "admin";
}) {
  try {
    const orderId = (input.orderId || "").trim();
    if (!orderId) return { success: false, error: "Order ID is required." };

    const { user, isStaff, hasAccess } = await resolveEntityAccess(
      "order",
      orderId,
      input.accessToken
    );
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return { success: false, closed: true, error: "This order is closed." };
    }

    const senderRole: "admin" | "customer" =
      isStaff && input.preferredRole !== "customer" ? "admin" : "customer";
    const windowStart = new Date(Date.now() - NUDGE_WINDOW_MS);

    const recentNudges = await db
      .select({ id: orderMessages.id, createdAt: orderMessages.createdAt })
      .from(orderMessages)
      .where(
        and(
          eq(orderMessages.orderId, orderId),
          eq(orderMessages.senderRole, senderRole),
          gte(orderMessages.createdAt, windowStart),
          like(orderMessages.body, `${NUDGE_PREFIX}%`)
        )
      )
      .orderBy(orderMessages.createdAt);

    if (recentNudges.length >= MAX_NUDGES_PER_WINDOW) {
      const oldestMs = new Date(recentNudges[0].createdAt).getTime();
      const waitMs = Math.max(60_000, oldestMs + NUDGE_WINDOW_MS - Date.now());
      const waitMins = Math.ceil(waitMs / 60_000);
      const waitLabel =
        waitMins >= 60
          ? `${Math.floor(waitMins / 60)}h ${waitMins % 60}m`
          : `${waitMins}m`;
      return {
        success: false,
        rateLimited: true,
        remainingNudges: 0,
        error: `Nudge limit reached (3 nudges every 3 hours). You can nudge again in ${waitLabel}.`,
      };
    }

    const nudgeBody =
      senderRole === "admin"
        ? `${NUDGE_PREFIX} Miximize Marketing sent a reminder — please check your latest message on order ${order.id}.`
        : `${NUDGE_PREFIX} ${order.customerName || "Customer"} sent a reminder — please check the latest message on order ${order.id}.`;

    const [created] = await db
      .insert(orderMessages)
      .values({
        orderId: order.id,
        senderProfileId: user?.id || null,
        senderRole,
        body: nudgeBody,
        attachments: [],
      })
      .returning();

    if (created) {
      await publishChatMessage({ kind: "order", entityId: order.id, message: created });
    }

    // Ring the other party via non-blocking email
    if (senderRole === "admin") {
      void sendOrderUpdateEmail({
        to: order.email,
        orderId: order.id,
        subject: `Reminder: New message on Order ${order.id}`,
        heading: `You have a reminder on Order ${order.id}`,
        message: `Miximize Marketing nudged you regarding order ${order.id}. Please open your order chat to view and reply to the latest message.`,
        ctaLabel: "Open Order Chat",
        ctaPath: `/orders/${order.id}`,
      }).catch(() => undefined);
    } else {
      const adminEmail = getAdminNotificationEmail();
      if (adminEmail) {
        void sendOrderUpdateEmail({
          to: adminEmail,
          orderId: order.id,
          subject: `Customer Nudge on Order ${order.id}`,
          heading: `Customer reminder on Order ${order.id}`,
          message: `${order.customerName || "A customer"} nudged the team on order ${order.id}. Please check the Admin Console order chat.`,
          ctaLabel: "Open Admin Console",
          ctaPath: "/admin",
        }).catch(() => undefined);
      }
    }

    return {
      success: true,
      message: created,
      remainingNudges: Math.max(0, MAX_NUDGES_PER_WINDOW - (recentNudges.length + 1)),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to send nudge." };
  }
}
