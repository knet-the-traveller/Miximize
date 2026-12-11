"use client";

import React, { useMemo, useRef, useState } from "react";
import { Download, Eye, Loader2, MoreHorizontal, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate, formatRelativeDate, formatEventType } from "@/lib/utils";
import {
  retryQuotationNotificationAction,
} from "@/lib/actions/admin";
import { declineQuotationAction } from "@/lib/actions/quotations";
import {
  QuotationDetailModal,
  type AdminQuoteDeclinedResult,
  type AdminQuotePricedResult,
} from "@/components/quotations/QuotationDetailModal";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import {
  getOrderCompletionDate,
  getQuotationDisplayStatus,
  isQuotationNeedsAction,
} from "./types";
import {
  AdminRowOverflowMenu,
  AdminStatusBadge,
  AdminStatusTabs,
  computeOverflowMenuPosition,
  type OverflowMenuPosition,
} from "./AdminTablePrimitives";
import { AdminTableScrollContainer } from "./AdminTableScrollContainer";
import { AdminPagination } from "./AdminPagination";
import { usePagination } from "@/hooks/use-pagination";

interface AdminQuotationsTabProps {
  quotationsList: any[];
  setQuotationsList: React.Dispatch<React.SetStateAction<any[]>>;
  ordersList?: any[];
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
  setOrderThreads?: React.Dispatch<React.SetStateAction<any[]>>;
  setQuotationThreads?: React.Dispatch<React.SetStateAction<any[]>>;
  onLinkedOrdersCancelled?: (cancelledOrders: any[]) => void;
  onOpenOrderInTracker?: (orderId: string, orderStatus?: string | null) => void;
  onReload: () => Promise<void>;
}

type QuoteTabId =
  | "all"
  | "needs_action"
  | "Under Review"
  | "Quoted"
  | "Revision Requested"
  | "Accepted"
  | "Completed"
  | "Declined";

const STATUS_TABS: { id: QuoteTabId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needs_action", label: "Needs action" },
  { id: "Under Review", label: "Under Review" },
  { id: "Quoted", label: "Quoted" },
  { id: "Revision Requested", label: "Revision Requested" },
  { id: "Accepted", label: "Accepted" },
  { id: "Completed", label: "Completed" },
  { id: "Declined", label: "Declined" },
];

