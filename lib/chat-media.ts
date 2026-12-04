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
  extraUploadIds: string[] = []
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

  const uploadIds = Array.from(uploadIdSet);
  const urls = Array.from(urlSet);

  let uploadRows: (typeof uploads.$inferSelect)[] = [];
  if (uploadIds.length > 0 && urls.length > 0) {
    uploadRows = await db
      .select()
      .from(uploads)
      .where(or(inArray(uploads.id, uploadIds), inArray(uploads.objectKey, urls)));
  } else if (uploadIds.length > 0) {
    uploadRows = await db.select().from(uploads).where(inArray(uploads.id, uploadIds));
  } else if (urls.length > 0) {
    uploadRows = await db.select().from(uploads).where(inArray(uploads.objectKey, urls));
  }

  for (const row of uploadRows) {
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
 * Deletes chat messages and all chat + reference images when an order is Completed or Cancelled,
 * while preserving the lightweight order/invoice/payment rows and updating business_metrics.
 */
export async function cleanupOrderMediaAndMetrics(
  orderId: string,
  targetStatus: "Completed" | "Cancelled",
  previousStatus: string
): Promise<void> {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
  });
  if (!order) return;

  const linkedQuote = order.quotationId
    ? await db.query.quotations.findFirst({
        where: eq(quotations.id, order.quotationId),
      })
    : null;

  const [oMessages, qMessages] = await Promise.all([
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

  await deleteMediaAssets([...refAttachments, ...messageAttachments], extraUploadIds);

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
    if (targetStatus === "Completed") {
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
 * Permanently deletes a Declined or Expired quotation along with its inquiry, chat messages,
 * and all Cloudinary images, while recording the count in business_metrics.
 */
export async function cleanupAndDeleteQuotation(
  quotationId: string,
  reason: "Declined" | "Expired"
): Promise<{ deleted: boolean }> {
  const quote = await db.query.quotations.findFirst({
    where: eq(quotations.id, quotationId),
  });
  if (!quote || quote.status === "Accepted") {
    return { deleted: false };
  }

  const qMessages = await db
    .select()
    .from(quotationMessages)
    .where(eq(quotationMessages.quotationId, quotationId));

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

  await deleteMediaAssets([...refAttachments, ...messageAttachments], extraUploadIds);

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
      ...(reason === "Declined"
        ? { declinedQuotesCount: sql`${businessMetrics.declinedQuotesCount} + 1` }
        : { expiredQuotesCount: sql`${businessMetrics.expiredQuotesCount} + 1` }),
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

/**
 * Finds any unaccepted quotations that are Expired, Declined, or past validUntil,
 * and permanently deletes them + their chats/images while preserving metric counts.
 */
export async function sweepExpiredAndDeclinedQuotations(): Promise<number> {
  const now = new Date();
  const stale = await db
    .select({ id: quotations.id, status: quotations.status })
    .from(quotations)
    .where(
      and(
        ne(quotations.status, "Accepted"),
        or(
          eq(quotations.status, "Declined"),
          eq(quotations.status, "Expired"),
          lt(quotations.validUntil, now)
        )
      )
    );

  let deletedCount = 0;
  for (const row of stale) {
    const reason = row.status === "Declined" ? "Declined" : "Expired";
    const res = await cleanupAndDeleteQuotation(row.id, reason).catch(() => ({
      deleted: false,
    }));
    if (res.deleted) deletedCount++;
  }
  return deletedCount;
}
