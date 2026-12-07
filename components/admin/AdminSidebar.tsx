"use client";

import React from "react";
import { LogOut, Menu, X } from "lucide-react";
import { BRAND_ASSETS } from "@/lib/constants/catalog";
import { signOut } from "@/lib/auth/client";
import type { AdminTabId } from "@/components/admin/types";
import type { RealtimeConnectionState } from "@/hooks/use-realtime-channel";

export interface AdminNavItem {
  id: AdminTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface AdminSidebarProps {
  navItems: AdminNavItem[];
  activeTab: AdminTabId;
  activeNavLabel: string;
  mobileNavOpen: boolean;
  realtimeState: RealtimeConnectionState;
  onSelectTab: (tab: AdminTabId) => void;
  onToggleMobileNav: () => void;
  onCloseMobileNav: () => void;
}

function RealtimeDot({ state }: { state: RealtimeConnectionState }) {
  return (
    <span
      className={`inline-block w-1.5 h-1.5 rounded-full ${
        state === "live"
          ? "bg-emerald-400"
          : state === "fallback"
          ? "bg-amber-400"
          : "bg-neutral-500"
      }`}
      title={
        state === "live"
          ? "Realtime connected (Pusher)"
          : state === "fallback"
          ? "Realtime fallback (SSE)"
          : "Connecting realtime..."
      }
    />
  );
}

export function AdminSidebar({
  navItems,
  activeTab,
  activeNavLabel,
  mobileNavOpen,
  realtimeState,
  onSelectTab,
  onToggleMobileNav,
  onCloseMobileNav,
}: AdminSidebarProps) {
  const handleLogout = async () => {
    await signOut();
    window.location.href = "/admin/login";
  };

  const renderNavLinks = (closeOnSelect: boolean) => (
    <nav className="p-3 space-y-1">
      {navItems.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => {
              onSelectTab(tab.id);
              if (closeOnSelect) onCloseMobileNav();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
              isActive
                ? "bg-accent text-white font-semibold"
                : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
            }`}
          >
            <div className="flex items-center gap-3">
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </div>
            {tab.badge && tab.badge > 0 ? (
              <span className={`text-xs px-2 py-0.5 ${isActive ? "text-white" : "text-accent"}`}>
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* MOBILE TOP BAR (< md) */}
      <header className="sticky top-0 z-40 md:hidden bg-neutral-900 text-white border-b border-neutral-800 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={BRAND_ASSETS.logo}
            alt="Miximize"
            className="w-8 h-8 object-cover border border-neutral-700 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-serif text-base font-semibold text-white leading-tight truncate">
              {activeNavLabel}
            </h2>
            <p className="text-[9px] uppercase tracking-[0.16em] text-accent flex items-center gap-1.5">
              <span>Miximize Admin</span>
              <RealtimeDot state={realtimeState} />
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleMobileNav}
          aria-label="Toggle admin navigation"
          className="p-2 text-white shrink-0"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* MOBILE SLIDE-OVER DRAWER (< md) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobileNav}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-neutral-900 text-white h-full flex flex-col justify-between border-r border-neutral-800 overflow-y-auto shadow-2xl">
            <div>
              <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={BRAND_ASSETS.logo}
                    alt="Miximize"
                    className="w-9 h-9 object-cover border border-neutral-700"
                  />
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-white leading-tight">
                      Admin Console
                    </h2>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-accent">
                      Miximize Operations
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseMobileNav}
                  aria-label="Close navigation"
                  className="p-1.5 text-neutral-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderNavLinks(true)}
            </div>

            <div className="p-3 border-t border-neutral-800">
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* DESKTOP SIDEBAR NAVIGATION (md+) */}
      <aside className="hidden md:flex md:w-64 bg-neutral-900 text-white shrink-0 flex-col justify-between border-r border-neutral-800 sticky top-0 self-start h-screen overflow-y-auto">
        <div>
          <div className="p-6 border-b border-neutral-800">
            <div className="flex items-center gap-3">
              <img
                src={BRAND_ASSETS.logo}
                alt="Miximize"
                className="w-10 h-10 object-cover border border-neutral-700"
              />
              <div>
                <h2 className="font-serif text-xl font-semibold text-white leading-tight tracking-wide">
                  Admin Console
                </h2>
                <p className="text-[10px] uppercase tracking-[0.18em] text-accent mt-0.5 flex items-center gap-1.5">
                  <span>Miximize Operations</span>
                  <RealtimeDot state={realtimeState} />
                </p>
              </div>
            </div>
          </div>
          {renderNavLinks(false)}
        </div>

        <div className="p-3 border-t border-neutral-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
