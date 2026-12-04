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

export const updateOrderStatusSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  note: z.string().min(2, "Status note is required").max(500),
  estimatedDelivery: z.string().optional(),
});

export const submitPaymentSchema = z.object({
  orderId: z.string().min(1),
  method: z.enum(PAYMENT_METHODS),
  terms: z.enum(PAYMENT_TERMS).optional().default("Full Payment"),
  amount: z.number().positive().optional(),
  referenceNumber: z.string().min(3, "Payment transaction / reference number is required").max(100),
  proofKey: z.string().min(1, "Payment screenshot / receipt is required"), // URL or object key
  proofFileName: z.string().optional(),
});

export const confirmPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  orderId: z.string().min(1),
  confirmed: z.boolean(),
  notes: z.string().optional(),
});
