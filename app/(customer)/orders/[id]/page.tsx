"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getOrderByIdAction,
  submitSimulatedPaymentAction,
  uploadOrderPoAction,
} from "@/lib/actions/orders";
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
  Copy,
  Calendar,
  MapPin,
  Clock,
  Lock,
  User,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { OrderChat } from "@/components/orders/OrderChat";

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = typeof params.id === "string" ? params.id : "";

  const [order, setOrder] = useState<any>(null);
  const [closedInfo, setClosedInfo] = useState<{ status?: string; message: string } | null>(null);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Payment Modal State
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payMethod, setPayMethod] = useState("GCash");
  const [payTerms, setPayTerms] = useState<"Full Payment" | "50% Downpayment / 50% Upon Delivery">("Full Payment");
  const [payReference, setPayReference] = useState("");
  const [payProofFile, setPayProofFile] = useState<File | null>(null);
  const [payProofKey, setPayProofKey] = useState("");
  const [payLoading, setPayLoading] = useState(false);
  const [poUploading, setPoUploading] = useState(false);

  const loadOrder = async (tokenOverride?: string | null) => {
    setLoading(true);
    setClosedInfo(null);
    const token =
      tokenOverride !== undefined
        ? tokenOverride
        : typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("access")
        : null;
    const res = await getOrderByIdAction(orderId, token);
    if (res.success && res.order) {
      setOrder(res.order);
    } else if ((res as any).closed) {
      setOrder(null);
      setClosedInfo({
        status: (res as any).status,
        message:
          res.error ||
          "This order has been completed and closed. Customer access to order details and chat is no longer available.",
      });
    } else {
      setOrder(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    let token: string | null = null;
    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(window.location.search);
      setJustConfirmed(qs.get("confirmed") === "1");
      token = qs.get("access");
      setAccessToken(token);
    }
    loadOrder(token);
  }, [orderId]);

  const copyOrderId = () => {
    if (!order?.id) return;
    navigator.clipboard?.writeText(order.id);
    toast.success(`Copied ${order.id} to clipboard!`);
  };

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

  const handlePoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPoUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", "purchase_order");

      const res = await fetch("/api/uploads/cloudinary", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (res.ok && data.success && data.url) {
        const saveRes = await uploadOrderPoAction({
          orderId,
          url: data.url,
          publicId: data.publicId || null,
          fileName: file.name,
          accessToken,
        });
        if (saveRes.success) {
          toast.success(`Purchase Order attached: ${file.name}`);
          loadOrder();
        } else {
          toast.error(saveRes.error || "Failed to save Purchase Order.");
        }
      } else {
        toast.error(data.error || "Failed to upload Purchase Order.");
      }
    } catch {
      toast.error("Failed to upload Purchase Order.");
    } finally {
      setPoUploading(false);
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
      });

      if (res.success) {
        toast.success("Payment proof submitted! Our team will verify it shortly.");
        setPayModalOpen(false);
        setPayReference("");
        setPayProofFile(null);
        setPayProofKey("");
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
      <div className="container mx-auto px-4 py-20 text-center text-xs text-neutral-400">
        Loading order status...
      </div>
    );
  }

  if (closedInfo) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-lg">
        <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center shadow-xs space-y-4">
          <div className="w-14 h-14 rounded-full bg-white border border-accent flex items-center justify-center mx-auto text-accent">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-neutral-900">
              Order Closed ({closedInfo.status || "Completed"})
            </h1>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {closedInfo.message}
            </p>
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/requests">
              <Button variant="outline" size="sm" className="text-xs">
                Back to My Requests
              </Button>
            </Link>
            <Link href="/products">
              <Button size="sm" className="text-xs">
                Start New Order
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-neutral-900">Order not found</h2>
        <Link href="/requests">
          <Button variant="outline" size="sm" className="text-xs">
            Back to My Requests
          </Button>
        </Link>
      </div>
    );
  }

  const isPendingReview = order.status === "Pending Review";
  const isCancelled = order.status === "Cancelled";
  const isCodOrder = order.paymentArrangement?.method === "Cash on Delivery";
  const grandTotalNum = Number(order.grandTotal || 0);
  const confirmedPaidNum = (order.payments || [])
    .filter((p: any) => p.status === "Confirmed")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const remainingBalance = Math.max(0, grandTotalNum - confirmedPaidNum);
  const canSubmitPayment = !isPendingReview && !isCancelled && remainingBalance > 0.01;
  const pendingPayment = (order.payments || []).find((p: any) => p.status === "Pending");
  const latestDeclinedPayment =
    !pendingPayment && remainingBalance > 0.01
      ? (order.payments || []).find((p: any) => p.status === "Declined")
      : null;
  const poDocs = (order.documents || []).filter((d: any) => d.type === "po");
  const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : [];

  const openPaymentModal = () => {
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
    setPayModalOpen(true);
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-5xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/requests" className="hover:text-primary transition-colors flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to My Requests
        </Link>
        <span>/</span>
        <span className="font-mono font-bold text-neutral-900">{order.id}</span>
      </div>

      {justConfirmed && (
        <div className="mb-6 rounded-2xl border border-neutral-900 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-neutral-900 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-neutral-900">
                Order Request Submitted! Your Order ID is{" "}
                <span className="font-mono underline">{order.id}</span>
              </h2>
              <p className="text-xs text-neutral-900">
                Save this Order ID. You can enter it anytime in the{" "}
                <Link href="/requests" className="font-semibold underline">
                  My Requests
                </Link>{" "}
                tab to track your review status, finalize mockups in chat, and submit payment once approved.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copyOrderId}
            className="bg-white border-neutral-900 text-neutral-900 hover:bg-neutral-100 text-xs font-bold shrink-0 gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Order ID
          </Button>
        </div>
      )}

      {isPendingReview && (
        <div className="mb-6 rounded-2xl border border-accent bg-amber-50/60 p-5 flex items-start gap-3">
          <Clock className="w-5 h-5 text-accent shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-neutral-900">Pending Admin Review</h3>
            <p className="text-xs text-neutral-700 leading-relaxed">
              {(order.payments || []).length > 0
                ? "Our team is reviewing your order details and verifying your uploaded payment receipt. Feel free to send any questions or mockup notes in the chat below."
                : isCodOrder
                ? "Our team is reviewing your Cash on Delivery order before queuing production. Feel free to chat with us below."
                : "Our team is reviewing your order details and specifications. QR payment instructions will unlock here as soon as your order is approved. Feel free to negotiate specs or share reference files in the chat below."}
            </p>
          </div>
        </div>
      )}

      {latestDeclinedPayment && canSubmitPayment && (
        <div className="mb-6 rounded-sm border border-destructive bg-red-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-destructive">
                Payment Proof Declined — New Proof Required
              </h3>
              <p className="text-xs text-neutral-800 leading-relaxed">
                Your previous submission (Ref:{" "}
                <strong className="font-mono">{latestDeclinedPayment.referenceNumber || "N/A"}</strong>) was
                declined:{" "}
                <strong className="text-destructive">
                  {latestDeclinedPayment.rejectionReason || "Please upload a valid payment screenshot."}
                </strong>
                . Please submit a new proof of payment to proceed with your order.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={openPaymentModal}
            className="bg-destructive hover:bg-destructive/90 text-white text-xs font-bold shrink-0"
          >
            Resubmit Payment Proof
          </Button>
        </div>
      )}

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-xs mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black font-mono text-neutral-900">
                {order.id}
              </h1>
              <Badge className="bg-primary text-white text-xs">
                {order.status}
              </Badge>
            </div>
            <p className="text-xs text-neutral-500 mt-1 flex flex-wrap items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
              <span>Placed on {formatDate(order.createdAt)}</span>
              <span>•</span>
              <span>
                Delivery Date:{" "}
                <strong className={order.estimatedDelivery ? "text-neutral-800" : "text-accent"}>
                  {order.estimatedDelivery
                    ? formatDate(order.estimatedDelivery)
                    : "Pending (awaiting admin confirmation)"}
                </strong>
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {canSubmitPayment && (
              <Button
                onClick={openPaymentModal}
                className="bg-accent hover:bg-accent/90 text-white font-bold text-xs shadow-sm flex items-center gap-1.5"
              >
                <CreditCard className="w-4 h-4" />
                {pendingPayment
                  ? "Update Payment Proof"
                  : confirmedPaidNum > 0
                  ? "Pay Remaining Balance"
                  : "Submit Payment Proof"}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="text-xs flex items-center gap-1.5 border-neutral-300"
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
        <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200 p-6 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            Timeline History
          </h2>

          <div className="space-y-4 relative pl-4 border-l-2 border-neutral-200 ml-2">
            {order.history?.map((h: any, idx: number) => (
              <div key={idx} className="relative">
                <span className="w-3 h-3 rounded-full bg-primary absolute -left-[23px] top-1 border-2 border-white ring-2 ring-primary/20" />
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-neutral-900">{h.status}</span>
                    <span className="text-[10px] text-neutral-400">{formatDate(h.createdAt)}</span>
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed">{h.note}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Payment Details & Balance Summary */}
          {order.payments && order.payments.length > 0 && (
            <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs space-y-2 mt-4">
              <span className="font-bold text-neutral-800 block">Payment Submissions</span>
              {order.payments.map((p: any) => (
                <div key={p.id} className="border-t border-neutral-200 pt-2.5 first:border-t-0 first:pt-0 space-y-1.5">
                  <div className="flex justify-between items-center text-neutral-600">
                    <span>{p.method}{p.scheduleLabel ? ` (${p.scheduleLabel})` : ""}</span>
                    <Badge
                      variant={
                        p.status === "Confirmed"
                          ? "success"
                          : p.status === "Declined"
                          ? "destructive"
                          : "warning"
                      }
                      className="text-[10px]"
                    >
                      {p.status}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>Amount: <strong className="text-neutral-900">{formatPHP(p.amount)}</strong></span>
                    <span className="font-mono text-neutral-900">{p.referenceNumber}</span>
                  </div>
                  {p.status === "Declined" && p.rejectionReason && (
                    <p className="text-[11px] text-destructive bg-red-50 border border-red-200 px-2 py-1 rounded-sm">
                      Declined: {p.rejectionReason}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    {p.proofUpload?.objectKey ? (
                      <a
                        href={p.proofUpload.objectKey}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-primary underline inline-flex items-center gap-1.5"
                      >
                        {!p.proofUpload.objectKey.toLowerCase().endsWith(".pdf") && (
                          <img
                            src={p.proofUpload.objectKey}
                            alt="Uploaded payment proof"
                            className="w-7 h-7 object-cover rounded-sm border border-neutral-300"
                          />
                        )}
                        View uploaded proof
                      </a>
                    ) : (
                      <span />
                    )}
                    {p.status === "Pending" && canSubmitPayment && (
                      <button
                        type="button"
                        onClick={openPaymentModal}
                        className="text-[11px] font-semibold text-neutral-900 underline hover:text-accent"
                      >
                        Replace Proof
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Optional Purchase Order (PO) */}
          <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs space-y-2 mt-4">
            <span className="font-bold text-neutral-800 block">Purchase Order (Optional)</span>
            {poDocs.length > 0 ? (
              <div className="space-y-1">
                {poDocs.map((doc: any) => (
                  <div key={doc.id} className="flex items-center justify-between gap-2">
                    <span className="text-neutral-700 truncate">{doc.title}</span>
                    {doc.upload?.objectKey && (
                      <a
                        href={doc.upload.objectKey}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline shrink-0"
                      >
                        View PO
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[11px] text-neutral-500">
                  Have a corporate Purchase Order? You can attach it here anytime.
                </p>
                <Input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handlePoUpload}
                  disabled={poUploading}
                  className="text-xs h-8 bg-white"
                />
              </div>
            )}
          </div>
        </div>

        {/* Invoice & Order Breakdown (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200 p-6 sm:p-7 shadow-xs space-y-6">
          <div className="flex items-center justify-between pb-4 border-b">
            <div>
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                Official Billing
              </span>
              <h2 className="font-mono font-bold text-neutral-900 text-base">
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
            <h3 className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
              Ordered Products
            </h3>
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-neutral-50 text-[11px]">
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
                        <span className="font-semibold text-neutral-900 block">{item.productName}</span>
                        <span className="text-[11px] text-neutral-500">
                          {item.color} • {formatEventType(item.eventType, item.eventTypeOther)}
                        </span>
                      </TableCell>
                      <TableCell className="py-3 text-center font-bold">{item.quantity}</TableCell>
                      <TableCell className="py-3 text-right">{formatPHP(item.unitPrice)}</TableCell>
                      <TableCell className="py-3 text-right font-bold text-neutral-900">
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
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal:</span>
              <span className="font-semibold text-neutral-900">{formatPHP(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Shipping Fee ({order.shippingRegion}):</span>
              <span className="font-semibold text-neutral-900">{formatPHP(order.shippingFee)}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-neutral-900 pt-2 border-t">
              <span>Grand Total:</span>
              <span className="text-primary font-black">{formatPHP(order.grandTotal)}</span>
            </div>
            {confirmedPaidNum > 0 && (
              <>
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Verified Paid:</span>
                  <span>-{formatPHP(confirmedPaidNum)}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-1 border-t border-dashed">
                  <span>Remaining Balance:</span>
                  <span className={remainingBalance > 0 ? "text-accent" : "text-emerald-700"}>
                    {formatPHP(remainingBalance)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Static Payment Instructions (Unlocked once approved) */}
          {canSubmitPayment && (
            isCodOrder ? (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs space-y-1.5">
                <div className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
                  Cash on Delivery (COD) — {formatPHP(remainingBalance)} Due Upon Delivery
                </div>
                <p className="text-[11px] text-neutral-600 leading-relaxed">
                  Please prepare <strong className="text-neutral-900">{formatPHP(remainingBalance)}</strong> in cash for our courier/rider when your items arrive. Prefer to pay online instead? Click <strong>Submit Payment Proof</strong> above to pay via GCash or BPI QR.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs space-y-3">
                <div className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
                  Scan to Pay (GCash or BPI)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-white border border-neutral-200 p-3 rounded-lg flex flex-col items-center text-center space-y-1.5">
                    <span className="font-bold text-neutral-900 text-xs">GCash — Miximize</span>
                    <img
                      src="/images/qr-gcash.jpg"
                      alt="Miximize GCash QR Code"
                      className="w-36 h-auto rounded border border-neutral-100 object-contain"
                    />
                  </div>
                  <div className="bg-white border border-neutral-200 p-3 rounded-lg flex flex-col items-center text-center space-y-1.5">
                    <span className="font-bold text-neutral-900 text-xs">BPI — Miximize</span>
                    <img
                      src="/images/qr-bpi.jpg"
                      alt="Miximize BPI QR Code"
                      className="w-36 h-auto rounded border border-neutral-100 object-contain"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Use <strong className="font-mono text-neutral-800">{order.id}</strong> as your transfer note, then click <strong>Submit Payment Proof</strong> above.
                </p>
              </div>
            )
          )}

          {/* Customer & Shipping Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1">
                <User className="w-3 h-3" /> Customer Details
              </span>
              <p className="font-bold text-neutral-900">{order.customerName}</p>
              {order.company && <p className="text-neutral-600">{order.company}</p>}
              <p className="text-neutral-600">{order.email}</p>
              <p className="text-neutral-600">{order.phone}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Delivery Address
              </span>
              <p className="text-neutral-700">{order.shippingStreet}</p>
              <p className="text-neutral-600">
                {order.shippingCity}, {order.shippingRegion} {order.shippingPostalCode}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <OrderChat orderId={order.id} accessToken={accessToken || order.accessToken} />
      </div>

      {/* Payment Proof Modal */}
      <Dialog open={payModalOpen} onOpenChange={setPayModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-accent" />
              {pendingPayment ? "Update Payment Proof" : "Submit Payment Proof"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Send your payment to our bank or GCash account, then enter your reference number and upload your receipt.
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
                  <SelectItem value="GCash" className="text-xs">GCash (QR)</SelectItem>
                  <SelectItem value="Bank Transfer (BPI)" className="text-xs">Bank Transfer (BPI QR)</SelectItem>
                  <SelectItem value="Cash on Delivery" className="text-xs">Cash on Delivery (COD)</SelectItem>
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
                  Scan with {payMethod === "GCash" ? "GCash" : "BPI"} and enter the reference number below.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="payRef" className="text-xs font-bold">
                {payMethod === "Cash on Delivery" ? "Confirmation Note (e.g. COD Ready) *" : "Transaction / Reference Number *"}
              </Label>
              <Input
                id="payRef"
                placeholder={payMethod === "GCash" ? "e.g. GCASH-10294820" : payMethod === "Bank Transfer (BPI)" ? "e.g. BPI-10294820" : "e.g. COD-CONFIRMED"}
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
                onClick={() => setPayModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={payLoading || !payReference.trim() || !payProofKey}
                className="bg-primary text-xs font-semibold"
              >
                {payLoading
                  ? "Submitting..."
                  : pendingPayment
                  ? "Update Payment Proof"
                  : "Submit Payment Proof"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
