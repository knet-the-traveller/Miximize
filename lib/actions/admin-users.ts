"use server";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { auth, requireAdmin } from "@/lib/auth/server";

/**
 * Ensures there is a Super Admin ("owner") among active admins,
 * promoting the earliest-created active admin if none exists.
 */
async function ensureSuperAdminExists() {
  const activeAdmins = await db
    .select()
    .from(profiles)
    .where(and(inArray(profiles.role, ["admin", "owner"]), isNull(profiles.accessRevokedAt)))
    .orderBy(asc(profiles.createdAt), asc(profiles.id));

  if (activeAdmins.length > 0 && !activeAdmins.some((a) => a.role === "owner")) {
    const first = activeAdmins[0];
    await db
      .update(profiles)
      .set({ role: "owner", updatedAt: new Date() })
      .where(eq(profiles.id, first.id));
    first.role = "owner";
  }

  return activeAdmins;
}

/**
 * Fetches all active admin accounts (ordered earliest-first so Super Admin is first).
 */
export async function getAdminsAction() {
  try {
    const currentUser = await requireAdmin();
    const admins = await ensureSuperAdminExists();
    const superAdmin = admins.find((a) => a.role === "owner") || admins[0] || null;
    return {
      success: true,
      admins,
      currentAdminId: currentUser.id,
      superAdminId: superAdmin?.id || null,
      isSuperAdmin: Boolean(superAdmin && superAdmin.id === currentUser.id),
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to load admin accounts.",
      admins: [],
      currentAdminId: null,
      superAdminId: null,
      isSuperAdmin: false,
    };
  }
}

/**
 * Creates a new admin account in Neon Auth and provisions its admin profile.
 */
export async function createAdminAccountAction(input: {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
}) {
  try {
    await requireAdmin();
    const fullName = (input.fullName || "").trim();
    const email = (input.email || "").trim().toLowerCase();
    const password = input.password || "";
    const phone = (input.phone || "").trim() || null;

    if (!fullName || !email || !password) {
      return { success: false, error: "Full name, email, and password are required." };
    }
    if (password.length < 8) {
      return { success: false, error: "Password must be at least 8 characters." };
    }

    const existingActive = await db
      .select()
      .from(profiles)
      .where(and(eq(profiles.email, email), isNull(profiles.accessRevokedAt)));
    if (existingActive.length > 0) {
      return { success: false, error: "An active account with this email already exists." };
    }

    const baseUrl = process.env.NEON_AUTH_BASE_URL;
    if (!baseUrl) {
      return { success: false, error: "NEON_AUTH_BASE_URL is not configured." };
    }

    const signUpRes = await fetch(`${baseUrl.replace(/\/$/, "")}/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
      },
      body: JSON.stringify({ email, password, name: fullName }),
    });

    const signUpData = await signUpRes.json().catch(() => ({}));
    if (!signUpRes.ok || !signUpData?.user?.id) {
      return {
        success: false,
        error:
          signUpData?.message || signUpData?.error?.message || "Failed to create auth account.",
      };
    }

    const existingAdmins = await ensureSuperAdminExists();
    const assignedRole = existingAdmins.length === 0 ? "owner" : "admin";

    const [created] = await db
      .insert(profiles)
      .values({
        userId: signUpData.user.id,
        email,
        fullName,
        phone,
        role: assignedRole,
        accessRevokedAt: null,
      })
      .onConflictDoUpdate({
        target: profiles.email,
        set: {
          userId: signUpData.user.id,
          fullName,
          phone,
          role: assignedRole,
          accessRevokedAt: null,
          updatedAt: new Date(),
        },
      })
      .returning();

    return { success: true, admin: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to create admin account." };
  }
}

/**
 * Changes password for the current admin (using currentPassword) or, for Super Admin only,
 * resets another active admin's password.
 */
export async function changeAdminPasswordAction(input: {
  targetProfileId: string;
  currentPassword?: string;
  newPassword: string;
}) {
  try {
    const currentUser = await requireAdmin();
    const newPassword = input.newPassword || "";
    if (newPassword.length < 8) {
      return { success: false, error: "New password must be at least 8 characters." };
    }

    if (input.targetProfileId === currentUser.id) {
      if (!input.currentPassword) {
        return {
          success: false,
          error: "Current password is required to change your own password.",
        };
      }
      const res: any = await auth.changePassword({
        currentPassword: input.currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      if (res?.error) {
        return { success: false, error: res.error.message || "Failed to change password." };
      }
      return { success: true };
    }

    const admins = await ensureSuperAdminExists();
    const superAdmin = admins.find((a) => a.role === "owner") || admins[0];
    if (!superAdmin || superAdmin.id !== currentUser.id) {
      return {
        success: false,
        error: "Only the Super Admin can change another administrator's password.",
      };
    }

    const [target] = await db
      .select()
      .from(profiles)
      .where(
        and(
          eq(profiles.id, input.targetProfileId),
          inArray(profiles.role, ["admin", "owner"]),
          isNull(profiles.accessRevokedAt)
        )
      );
    if (!target) {
      return { success: false, error: "Admin account not found." };
    }

    const res: any = await auth.admin.setUserPassword({
      userId: target.userId,
      newPassword,
    });
    if (res?.error) {
      return {
        success: false,
        error: res.error.message || "Failed to update admin password.",
      };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update password." };
  }
}

/**
 * Deletes/revokes an admin account. Only the Super Admin ("owner") may delete admin accounts.
 */
export async function deleteAdminAccountAction(targetProfileId: string) {
  try {
    const currentUser = await requireAdmin();
    const admins = await ensureSuperAdminExists();
    const superAdmin = admins.find((a) => a.role === "owner") || admins[0];

    if (!superAdmin || superAdmin.id !== currentUser.id) {
      return { success: false, error: "Only the Super Admin can delete admin accounts." };
    }

    const target = admins.find((a) => a.id === targetProfileId);
    if (!target) {
      return { success: false, error: "Admin account not found." };
    }

    if (admins.length <= 1) {
      return { success: false, error: "Cannot delete the only remaining admin account." };
    }

    await db
      .update(profiles)
      .set({
        accessRevokedAt: new Date(),
        role: "customer",
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, target.id));

    try {
      await auth.admin.removeUser({ userId: target.userId });
    } catch {
      // Access is already revoked in profiles
    }

    const remaining = await ensureSuperAdminExists();
    const nextSuperAdmin = remaining.find((a) => a.role === "owner") || remaining[0] || null;

    return {
      success: true,
      selfDeleted: target.id === currentUser.id,
      nextSuperAdminId: nextSuperAdmin?.id || null,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to delete admin account." };
  }
}
