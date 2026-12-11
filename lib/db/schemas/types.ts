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
  "Agreement and Purchase Order",
  "Pre-Production",
  "Payment",
  "Mass Production",
  "Delivery",
  "Completion",
  "Archive",
  "Cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface JourneyStageDef {
  step: number;
  key: string;
  label: string;
  shortLabel: string;
}

export const JOURNEY_STAGES: readonly JourneyStageDef[] = [
  { step: 1, key: "Initial Order / Inquiry", label: "Initial Order / Inquiry", shortLabel: "Inquiry" },
  { step: 2, key: "Confirmation", label: "Confirmation", shortLabel: "Confirmation" },
  { step: 3, key: "Initial Quotation", label: "Initial Quotation", shortLabel: "Quotation" },
  { step: 4, key: "Agreement and Purchase Order", label: "Agreement and Purchase Order", shortLabel: "Agreement & PO" },
  { step: 5, key: "Pre-Production", label: "Pre-Production", shortLabel: "Pre-Production" },
  { step: 6, key: "Payment", label: "Payment", shortLabel: "Payment" },
  { step: 7, key: "Mass Production", label: "Mass Production", shortLabel: "Mass Production" },
  { step: 8, key: "Delivery", label: "Delivery", shortLabel: "Delivery" },
  { step: 9, key: "Completion", label: "Completion", shortLabel: "Completion" },
  { step: 10, key: "Archive", label: "Archive", shortLabel: "Archive" },
] as const;

export const LEGACY_ORDER_STATUS_MAP: Record<string, OrderStatus> = {
  "Pending Review": "Agreement and Purchase Order",
  "Pending Payment": "Payment",
  "Payment Confirmed": "Payment",
  "In Production": "Mass Production",
  "Quality Check": "Mass Production",
  "Ready for Shipping": "Delivery",
  Shipped: "Delivery",
  Delivered: "Delivery",
  Completed: "Completion",
};

export function normalizeOrderStatus(status: string | null | undefined): OrderStatus {
  if (!status) return "Agreement and Purchase Order";
  if ((ORDER_STATUSES as readonly string[]).includes(status)) {
    return status as OrderStatus;
  }
  return LEGACY_ORDER_STATUS_MAP[status] ?? "Agreement and Purchase Order";
}

export function getJourneyStageIndexForOrder(status: string | null | undefined): number {
  const normalized = normalizeOrderStatus(status);
  if (normalized === "Cancelled") return -1;
  return JOURNEY_STAGES.findIndex((s) => s.key === normalized);
}

export function getJourneyStageIndexForQuotation(status: string | null | undefined): number {
  if (status === "Accepted") return 3; // Agreement and Purchase Order
  if (status === "Declined" || status === "Expired") return -1;
  return 2; // Initial Quotation
}

export function getJourneyStageIndexForInquiry(status: string | null | undefined): number {
  if (status === "Awaiting Clarification" || status === "Confirmed") return 1; // Confirmation
  if (status === "Quoted" || status === "Resolved") return 2; // Initial Quotation
  return 0; // Initial Order / Inquiry
}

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
  /**
   * Set on customer artwork pinned in order chats so staff can tell the company logo
   * from design reference images. Absent on ordinary chat attachments and legacy items.
   */
  kind?: "logo" | "reference";
}

export type DesignPreference = "existing" | "custom";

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
  /** Company logo (required on new requests). Older items have none. */
  logoImage?: ChatAttachment | null;
  /** "existing" = follow the product's existing design; "custom" = customer uploaded references. */
  designPreference?: DesignPreference;
  /** Design reference images only. On older items this may also contain the logo. */
  referenceImages?: ChatAttachment[];
  eventType: string;
  eventTypeOther?: string;
  targetDeliveryDate?: string | null;
  estimatedUnitPrice: string;
  estimatedSubtotal: string;
  adminUnitPrice?: string | null;
  adminSubtotal?: string | null;
}

export interface QuotationHistoryItemSnapshot {
  itemId: string;
  productName: string;
  quantity: number;
  unitPrice: string;
  subtotal: string;
}

export interface QuotationHistoryEntry {
  action: "quoted" | "revised" | "accepted" | "revision_requested" | "declined";
  status: QuotationStatus;
  actorRole: "admin" | "customer";
  actorName?: string | null;
  note?: string | null;
  subtotal?: string | null;
  shippingFee?: string | null;
  discount?: string | null;
  grandTotal?: string | null;
  validUntil?: string | null;
  estimatedDelivery?: string | null;
  itemPricings?: QuotationHistoryItemSnapshot[];
  createdAt: string;
}

export interface OrderCustomerReview {
  rating: number;
  comment: string;
  photos?: ChatAttachment[];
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
