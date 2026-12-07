"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { getOrderMessagesAction, sendOrderMessageAction } from "@/lib/actions/orders";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import { broadcastClientRealtime, subscribeClientRealtime } from "@/lib/client-realtime";
import { createPusherClient, disconnectPusherClient } from "@/lib/pusher-client";
import type { ChatAttachment } from "@/lib/db/schema";
import { toast } from "sonner";

export function OrderChat({
  orderId,
  accessToken,
  onOrderUpdated,
}: {
  orderId: string;
  accessToken?: string | null;
  onOrderUpdated?: () => void;
}) {
  const [messages, setMessages] = useState<any[]>([]);
  const [referenceImages, setReferenceImages] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [closedError, setClosedError] = useState<string | null>(null);
  const onOrderUpdatedRef = useRef(onOrderUpdated);

  useEffect(() => {
    onOrderUpdatedRef.current = onOrderUpdated;
  }, [onOrderUpdated]);

  useEffect(() => {
    let cancelled = false;
    let hasConnectedOnce = false;
    let lastVisibilitySync = 0;

    const loadInitial = async () => {
      const result = await getOrderMessagesAction(orderId, accessToken);
      if (cancelled) return;
      if (result.success) {
        setMessages(result.messages || []);
        setReferenceImages(result.referenceImages || []);
        setClosedError(null);
      } else if ((result as any).closed) {
        setClosedError(result.error || "This order is closed. Chat is no longer available.");
      }
      setLoading(false);
    };

    loadInitial();

    const normalizedOrderId = orderId.trim().toUpperCase();
    const channelName = `private-order-${normalizedOrderId}`;

    const handleIncomingPayload = (payload: any) => {
      if (cancelled || !payload) return;

      if (payload.type === "entity_updated") {
        onOrderUpdatedRef.current?.();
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
      const params = new URLSearchParams({ kind: "order", entityId: orderId });
      if (accessToken) params.set("accessToken", accessToken);
      es = new EventSource(`/api/chat/stream?${params.toString()}`);

      es.onopen = () => {
        if (cancelled) return;
        if (hasConnectedOnce) {
          void loadInitial();
          onOrderUpdatedRef.current?.();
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
          onOrderUpdatedRef.current?.();
        }
        pusherSubscribedOnce = true;
      });
      pusherChannel.bind("pusher:subscription_error", (err: any) => {
        console.error("OrderChat Pusher subscription failed, falling back to SSE:", err);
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
        payload.domain === "order" &&
        (!payload.entityId || payload.entityId.trim().toUpperCase() === normalizedOrderId)
      ) {
        onOrderUpdatedRef.current?.();
        return;
      }
      if (
        payload.type === "chat_message" &&
        payload.kind === "order" &&
        payload.entityId.trim().toUpperCase() === normalizedOrderId &&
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
      onOrderUpdatedRef.current?.();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      unsubBroadcast();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      es?.close();
      disconnectPusherClient(pusher, pusherChannel);
    };
  }, [orderId, accessToken]);

  const handleSend = async (body: string, attachments: ChatAttachment[]) => {
    if (closedError) return false;
    const result = await sendOrderMessageAction(orderId, body, accessToken, attachments, "customer");
    if (!result.success || !result.message) {
      if ((result as any).closed) {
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
      kind: "order",
      entityId: orderId,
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
    <section className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <MessageCircle className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Messages with Miximize</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Ask about your order, delivery, artwork, or payment. You can attach reference images too.
          </p>
        </div>
      </div>

      <ChatThreadPanel
        kind="order"
        entityId={orderId}
        accessToken={accessToken}
        viewerRole="customer"
        otherPartyLabel="Miximize team"
        messages={messages}
        referenceImages={referenceImages}
        loading={loading}
        emptyText="No messages yet. Send a message or reference image and the team will reply here."
        onSendMessage={handleSend}
      />
    </section>
  );
}
