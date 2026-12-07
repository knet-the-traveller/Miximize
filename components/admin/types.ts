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
