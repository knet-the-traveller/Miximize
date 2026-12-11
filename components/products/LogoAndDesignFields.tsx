"use client";

import React from "react";
import { FieldLabel } from "@/components/products/FieldLabel";
import {
  ReferenceImagesUploader,
  type ReferenceImageItem,
} from "@/components/products/ReferenceImagesUploader";

export type DesignPreference = "existing" | "custom";

export const MAX_REFERENCE_IMAGES = 3;

interface LogoAndDesignFieldsProps {
  logoImages: ReferenceImageItem[];
  setLogoImages: React.Dispatch<React.SetStateAction<ReferenceImageItem[]>>;
  logoError: string | null;
  setLogoError: (err: string | null) => void;

  designPreference: DesignPreference;
  setDesignPreference: (value: DesignPreference) => void;

  referenceImages: ReferenceImageItem[];
  setReferenceImages: React.Dispatch<React.SetStateAction<ReferenceImageItem[]>>;
  referenceError: string | null;
  setReferenceError: (err: string | null) => void;

  /** True on the custom product request form, where there is no product listing to follow. */
  isCustomRequest?: boolean;
}

const OPTION_BASE =
  "flex cursor-pointer items-start gap-3 border bg-white p-3.5 transition-colors sm:p-4";

/**
 * Step 2 of the product request forms: the required company logo, followed by an
 * optional design reference. The two are kept visually and logically separate.
 */
export function LogoAndDesignFields({
  logoImages,
  setLogoImages,
  logoError,
  setLogoError,
  designPreference,
  setDesignPreference,
  referenceImages,
  setReferenceImages,
  referenceError,
  setReferenceError,
  isCustomRequest = false,
}: LogoAndDesignFieldsProps) {
  const existingDescription = isCustomRequest
    ? "Our team will follow the standard look of the item you described. No reference image needed."
    : "I'm happy with the appearance and customization options shown in the product listing. No reference image needed.";

  const options: Array<{
    value: DesignPreference;
    title: string;
    description: string;
    badge?: string;
  }> = [
    {
      value: "existing",
      title: "Use Existing Product Design",
      description: existingDescription,
      badge: "Default",
    },
    {
      value: "custom",
      title: "Upload a Design Reference",
      description: "Show us your preferred product appearance, layout, or customization.",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Company logo (required) */}
      <section aria-labelledby="company-logo-label" className="space-y-2.5">
        <FieldLabel id="company-logo-label" htmlFor="logoUpload" required>
          Company Logo
        </FieldLabel>
        <p className="text-[11px] leading-relaxed text-neutral-500">
          Upload your company logo to be included in your customized product. Please provide a
          clear, high-quality image of your logo.
        </p>
        <ReferenceImagesUploader
          images={logoImages}
          setImages={setLogoImages}
          uploadError={logoError}
          setUploadError={setLogoError}
          inputId="logoUpload"
          maxImages={1}
          category="logo"
          noun="logo"
          uploadLabel="Upload Company Logo"
          invalid={Boolean(logoError) && logoImages.length === 0}
        />
      </section>

      {/* Design reference (optional) */}
      <section
        aria-labelledby="design-reference-label"
        className="space-y-3 border-t border-neutral-200 pt-6"
      >
        <FieldLabel id="design-reference-label" optional>
          Design Reference
        </FieldLabel>
        <p className="text-[11px] leading-relaxed text-neutral-500">
          Have a specific design in mind? Upload a reference image to show us your preferred
          product appearance, layout, or customization. You may also choose to follow our
          existing product design.
        </p>

        <div
          role="radiogroup"
          aria-labelledby="design-reference-label"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          {options.map((option) => {
            const selected = designPreference === option.value;
            return (
              <label
                key={option.value}
                className={`${OPTION_BASE} ${
                  selected
                    ? "border-neutral-900 ring-1 ring-neutral-900"
                    : "border-neutral-200 hover:border-neutral-900"
                }`}
              >
                <input
                  type="radio"
                  name="designPreference"
                  value={option.value}
                  checked={selected}
                  onChange={() => {
                    setDesignPreference(option.value);
                    setReferenceError(null);
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-neutral-900"
                />
                <span className="min-w-0 space-y-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-neutral-900">{option.title}</span>
                    {option.badge && (
                      <span className="bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-600">
                        {option.badge}
                      </span>
                    )}
                  </span>
                  <span className="block text-[11px] leading-snug text-neutral-500">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        {designPreference === "custom" && (
          <div className="space-y-2.5 border border-neutral-200 bg-neutral-50 p-3.5 sm:p-4">
            <p className="text-[11px] leading-relaxed text-neutral-600">
              Upload up to {MAX_REFERENCE_IMAGES} images showing your expected output. These are
              references to guide our design team, not necessarily the final production artwork.
            </p>
            <ReferenceImagesUploader
              images={referenceImages}
              setImages={setReferenceImages}
              uploadError={referenceError}
              setUploadError={setReferenceError}
              inputId="designReferenceUpload"
              maxImages={MAX_REFERENCE_IMAGES}
              category="reference"
              noun="reference image"
              uploadLabel={`Upload Design Reference (${
                MAX_REFERENCE_IMAGES - referenceImages.length
              } remaining)`}
            />
          </div>
        )}
      </section>
    </div>
  );
}
