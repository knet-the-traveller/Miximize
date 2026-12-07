"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { getQuotationMessagesAction, sendQuotationMessageAction } from "@/lib/actions/quotations";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import { broadcastClientRealtime, subscribeClientRealtime } from "@/lib/client-realtime";
import { createPusherClient, disconnectPusherClient } from "@/lib/pusher-client";
import type { ChatAttachment } from "@/lib/db/schema";
import { toast } from "sonner";

export function QuotationChat({
  quotationId,
  accessToken,
  onQuotationUpdated,
}: {
  quotationId: string;
  accessToken?: string | null;
  onQuotationUpdated?: () => void;
}) {
  const [messages, setMessages] = useState<any[]>([]);
  const [referenceImages, setReferenceImages] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const onQuotationUpdatedRef = useRef(onQuotationUpdated);

  useEffect(() => {
    onQuotationUpdatedRef.current = onQuotationUpdated;
  }, [onQuotationUpdated]);

  useEffect(() => {
    let cancelled = false;
    let hasConnectedOnce = false;
    let lastVisibilitySync = 0;

    const loadInitial = async () => {
      const result = await getQuotationMessagesAction(quotationId, accessToken);
      if (cancelled) return;
      if (result.success) {
        setMessages(result.messages || []);
        setReferenceImages(result.referenceImages || []);
      }
      setLoading(false);
    };

    loadInitial();

    const normalizedQuoteId = quotationId.trim().toUpperCase();
    const channelName = `private-quotation-${normalizedQuoteId}`;

    const handleIncomingPayload = (payload: any) => {
      if (cancelled || !payload) return;

      if (payload.type === "entity_updated") {
        onQuotationUpdatedRef.current?.();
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
    };

    const pusher = createPusherClient(accessToken);
    let es: EventSource | null = null;
    let pusherChannel: any = null;
    let pusherSubscribedOnce = false;

    const startSseFallback = () => {
      if (es || cancelled) return;
      const params = new URLSearchParams({ kind: "quotation", entityId: quotationId });
      if (accessToken) params.set("accessToken", accessToken);
      es = new EventSource(`/api/chat/stream?${params.toString()}`);

      es.onopen = () => {
        if (cancelled) return;
        if (hasConnectedOnce) {
          void loadInitial();
          onQuotationUpdatedRef.current?.();
        }
        hasConnectedOnce = true;
      };

      es.onmessage = (event) => {
        if (cancelled) return;
        try {
          handleIncomingPayload(JSON.parse(event.data));
        } catch {
          // ignore malformed frames
        }
      };
    };

    if (pusher) {
      pusherChannel = pusher.subscribe(channelName);
      pusherChannel.bind("pusher:subscription_succeeded", () => {
        if (cancelled) return;
        if (pusherSubscribedOnce) {
          void loadInitial();
          onQuotationUpdatedRef.current?.();
        }
        pusherSubscribedOnce = true;
      });
      pusherChannel.bind("pusher:subscription_error", (err: any) => {
        console.error("QuotationChat Pusher subscription failed, falling back to SSE:", err);
        startSseFallback();
      });
      pusherChannel.bind("realtime-event", handleIncomingPayload);
    } else {
      startSseFallback();
    }

    const unsubBroadcast = subscribeClientRealtime((payload) => {
      if (cancelled) return;
      if (
        payload.type === "entity_updated" &&
        payload.domain === "quotation" &&
        (!payload.entityId || payload.entityId.trim().toUpperCase() === normalizedQuoteId)
      ) {
        onQuotationUpdatedRef.current?.();
        return;
      }
      if (
        payload.type === "chat_message" &&
        payload.kind === "quotation" &&
        payload.entityId.trim().toUpperCase() === normalizedQuoteId &&
        payload.message?.id
      ) {
        setMessages((current) =>
          current.some((m) => m.id === payload.message.id)
            ? current
            : [...current, payload.message]
        );
      }
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (pusher?.connection.state === "connected") return;
      const now = Date.now();
      if (now - lastVisibilitySync < 15000) return;
      lastVisibilitySync = now;
      void loadInitial();
      onQuotationUpdatedRef.current?.();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      unsubBroadcast();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      es?.close();
      disconnectPusherClient(pusher, pusherChannel);
    };
  }, [quotationId, accessToken]);

  const handleSend = async (body: string, attachments: ChatAttachment[]) => {
    const result = await sendQuotationMessageAction(quotationId, body, accessToken, attachments, "customer");
    if (!result.success || !result.message) {
      toast.error(result.error || "Could not send message.");
      return false;
    }
    const created = result.message;
    setMessages((current) =>
      current.some((m) => m.id === created.id) ? current : [...current, created]
    );
    broadcastClientRealtime({
      type: "chat_message",
      kind: "quotation",
      entityId: quotationId,
      message: created,
    });
    return true;
  };

  return (
    <section className="mb-8 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MessageCircle className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Chat with Miximize</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Ask about pricing, artwork, or delivery. You can send images here and our team will reply.
          </p>
        </div>
      </div>

      <ChatThreadPanel
        kind="quotation"
        entityId={quotationId}
        accessToken={accessToken}
        viewerRole="customer"
        otherPartyLabel="Miximize team"
        messages={messages}
        referenceImages={referenceImages}
        loading={loading}
        emptyText="No messages yet. Start the conversation or send an image below."
        onSendMessage={handleSend}
      />
    </section>
  );
}
