"use client";

import React from "react";
import { FieldLabel } from "@/components/products/FieldLabel";
import { ProductQuantityInput } from "@/components/products/ProductQuantityInput";

interface QuantityFieldProps {
  id: string;
  value: number;
  minQty: number;
  maxQty: number;
  onChange: (qty: number) => void;
}

/** "Quantity *" label with the allowed range underneath and the number box on the right. */
export function QuantityField({ id, value, minQty, maxQty, onChange }: QuantityFieldProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <FieldLabel htmlFor={id} required>
          Quantity
        </FieldLabel>
        <p className="text-[11px] text-neutral-500">
          Min {minQty.toLocaleString()} · Max {maxQty.toLocaleString()} pcs
        </p>
      </div>
      <div className="w-28 shrink-0 sm:w-32">
        <ProductQuantityInput
          id={id}
          value={value}
          minQty={minQty}
          maxQty={maxQty}
          onChange={onChange}
        />
      </div>
    </div>
  );
}
