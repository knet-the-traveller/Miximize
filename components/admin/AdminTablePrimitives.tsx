"use client";

import React, { useEffect, useRef } from "react";
import { getAdminStatusBadge } from "./types";

export interface AdminStatusTabItem<T extends string = string> {
  id: T;
  label: string;
  count: number;
}

interface AdminStatusTabsProps<T extends string = string> {
  tabs: AdminStatusTabItem<T>[];
  activeTab: string;
  onSelect: (tabId: T) => void;
  ariaLabel: string;
}

/**
 * Horizontally scrollable status tab bar with count pills and orange active underline.
 */
export function AdminStatusTabs<T extends string = string>({
  tabs,
  activeTab,
  onSelect,
  ariaLabel,
}: AdminStatusTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1 border-b border-neutral-200 overflow-x-auto no-scrollbar"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(tab.id)}
            className={`relative inline-flex items-center gap-1.5 px-3 py-2.5 text-xs whitespace-nowrap shrink-0 transition-colors ${
              isActive
                ? "text-neutral-900 font-bold after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:bg-accent"
                : "text-neutral-500 font-medium hover:text-neutral-800 hover:after:content-[''] hover:after:absolute hover:after:left-0 hover:after:right-0 hover:after:bottom-0 hover:after:h-[2px] hover:after:bg-neutral-300"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] tabular-nums ${
                isActive
                  ? "bg-accent/10 text-accent font-semibold"
                  : "bg-neutral-100 text-neutral-600 font-medium"
              }`}
            >
              {tab.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface AdminStatusBadgeProps {
  status: string | null | undefined;
  compact?: boolean;
}

/**
 * Soft pill status badge with colored dot driven by the shared ADMIN_STATUS_BADGE_MAP.
 */
export function AdminStatusBadge({ status, compact = false }: AdminStatusBadgeProps) {
  const style = getAdminStatusBadge(status);
  return (
    <span
      style={{
        backgroundColor: style.bgHex,
        color: style.textHex,
      }}
      className={`inline-flex items-center gap-1.5 rounded-full font-medium text-[11px] whitespace-nowrap ${
        compact ? "px-2.5 py-0.5" : "px-2.5 py-1"
      } ${style.badge}`}
    >
      <span
        style={{ backgroundColor: style.dotHex }}
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`}
      />
      <span>{style.label}</span>
    </span>
  );
}

export interface OverflowMenuPosition {
  rowId: string;
  top: number;
  right: number;
  openUpward: boolean;
}

export interface OverflowMenuActionItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

interface AdminRowOverflowMenuProps {
  menu: OverflowMenuPosition | null;
  triggerAttrName: string;
  items: OverflowMenuActionItem[];
  onClose: () => void;
}

/**
 * Floating fixed-position overflow menu that never clips inside table scroll containers
 * and closes automatically on outside click, Escape key, scroll, or window resize.
 */
export function AdminRowOverflowMenu({
  menu,
  triggerAttrName,
  items,
  onClose,
}: AdminRowOverflowMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (target.closest(`[${triggerAttrName}="${menu.rowId}"]`)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const handleViewportChange = () => {
      onClose();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [menu, triggerAttrName, onClose]);

  if (!menu || items.length === 0) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      style={{
        position: "fixed",
        top: menu.top,
        right: menu.right,
        transform: menu.openUpward ? "translateY(-100%)" : undefined,
      }}
      className="z-50 min-w-[152px] bg-white border border-neutral-200 rounded-sm shadow-lg py-1"
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.onClick();
          }}
          className={`w-full px-3 py-1.5 text-left text-xs font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50 ${
            item.destructive
              ? "text-destructive hover:bg-red-50"
              : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
          }`}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Computes fixed-position anchor coordinates for a row overflow menu trigger button.
 */
export function computeOverflowMenuPosition(
  triggerEl: HTMLElement,
  rowId: string,
  estimatedMenuHeight = 124
): OverflowMenuPosition {
  const rect = triggerEl.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const openUpward = spaceBelow < estimatedMenuHeight;
  return {
    rowId,
    top: openUpward ? rect.top - 4 : rect.bottom + 4,
    right: Math.max(8, window.innerWidth - rect.right),
    openUpward,
  };
}
