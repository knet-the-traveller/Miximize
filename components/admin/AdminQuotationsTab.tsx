"use client";

import React, { useMemo, useState } from "react";
import { Download, Eye, Loader2, MoreHorizontal, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate, formatRelativeDate, formatEventType } from "@/lib/utils";
import { respondToQuotationAction } from "@/lib/actions/admin";
import { declineQuotationAction } from "@/lib/actions/quotations";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import { isQuotationNeedsAction } from "./types";
import {
  AdminRowOverflowMenu,
  AdminStatusBadge,
  AdminStatusTabs,
  computeOverflowMenuPosition,
  type OverflowMenuPosition,
} from "./AdminTablePrimitives";

interface AdminQuotationsTabProps {
  quotationsList: any[];
  setQuotationsList: React.Dispatch<React.SetStateAction<any[]>>;
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
  onLinkedOrdersCancelled?: (cancelledOrders: any[]) => void;
  onReload: () => Promise<void>;
}

type QuoteTabId =
  | "all"
  | "needs_action"
  | "Under Review"
  | "Quoted"
  | "Revision Requested"
  | "Accepted"
  | "Declined";

const STATUS_TABS: { id: QuoteTabId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "needs_action", label: "Needs action" },
  { id: "Under Review", label: "Under Review" },
  { id: "Quoted", label: "Quoted" },
  { id: "Revision Requested", label: "Revision Requested" },
  { id: "Accepted", label: "Accepted" },
  { id: "Declined", label: "Declined" },
];

