import crypto from "crypto";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  inquiries,
  orders,
  uploads,
  type ChatAttachment,
  type QuotationItemRecord,
} from "@/lib/db/schema";
import { isTrustedUploadUrl } from "@/lib/upload-validation";

const MXM_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generates a unique brand-prefixed Order ID, e.g. MXM-7K9P2A
 */
export async function generateNextOrderId(): Promise<{ orderId: string; invoiceId: string }> {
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

export { getEstimatedShippingFee } from "@/lib/shipping";

/**
 * Generates the customer-facing inquiry reference paired with an order/quotation request.
 */
export async function generateNextInquiryReference(): Promise<string> {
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
    // Fall back to 0001 if lookup fails.
  }

  return `${prefix}0001`;
}

/**
 * Resolves uploaded reference images for submitted quotation/order items and links upload records.
 */
export async function buildQuotationItemsWithUploads(
  rawItems: Array<{
    productId: string;
    productName: string;
    isCustom?: boolean;
    customDescription?: string;
    quantity: number;
    color: string;
    size?: string | null;
    printMethod: string;
    placement: string;
    designNotes?: string;
    logoKey?: string;
    referenceKey?: string;
    logoImage?: {
      url: string;
      publicId?: string | null;
      uploadId?: string | null;
      fileName?: string | null;
    };
    designPreference?: "existing" | "custom";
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
        ...[item.logoKey, item.referenceKey, item.logoImage?.url].filter((key): key is string =>
          Boolean(key)
        ),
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
    const matchedLogo = item.logoImage ? uploadsByKey.get(item.logoImage.url) : undefined;
    const normalizedLogo: ChatAttachment | null = item.logoImage
      ? {
          url: item.logoImage.url,
          publicId: item.logoImage.publicId || matchedLogo?.publicId || null,
          uploadId: item.logoImage.uploadId || matchedLogo?.id || null,
          fileName: item.logoImage.fileName || matchedLogo?.fileName || null,
        }
      : null;

    // Legacy items (no separate logo) kept every upload in referenceImages, so rebuild
    // them from the old keys. New items must not have the logo mixed into the references.
    if (!normalizedLogo && normalizedRefs.length === 0) {
      for (const fallbackKey of [item.logoKey, item.referenceKey]) {
        if (
          fallbackKey &&
          isTrustedUploadUrl(fallbackKey) &&
          !normalizedRefs.some((r) => r.url === fallbackKey)
        ) {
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
      ...(item.isCustom || item.productId === "custom"
        ? {
            isCustom: true,
            customDescription: item.customDescription || item.productName,
          }
        : {}),
      quantity: item.quantity,
      color: item.color,
      size: item.size || null,
      printMethod: item.printMethod,
      placement: item.placement,
      designNotes: item.designNotes || "",
      ...(normalizedLogo
        ? {
            logoImage: normalizedLogo,
            designPreference: item.designPreference || "existing",
            logoUploadId: normalizedLogo.uploadId || null,
            referenceUploadId:
              uploadsByKey.get(item.referenceKey || "")?.id || normalizedRefs[0]?.uploadId || null,
          }
        : {
            logoUploadId:
              uploadsByKey.get(item.logoKey || "")?.id || normalizedRefs[0]?.uploadId || null,
            referenceUploadId:
              uploadsByKey.get(item.referenceKey || "")?.id || normalizedRefs[1]?.uploadId || null,
          }),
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
