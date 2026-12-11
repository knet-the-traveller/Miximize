import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { uploads, type ChatAttachment } from "@/lib/db/schema";
import { isTrustedUploadUrl } from "@/lib/upload-validation";

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates and normalizes chat / stage-update image attachments.
 */
export function sanitizeAttachments(input: unknown, maxCount = 5): ChatAttachment[] {
  if (!Array.isArray(input)) return [];
  const clean: ChatAttachment[] = [];
  for (const raw of input.slice(0, maxCount)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const url = typeof item.url === "string" ? item.url.trim() : "";
    if (!isTrustedUploadUrl(url)) {
      continue;
    }
    clean.push({
      url,
      publicId:
        typeof item.publicId === "string" && item.publicId.trim() ? item.publicId.trim() : null,
      uploadId:
        typeof item.uploadId === "string" && UUID_REGEX.test(item.uploadId) ? item.uploadId : null,
      fileName:
        typeof item.fileName === "string" && item.fileName.trim()
          ? item.fileName.trim().slice(0, 200)
          : null,
    });
  }
  return clean;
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
    const logoImage = rec.logoImage as Record<string, unknown> | null | undefined;
    if (
      logoImage &&
      typeof logoImage === "object" &&
      typeof logoImage.uploadId === "string" &&
      UUID_REGEX.test(logoImage.uploadId)
    ) {
      ids.add(logoImage.uploadId);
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

    // New items keep the company logo separate from the design references, so tag each one.
    // Older items have no logoImage and stay untagged.
    const logoRec =
      item.logoImage && typeof item.logoImage === "object"
        ? (item.logoImage as Record<string, unknown>)
        : null;
    const hasSeparateLogo = Boolean(logoRec && typeof logoRec.url === "string" && logoRec.url);
    if (logoRec && hasSeparateLogo) {
      const uploadId = typeof logoRec.uploadId === "string" ? logoRec.uploadId : null;
      const uploadRow = uploadId ? uploadsById?.get(uploadId) : undefined;
      pushAttachment({
        url: logoRec.url as string,
        publicId:
          (typeof logoRec.publicId === "string" ? logoRec.publicId : null) ||
          uploadRow?.publicId ||
          null,
        uploadId,
        fileName:
          (typeof logoRec.fileName === "string" ? logoRec.fileName : null) ||
          uploadRow?.fileName ||
          "Company logo",
        kind: "logo",
      });
    }

    if (Array.isArray(item.referenceImages)) {
      for (const img of item.referenceImages) {
        if (!img || typeof img !== "object") continue;
        const rec = img as Record<string, unknown>;
        const url = typeof rec.url === "string" ? rec.url : "";
        if (!url) continue;
        const uploadId = typeof rec.uploadId === "string" ? rec.uploadId : null;
        const uploadRow = uploadId ? uploadsById?.get(uploadId) : undefined;
        pushAttachment({
          ...(hasSeparateLogo ? { kind: "reference" as const } : {}),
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
    const rows = await db.select().from(uploads).where(inArray(uploads.id, uploadIds));
    uploadsById = new Map(rows.map((row) => [row.id, row]));
  }
  return extractReferenceImagesFromItems(items, uploadsById);
}

/**
 * Strips heavy media links from items JSON while preserving product specs, pricing, and event metadata.
 */
export function stripMediaFromItems<T extends Record<string, any>>(
  items: T[] | null | undefined
): T[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const copy: Record<string, any> = {
      ...item,
      logoUploadId: null,
      referenceUploadId: null,
      logoImage: null,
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
