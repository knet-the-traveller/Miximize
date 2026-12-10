import { and, eq, inArray, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  businessMetrics,
  inquiries,
  orderMessages,
  orders,
  quotationMessages,
  quotations,
  uploads,
  type ChatAttachment,
} from "@/lib/db/schema";
import { deleteFromCloudinary, extractCloudinaryPublicId } from "@/lib/cloudinary";
import {
  UUID_REGEX,
  collectItemUploadIds,
  extractReferenceImagesFromItems,
  loadReferenceImagesForItems,
  sanitizeAttachments,
  stripMediaFromItems,
} from "./chat-media-utils";

export {
  collectItemUploadIds,
  extractReferenceImagesFromItems,
  loadReferenceImagesForItems,
  sanitizeAttachments,
};

/**
 * Ensures the singleton "global" row exists in business_metrics and returns it.
 */
export async function getOrCreateBusinessMetrics() {
  await db.insert(businessMetrics).values({ id: "global" }).onConflictDoNothing();

  const row = await db.query.businessMetrics.findFirst({
    where: eq(businessMetrics.id, "global"),
  });

  return (
    row ?? {
      id: "global",
      completedOrdersCount: 0,
      totalCompletedRevenue: "0.00",
      cancelledOrdersCount: 0,
      declinedQuotesCount: 0,
      expiredQuotesCount: 0,
      lastQuotationSeq: 0,
      lastQuotationYear: 0,
      updatedAt: new Date(),
    }
  );
}

/**
 * Deletes Cloudinary files and upload rows for a set of attachments and upload IDs.
 */
async function deleteMediaAssets(
  attachments: ChatAttachment[],
  extraUploadIds: string[] = [],
  prefetchedUploads?: Map<string, typeof uploads.$inferSelect>
): Promise<void> {
  const uploadIdSet = new Set<string>(extraUploadIds.filter((id) => UUID_REGEX.test(id)));
  const urlSet = new Set<string>();
  const publicIdTargets = new Map<string, "image" | "raw">();

  for (const att of attachments) {
    if (att.uploadId && UUID_REGEX.test(att.uploadId)) {
      uploadIdSet.add(att.uploadId);
    }
    if (att.url) {
      urlSet.add(att.url);
    }
    const resolvedPublicId =
      att.publicId || (att.url ? extractCloudinaryPublicId(att.url) : null);
    if (resolvedPublicId) {
      const isPdf = att.url?.toLowerCase().endsWith(".pdf");
      publicIdTargets.set(resolvedPublicId, isPdf ? "raw" : "image");
    }
  }

  const prefetchedByUrl = new Map<string, typeof uploads.$inferSelect>();
  const uploadRows: (typeof uploads.$inferSelect)[] = [];
  if (prefetchedUploads) {
    for (const row of prefetchedUploads.values()) {
      uploadRows.push(row);
      prefetchedByUrl.set(row.objectKey, row);
    }
  }

  const missingIds = Array.from(uploadIdSet).filter((id) => !prefetchedUploads?.has(id));
  const missingUrls = Array.from(urlSet).filter((u) => !prefetchedByUrl.has(u));

  let fetchedRows: (typeof uploads.$inferSelect)[] = [];
  if (missingIds.length > 0 && missingUrls.length > 0) {
    fetchedRows = await db
      .select()
      .from(uploads)
      .where(or(inArray(uploads.id, missingIds), inArray(uploads.objectKey, missingUrls)));
  } else if (missingIds.length > 0) {
    fetchedRows = await db.select().from(uploads).where(inArray(uploads.id, missingIds));
  } else if (missingUrls.length > 0) {
    fetchedRows = await db.select().from(uploads).where(inArray(uploads.objectKey, missingUrls));
  }

  for (const row of [...uploadRows, ...fetchedRows]) {
    const pid = row.publicId || extractCloudinaryPublicId(row.objectKey);
    if (pid) {
      const resourceType = row.contentType === "application/pdf" ? "raw" : "image";
      publicIdTargets.set(pid, resourceType);
    }
    uploadIdSet.add(row.id);
  }

  await Promise.all(
    Array.from(publicIdTargets.entries()).map(([publicId, resourceType]) =>
      deleteFromCloudinary(publicId, resourceType).catch(() => undefined)
    )
  );

  const allUploadIdsToDelete = Array.from(uploadIdSet);
  if (allUploadIdsToDelete.length > 0) {
    await db
      .delete(uploads)
      .where(inArray(uploads.id, allUploadIdsToDelete))
      .catch(() => undefined);
  }
}

