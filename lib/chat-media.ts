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
import { and, desc, eq, inArray, lt, ne, or, sql } from "drizzle-orm";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates and normalizes chat image attachments (max 4 per message).
 */
export function sanitizeAttachments(input: unknown): ChatAttachment[] {
  if (!Array.isArray(input)) return [];
  const clean: ChatAttachment[] = [];
  for (const raw of input.slice(0, 4)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const url = typeof item.url === "string" ? item.url.trim() : "";
    if (!url || (!url.startsWith("https://") && !url.startsWith("http://") && !url.startsWith("/"))) {
      continue;
    }
    clean.push({
      url,
      publicId: typeof item.publicId === "string" && item.publicId.trim() ? item.publicId.trim() : null,
      uploadId: typeof item.uploadId === "string" && UUID_REGEX.test(item.uploadId) ? item.uploadId : null,
      fileName: typeof item.fileName === "string" && item.fileName.trim() ? item.fileName.trim().slice(0, 200) : null,
    });
  }
  return clean;
}

/**
 * Ensures the singleton "global" row exists in business_metrics and returns it.
 */
export async function getOrCreateBusinessMetrics() {
  await db
    .insert(businessMetrics)
    .values({ id: "global" })
    .onConflictDoNothing();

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
 * Computes the next non-repeating QT-YYYY-XXXX sequence number even if recent quotes were deleted.
 */
export async function allocateNextQuotationId(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `QT-${currentYear}-`;

  let maxDbSeq = 0;
  try {
    const latest = await db
      .select({ id: quotations.id })
      .from(quotations)
      .where(sql`${quotations.id} LIKE ${prefix + "%"}`)
      .orderBy(desc(quotations.id))
      .limit(1);

    if (latest[0]?.id) {
      const parts = latest[0].id.split("-");
      maxDbSeq = parseInt(parts[2], 10) || 0;
    }
  } catch {
    // ignore fallback
  }

  const metrics = await getOrCreateBusinessMetrics();
  const storedSeq =
    metrics.lastQuotationYear === currentYear ? metrics.lastQuotationSeq : 0;
  const nextSeq = Math.max(maxDbSeq, storedSeq) + 1;

  await db
    .update(businessMetrics)
    .set({
      lastQuotationYear: currentYear,
      lastQuotationSeq: nextSeq,
      updatedAt: new Date(),
    })
    .where(eq(businessMetrics.id, "global"))
    .catch(() => undefined);

  return `${prefix}${String(nextSeq).padStart(4, "0")}`;
}

/**
 * Collects all upload UUIDs referenced inside quotation/order items.
 */
export function collectItemUploadIds(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const ids = new Set<string>();
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.logoUploadId === "string" && UUID_REGEX.test(rec.logoUploadId)) {
      ids.add(rec.logoUploadId);
    }
    if (typeof rec.referenceUploadId === "string" && UUID_REGEX.test(rec.referenceUploadId)) {
      ids.add(rec.referenceUploadId);
    }
    if (Array.isArray(rec.referenceImages)) {
      for (const img of rec.referenceImages) {
        if (
          img &&
          typeof img === "object" &&
          typeof (img as any).uploadId === "string" &&
          UUID_REGEX.test((img as any).uploadId)
        ) {
          ids.add((img as any).uploadId);
        }
      }
    }
  }
  return Array.from(ids);
}

/**
 * Extracts deduplicated reference images from quotation or order items for pinning at the top of chat.
 */
export function extractReferenceImagesFromItems(
  items: unknown,
  uploadsById?: Map<string, typeof uploads.$inferSelect>
): ChatAttachment[] {
  if (!Array.isArray(items)) return [];
  const seenUrls = new Set<string>();
  const results: ChatAttachment[] = [];

  const pushAttachment = (att: ChatAttachment) => {
    if (!att.url || seenUrls.has(att.url)) return;
    seenUrls.add(att.url);
    results.push(att);
  };

  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;

    if (Array.isArray(item.referenceImages)) {
      for (const img of item.referenceImages) {
        if (!img || typeof img !== "object") continue;
        const rec = img as Record<string, unknown>;
        const url = typeof rec.url === "string" ? rec.url : "";
        if (!url) continue;
        const uploadId = typeof rec.uploadId === "string" ? rec.uploadId : null;
        const uploadRow = uploadId ? uploadsById?.get(uploadId) : undefined;
        pushAttachment({
          url,
          publicId:
            (typeof rec.publicId === "string" ? rec.publicId : null) ||
            uploadRow?.publicId ||
            null,
          uploadId,
          fileName:
            (typeof rec.fileName === "string" ? rec.fileName : null) ||
            uploadRow?.fileName ||
            (typeof item.productName === "string" ? item.productName : "Reference"),
        });
      }
    }

    for (const key of ["logoUploadId", "referenceUploadId"] as const) {
      const uploadId = typeof item[key] === "string" ? (item[key] as string) : null;
      if (!uploadId) continue;
      const uploadRow = uploadsById?.get(uploadId);
      if (uploadRow?.objectKey) {
        pushAttachment({
          url: uploadRow.objectKey,
          publicId: uploadRow.publicId || null,
          uploadId: uploadRow.id,
          fileName: uploadRow.fileName,
        });
      }
    }

    for (const key of ["logoKey", "referenceKey", "logoUrl", "referenceUrl"] as const) {
      const val = typeof item[key] === "string" ? (item[key] as string) : "";
      if (val && (val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/"))) {
        pushAttachment({
          url: val,
          publicId: null,
          uploadId: null,
          fileName: typeof item.productName === "string" ? item.productName : "Reference",
        });
      }
    }

    if (Array.isArray(item.referenceUrls)) {
      for (const url of item.referenceUrls) {
        if (typeof url === "string" && url.trim()) {
          pushAttachment({
            url: url.trim(),
            publicId: null,
            uploadId: null,
            fileName: typeof item.productName === "string" ? item.productName : "Reference",
          });
        }
      }
    }
  }

  return results;
}

