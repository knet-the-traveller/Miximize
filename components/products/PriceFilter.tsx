"use client";

import React from "react";

/** Price per piece, in PHP. Empty string means "no limit". */
export interface PriceRange {
  min: string;
  max: string;
}

const PRESETS: { label: string; min: string; max: string }[] = [
  { label: "Any price", min: "", max: "" },
  { label: "Under ₱100", min: "", max: "100" },
  { label: "₱100 – ₱250", min: "100", max: "250" },
  { label: "₱250 – ₱500", min: "250", max: "500" },
  { label: "₱500 & up", min: "500", max: "" },
];

/** Keeps digits only, so "₱1,200" or "abc" never reach the filter. */
export function cleanPrice(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "").slice(0, 6);
}

export function describePriceRange({ min, max }: PriceRange): string {
  if (min && max) return `₱${min} – ₱${max}`;
  if (min) return `₱${min} & up`;
  if (max) return `Up to ₱${max}`;
  return "Any price";
}

interface PriceFilterProps extends PriceRange {
  onChange: (range: PriceRange) => void;
  resultCount: number;
}

export function PriceFilter({ min, max, onChange, resultCount }: PriceFilterProps) {
  const hasRange = Boolean(min || max);

  // If someone types a min that is higher than the max, swap them when they leave the box.
  const fixOrder = () => {
    if (min && max && Number(min) > Number(max)) onChange({ min: max, max: min });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
          Price per piece
        </span>
        {hasRange && (
          <button
            type="button"
            onClick={() => onChange({ min: "", max: "" })}
            className="text-[11px] font-semibold text-accent hover:text-neutral-900"
          >
            Reset
          </button>
        )}
      </div>

      {/* Quick picks: big tap targets, one tap to filter */}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Price quick picks">
        {PRESETS.map((preset) => {
          const active = preset.min === min && preset.max === max;
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ min: preset.min, max: preset.max })}
              className={`min-h-[44px] px-2 text-xs font-semibold border transition-colors ${
                active
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-700 border-neutral-300 hover:border-neutral-900"
              } ${preset.label === "Any price" ? "col-span-2" : ""}`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Exact range */}
      <div>
        <p className="text-[11px] text-neutral-500 mb-1.5">Or type your own range</p>
        <div className="flex items-center gap-2">
          <label className="flex-1 min-w-0">
            <span className="sr-only">Minimum price</span>
            <span className="flex items-center h-11 border border-neutral-300 bg-white px-3 focus-within:border-neutral-900">
              <span className="text-sm text-neutral-500 mr-1.5">₱</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Min"
                value={min}
                onChange={(e) => onChange({ min: cleanPrice(e.target.value), max })}
                onBlur={fixOrder}
                className="w-full min-w-0 bg-transparent text-base sm:text-sm outline-none placeholder:text-neutral-400"
              />
            </span>
          </label>
          <span className="text-neutral-400" aria-hidden="true">
            –
          </span>
          <label className="flex-1 min-w-0">
            <span className="sr-only">Maximum price</span>
            <span className="flex items-center h-11 border border-neutral-300 bg-white px-3 focus-within:border-neutral-900">
              <span className="text-sm text-neutral-500 mr-1.5">₱</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Max"
                value={max}
                onChange={(e) => onChange({ min, max: cleanPrice(e.target.value) })}
                onBlur={fixOrder}
                className="w-full min-w-0 bg-transparent text-base sm:text-sm outline-none placeholder:text-neutral-400"
              />
            </span>
          </label>
        </div>
      </div>

      <p className="text-[11px] text-neutral-500" aria-live="polite">
        <strong className="text-neutral-900">{resultCount}</strong>{" "}
        {resultCount === 1 ? "product" : "products"} · {describePriceRange({ min, max })}
      </p>
    </div>
  );
}
