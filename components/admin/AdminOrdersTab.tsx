"use client";

import React, { useState } from "react";
import { Clock, Download, MessageSquare, Search } from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate } from "@/lib/utils";
import { reviewOrderAction, updateOrderStatusAction } from "@/lib/actions/order-admin";
import { AdminOrderReviewDialog, type ReviewFormState } from "./AdminOrderReviewDialog";
import { AdminOrderTimelineDialog, type OrderStatusFormState } from "./AdminOrderActionDialogs";

interface AdminOrdersTabProps {
  ordersList: any[];
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
  setOrderThreads: React.Dispatch<React.SetStateAction<any[]>>;
  onOpenPaymentVerify: (order: any) => void;
  onOpenOrderChat: (orderId: string) => void;
  onReload: () => Promise<void>;
}

export function AdminOrdersTab({
  ordersList,
  setOrdersList,
  setOrderThreads,
  onOpenPaymentVerify,
  onOpenOrderChat,
  onReload,
}: AdminOrdersTabProps) {
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const [reviewModalOrder, setReviewModalOrder] = useState<any | null>(null);
  const [reviewForm, setReviewForm] = useState<ReviewFormState>({
    subtotal: "",
    shippingFee: "",
    estimatedDelivery: "",
    note: "",
  });
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const [activeOrderDialog, setActiveOrderDialog] = useState<any | null>(null);
  const [orderStatusForm, setOrderStatusForm] = useState<OrderStatusFormState>({
    status: "In Production",
    notes: "Materials sourced and factory print production initiated.",
    trackingNumber: "",
    carrier: "Lalamove Corporate Express",
    estimatedDelivery: "",
  });

  const handleOpenReviewModal = (order: any) => {
    setReviewModalOrder(order);
    setReviewForm({
      subtotal: String(Number(order.subtotal || 0)),
      shippingFee: String(Number(order.shippingFee || 0)),
      estimatedDelivery: order.estimatedDelivery || "",
      note: "",
    });
  };

  const handleReviewOrder = async (
    orderId: string,
    decision: "approve" | "reject",
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean }
  ) => {
    if (
      decision === "reject" &&
      !confirm(`Reject and cancel order ${orderId}? This is intended for invalid or spam orders.`)
    ) {
      return;
    }

    setReviewSubmitting(true);
    const res = await reviewOrderAction({
      orderId,
      decision,
      ...(options?.useModalForm
        ? {
            subtotal: reviewForm.subtotal ? Number(reviewForm.subtotal) : undefined,
            shippingFee: reviewForm.shippingFee ? Number(reviewForm.shippingFee) : undefined,
            estimatedDelivery: reviewForm.estimatedDelivery,
            note: reviewForm.note || undefined,
            verifyUpfrontPayment: options.verifyUpfrontPayment,
          }
        : {}),
    });
    setReviewSubmitting(false);

    if (res.success) {
      toast.success(
        decision === "approve"
          ? options?.verifyUpfrontPayment
            ? `Order ${orderId} approved and payment verified!`
            : `Order ${orderId} approved!`
          : `Order ${orderId} rejected and cancelled.`
      );
      setReviewModalOrder(null);
      onReload();
    } else {
      toast.error(res.error || "Failed to review order.");
    }
  };

  const handleOpenOrderDialog = (order: any) => {
    setActiveOrderDialog(order);
    setOrderStatusForm({
      status: order.status || "In Production",
      notes: "Status updated by admin console.",
      trackingNumber: order.trackingNumber || "",
      carrier: order.carrier || "Lalamove Corporate Express",
      estimatedDelivery: order.estimatedDelivery || "",
    });
  };

  const handleSaveOrderStatus = async () => {
    if (!activeOrderDialog) return;
    const noteText = `${orderStatusForm.notes}${
      orderStatusForm.carrier ? ` [Carrier: ${orderStatusForm.carrier}]` : ""
    }${orderStatusForm.trackingNumber ? ` [Tracking: ${orderStatusForm.trackingNumber}]` : ""}`;

    const res = await updateOrderStatusAction({
      orderId: activeOrderDialog.id,
      status: orderStatusForm.status as any,
      note: noteText,
      estimatedDelivery: orderStatusForm.estimatedDelivery,
    });
    if (res.success) {
      toast.success(`Order ${activeOrderDialog.id} status updated to ${orderStatusForm.status}!`);
      const newEntry = {
        status: orderStatusForm.status,
        note: noteText,
        createdAt: new Date().toISOString(),
      };
      setOrdersList((prev) =>
        prev.map((o) =>
          o.id === activeOrderDialog.id
            ? {
                ...o,
                status: orderStatusForm.status,
                trackingNumber: orderStatusForm.trackingNumber,
                carrier: orderStatusForm.carrier,
                estimatedDelivery: orderStatusForm.estimatedDelivery || null,
                history: [newEntry, ...(o.history || [])],
              }
            : o
        )
      );
      setOrderThreads((prev) =>
        orderStatusForm.status === "Completed" || orderStatusForm.status === "Cancelled"
          ? prev.filter((t) => t.id !== activeOrderDialog.id)
          : prev.map((t) =>
              t.id === activeOrderDialog.id ? { ...t, status: orderStatusForm.status } : t
            )
      );
      setActiveOrderDialog(null);
      if (orderStatusForm.status === "Completed" || orderStatusForm.status === "Cancelled") {
        onReload();
      }
    } else {
      toast.error(res.error || "Failed to update order status");
    }
  };

  const filteredOrders = ordersList.filter((o) => {
    const query = orderSearch.toLowerCase();
    const matchesSearch =
      o.id?.toLowerCase().includes(query) ||
      o.customerName?.toLowerCase().includes(query) ||
      o.company?.toLowerCase().includes(query);
    const matchesStatus = orderStatusFilter === "all" || o.status === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Orders &amp; Timeline Tracker</h1>
          <p className="text-sm text-neutral-500">
            Update 8-stage manufacturing timeline, verify payments, and manage tracking couriers.
          </p>
        </div>
        <a
          href="/api/admin/export?type=orders"
          download
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm"
        >
          <Download className="w-3.5 h-3.5" /> Export Orders CSV
        </a>
      </div>

      {/* Filter Bar */}
      <div className="bg-white flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search by order ID, customer name, company..."
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
        </div>
        <select
          value={orderStatusFilter}
          onChange={(e) => setOrderStatusFilter(e.target.value)}
          className="w-full sm:w-48 py-2 px-3 border border-neutral-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
        >
          <option value="all">All Statuses</option>
          <option value="Pending Review">Pending Review</option>
          <option value="Pending Payment">Pending Payment</option>
          <option value="Payment Confirmed">Payment Confirmed</option>
          <option value="In Production">In Production</option>
          <option value="Quality Check">Quality Check</option>
          <option value="Ready for Shipping">Ready for Shipping</option>
          <option value="Shipped">Shipped</option>
          <option value="Delivered">Delivered</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-sm border border-neutral-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-[11px] uppercase tracking-wider text-neutral-500 font-semibold border-b border-neutral-200">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Order ID</th>
                <th className="px-4 py-3 whitespace-nowrap">Date</th>
                <th className="px-4 py-3 whitespace-nowrap">Customer / Company</th>
                <th className="px-4 py-3 whitespace-nowrap">Grand Total</th>
                <th className="px-4 py-3 whitespace-nowrap">Payment Mode</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-neutral-400">
                    No confirmed orders found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const isPendingReview = o.status === "Pending Review";
                  const isCod = o.paymentArrangement?.method === "Cash on Delivery";
                  const hasPendingPayment = (o.payments || []).some(
                    (p: any) => p.status === "Pending"
                  );
                  const totalConfirmed = (o.payments || [])
                    .filter((p: any) => p.status === "Confirmed")
                    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
                  const isFullyPaid =
                    totalConfirmed + 0.01 >= Number(o.grandTotal || 0) ||
                    (!isPendingReview &&
                      !isCod &&
                      o.status !== "Pending Payment" &&
                      (o.payments || []).length === 0);
                  const rawPaymentMethod =
                    o.paymentArrangement?.method ||
                    (o.payments && o.payments.length > 0 ? o.payments[0].method : null);
                  const paymentMode =
                    rawPaymentMethod === "Bank Transfer (BPI)"
                      ? "BPI"
                      : rawPaymentMethod === "Cash on Delivery"
                      ? "COD"
                      : rawPaymentMethod === "GCash"
                      ? "GCash"
                      : rawPaymentMethod || "—";
                  const isExpanded = expandedOrderId === o.id;
                  const timelineEntries = Array.isArray(o.history) ? o.history : [];
                  const poDocs = (o.documents || []).filter((d: any) => d.type === "po");

                  return (
                    <React.Fragment key={o.id}>
                      <tr className="hover:bg-neutral-50/70 transition-colors">
                        <td className="px-4 py-3.5 font-mono font-semibold text-neutral-900 whitespace-nowrap align-middle">
                          {o.id}
                        </td>
                        <td className="px-4 py-3.5 text-neutral-500 whitespace-nowrap align-middle">
                          {formatDate(o.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 align-middle min-w-[150px]">
                          <div className="font-semibold text-neutral-900 leading-snug">
                            {o.customerName}
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate max-w-[200px]">
                            {o.company || o.email}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-neutral-900 whitespace-nowrap tabular-nums align-middle">
                          {formatPHP(o.grandTotal)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap align-middle">
                          <span className="font-semibold text-xs text-neutral-900 whitespace-nowrap">
                            {paymentMode}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap align-middle">
                          <span className="font-medium text-xs text-neutral-800 whitespace-nowrap">
                            {o.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap align-middle">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                              className="h-7 w-[98px] justify-center px-2 text-[11px] font-semibold text-neutral-700 bg-white border border-neutral-300 hover:border-neutral-900 hover:text-neutral-900 rounded-sm inline-flex items-center gap-1 transition-colors"
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              {isExpanded
                                ? "Hide"
                                : `Timeline${timelineEntries.length ? ` (${timelineEntries.length})` : ""}`}
                            </button>
                            <div className="w-[140px] flex items-center justify-center gap-1">
                              {isPendingReview ? (
                                <>
                                  <button
                                    onClick={() => handleOpenReviewModal(o)}
                                    className="h-7 flex-1 inline-flex items-center justify-center px-2 text-[11px] font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-sm transition-colors"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleReviewOrder(o.id, "reject")}
                                    className="h-7 inline-flex items-center justify-center px-2 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-sm transition-colors"
                                  >
                                    Reject
                                  </button>
                                </>
                              ) : !isFullyPaid || hasPendingPayment ? (
                                <button
                                  onClick={() => onOpenPaymentVerify(o)}
                                  className="h-7 w-full inline-flex items-center justify-center px-2 text-[11px] font-semibold text-neutral-900 bg-white border border-neutral-900 hover:bg-neutral-900 hover:text-white rounded-sm transition-colors"
                                >
                                  {isCod && !hasPendingPayment
                                    ? "Mark Cash Collected"
                                    : "Verify Payment"}
                                </button>
                              ) : null}
                            </div>
                            <button
                              onClick={() => handleOpenOrderDialog(o)}
                              className="h-7 w-[100px] justify-center inline-flex items-center px-2 text-[11px] font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-sm transition-colors"
                            >
                              Update Status
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-neutral-50/70">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                              <div className="lg:col-span-6 space-y-2.5">
                                <h4 className="font-bold text-neutral-900 text-xs uppercase tracking-wider">
                                  Order Timeline ({timelineEntries.length})
                                </h4>
                                <div className="space-y-3 pl-4 border-l-2 border-neutral-900 ml-1">
                                  {timelineEntries.map((h: any, idx: number) => (
                                    <div key={idx} className="relative">
                                      <span className="w-2.5 h-2.5 rounded-full bg-neutral-900 absolute -left-[21px] top-1 border-2 border-white" />
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-bold text-neutral-900">{h.status}</span>
                                        <span className="text-[10px] text-neutral-400">
                                          {formatDate(h.createdAt)}
                                        </span>
                                      </div>
                                      <p className="text-neutral-600 text-xs">{h.note}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <div className="lg:col-span-6 space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-bold text-neutral-900 text-xs uppercase tracking-wider">
                                    Items &amp; Delivery
                                  </h4>
                                  <button
                                    onClick={() => onOpenOrderChat(o.id)}
                                    className="text-xs font-semibold text-neutral-900 hover:underline flex items-center gap-1"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" /> Open Customer Chat
                                  </button>
                                </div>
                                <div className="bg-white rounded-lg border border-neutral-200 p-3 space-y-1.5">
                                  {(o.itemsSnapshot || []).map((item: any, idx: number) => (
                                    <div
                                      key={idx}
                                      className="flex justify-between text-xs border-b last:border-b-0 pb-1 last:pb-0"
                                    >
                                      <span>
                                        <strong>{item.productName}</strong> × {item.quantity} (
                                        {item.color})
                                      </span>
                                      <span className="font-semibold">
                                        {formatPHP(
                                          item.subtotal ||
                                            item.adminSubtotal ||
                                            item.estimatedSubtotal ||
                                            0
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                  <div className="pt-2 text-[11px] text-neutral-500">
                                    Ship to: {o.shippingStreet}, {o.shippingCity}, {o.shippingRegion}{" "}
                                    {o.shippingPostalCode}
                                  </div>
                                  {poDocs.length > 0 && (
                                    <div className="pt-2 border-t border-neutral-100 space-y-1">
                                      <div className="text-[11px] font-semibold text-neutral-800">
                                        Purchase Order (PO):
                                      </div>
                                      {poDocs.map((doc: any) => (
                                        <div
                                          key={doc.id}
                                          className="flex items-center justify-between text-[11px]"
                                        >
                                          <span className="text-neutral-600 truncate">
                                            {doc.title}
                                          </span>
                                          {doc.upload?.objectKey && (
                                            <a
                                              href={doc.upload.objectKey}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="text-neutral-900 font-semibold underline ml-2 shrink-0"
                                            >
                                              View PO
                                            </a>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {(o.payments || []).length > 0 && (
                                    <div className="pt-2 border-t border-neutral-100 space-y-1">
                                      <div className="text-[11px] font-semibold text-neutral-800">
                                        Payments (Verified: {formatPHP(totalConfirmed)} /{" "}
                                        {formatPHP(o.grandTotal)})
                                      </div>
                                      {(o.payments || []).map((p: any) => (
                                        <div
                                          key={p.id}
                                          className="flex items-center justify-between text-[11px] text-neutral-600"
                                        >
                                          <span>
                                            {p.method} • {formatPHP(p.amount)} •{" "}
                                            <span className="font-mono">
                                              {p.referenceNumber || "Manual"}
                                            </span>{" "}
                                            ({p.status})
                                          </span>
                                          {p.proofUpload?.objectKey && (
                                            <a
                                              href={p.proofUpload.objectKey}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="text-neutral-900 font-semibold underline ml-2 shrink-0"
                                            >
                                              View Receipt
                                            </a>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AdminOrderReviewDialog
        order={reviewModalOrder}
        reviewForm={reviewForm}
        setReviewForm={setReviewForm}
        submitting={reviewSubmitting}
        onClose={() => setReviewModalOrder(null)}
        onSubmitDecision={handleReviewOrder}
      />

      <AdminOrderTimelineDialog
        order={activeOrderDialog}
        form={orderStatusForm}
        setForm={setOrderStatusForm}
        onClose={() => setActiveOrderDialog(null)}
        onSave={handleSaveOrderStatus}
      />
    </div>
  );
}
