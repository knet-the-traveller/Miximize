"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { BodyPortal } from "@/components/chat/BodyPortal";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import { OrderNudgeButton } from "@/components/chat/OrderNudgeButton";
import {
  QuotationDetailModal,
  type BuyerQuoteActionResult,
} from "@/components/quotations/QuotationDetailModal";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import { brandMark } from "@/lib/constants/catalog";
import { useRealtimeChannel } from "@/hooks/use-realtime-channel";
import type { ChatAttachment } from "@/lib/db/schema";

export interface EntityChatProps {
  kind: "order" | "quotation";
  entityId: string;
  accessToken?: string | null;
  title: string;
  subtitle: string;
  emptyText: string;
  sectionClassName?: string;
  logLabel: string;
  loadMessages: (
    id: string,
    token?: string | null
  ) => Promise<{
    success: boolean;
    messages?: any[];
    referenceImages?: ChatAttachment[];
    closed?: boolean;
    error?: string;
  }>;
  sendMessage: (
    id: string,
    body: string,
    token?: string | null,
    attachments?: ChatAttachment[],
    preferredRole?: "customer" | "admin"
  ) => Promise<{
    success: boolean;
    message?: any;
    closed?: boolean;
    error?: string;
  }>;
  onEntityUpdated?: () => void;
  /** "section" (default) is the original embedded card. "drawer" fills the chat drawer. */
  variant?: "section" | "drawer";
  /** Drawer only: control shown before the title (the back arrow on phones). */
  headerLeading?: ReactNode;
  /** Drawer only: control shown at the end of the header (the close button). */
  headerAction?: ReactNode;
  /** Drawer only: change this to scroll to the newest message (e.g. when the drawer opens). */
  scrollKey?: unknown;
  /** Called whenever the message list or its loading state changes. */
  onMessagesChange?: (messages: any[], loading: boolean) => void;
}

