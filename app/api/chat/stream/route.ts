import { NextRequest } from "next/server";
import { hasClientRequestAccess } from "@/lib/auth/client-token";
import { getSessionProfile, requireAdmin } from "@/lib/auth/server";
import {
  ensurePgListener,
  subscribeAdminEvents,
  subscribeEntityEvents,
  type ChatKind,
  type RealtimeEvent,
} from "@/lib/chat-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-Sent Events stream for live order/quotation chat updates.
 * Auth/access is verified once on connection; idle streams perform zero DB/Auth calls.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const scope = searchParams.get("scope");

  let unsubscribeSetup: ((send: (event: RealtimeEvent) => void) => () => void) | null = null;

  if (scope === "admin") {
    try {
      await requireAdmin();
    } catch {
      return new Response("Unauthorized", { status: 401 });
    }
    unsubscribeSetup = (send) => subscribeAdminEvents(send);
  } else {
    const kindParam = searchParams.get("kind");
    const entityId = (searchParams.get("entityId") || "").trim();
    const accessToken = searchParams.get("accessToken");

    if ((kindParam !== "order" && kindParam !== "quotation") || !entityId) {
      return new Response("Missing or invalid kind/entityId", { status: 400 });
    }

    const kind: ChatKind = kindParam;
    let allowed = await hasClientRequestAccess(kind, entityId, accessToken);
    if (!allowed) {
      const { user } = await getSessionProfile();
      allowed = user?.role === "admin" || user?.role === "owner";
    }
    if (!allowed) {
      return new Response("Unauthorized", { status: 401 });
    }

    unsubscribeSetup = (send) => subscribeEntityEvents(kind, entityId, send);
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
          cleanup?.();
        }
      };

      const sendEvent = (event: RealtimeEvent) => {
        safeEnqueue(`data: ${JSON.stringify(event)}\n\n`);
      };

      const unsub = unsubscribeSetup!(sendEvent);
      await ensurePgListener().catch(() => undefined);
      const heartbeat = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 25000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsub();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      req.signal.addEventListener("abort", () => cleanup?.(), { once: true });
      safeEnqueue(": connected\n\n");
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
