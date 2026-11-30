"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getOrderByIdAction, submitSimulatedPaymentAction } from "@/lib/actions/orders";
import { getPresignedUploadUrlAction } from "@/lib/actions/uploads";
import { StatusStepper } from "@/components/orders/StatusStepper";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { formatPHP, formatDate, formatEventType } from "@/lib/utils";
import {
  Boxes,
  ArrowLeft,
  CreditCard,
  CheckCircle2,
  Printer,
  Upload,
  Calendar,
  MapPin,
  Clock,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = typeof params.id === "string" ? params.id : "";

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Simulated Payment Modal State
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payMethod, setPayMethod] = useState("Bank Transfer (BDO)");
  const [payReference, setPayReference] = useState("");
  const [payProofFile, setPayProofFile] = useState<File | null>(null);
  const [payProofKey, setPayProofKey] = useState("");
  const [payLoading, setPayLoading] = useState(false);

  const loadOrder = async () => {
    setLoading(true);
    const res = await getOrderByIdAction(orderId);
    if (res.success && res.order) {
      setOrder(res.order);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPayProofFile(file);
    try {
      const res = await getPresignedUploadUrlAction({
        fileName: file.name,
        contentType: file.type,
        fileSize: file.size,
        category: "proof_of_payment",
      });

      if (res.success && res.uploadUrl) {
        await fetch(res.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        });
        setPayProofKey(res.objectKey || "");
        toast.success("Payment proof slip uploaded!");
      } else {
        setPayProofKey(`demo-proof-${Date.now()}`);
      }
    } catch {
      setPayProofKey(`demo-proof-${Date.now()}`);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payReference.trim()) {
      toast.error("Please enter a transaction reference number.");
      return;
    }

    setPayLoading(true);
    try {
      const res = await submitSimulatedPaymentAction({
        orderId,
        method: payMethod,
        referenceNumber: payReference.trim(),
        proofKey: payProofKey || undefined,
      });

      if (res.success) {
        toast.success("Payment submitted! Our accounts team will verify shortly.");
        setPayModalOpen(false);
        loadOrder();
      } else {
        toast.error(res.error || "Failed to submit payment.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      setPayLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-xs text-slate-400">
        Loading order status...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Order not found</h2>
        <Link href="/orders">
          <Button variant="outline" size="sm" className="text-xs">
            Back to Orders
          </Button>
        </Link>
      </div>
    );
  }

  const isPendingPayment = order.status === "Pending Payment";
  const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : [];

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-5xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/orders" className="hover:text-primary transition-colors flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Orders
        </Link>
        <span>/</span>
        <span className="font-mono font-bold text-slate-900">{order.id}</span>
      </div>

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black font-mono text-slate-900">
                {order.id}
              </h1>
              <Badge className="bg-primary text-white text-xs">
                {order.status}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Placed on {formatDate(order.createdAt)} • Converted from {order.quotationId}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {isPendingPayment && (
              <Button
                onClick={() => setPayModalOpen(true)}
                className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm flex items-center gap-1.5"
              >
                <CreditCard className="w-4 h-4" />
                Simulate Payment
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="text-xs flex items-center gap-1.5 border-slate-300"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Invoice
            </Button>
          </div>
        </div>

        {/* Interactive Visual Status Stepper */}
        <div className="pt-6 pb-2">
          <StatusStepper currentStatus={order.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
        {/* Production Status History Log (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            Timeline History
          </h2>

          <div className="space-y-4 relative pl-4 border-l-2 border-slate-200 ml-2">
            {order.history?.map((h: any, idx: number) => (
              <div key={idx} className="relative">
                <span className="w-3 h-3 rounded-full bg-primary absolute -left-[23px] top-1 border-2 border-white ring-2 ring-primary/20" />
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">{h.status}</span>
                    <span className="text-[10px] text-slate-400">{formatDate(h.createdAt)}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{h.note}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Payment Details card */}
          {order.payments && order.payments.length > 0 && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5 mt-4">
              <span className="font-bold text-slate-800 block">Payment Record</span>
              <div className="flex justify-between text-slate-600">
                <span>Method:</span>
                <span className="font-semibold text-slate-900">{order.payments[0].method}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Ref Number:</span>
                <span className="font-mono text-slate-900">{order.payments[0].referenceNumber}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Status:</span>
                <Badge variant={order.payments[0].status === "Confirmed" ? "success" : "warning"} className="text-[10px]">
                  {order.payments[0].status}
                </Badge>
              </div>
            </div>
          )}
        </div>

        {/* Invoice & Order Breakdown (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Official Billing
              </span>
              <h2 className="font-mono font-bold text-slate-900 text-base">
                {order.invoice?.id || `INV-${order.id}`}
              </h2>
            </div>
            <Badge
              variant={order.invoice?.status === "Paid" ? "success" : "warning"}
              className="text-xs font-bold"
            >
              {order.invoice?.status || "Unpaid"}
            </Badge>
          </div>

          {/* Order Items Table */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Ordered Products
            </h3>
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 text-[11px]">
                    <TableHead className="font-bold">Item</TableHead>
                    <TableHead className="font-bold text-center">Qty</TableHead>
                    <TableHead className="font-bold text-right">Unit Price</TableHead>
                    <TableHead className="font-bold text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item: any, idx: number) => (
                    <TableRow key={idx} className="text-xs">
                      <TableCell className="py-3">
                        <span className="font-semibold text-slate-900 block">{item.productName}</span>
                        <span className="text-[11px] text-slate-500">
                          {item.color} • {formatEventType(item.eventType, item.eventTypeOther)}
                        </span>
                      </TableCell>
                      <TableCell className="py-3 text-center font-bold">{item.quantity}</TableCell>
                      <TableCell className="py-3 text-right">{formatPHP(item.unitPrice)}</TableCell>
                      <TableCell className="py-3 text-right font-bold text-slate-900">
                        {formatPHP(item.subtotal)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Totals */}
          <div className="space-y-1.5 text-xs border-t pt-4">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-semibold text-slate-900">{formatPHP(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping Fee ({order.shippingRegion}):</span>
              <span className="font-semibold text-slate-900">{formatPHP(order.shippingFee)}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t">
              <span>Grand Total:</span>
              <span className="text-primary font-black">{formatPHP(order.grandTotal)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Simulated Payment Modal */}
      <Dialog open={payModalOpen} onOpenChange={setPayModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-amber-500" />
              Simulate Corporate Payment
            </DialogTitle>
            <DialogDescription className="text-xs">
              Simulate manual B2B payment verification. Select payment channel and input reference number.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Payment Method</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger className="text-xs h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bank Transfer (BDO)" className="text-xs">Bank Transfer (BDO Corporate)</SelectItem>
                  <SelectItem value="Bank Transfer (BPI)" className="text-xs">Bank Transfer (BPI Corporate)</SelectItem>
                  <SelectItem value="GCash" className="text-xs">GCash Business QR</SelectItem>
                  <SelectItem value="Cash on Delivery" className="text-xs">Cash on Delivery (COD)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payRef" className="text-xs font-bold">
                Transaction / Reference Number *
              </Label>
              <Input
                id="payRef"
                placeholder="e.g. BDO-TXN-10294820"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                className="text-xs h-9 font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="payProof" className="text-xs font-bold">
                Upload Deposit Slip / Transfer Screenshot (Optional)
              </Label>
              <Input
                id="payProof"
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleProofUpload}
                className="text-xs h-9"
              />
              {payProofFile && (
                <span className="text-[11px] text-emerald-600 block">
                  ✓ Attached: {payProofFile.name}
                </span>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPayModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={payLoading || !payReference.trim()}
                className="bg-primary text-xs font-semibold"
              >
                {payLoading ? "Verifying..." : "Confirm Simulated Payment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
