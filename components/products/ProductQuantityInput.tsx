"use client";

import React, { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { MAX_ORDER_QUANTITY } from "@/lib/constants/catalog";

interface ProductQuantityInputProps {
  id?: string;
  value: number;
  minQty: number;
  maxQty?: number;
  onChange: (qty: number) => void;
  className?: string;
}

export function ProductQuantityInput({
  id = "quantity",
  value,
  minQty,
  maxQty = MAX_ORDER_QUANTITY,
  onChange,
  className = "",
}: ProductQuantityInputProps) {
  const [raw, setRaw] = useState<string>(String(value));
  const [clampedToMax, setClampedToMax] = useState(false);

  useEffect(() => {
    const parsedRaw = raw === "" ? 0 : parseInt(raw, 10);
    if (parsedRaw !== value) {
      setRaw(String(value));
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/[^0-9]/g, "");
    if (digitsOnly === "") {
      setClampedToMax(false);
      setRaw("0");
      onChange(0);
      return;
    }
    const normalized = digitsOnly.replace(/^0+(?=\d)/, "");
    const parsed = parseInt(normalized, 10) || 0;
    if (parsed > maxQty) {
      setClampedToMax(true);
      setRaw(String(maxQty));
      onChange(maxQty);
      return;
    }
    setClampedToMax(false);
    setRaw(String(parsed));
    onChange(parsed);
  };

  const isBelowMin = value < minQty;

  return (
    <div className="space-y-1">
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={String(maxQty).length}
        value={raw}
        onChange={handleChange}
        aria-invalid={isBelowMin}
        className={`text-center font-bold text-sm bg-white ${
          isBelowMin
            ? "text-destructive border-destructive focus-visible:ring-destructive"
            : "text-neutral-900 border-neutral-200"
        } ${className}`}
        required
      />
      {isBelowMin && (
        <p className="text-[10px] font-semibold text-destructive text-right">
          Min {minQty} pcs
        </p>
      )}
      {!isBelowMin && clampedToMax && (
        <p className="text-[10px] font-semibold text-accent text-right">
          Max {maxQty.toLocaleString()} pcs
        </p>
      )}
    </div>
  );
}
