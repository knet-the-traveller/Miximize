"use client";

import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { formatPHP, formatDate } from "@/lib/utils";
import {
  replyToInquiryAction,
  retryQuotationNotificationAction,
} from "@/lib/actions/admin";
import { sendQuotationMessageAction } from "@/lib/actions/quotations";
import { sendOrderMessageAction } from "@/lib/actions/orders";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import { OrderNudgeButton } from "@/components/chat/OrderNudgeButton";
import {
  QuotationDetailModal,
  type AdminQuoteDeclinedResult,
  type AdminQuotePricedResult,
} from "@/components/quotations/QuotationDetailModal";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import type { ChatAttachment } from "@/lib/db/schema";
import { getAdminStatusLabel, type SelectedThread } from "./types";
import { AdminPagination } from "./AdminPagination";
import { usePagination } from "@/hooks/use-pagination";

interface AdminInquiriesTabProps {
  orderThreads: any[];
  quotationThreads: any[];
  setOrderThreads: React.Dispatch<React.SetStateAction<any[]>>;
  setQuotationThreads: React.Dispatch<React.SetStateAction<any[]>>;
  selectedThread: SelectedThread | null;
  setSelectedThread: React.Dispatch<React.SetStateAction<SelectedThread | null>>;
  ordersList: any[];
  setOrdersList?: React.Dispatch<React.SetStateAction<any[]>>;
  quotationsList?: any[];
  setQuotationsList?: React.Dispatch<React.SetStateAction<any[]>>;
  inquiriesList: any[];
  setInquiriesList: React.Dispatch<React.SetStateAction<any[]>>;
  loading: boolean;
  onReload: () => Promise<void>;
  onOpenPaymentVerify: (order: any) => void;
  onOpenOrderInTracker?: (orderId: string, orderStatus?: string | null) => void;
}

