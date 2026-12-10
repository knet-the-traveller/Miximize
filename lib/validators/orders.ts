import { z } from "zod";
import { ORDER_STATUSES } from "@/lib/db/schema";

export const PAYMENT_METHODS = [
  "GCash",
  "Bank Transfer (BPI)",
  "Cash on Delivery",
] as const;

export const PAYMENT_TERMS = [
  "Full Payment",
  "50% Downpayment / 50% Upon Delivery",
] as const;

export const chatAttachmentInputSchema = z.object({
  url: z.string().min(1),
  publicId: z.string().nullable().optional(),
  uploadId: z.string().nullable().optional(),
  fileName: z.string().nullable().optional(),
});

export const updateOrderStatusSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  note: z.string().max(1000).optional().default(""),
  customNote: z.string().max(1000).optional(),
  carrier: z.string().max(120).optional(),
  trackingNumber: z.string().max(120).optional(),
  estimatedDelivery: z.string().optional(),
  attachments: z.array(chatAttachmentInputSchema).max(5).optional().default([]),
});

export const submitPaymentSchema = z.object({
  orderId: z.string().min(1),
  method: z.enum(PAYMENT_METHODS),
  terms: z.enum(PAYMENT_TERMS).optional().default("Full Payment"),
  referenceNumber: z.string().min(3, "Payment transaction / reference number is required").max(100),
  proofKey: z.string().min(1, "Payment screenshot / receipt is required"), // URL or object key
  proofFileName: z.string().optional(),
  accessToken: z.string().nullable().optional(),
});

export const confirmDeliveryReviewSchema = z.object({
  orderId: z.string().min(1),
  rating: z.number().int().min(1, "Please select a rating from 1 to 5 stars.").max(5),
  comment: z.string().max(1000, "Review must be 1,000 characters or less.").optional().default(""),
  photos: z.array(chatAttachmentInputSchema).max(5, "Maximum 5 photos per review.").optional().default([]),
  accessToken: z.string().nullable().optional(),
});
