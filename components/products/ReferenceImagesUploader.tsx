"use client";

import React, { useEffect, useRef } from "react";
import { RefreshCw, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { uploadFileToCloudinary, type ClientUploadCategory } from "@/lib/upload-client";

export interface ReferenceImageItem {
  url: string;
  publicId?: string | null;
  uploadId?: string | null;
  name: string;
  uploading?: boolean;
}

interface ReferenceImagesUploaderProps {
  images: ReferenceImageItem[];
  setImages: React.Dispatch<React.SetStateAction<ReferenceImageItem[]>>;
  uploadError: string | null;
  setUploadError: (err: string | null) => void;
  /** Unique id for the hidden file input. */
  inputId?: string;
  /** Maximum number of images. 1 switches to single-image mode with Replace / Remove. */
  maxImages?: number;
  /** Upload category sent to the upload API. */
  category?: ClientUploadCategory;
  /** What one image is called in messages, e.g. "logo" or "reference image". */
  noun?: string;
  /** Text inside the empty upload area. */
  uploadLabel?: string;
  /** Marks the control as invalid (red border) when a required image is missing. */
  invalid?: boolean;
}

const VALID_IMAGE_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function ReferenceImagesUploader({
  images,
  setImages,
  uploadError,
  setUploadError,
  inputId = "refUpload",
  maxImages = 3,
  category = "mockup",
  noun = "reference image",
  uploadLabel,
  invalid = false,
}: ReferenceImagesUploaderProps) {
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const single = maxImages === 1;

  const revokeBlobUrl = (url: string) => {
    if (blobUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      blobUrlsRef.current.delete(url);
    }
  };

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    // Single mode always replaces the current image; multi mode fills the free slots.
    const remainingSlots = single ? 1 : maxImages - images.length;
    if (remainingSlots <= 0) {
      setUploadError(`You can upload up to ${maxImages} ${noun}s.`);
      return;
    }

    const selected = files.slice(0, remainingSlots);
    setUploadError(null);

    const validFiles: File[] = [];
    for (const file of selected) {
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(`"${file.name}" exceeds 5 MB. Please select a smaller image.`);
        continue;
      }
      if (!VALID_IMAGE_TYPES.includes(file.type.toLowerCase())) {
        setUploadError(`"${file.name}" is not a PNG, JPG, or WebP image.`);
        continue;
      }
      validFiles.push(file);
    }

    const previousImages = images;

    await Promise.all(
      validFiles.map(async (file) => {
        const localUrl = URL.createObjectURL(file);
        blobUrlsRef.current.add(localUrl);
        const placeholder: ReferenceImageItem = {
          url: localUrl,
          name: file.name,
          uploading: true,
        };
        if (single) {
          setImages([placeholder]);
        } else {
          setImages((prev) => [...prev, placeholder]);
        }

        const data = await uploadFileToCloudinary(file, category);

        if (data.success && data.url) {
          setImages((prev) =>
            prev.map((img) =>
              img.url === localUrl
                ? {
                    url: data.url!,
                    publicId: data.publicId || null,
                    uploadId: data.uploadId || null,
                    name: file.name,
                    uploading: false,
                  }
                : img
            )
          );
          previousImages.forEach((img) => revokeBlobUrl(img.url));
          revokeBlobUrl(localUrl);
          toast.success(`${file.name} uploaded!`);
        } else {
          // On a failed replacement, bring the previous image back.
          setImages((prev) => {
            const withoutFailed = prev.filter((img) => img.url !== localUrl);
            return single ? previousImages : withoutFailed;
          });
          revokeBlobUrl(localUrl);
          setUploadError(data.error || `Failed to upload ${file.name}.`);
        }
      })
    );
  };

  const removeImage = (idx: number) => {
    setImages((prev) => {
      const target = prev[idx];
      if (target) revokeBlobUrl(target.url);
      return prev.filter((_, i) => i !== idx);
    });
    setUploadError(null);
  };

  const uploadedCount = images.filter((img) => !img.uploading).length;
  const hasRoom = images.length < maxImages;

  return (
    <div className="space-y-2.5">
      {!single && (
        <p className="text-right text-[11px] text-neutral-500">
          {uploadedCount} / {maxImages} uploaded
        </p>
      )}

      {images.length > 0 && single && (
        <div className="flex items-center gap-4 border border-neutral-200 bg-white p-3">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden border border-neutral-200 bg-neutral-50">
            <img
              src={images[0].url}
              alt={images[0].name || "Company logo preview"}
              className="h-full w-full object-contain"
            />
            {images[0].uploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/60 text-[10px] font-semibold uppercase tracking-wider text-white">
                Uploading...
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="truncate text-xs font-semibold text-neutral-900">{images[0].name}</p>
            <div className="flex flex-wrap gap-2">
              <label
                htmlFor={inputId}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 border border-neutral-300 bg-white px-3 type-label text-neutral-900 transition-colors hover:border-neutral-900"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Replace
              </label>
              <button
                type="button"
                onClick={() => removeImage(0)}
                className="inline-flex h-9 items-center gap-1.5 border border-neutral-300 bg-white px-3 type-label text-neutral-900 transition-colors hover:border-destructive hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {images.length > 0 && !single && (
        <div className="grid grid-cols-3 gap-3">
          {images.map((img, idx) => (
            <div
              key={`${img.url}-${idx}`}
              className="relative aspect-square overflow-hidden border border-neutral-200 bg-white"
            >
              <img
                src={img.url}
                alt={img.name || `Reference ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              {img.uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/60 text-[10px] font-semibold uppercase tracking-wider text-white">
                  Uploading...
                </div>
              )}
              <button
                type="button"
                onClick={() => removeImage(idx)}
                aria-label={`Remove ${noun} ${idx + 1}`}
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center bg-neutral-900 text-white transition-colors hover:bg-accent"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {hasRoom && (
        <label
          htmlFor={inputId}
          className={`flex cursor-pointer flex-col items-center justify-center border border-dashed bg-white p-5 text-center transition-colors hover:bg-neutral-100 ${
            invalid
              ? "border-destructive"
              : "border-neutral-300 hover:border-neutral-900"
          }`}
        >
          <Upload className="mb-1.5 h-5 w-5 text-neutral-600" />
          <span className="text-xs font-semibold text-neutral-900">
            {uploadLabel ??
              `Upload ${noun}s (${maxImages - images.length} remaining)`}
          </span>
          <span className="mt-0.5 text-[10px] text-neutral-500">
            PNG, JPG, or WebP · Max 5 MB{single ? "" : " each"}
          </span>
        </label>
      )}

      <input
        id={inputId}
        type="file"
        multiple={!single}
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFilesChange}
        className="hidden"
      />

      {uploadError && (
        <p role="alert" className="mt-1 text-[11px] text-destructive">
          {uploadError}
        </p>
      )}
    </div>
  );
}
