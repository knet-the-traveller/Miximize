import { z } from "zod";
import { MAX_ORDER_QUANTITY } from "@/lib/constants/catalog";
import { isValidLocation } from "@/lib/constants/ph-locations";

const uploadedImageSchema = z.object({
  url: z.string().min(1),
  publicId: z.string().nullable().optional(),
  uploadId: z.string().nullable().optional(),
  fileName: z.string().nullable().optional(),
});

export const MAX_DESIGN_REFERENCE_IMAGES = 3;

export const quotationItemInputSchema = z
  .object({
    productId: z.string().min(1),
    productName: z.string().min(2, "Product description must be at least 2 characters").max(200),
    isCustom: z.boolean().optional().default(false),
    customDescription: z.string().max(1500).optional().default(""),
    quantity: z
      .number()
      .int()
      .min(1)
      .max(MAX_ORDER_QUANTITY, `Maximum order quantity is ${MAX_ORDER_QUANTITY.toLocaleString()} pieces per item.`),
    color: z.string().min(1),
    size: z.string().nullable().optional(),
    printMethod: z.string().min(1),
    placement: z.string().min(1),
    designNotes: z.string().optional().default(""),
    logoKey: z.string().optional(),
    referenceKey: z.string().optional(),
    // Company logo is required on every item.
    logoImage: z.object(uploadedImageSchema.shape, {
      required_error: "Please upload your company logo.",
      invalid_type_error: "Please upload your company logo.",
    }),
    // "existing" = follow the product's existing design; "custom" = customer uploaded references.
    designPreference: z.enum(["existing", "custom"]).optional().default("existing"),
    // Design reference images are optional. Ignored unless designPreference is "custom".
    referenceImages: z
      .array(uploadedImageSchema)
      .max(
        MAX_DESIGN_REFERENCE_IMAGES,
        `You can upload up to ${MAX_DESIGN_REFERENCE_IMAGES} design reference images.`
      )
      .optional()
      .default([]),
    eventType: z.string().min(1),
    eventTypeOther: z.string().optional().default(""),
    targetDeliveryDate: z.string().optional().default(""),
    estimatedUnitPrice: z.number().min(0),
    estimatedSubtotal: z.number().min(0),
  })
  .superRefine((item, ctx) => {
    const isCustom = item.isCustom || item.productId === "custom";
    if (!isCustom && (item.estimatedUnitPrice <= 0 || item.estimatedSubtotal <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Catalog items must have a positive estimated price.",
        path: ["estimatedUnitPrice"],
      });
    }
    if (item.designPreference === "custom" && item.referenceImages.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Upload at least one design reference image, or choose to use the existing product design.",
        path: ["referenceImages"],
      });
    }
    if (isCustom && item.productName.trim().length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please enter a product description (at least 3 characters).",
        path: ["productName"],
      });
    }
  })
  .refine(
    (item) => {
      if (item.eventType.toLowerCase() === "others") {
        const trimmed = (item.eventTypeOther || "").trim();
        return trimmed.length >= 3 && trimmed.length <= 60;
      }
      return true;
    },
    {
      message: "Please specify your event (between 3 and 60 characters).",
      path: ["eventTypeOther"],
    }
  );

export const submitQuotationRequestSchema = z.object({
  customerName: z.string().min(2, "Full name must be at least 2 characters").max(100),
  company: z.string().max(120).optional().default(""),
  email: z.string().email("Please provide a valid corporate email"),
  phone: z.string().min(7, "Valid contact number is required").max(30),
  shippingStreet: z.string().min(3, "Delivery street address is required").max(200),
  shippingCity: z.string().min(2, "City is required").max(100),
  shippingProvince: z.string().max(100).optional().default(""),
  shippingRegion: z.string().min(2, "Region is required"),
  shippingPostalCode: z.string().min(3, "Postal code is required").max(12),
  requestedDeliveryDate: z.string().max(40).optional().default(""),
  poUpload: z
    .object({
      url: z.string().min(1),
      publicId: z.string().nullable().optional(),
      fileName: z.string().nullable().optional(),
    })
    .optional()
    .nullable(),
  paymentMethod: z
    .enum(["GCash", "Bank Transfer (BPI)", "Cash on Delivery"])
    .optional()
    .default("GCash"),
  paymentTiming: z
    .enum(["pay_now", "pay_after_review", "cod"])
    .optional()
    .default("pay_after_review"),
  paymentTerms: z
    .enum(["Full Payment", "50% Downpayment / 50% Upon Delivery"])
    .optional()
    .default("Full Payment"),
  paymentProof: z
    .object({
      referenceNumber: z.string().min(3, "Payment reference number is required").max(100),
      proofUrl: z.string().min(1, "Payment screenshot / receipt is required"),
      proofPublicId: z.string().optional().nullable(),
      proofFileName: z.string().optional().nullable(),
    })
    .optional()
    .nullable(),
  items: z.array(quotationItemInputSchema).min(1, "Quotation basket cannot be empty"),
}).superRefine((data, ctx) => {
  // City must come from the fixed PSGC list for the chosen region (and province).
  if (!isValidLocation(data.shippingRegion, data.shippingProvince, data.shippingCity)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Please select a valid province and city for your delivery region.",
      path: ["shippingCity"],
    });
  }
});

export const adminQuotationPricingSchema = z.object({
  quotationId: z.string().min(1),
  adminSubtotal: z.number().positive("Subtotal must be positive"),
  adminShippingFee: z.number().min(0, "Shipping fee cannot be negative"),
  adminDiscount: z.number().min(0).default(0),
  adminGrandTotal: z.number().positive("Grand total must be positive"),
  adminNotes: z.string().max(1000).optional().default(""),
  estimatedDelivery: z.string().optional().default(""),
  validUntilDays: z.number().int().min(1).max(90).default(30),
  itemPricings: z.array(
    z.object({
      itemId: z.string().uuid(),
      adminUnitPrice: z.number().positive(),
      adminSubtotal: z.number().positive(),
    })
  ),
});

export const requestRevisionSchema = z.object({
  quotationId: z.string().min(1),
  revisionNotes: z.string().min(5, "Please describe the revision request in at least 5 characters").max(1000),
  accessToken: z.string().nullable().optional(),
});
