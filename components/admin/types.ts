export type AdminTabId =
  | "overview"
  | "quotations"
  | "orders"
  | "reviews"
  | "products"
  | "faqs"
  | "admins"
  | "inquiries";

export interface AdminMetrics {
  totalQuotes: number;
  pendingQuotes: number;
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  openInquiries: number;
  totalRevenue: number;
  declinedQuotesCount: number;
  expiredQuotesCount: number;
  cancelledOrdersCount: number;
  declinedOrExpiredCount: number;
  pendingReviewsCount?: number;
  adminsCount?: number;
}

export const EMPTY_METRICS: AdminMetrics = {
  totalQuotes: 0,
  pendingQuotes: 0,
  totalOrders: 0,
  completedOrders: 0,
  activeOrders: 0,
  openInquiries: 0,
  totalRevenue: 0,
  declinedQuotesCount: 0,
  expiredQuotesCount: 0,
  cancelledOrdersCount: 0,
  declinedOrExpiredCount: 0,
  pendingReviewsCount: 0,
  adminsCount: 0,
};

export interface SelectedThread {
  kind: "order" | "quotation";
  id: string;
}
