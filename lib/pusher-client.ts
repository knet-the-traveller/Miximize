"use client";

import Pusher from "pusher-js";
import { authorizePusherChannelAction } from "@/lib/actions/realtime";

export function createPusherClient(accessToken?: string | null): Pusher | null {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;

  return new Pusher(key, {
    cluster,
    channelAuthorization: {
      customHandler: ({ socketId, channelName }, callback) => {
        authorizePusherChannelAction(socketId, channelName, accessToken ?? null)
          .then((res) => {
            if (res.success && res.auth) {
              callback(null, res.auth);
            } else {
              callback(new Error(res.error || "Unauthorized"), null);
            }
          })
          .catch((err) => {
            callback(err instanceof Error ? err : new Error("Authorization failed"), null);
          });
      },
    },
  });
}

export function disconnectPusherClient(
  pusher: Pusher | null,
  channel?: { unbind_all?: () => void } | null
): void {
  if (!pusher) return;
  try {
    channel?.unbind_all?.();
    const state = pusher.connection?.state;
    if (state === "connected" || state === "connecting") {
      pusher.disconnect();
    }
  } catch {
    // Ignore cleanup errors when socket is already closing or closed
  }
}
