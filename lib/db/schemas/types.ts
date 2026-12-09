export const USER_ROLES = ["customer", "admin", "owner"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const INQUIRY_STATUSES = [
  "Open",
  "Awaiting Clarification",
  "Confirmed",
  "Quoted",
  "Resolved",
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const QUOTATION_STATUSES = [
  "Submitted",
  "Under Review",
  "Quoted",
  "Revision Requested",
  "Accepted",
  "Declined",
  "Expired",
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const ORDER_STATUSES = [
  "Pending Review",
  "Pending Payment",
  "Payment Confirmed",
  "In Production",
  "Quality Check",
  "Ready for Shipping",
  "Shipped",
  "Delivered",
  "Completed",
  "Cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const DOCUMENT_TYPES = ["po", "agreement", "mockup", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "revision_requested",
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export interface ProductPriceTier {
  minQty: number;
  discountPercent: number;
  unitPrice: number | string;
}

export interface ProductOptions {
  colors: { name: string; hex: string }[];
  printMethods: string[];
  placements: string[];
  sizes: string[] | null;
}

export interface InquiryItem {
  productId?: string;
  productName: string;
  quantity: number;
  notes?: string;
}

export interface ChatAttachment {
  url: string;
  publicId?: string | null;
  uploadId?: string | null;
  fileName?: string | null;
}

export interface QuotationItemRecord {
  id: string;
  productId: string | null;
  productName: string;
  isCustom?: boolean;
  customDescription?: string;
  quantity: number;
  color: string;
  size: string | null;
  printMethod: string;
  placement: string;
  designNotes?: string;
  logoUploadId?: string | null;
  referenceUploadId?: string | null;
  referenceImages?: ChatAttachment[];
  eventType: string;
  eventTypeOther?: string;
  targetDeliveryDate?: string | null;
  estimatedUnitPrice: string;
  estimatedSubtotal: string;
  adminUnitPrice?: string | null;
  adminSubtotal?: string | null;
}

export interface OrderCustomerReview {
  rating: number;
  comment: string;
  submittedAt: string;
  approvedForPublic?: boolean;
  approvedAt?: string | null;
  approvedBy?: string | null;
  commentRemovedAt?: string | null;
  commentRemovedBy?: string | null;
}

export interface OrderStatusEntry {
  status: string;
  note: string;
  createdAt: string;
  actorId?: string;
  attachments?: ChatAttachment[];
}

export interface PaymentArrangement {
  method: string;
  terms: string;
  revised?: boolean;
  ownerApprovedBy?: string | null;
  ownerApprovedAt?: string | null;
  schedules?: {
    label: string;
    dueDate: string;
    amount: number;
    status: "pending" | "paid";
  }[];
}

export interface InvoiceItem {
  productId?: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}
