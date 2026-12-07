"use client";

import React, { useMemo, useState } from "react";
import { Download, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate, formatEventType } from "@/lib/utils";
import { respondToQuotationAction } from "@/lib/actions/admin";
import { declineQuotationAction } from "@/lib/actions/quotations";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import { AdminConfirmModal } from "./AdminConfirmModal";

interface AdminQuotationsTabProps {
  quotationsList: any[];
  setQuotationsList: React.Dispatch<React.SetStateAction<any[]>>;
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
  onReload: () => Promise<void>;
}

export function AdminQuotationsTab({
  quotationsList,
  setQuotationsList,
  setOrdersList,
  onReload,
}: AdminQuotationsTabProps) {
  const [quoteSearch, setQuoteSearch] = useState("");
  const [quoteStatusFilter, setQuoteStatusFilter] = useState("all");
  const [activeQuoteDialog, setActiveQuoteDialog] = useState<any | null>(null);
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [decliningQuoteId, setDecliningQuoteId] = useState<string | null>(null);
  const [confirmDeclineQuoteId, setConfirmDeclineQuoteId] = useState<string | null>(null);
  const [quotePricingForm, setQuotePricingForm] = useState({
    shippingFee: 150,
    discount: 0,
    validUntilDays: 15,
    estimatedDelivery: "",
    notes: "Special corporate volume package discount applied.",
    itemPrices: {} as Record<string, number>,
  });

  const handleOpenQuoteDialog = (quote: any) => {
    setActiveQuoteDialog(quote);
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
    setConfirmDeclineQuoteId(quotationId);
  };

  const executeDeclineQuoteAdmin = async (quotationId: string) => {
    setDecliningQuoteId(quotationId);
    try {
      const res = await declineQuotationAction(quotationId);
      if (res.success) {
        toast.success(`Quotation ${quotationId} declined and cleaned up.`);
        onReload();
      } else {
        toast.error(res.error || "Failed to decline quotation.");
      }
    } finally {
      setDecliningQuoteId(null);
    }
  };

  const filteredQuotes = useMemo(() => {
    const query = quoteSearch.toLowerCase();
    return quotationsList.filter((q) => {
      const matchesSearch =
        q.id?.toLowerCase().includes(query) ||
        q.customerName?.toLowerCase().includes(query) ||
        q.company?.toLowerCase().includes(query);
      const matchesStatus = quoteStatusFilter === "all" || q.status === quoteStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [quotationsList, quoteSearch, quoteStatusFilter]);

  return (
    <div className="space-y-6">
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

      {/* Filter Bar */}
      <div className="bg-white flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search by order ID, customer name, company..."
            value={quoteSearch}
            onChange={(e) => setQuoteSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
        </div>
        <select
          value={quoteStatusFilter}
          onChange={(e) => setQuoteStatusFilter(e.target.value)}
          className="w-full sm:w-48 py-2 px-3 border border-neutral-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
        >
          <option value="all">All Statuses</option>
          <option value="Submitted">Submitted</option>
          <option value="Under Review">Under Review</option>
          <option value="Quoted">Quoted</option>
          <option value="Accepted">Accepted</option>
          <option value="Declined">Declined</option>
          <option value="Revision Requested">Revision Requested</option>
        </select>
      </div>

      {/* Quotations Table */}
      <div className="bg-white rounded-sm border border-neutral-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-[11px] uppercase tracking-wider text-neutral-500 font-semibold border-b border-neutral-200">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Order ID</th>
                <th className="px-4 py-3 whitespace-nowrap">Date</th>
                <th className="px-4 py-3 whitespace-nowrap">Customer &amp; Company</th>
                <th className="px-4 py-3 whitespace-nowrap">Items Summary</th>
                <th className="px-4 py-3 whitespace-nowrap">Intended Event</th>
                <th className="px-4 py-3 whitespace-nowrap">Total</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredQuotes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-neutral-400">
                    No quotation requests found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredQuotes.map((q) => (
                  <tr key={q.id} className="hover:bg-neutral-50/70 transition-colors">
                    <td className="px-4 py-3.5 font-mono font-semibold text-neutral-900 whitespace-nowrap align-middle">
                      {q.id}
                    </td>
                    <td className="px-4 py-3.5 text-neutral-500 whitespace-nowrap align-middle">
                      {formatDate(q.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 align-middle min-w-[140px]">
                      <div className="font-semibold text-neutral-900 leading-snug">
                        {q.customerName}
                      </div>
                      <div className="text-[11px] text-neutral-400 truncate max-w-[180px]">
                        {q.company || q.email}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle min-w-[180px] max-w-[230px]">
                      <div className="font-medium text-neutral-800 truncate">
                        {q.items?.[0]?.productName || "Custom Package"}
                      </div>
                      <div className="text-[11px] text-neutral-400 whitespace-nowrap">
                        Qty: {q.items?.[0]?.quantity || 1}
                        {q.items && q.items.length > 1 ? ` (+${q.items.length - 1} more items)` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap align-middle">
                      <span className="inline-block px-2 py-0.5 rounded-sm bg-neutral-100 text-neutral-800 text-[11px] font-medium whitespace-nowrap">
                        {q.items?.[0]
                          ? formatEventType(q.items[0].eventType, q.items[0].eventTypeOther)
                          : "Corporate"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap align-middle">
                      <div className="font-semibold text-neutral-900 tabular-nums">
                        {formatPHP(q.adminGrandTotal || q.estimatedTotal)}
                      </div>
                      {q.adminGrandTotal && (
                        <div className="text-[10px] text-neutral-500 font-medium">Formal Quote</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap align-middle">
                      <span
                        className={`h-7 inline-flex items-center justify-center min-w-[76px] px-2.5 rounded-sm font-medium text-[11px] whitespace-nowrap ${
                          q.status === "Quoted"
                            ? "bg-neutral-900 text-white"
                            : q.status === "Accepted"
                            ? "bg-white border border-neutral-900 text-neutral-900"
                            : "bg-white border border-accent text-accent"
                        }`}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap align-middle">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenQuoteDialog(q)}
                          className="h-7 w-[96px] justify-center inline-flex items-center px-2.5 text-[11px] font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-sm transition-colors"
                        >
                          Price Quote
                        </button>
                        <div className="w-[68px] flex items-center justify-center">
                          {q.status !== "Accepted" ? (
                            <button
                              type="button"
                              disabled={decliningQuoteId === q.id}
                              onClick={() => handleDeclineQuoteAdmin(q.id)}
                              className="h-7 w-full inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-destructive bg-white hover:bg-destructive hover:text-white border border-destructive rounded-sm transition-colors disabled:opacity-50"
                            >
                              {decliningQuoteId === q.id && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              {decliningQuoteId === q.id ? "..." : "Decline"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Respond to Quotation */}
      {activeQuoteDialog && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-lg text-neutral-900">
                  Respond to Quotation {activeQuoteDialog.id}
                </h3>
                <p className="text-xs text-neutral-500">
                  Customer: {activeQuoteDialog.customerName} (
                  {activeQuoteDialog.company || "Individual"})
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
                        Qty: <span className="font-semibold text-neutral-800">{item.quantity}</span>{" "}
                        | Event:{" "}
                        <span className="font-semibold text-neutral-800">
                          {formatEventType(item.eventType, item.eventTypeOther)}
                        </span>
                      </div>
                      {item.printMethod && (
                        <div className="text-[11px] text-neutral-400">
                          Print: {item.printMethod} ({item.placement || item.printPlacement || "Chest"})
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
                <label className="block text-neutral-600 font-medium mb-1">Shipping Fee (₱)</label>
                <input
                  type="number"
                  min="0"
                  value={quotePricingForm.shippingFee}
                  onChange={(e) =>
                    setQuotePricingForm((prev) => ({ ...prev, shippingFee: Number(e.target.value) }))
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
                    setQuotePricingForm((prev) => ({ ...prev, discount: Number(e.target.value) }))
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
                    setQuotePricingForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-neutral-600 font-medium mb-1">Notes for Customer</label>
              <textarea
                rows={2}
                value={quotePricingForm.notes}
                onChange={(e) => setQuotePricingForm((prev) => ({ ...prev, notes: e.target.value }))}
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
          </div>
        </div>
      )}

      <AdminConfirmModal
        open={Boolean(confirmDeclineQuoteId)}
        title={`Decline quotation ${confirmDeclineQuoteId ?? ""}?`}
        description="This will permanently delete the quotation (including its chat and images). The declined count will still be kept in Overview metrics."
        confirmLabel="Decline Quotation"
        loading={Boolean(decliningQuoteId)}
        onCancel={() => setConfirmDeclineQuoteId(null)}
        onConfirm={async () => {
          if (!confirmDeclineQuoteId) return;
          const id = confirmDeclineQuoteId;
          setConfirmDeclineQuoteId(null);
          await executeDeclineQuoteAdmin(id);
        }}
      />
    </div>
  );
}
