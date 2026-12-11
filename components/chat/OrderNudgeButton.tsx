"use client";

import React, { useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { nudgeOrderPartyAction } from "@/lib/actions/orders";

interface OrderNudgeButtonProps {
  orderId: string;
  viewerRole: "customer" | "admin";
  accessToken?: string | null;
  messages: Array<{ senderRole: string; body: string; createdAt: string | Date }>;
  otherPartyLabel?: string;
  onNudged?: (message: any) => void;
  /** Extra classes, e.g. to enlarge the tap target. */
  className?: string;
}

export function OrderNudgeButton({
  orderId,
  viewerRole,
  accessToken,
  messages,
  otherPartyLabel,
  onNudged,
  className = "",
}: OrderNudgeButtonProps) {
  const [nudging, setNudging] = useState(false);

  const threeHoursAgo = Date.now() - 3 * 60 * 60 * 1000;
  const usedNudges = (messages || []).filter(
    (m) =>
      m.senderRole === viewerRole &&
      typeof m.body === "string" &&
      m.body.startsWith("🔔 Nudge:") &&
      new Date(m.createdAt).getTime() >= threeHoursAgo
  ).length;
  const remaining = Math.max(0, 3 - usedNudges);

  const handleClick = async () => {
    setNudging(true);
    try {
      const res = await nudgeOrderPartyAction({
        orderId,
        accessToken,
        preferredRole: viewerRole,
      });
      if (res.success) {
        if (res.message && onNudged) {
          onNudged(res.message);
        }
        const left = res.remainingNudges ?? Math.max(0, remaining - 1);
        toast.success(
          `Nudge sent! ${left} nudge${left === 1 ? "" : "s"} left in this 3-hour window.`
        );
      } else {
        toast.error(res.error || "Unable to send nudge right now.");
      }
    } finally {
      setNudging(false);
    }
  };

  return (
    <button
      type="button"
      disabled={nudging || remaining === 0}
      onClick={() => void handleClick()}
      title={
        remaining > 0
          ? `Nudge ${otherPartyLabel || (viewerRole === "admin" ? "customer" : "admin")} (${remaining}/3 left in 3 hours)`
          : "Nudge limit reached (3 every 3 hours)"
      }
      aria-label="Send nudge reminder"
      className={`p-2 rounded-lg text-neutral-900 hover:bg-neutral-100 disabled:opacity-35 transition-colors shrink-0 ${className}`}
    >
      {nudging ? (
        <Loader2 className="w-4 h-4 animate-spin text-neutral-900" />
      ) : (
        <Bell className="w-4 h-4 fill-neutral-900 text-neutral-900" />
      )}
    </button>
  );
}