export function AdminQuotationsTab({
  quotationsList,
  setQuotationsList,
  ordersList = [],
  setOrdersList,
  setOrderThreads,
  setQuotationThreads,
  onLinkedOrdersCancelled,
  onOpenOrderInTracker,
  onReload,
}: AdminQuotationsTabProps) {
  const [quoteSearch, setQuoteSearch] = useState("");
  const [activeTab, setActiveTab] = useState<QuoteTabId>("all");
  const [activeQuoteDialog, setActiveQuoteDialog] = useState<any | null>(null);
  const [quoteDialogMode, setQuoteDialogMode] = useState<"price" | "view">("price");
  const [decliningQuoteId, setDecliningQuoteId] = useState<string | null>(null);
  const [confirmDeclineQuoteId, setConfirmDeclineQuoteId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [openMenu, setOpenMenu] = useState<OverflowMenuPosition | null>(null);

  const decliningQuoteRef = useRef(false);

  const syncQuotationNotificationToThreads = (params: {
    quote: any;
    linkedOrderId?: string | null;
    orderChatMessage?: any | null;
    quotationChatMessage?: any | null;
    nextStatus?: string;
    grandTotal?: string | number;
  }) => {
    const {
      quote,
      linkedOrderId,
      orderChatMessage,
      quotationChatMessage,
      nextStatus,
      grandTotal,
    } = params;

    if (linkedOrderId && orderChatMessage?.id) {
      setOrderThreads?.((prev) => {
        let found = false;
        const updated = prev.map((t) => {
          if (t.id !== linkedOrderId) return t;
          found = true;
          const existing = Array.isArray(t.messages) ? t.messages : [];
          if (existing.some((m: any) => m.id === orderChatMessage.id)) {
            return nextStatus ? { ...t, status: nextStatus } : t;
          }
          return {
            ...t,
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(grandTotal !== undefined ? { grandTotal: String(grandTotal) } : {}),
            messages: [...existing, orderChatMessage],
            lastActivityAt: orderChatMessage.createdAt,
          };
        });
        if (!found) return prev;
        return updated.sort(
          (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
        );
      });
      broadcastClientRealtime({
        type: "chat_message",
        kind: "order",
        entityId: linkedOrderId,
        message: orderChatMessage,
      });
      if (quotationChatMessage?.id) {
        broadcastClientRealtime({
          type: "chat_message",
          kind: "quotation",
          entityId: quote.id,
          message: quotationChatMessage,
        });
      }
      return;
    }

    if (quotationChatMessage?.id) {
      setQuotationThreads?.((prev) => {
        let found = false;
        const updated = prev.map((t) => {
          if (t.id !== quote.id) return t;
          found = true;
          const existing = Array.isArray(t.messages) ? t.messages : [];
          if (existing.some((m: any) => m.id === quotationChatMessage.id)) {
            return {
              ...t,
              ...(nextStatus ? { status: nextStatus } : {}),
              ...(grandTotal !== undefined ? { grandTotal: String(grandTotal) } : {}),
            };
          }
          return {
            ...t,
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(grandTotal !== undefined ? { grandTotal: String(grandTotal) } : {}),
            messages: [...existing, quotationChatMessage],
            lastActivityAt: quotationChatMessage.createdAt,
          };
        });

        const nextList = found
          ? updated
          : [
              ...updated,
              {
                kind: "quotation" as const,
                id: quote.id,
                customerName: quote.customerName,
                company: quote.company,
                email: quote.email,
                status: nextStatus || quote.status,
                grandTotal:
                  grandTotal !== undefined
                    ? String(grandTotal)
                    : quote.adminGrandTotal || quote.estimatedTotal,
                messages: [quotationChatMessage],
                referenceImages: [],
                lastActivityAt: quotationChatMessage.createdAt,
              },
            ];

        return nextList.sort(
          (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
        );
      });
      broadcastClientRealtime({
        type: "chat_message",
        kind: "quotation",
        entityId: quote.id,
        message: quotationChatMessage,
      });
    }
  };

  const showQuotationNotificationRetryToast = (
    retryPayload: { quotationId: string; orderId?: string | null; body: string },
    warningMessage: string,
    quote: any,
    options?: { nextStatus?: string; grandTotal?: string | number }
  ) => {
    toast.warning(warningMessage, {
      action: {
        label: "Retry",
        onClick: async () => {
          const retryRes = await retryQuotationNotificationAction(retryPayload);
          if (retryRes.success) {
            syncQuotationNotificationToThreads({
              quote,
              linkedOrderId: retryRes.linkedOrderId,
              orderChatMessage: retryRes.orderChatMessage,
              quotationChatMessage: retryRes.quotationChatMessage,
              nextStatus: options?.nextStatus,
              grandTotal: options?.grandTotal,
            });
            toast.success("Customer notification sent.");
          } else {
            toast.error(retryRes.error || "Failed to send customer notification.");
          }
        },
      },
    });
  };

  const handleToggleMenu = (event: React.MouseEvent<HTMLButtonElement>, quoteId: string) => {
    event.stopPropagation();
    if (openMenu?.rowId === quoteId) {
      setOpenMenu(null);
      return;
    }
    setOpenMenu(computeOverflowMenuPosition(event.currentTarget, quoteId, 88));
  };

  const handleOpenQuoteDialog = (quote: any, mode: "price" | "view" = "price") => {
    setOpenMenu(null);
    setActiveQuoteDialog(quote);
    setQuoteDialogMode(mode);
  };

  const handleModalQuotePriced = (result: AdminQuotePricedResult) => {
    const q = result.quotation;
    setQuotationsList((prev) => prev.map((item) => (item.id === q.id ? { ...item, ...q } : item)));
    setOrdersList((prev) =>
      prev.map((o) =>
        o.quotationId === q.id || o.id === q.id
          ? {
              ...o,
              subtotal: String(result.subtotal),
              shippingFee: String(result.shippingFee),
              grandTotal: String(result.grandTotal),
              ...(result.estimatedDelivery ? { estimatedDelivery: result.estimatedDelivery } : {}),
            }
          : o
      )
    );

    syncQuotationNotificationToThreads({
      quote: q,
      linkedOrderId: result.linkedOrderId,
      orderChatMessage: result.orderChatMessage,
      quotationChatMessage: result.quotationChatMessage,
      nextStatus: q.status,
      grandTotal: result.grandTotal,
    });

    if (result.notificationFailed && result.notificationRetryPayload) {
      showQuotationNotificationRetryToast(
        result.notificationRetryPayload,
        "Quote sent, but the customer notification failed",
        q,
        { nextStatus: q.status, grandTotal: result.grandTotal }
      );
    } else {
      toast.success(`Quotation ${q.id} pricing submitted!`);
    }

    broadcastClientRealtime({
      type: "entity_updated",
      domain: "quotation",
      entityId: q.id,
      action: "quotation_priced",
    });
    setActiveQuoteDialog(null);
    void onReload();
  };

  const handleModalQuoteDeclined = (result: AdminQuoteDeclinedResult) => {
    const q = result.quotation;
    setQuotationsList((prev) => prev.map((item) => (item.id === q.id ? { ...item, ...q } : item)));

    if (result.cancelledOrders.length > 0) {
      const cancelledById = new Map(result.cancelledOrders.map((o) => [o.id, o]));
      setOrdersList((prev) =>
        prev.map((o) => {
          const matchedCancelled = cancelledById.get(o.id);
          if (!matchedCancelled) return o;
          return {
            ...o,
            status: matchedCancelled.status,
            history: matchedCancelled.history ?? o.history,
            updatedAt: matchedCancelled.updatedAt ?? o.updatedAt,
          };
        })
      );
      onLinkedOrdersCancelled?.(result.cancelledOrders);
    }

    if (result.orderChatMessages.length > 0) {
      for (const entry of result.orderChatMessages) {
        syncQuotationNotificationToThreads({
          quote: q,
          linkedOrderId: entry.orderId,
          orderChatMessage: entry.message,
          quotationChatMessage: result.quotationChatMessage,
          nextStatus: "Cancelled",
        });
      }
    } else if (result.quotationChatMessage) {
      syncQuotationNotificationToThreads({
        quote: q,
        quotationChatMessage: result.quotationChatMessage,
        nextStatus: "Declined",
      });
    }

    if (result.notificationFailed && result.notificationRetryPayload) {
      showQuotationNotificationRetryToast(
        result.notificationRetryPayload,
        "Quotation declined, but the customer notification failed",
        q,
        { nextStatus: "Declined" }
      );
    } else {
      toast.success("Quotation declined.");
    }

    broadcastClientRealtime({
      type: "entity_updated",
      domain: "quotation",
      entityId: q.id,
      action: "quotation_declined",
    });
    for (const cancelled of result.cancelledOrders) {
      broadcastClientRealtime({
        type: "entity_updated",
        domain: "order",
        entityId: cancelled.id,
        action: "order_cancelled",
      });
    }
    void onReload();
  };

  const handleDeclineQuoteAdmin = (quotationId: string) => {
    setOpenMenu(null);
    setDeclineReason("");
    setConfirmDeclineQuoteId(quotationId);
  };

  const executeDeclineQuoteAdmin = async (quotationId: string, reason: string) => {
    if (decliningQuoteRef.current) return;
    decliningQuoteRef.current = true;
    setDecliningQuoteId(quotationId);
    try {
      const targetQuote =
        quotationsList.find((q) => q.id === quotationId) ||
        (activeQuoteDialog?.id === quotationId ? activeQuoteDialog : { id: quotationId });
      const trimmedReason = reason.trim();
      const res = await declineQuotationAction(quotationId, null, trimmedReason || null);
      const updatedQuote = (res as any)?.quotation;
      const affectedRows = Number((res as any)?.affectedRows ?? (updatedQuote ? 1 : 0));

      if (res.success && affectedRows > 0 && updatedQuote?.status === "Declined") {
        const cancelledOrders: any[] = Array.isArray((res as any).cancelledOrders)
          ? (res as any).cancelledOrders
          : [];
        const orderChatMessages: Array<{ orderId: string; message: any }> = Array.isArray(
          (res as any).orderChatMessages
        )
          ? (res as any).orderChatMessages
          : [];
        const quotationChatMessage = (res as any).quotationChatMessage || null;
        const notificationFailed = Boolean((res as any).notificationFailed);
        const retryPayload = (res as any).notificationRetryPayload || null;

        setQuotationsList((prev) =>
          prev.map((q) => (q.id === quotationId ? { ...q, ...updatedQuote } : q))
        );

        if (cancelledOrders.length > 0) {
          const cancelledById = new Map(cancelledOrders.map((o) => [o.id, o]));
          setOrdersList((prev) =>
            prev.map((o) => {
              const matchedCancelled = cancelledById.get(o.id);
              if (!matchedCancelled) return o;
              return {
                ...o,
                status: matchedCancelled.status,
                history: matchedCancelled.history ?? o.history,
                updatedAt: matchedCancelled.updatedAt ?? o.updatedAt,
              };
            })
          );
          onLinkedOrdersCancelled?.(cancelledOrders);
        }

        if (orderChatMessages.length > 0) {
          for (const entry of orderChatMessages) {
            syncQuotationNotificationToThreads({
              quote: { ...targetQuote, ...updatedQuote },
              linkedOrderId: entry.orderId,
              orderChatMessage: entry.message,
              quotationChatMessage,
              nextStatus: "Cancelled",
            });
          }
        } else if (quotationChatMessage) {
          syncQuotationNotificationToThreads({
            quote: { ...targetQuote, ...updatedQuote },
            quotationChatMessage,
            nextStatus: "Declined",
          });
        }

        if (activeQuoteDialog?.id === quotationId) {
          setActiveQuoteDialog((prev: any) => (prev ? { ...prev, ...updatedQuote } : null));
          setQuoteDialogMode("view");
        }
        setConfirmDeclineQuoteId(null);
        setDeclineReason("");

        if (notificationFailed && retryPayload) {
          showQuotationNotificationRetryToast(
            retryPayload,
            "Quotation declined, but the customer notification failed",
            { ...targetQuote, ...updatedQuote },
            { nextStatus: "Declined" }
          );
        } else {
          toast.success("Quotation declined.");
        }

        broadcastClientRealtime({
          type: "entity_updated",
          domain: "quotation",
          entityId: quotationId,
          action: "quotation_declined",
        });
        for (const cancelled of cancelledOrders) {
          broadcastClientRealtime({
            type: "entity_updated",
            domain: "order",
            entityId: cancelled.id,
            action: "order_cancelled",
          });
        }
        void onReload();
      } else {
        toast.error(
          res.error || "Database did not confirm the decline update. Row was left unchanged."
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to decline quotation.");
    } finally {
      decliningQuoteRef.current = false;
      setDecliningQuoteId(null);
    }
  };

  const linkedOrderByQuoteId = useMemo(() => {
    const map = new Map<string, any>();
    for (const o of ordersList) {
      if (o?.quotationId) map.set(o.quotationId, o);
      if (o?.id && !map.has(o.id)) map.set(o.id, o);
    }
    return map;
  }, [ordersList]);

  const tabCounts = useMemo(() => {
    const counts: Record<QuoteTabId, number> = {
      all: quotationsList.length,
      needs_action: 0,
      "Under Review": 0,
      Quoted: 0,
      "Revision Requested": 0,
      Accepted: 0,
      Completed: 0,
      Declined: 0,
    };

    for (const q of quotationsList) {
      const displayStatus = getQuotationDisplayStatus(q, linkedOrderByQuoteId.get(q.id));
      if (isQuotationNeedsAction(q.status)) {
        counts.needs_action += 1;
      }
      if (
        displayStatus === "Under Review" ||
        displayStatus === "Quoted" ||
        displayStatus === "Revision Requested" ||
        displayStatus === "Accepted" ||
        displayStatus === "Completed" ||
        displayStatus === "Declined"
      ) {
        counts[displayStatus] += 1;
      }
    }

    return counts;
  }, [quotationsList, linkedOrderByQuoteId]);

  const filteredQuotes = useMemo(() => {
    const query = quoteSearch.trim().toLowerCase();
    return quotationsList.filter((q) => {
      const displayStatus = getQuotationDisplayStatus(q, linkedOrderByQuoteId.get(q.id));
      const matchesTab =
        activeTab === "all"
          ? true
          : activeTab === "needs_action"
          ? isQuotationNeedsAction(q.status)
          : displayStatus === activeTab;

      if (!matchesTab) return false;
      if (!query) return true;

      return (
        q.id?.toLowerCase().includes(query) ||
        q.customerName?.toLowerCase().includes(query) ||
        q.company?.toLowerCase().includes(query) ||
        q.email?.toLowerCase().includes(query) ||
        displayStatus.toLowerCase().includes(query) ||
        (q.items || []).some((item: any) => item.productName?.toLowerCase().includes(query))
      );
    });
  }, [quotationsList, linkedOrderByQuoteId, quoteSearch, activeTab]);

  // Pages are cut from the full filtered list, so search and status tabs always cover
  // every record. Changing the search text or status tab returns to page 1.
  const pagination = usePagination(filteredQuotes, {
    resetKey: `${activeTab}|${quoteSearch.trim().toLowerCase()}`,
  });

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Quotation Management</h1>
          <p className="text-sm text-neutral-500">
            Review submitted quotation requests, apply manual discounts, and respond.
          </p>
        </div>
        <a
          href="/api/admin/export?type=quotations"
          download
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" /> Export Quotes CSV
        </a>
      </div>

      {/* Search Bar & Horizontal Status Tabs */}
      <div className="space-y-3">
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by order ID, customer name, company..."
            value={quoteSearch}
            onChange={(e) => setQuoteSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
        </div>

        <AdminStatusTabs
          tabs={STATUS_TABS.map((tab) => ({
            id: tab.id,
            label: tab.label,
            count: tabCounts[tab.id],
          }))}
          activeTab={activeTab}
          onSelect={setActiveTab}
          ariaLabel="Filter quotations by status"
        />
      </div>

      {/* Quotations Table */}
      <div className="bg-white rounded-sm border border-neutral-200 shadow-sm overflow-hidden">
        <AdminTableScrollContainer ariaLabel="Scroll quotations table horizontally">
          <table className="w-full min-w-[900px] lg:table-fixed text-left text-xs border-collapse">
            <colgroup>
              <col className="w-[112px]" />
              <col className="lg:w-[21%]" />
              <col className="lg:w-[27%]" />
              <col className="w-[106px]" />
              <col className="w-[144px]" />
              <col className="w-[132px]" />
            </colgroup>
            <thead className="bg-neutral-50 text-[11px] uppercase tracking-wider text-neutral-500 font-semibold border-b border-neutral-200">
              <tr>
                <th className="px-3 py-3 whitespace-nowrap">Order</th>
                <th className="px-3 py-3 whitespace-nowrap">Customer</th>
                <th className="px-3 py-3 whitespace-nowrap">Items</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Total</th>
                <th className="px-3 py-3 whitespace-nowrap">Status</th>
                <th className="bg-neutral-50 px-3 py-3 text-right whitespace-nowrap border-l border-neutral-100">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredQuotes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-neutral-400">
                    No quotations in this category
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((q) => {
                  const primaryCustomer = q.customerName?.trim() || q.email || "—";
                  const primaryItem = q.items?.[0];
                  const itemName = primaryItem?.productName || "Custom Package";
                  const itemQty = primaryItem?.quantity || 1;
                  const extraItemsCount =
                    Array.isArray(q.items) && q.items.length > 1 ? q.items.length - 1 : 0;
                  const eventLabel = primaryItem
                    ? formatEventType(primaryItem.eventType, primaryItem.eventTypeOther)
                    : "Corporate";
                  const linkedOrder = linkedOrderByQuoteId.get(q.id) || null;
                  const displayStatus = getQuotationDisplayStatus(q, linkedOrder);
                  const needsPricing = isQuotationNeedsAction(q.status);
                  const isMenuOpen = openMenu?.rowId === q.id;

                  return (
                    <tr key={q.id} className="group hover:bg-neutral-50 transition-colors">
                      {/* ORDER */}
                      <td className="px-3 py-3 align-middle whitespace-nowrap">
                        <div className="font-mono font-semibold text-neutral-900 leading-snug">
                          {q.id}
                        </div>
                        <div
                          className="text-[11px] text-neutral-400 leading-snug mt-0.5"
                          title={formatDate(q.createdAt)}
                        >
                          {formatRelativeDate(q.createdAt)}
                        </div>
                      </td>

                      {/* CUSTOMER */}
                      <td className="px-3 py-3 align-middle min-w-0">
                        <div
                          className="font-semibold text-neutral-900 leading-snug truncate"
                          title={primaryCustomer}
                        >
                          {primaryCustomer}
                        </div>
                        {q.company ? (
                          <div
                            className="text-[11px] text-neutral-500 leading-snug truncate mt-0.5"
                            title={q.company}
                          >
                            {q.company}
                          </div>
                        ) : null}
                      </td>

                      {/* ITEMS */}
                      <td className="px-3 py-3 align-middle min-w-0">
                        <div
                          className="font-medium text-neutral-900 leading-snug truncate"
                          title={itemName}
                        >
                          {itemName}
                        </div>
                        <div className="text-[11px] text-neutral-600 leading-snug truncate mt-0.5">
                          Qty: {itemQty}
                          {extraItemsCount > 0 ? ` (+${extraItemsCount} more items)` : ""}
                        </div>
                        <div
                          className="text-[11px] text-neutral-400 leading-snug truncate mt-0.5"
                          title={eventLabel}
                        >
                          {eventLabel}
                        </div>
                      </td>

                      {/* TOTAL */}
                      <td className="px-3 py-3 align-middle text-right whitespace-nowrap">
                        <div className="font-semibold text-neutral-900 tabular-nums leading-snug">
                          {formatPHP(q.adminGrandTotal || q.estimatedTotal)}
                        </div>
                        <div className="text-[11px] text-neutral-400 leading-snug mt-0.5">
                          {q.adminGrandTotal ? "Formal Quote" : "Estimated"}
                        </div>
                      </td>

                      {/* STATUS */}
                      <td className="px-3 py-3 align-middle whitespace-nowrap">
                        <AdminStatusBadge status={displayStatus} />
                      </td>

                      {/* ACTIONS */}
                      <td className="bg-white group-hover:bg-neutral-50 transition-colors px-3 py-3 text-right whitespace-nowrap align-middle border-l border-neutral-100">
                        {needsPricing ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenQuoteDialog(q, "price")}
                              className="h-7 px-2.5 inline-flex items-center justify-center text-[11px] font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-sm transition-colors whitespace-nowrap"
                            >
                              Price Quote
                            </button>
                            <button
                              type="button"
                              data-quote-menu-trigger={q.id}
                              aria-label={`More actions for quotation ${q.id}`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              disabled={decliningQuoteId === q.id}
                              onClick={(e) => handleToggleMenu(e, q.id)}
                              className="h-7 w-7 inline-flex items-center justify-center text-neutral-600 bg-white hover:bg-neutral-100 hover:text-neutral-900 border border-neutral-200 rounded-sm transition-colors disabled:opacity-50"
                            >
                              {decliningQuoteId === q.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <MoreHorizontal className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenQuoteDialog(q, "view")}
                            className="h-7 px-3 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 rounded-sm transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 text-neutral-500" />
                            <span>View</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </AdminTableScrollContainer>
        <AdminPagination pagination={pagination} noun="quotations" />
      </div>

      {/* Floating Overflow Menu for Row Actions */}
      <AdminRowOverflowMenu
        menu={openMenu}
        triggerAttrName="data-quote-menu-trigger"
        onClose={() => setOpenMenu(null)}
        items={
          openMenu
            ? [
                {
                  key: "decline",
                  label: "Decline",
                  icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
                  destructive: true,
                  disabled: decliningQuoteId === openMenu.rowId,
                  onClick: () => handleDeclineQuoteAdmin(openMenu.rowId),
                },
              ]
            : []
        }
      />

      {/* Shared Role-Aware Modal: Price Quote / View Quotation */}
      {activeQuoteDialog && (() => {
        const dialogLinkedOrder = linkedOrderByQuoteId.get(activeQuoteDialog.id) || null;
        const enrichedInitialQuote = dialogLinkedOrder
          ? {
              ...activeQuoteDialog,
              orderId: dialogLinkedOrder.id,
              orderStatus: dialogLinkedOrder.status,
              orderCompletedAt:
                getOrderCompletionDate(dialogLinkedOrder) ?? activeQuoteDialog.orderCompletedAt,
            }
          : activeQuoteDialog;
        return (
          <QuotationDetailModal
            role="admin"
            quotationId={activeQuoteDialog.id}
            initialQuote={enrichedInitialQuote}
            initialMode={quoteDialogMode}
            onClose={() => setActiveQuoteDialog(null)}
            onAdminQuotePriced={handleModalQuotePriced}
            onAdminQuoteDeclined={handleModalQuoteDeclined}
            onOpenOrderInTracker={onOpenOrderInTracker}
          />
        );
      })()}

      {/* Modal: Confirm Decline Quotation */}
      {confirmDeclineQuoteId && (
        <div
          className="fixed inset-0 z-[70] bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="decline-quote-modal-title"
        >
          <div className="bg-white rounded-sm max-w-md w-full p-5 sm:p-6 shadow-2xl border border-neutral-200 space-y-4">
            <div className="space-y-1">
              <h3
                id="decline-quote-modal-title"
                className="text-base font-bold text-neutral-900"
              >
                Decline this quotation?
              </h3>
              <p className="text-xs text-neutral-500">
                Quotation <span className="font-mono font-semibold text-neutral-700">{confirmDeclineQuoteId}</span> will be marked as Declined and moved to the Declined tab. All quotation details will be preserved.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="decline-quote-reason"
                className="block text-xs font-medium text-neutral-700"
              >
                Reason <span className="text-neutral-400 font-normal">(optional)</span>
              </label>
              <textarea
                id="decline-quote-reason"
                rows={3}
                maxLength={1000}
                disabled={Boolean(decliningQuoteId)}
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="Add an optional note explaining why this quotation was declined..."
                className="w-full p-2.5 border border-neutral-200 rounded-sm text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                disabled={Boolean(decliningQuoteId)}
                onClick={() => {
                  setConfirmDeclineQuoteId(null);
                  setDeclineReason("");
                }}
                className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-sm transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(decliningQuoteId)}
                onClick={() => executeDeclineQuoteAdmin(confirmDeclineQuoteId, declineReason)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-destructive hover:bg-red-700 rounded-sm shadow-sm transition-colors disabled:opacity-60"
              >
                {decliningQuoteId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {decliningQuoteId ? "Declining..." : "Decline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
