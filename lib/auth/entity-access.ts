import { getSessionProfile, type AuthUserProfile } from "@/lib/auth/server";
import { hasClientRequestAccess, type RequestKind } from "@/lib/auth/client-token";

export interface EntityAccessContext {
  user: AuthUserProfile | null;
  isStaff: boolean;
  hasAccess: boolean;
}

/**
 * Resolves whether the caller has access to an order or quotation either via
 * an authenticated staff session or a verified client token / signed cookie.
 */
export async function resolveEntityAccess(
  kind: RequestKind,
  entityId: string,
  accessToken?: string | null
): Promise<EntityAccessContext> {
  const { user } = await getSessionProfile();
  const isStaff = user?.role === "admin" || user?.role === "owner";
  const hasAccess = isStaff || (await hasClientRequestAccess(kind, entityId, accessToken));
  return { user, isStaff, hasAccess };
}