export function AdminInquiriesTab({
  orderThreads,
  quotationThreads,
  setOrderThreads,
  setQuotationThreads,
  selectedThread,
  setSelectedThread,
  ordersList,
  setOrdersList,
  quotationsList = [],
  setQuotationsList,
  inquiriesList,
  setInquiriesList,
  loading,
  onReload,
  onOpenPaymentVerify,
  onOpenOrderInTracker,
}: AdminInquiriesTabProps) {
  const [activeInquiryDialog, setActiveInquiryDialog] = useState<any | null>(null);
  const [inquiryReply, setInquiryReply] = useState("");
  const [openQuoteModalId, setOpenQuoteModalId] = useState<string | null>(null);

  const syncQuoteNotificationInInquiries = (params: {
    quotation: any;
    linkedOrderId?: string | null;
    orderChatMessage?: any | null;
    quotationChatMessage?: any | null;
    nextStatus?: string;
    grandTotal?: string | number;
  }) => {
    const {
      quotation,
      linkedOrderId,
      orderChatMessage,
      quotationChatMessage,
      nextStatus,
      grandTotal,
    } = params;

    if (linkedOrderId && orderChatMessage?.id) {
      setOrderThreads((prev) => {
        const updated = prev.map((t) => {
          if (t.id !== linkedOrderId) return t;
          const existing = Array.isArray(t.messages) ? t.messages : [];
          if (existing.some((m: any) => m.id === orderChatMessage.id)) return t;
          return {
            ...t,
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(grandTotal !== undefined ? { grandTotal: String(grandTotal) } : {}),
            messages: [...existing, orderChatMessage],
            lastActivityAt: orderChatMessage.createdAt,
          };
        });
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
          entityId: quotation.id,
          message: quotationChatMessage,
        });
      }
      return;
    }

    if (quotationChatMessage?.id) {
      setQuotationThreads((prev) => {
        let found = false;
        const updated = prev.map((t) => {
          if (t.id !== quotation.id) return t;
          found = true;
          const existing = Array.isArray(t.messages) ? t.messages : [];
          if (existing.some((m: any) => m.id === quotationChatMessage.id)) return t;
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
                id: quotation.id,
                customerName: quotation.customerName,
                company: quotation.company,
                email: quotation.email,
                status: nextStatus || quotation.status,
                grandTotal:
                  grandTotal !== undefined
                    ? String(grandTotal)
                    : quotation.adminGrandTotal || quotation.estimatedTotal,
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
        entityId: quotation.id,
        message: quotationChatMessage,
      });
    }
  };

  const handleAdminQuotePricedFromChat = (result: AdminQuotePricedResult) => {
    const q = result.quotation;
    setQuotationsList?.((prev) => prev.map((item) => (item.id === q.id ? { ...item, ...q } : item)));
    setOrdersList?.((prev) =>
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
    syncQuoteNotificationInInquiries({
      quotation: q,
      linkedOrderId: result.linkedOrderId,
      orderChatMessage: result.orderChatMessage,
      quotationChatMessage: result.quotationChatMessage,
      nextStatus: q.status,
      grandTotal: result.grandTotal,
    });
    if (result.notificationFailed && result.notificationRetryPayload) {
      const retryPayload = result.notificationRetryPayload;
      toast.warning("Quote sent, but the customer notification failed", {
        action: {
          label: "Retry",
          onClick: async () => {
            const retryRes = await retryQuotationNotificationAction(retryPayload);
            if (retryRes.success) {
              syncQuoteNotificationInInquiries({
                quotation: q,
                linkedOrderId: retryRes.linkedOrderId,
                orderChatMessage: retryRes.orderChatMessage,
                quotationChatMessage: retryRes.quotationChatMessage,
                nextStatus: q.status,
                grandTotal: result.grandTotal,
              });
              toast.success("Customer notification sent.");
            } else {
              toast.error(retryRes.error || "Failed to send customer notification.");
            }
          },
        },
      });
    } else {
      toast.success(`Quotation ${q.id} pricing submitted!`);
    }
    broadcastClientRealtime({
      type: "entity_updated",
      domain: "quotation",
      entityId: q.id,
      action: "quotation_priced",
    });
    void onReload();
  };

  const handleAdminQuoteDeclinedFromChat = (result: AdminQuoteDeclinedResult) => {
    const q = result.quotation;
    setQuotationsList?.((prev) => prev.map((item) => (item.id === q.id ? { ...item, ...q } : item)));
    if (result.cancelledOrders.length > 0) {
      const cancelledById = new Map(result.cancelledOrders.map((o) => [o.id, o]));
      setOrdersList?.((prev) =>
        prev.map((o) => {
          const matched = cancelledById.get(o.id);
          return matched
            ? {
                ...o,
                status: matched.status,
                history: matched.history ?? o.history,
                updatedAt: matched.updatedAt ?? o.updatedAt,
              }
            : o;
        })
      );
    }
    if (result.orderChatMessages.length > 0) {
      for (const entry of result.orderChatMessages) {
        syncQuoteNotificationInInquiries({
          quotation: q,
          linkedOrderId: entry.orderId,
          orderChatMessage: entry.message,
          quotationChatMessage: result.quotationChatMessage,
          nextStatus: "Cancelled",
        });
      }
    } else if (result.quotationChatMessage) {
      syncQuoteNotificationInInquiries({
        quotation: q,
        quotationChatMessage: result.quotationChatMessage,
        nextStatus: "Declined",
      });
    }
    if (result.notificationFailed && result.notificationRetryPayload) {
      const retryPayload = result.notificationRetryPayload;
      toast.warning("Quotation declined, but the customer notification failed", {
        action: {
          label: "Retry",
          onClick: async () => {
            const retryRes = await retryQuotationNotificationAction(retryPayload);
            if (retryRes.success) {
              syncQuoteNotificationInInquiries({
                quotation: q,
                linkedOrderId: retryRes.linkedOrderId,
                orderChatMessage: retryRes.orderChatMessage,
                quotationChatMessage: retryRes.quotationChatMessage,
                nextStatus: "Declined",
              });
              toast.success("Customer notification sent.");
            } else {
              toast.error(retryRes.error || "Failed to send customer notification.");
            }
          },
        },
      });
    } else {
      toast.success("Quotation declined.");
    }
    broadcastClientRealtime({
      type: "entity_updated",
      domain: "quotation",
      entityId: q.id,
      action: "quotation_declined",
    });
    void onReload();
  };

  const handleSendThreadMessage = async (
    kind: "order" | "quotation",
    threadId: string,
    body: string,
    attachments: ChatAttachment[]
  ): Promise<boolean> => {
    const appendMessage = (setter: React.Dispatch<React.SetStateAction<any[]>>, msg: any) => {
      setter((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          const existing = t.messages || [];
          if (existing.some((m: any) => m.id === msg.id)) return t;
          return {
            ...t,
            messages: [...existing, msg],
            lastActivityAt: msg.createdAt,
          };
        })
      );
    };

    if (kind === "order") {
      const res = await sendOrderMessageAction(threadId, body, null, attachments, "admin");
      if (res.success && res.message) {
        appendMessage(setOrderThreads, res.message);
        broadcastClientRealtime({
          type: "chat_message",
          kind: "order",
          entityId: threadId,
          message: res.message,
        });
        return true;
      }
      toast.error(res.error || "Failed to send message.");
      return false;
    }

    const res = await sendQuotationMessageAction(threadId, body, null, attachments, "admin");
    if (res.success && res.message) {
      appendMessage(setQuotationThreads, res.message);
      broadcastClientRealtime({
        type: "chat_message",
        kind: "quotation",
        entityId: threadId,
        message: res.message,
      });
      return true;
    }
    toast.error(res.error || "Failed to send message.");
    return false;
  };

  const handleReplyInquiry = async () => {
    if (!activeInquiryDialog || !inquiryReply) return;
    const res = await replyToInquiryAction(activeInquiryDialog.id, inquiryReply);
    if (res.success) {
      toast.success(`Reply sent for inquiry ${activeInquiryDialog.id}!`);
      setInquiriesList((prev) =>
        prev.map((inq) =>
          inq.id === activeInquiryDialog.id
            ? { ...inq, status: "Resolved", adminReply: inquiryReply }
            : inq
        )
      );
      setActiveInquiryDialog(null);
      setInquiryReply("");
    } else {
      toast.error(res.error || "Failed to send reply");
    }
  };

  const allThreads = useMemo(
    () =>
      [
        ...orderThreads.map((t) => ({ ...t, kind: "order" as const })),
        ...quotationThreads.map((t) => ({ ...t, kind: "quotation" as const })),
      ].sort(
        (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
      ),
    [orderThreads, quotationThreads]
  );

  const activeThread = useMemo(
    () =>
      selectedThread
        ? allThreads.find((t) => t.kind === selectedThread.kind && t.id === selectedThread.id) ||
          allThreads[0] ||
          null
        : allThreads[0] || null,
    [selectedThread, allThreads]
  );

  const linkedOrder = useMemo(
    () =>
      activeThread?.kind === "order"
        ? ordersList.find((o) => o.id === activeThread.id) || null
        : null,
    [activeThread, ordersList]
  );
  const threadPagination = usePagination(allThreads);
  const inquiryPagination = usePagination(inquiriesList);

  // When a conversation is opened from elsewhere (e.g. the Orders tab chat button) it may
  // sit on a later page. Move the list to the page that contains it.
  const activeThreadKey = activeThread ? `${activeThread.kind}:${activeThread.id}` : "";
  useEffect(() => {
    if (!activeThreadKey) return;
    const index = allThreads.findIndex((t) => `${t.kind}:${t.id}` === activeThreadKey);
    if (index >= 0) {
      threadPagination.setPage(Math.floor(index / threadPagination.pageSize) + 1);
    }
    // Only re-run when the selected conversation changes, not when the user pages manually.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThreadKey]);

  const linkedPayments = linkedOrder?.payments || [];
  const linkedPoDocs = (linkedOrder?.documents || []).filter((d: any) => d.type === "po");
  const hasPendingPayment = linkedPayments.some((p: any) => p.status === "Pending");

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">Inquiries &amp; Customer Chats</h1>
          <p className="text-sm text-neutral-500">
            Live conversations with customers on their orders and quotations, plus general inquiries.
          </p>
        </div>
        <button
          type="button"
          onClick={onReload}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 shadow-sm self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" /> {loading ? "Refreshing..." : "Refresh Chats"}
        </button>
      </div>

      {/* Customer Chats Split Inbox */}
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
        {/* Left: Conversations List */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-neutral-200 divide-y divide-neutral-100 max-h-[260px] lg:max-h-[520px] overflow-y-auto">
          <div className="p-3.5 bg-neutral-50 text-[11px] font-bold uppercase tracking-wider text-neutral-500">
            Customer Conversations ({allThreads.length})
          </div>
          {allThreads.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-400">
              No active order or quotation chats yet.
            </div>
          ) : (
            threadPagination.pageItems.map((thread) => {
              const isSelected =
                activeThread?.kind === thread.kind && activeThread?.id === thread.id;
              const lastMsg = thread.messages?.[thread.messages.length - 1];
              return (
                <button
                  key={`${thread.kind}-${thread.id}`}
                  type="button"
                  onClick={() => setSelectedThread({ kind: thread.kind, id: thread.id })}
                  className={`w-full text-left p-4 transition-colors hover:bg-neutral-50 ${
                    isSelected ? "bg-neutral-100 border-l-4 border-l-neutral-900" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-neutral-900">
                      {thread.id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-sm bg-neutral-100 text-neutral-700 font-semibold">
                      {getAdminStatusLabel(thread.status)}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-neutral-800 mt-1">
                    {thread.customerName}
                  </div>
                  <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                    {lastMsg
                      ? `${lastMsg.senderRole === "admin" ? "You: " : ""}${
                          lastMsg.body ||
                          (lastMsg.attachments?.length
                            ? `[${lastMsg.attachments.length} image${
                                lastMsg.attachments.length === 1 ? "" : "s"
                              }]`
                            : "")
                        }`
                      : thread.referenceImages?.length
                      ? `${thread.referenceImages.length} reference image${
                          thread.referenceImages.length === 1 ? "" : "s"
                        } attached`
                      : "No messages yet — click to message customer"}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-neutral-400 mt-1.5">
                    <span>{thread.kind === "order" ? "Order Chat" : "Quote Chat"}</span>
                    <span>
                      {thread.messages?.length || 0} msgs
                      {thread.referenceImages?.length
                        ? ` · ${thread.referenceImages.length} refs`
                        : ""}
                    </span>
                  </div>
                </button>
              );
            })
          )}
          <AdminPagination
            pagination={threadPagination}
            noun="conversations"
            compact
            className="sticky bottom-0 bg-white"
          />
        </div>

        {/* Right: Active Chat Thread */}
        <div className="lg:col-span-8 flex flex-col justify-between bg-neutral-50/40">
          {activeThread ? (
            <>
              <div className="p-4 bg-white border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm text-neutral-900 break-all">
                      {activeThread.id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-sm bg-white border border-neutral-900 text-neutral-900 font-semibold">
                      {getAdminStatusLabel(activeThread.status)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 break-words">
                    {activeThread.customerName} ({activeThread.email})
                    {activeThread.company ? ` • ${activeThread.company}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-xs font-bold text-neutral-900">
                    {formatPHP(activeThread.grandTotal)}
                  </div>
                  {activeThread.kind === "order" && (
                    <OrderNudgeButton
                      orderId={activeThread.id}
                      viewerRole="admin"
                      messages={activeThread.messages || []}
                      otherPartyLabel={activeThread.customerName}
                      onNudged={(created) => {
                        setOrderThreads((prev) =>
                          prev.map((t) =>
                            t.id === activeThread.id
                              ? {
                                  ...t,
                                  messages: (t.messages || []).some((m: any) => m.id === created.id)
                                    ? t.messages
                                    : [...(t.messages || []), created],
                                  lastActivityAt: created.createdAt,
                                }
                              : t
                          )
                        );
                      }}
                    />
                  )}
                </div>
              </div>

              {linkedOrder && (linkedPayments.length > 0 || linkedPoDocs.length > 0) && (
                <div className="px-4 py-3 bg-white border-b border-neutral-200 space-y-2.5">
                  {linkedPayments.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-700">
                          Payment Proof &amp; Submissions
                        </span>
                        {hasPendingPayment && linkedOrder.status !== "Archive" && (
                          <button
                            type="button"
                            onClick={() => onOpenPaymentVerify(linkedOrder)}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-neutral-900 text-white rounded hover:bg-neutral-800"
                          >
                            Review &amp; Verify Payment
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {linkedPayments.map((p: any) => (
                          <div
                            key={p.id}
                            className="flex items-center gap-3 p-2 rounded-lg border border-neutral-200 bg-neutral-50 text-xs"
                          >
                            {p.proofUpload?.objectKey &&
                              !p.proofUpload.objectKey.toLowerCase().endsWith(".pdf") && (
                                <a
                                  href={p.proofUpload.objectKey}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="shrink-0 block"
                                >
                                  <img
                                    src={p.proofUpload.objectKey}
                                    alt="Payment proof"
                                    className="w-12 h-12 object-cover rounded border border-neutral-300"
                                  />
                                </a>
                              )}
                            <div className="space-y-0.5">
                              <div className="font-semibold text-neutral-900">
                                {p.method} • {formatPHP(p.amount)}{" "}
                                <span
                                  className={`ml-1 text-[10px] px-1.5 py-0.5 rounded-sm ${
                                    p.status === "Confirmed"
                                      ? "bg-neutral-900 text-white"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {p.status}
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-500 font-mono">
                                Ref: {p.referenceNumber || "Manual"}
                              </div>
                              {p.proofUpload?.objectKey && (
                                <a
                                  href={p.proofUpload.objectKey}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] text-primary underline inline-block"
                                >
                                  Open receipt
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {linkedPoDocs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-600 pt-1">
                      <span className="font-bold text-neutral-800">PO Attached:</span>
                      {linkedPoDocs.map((doc: any) => (
                        <a
                          key={doc.id}
                          href={doc.upload?.objectKey}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-0.5 bg-neutral-100 border border-neutral-200 rounded text-neutral-900 underline"
                        >
                          {doc.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="p-4 flex-1">
                <ChatThreadPanel
                  kind={activeThread.kind}
                  entityId={activeThread.id}
                  viewerRole="admin"
                  otherPartyLabel={activeThread.customerName}
                  messages={activeThread.messages || []}
                  referenceImages={activeThread.referenceImages || []}
                  maxListHeightClass="max-h-[360px]"
                  placeholder={`Reply or send an image to ${activeThread.customerName} on ${activeThread.id}...`}
                  emptyText="No messages in this thread yet. Send a message or image below to reach the customer."
                  onOpenQuotation={(quotationId) => setOpenQuoteModalId(quotationId)}
                  onSendMessage={(msgBody, attachments) =>
                    handleSendThreadMessage(
                      activeThread.kind,
                      activeThread.id,
                      msgBody,
                      attachments
                    )
                  }
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-xs text-neutral-400">
              Select a conversation on the left to view and reply.
            </div>
          )}
        </div>
      </div>

      {/* General Inquiries Log */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
          Submitted Inquiries &amp; Request Records ({inquiriesList.length})
        </h2>
        {inquiriesList.length === 0 ? (
          <div className="bg-white p-6 rounded-xl border border-neutral-200 text-center text-xs text-neutral-400">
            No general inquiries submitted yet.
          </div>
        ) : (
          inquiryPagination.pageItems.map((inq) => (
            <div
              key={inq.id}
              className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span
                    className={`inline-block px-2 py-0.5 rounded-sm text-[10px] font-bold ${
                      inq.status === "Resolved" || inq.status === "Confirmed"
                        ? "bg-neutral-900 text-white"
                        : "bg-white border border-accent text-accent"
                    }`}
                  >
                    {inq.status}
                  </span>
                  <h3 className="font-bold text-neutral-900 text-sm mt-1">{inq.subject}</h3>
                </div>
                <div className="text-xs text-neutral-400">{formatDate(inq.createdAt)}</div>
              </div>

              <p className="text-xs text-neutral-600 leading-relaxed bg-neutral-50 p-3 rounded-lg border border-neutral-100">
                &quot;{inq.message}&quot;
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-500">
                <div>
                  From:{" "}
                  <span className="font-semibold text-neutral-900">
                    {inq.customerName || inq.name}
                  </span>{" "}
                  ({inq.email})
                </div>
                <button
                  onClick={() => {
                    setActiveInquiryDialog(inq);
                    setInquiryReply(inq.adminReply || "");
                  }}
                  className="px-3 py-1 font-semibold text-neutral-900 bg-white border border-neutral-900 hover:bg-neutral-900 hover:text-white rounded text-xs self-start sm:self-auto"
                >
                  {inq.adminReply ? "Edit Reply" : "Reply to Customer"}
                </button>
              </div>

              {inq.adminReply && (
                <div className="text-xs bg-white text-neutral-900 p-3 rounded-lg border border-neutral-900">
                  <span className="font-semibold block mb-0.5">Admin Response:</span>
                  {inq.adminReply}
                </div>
              )}
            </div>
          ))
        )}
        <AdminPagination
          pagination={inquiryPagination}
          noun="inquiries"
          className="rounded-xl border border-neutral-200 bg-white"
        />
      </div>

      {/* Modal: Inquiry Reply */}
      {activeInquiryDialog && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-neutral-900">Reply to Inquiry</h3>
              <button
                onClick={() => setActiveInquiryDialog(null)}
                className="text-neutral-400 hover:text-neutral-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-neutral-50 rounded-lg text-neutral-700">
                <span className="font-bold block text-neutral-900 mb-1">
                  {activeInquiryDialog.subject}
                </span>
                {activeInquiryDialog.message}
              </div>

              <div>
                <label className="block text-neutral-600 font-medium mb-1">Admin Response</label>
                <textarea
                  rows={4}
                  value={inquiryReply}
                  onChange={(e) => setInquiryReply(e.target.value)}
                  placeholder="Type your official reply..."
                  className="w-full p-2 border border-neutral-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveInquiryDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleReplyInquiry}
                className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm"
              >
                Send Reply &amp; Resolve
              </button>
            </div>
          </div>
        </div>
      )}
      {openQuoteModalId && (
        <QuotationDetailModal
          role="admin"
          quotationId={openQuoteModalId}
          initialQuote={quotationsList.find((q) => q.id === openQuoteModalId) || null}
          initialMode="view"
          onClose={() => setOpenQuoteModalId(null)}
          onAdminQuotePriced={handleAdminQuotePricedFromChat}
          onAdminQuoteDeclined={handleAdminQuoteDeclinedFromChat}
          onOpenOrderInTracker={onOpenOrderInTracker}
        />
      )}
    </div>
  );
}
