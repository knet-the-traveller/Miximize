import { getJourneyStageIndexForOrder, LEGACY_ORDER_STATUS_MAP } from "@/lib/db/schemas/types";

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
  Completed: {
    badge: "bg-emerald-100 text-emerald-900",
    dot: "bg-emerald-700",
    bgHex: "#D1FAE5",
    textHex: "#064E3B",
    dotHex: "#047857",
    label: "Completed",
  },
  Declined: {
    badge: "bg-red-50 text-red-700",
    dot: "bg-red-500",
    bgHex: "#FEF2F2",
    textHex: "#B91C1C",
    dotHex: "#EF4444",
    label: "Declined",
  },
  Expired: {
    badge: "bg-neutral-100 text-neutral-600",
    dot: "bg-neutral-400",
    bgHex: "#F5F5F5",
    textHex: "#525252",
    dotHex: "#A3A3A3",
    label: "Expired",
  },

  // Order statuses (10-stage Journey Map)
  "Agreement and Purchase Order": {
    badge: "bg-indigo-50 text-indigo-700",
    dot: "bg-indigo-500",
    bgHex: "#EEF2FF",
    textHex: "#4338CA",
    dotHex: "#6366F1",
    label: "Agreement & PO",
    customerLabel: "Agreement & PO",
  },
  "Pre-Production": {
    badge: "bg-purple-50 text-purple-700",
    dot: "bg-purple-500",
    bgHex: "#FAF5FF",
    textHex: "#7E22CE",
    dotHex: "#A855F7",
    label: "Pre-Production",
  },
  Payment: {
    badge: "bg-amber-50 text-amber-700",
    dot: "bg-amber-500",
    bgHex: "#FFFBEB",
    textHex: "#B45309",
    dotHex: "#F59E0B",
    label: "Payment",
  },
  "Mass Production": {
    badge: "bg-orange-50 text-orange-700",
    dot: "bg-orange-500",
    bgHex: "#FFF7ED",
    textHex: "#C2410C",
    dotHex: "#F97316",
    label: "Mass Production",
  },
  Delivery: {
    badge: "bg-blue-50 text-blue-700",
    dot: "bg-blue-500",
    bgHex: "#EFF6FF",
    textHex: "#1D4ED8",
    dotHex: "#3B82F6",
    label: "Delivery",
  },
  Completion: {
    badge: "bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-600",
    bgHex: "#DCFCE7",
    textHex: "#15803D",
    dotHex: "#16A34A",
    label: "Completion",
  },
  Archive: {
    badge: "bg-neutral-100 text-neutral-700",
    dot: "bg-neutral-500",
    bgHex: "#F5F5F5",
    textHex: "#404040",
    dotHex: "#737373",
    label: "Archive",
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
  if (status && status in LEGACY_ORDER_STATUS_MAP) {
    return ADMIN_STATUS_BADGE_MAP[LEGACY_ORDER_STATUS_MAP[status]];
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
 * Returns true when an order has finished (Completion or Archive stage).
 */
export function isOrderStatusCompleted(orderStatus: string | null | undefined): boolean {
  return orderStatus === "Completion" || orderStatus === "Archive";
}

/**
 * Single shared helper for deriving a quotation's displayed status in Admin views.
 * Stored status stays "Accepted" in the database; "Completed" is derived whenever
 * the linked order is in "Completion" or "Archive" (never "Cancelled").
 */
export function getQuotationDisplayStatus(
  quote:
    | {
        status?: string | null;
        orderStatus?: string | null;
        linkedOrderStatus?: string | null;
      }
    | null
    | undefined,
  linkedOrder?: { status?: string | null } | null
): string {
  const storedStatus = quote?.status || "Submitted";
  if (storedStatus !== "Accepted") return storedStatus;
  const effectiveOrderStatus =
    linkedOrder?.status ?? quote?.orderStatus ?? quote?.linkedOrderStatus ?? null;
  return isOrderStatusCompleted(effectiveOrderStatus) ? "Completed" : "Accepted";
}

/**
 * Extracts the completion timestamp from a linked order's history (or updatedAt fallback)
 * when the order is in Completion or Archive.
 */
export function getOrderCompletionDate(
  order:
    | {
        status?: string | null;
        history?: Array<{ status?: string; createdAt?: string }> | null;
        updatedAt?: string | Date | null;
      }
    | null
    | undefined
): string | null {
  if (!order || !isOrderStatusCompleted(order.status)) return null;
  const history = Array.isArray(order.history) ? order.history : [];
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.status === "Completion" && history[i]?.createdAt) {
      return history[i].createdAt!;
    }
  }
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.status === "Archive" && history[i]?.createdAt) {
      return history[i].createdAt!;
    }
  }
  return order.updatedAt ? new Date(order.updatedAt).toISOString() : null;
}

/**
 * Returns true if an active (non-finalized) order has an unsettled or unverified payment.
 */
export function doesOrderNeedPaymentVerification(order: any): boolean {
  if (
    !order ||
    order.status === "Agreement and Purchase Order" ||
    order.status === "Archive" ||
    order.status === "Cancelled"
  ) {
    return false;
  }
  const payments = Array.isArray(order.payments) ? order.payments : [];
  const hasPendingPayment = payments.some((p: any) => p.status === "Pending");
  const totalConfirmed = payments
    .filter((p: any) => p.status === "Confirmed")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const grandTotal = Number(order.grandTotal || 0);
  const isFullyPaid = grandTotal > 0 ? totalConfirmed + 0.01 >= grandTotal : totalConfirmed > 0;

  return !isFullyPaid || hasPendingPayment;
}

/**
 * Returns true when an order has progressed past Stage 6 (Payment) into Mass Production,
 * Delivery, Completion, or Archive without having its payment fully confirmed.
 */
export function isOrderPastPaymentWithoutSettlement(order: any): boolean {
  if (!order || order.status === "Cancelled") return false;
  const stageIdx = getJourneyStageIndexForOrder(order.status);
  if (stageIdx <= 5) return false; // Stage 6 (index 5) or earlier
  const payments = Array.isArray(order.payments) ? order.payments : [];
  const hasPendingPayment = payments.some((p: any) => p.status === "Pending");
  const totalConfirmed = payments
    .filter((p: any) => p.status === "Confirmed")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const grandTotal = Number(order.grandTotal || 0);
  const isFullyPaid = grandTotal > 0 ? totalConfirmed + 0.01 >= grandTotal : totalConfirmed > 0;

  return !isFullyPaid || hasPendingPayment;
}

/**
 * Returns true if an order needs admin attention (Agreement & PO review or awaiting payment verification).
 */
export function doesOrderNeedAttention(order: any): boolean {
  if (!order) return false;
  return (
    order.status === "Agreement and Purchase Order" ||
    doesOrderNeedPaymentVerification(order)
  );
}