export function AdminQuotationsTab({
  quotationsList,
  setQuotationsList,
  setOrdersList,
  onLinkedOrdersCancelled,
  onReload,
}: AdminQuotationsTabProps) {
  const [quoteSearch, setQuoteSearch] = useState("");
  const [activeTab, setActiveTab] = useState<QuoteTabId>("all");
  const [activeQuoteDialog, setActiveQuoteDialog] = useState<any | null>(null);
  const [quoteDialogMode, setQuoteDialogMode] = useState<"price" | "view">("price");
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [decliningQuoteId, setDecliningQuoteId] = useState<string | null>(null);
  const [confirmDeclineQuoteId, setConfirmDeclineQuoteId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState("");
  const [openMenu, setOpenMenu] = useState<OverflowMenuPosition | null>(null);

  const [quotePricingForm, setQuotePricingForm] = useState({
    shippingFee: 150,
    discount: 0,
    validUntilDays: 15,
    estimatedDelivery: "",
    notes: "Special corporate volume package discount applied.",
    itemPrices: {} as Record<string, number>,
  });

  const handleToggleMenu = (event: React.MouseEvent<HTMLButtonElement>, quoteId: string) => {
    event.stopPropagation();
    if (openMenu?.rowId === quoteId) {
      setOpenMenu(null);
      return;
    }
    setOpenMenu(computeOverflowMenuPosition(event.currentTarget, quoteId, 88));
  };

  const populatePricingForm = (quote: any) => {
    const initialItemPrices: Record<string, number> = {};
    (quote.items || []).forEach((item: any) => {
      initialItemPrices[item.id] = Number(
        item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0
      );
    });
    setQuotePricingForm({
      shippingFee: Number(quote.adminShippingFee ?? 150),
      discount: Number(quote.adminDiscount ?? 0),
      validUntilDays: 15,
      estimatedDelivery: quote.estimatedDelivery || "",
      notes: quote.adminNotes || "Special corporate volume package discount applied.",
      itemPrices: initialItemPrices,
    });
  };

  const handleOpenQuoteDialog = (quote: any, mode: "price" | "view" = "price") => {
    setOpenMenu(null);
    setActiveQuoteDialog(quote);
    setQuoteDialogMode(mode);
    populatePricingForm(quote);
  };

  const handleSaveQuotePricing = async () => {
    if (!activeQuoteDialog || quoteSubmitting) return;
    setQuoteSubmitting(true);
    try {
      let subtotal = 0;
      const itemPricings = (activeQuoteDialog.items || []).map((item: any) => {
        const uPrice =
          quotePricingForm.itemPrices[item.id] ||
          Number(item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0);
        const itemSub = uPrice * item.quantity;
        subtotal += itemSub;
        return {
          itemId: item.id,
          adminUnitPrice: uPrice,
          adminSubtotal: itemSub,
        };
      });

      const grandTotal = Math.max(
        0,
        subtotal + quotePricingForm.shippingFee - quotePricingForm.discount
      );

      const res = await respondToQuotationAction({
        quotationId: activeQuoteDialog.id,
        adminSubtotal: subtotal,
        adminShippingFee: quotePricingForm.shippingFee,
        adminDiscount: quotePricingForm.discount,
        adminGrandTotal: grandTotal,
        adminNotes: quotePricingForm.notes,
        estimatedDelivery: quotePricingForm.estimatedDelivery,
        validUntilDays: quotePricingForm.validUntilDays,
        itemPricings,
      });

      if (res.success) {
        toast.success(`Quotation ${activeQuoteDialog.id} pricing submitted!`);
        const nextStatus = activeQuoteDialog.status === "Accepted" ? "Accepted" : "Quoted";
        const pricingMap = new Map(itemPricings.map((p: any) => [p.itemId, p]));
        setQuotationsList((prev) =>
          prev.map((q) =>
            q.id === activeQuoteDialog.id
              ? {
                  ...q,
                  status: nextStatus,
                  items: (q.items || []).map((item: any) => {
                    const match = pricingMap.get(item.id) as any;
                    return match
                      ? {
                          ...item,
                          adminUnitPrice: String(match.adminUnitPrice),
                          adminSubtotal: String(match.adminSubtotal),
                        }
                      : item;
                  }),
                  adminSubtotal: String(subtotal),
                  adminShippingFee: String(quotePricingForm.shippingFee),
                  adminDiscount: String(quotePricingForm.discount),
                  adminGrandTotal: String(grandTotal),
                  adminNotes: quotePricingForm.notes,
                  estimatedDelivery: quotePricingForm.estimatedDelivery || q.estimatedDelivery,
                }
              : q
          )
        );
        setOrdersList((prev) =>
          prev.map((o) =>
            o.quotationId === activeQuoteDialog.id || o.id === activeQuoteDialog.id
              ? {
                  ...o,
                  subtotal: String(subtotal),
                  shippingFee: String(quotePricingForm.shippingFee),
                  grandTotal: String(grandTotal),
                  ...(quotePricingForm.estimatedDelivery
                    ? { estimatedDelivery: quotePricingForm.estimatedDelivery }
                    : {}),
                }
              : o
          )
        );
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "quotation",
          entityId: activeQuoteDialog.id,
          action: "quotation_priced",
        });
        setActiveQuoteDialog(null);
        void onReload();
      } else {
        toast.error(res.error || "Failed to submit pricing response");
      }
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const handleDeclineQuoteAdmin = (quotationId: string) => {
    setOpenMenu(null);
    setDeclineReason("");
    setConfirmDeclineQuoteId(quotationId);
  };

  const executeDeclineQuoteAdmin = async (quotationId: string, reason: string) => {
    setDecliningQuoteId(quotationId);
    try {
      const trimmedReason = reason.trim();
      const res = await declineQuotationAction(quotationId, null, trimmedReason || null);
      const updatedQuote = (res as any)?.quotation;
      const affectedRows = Number((res as any)?.affectedRows ?? (updatedQuote ? 1 : 0));

      if (res.success && affectedRows > 0 && updatedQuote?.status === "Declined") {
        const cancelledOrders: any[] = Array.isArray((res as any).cancelledOrders)
          ? (res as any).cancelledOrders
          : [];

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

        if (activeQuoteDialog?.id === quotationId) {
          setActiveQuoteDialog((prev: any) => (prev ? { ...prev, ...updatedQuote } : null));
          setQuoteDialogMode("view");
        }
        setConfirmDeclineQuoteId(null);
        setDeclineReason("");
        toast.success("Quotation declined.");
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
      setDecliningQuoteId(null);
    }
  };

  const tabCounts = useMemo(() => {
    const counts: Record<QuoteTabId, number> = {
      all: quotationsList.length,
      needs_action: 0,
      "Under Review": 0,
      Quoted: 0,
      "Revision Requested": 0,
      Accepted: 0,
      Declined: 0,
    };

    for (const q of quotationsList) {
      const status: string = typeof q.status === "string" ? q.status : "";
      if (isQuotationNeedsAction(status)) {
        counts.needs_action += 1;
      }
      if (
        status === "Under Review" ||
        status === "Quoted" ||
        status === "Revision Requested" ||
        status === "Accepted" ||
        status === "Declined"
      ) {
        counts[status] += 1;
      }
    }

    return counts;
  }, [quotationsList]);

  const filteredQuotes = useMemo(() => {
    const query = quoteSearch.trim().toLowerCase();
    return quotationsList.filter((q) => {
      const matchesTab =
        activeTab === "all"
          ? true
          : activeTab === "needs_action"
          ? isQuotationNeedsAction(q.status)
          : q.status === activeTab;

      if (!matchesTab) return false;
      if (!query) return true;

      return (
        q.id?.toLowerCase().includes(query) ||
        q.customerName?.toLowerCase().includes(query) ||
        q.company?.toLowerCase().includes(query) ||
        q.email?.toLowerCase().includes(query) ||
        (q.items || []).some((item: any) => item.productName?.toLowerCase().includes(query))
      );
    });
  }, [quotationsList, quoteSearch, activeTab]);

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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] lg:min-w-0 lg:table-fixed text-left text-xs border-collapse">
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
                <th className="sticky right-0 z-10 bg-neutral-50 px-3 py-3 text-right whitespace-nowrap border-l border-neutral-100">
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
                filteredQuotes.map((q) => {
                  const primaryCustomer = q.customerName?.trim() || q.email || "—";
                  const primaryItem = q.items?.[0];
                  const itemName = primaryItem?.productName || "Custom Package";
                  const itemQty = primaryItem?.quantity || 1;
                  const extraItemsCount =
                    Array.isArray(q.items) && q.items.length > 1 ? q.items.length - 1 : 0;
                  const eventLabel = primaryItem
                    ? formatEventType(primaryItem.eventType, primaryItem.eventTypeOther)
                    : "Corporate";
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
                        <AdminStatusBadge status={q.status} />
                      </td>

                      {/* ACTIONS (sticky right) */}
                      <td className="sticky right-0 z-10 bg-white group-hover:bg-neutral-50 transition-colors px-3 py-3 text-right whitespace-nowrap align-middle border-l border-neutral-100">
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
        </div>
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

      {/* Modal: Price Quote / View Quotation */}
      {activeQuoteDialog && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-lg text-neutral-900">
                    {quoteDialogMode === "view"
                      ? `Quotation ${activeQuoteDialog.id}`
                      : `Respond to Quotation ${activeQuoteDialog.id}`}
                  </h3>
                  <AdminStatusBadge status={activeQuoteDialog.status} compact />
                </div>
                <p className="text-xs text-neutral-500">
                  Customer: {activeQuoteDialog.customerName || activeQuoteDialog.email} (
                  {activeQuoteDialog.company || "Individual"})
                  {activeQuoteDialog.email ? ` · ${activeQuoteDialog.email}` : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={quoteSubmitting}
                onClick={() => setActiveQuoteDialog(null)}
                className="text-neutral-400 hover:text-neutral-600 font-bold text-lg disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            {quoteDialogMode === "view" ? (
              <>
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Line Items
                  </h4>
                  <div className="space-y-2">
                    {(activeQuoteDialog.items || []).map((item: any) => {
                      const unitPrice = Number(
                        item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0
                      );
                      const lineTotal = Number(
                        item.adminSubtotal || unitPrice * (item.quantity || 1)
                      );
                      return (
                        <div
                          key={item.id}
                          className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-neutral-900">{item.productName}</div>
                            <div className="text-neutral-500">
                              Qty:{" "}
                              <span className="font-semibold text-neutral-800">
                                {item.quantity}
                              </span>{" "}
                              | Event:{" "}
                              <span className="font-semibold text-neutral-800">
                                {formatEventType(item.eventType, item.eventTypeOther)}
                              </span>
                            </div>
                            {item.printMethod && (
                              <div className="text-[11px] text-neutral-400">
                                Print: {item.printMethod} (
                                {item.placement || item.printPlacement || "Chest"})
                              </div>
                            )}
                          </div>
                          <div className="text-left sm:text-right shrink-0">
                            <div className="font-semibold text-neutral-900 tabular-nums">
                              {formatPHP(lineTotal)}
                            </div>
                            <div className="text-[11px] text-neutral-500 tabular-nums">
                              {formatPHP(unitPrice)} / unit
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-neutral-50 p-3 rounded-lg border border-neutral-200">
                  <div>
                    <div className="text-neutral-500">Subtotal</div>
                    <div className="font-semibold text-neutral-900 tabular-nums mt-0.5">
                      {formatPHP(
                        activeQuoteDialog.adminSubtotal || activeQuoteDialog.estimatedTotal
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">Shipping Fee</div>
                    <div className="font-semibold text-neutral-900 tabular-nums mt-0.5">
                      {formatPHP(activeQuoteDialog.adminShippingFee ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">Discount</div>
                    <div className="font-semibold text-neutral-900 tabular-nums mt-0.5">
                      {formatPHP(activeQuoteDialog.adminDiscount ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-neutral-500">
                      {activeQuoteDialog.adminGrandTotal ? "Formal Quote" : "Estimated Total"}
                    </div>
                    <div className="font-bold text-neutral-900 tabular-nums mt-0.5">
                      {formatPHP(
                        activeQuoteDialog.adminGrandTotal || activeQuoteDialog.estimatedTotal
                      )}
                    </div>
                  </div>
                </div>

                {activeQuoteDialog.status === "Declined" &&
                  (activeQuoteDialog.declinedAt ||
                    activeQuoteDialog.declinedBy ||
                    activeQuoteDialog.declineReason) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 font-semibold">
                        <span>Quotation Declined</span>
                        {activeQuoteDialog.declinedAt && (
                          <span className="font-normal text-red-700">
                            on {formatDate(activeQuoteDialog.declinedAt)}
                          </span>
                        )}
                        {activeQuoteDialog.declinedBy && (
                          <span className="font-normal text-red-700">
                            by {activeQuoteDialog.declinedBy}
                          </span>
                        )}
                      </div>
                      {activeQuoteDialog.declineReason && (
                        <p className="text-red-800">
                          <span className="font-semibold">Reason: </span>
                          {activeQuoteDialog.declineReason}
                        </p>
                      )}
                    </div>
                  )}

                {(activeQuoteDialog.estimatedDelivery ||
                  activeQuoteDialog.validUntil ||
                  activeQuoteDialog.adminNotes ||
                  activeQuoteDialog.revisionNotes) && (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-neutral-600">
                      {activeQuoteDialog.estimatedDelivery && (
                        <span>
                          Est. Delivery:{" "}
                          <strong className="text-neutral-900">
                            {activeQuoteDialog.estimatedDelivery}
                          </strong>
                        </span>
                      )}
                      {activeQuoteDialog.validUntil && (
                        <span>
                          Valid Until:{" "}
                          <strong className="text-neutral-900">
                            {formatDate(activeQuoteDialog.validUntil)}
                          </strong>
                        </span>
                      )}
                    </div>
                    {activeQuoteDialog.adminNotes && (
                      <div className="p-2.5 bg-neutral-50 border border-neutral-200 rounded text-neutral-700">
                        <span className="font-semibold text-neutral-900">Admin Notes: </span>
                        {activeQuoteDialog.adminNotes}
                      </div>
                    )}
                    {activeQuoteDialog.revisionNotes && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-amber-900">
                        <span className="font-semibold">Customer Revision Notes: </span>
                        {activeQuoteDialog.revisionNotes}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-3 border-t">
                  <div>
                    {activeQuoteDialog.status === "Quoted" && (
                      <button
                        type="button"
                        disabled={decliningQuoteId === activeQuoteDialog.id}
                        onClick={() => handleDeclineQuoteAdmin(activeQuoteDialog.id)}
                        className="px-3 py-2 text-xs font-semibold text-destructive hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                      >
                        Decline Quotation
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {activeQuoteDialog.status === "Quoted" && (
                      <button
                        type="button"
                        onClick={() => setQuoteDialogMode("price")}
                        className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm"
                      >
                        Edit Pricing
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveQuoteDialog(null)}
                      className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {quoteSubmitting && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Processing quotation update... Please wait.</span>
                  </div>
                )}

                <div className="space-y-3">
                  <h4 className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                    Line Items Pricing &amp; Customizations
                  </h4>
                  <div className="space-y-2">
                    {(activeQuoteDialog.items || []).map((item: any) => (
                      <div
                        key={item.id}
                        className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex-1">
                          <div className="font-bold text-neutral-900">{item.productName}</div>
                          <div className="text-neutral-500">
                            Qty:{" "}
                            <span className="font-semibold text-neutral-800">
                              {item.quantity}
                            </span>{" "}
                            | Event:{" "}
                            <span className="font-semibold text-neutral-800">
                              {formatEventType(item.eventType, item.eventTypeOther)}
                            </span>
                          </div>
                          {item.printMethod && (
                            <div className="text-[11px] text-neutral-400">
                              Print: {item.printMethod} (
                              {item.placement || item.printPlacement || "Chest"})
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-neutral-600 font-medium">Unit Price (₱):</label>
                          <input
                            type="number"
                            min="1"
                            value={
                              quotePricingForm.itemPrices[item.id] ??
                              item.adminUnitPrice ??
                              item.estimatedUnitPrice ??
                              item.unitPrice ??
                              0
                            }
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setQuotePricingForm((prev) => ({
                                ...prev,
                                itemPrices: { ...prev.itemPrices, [item.id]: val },
                              }));
                            }}
                            className="w-24 px-2 py-1 border border-neutral-300 rounded text-right font-mono font-semibold"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-neutral-600 font-medium mb-1">
                      Shipping Fee (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={quotePricingForm.shippingFee}
                      onChange={(e) =>
                        setQuotePricingForm((prev) => ({
                          ...prev,
                          shippingFee: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-600 font-medium mb-1">Discount (₱)</label>
                    <input
                      type="number"
                      min="0"
                      value={quotePricingForm.discount}
                      onChange={(e) =>
                        setQuotePricingForm((prev) => ({
                          ...prev,
                          discount: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-600 font-medium mb-1">
                      Quote Validity (Days)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={quotePricingForm.validUntilDays}
                      onChange={(e) =>
                        setQuotePricingForm((prev) => ({
                          ...prev,
                          validUntilDays: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-neutral-600 font-medium mb-1">Delivery Date</label>
                    <input
                      type="date"
                      value={quotePricingForm.estimatedDelivery}
                      onChange={(e) =>
                        setQuotePricingForm((prev) => ({
                          ...prev,
                          estimatedDelivery: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="text-xs">
                  <label className="block text-neutral-600 font-medium mb-1">
                    Notes for Customer
                  </label>
                  <textarea
                    rows={2}
                    value={quotePricingForm.notes}
                    onChange={(e) =>
                      setQuotePricingForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    className="w-full p-2 border border-neutral-300 rounded text-xs focus:ring-2 focus:ring-neutral-900"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t">
                  <button
                    type="button"
                    disabled={quoteSubmitting}
                    onClick={() => setActiveQuoteDialog(null)}
                    className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={quoteSubmitting}
                    onClick={handleSaveQuotePricing}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-60"
                  >
                    {quoteSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {quoteSubmitting ? "Processing..." : "Send Formal Price Quote"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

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
