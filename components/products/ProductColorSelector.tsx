"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Info, Palette } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/products/FieldLabel";

export interface ProductColorOption {
  name: string;
  hex: string;
}

interface ProductColorSelectorProps {
  colors?: ProductColorOption[];
  selectedColor: string;
  selectedColorHex: string;
  onSelectColor: (name: string, hex: string) => void;
  /** Defaults to true when the product has listed colors, false when it has none. */
  required?: boolean;
}

/** Turns an older saved label such as "Sage Green (#AABBCC)" or "Custom (#AABBCC)" into plain text. */
function toColorName(label: string): string {
  const stripped = label.replace(/\s*\(#[0-9a-fA-F]{3,8}\)\s*$/, "").trim();
  return stripped.toLowerCase() === "custom" ? "" : stripped;
}

/**
 * Item color field.
 * - Products with listed colors: the listed color buttons plus "Other color", which opens a
 *   text box for a color name or Pantone code. There is no free color picker, because a
 *   screen color (hex) can't be matched reliably in print or fabric.
 * - Products without listed colors (custom requests): just the text box.
 */
export function ProductColorSelector({
  colors = [],
  selectedColor,
  selectedColorHex,
  onSelectColor,
  required,
}: ProductColorSelectorProps) {
  const nameId = `${useId()}-color-name`;
  const hasPresets = colors.length > 0;
  const isRequired = required ?? hasPresets;

  const [isOtherMode, setIsOtherMode] = useState<boolean>(!hasPresets);
  const [otherName, setOtherName] = useState<string>("");

  // Tell a value we sent up from one set from outside (e.g. editing an item already in the basket).
  const lastEmitted = useRef<string | null>(null);
  const emit = (label: string, hex: string) => {
    lastEmitted.current = label;
    onSelectColor(label, hex);
  };

  useEffect(() => {
    if (selectedColor === lastEmitted.current) return;
    lastEmitted.current = selectedColor;
    if (!selectedColor) return;
    if (colors.some((c) => c.name === selectedColor)) {
      setIsOtherMode(false);
      return;
    }
    setIsOtherMode(true);
    setOtherName(toColorName(selectedColor));
  }, [selectedColor, colors]);

  const handlePresetClick = (c: ProductColorOption) => {
    setIsOtherMode(false);
    emit(c.name, c.hex);
  };

  const handleEnableOther = () => {
    setIsOtherMode(true);
    emit(otherName.trim(), selectedColorHex);
  };

  const handleNameChange = (val: string) => {
    setOtherName(val);
    emit(val.trim(), selectedColorHex);
  };

  const nameInput = (
    <div className="space-y-1.5">
      {hasPresets ? (
        <FieldLabel
          htmlFor={nameId}
          required
          className="text-xs normal-case tracking-normal"
        >
          Color name or Pantone code
        </FieldLabel>
      ) : null}
      <Input
        id={nameId}
        type="text"
        value={otherName}
        onChange={(e) => handleNameChange(e.target.value)}
        placeholder="e.g. Sage Green or PMS 286"
        maxLength={60}
        aria-label={hasPresets ? undefined : "Item color name or Pantone code"}
        className="h-10 text-xs bg-white border-neutral-300"
      />
    </div>
  );

  // No listed colors: a single text box.
  if (!hasPresets) {
    return (
      <div className="space-y-2">
        <FieldLabel htmlFor={nameId} required={isRequired} optional={!isRequired}>
          Item Color
        </FieldLabel>
        {nameInput}
        <p className="flex items-start gap-1.5 text-[11px] leading-snug text-neutral-500">
          <Info className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
          Enter a color name or Pantone code. Your reference image helps too. Our team confirms
          colors in your quotation, and the final production color can differ slightly from what
          you see on screen.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <FieldLabel required={isRequired} optional={!isRequired}>
          Item Color
        </FieldLabel>
        <span
          className={`text-xs ${selectedColor ? "font-semibold text-accent" : "text-neutral-500"}`}
          aria-live="polite"
        >
          {selectedColor || (isOtherMode ? "Type a color name below" : "Choose a color")}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {colors.map((c) => {
          const isSelected = !isOtherMode && selectedColor === c.name;
          return (
            <button
              type="button"
              key={c.name}
              onClick={() => handlePresetClick(c)}
              aria-pressed={isSelected}
              className={`flex items-center gap-2 px-3 py-2 border text-xs font-medium transition-colors ${
                isSelected
                  ? "border-neutral-900 bg-neutral-900 text-white"
                  : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-900"
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                style={{ backgroundColor: c.hex }}
              />
              <span>{c.name}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={handleEnableOther}
          aria-pressed={isOtherMode}
          className={`flex items-center gap-2 px-3 py-2 border text-xs font-medium transition-colors ${
            isOtherMode
              ? "border-neutral-900 bg-neutral-900 text-white"
              : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-900"
          }`}
        >
          <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Other color</span>
        </button>
      </div>

      {isOtherMode && (
        <div className="space-y-2 border border-neutral-200 bg-neutral-50 p-3.5">
          {nameInput}
          <p className="text-[11px] text-neutral-500">
            Our team confirms other colors in your quotation.
          </p>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-[11px] leading-snug text-neutral-500">
        <Info className="mt-px h-3 w-3 shrink-0" aria-hidden="true" />
        Colors may look different on your screen. The final production color can differ slightly.
      </p>
    </div>
  );
}
