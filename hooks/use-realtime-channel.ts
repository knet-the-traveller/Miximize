"use client";

import { useEffect, useRef } from "react";
import {
  subscribeClientRealtime,
  type ClientRealtimeEvent,
} from "@/lib/client-realtime";
import { createPusherClient, disconnectPusherClient } from "@/lib/pusher-client";

export type RealtimeConnectionState = "connecting" | "live" | "fallback";

interface UseRealtimeChannelOptions {
  enabled?: boolean;
  channelName: string;
  accessToken?: string | null;
  logLabel?: string;
  onEvent: (payload: any) => void;
  onBroadcast?: (event: ClientRealtimeEvent) => void;
  onReconnect?: () => void;
  onVisibilitySync?: () => void;
  onStateChange?: (state: RealtimeConnectionState) => void;
}

/**
 * Subscribes to Pusher private channels with cross-tab BroadcastChannel sync
 * and throttled tab-visibility recovery.
 */
export function useRealtimeChannel({
  enabled = true,
  channelName,
  accessToken,
  logLabel = "Realtime",
  onEvent,
  onBroadcast,
  onReconnect,
  onVisibilitySync,
  onStateChange,
}: UseRealtimeChannelOptions): void {
  const onEventRef = useRef(onEvent);
  const onBroadcastRef = useRef(onBroadcast);
  const onReconnectRef = useRef(onReconnect);
  const onVisibilitySyncRef = useRef(onVisibilitySync);
  const onStateChangeRef = useRef(onStateChange);

  useEffect(() => {
    onEventRef.current = onEvent;
    onBroadcastRef.current = onBroadcast;
    onReconnectRef.current = onReconnect;
    onVisibilitySyncRef.current = onVisibilitySync;
    onStateChangeRef.current = onStateChange;
  });

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let lastVisibilitySync = 0;

    const pusher = createPusherClient(accessToken);
    let pusherChannel: any = null;
    let pusherSubscribedOnce = false;

    if (pusher) {
      pusherChannel = pusher.subscribe(channelName);
      pusherChannel.bind("pusher:subscription_succeeded", () => {
        if (cancelled) return;
        onStateChangeRef.current?.("live");
        if (pusherSubscribedOnce) {
          onReconnectRef.current?.();
        }
        pusherSubscribedOnce = true;
      });
      pusherChannel.bind("pusher:subscription_error", (err: any) => {
        console.error(`${logLabel} Pusher subscription failed:`, err);
        onStateChangeRef.current?.("fallback");
        disconnectPusherClient(pusher, pusherChannel);
        pusherChannel = null;
      });
      pusherChannel.bind("realtime-event", (payload: any) => {
        if (!cancelled) onEventRef.current(payload);
      });
    } else {
      onStateChangeRef.current?.("fallback");
    }

    const unsubBroadcast = subscribeClientRealtime((event) => {
      if (cancelled) return;
      if (onBroadcastRef.current) {
        onBroadcastRef.current(event);
      } else {
        onEventRef.current(event);
      }
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (pusher?.connection.state === "connected") return;
      const now = Date.now();
      if (now - lastVisibilitySync < 15000) return;
      lastVisibilitySync = now;
      onVisibilitySyncRef.current?.();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      unsubBroadcast();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      disconnectPusherClient(pusher, pusherChannel);
    };
  }, [enabled, channelName, accessToken, logLabel]);
}
