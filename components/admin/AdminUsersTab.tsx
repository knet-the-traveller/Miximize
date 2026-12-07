"use client";

import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import { signOut } from "@/lib/auth/client";
import {
  getAdminsAction,
  createAdminAccountAction,
  changeAdminPasswordAction,
  deleteAdminAccountAction,
} from "@/lib/actions/admin-users";

interface AdminUsersTabProps {
  adminsList: any[];
  currentAdminId: string | null;
  superAdminId: string | null;
  isSuperAdmin: boolean;
  onAdminsUpdated: (data: {
    admins: any[];
    currentAdminId: string | null;
    superAdminId: string | null;
    isSuperAdmin: boolean;
  }) => void;
}

export function AdminUsersTab({
  adminsList,
  currentAdminId,
  superAdminId,
  isSuperAdmin,
  onAdminsUpdated,
}: AdminUsersTabProps) {
  const [createAdminModalOpen, setCreateAdminModalOpen] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const [passwordModalAdmin, setPasswordModalAdmin] = useState<any | null>(null);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [changingPassword, setChangingPassword] = useState(false);

  const refreshAdmins = async () => {
    const refreshed = await getAdminsAction();
    if (refreshed?.admins) {
      onAdminsUpdated({
        admins: refreshed.admins,
        currentAdminId: refreshed.currentAdminId || null,
        superAdminId: refreshed.superAdminId || null,
        isSuperAdmin: Boolean(refreshed.isSuperAdmin),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">Admin Management</h1>
          <p className="text-sm text-neutral-500">
            Manage administrator accounts, passwords, and Super Admin privileges. Only the Super Admin
            can delete admin accounts.
          </p>
        </div>
        <button
          onClick={() => {
            setNewAdminForm({ fullName: "", email: "", phone: "", password: "" });
            setCreateAdminModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-900 text-white text-xs font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create Admin Account
        </button>
      </div>

      <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 text-neutral-500 font-medium border-b border-neutral-100">
              <tr>
                <th className="px-4 py-3">Admin Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Joined Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {adminsList.map((admin) => {
                const isRowSuperAdmin = admin.id === superAdminId || admin.role === "owner";
                const isSelf = admin.id === currentAdminId;
                return (
                  <tr key={admin.id} className="hover:bg-neutral-50/50">
                    <td className="px-4 py-3 font-semibold text-neutral-900">
                      {admin.fullName}
                      {isSelf && (
                        <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{admin.email}</td>
                    <td className="px-4 py-3 text-neutral-600">{admin.phone || "N/A"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          isRowSuperAdmin
                            ? "bg-white text-accent border border-accent"
                            : "bg-white border border-neutral-900 text-neutral-900"
                        }`}
                      >
                        {isRowSuperAdmin ? "Super Admin" : "Admin"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-500">{formatDate(admin.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {(isSelf || isSuperAdmin) && (
                          <button
                            onClick={() => {
                              setPasswordModalAdmin(admin);
                              setPasswordForm({
                                currentPassword: "",
                                newPassword: "",
                                confirmPassword: "",
                              });
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-neutral-900 bg-white hover:bg-neutral-900 hover:text-white rounded border border-neutral-900"
                          >
                            Change Password
                          </button>
                        )}
                        {isSuperAdmin && adminsList.length > 1 && (
                          <button
                            onClick={async () => {
                              const confirmMsg = isSelf
                                ? "Delete your Super Admin account? Super Admin privileges will automatically pass to the next earliest admin, and you will be signed out."
                                : `Delete admin account "${admin.fullName}" (${admin.email})?`;
                              if (!window.confirm(confirmMsg)) return;
                              const res = await deleteAdminAccountAction(admin.id);
                              if (!res.success) {
                                toast.error(res.error || "Failed to delete admin account.");
                                return;
                              }
                              toast.success("Admin account deleted.");
                              if (res.selfDeleted) {
                                await signOut();
                                window.location.href = "/admin/login";
                                return;
                              }
                              await refreshAdmins();
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-destructive bg-white hover:bg-destructive hover:text-white rounded border border-destructive"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Admin Modal */}
      {createAdminModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-neutral-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">Create Admin Account</h2>
              <button
                onClick={() => setCreateAdminModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={newAdminForm.fullName}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Juan Dela Cruz"
                  className="w-full p-2 border border-neutral-300 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Email</label>
                <input
                  type="email"
                  value={newAdminForm.email}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="admin@miximize.com"
                  className="w-full p-2 border border-neutral-300 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">Phone (optional)</label>
                <input
                  type="text"
                  value={newAdminForm.phone}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="0917..."
                  className="w-full p-2 border border-neutral-300 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">
                  Initial Password (min 8 chars)
                </label>
                <input
                  type="password"
                  value={newAdminForm.password}
                  onChange={(e) => setNewAdminForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full p-2 border border-neutral-300 rounded"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCreateAdminModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={creatingAdmin}
                onClick={async () => {
                  setCreatingAdmin(true);
                  const res = await createAdminAccountAction(newAdminForm);
                  setCreatingAdmin(false);
                  if (!res.success) {
                    toast.error(res.error || "Failed to create admin account.");
                    return;
                  }
                  toast.success("Admin account created!");
                  setCreateAdminModalOpen(false);
                  await refreshAdmins();
                }}
                className="px-4 py-2 text-xs font-semibold bg-neutral-950 hover:bg-neutral-900 text-white rounded-lg disabled:opacity-50"
              >
                {creatingAdmin ? "Creating..." : "Create Admin"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {passwordModalAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl border border-neutral-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">
                Change Password — {passwordModalAdmin.fullName}
              </h2>
              <button
                onClick={() => setPasswordModalAdmin(null)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              {passwordModalAdmin.id === currentAdminId && (
                <div>
                  <label className="block font-medium text-neutral-700 mb-1">Current Password</label>
                  <input
                    type="password"
                    value={passwordForm.currentPassword}
                    onChange={(e) =>
                      setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
                    }
                    placeholder="••••••••"
                    className="w-full p-2 border border-neutral-300 rounded"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium text-neutral-700 mb-1">
                  New Password (min 8 chars)
                </label>
                <input
                  type="password"
                  value={passwordForm.newPassword}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full p-2 border border-neutral-300 rounded"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                  }
                  placeholder="••••••••"
                  className="w-full p-2 border border-neutral-300 rounded"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPasswordModalAdmin(null)}
                className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                disabled={changingPassword}
                onClick={async () => {
                  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
                    toast.error("Passwords do not match.");
                    return;
                  }
                  setChangingPassword(true);
                  const res = await changeAdminPasswordAction({
                    targetProfileId: passwordModalAdmin.id,
                    currentPassword: passwordForm.currentPassword || undefined,
                    newPassword: passwordForm.newPassword,
                  });
                  setChangingPassword(false);
                  if (!res.success) {
                    toast.error(res.error || "Failed to update password.");
                    return;
                  }
                  toast.success("Password updated successfully.");
                  setPasswordModalAdmin(null);
                }}
                className="px-4 py-2 text-xs font-semibold bg-neutral-950 hover:bg-neutral-900 text-white rounded-lg disabled:opacity-50"
              >
                {changingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