/**
 * Loads uploads map for item upload IDs so reference images always have resolved URLs and fileNames.
 */
export async function loadReferenceImagesForItems(items: unknown): Promise<ChatAttachment[]> {
  const uploadIds = collectItemUploadIds(items);
  let uploadsById: Map<string, typeof uploads.$inferSelect> | undefined;
  if (uploadIds.length > 0) {
    const rows = await db
      .select()
      .from(uploads)
      .where(inArray(uploads.id, uploadIds));
    uploadsById = new Map(rows.map((row) => [row.id, row]));
  }
  return extractReferenceImagesFromItems(items, uploadsById);
}

/**
 * Strips heavy media links from items JSON while preserving product specs, pricing, and event metadata.
 */
export function stripMediaFromItems<T extends Record<string, any>>(items: T[] | null | undefined): T[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const copy: Record<string, any> = {
      ...item,
      logoUploadId: null,
      referenceUploadId: null,
      referenceImages: [],
    };
    delete copy.logoKey;
    delete copy.logoUrl;
    delete copy.referenceKey;
    delete copy.referenceUrl;
    delete copy.referenceUrls;
    return copy as T;
  });
}

/**
 * Deletes Cloudinary files and upload rows for a set of attachments and upload IDs.
 */
async function deleteMediaAssets(
  attachments: ChatAttachment[],
  extraUploadIds: string[] = []
): Promise<void> {
  const uploadIdSet = new Set<string>(
    extraUploadIds.filter((id) => UUID_REGEX.test(id))
  );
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
    uploadRows = await db
      .select()
      .from(uploads)
      .where(inArray(uploads.id, uploadIds));
  } else if (urls.length > 0) {
    uploadRows = await db
      .select()
      .from(uploads)
      .where(inArray(uploads.objectKey, urls));
  }

  for (const row of uploadRows) {
    const pid = row.publicId || extractCloudinaryPublicId(row.objectKey);
    if (pid) {
      const resourceType =
        row.contentType === "application/pdf" ? "raw" : "image";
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
    const rows = await db
      .select()
      .from(uploads)
      .where(inArray(uploads.id, extraUploadIds));
    uploadsById = new Map(rows.map((r) => [r.id, r]));
  }

  const refAttachments = [
    ...extractReferenceImagesFromItems(order.itemsSnapshot, uploadsById),
    ...(linkedQuote
      ? extractReferenceImagesFromItems(linkedQuote.items, uploadsById)
      : []),
  ];

  const messageAttachments: ChatAttachment[] = [
    ...oMessages.flatMap((m) => (Array.isArray(m.attachments) ? m.attachments : [])),
    ...qMessages.flatMap((m) => (Array.isArray(m.attachments) ? m.attachments : [])),
  ];

  await deleteMediaAssets(
    [...refAttachments, ...messageAttachments],
    extraUploadIds
  );

  // Delete chat messages and strip heavy image links from snapshots
  await Promise.all([
    db.delete(orderMessages).where(eq(orderMessages.orderId, orderId)),
    order.quotationId
      ? db
          .delete(quotationMessages)
          .where(eq(quotationMessages.quotationId, order.quotationId))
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

  // Only increment counters on transition into Completed/Cancelled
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
    const rows = await db
      .select()
      .from(uploads)
      .where(inArray(uploads.id, extraUploadIds));
    uploadsById = new Map(rows.map((r) => [r.id, r]));
  }

  const refAttachments = extractReferenceImagesFromItems(quote.items, uploadsById);
  const messageAttachments = qMessages.flatMap((m) =>
    Array.isArray(m.attachments) ? m.attachments : []
  );

  await deleteMediaAssets(
    [...refAttachments, ...messageAttachments],
    extraUploadIds
  );

  // Record metrics and preserve highest quotation sequence before deleting row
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

  await db
    .delete(quotationMessages)
    .where(eq(quotationMessages.quotationId, quotationId));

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
