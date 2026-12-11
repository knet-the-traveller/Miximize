"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  Download,
  FileSignature,
  FileText,
  Loader2,
  Lock,
  PackageCheck,
  Printer,
  Star,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  cancelCustomerOrderAction,
  getOrderByIdAction,
  uploadOrderPoAction,
} from "@/lib/actions/orders";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusStepper } from "@/components/orders/StatusStepper";
import { OrderChat } from "@/components/orders/OrderChat";
import { OrderBillingCard } from "@/components/orders/OrderBillingCard";
import { OrderPaymentModal } from "@/components/orders/OrderPaymentModal";
import { OrderPoSignatureModal } from "@/components/orders/OrderPoSignatureModal";
import { OrderDeliveryReviewDialog } from "@/components/orders/OrderDeliveryReviewDialog";
import {
  QuotationDetailModal,
  type BuyerQuoteActionResult,
} from "@/components/quotations/QuotationDetailModal";
import { ReviewPhotoGallery } from "@/components/reviews/ReviewPhotoGallery";
import { PrintableInvoice } from "@/components/orders/PrintableInvoice";
import {
  broadcastClientRealtime,
  subscribeClientRealtime,
} from "@/lib/client-realtime";
import type { ChatAttachment } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatDate, formatPHP } from "@/lib/utils";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import { generatePurchaseOrderPdfBytes } from "@/lib/po-pdf";
import {
  getCustomerOrderStatusLabel,
  isOrderPastPaymentWithoutSettlement,
} from "@/components/admin/types";

interface LinkedQuotationSummary {
  id: string;
  status: string;
  isExpired?: boolean;
  validUntil?: string | Date | null;
  history?: Array<{ action?: string; status?: string }>;
  updatedAt?: string | Date | null;
  accessToken?: string | null;
}

/**
 * Editable banner copy shown on the customer order/request page while a linked
 * quotation is still in review, quoted, or undergoing revision.
 * Once the quotation is Accepted, this map returns no banner and the normal
 * order-stage banners take over.
 */
const QUOTATION_STATUS_BANNERS: Record<string, { title: string; body: string }> = {
  Submitted: {
    title: "Quotation Review",
    body: "Our team is reviewing your quotation request and specifications. Your formal price quote will appear here and in the chat as soon as it's ready. Feel free to negotiate specs or share reference files in the chat (the orange button at the bottom right).",
  },
  "Under Review": {
    title: "Quotation Review",
    body: "Our team is reviewing your quotation request and specifications. Your formal price quote will appear here and in the chat as soon as it's ready. Feel free to negotiate specs or share reference files in the chat (the orange button at the bottom right).",
  },
  Quoted: {
    title: "Your Price Quote Is Ready",
    body: "Your formal price quote is ready. Click View Quotation below to review the pricing and accept or request a revision.",
  },
  "Revision Requested": {
    title: "Revision in Progress",
    body: "We received your revision request and our team is preparing an updated price quote. Feel free to share any additional details in the chat (the orange button at the bottom right).",
  },
  Expired: {
    title: "Your Price Quote Has Expired",
    body: "This formal price quote has expired. Click View Quotation below to view it or message us in the chat (the orange button at the bottom right) to request a refreshed quote.",
  },
};

function getQuotationStatusBanner(
  linkedQuotation: LinkedQuotationSummary | null | undefined
): { title: string; body: string } | null {
  if (!linkedQuotation) return null;
  const isExpired =
    linkedQuotation.isExpired ||
    linkedQuotation.status === "Expired" ||
    (linkedQuotation.status === "Quoted" &&
      Boolean(linkedQuotation.validUntil) &&
      new Date(linkedQuotation.validUntil!).getTime() < Date.now());
  const effectiveStatus = isExpired ? "Expired" : linkedQuotation.status;
  return QUOTATION_STATUS_BANNERS[effectiveStatus] ?? null;
}

