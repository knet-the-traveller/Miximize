import { EventEmitter } from "node:events";
import type { ChatAttachment } from "@/lib/db/schema";

export type ChatKind = "order" | "quotation";

export interface ChatRealtimeMessage {
  id: string;
  senderRole: string;
  body: string;
  attachments?: ChatAttachment[];
  createdAt: string | Date;
}

export interface ChatRealtimeEvent {
  kind: ChatKind;
  entityId: string;
  message: ChatRealtimeMessage;
}

const globalForChat = globalThis as unknown as {
  __miximizeChatBus?: EventEmitter;
};

function getChatBus(): EventEmitter {
  if (!globalForChat.__miximizeChatBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForChat.__miximizeChatBus = emitter;
  }
  return globalForChat.__miximizeChatBus;
}

function threadChannel(kind: ChatKind, entityId: string): string {
  return `thread:${kind}:${entityId.trim().toUpperCase()}`;
}

const ADMIN_CHANNEL = "admin:all";

/** Broadcasts a newly persisted chat message to subscribed SSE streams. */
export function publishChatMessage(event: ChatRealtimeEvent): void {
  const bus = getChatBus();
  const normalized: ChatRealtimeEvent = {
    ...event,
    entityId: event.entityId.trim().toUpperCase(),
  };
  bus.emit(threadChannel(normalized.kind, normalized.entityId), normalized);
  bus.emit(ADMIN_CHANNEL, normalized);
}

/** Subscribes to live messages for a specific order or quotation thread. */
export function subscribeChatThread(
  kind: ChatKind,
  entityId: string,
  listener: (event: ChatRealtimeEvent) => void
): () => void {
  const bus = getChatBus();
  const channel = threadChannel(kind, entityId);
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}

/** Subscribes to live messages across all order and quotation threads (admin only). */
export function subscribeAdminChat(
  listener: (event: ChatRealtimeEvent) => void
): () => void {
  const bus = getChatBus();
  bus.on(ADMIN_CHANNEL, listener);
  return () => {
    bus.off(ADMIN_CHANNEL, listener);
  };
}
