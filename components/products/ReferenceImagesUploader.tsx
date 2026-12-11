"use client";

import React, { useEffect, useRef } from "react";
import { Upload, X } from "lucide-react";
import { toast } from "sonner";
import { FieldLabel } from "@/components/products/FieldLabel";
import { uploadFileToCloudinary } from "@/lib/upload-client";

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
}

const VALID_IMAGE_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

export function ReferenceImagesUploader({
  images,
  setImages,
  uploadError,
  setUploadError,
}: ReferenceImagesUploaderProps) {
  const blobUrlsRef = useRef<Set<string>>(new Set());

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

    const remainingSlots = 3 - images.length;
    if (remainingSlots <= 0) {
      setUploadError("You can upload up to 3 reference images.");
      return;
    }

    const selected = files.slice(0, remainingSlots);
    setUploadError(null);

    const validFiles: File[] = [];
    for (const file of selected) {
      if (file.size > 5 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds 5 MB. Please select a smaller image.`);
        continue;
      }
      if (!VALID_IMAGE_TYPES.includes(file.type.toLowerCase())) {
        setUploadError(`"${file.name}" is not a PNG, JPG, or WebP image.`);
        continue;
      }
      validFiles.push(file);
    }

    await Promise.all(
      validFiles.map(async (file) => {
        const localUrl = URL.createObjectURL(file);
        blobUrlsRef.current.add(localUrl);
        setImages((prev) => [...prev, { url: localUrl, name: file.name, uploading: true }]);

        const data = await uploadFileToCloudinary(file, "mockup");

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
          revokeBlobUrl(localUrl);
          toast.success(`${file.name} uploaded!`);
        } else {
          setImages((prev) => prev.filter((img) => img.url !== localUrl));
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

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor="refUpload" required>
          Logo / Reference Images
        </FieldLabel>
        <span className="shrink-0 text-[11px] text-neutral-500">
          {images.filter((img) => !img.uploading).length} / 3 uploaded
        </span>
      </div>
      <p className="text-[11px] text-neutral-500">
        Upload your logo or design inspiration. At least 1 image is needed, up to 3.
      </p>

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {images.map((img, idx) => (
            <div
              key={`${img.url}-${idx}`}
              className="relative aspect-square border border-neutral-200 bg-white overflow-hidden"
            >
              <img
                src={img.url}
                alt={img.name || `Reference ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {img.uploading && (
                <div className="absolute inset-0 bg-neutral-900/60 text-white text-[10px] uppercase tracking-wider flex items-center justify-center font-semibold">
                  Uploading...
                </div>
              )}
              <button
                type="button"
                onClick={() => removeImage(idx)}
                aria-label="Remove image"
                className="absolute top-1.5 right-1.5 w-6 h-6 bg-neutral-900 text-white flex items-center justify-center hover:bg-accent transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {images.length < 3 && (
        <label
          htmlFor="refUpload"
          className="border border-dashed border-neutral-300 hover:border-neutral-900 p-5 flex flex-col items-center justify-center cursor-pointer transition-colors text-center bg-white hover:bg-neutral-100"
        >
          <Upload className="w-5 h-5 text-neutral-600 mb-1.5" />
          <span className="text-xs font-semibold text-neutral-900">
            Upload Reference Images ({3 - images.length} remaining)
          </span>
          <span className="text-[10px] text-neutral-500 mt-0.5">
            PNG, JPG, or WebP · Max 5 MB each
          </span>
          <input
            id="refUpload"
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFilesChange}
            className="hidden"
          />
        </label>
      )}
      {uploadError && <p className="text-[11px] text-destructive mt-1">{uploadError}</p>}
    </div>
  );
}
