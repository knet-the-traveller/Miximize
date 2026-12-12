"use server";

import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  inquiries,
  invoices,
  orderDocuments,
  orderMessages,
  orders,
  payments,
  products,
  quotations,
} from "@/lib/db/schema";
import { submitQuotationRequestSchema } from "@/lib/validators/quotations";
import { getSessionProfile } from "@/lib/auth/server";
import {
  generateAccessToken,
  grantMultipleClientRequests,
} from "@/lib/auth/client-token";
import { FALLBACK_PRODUCTS, MAX_ORDER_QUANTITY, calculateTierPrice } from "@/lib/products";
import { ensureCatalogSeeded } from "@/lib/catalog-seed";
import { isTrustedCloudinaryUrl, isTrustedUploadUrl } from "@/lib/upload-validation";
import { ensureUploadRecord } from "@/lib/db/upload-helpers";
import { publishEntityUpdate } from "@/lib/chat-events";
import { sendOrderUpdateEmail } from "@/lib/email/mailer";
import { formatPHP } from "@/lib/utils";
import { formatShippingCity } from "@/lib/constants/ph-locations";
import {
  buildQuotationItemsWithUploads,
  generateNextInquiryReference,
  generateNextOrderId,
  getEstimatedShippingFee,
} from "./order-helpers";

