"use client";

import React, { useMemo, useState } from "react";
import { Clock, Download, Loader2, MessageSquare, Search, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate } from "@/lib/utils";
import {
  removeOrderReviewCommentAction,
  reviewOrderAction,
  updateOrderStatusAction,
} from "@/lib/actions/order-admin";
import { AdminOrderReviewDialog, type ReviewFormState } from "./AdminOrderReviewDialog";
import { AdminOrderTimelineDialog, type OrderStatusFormState } from "./AdminOrderActionDialogs";
import { AdminConfirmModal } from "./AdminConfirmModal";
import { broadcastClientRealtime } from "@/lib/client-realtime";

interface AdminOrdersTabProps {
  ordersList: any[];
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
  setOrderThreads: React.Dispatch<React.SetStateAction<any[]>>;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  onOpenPaymentVerify: (order: any) => void;
  onOpenOrderChat: (orderId: string) => void;
  onReload: () => Promise<void>;
}

export function AdminOrdersTab({
  ordersList,
  setOrdersList,
  setOrderThreads,
  statusFilter: orderStatusFilter,
  onStatusFilterChange: setOrderStatusFilter,
  onOpenPaymentVerify,
  onOpenOrderChat,
  onReload,
}: AdminOrdersTabProps) {
  const [orderSearch, setOrderSearch] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const [reviewModalOrder, setReviewModalOrder] = useState<any | null>(null);
  const [reviewForm, setReviewForm] = useState<ReviewFormState>({
    estimatedDelivery: "",
    note: "",
  });
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [confirmRejectOrder, setConfirmRejectOrder] = useState<{
    orderId: string;
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean };
  } | null>(null);

  const [activeOrderDialog, setActiveOrderDialog] = useState<any | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [removingReviewOrderId, setRemovingReviewOrderId] = useState<string | null>(null);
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
      estimatedDelivery: order.estimatedDelivery || "",
      note: "",
    });
  };

  const executeReviewOrder = async (
    orderId: string,
    decision: "approve" | "reject",
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean }
  ) => {
    setReviewSubmitting(true);
    if (decision === "reject" && !options?.useModalForm) {
      setRejectingOrderId(orderId);
    }
    try {
      const res = await reviewOrderAction({
        orderId,
        decision,
        ...(options?.useModalForm
          ? {
              estimatedDelivery: reviewForm.estimatedDelivery,
              note: reviewForm.note || undefined,
              verifyUpfrontPayment: options.verifyUpfrontPayment,
            }
          : {}),
      });

      if (res.success) {
        toast.success(
          decision === "approve"
            ? options?.verifyUpfrontPayment
              ? `Order ${orderId} approved and payment verified!`
              : `Order ${orderId} approved!`
            : `Order ${orderId} rejected and cancelled.`
        );
        setReviewModalOrder(null);
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: orderId,
          action: decision === "approve" ? "order_approved" : "order_rejected",
        });
        onReload();
      } else {
        toast.error(res.error || "Failed to review order.");
      }
    } finally {
      setReviewSubmitting(false);
      setRejectingOrderId(null);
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

  const handleRemoveReviewComment = async (orderId: string) => {
    if (
      !confirm(
        `Remove the customer's review comment on order ${orderId}? The numeric star rating will be kept, and the comment will be permanently removed from the public storefront and order record.`
      )
    ) {
      return;
    }

    setRemovingReviewOrderId(orderId);
    try {
      const res = await removeOrderReviewCommentAction(orderId);
      if (res.success) {
        toast.success(`Review comment removed from ${orderId}.`);
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  customerReview: (res as any).customerReview,
                  history: (res as any).history || o.history,
                }
              : o
          )
        );
      } else {
        toast.error(res.error || "Failed to remove review comment.");
      }
    } finally {
      setRemovingReviewOrderId(null);
    }
  };

  const handleSaveOrderStatus = async () => {
    if (!activeOrderDialog || statusSubmitting) return;
    setStatusSubmitting(true);
    try {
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
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: activeOrderDialog.id,
          action: "status_updated",
        });
        void onReload();
      } else {
        toast.error(res.error || "Failed to update order status");
      }
    } finally {
      setStatusSubmitting(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const query = orderSearch.toLowerCase();
    return ordersList.filter((o) => {
      const matchesSearch =
        o.id?.toLowerCase().includes(query) ||
        o.customerName?.toLowerCase().includes(query) ||
        o.company?.toLowerCase().includes(query);
      const matchesStatus = orderStatusFilter === "all" || o.status === orderStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [ordersList, orderSearch, orderStatusFilter]);

  const handleReviewOrder = async (
    orderId: string,
    decision: "approve" | "reject",
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean }
  ) => {
    if (decision === "reject") {
      setConfirmRejectOrder({ orderId, options });
      return;
    }
    await executeReviewOrder(orderId, decision, options);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">Orders &amp; Timeline Tracker</h1>
          <p className="text-sm text-neutral-500">
            Update 8-stage manufacturing timeline, verify payments, and manage tracking couriers.
          </p>
        </div>
        <a
          href="/api/admin/export?type=orders"
          download
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm self-start sm:self-auto"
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

                  const handleReviewOrder = async (
    orderId: string,
    decision: "approve" | "reject",
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean }
  ) => {
    if (decision === "reject") {
      setConfirmRejectOrder({ orderId, options });
      return;
    }
    await executeReviewOrder(orderId, decision, options);
  };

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
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-medium text-xs text-neutral-800 whitespace-nowrap">
                              {o.status}
                            </span>
                            {o.customerReview?.rating && (
                              <span className="inline-flex items-center gap-0.5 text-amber-800 text-[10px] font-bold">
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                                {o.customerReview.rating}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap align-middle">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                              className="h-7 w-[98px] justify-center px-2 text-[11px] font-medium text-neutral-600 bg-white border border-neutral-300 hover:border-neutral-900 hover:text-neutral-900 rounded-sm inline-flex items-center gap-1 transition-colors"
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              {isExpanded
                                ? "Hide"
                                : `Timeline${timelineEntries.length ? ` (${timelineEntries.length})` : ""}`}
                            </button>
                            <div className="w-[144px] flex items-center justify-center gap-1.5">
                              {isPendingReview ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={reviewSubmitting}
                                    onClick={() => handleOpenReviewModal(o)}
                                    className="h-7 flex-1 inline-flex items-center justify-center px-2 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-sm shadow-sm transition-colors disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewSubmitting}
                                    onClick={() => handleReviewOrder(o.id, "reject")}
                                    className="h-7 inline-flex items-center justify-center gap-1 px-2 text-[11px] font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-600 hover:text-white rounded-sm transition-colors disabled:opacity-50"
                                  >
                                    {rejectingOrderId === o.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : null}
                                    {rejectingOrderId === o.id ? "..." : "Reject"}
                                  </button>
                                </>
                              ) : !isFullyPaid || hasPendingPayment ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenPaymentVerify(o)}
                                  className="h-7 w-full inline-flex items-center justify-center px-2.5 text-[11px] font-semibold text-white bg-accent hover:bg-accent/90 rounded-sm shadow-sm transition-colors"
                                >
                                  {isCod && !hasPendingPayment
                                    ? "Mark Cash Collected"
                                    : "Verify Payment"}
                                </button>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleOpenOrderDialog(o)}
                              className="h-7 w-[106px] justify-center inline-flex items-center px-2.5 text-[11px] font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-sm shadow-sm transition-colors"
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
                                  {(o.itemsSnapshot || []).map((item: any, idx: number) => {
                                    const itemAmount = Number(
                                      item.subtotal ||
                                        item.adminSubtotal ||
                                        item.estimatedSubtotal ||
                                        0
                                    );
                                    const handleReviewOrder = async (
    orderId: string,
    decision: "approve" | "reject",
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean }
  ) => {
    if (decision === "reject") {
      setConfirmRejectOrder({ orderId, options });
      return;
    }
    await executeReviewOrder(orderId, decision, options);
  };

  return (
                                      <div
                                        key={idx}
                                        className="flex justify-between text-xs border-b last:border-b-0 pb-1 last:pb-0"
                                      >
                                        <span>
                                          <strong>{item.productName}</strong> × {item.quantity} (
                                          {item.color})
                                          {(item.isCustom || item.productId === "custom") && (
                                            <span className="ml-1.5 text-[10px] font-semibold uppercase text-accent">
                                              [Custom]
                                            </span>
                                          )}
                                        </span>
                                        <span className="font-semibold">
                                          {itemAmount > 0 ? formatPHP(itemAmount) : "TBD"}
                                        </span>
                                      </div>
                                    );
                                  })}
                                  {o.customerReview && (
                                    <div className="pt-2 border-t border-neutral-100 space-y-1.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-800">
                                          <span>Customer Review:</span>
                                          <span className="inline-flex items-center gap-0.5 text-amber-600">
                                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                            {o.customerReview.rating}/5
                                          </span>
                                        </div>
                                        {o.customerReview.comment ? (
                                          <button
                                            type="button"
                                            disabled={removingReviewOrderId === o.id}
                                            onClick={() => handleRemoveReviewComment(o.id)}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-600 hover:text-white rounded-sm transition-colors disabled:opacity-50"
                                          >
                                            {removingReviewOrderId === o.id ? (
                                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                            ) : (
                                              <Trash2 className="w-2.5 h-2.5" />
                                            )}
                                            {removingReviewOrderId === o.id
                                              ? "Removing..."
                                              : "Remove Comment"}
                                          </button>
                                        ) : null}
                                      </div>
                                      {o.customerReview.comment ? (
                                        <p className="text-[11px] text-neutral-600 italic break-words">
                                          &quot;{o.customerReview.comment}&quot;
                                        </p>
                                      ) : o.customerReview.commentRemovedAt ? (
                                        <p className="text-[10px] text-neutral-400 italic">
                                          Comment removed by admin
                                          {o.customerReview.commentRemovedBy
                                            ? ` (${o.customerReview.commentRemovedBy})`
                                            : ""}
                                          .
                                        </p>
                                      ) : null}
                                    </div>
                                  )}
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
        submitting={statusSubmitting}
        onClose={() => !statusSubmitting && setActiveOrderDialog(null)}
        onSave={handleSaveOrderStatus}
      />

      <AdminConfirmModal
        open={Boolean(confirmRejectOrder)}
        title={`Reject order ${confirmRejectOrder?.orderId ?? ""}?`}
        description="This will reject and cancel the order. Intended for invalid or spam orders."
        confirmLabel="Reject Order"
        loading={reviewSubmitting}
        onCancel={() => setConfirmRejectOrder(null)}
        onConfirm={async () => {
          if (!confirmRejectOrder) return;
          await executeReviewOrder(confirmRejectOrder.orderId, "reject", confirmRejectOrder.options);
          setConfirmRejectOrder(null);
        }}
      />
    </div>
  );
}
