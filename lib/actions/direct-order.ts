"use server";

import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  inquiries,
  invoices,
  notifications,
  orderDocuments,
  orders,
  payments,
  products,
  quotations,
  uploads,
} from "@/lib/db/schema";
import { submitQuotationRequestSchema } from "@/lib/validators/quotations";
import { getSessionProfile } from "@/lib/auth/server";
import { generateAccessToken, grantClientRequestAccess } from "@/lib/auth/client-token";
import { FALLBACK_PRODUCTS, MAX_ORDER_QUANTITY, calculateTierPrice } from "@/lib/products";
import { isTrustedUploadUrl } from "@/lib/upload-validation";
import { publishEntityUpdate } from "@/lib/chat-events";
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

    if (data.poUpload?.url && !isTrustedUploadUrl(data.poUpload.url)) {
      return { success: false, error: "Invalid Purchase Order attachment URL." };
    }
    if (data.paymentProof?.proofUrl && !isTrustedUploadUrl(data.paymentProof.proofUrl)) {
      return { success: false, error: "Invalid payment receipt URL." };
    }

    // Recompute authoritative unit prices & MOQs server-side from catalog DB / fallback
    const catalogIds = Array.from(
      new Set(data.items.filter((i) => !i.isCustom && i.productId !== "custom").map((i) => i.productId))
    );
    const dbProductRows = catalogIds.length
      ? await db
          .select()
          .from(products)
          .where(inArray(products.id, catalogIds))
          .catch(() => [])
      : [];
    const dbProductsById = new Map(dbProductRows.map((p) => [p.id, p]));
    const fallbackById = new Map(FALLBACK_PRODUCTS.map((p) => [p.id, p]));

    const authoritativeItems = [];
    let hasCustomItems = false;
    for (const item of data.items) {
      const isCustomItem = Boolean(item.isCustom || item.productId === "custom");
      const cleanRefs = (item.referenceImages || []).filter((img) => isTrustedUploadUrl(img.url));
      if (cleanRefs.length === 0) {
        return {
          success: false,
          error: `At least one valid reference image is required for ${item.productName}.`,
        };
      }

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
          referenceImages: cleanRefs,
          estimatedUnitPrice: 0,
          estimatedSubtotal: 0,
        });
        continue;
      }

      const dbProd = dbProductsById.get(item.productId);
      const fbProd = fallbackById.get(item.productId);
      const catalogProduct = dbProd || fbProd;
      if (!catalogProduct) {
        return { success: false, error: `Unknown product: ${item.productName}` };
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
        referenceImages: cleanRefs,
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

    const inquiryReference = await generateNextInquiryReference();
    const { orderId, invoiceId } = await generateNextOrderId();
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

    const { itemsPayload, storedUploads } = await buildQuotationItemsWithUploads(
      authoritativeItems,
      true
    );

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
        message: `${data.customerName} submitted order ${orderId} (${authoritativeItems.length} item${authoritativeItems.length === 1 ? "" : "s"}, ${grandTotal}).`,
      })
      .catch(() => undefined);

    await grantClientRequestAccess("order", orderId);
    await publishEntityUpdate("order", orderId, "order_created");
    await publishEntityUpdate("quotation", quoteId, "quotation_created");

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
