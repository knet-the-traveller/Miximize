import { cache } from "react";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles, type UserRole } from "@/lib/db/schema";

const baseUrl = process.env.NEON_AUTH_BASE_URL || "https://auth.neon.tech";
const cookieSecret =
  process.env.NEON_AUTH_COOKIE_SECRET ||
  (process.env.NODE_ENV === "production"
    ? ""
    : "miximize-default-secret-at-least-32-characters-long-key-for-cookies-9923847");

if (process.env.NODE_ENV === "production" && !cookieSecret) {
  throw new Error("NEON_AUTH_COOKIE_SECRET must be set in production.");
}

export const auth = createNeonAuth({
  baseUrl,
  cookies: {
    secret: cookieSecret,
  },
});

export interface AuthUserProfile {
  id: string;
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
  phone?: string | null;
}

function parseStaffEmails() {
  const ownerEmails = (process.env.OWNER_EMAILS || "owner@miximize.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const adminEmails = (process.env.ADMIN_EMAILS || "admin@miximize.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return { ownerEmails, adminEmails };
}

function getConfiguredStaffRole(email: string, hasExistingStaff: boolean): UserRole {
  const { ownerEmails, adminEmails } = parseStaffEmails();

  if (ownerEmails.includes(email)) return "owner";
  if (adminEmails.includes(email)) return hasExistingStaff ? "admin" : "owner";
  return "customer";
}

const getSessionProfileCached = cache(async (): Promise<{
  user: AuthUserProfile | null;
  session: any | null;
}> => {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) {
    return { user: null, session: null };
  }

  try {
    const sessionResponse = await auth.getSession();
    if (!sessionResponse || !("data" in sessionResponse) || !sessionResponse.data?.user) {
      return { user: null, session: null };
    }

    const authUser = sessionResponse.data.user;
    const session = sessionResponse.data.session;
    const email = (authUser.email || "").toLowerCase().trim();
    const userId = authUser.id;

    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId));

    if (existing.length > 0) {
      const p = existing[0];
      if (p.accessRevokedAt) {
        return { user: null, session: null };
      }

      if (p.role !== "owner") {
        const { ownerEmails, adminEmails } = parseStaffEmails();
        let configuredRole: UserRole = "customer";
        if (ownerEmails.includes(email)) {
          configuredRole = "owner";
        } else if (adminEmails.includes(email)) {
          const activeAdmins = await db
            .select({ id: profiles.id })
            .from(profiles)
            .where(and(inArray(profiles.role, ["admin", "owner"]), isNull(profiles.accessRevokedAt)))
            .orderBy(asc(profiles.createdAt), asc(profiles.id))
            .limit(1);
          configuredRole = activeAdmins.length > 0 ? "admin" : "owner";
        }

        if (configuredRole !== "customer" && p.role !== configuredRole) {
          await db
            .update(profiles)
            .set({ role: configuredRole, updatedAt: new Date() })
            .where(eq(profiles.id, p.id));
          p.role = configuredRole;
        }
      }

      return {
        session,
        user: {
          id: p.id,
          userId: p.userId,
          email: p.email,
          role: p.role as UserRole,
          fullName: p.fullName,
          phone: p.phone,
        },
      };
    }

    const { ownerEmails, adminEmails } = parseStaffEmails();
    let assignedRole: UserRole = "customer";
    if (ownerEmails.includes(email)) {
      assignedRole = "owner";
    } else if (adminEmails.includes(email)) {
      const activeAdmins = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(and(inArray(profiles.role, ["admin", "owner"]), isNull(profiles.accessRevokedAt)))
        .limit(1);
      assignedRole = getConfiguredStaffRole(email, activeAdmins.length > 0);
    }

    const newProfile = await db
      .insert(profiles)
      .values({
        userId,
        email,
        role: assignedRole,
        fullName: authUser.name || email.split("@")[0] || "Miximize User",
      })
      .returning();

    const created = newProfile[0];
    return {
      session,
      user: {
        id: created.id,
        userId: created.userId,
        email: created.email,
        role: created.role as UserRole,
        fullName: created.fullName,
        phone: created.phone,
      },
    };
  } catch {
    return { user: null, session: null };
  }
});

/**
 * Checks the current session and retrieves or provisions the application profile.
 */
export async function getSessionProfile(): Promise<{
  user: AuthUserProfile | null;
  session: any | null;
}> {
  return getSessionProfileCached();
}

/**
 * Asserts that an administrator or owner session exists. Throws error if forbidden.
 */
export async function requireAdmin(): Promise<AuthUserProfile> {
  const { user } = await getSessionProfile();
  if (!user || (user.role !== "admin" && user.role !== "owner")) {
    throw new Error("FORBIDDEN: Admin privileges are required.");
  }
  return user;
}