/**
 * Customer reviews basket, enters details, and submits an order ->
 * Computes authoritative tier prices server-side, validates trusted upload URLs,
 * and creates Inquiry, Quotation, Order (MXM-XXXXXX), Invoice, and optional Payment Proof / PO.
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
    const data = parsed.data;

    if (data.poUpload?.url && !isTrustedCloudinaryUrl(data.poUpload.url)) {
      return { success: false, error: "Invalid Purchase Order attachment URL." };
    }
    if (data.paymentProof?.proofUrl && !isTrustedCloudinaryUrl(data.paymentProof.proofUrl)) {
      return { success: false, error: "Invalid payment receipt URL." };
    }

    // Recompute authoritative unit prices & MOQs server-side from catalog DB / fallback
    const catalogIds = Array.from(
      new Set(data.items.filter((i) => !i.isCustom && i.productId !== "custom").map((i) => i.productId))
    );
    let dbCatalogLoaded = false;
    let dbProductRows: (typeof products.$inferSelect)[] = [];
    if (catalogIds.length > 0 && process.env.DATABASE_URL) {
      try {
        await ensureCatalogSeeded();
        dbProductRows = await db
          .select()
          .from(products)
          .where(inArray(products.id, catalogIds));
        dbCatalogLoaded = true;
      } catch {
        dbProductRows = [];
      }
    }
    const dbProductsById = new Map(dbProductRows.map((p) => [p.id, p]));
    const fallbackById = new Map(FALLBACK_PRODUCTS.map((p) => [p.id, p]));

    const authoritativeItems: any[] = [];
    let hasCustomItems = false;
    for (const item of data.items) {
      const isCustomItem = Boolean(item.isCustom || item.productId === "custom");
      // The company logo is required. Design references are optional and only kept when
      // the customer chose to upload them (the two choices are mutually exclusive).
      if (!isTrustedUploadUrl(item.logoImage.url)) {
        return {
          success: false,
          error: `A valid company logo is required for ${item.productName}.`,
        };
      }
      const logoImage = { ...item.logoImage };
      const cleanRefs =
        item.designPreference === "custom"
          ? (item.referenceImages || []).filter((img) => isTrustedUploadUrl(img.url))
          : [];
      if (item.designPreference === "custom" && cleanRefs.length === 0) {
        return {
          success: false,
          error: `Please upload a valid design reference image for ${item.productName}, or choose the existing product design.`,
        };
      }
      const artworkFields = {
        logoImage,
        designPreference: item.designPreference,
        logoKey: logoImage.url,
        referenceKey: cleanRefs[0]?.url,
        referenceImages: cleanRefs,
      };

      if (item.quantity > MAX_ORDER_QUANTITY) {
        return {
          success: false,
          error: `Maximum order quantity for ${item.productName} is ${MAX_ORDER_QUANTITY.toLocaleString()} pcs.`,
        };
      }
      if (isCustomItem) {
        hasCustomItems = true;
        if (item.quantity < 1) {
          return {
            success: false,
            error: `Minimum order quantity for ${item.productName} is 1 pc.`,
          };
        }
        authoritativeItems.push({
          ...item,
          productId: "custom",
          isCustom: true,
          productName: item.productName.trim(),
          customDescription: (item.customDescription || item.productName).trim(),
          ...artworkFields,
          estimatedUnitPrice: 0,
          estimatedSubtotal: 0,
        });
        continue;
      }

      const dbProd = dbProductsById.get(item.productId);
      if (dbProd && !dbProd.active) {
        return {
          success: false,
          error: `This product is no longer available: ${item.productName}. Please remove it from your basket to continue.`,
        };
      }
      if (dbCatalogLoaded && !dbProd) {
        return {
          success: false,
          error: `This product is no longer available: ${item.productName}. Please remove it from your basket to continue.`,
        };
      }
      const fbProd = fallbackById.get(item.productId);
      const catalogProduct = dbProd || fbProd;
      if (!catalogProduct) {
        return {
          success: false,
          error: `This product is no longer available: ${item.productName}. Please remove it from your basket to continue.`,
        };
      }
      const minQty = Number(catalogProduct.minQty || 1);
      if (item.quantity < minQty) {
        return {
          success: false,
          error: `Minimum order quantity for ${catalogProduct.name} is ${minQty} pcs.`,
        };
      }
      const calc = calculateTierPrice(catalogProduct, item.quantity);
      authoritativeItems.push({
        ...item,
        productName: catalogProduct.name,
        ...artworkFields,
        estimatedUnitPrice: calc.unitPrice,
        estimatedSubtotal: calc.subtotal,
      });
    }

    if (hasCustomItems && data.paymentTiming === "pay_now") {
      return {
        success: false,
        error:
          "Orders containing custom unlisted products require admin pricing review before online payment.",
      };
    }

    const [inquiryReference, { orderId, invoiceId }, { itemsPayload, storedUploads }] =
      await Promise.all([
        generateNextInquiryReference(),
        generateNextOrderId(),
        buildQuotationItemsWithUploads(authoritativeItems, true),
      ]);
    const quoteId = orderId;

    const subtotalNum = authoritativeItems.reduce(
      (sum, item) => sum + Number(item.estimatedSubtotal),
      0
    );
    const shippingNum = getEstimatedShippingFee(data.shippingRegion);
    const grandTotalNum = subtotalNum + shippingNum;

    const subtotal = subtotalNum.toFixed(2);
    const shippingFee = shippingNum.toFixed(2);
    const grandTotal = grandTotalNum.toFixed(2);
    const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const proposedDelivery = (data.requestedDeliveryDate || "").trim() || null;

    const itemsSnapshot = itemsPayload.map((item) => ({
      ...item,
      unitPrice: Number(item.estimatedUnitPrice),
      subtotal: Number(item.estimatedSubtotal),
    }));

    const normalizedEmail = data.email.trim().toLowerCase();
    // Stored as "City, Province" (just "City" in Metro Manila) in the existing shipping_city column.
    const shippingCityValue = formatShippingCity(
      data.shippingRegion,
      data.shippingProvince,
      data.shippingCity
    );
    // Customers do not have accounts/logins; never stamp a staff session ID on guest orders.
    const customerProfileId: string | null = null;

    const insertInquiryValues = (refNo: string) => ({
      referenceNo: refNo,
      customerId: customerProfileId,
      customerName: data.customerName,
      email: normalizedEmail,
      phone: data.phone,
      subject: `Order ${orderId} (${quoteId})`,
      message: `Confirmed order for ${authoritativeItems.length} customized item${authoritativeItems.length === 1 ? "" : "s"}.`,
      items: authoritativeItems.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        notes: [
          item.designNotes,
          item.targetDeliveryDate ? `Preferred delivery: ${item.targetDeliveryDate}` : "",
        ]
          .filter(Boolean)
          .join(" — "),
      })),
      attachmentIds: storedUploads.map((upload) => upload.id),
      status: "Confirmed" as const,
    });

    let effectiveInquiryRef = inquiryReference;
    let inquiry: typeof inquiries.$inferSelect;
    try {
      const [row] = await db
        .insert(inquiries)
        .values(insertInquiryValues(effectiveInquiryRef))
        .returning();
      inquiry = row;
    } catch {
      effectiveInquiryRef = `${inquiryReference}-${orderId.slice(-4)}`;
      const [row] = await db
        .insert(inquiries)
        .values(insertInquiryValues(effectiveInquiryRef))
        .returning();
      inquiry = row;
    }

    try {
      await db.insert(quotations).values({
        id: quoteId,
        inquiryId: inquiry.id,
        customerId: customerProfileId,
        customerName: data.customerName,
        company: data.company || "",
        email: normalizedEmail,
        phone: data.phone,
        shippingStreet: data.shippingStreet,
        shippingCity: shippingCityValue,
        shippingRegion: data.shippingRegion,
        shippingPostalCode: data.shippingPostalCode,
        status: "Submitted",
        items: itemsPayload,
        estimatedTotal: subtotal,
        adminSubtotal: subtotal,
        adminShippingFee: shippingFee,
        adminDiscount: "0.00",
        adminGrandTotal: grandTotal,
        estimatedDelivery: proposedDelivery,
        validUntil,
      });

      const isCod = data.paymentMethod === "Cash on Delivery";
      const hasUpfrontProof =
        !isCod && data.paymentTiming === "pay_now" && Boolean(data.paymentProof?.referenceNumber);
      const effectiveTerms = isCod ? "Cash on Delivery" : data.paymentTerms;
      const deliveryNoteSuffix = proposedDelivery
        ? ` Proposed delivery date: ${proposedDelivery} (subject to admin confirmation).`
        : "";
      const initialHistoryNote =
        (hasUpfrontProof
          ? `Order ${orderId} submitted with ${data.paymentMethod} (${effectiveTerms}) payment proof (Ref: ${data.paymentProof?.referenceNumber}). Awaiting admin review & verification.`
          : isCod
          ? `Order ${orderId} submitted with Cash on Delivery. Awaiting admin review.`
          : `Order ${orderId} submitted (Pay After Review via ${data.paymentMethod}). Awaiting admin review.`) +
        deliveryNoteSuffix;

      await db.insert(orders).values({
        id: orderId,
        quotationId: quoteId,
        customerId: customerProfileId,
        customerName: data.customerName,
        company: data.company || "",
        email: normalizedEmail,
        phone: data.phone,
        shippingStreet: data.shippingStreet,
        shippingCity: shippingCityValue,
        shippingRegion: data.shippingRegion,
        shippingPostalCode: data.shippingPostalCode,
        status: "Agreement and Purchase Order",
        stockDeducted: false,
        subtotal,
        shippingFee,
        grandTotal,
        estimatedDelivery: proposedDelivery,
        paymentArrangement: {
          method: data.paymentMethod,
          terms: effectiveTerms,
        },
        itemsSnapshot,
        history: [
          {
            status: "Agreement and Purchase Order",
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
          const uploadRow = await ensureUploadRecord({
            ownerId: user?.id || null,
            objectKey: data.paymentProof.proofUrl,
            publicId: data.paymentProof.proofPublicId || null,
            fileName: data.paymentProof.proofFileName || `payment-proof-${orderId}`,
            contentType: "image/jpeg",
            category: "proof_of_payment",
          });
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

      const hasUploadedPo = Boolean(data.poUpload?.url);
      if (hasUploadedPo && data.poUpload) {
        const poUploadRecord = await ensureUploadRecord({
          ownerId: user?.id || null,
          objectKey: data.poUpload.url,
          publicId: data.poUpload.publicId || null,
          fileName: data.poUpload.fileName || `PO-${orderId}`,
          contentType: "application/octet-stream",
          category: "purchase_order",
        });

        if (poUploadRecord) {
          await db.insert(orderDocuments).values({
            orderId,
            type: "po",
            title: data.poUpload.fileName || "Purchase Order",
            uploadId: poUploadRecord.id,
            status: "pending",
            uploadedBy: user?.id || null,
          });
        }
      }

      const welcomeLines = [
        `Order update: Thank you for submitting order ${orderId} (Total: ${formatPHP(grandTotalNum)}).`,
        proposedDelivery
          ? `Proposed Expected Delivery: ${proposedDelivery} (subject to admin confirmation).`
          : "",
        hasUploadedPo
          ? "Your attached Purchase Order has been received and is awaiting admin review."
          : "Next step: Please sign your Purchase Order (PO) using the Sign / Submit PO button at the top (or in the Purchase Order & Signature section) so our team can approve your order.",
      ].filter(Boolean);

      await db.insert(orderMessages).values({
        orderId,
        senderProfileId: null,
        senderRole: "admin",
        body: welcomeLines.join("\n"),
        attachments: [],
      });

      void sendOrderUpdateEmail({
        to: data.email.toLowerCase(),
        orderId,
        subject: `Order ${orderId} Received — Action Required: Sign Purchase Order`,
        heading: `Order ${orderId} Submitted`,
        message: welcomeLines.join("\n"),
        ctaLabel: "Open Order & Sign PO",
        ctaPath: `/orders/${orderId}`,
      }).catch(() => undefined);
    } catch (error) {
      await db.delete(orders).where(eq(orders.id, orderId)).catch(() => undefined);
      await db.delete(quotations).where(eq(quotations.id, quoteId)).catch(() => undefined);
      await db.delete(inquiries).where(eq(inquiries.id, inquiry.id)).catch(() => undefined);
      throw error;
    }

    await grantMultipleClientRequests([
      { kind: "order", id: orderId },
      { kind: "quotation", id: quoteId },
    ]);
    await publishEntityUpdate("order", orderId, "order_created");
    await publishEntityUpdate("quotation", quoteId, "quotation_created");

    return {
      success: true,
      orderId,
      quotationId: quoteId,
      inquiryReference: effectiveInquiryRef,
      accessToken: generateAccessToken("order", orderId),
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to confirm order.",
    };
  }
}
