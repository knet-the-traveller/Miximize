import React from "react";

interface ArtworkImage {
  url: string;
  fileName?: string | null;
}

interface ItemArtworkSummaryProps {
  item: {
    logoImage?: ArtworkImage | null;
    designPreference?: "existing" | "custom";
    referenceImages?: ArtworkImage[] | null;
  };
  className?: string;
}

function Thumb({ image, label }: { image: ArtworkImage; label: string }) {
  return (
    <a
      href={image.url}
      target="_blank"
      rel="noopener noreferrer"
      title={`${label}: ${image.fileName || "open image"}`}
      className="block h-11 w-11 shrink-0 overflow-hidden border border-neutral-200 bg-white hover:border-neutral-900"
    >
      <img
        src={image.url}
        alt={`${label}${image.fileName ? `: ${image.fileName}` : ""}`}
        className="h-full w-full object-contain"
        loading="lazy"
      />
    </a>
  );
}

/**
 * Shows which uploaded image is the customer's company logo and which are design
 * references, plus whether they chose to follow the existing product design.
 * Renders nothing for older items that were saved before the two were separated.
 */
export function ItemArtworkSummary({ item, className = "" }: ItemArtworkSummaryProps) {
  const logo = item.logoImage?.url ? item.logoImage : null;
  if (!logo && !item.designPreference) return null;

  const references = (item.referenceImages || []).filter((img) => img?.url);
  const usesExisting = item.designPreference !== "custom";

  return (
    <div className={`mt-2 flex flex-wrap items-start gap-x-6 gap-y-2 ${className}`}>
      {logo && (
        <div className="space-y-1">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            Company logo
          </span>
          <Thumb image={logo} label="Company logo" />
        </div>
      )}

      <div className="space-y-1">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
          Design reference
        </span>
        {usesExisting ? (
          <span className="block py-1.5 text-[11px] font-medium text-neutral-800">
            Use existing product design
          </span>
        ) : references.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {references.map((img, idx) => (
              <Thumb key={`${img.url}-${idx}`} image={img} label={`Design reference ${idx + 1}`} />
            ))}
          </div>
        ) : (
          <span className="block py-1.5 text-[11px] text-neutral-500">No images attached</span>
        )}
      </div>
    </div>
  );
}
