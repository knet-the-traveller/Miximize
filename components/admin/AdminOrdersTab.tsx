"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Camera,
  Clock,
  Download,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate, formatRelativeDate } from "@/lib/utils";
import {
  archiveOrderAction,
  issueOrderPoAction,
  permanentlyDeleteArchivedOrderAction,
  removeOrderReviewCommentAction,
  removeOrderReviewPhotoAction,
  restoreOrderAction,
  retryOrderNotificationAction,
  reviewOrderAction,
  reviewOrderDeliveryDateAction,
  reviewOrderPoAction,
  updateOrderStatusAction,
} from "@/lib/actions/order-admin";
import { ReviewPhotoGallery } from "@/components/reviews/ReviewPhotoGallery";
import type { ChatAttachment } from "@/lib/db/schema";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import { generatePurchaseOrderPdfBytes } from "@/lib/po-pdf";
import { AdminOrderReviewDialog, type ReviewFormState } from "./AdminOrderReviewDialog";
import { AdminOrderTimelineDialog, type OrderStatusFormState } from "./AdminOrderActionDialogs";
import { AdminConfirmModal } from "./AdminConfirmModal";
import { AdminTableScrollContainer } from "./AdminTableScrollContainer";
import { AdminPagination } from "./AdminPagination";
import { usePagination } from "@/hooks/use-pagination";
import { StatusStepper } from "@/components/orders/StatusStepper";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import {
  doesOrderNeedPaymentVerification,
  getAdminStatusLabel,
  isOrderPastPaymentWithoutSettlement,
} from "./types";
import { AdminStatusBadge, AdminStatusTabs } from "./AdminTablePrimitives";

interface AdminOrdersTabProps {
  ordersList: any[];
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
  setQuotationsList: React.Dispatch<React.SetStateAction<any[]>>;
  setOrderThreads: React.Dispatch<React.SetStateAction<any[]>>;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  onOpenPaymentVerify: (order: any) => void;
  onOpenOrderChat: (orderId: string) => void;
  focusOrderId?: string | null;
  onFocusOrderHandled?: () => void;
  onReload: () => Promise<void>;
  loading?: boolean;
}

type OrderTabId =
  | "all"
  | "active"
  | "Agreement and Purchase Order"
  | "Pre-Production"
  | "Payment"
  | "Mass Production"
  | "Delivery"
  | "Completion"
  | "Archive"
  | "Cancelled";

const ORDER_STATUS_TABS: { id: OrderTabId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "Agreement and Purchase Order", label: getAdminStatusLabel("Agreement and Purchase Order") },
  { id: "Pre-Production", label: getAdminStatusLabel("Pre-Production") },
  { id: "Payment", label: getAdminStatusLabel("Payment") },
  { id: "Mass Production", label: getAdminStatusLabel("Mass Production") },
  { id: "Delivery", label: getAdminStatusLabel("Delivery") },
  { id: "Completion", label: getAdminStatusLabel("Completion") },
  { id: "Archive", label: getAdminStatusLabel("Archive") },
  { id: "Cancelled", label: getAdminStatusLabel("Cancelled") },
];

const ORDER_TAB_ID_SET = new Set<string>(ORDER_STATUS_TABS.map((t) => t.id));

function isActiveOrderStatus(status: string | null | undefined): boolean {
  return status !== "Completion" && status !== "Archive" && status !== "Cancelled";
}

function formatPaymentMode(order: any): string {
  const rawPaymentMethod =
    order.paymentArrangement?.method ||
    (order.payments && order.payments.length > 0 ? order.payments[0].method : null);
  if (rawPaymentMethod === "Bank Transfer (BPI)") return "BPI";
  if (rawPaymentMethod === "Cash on Delivery") return "COD";
  if (rawPaymentMethod === "GCash") return "GCash";
  return rawPaymentMethod || "—";
}

