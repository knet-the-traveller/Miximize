"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, MessageCircle, X } from "lucide-react";
import { BodyPortal } from "@/components/chat/BodyPortal";
import { EntityChat, type EntityChatProps } from "@/components/chat/EntityChat";
import { useChatUnread } from "@/hooks/use-chat-unread";

type FloatingChatProps = Omit<
  EntityChatProps,
  "variant" | "headerLeading" | "headerAction" | "scrollKey" | "onMessagesChange" | "sectionClassName"
>;

/**
 * Floating chat launcher plus a slide-out conversation panel.
 *
 * - Desktop: an orange button at the bottom-right opens a panel on the right edge. The page
 *   behind stays visible and usable.
 * - Phones: the panel fills the screen and follows the visible area, so the on-screen keyboard
 *   never covers the message box.
 *
 * The chat is mounted once and only hidden when closed. That keeps the conversation, realtime
 * connection, unread count, and any half-typed message alive between opens.
 */
export function FloatingChat(props: FloatingChatProps) {
  const { kind, entityId, title } = props;

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);

  const asideRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const hasOpenedRef = useRef(false);

  const unread = useChatUnread({ kind, entityId, messages, isOpen: open, loading });

  // Escape closes the drawer (unless an image preview is open on top of it).
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector("[data-chat-lightbox]")) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Move focus into the panel when it opens and back to the launcher when it closes.
  useEffect(() => {
    if (open) {
      hasOpenedRef.current = true;
      // The panel is still "hidden" for the first instant of its slide-in, and a hidden
      // element can't take focus, so wait a moment.
      const timer = window.setTimeout(() => {
        asideRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => window.clearTimeout(timer);
    }
    if (hasOpenedRef.current) {
      launcherRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  // Phones: stop the page behind from scrolling, and size the panel to the visible area so the
  // keyboard does not cover the message box.
  useEffect(() => {
    if (!open) return;
    const phone = window.matchMedia("(max-width: 639px)");
    if (!phone.matches) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const vv = window.visualViewport;
    const update = () => {
      if (vv) setViewport({ height: vv.height, top: vv.offsetTop });
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);

    return () => {
      document.body.style.overflow = previousOverflow;
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      setViewport(null);
    };
  }, [open]);

  const badgeText = unread > 9 ? "9+" : String(unread);
  const launcherLabel =
    unread > 0
      ? `Open chat with Miximize Marketing, ${unread} unread message${unread === 1 ? "" : "s"}`
      : "Open chat with Miximize Marketing";

  const panelStyle = viewport
    ? ({
        "--chat-vh": `${viewport.height}px`,
        "--chat-top": `${viewport.top}px`,
      } as React.CSSProperties)
    : undefined;

  return (
    <BodyPortal>
      <div className="print:hidden">
        {/* Launcher */}
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label={launcherLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          inert={open}
          className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[44] inline-flex h-14 w-14 items-center justify-center gap-2.5 bg-accent text-white shadow-md transition duration-200 hover:bg-accent-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 motion-reduce:transition-none sm:bottom-6 sm:right-6 sm:w-auto sm:px-5 ${
            open ? "pointer-events-none scale-95 opacity-0" : ""
          }`}
        >
          <MessageCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span className="type-label hidden text-white sm:inline">Chat with us</span>
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center bg-neutral-900 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white"
            >
              {badgeText}
            </span>
          )}
        </button>

        {/* Drawer: right-side panel on desktop, full screen on phones */}
        <aside
          ref={asideRef}
          role="dialog"
          aria-label={`Chat with ${title}`}
          tabIndex={-1}
          inert={!open}
          data-chat-drawer
          style={panelStyle}
          className={`fixed inset-x-0 top-[var(--chat-top,0px)] z-[45] flex h-[var(--chat-vh,100dvh)] flex-col overflow-hidden bg-white shadow-xl outline-none transition-[transform,visibility] duration-300 ease-out motion-reduce:transition-none sm:inset-x-auto sm:right-0 sm:top-0 sm:h-dvh sm:w-[420px] sm:max-w-[calc(100vw-1.5rem)] sm:border-l sm:border-neutral-200 ${
            open ? "visible translate-x-0" : "invisible translate-x-full"
          }`}
        >
          <EntityChat
            {...props}
            variant="drawer"
            scrollKey={open}
            onMessagesChange={(next, isLoading) => {
              setMessages(next);
              setLoading(isLoading);
            }}
            headerLeading={
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat and go back"
                className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center text-neutral-900 transition-colors hover:bg-neutral-100 sm:hidden"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            }
            headerAction={
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="hidden h-10 w-10 shrink-0 items-center justify-center text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-900 sm:flex"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            }
          />
        </aside>
      </div>
    </BodyPortal>
  );
}
