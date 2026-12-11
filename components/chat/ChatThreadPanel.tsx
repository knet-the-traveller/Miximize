"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ImagePlus,
  Images,
  Loader2,
  Send,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import { BodyPortal } from "@/components/chat/BodyPortal";
import type { ChatAttachment } from "@/lib/db/schema";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_MSG = 4;

interface PendingUpload {
  localId: string;
  previewUrl: string;
  fileName: string;
  uploading: boolean;
  attachment?: ChatAttachment;
}

export interface ChatThreadMessage {
  id: string;
  senderRole: string;
  body: string;
  attachments?: ChatAttachment[];
  createdAt: string | Date;
}

interface ChatThreadPanelProps {
  kind: "order" | "quotation";
  entityId: string;
  accessToken?: string | null;
  viewerRole: "customer" | "admin";
  otherPartyLabel?: string;
  messages: ChatThreadMessage[];
  referenceImages?: ChatAttachment[];
  loading?: boolean;
  emptyText?: string;
  placeholder?: string;
  maxListHeightClass?: string;
  /**
   * "inline" (default): a stacked block with a height-limited message list.
   * "fill": fills its parent's height. The message list scrolls on its own and the composer
   * stays pinned at the bottom. Used by the chat drawer.
   */
  layout?: "inline" | "fill";
  /** Changing this value scrolls the message list to the newest message (e.g. when the drawer opens). */
  scrollKey?: unknown;
  onOpenQuotation?: (quotationId: string, accessToken?: string | null) => void;
  onSendMessage: (
    body: string,
    attachments: ChatAttachment[]
  ) => Promise<boolean>;
}

/**
 * Shared two-way chat thread with pinned customer reference images,
 * multi-image uploads, and click-to-zoom lightbox.
 */
