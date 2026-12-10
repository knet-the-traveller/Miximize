"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RotateCcw,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { confirmOrderDeliveryAndReviewAction } from "@/lib/actions/orders";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import type { ChatAttachment } from "@/lib/db/schema";

interface OrderDeliveryReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  accessToken?: string | null;
  onCompleted: (review: {
    rating: number;
    comment: string;
    photos?: ChatAttachment[];
    submittedAt: string;
  }) => void;
}

interface PendingReviewPhoto {
  localId: string;
  file: File;
  previewUrl: string;
  fileName: string;
  status: "uploading" | "uploaded" | "failed";
  attachment?: ChatAttachment;
  error?: string;
}

const MAX_REVIEW_PHOTOS = 5;
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

export function OrderDeliveryReviewDialog({
  open,
  onOpenChange,
  orderId,
  accessToken,
  onCompleted,
}: OrderDeliveryReviewDialogProps) {
  const [rating, setRating] = useState<number>(5);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [comment, setComment] = useState<string>("");
  const [photos, setPhotos] = useState<PendingReviewPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const submittingRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const hasUploading = photos.some((p) => p.status === "uploading");
  const hasFailed = photos.some((p) => p.status === "failed");

  const uploadSinglePhoto = async (localId: string, file: File) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.localId === localId ? { ...p, status: "uploading", error: undefined } : p
      )
    );

    const res = await uploadFileToCloudinary(file, "review", {
      kind: "order",
      entityId: orderId,
      accessToken: accessToken || undefined,
    });

    if (res.success && res.url) {
      setPhotos((prev) =>
        prev.map((p) =>
          p.localId === localId
            ? {
                ...p,
                status: "uploaded",
                error: undefined,
                attachment: {
                  url: res.url!,
                  publicId: res.publicId || null,
                  uploadId: res.uploadId || null,
                  fileName: res.fileName || file.name,
                },
              }
            : p
        )
      );
    } else {
      const errMsg = res.error || "Upload failed. Please retry or remove this photo.";
      setPhotoError(errMsg);
      setPhotos((prev) =>
        prev.map((p) =>
          p.localId === localId ? { ...p, status: "failed", error: errMsg } : p
        )
      );
    }
  };

  const handleFilesSelected = (incomingFiles: FileList | File[] | null) => {
    if (!incomingFiles || incomingFiles.length === 0) return;
    setPhotoError(null);

    const fileArray = Array.from(incomingFiles);
    const remainingSlots = MAX_REVIEW_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setPhotoError(`You can attach up to ${MAX_REVIEW_PHOTOS} photos per review.`);
      return;
    }

    const errors: string[] = [];
    const accepted: File[] = [];

    for (const file of fileArray) {
      if (!ALLOWED_PHOTO_TYPES.has((file.type || "").toLowerCase())) {
        errors.push(`"${file.name}" is not supported. Use JPG, PNG, or WEBP only.`);
        continue;
      }
      if (file.size > MAX_PHOTO_SIZE_BYTES) {
        errors.push(`"${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      if (accepted.length >= remainingSlots) {
        errors.push(`Maximum ${MAX_REVIEW_PHOTOS} photos allowed per review.`);
        break;
      }
      accepted.push(file);
    }

    if (errors.length > 0) {
      setPhotoError(errors[0]);
    }

    if (accepted.length === 0) return;

    const newEntries: PendingReviewPhoto[] = accepted.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      return {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        fileName: file.name,
        status: "uploading",
      };
    });

    setPhotos((prev) => [...prev, ...newEntries]);

    for (const entry of newEntries) {
      void uploadSinglePhoto(entry.localId, entry.file);
    }
  };

  const handleRemovePhoto = (localId: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      const next = prev.filter((p) => p.localId !== localId);
      if (!next.some((p) => p.status === "failed")) {
        setPhotoError(null);
      }
      return next;
    });
  };

  const handleRetryPhoto = (localId: string) => {
    const target = photos.find((p) => p.localId === localId);
    if (!target || target.status === "uploading") return;
    setPhotoError(null);
    void uploadSinglePhoto(target.localId, target.file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (submitting) return;
    handleFilesSelected(e.dataTransfer.files);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || submittingRef.current) return;
    if (rating < 1 || rating > 5) {
      toast.error("Please select a star rating from 1 to 5.");
      return;
    }
    if (hasUploading) {
      setPhotoError("Please wait for your photos to finish uploading.");
      return;
    }
    if (hasFailed) {
      setPhotoError("One or more photos failed to upload. Please retry or remove them before submitting.");
      return;
    }

    const uploadedAttachments: ChatAttachment[] = photos
      .filter((p) => p.status === "uploaded" && p.attachment?.url)
      .map((p) => p.attachment!);

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await confirmOrderDeliveryAndReviewAction({
        orderId,
        rating,
        comment,
        photos: uploadedAttachments,
        accessToken,
      });

      if (res.success && res.review) {
        toast.success("Order delivery confirmed and review submitted! Thank you.");
        for (const p of photos) {
          URL.revokeObjectURL(p.previewUrl);
          previewUrlsRef.current.delete(p.previewUrl);
        }
        setPhotos([]);
        setPhotoError(null);
        onOpenChange(false);
        onCompleted(res.review);
      } else {
        toast.error(res.error || "Failed to submit confirmation and review.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const displayRating = hoveredRating || rating;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (submitting || hasUploading) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            Confirm Order Received &amp; Leave Review
          </DialogTitle>
          <DialogDescription className="text-xs">
            Confirm that you received order{" "}
            <span className="font-mono font-semibold">{orderId}</span> in good condition and rate
            your experience to mark this order as Completed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-bold text-neutral-800 block">
              How would you rate your order? *
            </Label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= displayRating;
                return (
                  <button
                    key={star}
                    type="button"
                    disabled={submitting}
                    onMouseEnter={() => setHoveredRating(star)}
                    onMouseLeave={() => setHoveredRating(0)}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} star${star === 1 ? "" : "s"}`}
                    className="p-1 focus:outline-none disabled:opacity-50"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        active ? "fill-amber-400 text-amber-500" : "text-neutral-300"
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-xs font-semibold text-neutral-700">
                {RATING_LABELS[displayRating] || ""} ({displayRating}/5)
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="orderReviewComment" className="text-xs font-bold text-neutral-800">
              Review / Feedback (Optional)
            </Label>
            <Textarea
              id="orderReviewComment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={submitting}
              maxLength={1000}
              rows={3}
              placeholder="Share your thoughts on product quality, logo print accuracy, packaging, or delivery..."
              className="text-xs bg-white border-neutral-300"
            />
          </div>

          {/* Optional Review Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-bold text-neutral-800">
                Add Photos (optional)
              </Label>
              <span className="text-[11px] text-neutral-400">
                {photos.length}/{MAX_REVIEW_PHOTOS} · JPG, PNG, WEBP · max 5 MB
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={submitting || photos.length >= MAX_REVIEW_PHOTOS}
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              disabled={submitting || photos.length >= MAX_REVIEW_PHOTOS}
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />

            {photos.length < MAX_REVIEW_PHOTOS && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!submitting) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => !submitting && fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !submitting) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`rounded-lg border-2 border-dashed p-3 text-center transition cursor-pointer ${
                  isDragging
                    ? "border-emerald-600 bg-emerald-50/70"
                    : "border-neutral-300 bg-neutral-50/60 hover:border-neutral-400 hover:bg-neutral-50"
                } ${submitting ? "opacity-50 pointer-events-none" : ""}`}
              >
                <div className="flex flex-col items-center gap-1.5">
                  <ImagePlus className="w-5 h-5 text-neutral-400" />
                  <p className="text-xs text-neutral-600">
                    <span className="font-semibold text-neutral-900">Click to upload</span> or drag
                    and drop photos of your items
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-0.5 sm:hidden">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 bg-white text-[11px] font-medium text-neutral-700"
                    >
                      <ImagePlus className="w-3.5 h-3.5" /> Gallery
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => {
                        e.stopPropagation();
                        cameraInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 bg-white text-[11px] font-medium text-neutral-700"
                    >
                      <Camera className="w-3.5 h-3.5" /> Take Photo
                    </button>
                  </div>
                </div>
              </div>
            )}

            {photoError && (
              <div className="flex items-start gap-1.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{photoError}</span>
              </div>
            )}

            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {photos.map((photo) => (
                  <div
                    key={photo.localId}
                    className={`relative w-16 h-16 rounded-lg overflow-hidden border bg-neutral-100 shrink-0 ${
                      photo.status === "failed" ? "border-red-400" : "border-neutral-200"
                    }`}
                  >
                    <img
                      src={photo.previewUrl}
                      alt={photo.fileName}
                      className={`w-full h-full object-cover ${
                        photo.status === "uploading" ? "opacity-50" : ""
                      }`}
                    />
                    {photo.status === "uploading" && (
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 text-white animate-spin" />
                      </div>
                    )}
                    {photo.status === "failed" && (
                      <div className="absolute inset-0 bg-red-950/65 flex flex-col items-center justify-center gap-0.5 p-1">
                        <button
                          type="button"
                          onClick={() => handleRetryPhoto(photo.localId)}
                          title="Retry upload"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white text-neutral-900 text-[10px] font-semibold shadow"
                        >
                          <RotateCcw className="w-2.5 h-2.5" /> Retry
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleRemovePhoto(photo.localId)}
                      aria-label={`Remove ${photo.fileName}`}
                      className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-neutral-900/80 hover:bg-neutral-900 text-white flex items-center justify-center shadow disabled:opacity-50"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting || hasUploading}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || hasUploading || hasFailed}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold gap-1.5"
            >
              {(submitting || hasUploading) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {hasUploading
                ? "Uploading photos..."
                : submitting
                ? "Processing..."
                : "Confirm Delivery & Submit Review"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
