"use client";

export interface ClientRealtimeMessage {
  id: string;
  senderRole: string;
  body: string;
  attachments?: any[];
  createdAt: string | Date;
}

export type ClientRealtimeEvent =
  | {
      type: "chat_message";
      kind: "order" | "quotation";
      entityId: string;
      message: ClientRealtimeMessage;
    }
  | {
      type: "entity_updated";
      domain: "order" | "quotation" | "inquiry";
      entityId?: string;
      action: string;
    };

const CHANNEL_NAME = "miximize-realtime-v1";

/** Broadcasts a realtime update to other tabs in the same browser (zero network/DB cost). */
export function broadcastClientRealtime(event: ClientRealtimeEvent): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage(event);
    ch.close();
  } catch {
    // ignore BroadcastChannel errors in restricted contexts
  }
}

/** Subscribes to realtime updates broadcast from other tabs in the same browser. */
export function subscribeClientRealtime(
  listener: (event: ClientRealtimeEvent) => void
): () => void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return () => {};
  }
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (e: MessageEvent) => {
      if (e.data && typeof e.data === "object") {
        listener(e.data as ClientRealtimeEvent);
      }
    };
    return () => {
      ch.close();
    };
  } catch {
    return () => {};
  }
}
