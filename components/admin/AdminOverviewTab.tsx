"use client";

import React from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
} from "lucide-react";
import { formatDate, formatPHP } from "@/lib/utils";
import { getAdminStatusLabel, type AdminMetrics, type AdminTabId } from "./types";

interface AdminOverviewTabProps {
  metrics: AdminMetrics;
  adminsCount: number;
  pendingReviewsCount: number;
  onNavigate: (tab: AdminTabId, orderStatusFilter?: string) => void;
}

const KIND_META = {
  order: { label: "Order", cls: "bg-white text-accent border-accent/40" },
  quotation: { label: "Quote", cls: "bg-white text-blue-700 border-blue-300" },
  inquiry: { label: "Inquiry", cls: "bg-white text-neutral-700 border-neutral-300" },
} as const;

const timeAgo = (iso: string) => {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d ago` : formatDate(iso);
};

export function AdminOverviewTab({
  metrics,
  adminsCount,
  pendingReviewsCount,
  onNavigate,
}: AdminOverviewTabProps) {
  const pipeline = metrics.orderPipeline ?? [];
  const maxStage = Math.max(1, ...pipeline.map((s) => s.count));
  const pipelineRevenue = pipeline.reduce((sum, s) => sum + s.revenue, 0);
  const closedQuotes =
    metrics.acceptedQuotesCount + metrics.declinedQuotesCount + metrics.expiredQuotesCount;

  const pendingAgreement =
    pipeline.find((s) => s.status === "Agreement and Purchase Order")?.count || 0;
  const pendingPayment = pipeline.find((s) => s.status === "Payment")?.count || 0;
  const orderActionFilter =
    pendingAgreement > 0 && !pendingPayment
      ? "Agreement and Purchase Order"
      : pendingPayment > 0 && !pendingAgreement
        ? "Payment"
        : "all";

  const kpis = [
    ["Confirmed Revenue", formatPHP(metrics.totalRevenue), "From non-cancelled customer orders", "text-neutral-900"],
    ["Completed Orders", metrics.completedOrders, "Fulfilled orders (chats & media purged)", "text-neutral-900"],
    ["Open Quotations", metrics.pendingQuotes, "Submitted / Under Review", "text-neutral-900"],
    ["Active Orders", metrics.activeOrders, "Orders currently in pipeline", "text-accent"],
    [
      "Declined / Expired / Cancelled",
      metrics.declinedOrExpiredCount,
      `${metrics.declinedQuotesCount} declined · ${metrics.expiredQuotesCount} expired · ${metrics.cancelledOrdersCount} cancelled`,
      "text-destructive",
    ],
    ["Active Admins", adminsCount || 1, "Authorized admin accounts", "text-neutral-800"],
  ] as const;

  const attention: Array<{
    label: string;
    sub: string;
    count: number;
    tab: AdminTabId;
    filter?: string;
    urgent?: boolean;
  }> = [
    {
      label: "Quotations to review",
      sub: metrics.expiringQuotesCount
        ? `${metrics.expiringQuotesCount} expiring within 48h`
        : "Submitted, under review, or revision",
      count: metrics.pendingQuotes,
      tab: "quotations",
      urgent: metrics.expiringQuotesCount > 0,
    },
    {
      label: "Orders awaiting review or payment",
      sub: `${pendingAgreement} agreement & PO · ${pendingPayment} payment`,
      count: metrics.pendingOrderActions,
      tab: "orders",
      filter: orderActionFilter,
    },
    {
      label: "Open customer inquiries",
      sub: "Unresolved inquiries & active order chats",
      count: metrics.openInquiries,
      tab: "inquiries",
    },
    {
      label: "Reviews awaiting approval",
      sub: "Customer feedback pending moderation",
      count: pendingReviewsCount,
      tab: "reviews",
    },
  ];

  const totalAttention = attention.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">Operations Overview</h1>
          <p className="text-sm text-neutral-500">Real-time pipeline metrics and order status distribution.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["quotations", "orders"] as const).map((type) => (
            <a
              key={type}
              href={`/api/admin/export?type=${type}`}
              download
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Export {type === "quotations" ? "Quotes" : "Orders"} CSV
            </a>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map(([label, value, sub, cls]) => (
          <div key={label} className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
            <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">{label}</div>
            <div className={`text-2xl font-extrabold mt-2 ${cls}`}>{value}</div>
            <div className="text-xs text-neutral-400 mt-1">{sub}</div>
          </div>
        ))}
      </div>

      {/* Pipeline Distribution + Needs Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-neutral-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-neutral-900">Order Pipeline Distribution</h2>
            <span className="text-xs font-semibold text-neutral-700 tabular-nums">
              {formatPHP(pipelineRevenue)} in pipeline
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 content-start flex-1">
            {pipeline.map((s) => {
              const pct = s.count > 0 ? Math.max(6, (s.count / maxStage) * 100) : 0;
              const urgent =
                s.count > 0 &&
                (s.status === "Agreement and Purchase Order" || s.status === "Payment");
              return (
                <button
                  key={s.status}
                  type="button"
                  onClick={() => onNavigate("orders", s.status)}
                  className="-mx-2.5 px-2.5 py-2 rounded-lg text-left hover:bg-neutral-50 transition-colors group"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                    <span className="font-medium text-neutral-700 group-hover:text-neutral-900 flex items-center gap-1.5 truncate">
                      {getAdminStatusLabel(s.status)}
                      <span
                        className={`text-[11px] font-semibold tabular-nums ${
                          s.count ? (urgent ? "text-accent" : "text-neutral-900") : "text-neutral-400"
                        }`}
                      >
                        {s.count}
                      </span>
                    </span>
                    <span className="text-neutral-500 font-medium tabular-nums shrink-0">
                      {s.revenue > 0 ? formatPHP(s.revenue) : "—"}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${urgent ? "bg-accent" : "bg-neutral-800"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-neutral-200 shadow-sm flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-neutral-900">Needs Attention</h2>
            {totalAttention > 0 ? (
              <span className="text-xs font-semibold text-accent tabular-nums">
                {totalAttention} pending
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> All clear
              </span>
            )}
          </div>
          <div className="divide-y divide-neutral-100 flex-1 flex flex-col">
            {attention.map(({ label, sub, count, tab, filter, urgent }) => (
              <button
                key={label}
                type="button"
                onClick={() => onNavigate(tab, filter)}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left group hover:bg-neutral-50/80 -mx-2 px-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-neutral-800 group-hover:text-neutral-950 truncate">
                    {label}
                  </div>
                  <div className={`text-[11px] truncate ${urgent ? "text-destructive font-medium" : "text-neutral-400"}`}>
                    {sub}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-sm font-bold tabular-nums ${count > 0 ? "text-neutral-900" : "text-neutral-300"}`}>
                    {count}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-neutral-300 group-hover:text-neutral-700" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Activity + Pipeline Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <h2 className="text-base font-bold text-neutral-900 mb-3">Recent Activity</h2>
          {metrics.recentActivity.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-400">No recent operational activity yet.</div>
          ) : (
            <div className="divide-y divide-neutral-100 flex flex-col">
              {metrics.recentActivity.map((e) => {
                const meta = KIND_META[e.kind];
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onNavigate(e.tab)}
                    className="py-2.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-16 text-center py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded border shrink-0 ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-neutral-900 truncate">{e.title}</div>
                        <div className="text-[11px] text-neutral-500 truncate">{e.subtitle}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="hidden sm:inline-block text-[11px] font-medium text-neutral-600 w-24 text-right truncate">
                        {getAdminStatusLabel(e.status)}
                      </span>
                      <span className="text-[11px] text-neutral-400 tabular-nums w-12 text-right">
                        {timeAgo(e.timestamp)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-neutral-200 shadow-sm flex flex-col gap-5">
          <h2 className="text-base font-bold text-neutral-900">Pipeline Health</h2>
          <div className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Quote Conversion</span>
                <span className="text-xl font-extrabold text-neutral-900 tabular-nums">{metrics.conversionRate}%</span>
              </div>
              <div className="h-2 w-full bg-neutral-100 rounded-full overflow-hidden mt-2">
                <div className="h-full bg-accent rounded-full transition-all" style={{ width: `${metrics.conversionRate}%` }} />
              </div>
              <div className="text-[11px] text-neutral-400 mt-1.5">
                {metrics.acceptedQuotesCount} accepted of {closedQuotes} closed quotes
              </div>
            </div>
            <div className="pt-4 border-t border-neutral-100">
              <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Average Order Value</div>
              <div className="text-xl font-extrabold text-neutral-900 mt-1 tabular-nums">{formatPHP(metrics.avgOrderValue)}</div>
              <div className="text-[11px] text-neutral-400 mt-1">
                Across {metrics.totalOrders} total orders ({metrics.totalQuotes} quotes)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