export function AdminOrdersTab({
  ordersList,
  setOrdersList,
  setQuotationsList,
  setOrderThreads,
  statusFilter: orderStatusFilter,
  onStatusFilterChange: setOrderStatusFilter,
  onOpenPaymentVerify,
  onOpenOrderChat,
  focusOrderId,
  onFocusOrderHandled,
  onReload,
  loading = false,
}: AdminOrdersTabProps) {
  const [orderSearch, setOrderSearch] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!focusOrderId) return;
    setOrderSearch(focusOrderId);
    setExpandedOrderId(focusOrderId);
    onFocusOrderHandled?.();
  }, [focusOrderId, onFocusOrderHandled]);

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
  const statusSubmittingRef = useRef(false);
  const [removingReviewOrderId, setRemovingReviewOrderId] = useState<string | null>(null);
  const [removingReviewPhotoUrl, setRemovingReviewPhotoUrl] = useState<string | null>(null);
  const [archivingOrderId, setArchivingOrderId] = useState<string | null>(null);
  const [confirmDeleteArchivedOrderId, setConfirmDeleteArchivedOrderId] = useState<string | null>(
    null
  );
  const [deletingArchivedOrder, setDeletingArchivedOrder] = useState(false);
  const [poActionLoadingId, setPoActionLoadingId] = useState<string | null>(null);
  const [deliveryDateLoadingId, setDeliveryDateLoadingId] = useState<string | null>(null);
  const [deliveryDateDrafts, setDeliveryDateDrafts] = useState<Record<string, string>>({});
  const [orderStatusForm, setOrderStatusForm] = useState<OrderStatusFormState>({
    status: "Mass Production",
    notes: "",
    trackingNumber: "",
    carrier: "",
    estimatedDelivery: "",
    attachments: [],
  });

  const appendChatMessageToOrderThreads = (
    orderId: string,
    nextStatus: string | undefined,
    chatMessage: any
  ) => {
    if (!chatMessage?.id) return;
    setOrderThreads((prev) => {
      let found = false;
      const updated = prev.map((t) => {
        if (t.id !== orderId) return t;
        found = true;
        const existing = Array.isArray(t.messages) ? t.messages : [];
        if (existing.some((m: any) => m.id === chatMessage.id)) {
          return nextStatus ? { ...t, status: nextStatus } : t;
        }
        return {
          ...t,
          ...(nextStatus ? { status: nextStatus } : {}),
          messages: [...existing, chatMessage],
          lastActivityAt: chatMessage.createdAt,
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
      entityId: orderId,
      message: chatMessage,
    });
  };

  const showNotificationRetryToast = (retryPayload: {
    orderId: string;
    body: string;
    attachments?: any[];
  }) => {
    toast.warning("Stage updated, but the customer notification failed", {
      action: {
        label: "Retry",
        onClick: async () => {
          const retryRes = await retryOrderNotificationAction(retryPayload);
          if (retryRes.success && retryRes.chatMessage) {
            appendChatMessageToOrderThreads(
              retryPayload.orderId,
              undefined,
              retryRes.chatMessage
            );
            toast.success("Customer notification sent.");
          } else {
            toast.error(retryRes.error || "Failed to send customer notification.");
          }
        },
      },
    });
  };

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
        const declinedQuotation = (res as any).declinedQuotation;
        const chatMessage = (res as any).chatMessage;
        const notificationFailed = Boolean((res as any).notificationFailed);
        const retryPayload = (res as any).notificationRetryPayload;

        if (notificationFailed && retryPayload) {
          showNotificationRetryToast(retryPayload);
        } else {
          toast.success(
            decision === "approve"
              ? options?.verifyUpfrontPayment
                ? `Order ${orderId} approved and payment verified!`
                : `Order ${orderId} approved!`
              : `Order ${orderId} rejected and cancelled.`
          );
        }

        if (chatMessage) {
          appendChatMessageToOrderThreads(
            orderId,
            decision === "reject" ? "Cancelled" : undefined,
            chatMessage
          );
        }

        if (decision === "reject") {
          const nowIso = new Date().toISOString();
          setOrdersList((prev) =>
            prev.map((o) =>
              o.id === orderId
                ? {
                    ...o,
                    status: "Cancelled",
                    history: [
                      ...(Array.isArray(o.history) ? o.history : []),
                      {
                        status: "Cancelled",
                        note:
                          (options?.useModalForm && reviewForm.note.trim()) ||
                          "Order rejected during admin review.",
                        createdAt: nowIso,
                      },
                    ],
                  }
                : o
            )
          );
          if (declinedQuotation) {
            setQuotationsList((prev) =>
              prev.map((q) =>
                q.id === declinedQuotation.id
                  ? { ...q, ...declinedQuotation, status: "Declined" }
                  : q
              )
            );
            broadcastClientRealtime({
              type: "entity_updated",
              domain: "quotation",
              entityId: declinedQuotation.id,
              action: "quotation_declined",
            });
          }
        }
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

  const handleOpenOrderDialog = (order: any) => {
    if (order?.status === "Archive") {
      toast.info("Restore this order first to edit it");
      return;
    }
    if (order?.status === "Completion") {
      return;
    }
    setActiveOrderDialog(order);
    setOrderStatusForm({
      status: order.status || "Mass Production",
      notes: "",
      trackingNumber: order.trackingNumber || "",
      carrier: order.carrier || "",
      estimatedDelivery: order.estimatedDelivery || "",
      attachments: [],
    });
  };

  const handleArchiveOrder = async (orderId: string) => {
    setArchivingOrderId(orderId);
    try {
      const res = await archiveOrderAction(orderId);
      if (res.success) {
        toast.success(`Order ${orderId} archived.`);
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: "Archive",
                  history: res.historyEntry
                    ? [res.historyEntry, ...(Array.isArray(o.history) ? o.history : [])]
                    : o.history,
                }
              : o
          )
        );
        setQuotationsList((prev) =>
          prev.map((q) =>
            q.orderId === orderId || q.id === orderId
              ? {
                  ...q,
                  orderId,
                  orderStatus: "Archive",
                  orderCompletedAt: q.orderCompletedAt || res.historyEntry?.createdAt || new Date().toISOString(),
                }
              : q
          )
        );
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: orderId,
          action: "order_archived",
        });
      } else {
        toast.error(res.error || "Failed to archive order.");
      }
    } finally {
      setArchivingOrderId(null);
    }
  };

  const handleRestoreOrder = async (orderId: string) => {
    setArchivingOrderId(orderId);
    try {
      const res = await restoreOrderAction(orderId);
      if (res.success && res.restoredStatus) {
        toast.success(`Order ${orderId} restored to ${res.restoredStatus}.`);
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: res.restoredStatus,
                  history: res.historyEntry
                    ? [res.historyEntry, ...(Array.isArray(o.history) ? o.history : [])]
                    : o.history,
                }
              : o
          )
        );
        setQuotationsList((prev) =>
          prev.map((q) =>
            q.orderId === orderId || q.id === orderId
              ? {
                  ...q,
                  orderId,
                  orderStatus: res.restoredStatus,
                  orderCompletedAt:
                    res.restoredStatus === "Completion" ? q.orderCompletedAt : null,
                }
              : q
          )
        );
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: orderId,
          action: "order_restored",
        });
      } else {
        toast.error(res.error || "Failed to restore order.");
      }
    } finally {
      setArchivingOrderId(null);
    }
  };

  const handlePermanentDeleteArchivedOrder = async (orderId: string) => {
    setDeletingArchivedOrder(true);
    try {
      const res = await permanentlyDeleteArchivedOrderAction(orderId);
      if (res.success) {
        toast.success(`Archived order ${orderId} permanently deleted.`);
        setOrdersList((prev) => prev.filter((o) => o.id !== orderId));
        if (expandedOrderId === orderId) setExpandedOrderId(null);
      } else {
        toast.error(res.error || "Failed to permanently delete order.");
      }
    } finally {
      setDeletingArchivedOrder(false);
      setConfirmDeleteArchivedOrderId(null);
    }
  };

  const handleIssuePoFile = async (orderId: string, file: File) => {
    setPoActionLoadingId(orderId);
    try {
      const up = await uploadFileToCloudinary(file, "purchase_order", {
        kind: "order",
        entityId: orderId,
      });
      if (!up.success || !up.url) {
        toast.error(up.error || "Failed to upload Purchase Order.");
        return;
      }
      const res = await issueOrderPoAction({
        orderId,
        url: up.url,
        publicId: up.publicId,
        fileName: up.fileName || file.name,
      });
      if (res.success) {
        toast.success(`Issued PO for ${orderId}.`);
        await onReload();
      } else {
        toast.error(res.error || "Failed to issue Purchase Order.");
      }
    } finally {
      setPoActionLoadingId(null);
    }
  };

  const handleReviewPo = async (
    orderId: string,
    documentId: string,
    decision: "approve" | "decline"
  ) => {
    let reason: string | undefined;
    if (decision === "decline") {
      const entered = window.prompt(
        "Reason for declining this PO / signature (shown to customer):",
        "Signature unclear or invalid document. Please re-sign or upload a valid Purchase Order."
      );
      if (entered === null) return;
      reason = entered;
    }

    setPoActionLoadingId(documentId);
    try {
      const res = await reviewOrderPoAction({
        orderId,
        documentId,
        decision,
        reason,
      });
      if (res.success) {
        toast.success(
          decision === "approve"
            ? `PO approved for ${orderId}.`
            : `PO declined for ${orderId}. Customer notified to re-submit.`
        );
        await onReload();
      } else {
        toast.error(res.error || "Failed to review Purchase Order.");
      }
    } finally {
      setPoActionLoadingId(null);
    }
  };

  const handleReviewDeliveryDate = async (
    orderId: string,
    decision: "approve" | "decline" | "change",
    newDate?: string
  ) => {
    let reason: string | undefined;
    if (decision === "decline") {
      const entered = window.prompt(
        "Reason for declining the customer's proposed delivery date:",
        "Requested delivery date is too soon for production lead time."
      );
      if (entered === null) return;
      reason = entered;
    } else if (decision === "change") {
      if (!newDate) {
        toast.error("Please select a new delivery date first.");
        return;
      }
      const entered = window.prompt(
        "Optional note for the new delivery date (shown to customer):",
        ""
      );
      if (entered === null) return;
      reason = entered;
    }

    setDeliveryDateLoadingId(orderId);
    try {
      const res = await reviewOrderDeliveryDateAction({
        orderId,
        decision,
        newDate,
        reason,
      });
      if (res.success) {
        toast.success(
          decision === "approve"
            ? `Proposed delivery date approved for ${orderId}.`
            : decision === "decline"
            ? `Proposed delivery date declined for ${orderId}.`
            : `Delivery date updated for ${orderId}.`
        );
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  estimatedDelivery: res.estimatedDelivery,
                  history: res.historyEntry
                    ? [res.historyEntry, ...(Array.isArray(o.history) ? o.history : [])]
                    : o.history,
                }
              : o
          )
        );
      } else {
        toast.error(res.error || "Failed to update delivery date.");
      }
    } finally {
      setDeliveryDateLoadingId(null);
    }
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

  const handleRemoveReviewPhoto = async (orderId: string, photo: ChatAttachment) => {
    if (
      !confirm(
        `Remove this customer review photo from order ${orderId}? It will be permanently deleted from storage.`
      )
    ) {
      return;
    }

    setRemovingReviewPhotoUrl(photo.url);
    try {
      const res = await removeOrderReviewPhotoAction(orderId, photo.url);
      if (res.success) {
        toast.success(`Review photo removed from ${orderId}.`);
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
        toast.error(res.error || "Failed to remove review photo.");
      }
    } finally {
      setRemovingReviewPhotoUrl(null);
    }
  };

  const handleSaveOrderStatus = async () => {
    if (!activeOrderDialog || statusSubmitting || statusSubmittingRef.current) return;
    statusSubmittingRef.current = true;
    setStatusSubmitting(true);
    try {
      const targetOrderId = activeOrderDialog.id;
      const customNote = orderStatusForm.notes.trim();
      const carrier = orderStatusForm.carrier.trim();
      const trackingNumber = orderStatusForm.trackingNumber.trim();
      const estimatedDelivery = orderStatusForm.estimatedDelivery.trim();
      const attachments = orderStatusForm.attachments || [];

      const res = await updateOrderStatusAction({
        orderId: targetOrderId,
        status: orderStatusForm.status as any,
        note: customNote,
        customNote,
        carrier,
        trackingNumber,
        estimatedDelivery,
        attachments,
      });

      if (res.success) {
        const declinedQuotation = (res as any).declinedQuotation;
        const chatMessage = (res as any).chatMessage;
        const notificationFailed = Boolean((res as any).notificationFailed);
        const retryPayload = (res as any).notificationRetryPayload;
        const serverHistoryEntry = (res as any).historyEntry;

        if (notificationFailed && retryPayload) {
          showNotificationRetryToast(retryPayload);
        } else {
          toast.success(
            `Order ${targetOrderId} status updated to ${getAdminStatusLabel(orderStatusForm.status)}!`
          );
        }

        const newEntry = serverHistoryEntry || {
          status: orderStatusForm.status,
          note: customNote || `Order stage updated to ${orderStatusForm.status}.`,
          createdAt: new Date().toISOString(),
          ...(attachments.length > 0 ? { attachments } : {}),
        };

        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === targetOrderId
              ? {
                  ...o,
                  status: orderStatusForm.status,
                  trackingNumber,
                  carrier,
                  estimatedDelivery: estimatedDelivery || null,
                  history: [...(Array.isArray(o.history) ? o.history : []), newEntry],
                }
              : o
          )
        );
        setQuotationsList((prev) =>
          prev.map((q) =>
            q.orderId === targetOrderId || q.id === targetOrderId || q.id === activeOrderDialog?.quotationId
              ? {
                  ...q,
                  orderId: targetOrderId,
                  orderStatus: orderStatusForm.status,
                  orderCompletedAt:
                    orderStatusForm.status === "Completion" || orderStatusForm.status === "Archive"
                      ? q.orderCompletedAt || newEntry.createdAt
                      : null,
                }
              : q
          )
        );
        if (declinedQuotation) {
          setQuotationsList((prev) =>
            prev.map((q) =>
              q.id === declinedQuotation.id
                ? { ...q, ...declinedQuotation, status: "Declined" }
                : q
            )
          );
          broadcastClientRealtime({
            type: "entity_updated",
            domain: "quotation",
            entityId: declinedQuotation.id,
            action: "quotation_declined",
          });
        }
        if (chatMessage) {
          appendChatMessageToOrderThreads(targetOrderId, orderStatusForm.status, chatMessage);
        } else {
          setOrderThreads((prev) =>
            prev.map((t) =>
              t.id === targetOrderId ? { ...t, status: orderStatusForm.status } : t
            )
          );
        }
        setActiveOrderDialog(null);
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: targetOrderId,
          action: "status_updated",
        });
        void onReload();
      } else {
        toast.error(res.error || "Failed to update order status");
      }
    } finally {
      statusSubmittingRef.current = false;
      setStatusSubmitting(false);
    }
  };

  const tabCounts = useMemo(() => {
    const counts: Record<OrderTabId, number> = {
      all: 0,
      active: 0,
      "Agreement and Purchase Order": 0,
      "Pre-Production": 0,
      Payment: 0,
      "Mass Production": 0,
      Delivery: 0,
      Completion: 0,
      Archive: 0,
      Cancelled: 0,
    };

    for (const o of ordersList) {
      const status: string = typeof o.status === "string" ? o.status : "";
      if (status !== "Archive") {
        counts.all += 1;
      }
      if (isActiveOrderStatus(status)) {
        counts.active += 1;
      }
      if (
        status === "Agreement and Purchase Order" ||
        status === "Pre-Production" ||
        status === "Payment" ||
        status === "Mass Production" ||
        status === "Delivery" ||
        status === "Completion" ||
        status === "Archive" ||
        status === "Cancelled"
      ) {
        counts[status] += 1;
      }
    }

    return counts;
  }, [ordersList]);

  const filteredOrders = useMemo(() => {
    const query = orderSearch.trim().toLowerCase();
    return ordersList.filter((o) => {
      const matchesStatus =
        orderStatusFilter === "all"
          ? o.status !== "Archive"
          : orderStatusFilter === "active"
          ? isActiveOrderStatus(o.status)
          : o.status === orderStatusFilter;
      if (!matchesStatus) return false;
      if (!query) return true;

      return (
        o.id?.toLowerCase().includes(query) ||
        o.customerName?.toLowerCase().includes(query) ||
        o.company?.toLowerCase().includes(query) ||
        o.email?.toLowerCase().includes(query)
      );
    });
  }, [ordersList, orderSearch, orderStatusFilter]);

  // Pages are cut from the full filtered list. Changing the search text or status tab
  // returns to page 1. If an order leaves the current filter (approved, archived, ...)
  // and the page empties, the view moves to the last page that still has orders.
  const pagination = usePagination(filteredOrders, {
    resetKey: `${orderStatusFilter}|${orderSearch.trim().toLowerCase()}`,
  });

  const hasCustomStatusFilter =
    orderStatusFilter !== "all" && !ORDER_TAB_ID_SET.has(orderStatusFilter);

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">
            Orders &amp; Timeline Tracker
          </h1>
          <p className="text-sm text-neutral-500">
            Track 10-stage order journey, verify payments, and manage deliveries &amp; archives.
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

      {/* Search Bar & Horizontal Status Tabs */}
      <div className="space-y-3">
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by order ID, customer name, company..."
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
        </div>

        <AdminStatusTabs
          tabs={ORDER_STATUS_TABS.map((tab) => ({
            id: tab.id,
            label: tab.label,
            count: tabCounts[tab.id],
          }))}
          activeTab={hasCustomStatusFilter ? "" : orderStatusFilter}
          onSelect={(tabId) => setOrderStatusFilter(tabId)}
          ariaLabel="Filter orders by status"
        />

        {hasCustomStatusFilter && (
          <div className="flex items-center gap-2 text-xs text-neutral-600">
            <span>Filtered by status:</span>
            <AdminStatusBadge status={orderStatusFilter} compact />
            <button
              type="button"
              onClick={() => setOrderStatusFilter("all")}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-neutral-900 underline"
            >
              <X className="w-3 h-3" /> Clear
            </button>
          </div>
        )}
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-sm border border-neutral-200 shadow-sm overflow-hidden">
        <AdminTableScrollContainer ariaLabel="Scroll orders table horizontally">
          <table className="w-full min-w-[980px] table-auto text-left text-xs border-collapse">
            <thead className="bg-neutral-50 text-[11px] uppercase tracking-wider text-neutral-500 font-semibold border-b border-neutral-200">
              <tr>
                <th className="px-3 py-3 whitespace-nowrap w-[124px] xl:w-[144px]">Order</th>
                <th className="px-3 py-3 whitespace-nowrap w-full">Customer</th>
                <th className="px-3 py-3 text-right whitespace-nowrap w-[108px] xl:w-[120px]">
                  Total
                </th>
                <th className="px-3 py-3 whitespace-nowrap w-[148px] xl:w-[168px]">Status</th>
                <th className="bg-neutral-50 px-3 py-3 text-left whitespace-nowrap w-px border-l border-neutral-100">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading && ordersList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-neutral-400">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading orders...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-neutral-400">
                    No orders in this category
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((o) => {
                  const isAgreementStage = o.status === "Agreement and Purchase Order";
                  const isCompletion = o.status === "Completion";
                  const isArchived = o.status === "Archive";
                  const showUpdateStatus = !isCompletion && !isArchived;
                  const canArchive = isCompletion || o.status === "Cancelled";
                  const needsPaymentVerification = doesOrderNeedPaymentVerification(o);
                  const needsPaymentWarning = isOrderPastPaymentWithoutSettlement(o);
                  const showVerifyPayment =
                    !isAgreementStage &&
                    !isArchived &&
                    o.status !== "Cancelled" &&
                    (isCompletion ? needsPaymentWarning : needsPaymentVerification);
                  const totalConfirmed = (o.payments || [])
                    .filter((p: any) => p.status === "Confirmed")
                    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
                  const paymentMode = formatPaymentMode(o);
                  const primaryCustomer = o.customerName?.trim() || o.email || "—";
                  const isExpanded = expandedOrderId === o.id;
                  const timelineEntries = Array.isArray(o.history) ? o.history : [];
                  const timelineCount = timelineEntries.length;
                  const poDocs = (o.documents || []).filter((d: any) => d.type === "po");

                  const fullTimelineLabel = isExpanded
                    ? "Hide"
                    : timelineCount > 0
                    ? `Timeline (${timelineCount})`
                    : "Timeline";
                  const shortTimelineLabel = isExpanded
                    ? "Hide"
                    : timelineCount > 0
                    ? `Log (${timelineCount})`
                    : "Log";

                  return (
                    <React.Fragment key={o.id}>
                      <tr className="group hover:bg-neutral-50 transition-colors">
                        {/* ORDER */}
                        <td className="px-3 py-3 align-middle whitespace-nowrap">
                          <div className="font-mono font-semibold text-neutral-900 leading-snug">
                            {o.id}
                          </div>
                          <div
                            className="text-[11px] text-neutral-400 leading-snug mt-0.5"
                            title={formatDate(o.createdAt)}
                          >
                            {formatRelativeDate(o.createdAt)}
                          </div>
                        </td>

                        {/* CUSTOMER */}
                        <td className="px-3 py-3 align-middle">
                          <div className="max-w-[140px] xl:max-w-[220px] 2xl:max-w-[300px]">
                            <div
                              className="font-semibold text-neutral-900 leading-snug truncate"
                              title={primaryCustomer}
                            >
                              {primaryCustomer}
                            </div>
                            {o.company ? (
                              <div
                                className="text-[11px] text-neutral-500 leading-snug truncate mt-0.5"
                                title={o.company}
                              >
                                {o.company}
                              </div>
                            ) : null}
                          </div>
                        </td>

                        {/* TOTAL */}
                        <td className="px-3 py-3 align-middle text-right whitespace-nowrap">
                          <div className="font-semibold text-neutral-900 tabular-nums leading-snug">
                            {formatPHP(o.grandTotal)}
                          </div>
                          <div className="text-[11px] text-neutral-400 leading-snug mt-0.5">
                            {paymentMode}
                          </div>
                        </td>

                        {/* STATUS */}
                        <td className="px-3 py-3 align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-2 flex-wrap">
                            <AdminStatusBadge status={o.status} />
                            {needsPaymentWarning && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300"
                                title="Order progressed past Stage 6 (Payment) with unsettled payment"
                              >
                                <AlertTriangle className="w-3 h-3" />
                                Needs payment
                              </span>
                            )}
                            {o.customerReview?.rating ? (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 tabular-nums whitespace-nowrap"
                                title={`Customer rating: ${o.customerReview.rating}/5${
                                  Array.isArray(o.customerReview.photos) &&
                                  o.customerReview.photos.length > 0
                                    ? ` · ${o.customerReview.photos.length} photo${
                                        o.customerReview.photos.length === 1 ? "" : "s"
                                      }`
                                    : ""
                                }`}
                              >
                                <span>★ {o.customerReview.rating}</span>
                                {Array.isArray(o.customerReview.photos) &&
                                  o.customerReview.photos.length > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-neutral-400">
                                      <Camera className="w-3 h-3" />
                                      {o.customerReview.photos.length}
                                    </span>
                                  )}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        {/* ACTIONS (left-anchored inline buttons) */}
                        <td className="bg-white group-hover:bg-neutral-50 transition-colors px-3 py-3 text-left whitespace-nowrap align-middle border-l border-neutral-100">
                          <div className="inline-flex items-center justify-start gap-2 flex-nowrap">
                            {/* 1. Timeline (n) — always first at the same x position */}
                            <button
                              type="button"
                              onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                              className={`h-9 px-2.5 xl:px-3 min-w-[112px] lg:min-w-[82px] xl:min-w-[116px] inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-sm border transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-neutral-900/20 ${
                                isExpanded
                                  ? "border-neutral-900 text-neutral-900 bg-neutral-100"
                                  : "border-neutral-300 text-neutral-700 bg-white hover:bg-neutral-50 hover:border-neutral-400 hover:text-neutral-900"
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span className="inline lg:hidden xl:inline">{fullTimelineLabel}</span>
                              <span className="hidden lg:inline xl:hidden">
                                {shortTimelineLabel}
                              </span>
                            </button>

                            {/* 2. Update Status — hidden for Completion and Archive */}
                            {showUpdateStatus && (
                              <button
                                type="button"
                                onClick={() => handleOpenOrderDialog(o)}
                                className="h-9 px-2.5 xl:px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-sm shadow-sm transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-neutral-900/30"
                              >
                                <RefreshCw className="w-3.5 h-3.5 shrink-0 hidden lg:inline-block xl:hidden" />
                                <span className="inline lg:hidden xl:inline">Update Status</span>
                                <span className="hidden lg:inline xl:hidden">Status</span>
                              </button>
                            )}

                            {/* 3+. Status-specific actions */}
                            {isAgreementStage ? (
                              <>
                                <button
                                  type="button"
                                  disabled={reviewSubmitting}
                                  onClick={() => handleOpenReviewModal(o)}
                                  className="h-9 px-2.5 xl:px-3 inline-flex items-center justify-center text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-sm shadow-sm transition-colors whitespace-nowrap disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={reviewSubmitting || rejectingOrderId === o.id}
                                  onClick={() => void handleReviewOrder(o.id, "reject")}
                                  className="h-9 px-2.5 xl:px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-50 hover:border-red-400 rounded-sm transition-colors whitespace-nowrap disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-red-500/25"
                                >
                                  {rejectingOrderId === o.id && (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  )}
                                  <span>{rejectingOrderId === o.id ? "..." : "Reject"}</span>
                                </button>
                              </>
                            ) : showVerifyPayment ? (
                              <button
                                type="button"
                                onClick={() => onOpenPaymentVerify(o)}
                                className="h-9 px-2.5 xl:px-3 inline-flex items-center justify-center text-xs font-semibold text-white bg-accent hover:bg-accent/90 rounded-sm shadow-sm transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-accent/30"
                              >
                                Verify Payment
                              </button>
                            ) : null}

                            {canArchive && (
                              <button
                                type="button"
                                disabled={archivingOrderId === o.id}
                                onClick={() => void handleArchiveOrder(o.id)}
                                title="Move order to Stage 10 (Archive)"
                                className="h-9 px-2.5 inline-flex items-center justify-center gap-1 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-sm transition-colors whitespace-nowrap disabled:opacity-50"
                              >
                                <Archive className="w-3.5 h-3.5 shrink-0" />
                                <span>Archive</span>
                              </button>
                            )}

                            {isArchived && (
                              <>
                                <button
                                  type="button"
                                  disabled={archivingOrderId === o.id}
                                  onClick={() => void handleRestoreOrder(o.id)}
                                  title="Restore order from Archive"
                                  className="h-9 px-2.5 inline-flex items-center justify-center gap-1 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-100 rounded-sm transition-colors whitespace-nowrap disabled:opacity-50"
                                >
                                  <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
                                  <span>Restore</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingArchivedOrder}
                                  onClick={() => setConfirmDeleteArchivedOrderId(o.id)}
                                  title="Permanently delete archived order record"
                                  className="h-9 px-2.5 inline-flex items-center justify-center gap-1 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-50 rounded-sm transition-colors whitespace-nowrap disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Timeline & Details Drawer */}
                      {isExpanded && (
                        <tr className="bg-neutral-50/70">
                          <td colSpan={5} className="px-5 py-4 space-y-4">
                            <div className="rounded-lg border border-neutral-200 bg-white px-4 py-2 overflow-hidden">
                              <StatusStepper
                                currentStatus={o.status}
                                entityKind="order"
                                needsPayment={needsPaymentWarning}
                                compact
                              />
                            </div>
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                              <div className="lg:col-span-6 space-y-2.5">
                                <h4 className="font-bold text-neutral-900 text-xs uppercase tracking-wider">
                                  Order Timeline ({timelineEntries.length})
                                </h4>
                                {timelineEntries.length === 0 ? (
                                  <p className="text-xs text-neutral-400">
                                    No timeline updates recorded yet.
                                  </p>
                                ) : (
                                  <div className="space-y-3 pl-4 border-l-2 border-neutral-900 ml-1">
                                    {timelineEntries.map((h: any, idx: number) => (
                                      <div key={idx} className="relative">
                                        <span className="w-2.5 h-2.5 rounded-full bg-neutral-900 absolute -left-[21px] top-1 border-2 border-white" />
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="font-bold text-neutral-900">
                                            {getAdminStatusLabel(h.status)}
                                          </span>
                                          <span className="text-[10px] text-neutral-400">
                                            {formatDate(h.createdAt)}
                                          </span>
                                        </div>
                                        <p className="text-neutral-600 text-xs whitespace-pre-line">
                                          {h.note}
                                        </p>
                                        {Array.isArray(h.attachments) &&
                                          h.attachments.length > 0 && (
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                              {h.attachments.map((att: any, attIdx: number) => (
                                                <a
                                                  key={`${att.url}-${attIdx}`}
                                                  href={att.url}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  title={att.fileName || `Stage photo ${attIdx + 1}`}
                                                  className="block w-14 h-14 rounded-md overflow-hidden border border-neutral-200 bg-white hover:ring-2 hover:ring-neutral-900 transition"
                                                >
                                                  <img
                                                    src={att.url}
                                                    alt={att.fileName || `Stage photo ${attIdx + 1}`}
                                                    className="w-full h-full object-cover"
                                                  />
                                                </a>
                                              ))}
                                            </div>
                                          )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="lg:col-span-6 space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <h4 className="font-bold text-neutral-900 text-xs uppercase tracking-wider">
                                    Items &amp; Delivery
                                  </h4>
                                  <button
                                    type="button"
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
                                        <span className="font-semibold tabular-nums">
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
                                      {Array.isArray(o.customerReview.photos) &&
                                        o.customerReview.photos.length > 0 && (
                                          <ReviewPhotoGallery
                                            photos={o.customerReview.photos}
                                            size="sm"
                                            removable
                                            removingUrl={removingReviewPhotoUrl}
                                            onRemovePhoto={(photo) =>
                                              handleRemoveReviewPhoto(o.id, photo)
                                            }
                                            className="pt-1"
                                          />
                                        )}
                                    </div>
                                  )}

                                  <div className="pt-2 text-[11px] text-neutral-500">
                                    Ship to: {o.shippingStreet}, {o.shippingCity}, {o.shippingRegion}{" "}
                                    {o.shippingPostalCode}
                                  </div>

                                  {/* Proposed / Expected Delivery Date — Admin Authority Controls */}
                                  <div className="pt-2 border-t border-neutral-100 space-y-2">
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                      <span className="font-semibold text-neutral-800">
                                        Expected Delivery Date:
                                      </span>
                                      <span className="font-bold text-neutral-900">
                                        {o.estimatedDelivery
                                          ? formatDate(o.estimatedDelivery)
                                          : "Not set / Declined"}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                      <input
                                        type="date"
                                        value={
                                          deliveryDateDrafts[o.id] ?? o.estimatedDelivery ?? ""
                                        }
                                        onChange={(e) =>
                                          setDeliveryDateDrafts((prev) => ({
                                            ...prev,
                                            [o.id]: e.target.value,
                                          }))
                                        }
                                        className="px-2 py-1 border border-neutral-300 rounded text-[11px] bg-white"
                                      />
                                      {o.estimatedDelivery && (
                                        <button
                                          type="button"
                                          disabled={deliveryDateLoadingId === o.id}
                                          onClick={() =>
                                            void handleReviewDeliveryDate(o.id, "approve")
                                          }
                                          className="px-2 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
                                        >
                                          Approve Date
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={deliveryDateLoadingId === o.id}
                                        onClick={() =>
                                          void handleReviewDeliveryDate(
                                            o.id,
                                            "change",
                                            deliveryDateDrafts[o.id] ?? o.estimatedDelivery ?? ""
                                          )
                                        }
                                        className="px-2 py-1 rounded bg-neutral-900 text-white font-semibold hover:bg-neutral-800 disabled:opacity-50"
                                      >
                                        Change Date
                                      </button>
                                      {o.estimatedDelivery && (
                                        <button
                                          type="button"
                                          disabled={deliveryDateLoadingId === o.id}
                                          onClick={() =>
                                            void handleReviewDeliveryDate(o.id, "decline")
                                          }
                                          className="px-2 py-1 rounded bg-white border border-red-300 text-red-700 font-semibold hover:bg-red-50 disabled:opacity-50"
                                        >
                                          Decline Date
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="pt-2 border-t border-neutral-100 space-y-2">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span className="text-[11px] font-semibold text-neutral-800">
                                        Purchase Order (PO) &amp; Signatures:
                                      </span>
                                      <div className="inline-flex items-center gap-3">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            try {
                                              const pdfBytes = await generatePurchaseOrderPdfBytes({
                                                order: o,
                                              });
                                              const blob = new Blob(
                                                [pdfBytes as unknown as BlobPart],
                                                { type: "application/pdf" }
                                              );
                                              const url = URL.createObjectURL(blob);
                                              const a = document.createElement("a");
                                              a.href = url;
                                              a.download = `PO-${o.id}.pdf`;
                                              a.click();
                                              setTimeout(() => URL.revokeObjectURL(url), 1000);
                                            } catch {
                                              toast.error("Failed to generate PO PDF.");
                                            }
                                          }}
                                          className="text-[11px] font-semibold text-neutral-700 hover:text-neutral-900 underline"
                                        >
                                          Download PO PDF
                                        </button>
                                        <label className="text-[11px] font-semibold text-primary hover:underline cursor-pointer">
                                          <input
                                            type="file"
                                            accept="application/pdf,image/png,image/jpeg,image/webp"
                                            className="hidden"
                                            disabled={poActionLoadingId === o.id}
                                            onChange={(e) => {
                                              const f = e.target.files?.[0];
                                              if (f) void handleIssuePoFile(o.id, f);
                                              e.target.value = "";
                                            }}
                                          />
                                          {poActionLoadingId === o.id ? "Uploading..." : "+ Issue Custom PO"}
                                        </label>
                                      </div>
                                    </div>

                                    {poDocs.length === 0 ? (
                                      <p className="text-[11px] text-neutral-400">
                                        Built-in PO is available to customer. No signature submitted yet.
                                      </p>
                                    ) : (
                                      <div className="space-y-1.5">
                                        {poDocs.map((doc: any) => {
                                          const isIssued = Boolean(doc.title?.startsWith("Issued PO"));
                                          return (
                                            <div
                                              key={doc.id}
                                              className="p-2 rounded border border-neutral-200 bg-neutral-50/70 space-y-1 text-[11px]"
                                            >
                                              <div className="flex items-center justify-between gap-2">
                                                <span className="text-neutral-700 font-medium truncate">
                                                  {doc.title}
                                                </span>
                                                <span
                                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                                    isIssued
                                                      ? "bg-neutral-200 text-neutral-700"
                                                      : doc.status === "approved"
                                                      ? "bg-emerald-100 text-emerald-800"
                                                      : doc.status === "rejected"
                                                      ? "bg-red-100 text-red-800"
                                                      : "bg-amber-100 text-amber-800"
                                                  }`}
                                                >
                                                  {isIssued
                                                    ? "Issued"
                                                    : doc.status === "approved"
                                                    ? "Approved"
                                                    : doc.status === "rejected"
                                                    ? "Declined"
                                                    : "Pending"}
                                                </span>
                                              </div>
                                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                                {doc.upload?.objectKey ? (
                                                  <a
                                                    href={doc.upload.objectKey}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="text-neutral-900 font-semibold underline"
                                                  >
                                                    View File / Signature
                                                  </a>
                                                ) : (
                                                  <span />
                                                )}
                                                {!isIssued && doc.status === "pending" && (
                                                  <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                      type="button"
                                                      disabled={poActionLoadingId === doc.id}
                                                      onClick={() =>
                                                        void handleReviewPo(o.id, doc.id, "approve")
                                                      }
                                                      className="px-2 py-0.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50"
                                                    >
                                                      Approve PO
                                                    </button>
                                                    <button
                                                      type="button"
                                                      disabled={poActionLoadingId === doc.id}
                                                      onClick={() =>
                                                        void handleReviewPo(o.id, doc.id, "decline")
                                                      }
                                                      className="px-2 py-0.5 rounded bg-white border border-red-300 text-red-700 font-semibold hover:bg-red-50 disabled:opacity-50"
                                                    >
                                                      Decline
                                                    </button>
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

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
        </AdminTableScrollContainer>
        <AdminPagination pagination={pagination} noun="orders" />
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
          await executeReviewOrder(
            confirmRejectOrder.orderId,
            "reject",
            confirmRejectOrder.options
          );
          setConfirmRejectOrder(null);
        }}
      />

      <AdminConfirmModal
        open={Boolean(confirmDeleteArchivedOrderId)}
        title={`Permanently delete archived order ${confirmDeleteArchivedOrderId ?? ""}?`}
        description="This will permanently remove the order record, invoice, payments, and PO documents from the database. Aggregate dashboard KPIs are preserved, but this action cannot be undone."
        confirmLabel="Delete Permanently"
        loading={deletingArchivedOrder}
        onCancel={() => !deletingArchivedOrder && setConfirmDeleteArchivedOrderId(null)}
        onConfirm={async () => {
          if (!confirmDeleteArchivedOrderId) return;
          await handlePermanentDeleteArchivedOrder(confirmDeleteArchivedOrderId);
        }}
      />
    </div>
  );
}
