import { createNeonAuth } from "@neondatabase/auth/next/server";
import { db } from "@/lib/db";
import { profiles, type UserRole } from "@/lib/db/schema";
import { eq, inArray, isNull, asc } from "drizzle-orm";

const baseUrl = process.env.NEON_AUTH_BASE_URL || "https://auth.neon.tech";
const cookieSecret =
  process.env.NEON_AUTH_COOKIE_SECRET ||
  "miximize-default-secret-at-least-32-characters-long-key-for-cookies-9923847";

export const auth = createNeonAuth({
  baseUrl,
  cookies: {
    secret: cookieSecret,
  },
});

export interface AuthUserProfile {
  id: string; // Database profile UUID
  userId: string; // Neon Auth user ID
  email: string;
  role: UserRole;
  fullName: string;
  company?: string | null;
  phone?: string | null;
  street?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
}

/**
 * Checks the current session and retrieves or provisions the application profile.
 */
export async function getSessionProfile(): Promise<{
  user: AuthUserProfile | null;
  session: any | null;
}> {
  // Browsing and submitting an initial quotation are supported before Neon Auth is
  // configured. Avoid a slow, failing upstream request to the placeholder endpoint.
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

    const ownerEmails = (process.env.OWNER_EMAILS || "owner@miximize.com")
      .split(",")
      .map((e) => e.trim().toLowerCase());
    const adminEmails = (process.env.ADMIN_EMAILS || "admin@miximize.com")
      .split(",")
      .map((e) => e.trim().toLowerCase());

    const activeAdmins = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(inArray(profiles.role, ["admin", "owner"]))
      .orderBy(asc(profiles.createdAt), asc(profiles.id))
      .limit(1);

    const designatedRole: UserRole = ownerEmails.includes(email)
      ? "owner"
      : activeAdmins.length === 0
        ? "owner"
        : "admin";

    // Lookup profile in DB
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId));

    if (existing.length > 0) {
      const p = existing[0];
      if (p.accessRevokedAt) {
        return { user: null, session: null };
      }
      // Sync owner/admin promotion if newly added to OWNER_EMAILS or ADMIN_EMAILS
      if (p.role !== designatedRole && p.role !== "owner") {
        await db
          .update(profiles)
          .set({ role: designatedRole, updatedAt: new Date() })
          .where(eq(profiles.id, p.id));
        p.role = designatedRole;
      }

      return {
        session,
        user: {
          id: p.id,
          userId: p.userId,
          email: p.email,
          role: p.role as UserRole,
          fullName: p.fullName,
          company: p.company,
          phone: p.phone,
          street: p.street,
          city: p.city,
          region: p.region,
          postalCode: p.postalCode,
        },
      };
    }

    // Provision profile on first login
    const newProfile = await db
      .insert(profiles)
      .values({
        userId,
        email,
        role: designatedRole,
        fullName: authUser.name || email.split("@")[0] || "Miximize Customer",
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
        company: created.company,
        phone: created.phone,
        street: created.street,
        city: created.city,
        region: created.region,
        postalCode: created.postalCode,
      },
    };
  } catch (error) {
    // If DB is unreachable or auth throws, fail gracefully
    return { user: null, session: null };
  }
}

/**
 * Asserts that a customer session exists. Throws error if unauthorized.
 */
export async function requireCustomer(): Promise<AuthUserProfile> {
  const { user } = await getSessionProfile();
  if (!user) {
    throw new Error("UNAUTHORIZED: Customer login is required.");
  }
  return user;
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

/**
 * Asserts that an Owner / Authorized Approver session exists (for OWNER ONLY workflow gates).
 */
export async function requireOwner(): Promise<AuthUserProfile> {
  const { user } = await getSessionProfile();
  if (!user || user.role !== "owner") {
    throw new Error("FORBIDDEN: Owner authorization is required for this action.");
  }
  return user;
}