export function EntityChat({
  kind,
  entityId,
  accessToken,
  title,
  subtitle,
  emptyText,
  sectionClassName = "bg-white rounded-2xl border border-neutral-200 p-4 sm:p-6 shadow-sm space-y-4",
  logLabel,
  loadMessages,
  sendMessage,
  onEntityUpdated,
  variant = "section",
  headerLeading,
  headerAction,
  scrollKey,
  onMessagesChange,
}: EntityChatProps) {
  const [messages, setMessages] = useState<any[]>([]);
  const [referenceImages, setReferenceImages] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [closedError, setClosedError] = useState<string | null>(null);
  const [openQuoteModal, setOpenQuoteModal] = useState<{
    quotationId: string;
    token: string | null;
  } | null>(null);

  const onEntityUpdatedRef = useRef(onEntityUpdated);
  const mountedRef = useRef(true);

  useEffect(() => {
    onEntityUpdatedRef.current = onEntityUpdated;
  }, [onEntityUpdated]);

  const onMessagesChangeRef = useRef(onMessagesChange);
  useEffect(() => {
    onMessagesChangeRef.current = onMessagesChange;
  }, [onMessagesChange]);
  useEffect(() => {
    onMessagesChangeRef.current?.(messages, loading);
  }, [messages, loading]);

  const loadInitial = useCallback(async () => {
    const result = await loadMessages(entityId, accessToken);
    if (!mountedRef.current) return;
    if (result.success) {
      setMessages(result.messages || []);
      setReferenceImages(result.referenceImages || []);
      setClosedError(null);
    } else if (result.closed) {
      setClosedError(result.error || "This order is closed. Chat is no longer available.");
    }
    setLoading(false);
  }, [entityId, accessToken, loadMessages]);

  useEffect(() => {
    mountedRef.current = true;
    void loadInitial();
    return () => {
      mountedRef.current = false;
    };
  }, [loadInitial]);

  const normalizedId = entityId.trim().toUpperCase();
  const channelName = `private-${kind}-${normalizedId}`;

  const handleIncomingPayload = useCallback(
    (payload: any) => {
      if (!payload) return;
      if (payload.type === "entity_updated") {
        onEntityUpdatedRef.current?.();
        return;
      }
      if (payload.refetch) {
        void loadInitial();
        return;
      }
      if (!payload?.message?.id) return;
      setMessages((current) =>
        current.some((m) => m.id === payload.message.id)
          ? current
          : [...current, payload.message]
      );
    },
    [loadInitial]
  );

  const handleBroadcast = useCallback(
    (payload: any) => {
      if (
        payload.type === "entity_updated" &&
        payload.domain === kind &&
        (!payload.entityId || payload.entityId.trim().toUpperCase() === normalizedId)
      ) {
        onEntityUpdatedRef.current?.();
        return;
      }
      if (
        payload.type === "chat_message" &&
        payload.kind === kind &&
        payload.entityId.trim().toUpperCase() === normalizedId &&
        payload.message?.id
      ) {
        setMessages((current) =>
          current.some((m) => m.id === payload.message.id)
            ? current
            : [...current, payload.message]
        );
      }
    },
    [kind, normalizedId]
  );

  const handleSync = useCallback(() => {
    void loadInitial();
    onEntityUpdatedRef.current?.();
  }, [loadInitial]);

  useRealtimeChannel({
    channelName,
    accessToken,
    logLabel,
    onEvent: handleIncomingPayload,
    onBroadcast: handleBroadcast,
    onReconnect: handleSync,
    onVisibilitySync: handleSync,
  });

  const handleSend = async (body: string, attachments: ChatAttachment[]) => {
    if (closedError) return false;
    const result = await sendMessage(entityId, body, accessToken, attachments, "customer");
    if (!result.success || !result.message) {
      if (result.closed) {
        setClosedError(result.error || "This order is closed.");
      }
      toast.error(result.error || "Could not send message.");
      return false;
    }
    const created = result.message;
    setMessages((current) =>
      current.some((m) => m.id === created.id) ? current : [...current, created]
    );
    broadcastClientRealtime({
      type: "chat_message",
      kind,
      entityId,
      message: created,
    });
    return true;
  };

  const handleBuyerQuoteActionSuccess = useCallback(
    (result: BuyerQuoteActionResult) => {
      const relevantMsg =
        kind === "order" ? result.orderChatMessage : result.quotationChatMessage;
      if (relevantMsg?.id) {
        setMessages((current) =>
          current.some((m) => m.id === relevantMsg.id) ? current : [...current, relevantMsg]
        );
      }

      const quoteId = result.quotation?.id || openQuoteModal?.quotationId;
      if (result.quotationChatMessage?.id && quoteId) {
        broadcastClientRealtime({
          type: "chat_message",
          kind: "quotation",
          entityId: quoteId,
          message: result.quotationChatMessage,
        });
      }
      if (result.orderChatMessage?.id && (result.orderId || (kind === "order" ? entityId : null))) {
        broadcastClientRealtime({
          type: "chat_message",
          kind: "order",
          entityId: result.orderId || entityId,
          message: result.orderChatMessage,
        });
      }
      if (quoteId) {
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "quotation",
          entityId: quoteId,
          action: result.action === "accepted" ? "quotation_accepted" : "revision_requested",
        });
      }
      if (result.orderId) {
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: result.orderId,
          action: result.action === "accepted" ? "order_updated" : "order_updated",
        });
      }
      onEntityUpdatedRef.current?.();
    },
    [kind, entityId, openQuoteModal?.quotationId]
  );

  const handleOpenQuotation = (qId: string, token?: string | null) =>
    setOpenQuoteModal({
      quotationId: qId,
      token: token || accessToken || null,
    });

  const nudgeButton =
    kind === "order" ? (
      <OrderNudgeButton
        orderId={entityId}
        viewerRole="customer"
        accessToken={accessToken}
        messages={messages}
        otherPartyLabel="Miximize Marketing team"
        className={
          variant === "drawer" ? "flex h-11 w-11 items-center justify-center sm:h-10 sm:w-10" : ""
        }
        onNudged={(created) =>
          setMessages((current) =>
            current.some((m) => m.id === created.id) ? current : [...current, created]
          )
        }
      />
    ) : null;

  // The quotation viewer is portaled to <body> so it covers the whole screen, even when this
  // chat is inside the sliding drawer.
  const quotationModal = openQuoteModal ? (
    <BodyPortal>
      <QuotationDetailModal
        role="customer"
        quotationId={openQuoteModal.quotationId}
        accessToken={openQuoteModal.token}
        onClose={() => setOpenQuoteModal(null)}
        onBuyerActionSuccess={handleBuyerQuoteActionSuccess}
      />
    </BodyPortal>
  ) : null;

  if (variant === "drawer") {
    return (
      <div className="flex h-full min-h-0 flex-col bg-white">
        <header className="flex shrink-0 items-center gap-2 border-b border-neutral-200 bg-white px-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4">
          {headerLeading}
          <img
            src={brandMark(80)}
            alt=""
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 object-cover"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-serif text-lg font-semibold leading-tight text-neutral-900">
              {title}
            </h2>
            <p className="truncate text-[11px] text-neutral-500">{subtitle}</p>
          </div>
          {nudgeButton}
          {headerAction}
        </header>

        {closedError ? (
          <p className="m-4 border border-accent border-l-4 bg-white p-4 text-xs text-neutral-900">
            {closedError}
          </p>
        ) : (
          <ChatThreadPanel
            kind={kind}
            entityId={entityId}
            accessToken={accessToken}
            viewerRole="customer"
            otherPartyLabel="Miximize Marketing team"
            messages={messages}
            referenceImages={referenceImages}
            loading={loading}
            emptyText={emptyText}
            layout="fill"
            scrollKey={scrollKey}
            onOpenQuotation={handleOpenQuotation}
            onSendMessage={handleSend}
          />
        )}

        {quotationModal}
      </div>
    );
  }

  if (closedError) {
    return (
      <section className="bg-white rounded-2xl border border-accent border-l-4 p-6 text-xs text-neutral-900">
        {closedError}
      </section>
    );
  }

  return (
    <section className={sectionClassName}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-neutral-900">{title}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>
          </div>
        </div>
        {nudgeButton}
      </div>

      <ChatThreadPanel
        kind={kind}
        entityId={entityId}
        accessToken={accessToken}
        viewerRole="customer"
        otherPartyLabel="Miximize Marketing team"
        messages={messages}
        referenceImages={referenceImages}
        loading={loading}
        emptyText={emptyText}
        onOpenQuotation={handleOpenQuotation}
        onSendMessage={handleSend}
      />

      {quotationModal}
    </section>
  );
}