/**
 * Deletes chat messages and all chat + reference images when an order reaches Completion or Cancelled,
 * while preserving the lightweight order/invoice/payment rows and updating business_metrics.
 */
export async function cleanupOrderMediaAndMetrics(
  orderId: string,
  targetStatus: "Completion" | "Cancelled",
  previousStatus: string,
  prefetchedOrder?: typeof orders.$inferSelect | null
): Promise<void> {
  const order =
    prefetchedOrder ??
    (await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    }));
  if (!order) return;

  const [linkedQuote, oMessages, qMessages] = await Promise.all([
    order.quotationId
      ? db.query.quotations.findFirst({
          where: eq(quotations.id, order.quotationId),
        })
      : Promise.resolve(null),
    db.select().from(orderMessages).where(eq(orderMessages.orderId, orderId)),
    order.quotationId
      ? db
          .select()
          .from(quotationMessages)
          .where(eq(quotationMessages.quotationId, order.quotationId))
      : Promise.resolve([]),
  ]);

  const itemUploadIds = [
    ...collectItemUploadIds(order.itemsSnapshot),
    ...(linkedQuote ? collectItemUploadIds(linkedQuote.items) : []),
  ];

  let inquiryAttachmentIds: string[] = [];
  if (linkedQuote?.inquiryId) {
    const inq = await db.query.inquiries.findFirst({
      where: eq(inquiries.id, linkedQuote.inquiryId),
      columns: { id: true, attachmentIds: true },
    });
    if (inq?.attachmentIds?.length) {
      inquiryAttachmentIds = inq.attachmentIds;
    }
  }

  const extraUploadIds = [...itemUploadIds, ...inquiryAttachmentIds];
  let uploadsById = new Map<string, typeof uploads.$inferSelect>();
  if (extraUploadIds.length > 0) {
    const rows = await db.select().from(uploads).where(inArray(uploads.id, extraUploadIds));
    uploadsById = new Map(rows.map((r) => [r.id, r]));
  }

  const refAttachments = [
    ...extractReferenceImagesFromItems(order.itemsSnapshot, uploadsById),
    ...(linkedQuote ? extractReferenceImagesFromItems(linkedQuote.items, uploadsById) : []),
  ];

  const messageAttachments: ChatAttachment[] = [
    ...oMessages.flatMap((m) => (Array.isArray(m.attachments) ? m.attachments : [])),
    ...qMessages.flatMap((m) => (Array.isArray(m.attachments) ? m.attachments : [])),
  ];

  // Explicitly exclude customer review photos so completion/archive cleanup never deletes them
  const reviewPhotos = Array.isArray(order.customerReview?.photos)
    ? order.customerReview.photos
    : [];
  const protectedReviewUrls = new Set(reviewPhotos.map((p) => p.url).filter(Boolean));
  const protectedReviewPublicIds = new Set(
    reviewPhotos.map((p) => p.publicId).filter((id): id is string => Boolean(id))
  );
  const protectedReviewUploadIds = new Set(
    reviewPhotos.map((p) => p.uploadId).filter((id): id is string => Boolean(id))
  );

  const deletableAttachments = [...refAttachments, ...messageAttachments].filter((att) => {
    if (att.url && protectedReviewUrls.has(att.url)) return false;
    if (att.publicId && protectedReviewPublicIds.has(att.publicId)) return false;
    if (att.uploadId && protectedReviewUploadIds.has(att.uploadId)) return false;
    return true;
  });
  const deletableExtraUploadIds = extraUploadIds.filter(
    (id) => !protectedReviewUploadIds.has(id)
  );

  await deleteMediaAssets(deletableAttachments, deletableExtraUploadIds, uploadsById);

  await Promise.all([
    db.delete(orderMessages).where(eq(orderMessages.orderId, orderId)),
    order.quotationId
      ? db.delete(quotationMessages).where(eq(quotationMessages.quotationId, order.quotationId))
      : Promise.resolve(),
    db
      .update(orders)
      .set({
        itemsSnapshot: stripMediaFromItems(order.itemsSnapshot),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId)),
    linkedQuote
      ? db
          .update(quotations)
          .set({
            items: stripMediaFromItems(linkedQuote.items),
            updatedAt: new Date(),
          })
          .where(eq(quotations.id, linkedQuote.id))
      : Promise.resolve(),
    linkedQuote?.inquiryId
      ? db
          .update(inquiries)
          .set({ attachmentIds: [], updatedAt: new Date() })
          .where(eq(inquiries.id, linkedQuote.inquiryId))
      : Promise.resolve(),
  ]);

  if (previousStatus !== targetStatus) {
    await getOrCreateBusinessMetrics();
    if (targetStatus === "Completion") {
      const revenueDelta = Number(order.grandTotal || 0);
      await db
        .update(businessMetrics)
        .set({
          completedOrdersCount: sql`${businessMetrics.completedOrdersCount} + 1`,
          totalCompletedRevenue: sql`${businessMetrics.totalCompletedRevenue} + ${revenueDelta}`,
          updatedAt: new Date(),
        })
        .where(eq(businessMetrics.id, "global"));
    } else {
      await db
        .update(businessMetrics)
        .set({
          cancelledOrdersCount: sql`${businessMetrics.cancelledOrdersCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(businessMetrics.id, "global"));
    }
  }
}

/**
 * Permanently deletes an Expired quotation along with its inquiry, chat messages,
 * and all Cloudinary images, while recording the count in business_metrics.
 * Declined quotations are preserved in the database as a status update and are never deleted.
 */
export async function cleanupAndDeleteQuotation(
  quotationId: string,
  reason: "Expired"
): Promise<{ deleted: boolean }> {
  if (reason !== "Expired") {
    return { deleted: false };
  }

  const quote = await db.query.quotations.findFirst({
    where: eq(quotations.id, quotationId),
  });
  if (
    !quote ||
    quote.status === "Accepted" ||
    quote.status === "Declined" ||
    quote.status === "Revision Requested"
  ) {
    return { deleted: false };
  }

  const [linkedOrder, qMessages] = await Promise.all([
    db.query.orders.findFirst({
      where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
      columns: { id: true },
    }),
    db
      .select()
      .from(quotationMessages)
      .where(eq(quotationMessages.quotationId, quotationId)),
  ]);

  const hasQuoteUpdateConversation = qMessages.some(
    (m) => typeof m.body === "string" && m.body.startsWith("Quote update:")
  );

  // Preserve expired quotations that have an active order or quote-update chat thread
  // so "View Quotation" buttons in chat show the Expired state and chat history stays intact.
  if (linkedOrder || hasQuoteUpdateConversation) {
    if (quote.status !== "Expired") {
      await db
        .update(quotations)
        .set({ status: "Expired", updatedAt: new Date() })
        .where(eq(quotations.id, quotationId));
    }
    return { deleted: false };
  }

  const itemUploadIds = collectItemUploadIds(quote.items);
  let inquiryAttachmentIds: string[] = [];
  if (quote.inquiryId) {
    const inq = await db.query.inquiries.findFirst({
      where: eq(inquiries.id, quote.inquiryId),
      columns: { id: true, attachmentIds: true },
    });
    if (inq?.attachmentIds?.length) {
      inquiryAttachmentIds = inq.attachmentIds;
    }
  }

  const extraUploadIds = [...itemUploadIds, ...inquiryAttachmentIds];
  let uploadsById = new Map<string, typeof uploads.$inferSelect>();
  if (extraUploadIds.length > 0) {
    const rows = await db.select().from(uploads).where(inArray(uploads.id, extraUploadIds));
    uploadsById = new Map(rows.map((r) => [r.id, r]));
  }

  const refAttachments = extractReferenceImagesFromItems(quote.items, uploadsById);
  const messageAttachments = qMessages.flatMap((m) =>
    Array.isArray(m.attachments) ? m.attachments : []
  );

  await deleteMediaAssets([...refAttachments, ...messageAttachments], extraUploadIds, uploadsById);

  const metrics = await getOrCreateBusinessMetrics();
  const currentYear = new Date().getFullYear();
  let seqFromId = 0;
  if (quote.id.startsWith(`QT-${currentYear}-`)) {
    seqFromId = parseInt(quote.id.split("-")[2], 10) || 0;
  }
  const nextStoredSeq =
    metrics.lastQuotationYear === currentYear
      ? Math.max(metrics.lastQuotationSeq, seqFromId)
      : seqFromId;

  await db
    .update(businessMetrics)
    .set({
      expiredQuotesCount: sql`${businessMetrics.expiredQuotesCount} + 1`,
      ...(seqFromId > 0
        ? { lastQuotationYear: currentYear, lastQuotationSeq: nextStoredSeq }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(businessMetrics.id, "global"));

  await db.delete(quotationMessages).where(eq(quotationMessages.quotationId, quotationId));
  await db.delete(quotations).where(eq(quotations.id, quotationId));

  if (quote.inquiryId) {
    await db
      .delete(inquiries)
      .where(eq(inquiries.id, quote.inquiryId))
      .catch(() => undefined);
  }

  return { deleted: true };
}

interface SweepRuntime {
  inFlight: Promise<number> | null;
  lastCompletedAt: number;
}

const SWEEP_COOLDOWN_MS = 60_000;
const globalForSweep = globalThis as unknown as {
  __miximizeSweep?: SweepRuntime;
};

function getSweepRuntime(): SweepRuntime {
  if (!globalForSweep.__miximizeSweep) {
    globalForSweep.__miximizeSweep = { inFlight: null, lastCompletedAt: 0 };
  }
  return globalForSweep.__miximizeSweep;
}

/**
 * Finds any unaccepted, non-declined quotations that are Expired or past validUntil,
 * and permanently deletes them + their chats/images while preserving metric counts.
 * Declined quotations are kept in the database and excluded from this sweep.
 * Deduplicates concurrent calls and throttles repeated sweeps within 60s.
 */
export async function sweepExpiredAndDeclinedQuotations(): Promise<number> {
  const rt = getSweepRuntime();
  if (rt.inFlight) return rt.inFlight;
  if (Date.now() - rt.lastCompletedAt < SWEEP_COOLDOWN_MS) return 0;

  rt.inFlight = (async () => {
    const now = new Date();
    const stale = await db
      .select({ id: quotations.id, status: quotations.status })
      .from(quotations)
      .where(
        and(
          ne(quotations.status, "Accepted"),
          ne(quotations.status, "Declined"),
          ne(quotations.status, "Revision Requested"),
          ne(quotations.status, "Expired"),
          lt(quotations.validUntil, now)
        )
      );

    let deletedCount = 0;
    for (const row of stale) {
      const res = await cleanupAndDeleteQuotation(row.id, "Expired").catch(() => ({
        deleted: false,
      }));
      if (res.deleted) deletedCount++;
    }
    rt.lastCompletedAt = Date.now();
    return deletedCount;
  })().finally(() => {
    rt.inFlight = null;
  });

  return rt.inFlight;
}
