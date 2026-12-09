export type AdminTabId =
  | "overview"
  | "quotations"
  | "orders"
  | "reviews"
  | "products"
  | "faqs"
  | "admins"
  | "inquiries";

export interface PipelineStageMetric {
  status: string;
  count: number;
  revenue: number;
}

export interface OverviewActivityItem {
  id: string;
  kind: "order" | "quotation" | "inquiry";
  title: string;
  subtitle: string;
  status: string;
  timestamp: string;
  tab: AdminTabId;
}

export interface AdminMetrics {
  totalQuotes: number;
  pendingQuotes: number;
  acceptedQuotesCount: number;
  expiringQuotesCount: number;
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  pendingOrderActions: number;
  openInquiries: number;
  totalRevenue: number;
  avgOrderValue: number;
  conversionRate: number;
  declinedQuotesCount: number;
  expiredQuotesCount: number;
  cancelledOrdersCount: number;
  declinedOrExpiredCount: number;
  pendingReviewsCount?: number;
  adminsCount?: number;
  orderPipeline: PipelineStageMetric[];
  recentActivity: OverviewActivityItem[];
}

export const EMPTY_METRICS: AdminMetrics = {
  totalQuotes: 0,
  pendingQuotes: 0,
  acceptedQuotesCount: 0,
  expiringQuotesCount: 0,
  totalOrders: 0,
  completedOrders: 0,
  activeOrders: 0,
  pendingOrderActions: 0,
  openInquiries: 0,
  totalRevenue: 0,
  avgOrderValue: 0,
  conversionRate: 0,
  declinedQuotesCount: 0,
  expiredQuotesCount: 0,
  cancelledOrdersCount: 0,
  declinedOrExpiredCount: 0,
  pendingReviewsCount: 0,
  adminsCount: 0,
  orderPipeline: [],
  recentActivity: [],
};

export interface SelectedThread {
  kind: "order" | "quotation";
  id: string;
}

export const NEEDS_ACTION_QUOTATION_STATUSES = [
  "Submitted",
  "Under Review",
  "Revision Requested",
] as const;

export function isQuotationNeedsAction(status: string | null | undefined): boolean {
  return (
    status === "Submitted" ||
    status === "Under Review" ||
    status === "Revision Requested"
  );
}

export interface StatusBadgeConfig {
  badge: string;
  dot: string;
  bgHex: string;
  textHex: string;
  dotHex: string;
  label: string;
  /** Customer-facing display label when it differs from the compact Admin UI label. */
  customerLabel?: string;
}

/**
 * Shared status-color and display-label map used as the single source of truth
 * across Admin Console tables, tabs, dropdowns, timelines, inquiries, exports,
 * and customer-facing status views.
 */
