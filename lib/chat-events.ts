import { after } from "next/server";
import { getPusherServer } from "@/lib/pusher-server";
import type { ChatAttachment } from "@/lib/db/schema";

export type ChatKind = "order" | "quotation";
export type RealtimeDomain = "order" | "quotation" | "inquiry";

export interface ChatRealtimeMessage {
  id: string;
  senderRole: string;
  body: string;
  attachments?: ChatAttachment[];
  createdAt: string | Date;
}

export interface ChatRealtimeEvent {
  type?: "chat_message";
  kind: ChatKind;
  entityId: string;
  message?: ChatRealtimeMessage;
  refetch?: boolean;
}

export interface EntityUpdateEvent {
  type: "entity_updated";
  domain: RealtimeDomain;
  entityId?: string;
  action: string;
  timestamp: string;
}

export type RealtimeEvent = (ChatRealtimeEvent & { type: "chat_message" }) | EntityUpdateEvent;

function scheduleExternalBroadcast(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    void task().catch(() => undefined);
  }
}

/** Broadcasts a newly persisted chat message via Pusher. */
export async function publishChatMessage(event: ChatRealtimeEvent): Promise<void> {
  const pusher = getPusherServer();
  if (!pusher) return;

  const normalizedId = event.entityId.trim().toUpperCase();
  const normalized: RealtimeEvent = {
    type: "chat_message",
    kind: event.kind,
    entityId: normalizedId,
    message: event.message,
    refetch: event.refetch,
  };

  scheduleExternalBroadcast(async () => {
    const payload =
      JSON.stringify(normalized).length > 9000
        ? { type: "chat_message", kind: event.kind, entityId: normalizedId, refetch: true }
        : normalized;
    try {
      await pusher.trigger(
        ["private-admin", `private-${event.kind}-${normalizedId}`],
        "realtime-event",
        payload
      );
    } catch (err) {
      console.error("Pusher trigger failed (chat_message):", err);
    }
  });
}

/** Broadcasts an order, quotation, or inquiry update via Pusher. */
export async function publishEntityUpdate(
  domain: RealtimeDomain,
  entityId: string | undefined,
  action: string
): Promise<void> {
  const pusher = getPusherServer();
  if (!pusher) return;

  const normalizedId = entityId ? entityId.trim().toUpperCase() : undefined;
  const normalized: EntityUpdateEvent = {
    type: "entity_updated",
    domain,
    entityId: normalizedId,
    action,
    timestamp: new Date().toISOString(),
  };

  scheduleExternalBroadcast(async () => {
    const channels = ["private-admin"];
    if (normalizedId && (domain === "order" || domain === "quotation")) {
      channels.push(`private-${domain}-${normalizedId}`);
    }
    try {
      await pusher.trigger(channels, "realtime-event", normalized);
    } catch (err) {
      console.error("Pusher trigger failed (entity_updated):", err);
    }
  });
}
