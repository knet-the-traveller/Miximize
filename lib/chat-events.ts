import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { Client, neonConfig } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { getPusherServer } from "@/lib/pusher-server";
import type { ChatAttachment } from "@/lib/db/schema";

if (typeof globalThis.WebSocket !== "undefined" && !neonConfig.webSocketConstructor) {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
}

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

interface PgEnvelope {
  originId: string;
  event: RealtimeEvent;
}

const PG_CHANNEL = "miximize_realtime";
const ADMIN_CHANNEL = "admin:all";

function threadChannel(kind: ChatKind, entityId: string): string {
  return `thread:${kind}:${entityId.trim().toUpperCase()}`;
}

interface RealtimeRuntime {
  bus: EventEmitter;
  instanceId: string;
  activeSubscribers: number;
  pgClient: Client | null;
  connecting: Promise<void> | null;
  closeTimer: ReturnType<typeof setTimeout> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
}

const globalForRealtime = globalThis as unknown as {
  __miximizeRealtime?: RealtimeRuntime;
};

function getRuntime(): RealtimeRuntime {
  if (!globalForRealtime.__miximizeRealtime) {
    const bus = new EventEmitter();
    bus.setMaxListeners(300);
    globalForRealtime.__miximizeRealtime = {
      bus,
      instanceId: crypto.randomBytes(6).toString("hex"),
      activeSubscribers: 0,
      pgClient: null,
      connecting: null,
      closeTimer: null,
      reconnectTimer: null,
    };
  }
  return globalForRealtime.__miximizeRealtime;
}

function getDirectDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return url.replace("-pooler.", ".");
}

function dispatchLocally(event: RealtimeEvent): void {
  const { bus } = getRuntime();
  if (event.type === "chat_message") {
    const normalized: RealtimeEvent = {
      ...event,
      entityId: event.entityId.trim().toUpperCase(),
    };
    bus.emit(threadChannel(normalized.kind, normalized.entityId), normalized);
    bus.emit(ADMIN_CHANNEL, normalized);
    return;
  }

  bus.emit(ADMIN_CHANNEL, event);
  if (event.entityId && (event.domain === "order" || event.domain === "quotation")) {
    bus.emit(threadChannel(event.domain, event.entityId), event);
  }
}

export async function ensurePgListener(): Promise<void> {
  const rt = getRuntime();
  if (rt.closeTimer) {
    clearTimeout(rt.closeTimer);
    rt.closeTimer = null;
  }
  if (rt.pgClient || rt.connecting || rt.activeSubscribers <= 0) return;

  const directUrl = getDirectDatabaseUrl();
  if (!directUrl) return;

  rt.connecting = (async () => {
    const client = new Client(directUrl);
    try {
      await client.connect();
      await client.query(`LISTEN ${PG_CHANNEL}`);

      client.on("notification", (msg) => {
        if (msg.channel !== PG_CHANNEL || !msg.payload) return;
        try {
          const envelope = JSON.parse(msg.payload) as PgEnvelope;
          if (!envelope?.event || envelope.originId === rt.instanceId) return;
          dispatchLocally(envelope.event);
        } catch {
          // ignore malformed notify payload
        }
      });

      const handleDisconnect = () => {
        if (rt.pgClient === client) {
          rt.pgClient = null;
        }
        if (rt.activeSubscribers > 0 && !rt.reconnectTimer) {
          rt.reconnectTimer = setTimeout(() => {
            rt.reconnectTimer = null;
            void ensurePgListener();
          }, 5000);
        }
      };

      client.on("error", handleDisconnect);
      client.on("end", handleDisconnect);

      if (rt.activeSubscribers <= 0) {
        await client.end().catch(() => undefined);
      } else {
        rt.pgClient = client;
      }
    } catch {
      await client.end().catch(() => undefined);
      if (rt.activeSubscribers > 0 && !rt.reconnectTimer) {
        rt.reconnectTimer = setTimeout(() => {
          rt.reconnectTimer = null;
          void ensurePgListener();
        }, 5000);
      }
    } finally {
      rt.connecting = null;
    }
  })();

  await rt.connecting;
}

function retainPgListener(): void {
  const rt = getRuntime();
  rt.activeSubscribers += 1;
  void ensurePgListener();
}

