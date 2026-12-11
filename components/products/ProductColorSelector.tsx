"use client";

import React, { useState } from "react";
import { Palette } from "lucide-react";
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
  defaultCustomOpen?: boolean;
}

function formatCustomColorLabel(name: string, hex: string, pickerTouched: boolean): string {
  const trimmed = name.trim();
  const upperHex = hex.toUpperCase();
  if (trimmed && pickerTouched) {
    return `${trimmed} (${upperHex})`;
  }
  if (trimmed) {
    return trimmed;
  }
  return `Custom (${upperHex})`;
}

export function ProductColorSelector({
  colors = [],
  selectedColor,
  selectedColorHex,
  onSelectColor,
  defaultCustomOpen = false,
}: ProductColorSelectorProps) {
  const [isCustomMode, setIsCustomMode] = useState<boolean>(
    defaultCustomOpen || colors.length === 0
  );
  const [customName, setCustomName] = useState<string>("");
  const [customHex, setCustomHex] = useState<string>(selectedColorHex || "#1e3a8a");
  const [pickerTouched, setPickerTouched] = useState<boolean>(false);

  const handlePresetClick = (c: ProductColorOption) => {
    setIsCustomMode(false);
    onSelectColor(c.name, c.hex);
  };

  const handleEnableCustom = () => {
    setIsCustomMode(true);
    const label = formatCustomColorLabel(customName, customHex, pickerTouched);
    onSelectColor(label, customHex);
  };

  const handleCustomNameChange = (val: string) => {
    setCustomName(val);
    setIsCustomMode(true);
    onSelectColor(formatCustomColorLabel(val, customHex, pickerTouched), customHex);
  };

  const handleCustomHexChange = (hex: string) => {
    setCustomHex(hex);
    setPickerTouched(true);
    setIsCustomMode(true);
    onSelectColor(formatCustomColorLabel(customName, hex, true), hex);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <FieldLabel required>Color</FieldLabel>
        <span className="text-xs font-semibold text-accent" aria-live="polite">
          {selectedColor || "Not specified"}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {colors.map((c) => {
          const isSelected = !isCustomMode && selectedColor === c.name;
          return (
            <button
              type="button"
              key={c.name}
              onClick={() => handlePresetClick(c)}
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
          onClick={handleEnableCustom}
          className={`flex items-center gap-2 px-3 py-2 border text-xs font-medium transition-colors ${
            isCustomMode
              ? "border-neutral-900 bg-neutral-900 text-white"
              : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-900"
          }`}
        >
          {isCustomMode ? (
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
              style={{ backgroundColor: customHex }}
            />
          ) : (
            <Palette className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Custom Color</span>
        </button>
      </div>

      {isCustomMode && (
        <div className="p-3.5 bg-neutral-50 border border-neutral-200 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <label className="flex items-center gap-2 shrink-0 cursor-pointer bg-white border border-neutral-300 px-2.5 h-9 text-xs font-medium text-neutral-700 hover:border-neutral-900">
              <input
                type="color"
                value={customHex}
                onChange={(e) => handleCustomHexChange(e.target.value)}
                aria-label="Pick custom color"
                className="w-5 h-5 p-0 border-0 bg-transparent cursor-pointer"
              />
              <span className="font-mono text-[11px] text-neutral-700">
                {customHex.toUpperCase()}
              </span>
            </label>
            <Input
              type="text"
              value={customName}
              onChange={(e) => handleCustomNameChange(e.target.value)}
              placeholder="Color name or Pantone code (optional)"
              aria-label="Color name or Pantone code (optional)"
              maxLength={60}
              className="text-xs h-9 bg-white border-neutral-300 flex-1"
            />
          </div>
          <p className="text-[11px] text-neutral-500">
            Pick a shade. Adding a color name or Pantone code is optional but helps us match it.
          </p>
        </div>
      )}
    </div>
  );
}