function canShowViewQuotationButton(
  linkedQuotation: LinkedQuotationSummary | null | undefined
): boolean {
  if (!linkedQuotation?.id) return false;
  const status = linkedQuotation.status;
  if (status === "Submitted" || status === "Under Review") return false;
  if (
    status === "Quoted" ||
    status === "Revision Requested" ||
    status === "Accepted" ||
    status === "Completed" ||
    status === "Expired"
  ) {
    return true;
  }
  if (status === "Declined") {
    return (
      Array.isArray(linkedQuotation.history) &&
      linkedQuotation.history.some(
        (entry) =>
          entry.action === "quoted" ||
          entry.action === "revised" ||
          entry.status === "Quoted"
      )
    );
  }
  return false;
}

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = typeof params.id === "string" ? params.id : "";

  const [order, setOrder] = useState<any>(null);
  const [closedInfo, setClosedInfo] = useState<{
    status?: string;
    message: string;
    linkedQuotation?: LinkedQuotationSummary | null;
  } | null>(null);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [openQuoteModal, setOpenQuoteModal] = useState<{
    quotationId: string;
    token: string | null;
  } | null>(null);
  const [submittedReview, setSubmittedReview] = useState<{
    rating: number;
    comment: string;
    photos?: ChatAttachment[];
    submittedAt: string;
  } | null>(null);
  const [poUploading, setPoUploading] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancellingOrder, setCancellingOrder] = useState(false);

  const silentRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedInSessionRef = useRef(false);
  const linkedQuotationIdRef = useRef<string | null>(null);

  useEffect(() => {
    linkedQuotationIdRef.current = order?.linkedQuotation?.id
      ? String(order.linkedQuotation.id).trim().toUpperCase()
      : null;
  }, [order?.linkedQuotation?.id]);

  const loadOrder = useCallback(
    async (tokenOverride?: string | null, options?: { silent?: boolean }) => {
      if (completedInSessionRef.current && options?.silent) return;
      if (!options?.silent) {
        setLoading(true);
      }
      setClosedInfo(null);
      const token =
        tokenOverride !== undefined
          ? tokenOverride
          : typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("access")
          : null;
      const res = await getOrderByIdAction(orderId, token);
      if (completedInSessionRef.current && options?.silent) return;
      if (res.success && res.order) {
        setOrder(res.order);
      } else if ((res as any).closed) {
        if (!completedInSessionRef.current) {
          setOrder(null);
          setClosedInfo({
            status: (res as any).status,
            linkedQuotation: (res as any).linkedQuotation || null,
            message:
              res.error ||
              "This order has been completed and closed. Customer access to order details and chat is no longer available.",
          });
        }
      } else if (!options?.silent) {
        setOrder(null);
      }
      if (!options?.silent) {
        setLoading(false);
      }
    },
    [orderId]
  );

  const scheduleSilentOrderRefresh = useCallback(() => {
    if (completedInSessionRef.current || silentRefreshTimerRef.current) return;
    silentRefreshTimerRef.current = setTimeout(() => {
      silentRefreshTimerRef.current = null;
      if (!completedInSessionRef.current) {
        void loadOrder(undefined, { silent: true });
      }
    }, 350);
  }, [loadOrder]);

  useEffect(() => {
    let token: string | null = null;
    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(window.location.search);
      setJustConfirmed(qs.get("confirmed") === "1");
      token = qs.get("access");
      setAccessToken(token);
    }
    loadOrder(token);
    const normalizedOrderId = orderId.trim().toUpperCase();
    const unsubscribe = subscribeClientRealtime((event) => {
      if (completedInSessionRef.current) return;
      const targetId = event.entityId ? event.entityId.trim().toUpperCase() : "";
      const matchesEntity =
        !targetId ||
        targetId === normalizedOrderId ||
        (linkedQuotationIdRef.current !== null && targetId === linkedQuotationIdRef.current);

      if (
        event.type === "entity_updated" &&
        (event.domain === "order" || event.domain === "quotation") &&
        matchesEntity
      ) {
        scheduleSilentOrderRefresh();
        return;
      }
      if (
        event.type === "chat_message" &&
        matchesEntity &&
        typeof event.message?.body === "string" &&
        /^(Quote update:|Order update:)/i.test(event.message.body.trim())
      ) {
        scheduleSilentOrderRefresh();
      }
    });
    return () => {
      unsubscribe();
      if (silentRefreshTimerRef.current) {
        clearTimeout(silentRefreshTimerRef.current);
        silentRefreshTimerRef.current = null;
      }
    };
  }, [orderId, loadOrder, scheduleSilentOrderRefresh]);

  const copyOrderId = () => {
    if (!order?.id) return;
    navigator.clipboard?.writeText(order.id);
    toast.success(`Copied ${order.id} to clipboard!`);
  };

  const handleDownloadPoPdf = async () => {
    if (!order) return;
    try {
      const pdfBytes = await generatePurchaseOrderPdfBytes({ order });
      const blob = new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `PO-${order.id}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("Failed to generate Purchase Order PDF.");
    }
  };

  const handlePoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPoUploading(true);
    try {
      const data = await uploadFileToCloudinary(file, "purchase_order");

      if (data.success && data.url) {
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

  const handleBuyerQuoteActionSuccess = useCallback(
    (result: BuyerQuoteActionResult) => {
      const quoteId = result.quotation?.id || openQuoteModal?.quotationId;
      if (result.quotationChatMessage?.id && quoteId) {
        broadcastClientRealtime({
          type: "chat_message",
          kind: "quotation",
          entityId: quoteId,
          message: result.quotationChatMessage,
        });
      }
      if (result.orderChatMessage?.id && (result.orderId || orderId)) {
        broadcastClientRealtime({
          type: "chat_message",
          kind: "order",
          entityId: result.orderId || orderId,
          message: result.orderChatMessage,
        });
      }
      if (quoteId) {
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "quotation",
          entityId: quoteId,
          action: result.action === "accepted" ? "quotation_accepted" : "revision_requested",
        });
      }
      if (result.orderId || orderId) {
        broadcastClientRealtime({
          type: "entity_updated",
          domain: "order",
          entityId: result.orderId || orderId,
          action: "order_updated",
        });
      }
      void loadOrder(undefined, { silent: true });
    },
    [loadOrder, openQuoteModal?.quotationId, orderId]
  );

  const handleCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order?.id || cancellingOrder) return;
    setCancellingOrder(true);
    try {
      const res = await cancelCustomerOrderAction({
        orderId: order.id,
        reason: cancelReason,
        accessToken: accessToken || order.accessToken,
      });
      if (res.success) {
        const preservedQuote: LinkedQuotationSummary | null = order.linkedQuotation || null;
        completedInSessionRef.current = true;
        if (silentRefreshTimerRef.current) {
          clearTimeout(silentRefreshTimerRef.current);
          silentRefreshTimerRef.current = null;
        }
        setCancelModalOpen(false);
        setCancelReason("");
        toast.success(`Order ${order.id} has been cancelled.`);
        setOrder(null);
        setClosedInfo({
          status: "Cancelled",
          linkedQuotation: preservedQuote,
          message:
            "This order has been cancelled. Access to order details and chat is now closed.",
        });
      } else {
        toast.error(res.error || "Failed to cancel order.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to cancel order.");
    } finally {
      setCancellingOrder(false);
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
    const closedQuote = closedInfo.linkedQuotation || null;
    const canViewClosedQuote =
      closedInfo.status === "Cancelled" && canShowViewQuotationButton(closedQuote);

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
            {canViewClosedQuote && closedQuote && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setOpenQuoteModal({
                    quotationId: closedQuote.id,
                    token: closedQuote.accessToken || accessToken || null,
                  })
                }
                className="text-xs flex items-center gap-1.5 border-neutral-300"
              >
                <FileText className="w-3.5 h-3.5" />
                View Quotation
              </Button>
            )}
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

        {openQuoteModal && (
          <QuotationDetailModal
            role="customer"
            quotationId={openQuoteModal.quotationId}
            accessToken={openQuoteModal.token}
            onClose={() => setOpenQuoteModal(null)}
            onBuyerActionSuccess={handleBuyerQuoteActionSuccess}
          />
        )}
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

  const isAgreementStage = order.status === "Agreement and Purchase Order";
  const isCancelled = order.status === "Cancelled";
  const isArchived = order.status === "Archive";
  const linkedQuotation: LinkedQuotationSummary | null = order.linkedQuotation || null;
  const canViewQuotation = canShowViewQuotationButton(linkedQuotation);
  const activeOrangeBanner = isAgreementStage
    ? getQuotationStatusBanner(linkedQuotation) || {
        title: "Agreement & Purchase Order Review",
        body:
          (order.payments || []).length > 0
            ? "Our team is reviewing your order details and verifying your uploaded payment receipt. Feel free to send any questions or mockup notes in the chat (the orange button at the bottom right)."
            : order.paymentArrangement?.method === "Cash on Delivery"
            ? "Our team is reviewing your Cash on Delivery order before queuing production. Feel free to chat with us below."
            : "Our team is reviewing your order details and specifications. QR payment instructions will unlock here as soon as your order is approved. Feel free to negotiate specs or share reference files in the chat (the orange button at the bottom right).",
      }
    : null;
  const canConfirmAndReview = order.status === "Delivery" && !submittedReview;
  const hasConfirmedPayment = (order.payments || []).some((p: any) => p.status === "Confirmed");
  const canCancelOrder =
    ["Agreement and Purchase Order", "Pre-Production", "Payment"].includes(order.status) &&
    !hasConfirmedPayment;
  const isCodOrder = order.paymentArrangement?.method === "Cash on Delivery";
  const grandTotalNum = Number(order.grandTotal || 0);
  const confirmedPaidNum = (order.payments || [])
    .filter((p: any) => p.status === "Confirmed")
    .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
  const remainingBalance = Math.max(0, grandTotalNum - confirmedPaidNum);
  const canSubmitPayment = !isAgreementStage && !isCancelled && !isArchived && remainingBalance > 0.01;
  const needsPaymentWarning = isOrderPastPaymentWithoutSettlement(order);
  const pendingPayment = (order.payments || []).find((p: any) => p.status === "Pending") || null;
  const latestDeclinedPayment =
    !pendingPayment && remainingBalance > 0.01
      ? (order.payments || []).find((p: any) => p.status === "Declined")
      : null;
  const poDocs = (order.documents || []).filter((d: any) => d.type === "po");
  const hasApprovedCustomerPo = poDocs.some(
    (d: any) => !d.title?.startsWith("Issued PO") && d.status === "approved"
  );
  const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : [];
  const latestDeliveryHistory = (order.history || []).find(
    (h: any) =>
      typeof h.note === "string" &&
      (h.note.startsWith("Delivery date approved") ||
        h.note.startsWith("Delivery date changed") ||
        h.note.startsWith("Proposed delivery date"))
  );
  const deliveryDateStatusLabel = (() => {
    if (!order.estimatedDelivery) {
      if (latestDeliveryHistory?.note?.startsWith("Proposed delivery date")) {
        return "Proposed date declined — awaiting new schedule";
      }
      return "Pending (awaiting admin confirmation)";
    }
    if (latestDeliveryHistory?.note?.startsWith("Delivery date approved")) {
      return `${formatDate(order.estimatedDelivery)} (Approved by Admin)`;
    }
    if (latestDeliveryHistory?.note?.startsWith("Delivery date changed")) {
      return `${formatDate(order.estimatedDelivery)} (Confirmed by Admin)`;
    }
    return `${formatDate(order.estimatedDelivery)} (Proposed — awaiting admin approval)`;
  })();

  if (submittedReview) {
    return (
      <>
        <div className="container mx-auto px-4 py-16 max-w-lg print:hidden">
          <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center shadow-sm space-y-5">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-700">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold text-neutral-900">
                Order Completed — Thank You!
              </h1>
              <p className="text-xs text-neutral-600 leading-relaxed">
                You confirmed receipt of order <strong className="font-mono">{order.id}</strong> and
                submitted your review.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-left space-y-2">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= submittedReview.rating
                        ? "fill-amber-400 text-amber-500"
                        : "text-neutral-300"
                    }`}
                  />
                ))}
                <span className="ml-1.5 text-xs font-bold text-neutral-900">
                  {submittedReview.rating}/5
                </span>
              </div>
              {submittedReview.comment && (
                <p className="text-xs text-neutral-700 italic">
                  &quot;{submittedReview.comment}&quot;
                </p>
              )}
              {Array.isArray(submittedReview.photos) && submittedReview.photos.length > 0 && (
                <ReviewPhotoGallery
                  photos={submittedReview.photos}
                  size="md"
                  className="justify-center pt-1"
                />
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="text-xs gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice
              </Button>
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

        <PrintableInvoice
          order={order}
          items={items}
          confirmedPaidNum={confirmedPaidNum}
          remainingBalance={remainingBalance}
        />
      </>
    );
  }

  return (
    <>
      <div className="container mx-auto px-4 sm:px-6 py-8 max-w-5xl print:hidden">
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

      {activeOrangeBanner && (
        <div className="mb-6 rounded-2xl border border-accent bg-amber-50/60 p-5 flex items-start gap-3">
          <Clock className="w-5 h-5 text-accent shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-neutral-900">
              {activeOrangeBanner.title}
            </h3>
            <p className="text-xs text-neutral-700 leading-relaxed">
              {activeOrangeBanner.body}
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
      <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-8 shadow-sm mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h1 className="text-xl sm:text-3xl font-black font-mono text-neutral-900 break-all">
                {order.id}
              </h1>
              <Badge className="bg-primary text-white text-xs">
                {getCustomerOrderStatusLabel(order.status)}
              </Badge>
            </div>
            <p className="text-xs text-neutral-500 mt-1 flex flex-wrap items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
              <span>Placed on {formatDate(order.createdAt)}</span>
              <span>•</span>
              <span>
                Expected Delivery:{" "}
                <strong className={order.estimatedDelivery ? "text-neutral-800" : "text-accent"}>
                  {deliveryDateStatusLabel}
                </strong>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canConfirmAndReview && (
              <Button
                onClick={() => setReviewModalOpen(true)}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center gap-1.5"
              >
                <PackageCheck className="w-4 h-4" />
                Order Received &amp; Review
              </Button>
            )}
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
            {!isCancelled && !isArchived && !hasApprovedCustomerPo && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPoModalOpen(true)}
                className="text-xs flex items-center gap-1.5 border-neutral-300"
              >
                <FileSignature className="w-3.5 h-3.5" />
                Sign / Submit PO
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
            {canCancelOrder && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelModalOpen(true)}
                className="text-xs flex items-center gap-1.5 border-red-300 text-destructive hover:bg-red-50 hover:border-destructive"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel Order
              </Button>
            )}
            {canViewQuotation && linkedQuotation && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setOpenQuoteModal({
                    quotationId: linkedQuotation.id,
                    token: linkedQuotation.accessToken || accessToken || null,
                  })
                }
                className="text-xs flex items-center gap-1.5 border-neutral-300"
              >
                <FileText className="w-3.5 h-3.5" />
                View Quotation
              </Button>
            )}
          </div>
        </div>

        <div className="pt-6 pb-2">
          <StatusStepper
            currentStatus={order.status}
            entityKind="order"
            needsPayment={needsPaymentWarning}
          />
        </div>

        {canConfirmAndReview && (
          <div className="mt-4 pt-4 border-t border-neutral-200 text-xs text-neutral-700">
            <strong className="text-neutral-900">Your order is on the way / delivered!</strong>{" "}
            Once you receive your items, click <strong>Order Received &amp; Review</strong> above to
            confirm delivery and complete your order.
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-8">
        {/* Order chat: a floating button that opens a slide-out panel (rendered into <body>) */}
        <OrderChat
          orderId={order.id}
          accessToken={accessToken || order.accessToken}
          onOrderUpdated={scheduleSilentOrderRefresh}
        />

        {/* Production status history log */}
        <div className="lg:col-span-12 bg-white rounded-2xl border border-neutral-200 p-6 shadow-sm space-y-4">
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
                    <span className="font-bold text-xs text-neutral-900">
                      {getCustomerOrderStatusLabel(h.status)}
                    </span>
                    <span className="text-[10px] text-neutral-400">{formatDate(h.createdAt)}</span>
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line">
                    {h.note}
                  </p>
                  {Array.isArray(h.attachments) && h.attachments.length > 0 && (
                    <div className="pt-1.5 flex flex-wrap gap-1.5">
                      {h.attachments.map((att: any, attIdx: number) => (
                        <a
                          key={`${att.url}-${attIdx}`}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          title={att.fileName || `Order photo ${attIdx + 1}`}
                          className="block w-14 h-14 rounded-md overflow-hidden border border-neutral-200 bg-white hover:ring-2 hover:ring-neutral-900 transition"
                        >
                          <img
                            src={att.url}
                            alt={att.fileName || `Order photo ${attIdx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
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

          {/* Purchase Order & Signature */}
          <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs space-y-2.5 mt-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-neutral-800">Purchase Order &amp; Signature</span>
              <div className="inline-flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleDownloadPoPdf()}
                  className="text-[11px] font-semibold text-neutral-700 hover:text-neutral-900 inline-flex items-center gap-1 underline"
                >
                  <Download className="w-3 h-3" />
                  Download PO PDF
                </button>
                {!isCancelled && !isArchived && !hasApprovedCustomerPo && (
                  <button
                    type="button"
                    onClick={() => setPoModalOpen(true)}
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <FileSignature className="w-3 h-3" />
                    {poDocs.some((d: any) => !d.title?.startsWith("Issued PO") && d.status === "rejected")
                      ? "Re-submit PO"
                      : poDocs.some((d: any) => !d.title?.startsWith("Issued PO"))
                      ? "Update PO"
                      : "Sign / Upload PO"}
                  </button>
                )}
              </div>
            </div>

            {poDocs.length > 0 ? (
              <div className="space-y-2">
                {poDocs.map((doc: any) => {
                  const isIssuedByAdmin = Boolean(doc.title?.startsWith("Issued PO"));
                  return (
                    <div
                      key={doc.id}
                      className="p-2.5 rounded-md bg-white border border-neutral-200 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-neutral-800 font-medium truncate">{doc.title}</span>
                        {!isIssuedByAdmin && (
                          <Badge
                            variant={
                              doc.status === "approved"
                                ? "success"
                                : doc.status === "rejected"
                                ? "destructive"
                                : "warning"
                            }
                            className="text-[10px] shrink-0"
                          >
                            {doc.status === "approved"
                              ? "Approved"
                              : doc.status === "rejected"
                              ? "Declined"
                              : "Pending Review"}
                          </Badge>
                        )}
                      </div>
                      {doc.upload?.objectKey && (
                        <a
                          href={doc.upload.objectKey}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-primary underline inline-block"
                        >
                          {isIssuedByAdmin ? "Download / View Issued PO" : "View Submitted PO / Signature"}
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-neutral-500">
                Purchase Order is ready for your review. Draw your signature, upload an
                e-signature, or attach a signed PO file.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mb-8">
        <OrderBillingCard
          order={order}
          items={items}
          confirmedPaidNum={confirmedPaidNum}
          remainingBalance={remainingBalance}
          canSubmitPayment={canSubmitPayment}
          isCodOrder={isCodOrder}
        />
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

      <OrderPoSignatureModal
        open={poModalOpen}
        onOpenChange={setPoModalOpen}
        order={order}
        accessToken={accessToken || order.accessToken}
        onSubmitted={() => loadOrder()}
      />

      <OrderDeliveryReviewDialog
        open={reviewModalOpen}
        onOpenChange={setReviewModalOpen}
        orderId={order.id}
        accessToken={accessToken || order.accessToken}
        onCompleted={(review) => {
          completedInSessionRef.current = true;
          if (silentRefreshTimerRef.current) {
            clearTimeout(silentRefreshTimerRef.current);
            silentRefreshTimerRef.current = null;
          }
          setClosedInfo(null);
          setSubmittedReview(review);
        }}
      />

      {openQuoteModal && (
        <QuotationDetailModal
          role="customer"
          quotationId={openQuoteModal.quotationId}
          accessToken={openQuoteModal.token}
          onClose={() => setOpenQuoteModal(null)}
          onBuyerActionSuccess={handleBuyerQuoteActionSuccess}
        />
      )}

      <Dialog open={cancelModalOpen} onOpenChange={(next) => !cancellingOrder && setCancelModalOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-destructive">
              <XCircle className="w-5 h-5" />
              Cancel Order {order.id}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Are you sure you want to cancel this order? This action cannot be undone and will close
              the order and its chat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCancelOrder} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cancelOrderReason" className="text-xs font-bold text-neutral-800">
                Reason for Cancellation (Optional)
              </Label>
              <Textarea
                id="cancelOrderReason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                disabled={cancellingOrder}
                maxLength={500}
                rows={3}
                placeholder="e.g., Event postponed, changing item specifications, or ordered by mistake..."
                className="text-xs bg-white border-neutral-300"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancellingOrder}
                onClick={() => setCancelModalOpen(false)}
                className="text-xs"
              >
                Keep Order
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={cancellingOrder}
                className="text-xs font-semibold gap-1.5"
              >
                {cancellingOrder && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {cancellingOrder ? "Cancelling..." : "Confirm Cancellation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </div>

      <PrintableInvoice
        order={order}
        items={items}
        confirmedPaidNum={confirmedPaidNum}
        remainingBalance={remainingBalance}
      />
    </>
  );
}