function releasePgListener(): void {
  const rt = getRuntime();
  rt.activeSubscribers = Math.max(0, rt.activeSubscribers - 1);
  if (rt.activeSubscribers === 0 && !rt.closeTimer) {
    rt.closeTimer = setTimeout(() => {
      rt.closeTimer = null;
      if (rt.activeSubscribers > 0) return;
      if (rt.reconnectTimer) {
        clearTimeout(rt.reconnectTimer);
        rt.reconnectTimer = null;
      }
      const client = rt.pgClient;
      rt.pgClient = null;
      if (client) {
        void client.end().catch(() => undefined);
      }
    }, 5000);
  }
}

async function notifyPostgres(event: RealtimeEvent): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  const { instanceId } = getRuntime();
  let envelope: PgEnvelope = { originId: instanceId, event };
  let serialized = JSON.stringify(envelope);

  // PostgreSQL NOTIFY payloads have an 8000-byte limit.
  if (serialized.length > 7200 && event.type === "chat_message") {
    envelope = {
      originId: instanceId,
      event: {
        type: "chat_message",
        kind: event.kind,
        entityId: event.entityId,
        refetch: true,
      },
    };
    serialized = JSON.stringify(envelope);
  }

  try {
    await db.execute(sql`SELECT pg_notify(${PG_CHANNEL}, ${serialized})`);
  } catch {
    // Non-fatal: local listeners already received the event.
  }
}

/** Broadcasts a newly persisted chat message via Pusher (or local + Postgres NOTIFY fallback). */
export async function publishChatMessage(event: ChatRealtimeEvent): Promise<void> {
  const normalizedId = event.entityId.trim().toUpperCase();
  const normalized: RealtimeEvent = {
    type: "chat_message",
    kind: event.kind,
    entityId: normalizedId,
    message: event.message,
    refetch: event.refetch,
  };
  dispatchLocally(normalized);

  const pusher = getPusherServer();
  if (pusher) {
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
      return;
    } catch (err) {
      console.error("Pusher trigger failed (chat_message), falling back to Postgres NOTIFY:", err);
    }
  }

  await notifyPostgres(normalized);
}

/** Broadcasts an order, quotation, or inquiry update via Pusher (or local + Postgres NOTIFY fallback). */
export async function publishEntityUpdate(
  domain: RealtimeDomain,
  entityId: string | undefined,
  action: string
): Promise<void> {
  const normalizedId = entityId ? entityId.trim().toUpperCase() : undefined;
  const normalized: EntityUpdateEvent = {
    type: "entity_updated",
    domain,
    entityId: normalizedId,
    action,
    timestamp: new Date().toISOString(),
  };
  dispatchLocally(normalized);

  const pusher = getPusherServer();
  if (pusher) {
    const channels = ["private-admin"];
    if (normalizedId && (domain === "order" || domain === "quotation")) {
      channels.push(`private-${domain}-${normalizedId}`);
    }
    try {
      await pusher.trigger(channels, "realtime-event", normalized);
      return;
    } catch (err) {
      console.error("Pusher trigger failed (entity_updated), falling back to Postgres NOTIFY:", err);
    }
  }

  await notifyPostgres(normalized);
}

/** Subscribes to live chat & entity events for a specific order or quotation. */
export function subscribeEntityEvents(
  kind: ChatKind,
  entityId: string,
  listener: (event: RealtimeEvent) => void
): () => void {
  const { bus } = getRuntime();
  const channel = threadChannel(kind, entityId);
  bus.on(channel, listener);
  retainPgListener();
  return () => {
    bus.off(channel, listener);
    releasePgListener();
  };
}

/** Subscribes to all live chat & entity update events (admin dashboard). */
export function subscribeAdminEvents(listener: (event: RealtimeEvent) => void): () => void {
  const { bus } = getRuntime();
  bus.on(ADMIN_CHANNEL, listener);
  retainPgListener();
  return () => {
    bus.off(ADMIN_CHANNEL, listener);
    releasePgListener();
  };
}

/** Backwards-compatible alias for subscribing to a specific thread's events. */
export function subscribeChatThread(
  kind: ChatKind,
  entityId: string,
  listener: (event: RealtimeEvent) => void
): () => void {
  return subscribeEntityEvents(kind, entityId, listener);
}

/** Backwards-compatible alias for subscribing to admin events. */
export function subscribeAdminChat(listener: (event: RealtimeEvent) => void): () => void {
  return subscribeAdminEvents(listener);
}
