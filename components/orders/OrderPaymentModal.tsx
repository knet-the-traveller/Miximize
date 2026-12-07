"use client";

import React, { useEffect, useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { submitSimulatedPaymentAction } from "@/lib/actions/orders";
import { formatPHP } from "@/lib/utils";

interface OrderPaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  accessToken?: string | null;
  pendingPayment: any | null;
  grandTotalNum: number;
  confirmedPaidNum: number;
  remainingBalance: number;
  onSubmitted: () => void;
}

export function OrderPaymentModal({
  open,
  onOpenChange,
  orderId,
  accessToken,
  pendingPayment,
  grandTotalNum,
  confirmedPaidNum,
  remainingBalance,
  onSubmitted,
}: OrderPaymentModalProps) {
  const [payMethod, setPayMethod] = useState("GCash");
  const [payTerms, setPayTerms] = useState<
    "Full Payment" | "50% Downpayment / 50% Upon Delivery"
  >("Full Payment");
  const [payReference, setPayReference] = useState("");
  const [payProofFile, setPayProofFile] = useState<File | null>(null);
  const [payProofKey, setPayProofKey] = useState("");
  const [payLoading, setPayLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (pendingPayment) {
      setPayMethod(pendingPayment.method || "GCash");
      setPayTerms(pendingPayment.scheduleLabel || "Full Payment");
      setPayReference(pendingPayment.referenceNumber || "");
      setPayProofKey(pendingPayment.proofUpload?.objectKey || "");
      setPayProofFile(null);
    } else {
      setPayReference("");
      setPayProofKey("");
      setPayProofFile(null);
    }
  }, [open, pendingPayment]);

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPayProofFile(file);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", "proof_of_payment");

      const res = await fetch("/api/uploads/cloudinary", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (res.ok && data.success && data.url) {
        setPayProofKey(data.url);
        toast.success("Payment proof slip uploaded!");
      } else {
        toast.error(data.error || "Failed to upload payment proof.");
      }
    } catch {
      toast.error("Failed to upload payment proof.");
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payReference.trim()) {
      toast.error("Please enter a transaction reference number.");
      return;
    }
    if (!payProofKey) {
      toast.error("Please upload a screenshot of your payment.");
      return;
    }

    setPayLoading(true);
    try {
      const res = await submitSimulatedPaymentAction({
        orderId,
        method: payMethod,
        terms: payTerms,
        referenceNumber: payReference.trim(),
        proofKey: payProofKey || undefined,
        proofFileName: payProofFile?.name || undefined,
        accessToken,
      });

      if (res.success) {
        toast.success("Payment proof submitted! Our team will verify it shortly.");
        onOpenChange(false);
        setPayReference("");
        setPayProofFile(null);
        setPayProofKey("");
        onSubmitted();
      } else {
        toast.error(res.error || "Failed to submit payment.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      setPayLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !payLoading && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-accent" />
            {pendingPayment ? "Update Payment Proof" : "Submit Payment Proof"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Send your payment to our bank or GCash account, then enter your reference number and
            upload your receipt.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handlePaymentSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Payment Arrangement</Label>
            <Select
              value={payTerms}
              onValueChange={(val: any) => setPayTerms(val)}
              disabled={confirmedPaidNum > 0}
            >
              <SelectTrigger className="text-xs h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Full Payment" className="text-xs">
                  Full Payment ({formatPHP(remainingBalance)})
                </SelectItem>
                <SelectItem value="50% Downpayment / 50% Upon Delivery" className="text-xs">
                  50% Downpayment ({formatPHP(grandTotalNum * 0.5)}) / 50% Balance
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-neutral-500">
              Amount to pay now:{" "}
              <strong className="text-neutral-900">
                {formatPHP(
                  payTerms === "50% Downpayment / 50% Upon Delivery" && confirmedPaidNum === 0
                    ? grandTotalNum * 0.5
                    : remainingBalance
                )}
              </strong>
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-bold">Payment Method</Label>
            <Select value={payMethod} onValueChange={setPayMethod}>
              <SelectTrigger className="text-xs h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GCash" className="text-xs">
                  GCash (QR)
                </SelectItem>
                <SelectItem value="Bank Transfer (BPI)" className="text-xs">
                  Bank Transfer (BPI QR)
                </SelectItem>
                <SelectItem value="Cash on Delivery" className="text-xs">
                  Cash on Delivery (COD)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {payMethod !== "Cash on Delivery" && (
            <div className="flex flex-col items-center bg-neutral-50 border border-neutral-200 rounded-lg p-3 text-center space-y-1">
              <img
                src={payMethod === "GCash" ? "/images/qr-gcash.jpg" : "/images/qr-bpi.jpg"}
                alt={`${payMethod} QR Code`}
                className="w-40 h-auto rounded border border-neutral-200 object-contain bg-white"
              />
              <span className="text-[11px] text-neutral-500">
                Scan with {payMethod === "GCash" ? "GCash" : "BPI"} and enter the reference number
                below.
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="payRef" className="text-xs font-bold">
              {payMethod === "Cash on Delivery"
                ? "Confirmation Note (e.g. COD Ready) *"
                : "Transaction / Reference Number *"}
            </Label>
            <Input
              id="payRef"
              placeholder={
                payMethod === "GCash"
                  ? "e.g. GCASH-10294820"
                  : payMethod === "Bank Transfer (BPI)"
                  ? "e.g. BPI-10294820"
                  : "e.g. COD-CONFIRMED"
              }
              value={payReference}
              onChange={(e) => setPayReference(e.target.value)}
              className="text-xs h-9 font-mono"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="payProof" className="text-xs font-bold">
              Upload Deposit Slip / Transfer Screenshot *
            </Label>
            <Input
              id="payProof"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleProofUpload}
              required={!payProofKey}
              className="text-xs h-9"
            />
            {payProofFile && (
              <span className="text-[11px] text-neutral-900 block">
                ✓ Attached: {payProofFile.name}
              </span>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={payLoading}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={payLoading || !payReference.trim() || !payProofKey}
              className="bg-primary text-xs font-semibold gap-1.5"
            >
              {payLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {payLoading
                ? "Processing..."
                : pendingPayment
                ? "Update Payment Proof"
                : "Submit Payment Proof"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