export const ADMIN_STATUS_BADGE_MAP: Record<string, StatusBadgeConfig> = {
  // Quotation statuses
  Submitted: {
    badge: "bg-indigo-50 text-indigo-700",
    dot: "bg-indigo-500",
    bgHex: "#EEF2FF",
    textHex: "#4338CA",
    dotHex: "#6366F1",
    label: "New",
    customerLabel: "Submitted",
  },
  "Under Review": {
    badge: "bg-orange-50 text-orange-700",
    dot: "bg-orange-500",
    bgHex: "#FFF7ED",
    textHex: "#C2410C",
    dotHex: "#F97316",
    label: "Under Review",
  },
  Quoted: {
    badge: "bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
    bgHex: "#EFF6FF",
    textHex: "#1D4ED8",
    dotHex: "#3B82F6",
    label: "Quoted",
  },
  "Revision Requested": {
    badge: "bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    bgHex: "#FFFBEB",
    textHex: "#B45309",
    dotHex: "#F59E0B",
    label: "Revision Requested",
  },
  Accepted: {
    badge: "bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
    bgHex: "#ECFDF5",
    textHex: "#047857",
    dotHex: "#10B981",
    label: "Accepted",
  },
  Declined: {
    badge: "bg-red-50 text-red-700",
    dot: "bg-red-500",
    bgHex: "#FEF2F2",
    textHex: "#B91C1C",
    dotHex: "#EF4444",
    label: "Declined",
  },

  // Order statuses
  "Pending Review": {
    badge: "bg-indigo-50 text-indigo-700",
    dot: "bg-indigo-500",
    bgHex: "#EEF2FF",
    textHex: "#4338CA",
    dotHex: "#6366F1",
    label: "Pending",
    customerLabel: "Pending Review",
  },
  "Pending Payment": {
    badge: "bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    bgHex: "#FFFBEB",
    textHex: "#B45309",
    dotHex: "#F59E0B",
    label: "Pending Payment",
  },
  "Payment Confirmed": {
    badge: "bg-teal-50 text-teal-700",
    dot: "bg-teal-500",
    bgHex: "#F0FDFA",
    textHex: "#0F766E",
    dotHex: "#14B8A6",
    label: "Payments",
    customerLabel: "Payment Confirmed",
  },
  "In Production": {
    badge: "bg-orange-50 text-orange-700",
    dot: "bg-orange-500",
    bgHex: "#FFF7ED",
    textHex: "#C2410C",
    dotHex: "#F97316",
    label: "In Production",
  },
  "Quality Check": {
    badge: "bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    bgHex: "#FFFBEB",
    textHex: "#B45309",
    dotHex: "#F59E0B",
    label: "Quality Check",
  },
  "Ready for Shipping": {
    badge: "bg-cyan-50 text-cyan-700",
    dot: "bg-cyan-500",
    bgHex: "#ECFEFF",
    textHex: "#0E7490",
    dotHex: "#06B6D4",
    label: "To Ship",
    customerLabel: "To Ship",
  },
  Shipped: {
    badge: "bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
    bgHex: "#EFF6FF",
    textHex: "#1D4ED8",
    dotHex: "#3B82F6",
    label: "Shipped",
  },
  Delivered: {
    badge: "bg-lime-50 text-lime-700",
    dot: "bg-lime-500",
    bgHex: "#F7FEE7",
    textHex: "#4D7C0F",
    dotHex: "#84CC16",
    label: "Delivered",
  },
  Completed: {
    badge: "bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-600",
    bgHex: "#DCFCE7",
    textHex: "#15803D",
    dotHex: "#16A34A",
    label: "Completed",
  },
  Cancelled: {
    badge: "bg-red-50 text-red-700",
    dot: "bg-red-500",
    bgHex: "#FEF2F2",
    textHex: "#B91C1C",
    dotHex: "#EF4444",
    label: "Cancelled",
  },
};

export const QUOTATION_STATUS_BADGE_MAP = ADMIN_STATUS_BADGE_MAP;

export function getAdminStatusBadge(
  status: string | null | undefined
): StatusBadgeConfig {
  if (status && status in ADMIN_STATUS_BADGE_MAP) {
    return ADMIN_STATUS_BADGE_MAP[status];
  }
  return {
    badge: "bg-neutral-100 text-neutral-600",
    dot: "bg-neutral-400",
    bgHex: "#F5F5F5",
    textHex: "#525252",
    dotHex: "#A3A3A3",
    label: status || "Unknown",
  };
}

export function getAdminStatusLabel(status: string | null | undefined): string {
  return getAdminStatusBadge(status).label;
}

export function getCustomerOrderStatusLabel(status: string | null | undefined): string {
  const badge = getAdminStatusBadge(status);
  return badge.customerLabel ?? badge.label;
}

export const getQuotationStatusBadge = getAdminStatusBadge;

/**
 * Returns true if an active (non-finalized, non-Pending Review) order needs payment verification.
 */
export function doesOrderNeedPaymentVerification(order: any): boolean {
  if (
    !order ||
    order.status === "Pending Review" ||
    order.status === "Completed" ||
    order.status === "Cancelled"
  ) {
    return false;
  }
  const isCod = order.paymentArrangement?.method === "Cash on Delivery";
  const payments = Array.isArray(order.payments) ? order.payments : [];
  const hasPendingPayment = payments.some((p: any) => p.status === "Pending");
  const totalConfirmed = payments
    .filter((p: any) => p.status === "Confirmed")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const isFullyPaid =
    totalConfirmed + 0.01 >= Number(order.grandTotal || 0) ||
    (!isCod && order.status !== "Pending Payment" && payments.length === 0);

  return !isFullyPaid || hasPendingPayment;
}

/**
 * Returns true if an order needs admin attention (Pending Review or awaiting payment verification).
 */
export function doesOrderNeedAttention(order: any): boolean {
  if (!order) return false;
  return order.status === "Pending Review" || doesOrderNeedPaymentVerification(order);
}
