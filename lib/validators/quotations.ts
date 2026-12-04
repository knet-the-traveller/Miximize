import { z } from "zod";

export const quotationItemInputSchema = z
  .object({
    productId: z.string().min(1),
    productName: z.string().min(1),
    quantity: z.number().int().min(1),
    color: z.string().min(1),
    size: z.string().nullable().optional(),
    printMethod: z.string().min(1),
    placement: z.string().min(1),
    designNotes: z.string().optional().default(""),
    logoKey: z.string().optional(),
    referenceKey: z.string().optional(),
    referenceImages: z
      .array(
        z.object({
          url: z.string().min(1),
          publicId: z.string().nullable().optional(),
          uploadId: z.string().nullable().optional(),
          fileName: z.string().nullable().optional(),
        })
      )
      .min(1, "Please upload at least one reference image.")
      .max(3),
    eventType: z.string().min(1),
    eventTypeOther: z.string().optional().default(""),
    targetDeliveryDate: z.string().optional().default(""),
    estimatedUnitPrice: z.number().positive(),
    estimatedSubtotal: z.number().positive(),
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
  shippingRegion: z.string().min(2, "Region is required"),
  shippingPostalCode: z.string().min(3, "Postal code is required").max(12),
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
