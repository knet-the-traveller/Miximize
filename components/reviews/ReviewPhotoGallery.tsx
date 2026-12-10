"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Trash2, X, ZoomIn } from "lucide-react";
import type { ChatAttachment } from "@/lib/db/schema";

interface ReviewPhotoGalleryProps {
  photos: ChatAttachment[];
  size?: "sm" | "md";
  removable?: boolean;
  removingUrl?: string | null;
  onRemovePhoto?: (photo: ChatAttachment) => void | Promise<void>;
  className?: string;
}

/**
 * Displays customer review photo thumbnails with a full-screen lightbox supporting
 * prev/next navigation, keyboard controls, and optional admin photo removal.
 */
export function ReviewPhotoGallery({
  photos,
  size = "md",
  removable = false,
  removingUrl = null,
  onRemovePhoto,
  className = "",
}: ReviewPhotoGalleryProps) {
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const validPhotos = (photos || []).filter(
    (p) => typeof p?.url === "string" && p.url.trim().length > 0
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    if (lightboxIdx >= validPhotos.length) {
      setLightboxIdx(validPhotos.length > 0 ? validPhotos.length - 1 : null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIdx(null);
      } else if (e.key === "ArrowLeft" && validPhotos.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + validPhotos.length) % validPhotos.length
        );
      } else if (e.key === "ArrowRight" && validPhotos.length > 1) {
        setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % validPhotos.length));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxIdx, validPhotos.length]);

  if (validPhotos.length === 0) return null;

  const thumbSizeClass = size === "sm" ? "w-12 h-12" : "w-16 h-16";
  const activePhoto = lightboxIdx !== null ? validPhotos[lightboxIdx] : null;

  return (
    <>
      <div
        className={`flex flex-wrap items-center gap-2 ${className}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {validPhotos.map((photo, idx) => {
          const isRemoving = removingUrl === photo.url;
          return (
            <div
              key={`${photo.url}-${idx}`}
              className={`relative group ${thumbSizeClass} rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx(idx);
                }}
                aria-label={`View review photo ${idx + 1} of ${validPhotos.length}`}
                className="w-full h-full block focus:outline-none focus:ring-2 focus:ring-neutral-900"
              >
                <img
                  src={photo.url}
                  alt={photo.fileName || `Review photo ${idx + 1}`}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition">
                  <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition" />
                </span>
              </button>

              {removable && onRemovePhoto && (
                <button
                  type="button"
                  disabled={isRemoving}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onRemovePhoto(photo);
                  }}
                  title="Remove review photo"
                  aria-label={`Remove review photo ${idx + 1}`}
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-neutral-900/80 hover:bg-red-600 text-white flex items-center justify-center shadow transition disabled:opacity-50"
                >
                  {isRemoving ? (
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                  ) : (
                    <X className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {activePhoto && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Review photo viewer"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="relative max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white text-xs px-1">
              <span className="font-medium truncate">
                Photo {lightboxIdx + 1} of {validPhotos.length}
                {activePhoto.fileName ? ` · ${activePhoto.fileName}` : ""}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {removable && onRemovePhoto && (
                  <button
                    type="button"
                    disabled={removingUrl === activePhoto.url}
                    onClick={() => void onRemovePhoto(activePhoto)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    {removingUrl === activePhoto.url ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Remove Photo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label="Close photo viewer"
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative w-full flex items-center justify-center">
              {validPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((lightboxIdx - 1 + validPhotos.length) % validPhotos.length)
                  }
                  aria-label="Previous photo"
                  className="absolute left-1 sm:left-2 z-10 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 transition"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <img
                src={activePhoto.url}
                alt={activePhoto.fileName || `Review photo ${lightboxIdx + 1}`}
                className="max-h-[75vh] max-w-full rounded-xl object-contain bg-neutral-950/60 shadow-2xl"
              />

              {validPhotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx + 1) % validPhotos.length)}
                  aria-label="Next photo"
                  className="absolute right-1 sm:right-2 z-10 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 transition"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {validPhotos.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-1">
                {validPhotos.map((p, i) => (
                  <button
                    key={`${p.url}-thumb-${i}`}
                    type="button"
                    onClick={() => setLightboxIdx(i)}
                    className={`w-11 h-11 rounded-md overflow-hidden border-2 shrink-0 transition ${
                      i === lightboxIdx
                        ? "border-white opacity-100"
                        : "border-transparent opacity-60 hover:opacity-90"
                    }`}
                  >
                    <img
                      src={p.url}
                      alt={`Thumbnail ${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
