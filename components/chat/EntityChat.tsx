"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import { OrderNudgeButton } from "@/components/chat/OrderNudgeButton";
import { broadcastClientRealtime } from "@/lib/client-realtime";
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
}: EntityChatProps) {
  const [messages, setMessages] = useState<any[]>([]);
  const [referenceImages, setReferenceImages] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [closedError, setClosedError] = useState<string | null>(null);

  const onEntityUpdatedRef = useRef(onEntityUpdated);
  const mountedRef = useRef(true);

  useEffect(() => {
    onEntityUpdatedRef.current = onEntityUpdated;
  }, [onEntityUpdated]);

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
        {kind === "order" && (
          <OrderNudgeButton
            orderId={entityId}
            viewerRole="customer"
            accessToken={accessToken}
            messages={messages}
            otherPartyLabel="Miximize Marketing team"
            onNudged={(created) =>
              setMessages((current) =>
                current.some((m) => m.id === created.id) ? current : [...current, created]
              )
            }
          />
        )}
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
        onSendMessage={handleSend}
      />
    </section>
  );
}
