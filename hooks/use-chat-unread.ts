"use client";

import { useEffect, useMemo, useState } from "react";

interface UnreadMessage {
  senderRole: string;
  createdAt: string | Date;
}

interface UseChatUnreadOptions {
  kind: "order" | "quotation";
  entityId: string;
  messages: UnreadMessage[];
  /** True while the customer is looking at the conversation. */
  isOpen: boolean;
  /** True while messages are still being fetched (nothing should be marked as seen yet). */
  loading?: boolean;
}

const toTime = (value: string | Date) => new Date(value).getTime();

/**
 * Counts team messages the customer hasn't seen yet.
 *
 * The app has no read receipts on the server, so "seen" is remembered in this browser only:
 * we store the timestamp of the newest message that was on screen while the chat was open.
 * Comparing message timestamps with each other (not with the device clock) keeps this correct
 * even if the customer's clock is wrong. A different device starts with no history, so it
 * shows the team's messages as unread until the chat is opened there.
 */
export function useChatUnread({
  kind,
  entityId,
  messages,
  isOpen,
  loading = false,
}: UseChatUnreadOptions): number {
  const storageKey = `miximize:chat-seen:${kind}:${entityId.trim().toUpperCase()}`;
  const [lastSeen, setLastSeen] = useState<number | null>(null);

  // Read what this browser has already seen.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      const parsed = stored ? Number(stored) : 0;
      setLastSeen(Number.isFinite(parsed) ? parsed : 0);
    } catch {
      setLastSeen(0);
    }
  }, [storageKey]);

  const newestTime = useMemo(
    () => messages.reduce((max, m) => Math.max(max, toTime(m.createdAt) || 0), 0),
    [messages]
  );

  // While the chat is open and the tab is visible, everything on screen counts as seen.
  useEffect(() => {
    if (!isOpen || loading || newestTime === 0) return;

    const markSeen = () => {
      if (document.visibilityState !== "visible") return;
      setLastSeen((current) => {
        if (current !== null && current >= newestTime) return current;
        try {
          window.localStorage.setItem(storageKey, String(newestTime));
        } catch {
          /* private mode or storage full: the badge just resets on reload */
        }
        return newestTime;
      });
    };

    markSeen();
    document.addEventListener("visibilitychange", markSeen);
    return () => document.removeEventListener("visibilitychange", markSeen);
  }, [isOpen, loading, newestTime, storageKey]);

  return useMemo(() => {
    if (lastSeen === null) return 0;
    return messages.filter(
      (m) => m.senderRole !== "customer" && toTime(m.createdAt) > lastSeen
    ).length;
  }, [messages, lastSeen]);
}
