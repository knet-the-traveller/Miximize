"use client";

import React from "react";
import { Download } from "lucide-react";
import { formatPHP } from "@/lib/utils";
import type { AdminMetrics } from "./types";

interface AdminOverviewTabProps {
  metrics: AdminMetrics;
  adminsCount: number;
}

export function AdminOverviewTab({ metrics, adminsCount }: AdminOverviewTabProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">Operations Overview</h1>
          <p className="text-sm text-neutral-500">
            Real-time pipeline metrics and order status distribution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/admin/export?type=quotations"
            download
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Export Quotes CSV
          </a>
          <a
            href="/api/admin/export?type=orders"
            download
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm"
          >
            <Download className="w-3.5 h-3.5" /> Export Orders CSV
          </a>
        </div>
      </div>

      {/* Metric KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Confirmed Revenue
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 mt-2">
            {formatPHP(metrics.totalRevenue)}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            From non-cancelled customer orders
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Completed Orders
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 mt-2">
            {metrics.completedOrders}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            Fulfilled orders (chats &amp; media purged)
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Open Quotations
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 mt-2">
            {metrics.pendingQuotes}
          </div>
          <div className="text-xs text-neutral-400 mt-1">Submitted / Under Review</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Active Orders
          </div>
          <div className="text-2xl font-extrabold text-accent mt-2">
            {metrics.activeOrders}
          </div>
          <div className="text-xs text-neutral-400 mt-1">Orders currently in pipeline</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Declined / Expired / Cancelled
          </div>
          <div className="text-2xl font-extrabold text-destructive mt-2">
            {metrics.declinedOrExpiredCount}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            {metrics.declinedQuotesCount} declined · {metrics.expiredQuotesCount} expired ·{" "}
            {metrics.cancelledOrdersCount} cancelled
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Active Admins
          </div>
          <div className="text-2xl font-extrabold text-neutral-800 mt-2">
            {adminsCount || 1}
          </div>
          <div className="text-xs text-neutral-400 mt-1">Authorized admin accounts</div>
        </div>
      </div>
    </div>
  );
}
