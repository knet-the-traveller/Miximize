"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Lock,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { getOrderByIdAction, uploadOrderPoAction } from "@/lib/actions/orders";
import { StatusStepper } from "@/components/orders/StatusStepper";
import { OrderChat } from "@/components/orders/OrderChat";
import { OrderBillingCard } from "@/components/orders/OrderBillingCard";
import { OrderPaymentModal } from "@/components/orders/OrderPaymentModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatDate, formatPHP } from "@/lib/utils";

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = typeof params.id === "string" ? params.id : "";

  const [order, setOrder] = useState<any>(null);
  const [closedInfo, setClosedInfo] = useState<{ status?: string; message: string } | null>(null);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [payModalOpen, setPayModalOpen] = useState(false);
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
        <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-full bg-white border border-accent flex items-center justify-center mx-auto text-accent">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-neutral-900">
              Order Closed ({closedInfo.status || "Completed"})
            </h1>
            <p className="text-xs text-neutral-600 leading-relaxed">{closedInfo.message}</p>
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
  const pendingPayment = (order.payments || []).find((p: any) => p.status === "Pending") || null;
  const latestDeclinedPayment =
    !pendingPayment && remainingBalance > 0.01
      ? (order.payments || []).find((p: any) => p.status === "Declined")
      : null;
  const poDocs = (order.documents || []).filter((d: any) => d.type === "po");
  const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : [];

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-5xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link
          href="/requests"
          className="hover:text-primary transition-colors flex items-center gap-1"
        >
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
                tab to track your review status, finalize mockups in chat, and submit payment once
                approved.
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
                <strong className="font-mono">
                  {latestDeclinedPayment.referenceNumber || "N/A"}
                </strong>
                ) was declined:{" "}
                <strong className="text-destructive">
                  {latestDeclinedPayment.rejectionReason ||
                    "Please upload a valid payment screenshot."}
                </strong>
                . Please submit a new proof of payment to proceed with your order.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setPayModalOpen(true)}
            className="bg-destructive hover:bg-destructive/90 text-white text-xs font-bold shrink-0"
          >
            Resubmit Payment Proof
          </Button>
        </div>
      )}

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-6 sm:p-8 shadow-sm mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-black font-mono text-neutral-900">
                {order.id}
              </h1>
              <Badge className="bg-primary text-white text-xs">{order.status}</Badge>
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
                onClick={() => setPayModalOpen(true)}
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

        <div className="pt-6 pb-2">
          <StatusStepper currentStatus={order.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
        {/* Production Status History Log (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200 p-6 shadow-sm space-y-4">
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

          {/* Payment Submissions */}
          {order.payments && order.payments.length > 0 && (
            <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs space-y-2 mt-4">
              <span className="font-bold text-neutral-800 block">Payment Submissions</span>
              {order.payments.map((p: any) => (
                <div
                  key={p.id}
                  className="border-t border-neutral-200 pt-2.5 first:border-t-0 first:pt-0 space-y-1.5"
                >
                  <div className="flex justify-between items-center text-neutral-600">
                    <span>
                      {p.method}
                      {p.scheduleLabel ? ` (${p.scheduleLabel})` : ""}
                    </span>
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
                    <span>
                      Amount: <strong className="text-neutral-900">{formatPHP(p.amount)}</strong>
                    </span>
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
                        onClick={() => setPayModalOpen(true)}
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

        <OrderBillingCard
          order={order}
          items={items}
          confirmedPaidNum={confirmedPaidNum}
          remainingBalance={remainingBalance}
          canSubmitPayment={canSubmitPayment}
          isCodOrder={isCodOrder}
        />
      </div>

      <div className="mb-8">
        <OrderChat orderId={order.id} accessToken={accessToken || order.accessToken} />
      </div>

      <OrderPaymentModal
        open={payModalOpen}
        onOpenChange={setPayModalOpen}
        orderId={orderId}
        accessToken={accessToken || order.accessToken}
        pendingPayment={pendingPayment}
        grandTotalNum={grandTotalNum}
        confirmedPaidNum={confirmedPaidNum}
        remainingBalance={remainingBalance}
        onSubmitted={() => loadOrder()}
      />
    </div>
  );
}
