"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPHP } from "@/lib/utils";

export interface UploadedFileRef {
  url: string;
  publicId?: string | null;
  fileName?: string | null;
}

interface BasketPaymentSectionProps {
  paymentMethod: "GCash" | "Bank Transfer (BPI)" | "Cash on Delivery";
  setPaymentMethod: (v: "GCash" | "Bank Transfer (BPI)" | "Cash on Delivery") => void;
  paymentTiming: "pay_now" | "pay_after_review";
  setPaymentTiming: (v: "pay_now" | "pay_after_review") => void;
  paymentTerms: "Full Payment" | "50% Downpayment / 50% Upon Delivery";
  setPaymentTerms: (v: "Full Payment" | "50% Downpayment / 50% Upon Delivery") => void;
  payReference: string;
  setPayReference: (v: string) => void;
  payProof: UploadedFileRef | null;
  setPayProof: (v: UploadedFileRef | null) => void;
  payUploading: boolean;
  onPayProofUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  estimatedGrandTotal: number;
  hasCustomItems?: boolean;
}

export function BasketPaymentSection({
  paymentMethod,
  setPaymentMethod,
  paymentTiming,
  setPaymentTiming,
  paymentTerms,
  setPaymentTerms,
  payReference,
  setPayReference,
  payProof,
  setPayProof,
  payUploading,
  onPayProofUpload,
  estimatedGrandTotal,
  hasCustomItems = false,
}: BasketPaymentSectionProps) {
  return (
    <div className="space-y-2.5 pt-2 border-t border-neutral-200">
      <Label className="text-xs font-bold text-neutral-800 block">Payment Method</Label>
      <div className="grid grid-cols-3 gap-1.5">
        {(["GCash", "Bank Transfer (BPI)", "Cash on Delivery"] as const).map((method) => {
          const active = paymentMethod === method;
          return (
            <button
              key={method}
              type="button"
              onClick={() => setPaymentMethod(method)}
              className={`px-2 py-2 rounded-lg border text-[11px] font-semibold transition-colors text-center ${
                active
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400"
              }`}
            >
              {method === "Bank Transfer (BPI)"
                ? "BPI"
                : method === "Cash on Delivery"
                ? "COD"
                : "GCash"}
            </button>
          );
        })}
      </div>

      {paymentMethod === "Cash on Delivery" ? (
        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-[11px] text-neutral-600 leading-relaxed">
          <strong className="text-neutral-900 block mb-0.5">Cash on Delivery (COD)</strong>
          Pay in cash when your items arrive. Our team will review your order first before queuing
          production.
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setPaymentTiming("pay_after_review")}
              className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold text-left transition-colors ${
                paymentTiming === "pay_after_review"
                  ? "bg-amber-50 border-accent text-neutral-900"
                  : "bg-white border-neutral-200 text-neutral-600 hover:border-neutral-400"
              }`}
            >
              <span className="block">Pay After Review</span>
              <span className="text-[10px] font-normal text-neutral-500">
                Negotiate &amp; confirm specs first
              </span>
            </button>
            <button
              type="button"
              disabled={hasCustomItems}
              onClick={() => !hasCustomItems && setPaymentTiming("pay_now")}
              className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold text-left transition-colors ${
                hasCustomItems
                  ? "bg-neutral-100 border-neutral-200 text-neutral-400 cursor-not-allowed"
                  : paymentTiming === "pay_now"
                  ? "bg-amber-50 border-accent text-neutral-900"
                  : "bg-white border-neutral-200 text-neutral-600 hover:border-neutral-400"
              }`}
            >
              <span className="block">Pay Now (Scan QR)</span>
              <span className="text-[10px] font-normal text-neutral-500">
                {hasCustomItems
                  ? "Unlocks after custom item quote"
                  : "Transfer & attach receipt now"}
              </span>
            </button>
          </div>
          {hasCustomItems && (
            <p className="text-[11px] text-neutral-600 bg-amber-50/60 border border-amber-200 px-3 py-2 rounded-lg">
              Your basket includes a custom unlisted product. Our team will quote your final pricing during review before unlocking online payment.
            </p>
          )}

          {paymentTiming === "pay_now" && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
              <div className="space-y-1">
                <Label className="text-[11px] font-bold text-neutral-800">Payment Terms</Label>
                <Select value={paymentTerms} onValueChange={(v: any) => setPaymentTerms(v)}>
                  <SelectTrigger className="text-xs h-8 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Full Payment" className="text-xs">
                      Full Payment ({formatPHP(estimatedGrandTotal)})
                    </SelectItem>
                    <SelectItem value="50% Downpayment / 50% Upon Delivery" className="text-xs">
                      50% Downpayment ({formatPHP(estimatedGrandTotal * 0.5)})
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col items-center bg-white border border-neutral-200 rounded-lg p-3 text-center space-y-1.5">
                <img
                  src={paymentMethod === "GCash" ? "/images/qr-gcash.jpg" : "/images/qr-bpi.jpg"}
                  alt={`${paymentMethod} QR Code`}
                  className="w-44 h-auto rounded border border-neutral-100 object-contain"
                />
                <p className="text-[11px] text-neutral-600">
                  Amount to send:{" "}
                  <strong className="text-neutral-900">
                    {formatPHP(
                      paymentTerms === "50% Downpayment / 50% Upon Delivery"
                        ? estimatedGrandTotal * 0.5
                        : estimatedGrandTotal
                    )}
                  </strong>
                </p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="basketPayRef" className="text-[11px] font-bold text-neutral-800">
                  Reference Number *
                </Label>
                <Input
                  id="basketPayRef"
                  placeholder={
                    paymentMethod === "GCash" ? "e.g. GCASH-10293847" : "e.g. BPI-10293847"
                  }
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  className="text-xs h-8 font-mono bg-white"
                  required={paymentTiming === "pay_now"}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="basketPayProof" className="text-[11px] font-bold text-neutral-800">
                  Payment Screenshot / Receipt *
                </Label>
                <Input
                  id="basketPayProof"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={onPayProofUpload}
                  disabled={payUploading}
                  required={paymentTiming === "pay_now" && !payProof}
                  className="text-xs h-8 bg-white"
                />
                {payUploading && (
                  <span className="text-[11px] text-neutral-500 block">Uploading receipt...</span>
                )}
                {payProof && !payUploading && (
                  <div className="flex items-center justify-between text-[11px] text-neutral-800 bg-white border border-neutral-200 px-2 py-1 rounded">
                    <span className="truncate">✓ {payProof.fileName || "Receipt attached"}</span>
                    <button
                      type="button"
                      onClick={() => setPayProof(null)}
                      className="text-red-600 hover:underline ml-2 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
