"use server";

import { getSessionProfile, requireAdmin } from "@/lib/auth/server";
import { hasClientRequestAccess } from "@/lib/auth/client-token";
import { getPusherServer } from "@/lib/pusher-server";

export interface PusherAuthResult {
  success: boolean;
  auth?: {
    auth: string;
    channel_data?: string;
    shared_secret?: string;
  };
  error?: string;
}

/**
 * Authorizes private Pusher channels using the same Server Action auth context
 * (and Next.js proxy/middleware session cookies) as the rest of the app.
 */
export async function authorizePusherChannelAction(
  socketId: string,
  channelName: string,
  accessToken?: string | null
): Promise<PusherAuthResult> {
  const pusher = getPusherServer();
  if (!pusher) {
    return { success: false, error: "Realtime service not configured." };
  }

  const cleanSocketId = String(socketId || "").trim();
  const cleanChannel = String(channelName || "").trim();
  if (!cleanSocketId || !cleanChannel) {
    return { success: false, error: "Missing socketId or channelName." };
  }

  if (cleanChannel === "private-admin") {
    try {
      await requireAdmin();
      const auth = pusher.authorizeChannel(cleanSocketId, cleanChannel);
      return { success: true, auth };
    } catch {
      return { success: false, error: "Unauthorized" };
    }
  }

  const match = /^private-(order|quotation)-([A-Za-z0-9_-]+)$/.exec(cleanChannel);
  if (match) {
    const kind = match[1] as "order" | "quotation";
    const entityId = match[2];
    let allowed = await hasClientRequestAccess(kind, entityId, accessToken || null);
    if (!allowed) {
      const { user } = await getSessionProfile();
      allowed = user?.role === "admin" || user?.role === "owner";
    }
    if (!allowed) {
      return { success: false, error: "Unauthorized" };
    }
    const auth = pusher.authorizeChannel(cleanSocketId, cleanChannel);
    return { success: true, auth };
  }

  return { success: false, error: "Invalid channel." };
}