export function ChatThreadPanel({
  kind,
  entityId,
  accessToken,
  viewerRole,
  otherPartyLabel,
  messages,
  referenceImages = [],
  loading = false,
  emptyText = "No messages yet. Send a message or image below.",
  placeholder = "Write a message…",
  maxListHeightClass = "max-h-72",
  layout = "inline",
  scrollKey,
  onOpenQuotation,
  onSendMessage,
}: ChatThreadPanelProps) {
  const fill = layout === "fill";
  const [composerFocused, setComposerFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [sending, setSending] = useState(false);
  const [refsExpanded, setRefsExpanded] = useState(true);
  const [lightboxUrl, setLightboxUrl] = useState<{ url: string; label?: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pendingUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = pendingUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, entityId, scrollKey, loading]);

  // In the drawer the text box grows with what is typed (up to a limit), then scrolls.
  useEffect(() => {
    const el = textareaRef.current;
    if (!fill || !el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [body, fill]);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxUrl]);

  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;

    const remaining = MAX_ATTACHMENTS_PER_MSG - pending.length;
    if (remaining <= 0) {
      toast.error(`You can attach up to ${MAX_ATTACHMENTS_PER_MSG} images per message.`);
      return;
    }

    const selected = files.slice(0, remaining);
    const validFiles: File[] = [];
    for (const file of selected) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
        toast.error(`"${file.name}" must be a PNG, JPG, WEBP, or GIF image.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`"${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      validFiles.push(file);
    }

    await Promise.all(
      validFiles.map(async (file) => {
        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const previewUrl = URL.createObjectURL(file);
        pendingUrlsRef.current.add(previewUrl);
        setPending((prev) => [
          ...prev,
          { localId, previewUrl, fileName: file.name, uploading: true },
        ]);

        const data = await uploadFileToCloudinary(file, "chat", {
          kind,
          entityId,
          accessToken,
        });

        if (!data.success || !data.url) {
          setPending((prev) => prev.filter((p) => p.localId !== localId));
          URL.revokeObjectURL(previewUrl);
          pendingUrlsRef.current.delete(previewUrl);
          toast.error(data.error || `Failed to upload ${file.name}.`);
          return;
        }

        setPending((prev) =>
          prev.map((p) =>
            p.localId === localId
              ? {
                  ...p,
                  uploading: false,
                  attachment: {
                    url: data.url!,
                    publicId: data.publicId || null,
                    uploadId: data.uploadId || null,
                    fileName: data.fileName || file.name,
                  },
                }
              : p
          )
        );
      })
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    uploadFiles(files);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFiles: File[] = [];
    for (const item of Array.from(e.clipboardData.items || [])) {
      if (item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      uploadFiles(imageFiles);
    }
  };

  const removePending = (localId: string) => {
    setPending((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        pendingUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((p) => p.localId !== localId);
    });
  };

  const isUploadingAny = pending.some((p) => p.uploading);
  const readyAttachments = pending
    .map((p) => p.attachment)
    .filter((a): a is ChatAttachment => Boolean(a));
  const canSend = !sending && !isUploadingAny && (Boolean(body.trim()) || readyAttachments.length > 0);

  const submitMessage = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const ok = await onSendMessage(body, readyAttachments);
      if (ok) {
        for (const p of pending) {
          URL.revokeObjectURL(p.previewUrl);
          pendingUrlsRef.current.delete(p.previewUrl);
        }
        setPending([]);
        setBody("");
      }
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMessage();
  };

  const isMine = (senderRole: string) => {
    if (viewerRole === "admin") {
      return senderRole === "admin" || senderRole === "owner";
    }
    return senderRole === "customer";
  };

  return (
    <div className={fill ? "flex h-full min-h-0 flex-col" : "space-y-3"}>
      {/* Pinned Reference Images Bar */}
      {referenceImages.length > 0 && (
        <div
          className={`rounded-xl border border-neutral-900 bg-white p-2.5 ${
            // In the drawer, hide it on phones while typing so the keyboard leaves room for messages.
            fill ? `mx-3 mt-3 mb-1 shrink-0 ${composerFocused ? "max-sm:hidden" : ""}` : ""
          }`}
        >
          <button
            type="button"
            onClick={() => setRefsExpanded((v) => !v)}
            className="w-full flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-900">
              <Images className="w-3.5 h-3.5 text-accent" />
              <span>
                {referenceImages.some((img) => img.kind)
                  ? `Pinned Customer Images (${referenceImages.filter((img) => img.kind === "logo").length} logo · ${referenceImages.filter((img) => img.kind !== "logo").length} reference)`
                  : `Pinned Customer Reference Images (${referenceImages.length})`}
              </span>
            </div>
            <span className="text-neutral-900">
              {refsExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {refsExpanded && (
            <div className={`mt-2 flex gap-2 ${fill ? "overflow-x-auto pb-1" : "flex-wrap"}`}>
              {referenceImages.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  onClick={() =>
                    setLightboxUrl({
                      url: img.url,
                      label:
                        (img.kind === "logo" ? "Company logo: " : img.kind === "reference" ? "Design reference: " : "") +
                        (img.fileName || `Reference Image ${idx + 1}`),
                    })
                  }
                  className="group relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-200 bg-white shrink-0 hover:ring-2 hover:ring-neutral-900 transition"
                  title={`${img.kind === "logo" ? "Company logo: " : img.kind === "reference" ? "Design reference: " : ""}${img.fileName || `Reference ${idx + 1}`}`}
                >
                  <img
                    src={img.url}
                    alt={img.fileName || `Reference ${idx + 1}`}
                    className={`w-full h-full ${img.kind === "logo" ? "object-contain" : "object-cover"}`}
                  />
                  {img.kind && (
                    <span
                      className={`absolute left-0 top-0 px-1 py-0.5 text-[8px] font-bold uppercase leading-none tracking-wider text-white ${
                        img.kind === "logo" ? "bg-accent" : "bg-neutral-900"
                      }`}
                    >
                      {img.kind === "logo" ? "Logo" : "Ref"}
                    </span>
                  )}
                  <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition">
                    <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages Feed */}
      <div
        ref={scrollRef}
        className={
          fill
            ? "min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 space-y-3"
            : `min-h-28 ${maxListHeightClass} overflow-y-auto p-3 space-y-3`
        }
      >
        {loading ? (
          <p className="text-xs text-neutral-400 text-center py-6">Loading conversation…</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-neutral-500 text-center py-6">{emptyText}</p>
        ) : (
          messages.map((message) => {
            const mine = isMine(message.senderRole);
            const atts = Array.isArray(message.attachments) ? message.attachments : [];
            const isAutoOrderUpdate =
              (message.senderRole === "admin" || message.senderRole === "owner") &&
              typeof message.body === "string" &&
              (message.body.startsWith("Order update:") ||
                message.body.startsWith("Miximize Marketing shared new photos for your order "));
            const isAutoQuoteUpdate =
              typeof message.body === "string" && message.body.startsWith("Quote update:");
            const autoUpdateLabel = isAutoQuoteUpdate
              ? "Quote update"
              : isAutoOrderUpdate
                ? "Order update"
                : null;

            let displayBody = typeof message.body === "string" ? message.body : "";
            let quoteActionLink: {
              href: string;
              quotationId: string;
              token: string | null;
            } | null = null;
            if (isAutoQuoteUpdate && displayBody) {
              const rawLines = displayBody.split("\n");
              const keptLines: string[] = [];
              for (const line of rawLines) {
                const match = line.match(
                  /^View quotation:\s*(\/quotations\/([^?\s]+)(?:\?([^\s]*))?)$/i
                );
                if (match && !quoteActionLink) {
                  const href = match[1];
                  const parsedQuotationId = decodeURIComponent(match[2]);
                  const queryStr = match[3] || "";
                  const parsedToken = queryStr
                    ? new URLSearchParams(queryStr).get("access")
                    : null;
                  quoteActionLink = {
                    href,
                    quotationId: parsedQuotationId,
                    token: parsedToken,
                  };
                } else {
                  keptLines.push(line);
                }
              }
              displayBody = keptLines.join("\n").trim();
            }

            const bubbleClass = mine
              ? viewerRole === "admin"
                ? "bg-neutral-900 text-white"
                : "bg-primary text-white"
              : "bg-white border border-neutral-200 text-neutral-800 shadow-sm";

            return (
              <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs space-y-2 ${bubbleClass}`}>
                  {autoUpdateLabel && (
                    <div className="flex items-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase ${
                          mine
                            ? "bg-white/15 text-white/90"
                            : "bg-orange-50 text-accent"
                        }`}
                      >
                        {autoUpdateLabel}
                      </span>
                    </div>
                  )}
                  {atts.length > 0 && (
                    <div
                      className={`grid gap-1.5 ${
                        atts.length === 1 ? "grid-cols-1" : "grid-cols-2"
                      }`}
                    >
                      {atts.map((att, idx) => (
                        <button
                          key={`${att.url}-${idx}`}
                          type="button"
                          onClick={() =>
                            setLightboxUrl({
                              url: att.url,
                              label: att.fileName || "Chat attachment",
                            })
                          }
                          className="group relative overflow-hidden rounded-lg border border-black/10 bg-black/5 block text-left"
                        >
                          <img
                            src={att.url}
                            alt={att.fileName || "Attachment"}
                            className="max-h-48 w-full object-cover rounded-lg"
                          />
                          <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition">
                            <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {displayBody && (
                    <p className="whitespace-pre-wrap break-words">{displayBody}</p>
                  )}

                  {quoteActionLink && (
                    <div>
                      {onOpenQuotation ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenQuotation(
                              quoteActionLink!.quotationId,
                              quoteActionLink!.token
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                            mine
                              ? "bg-white/15 hover:bg-white/25 text-white"
                              : "bg-orange-50 hover:bg-orange-100 text-accent border border-orange-200"
                          }`}
                        >
                          <span>View Quotation</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      ) : (
                        <Link
                          href={quoteActionLink.href}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                            mine
                              ? "bg-white/15 hover:bg-white/25 text-white"
                              : "bg-orange-50 hover:bg-orange-100 text-accent border border-orange-200"
                          }`}
                        >
                          <span>View Quotation</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  )}

                  <p
                    className={`text-[10px] ${
                      mine
                        ? viewerRole === "admin"
                          ? "text-white/70"
                          : "text-white/70"
                        : "text-neutral-400"
                    }`}
                  >
                    {mine
                      ? viewerRole === "admin"
                        ? "Miximize Marketing"
                        : "You"
                      : otherPartyLabel || (viewerRole === "admin" ? "Customer" : "Miximize Marketing team")}{" "}
                    · {formatDate(message.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Previews + composer. In the drawer this block is pinned to the bottom edge. */}
      <div
        className={
          fill
            ? "shrink-0 space-y-2 border-t border-neutral-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            : "space-y-3"
        }
      >
      {/* Pending Upload Previews */}
      {pending.length > 0 && (
        <div className="flex flex-wrap gap-2 px-1">
          {pending.map((item) => (
            <div
              key={item.localId}
              className="relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-300 bg-neutral-100"
            >
              <img
                src={item.previewUrl}
                alt={item.fileName}
                className="w-full h-full object-cover"
              />
              {item.uploading && (
                <div className="absolute inset-0 bg-neutral-900/60 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                </div>
              )}
              <button
                type="button"
                onClick={() => removePending(item.localId)}
                aria-label="Remove attachment"
                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-neutral-900/80 hover:bg-destructive/90 text-white flex items-center justify-center"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleFormSubmit}
        className={fill ? "flex items-end gap-2" : "flex gap-2 items-center"}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || pending.length >= MAX_ATTACHMENTS_PER_MSG}
          title="Attach image (PNG, JPG, WEBP, GIF · max 5 MB)"
          aria-label="Attach image"
          className={`${
            fill ? "h-11 w-11" : "h-10 w-10"
          } shrink-0 rounded-lg hover:bg-neutral-100 disabled:opacity-50 text-neutral-600 flex items-center justify-center transition`}
        >
          <ImagePlus className="w-6 h-6" />
        </button>

        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onFocus={() => setComposerFocused(true)}
          onBlur={() => setComposerFocused(false)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submitMessage();
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder={placeholder}
          className={
            fill
              ? // 16px text on phones stops iOS from zooming the page when the box is focused.
                "min-w-0 flex-1 h-11 min-h-11 max-h-32 resize-none rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base leading-snug sm:text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
              : "flex-1 h-10 min-h-10 max-h-28 resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-neutral-900"
          }
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className={
            fill
              ? "h-11 w-11 shrink-0 rounded-lg bg-neutral-900 text-white inline-flex items-center justify-center transition-colors hover:bg-accent disabled:bg-neutral-200 disabled:text-neutral-400"
              : "h-10 w-10 shrink-0 rounded-lg hover:bg-neutral-100 text-neutral-700 inline-flex items-center justify-center disabled:opacity-40 transition"
          }
        >
          <Send className={fill ? "w-5 h-5" : "w-6 h-6"} />
        </button>
      </form>
      </div>

      {/* Lightbox Modal (rendered under <body> so it fills the screen even inside the drawer) */}
      {lightboxUrl && (
        <BodyPortal>
        <div
          data-chat-lightbox
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Close preview"
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-neutral-900 shadow-lg flex items-center justify-center hover:bg-neutral-100"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxUrl.url}
              alt={lightboxUrl.label || "Image preview"}
              className="max-h-[82vh] max-w-full rounded-xl object-contain bg-white shadow-2xl"
            />
            {lightboxUrl.label && (
              <p className="text-xs text-white/90 font-medium">{lightboxUrl.label}</p>
            )}
          </div>
        </div>
        </BodyPortal>
      )}
    </div>
  );
}
