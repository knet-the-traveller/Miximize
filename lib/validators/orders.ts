import { z } from "zod";
import { ORDER_STATUSES } from "@/lib/db/schema";

export const PAYMENT_METHODS = [
  "Bank Transfer (BDO)",
  "Bank Transfer (BPI)",
  "GCash",
  "Cash on Delivery",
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
  referenceNumber: z.string().min(3, "Payment transaction / reference number is required").max(100),
  proofKey: z.string().optional(), // Object key in Neon Object Storage
});

export const confirmPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  orderId: z.string().min(1),
  confirmed: z.boolean(),
  notes: z.string().optional(),
});
