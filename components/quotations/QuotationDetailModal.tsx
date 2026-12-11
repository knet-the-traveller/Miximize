"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { formatDate, formatEventType, formatPHP } from "@/lib/utils";
import { respondToQuotationAction } from "@/lib/actions/admin";
import {
  acceptQuotationAction,
  declineQuotationAction,
  declineQuoteForRevisionAction,
  getQuotationByIdAction,
  retryBuyerQuoteNotificationAction,
} from "@/lib/actions/quotations";
import { AdminStatusBadge } from "@/components/admin/AdminTablePrimitives";
import { ItemArtworkSummary } from "@/components/orders/ItemArtworkSummary";
import { getQuotationDisplayStatus, isQuotationNeedsAction } from "@/components/admin/types";

export interface BuyerQuoteActionResult {
  action: "accepted" | "declined";
  quotation: any;
  orderId?: string | null;
  orderAccessToken?: string | null;
  nextStep?: string;
  quotationChatMessage?: any;
  orderChatMessage?: any;
}

export interface AdminQuotePricedResult {
  quotation: any;
  linkedOrderId?: string | null;
  orderChatMessage?: any;
  quotationChatMessage?: any;
  subtotal: number;
  shippingFee: number;
  discount: number;
  grandTotal: number;
  estimatedDelivery?: string;
  notificationFailed?: boolean;
  notificationRetryPayload?: { quotationId: string; orderId?: string | null; body: string } | null;
}

export interface AdminQuoteDeclinedResult {
  quotation: any;
  cancelledOrders: any[];
  orderChatMessages: Array<{ orderId: string; message: any }>;
  quotationChatMessage?: any;
  notificationFailed?: boolean;
  notificationRetryPayload?: { quotationId: string; orderId?: string | null; body: string } | null;
}

interface QuotationDetailModalProps {
  role: "admin" | "customer";
  quotationId: string;
  initialQuote?: any | null;
  initialMode?: "view" | "price";
  accessToken?: string | null;
  onClose: () => void;
  onBuyerActionSuccess?: (result: BuyerQuoteActionResult) => void;
  onAdminQuotePriced?: (result: AdminQuotePricedResult) => void;
  onAdminQuoteDeclined?: (result: AdminQuoteDeclinedResult) => void;
  onOpenOrderInTracker?: (orderId: string, orderStatus?: string | null) => void;
}

const LEGACY_DEFAULT_NOTE_REGEX = /^special corporate volume package discount applied\.?$/i;

function computeIsExpired(quote: any | null): boolean {
  if (!quote) return false;
  if (quote.isExpired || quote.status === "Expired") return true;
  if (quote.status === "Quoted" && quote.validUntil) {
    return new Date(quote.validUntil).getTime() < Date.now();
  }
  return false;
}

function getHistoryActionLabel(action: string): string {
  switch (action) {
    case "quoted":
      return "Formal quote sent";
    case "revised":
      return "Revised quote sent";
    case "revision_requested":
      return "Customer requested revision";
    case "accepted":
      return "Customer accepted quote";
    case "declined":
      return "Quotation declined";
    default:
      return action;
  }
}

/**
 * Shared role-aware Quotation Detail Modal used across Quotation Management,
 * Admin Inquiries chat, and Customer Order/Quotation chat.
 * Always loads the live state of the quotation from the server so older chat links
 * never allow acting on stale pricing.
 */
export function QuotationDetailModal({
  role,
  quotationId,
  initialQuote = null,
  initialMode = "view",
  accessToken = null,
  onClose,
  onBuyerActionSuccess,
  onAdminQuotePriced,
  onAdminQuoteDeclined,
  onOpenOrderInTracker,
}: QuotationDetailModalProps) {
  const [quote, setQuote] = useState<any | null>(initialQuote);
  const [loading, setLoading] = useState(!initialQuote);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "price">(role === "admin" ? initialMode : "view");

  // Buyer action state
  const [buyerConfirm, setBuyerConfirm] = useState<"accept" | "decline" | null>(null);
  const [buyerDeclineReason, setBuyerDeclineReason] = useState("");
  const [buyerSubmitting, setBuyerSubmitting] = useState(false);
  const [acceptedResult, setAcceptedResult] = useState<{
    orderId?: string | null;
    orderAccessToken?: string | null;
    nextStep?: string;
  } | null>(null);
  const buyerSubmittingRef = useRef(false);

  // Admin pricing & decline state
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const quoteSubmittingRef = useRef(false);
  const [adminDeclineConfirm, setAdminDeclineConfirm] = useState(false);
  const [adminDeclineReason, setAdminDeclineReason] = useState("");
  const [adminDeclining, setAdminDeclining] = useState(false);
  const adminDecliningRef = useRef(false);

  const [pricingForm, setPricingForm] = useState({
    shippingFee: 150,
    discount: 0,
    validUntilDays: 15,
    estimatedDelivery: "",
    notes: "",
    itemPrices: {} as Record<string, number>,
  });

  const populatePricingForm = useCallback((q: any) => {
    if (!q) return;
    const initialItemPrices: Record<string, number> = {};
    (q.items || []).forEach((item: any) => {
      initialItemPrices[item.id] = Number(
        item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0
      );
    });
    const existingNote = typeof q.adminNotes === "string" ? q.adminNotes.trim() : "";
    const cleanExistingNote = LEGACY_DEFAULT_NOTE_REGEX.test(existingNote) ? "" : existingNote;
    setPricingForm({
      shippingFee: Number(q.adminShippingFee ?? 150),
      discount: Number(q.adminDiscount ?? 0),
      validUntilDays: 15,
      estimatedDelivery: q.estimatedDelivery || "",
      notes: cleanExistingNote,
      itemPrices: initialItemPrices,
    });
  }, []);

  const fetchLatestQuote = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const res = await getQuotationByIdAction(quotationId, accessToken);
        if (res.success && res.quotation) {
          setQuote(res.quotation);
          populatePricingForm(res.quotation);
        } else {
          setLoadError(res.error || "Unable to load quotation details.");
        }
      } catch (err: any) {
        setLoadError(err?.message || "Unable to load quotation details.");
      } finally {
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    [quotationId, accessToken, populatePricingForm]
  );

  useEffect(() => {
    if (initialQuote) {
      setQuote(initialQuote);
      populatePricingForm(initialQuote);
      // Silently refresh in view mode so even preloaded quotes stay current
      if (initialMode === "view") {
        void fetchLatestQuote({ silent: true });
      }
    } else {
      void fetchLatestQuote();
    }
  }, [initialQuote, initialMode, populatePricingForm, fetchLatestQuote]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (buyerSubmitting || quoteSubmitting || adminDeclining) return;
      if (adminDeclineConfirm) {
        setAdminDeclineConfirm(false);
        return;
      }
      if (buyerConfirm) {
        setBuyerConfirm(null);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [buyerSubmitting, quoteSubmitting, adminDeclining, adminDeclineConfirm, buyerConfirm, onClose]);

  const isExpired = computeIsExpired(quote);
  const effectiveStatus = isExpired
    ? "Expired"
    : role === "admin"
      ? getQuotationDisplayStatus(quote)
      : quote?.status || "Submitted";
  const canBuyerRespond = role === "customer" && effectiveStatus === "Quoted" && !isExpired;
  const adminCanEditOrDecline =
    role === "admin" &&
    quote &&
    (effectiveStatus === "Quoted" || isQuotationNeedsAction(effectiveStatus));

  const handleBuyerAccept = async () => {
    if (!quote || buyerSubmitting || buyerSubmittingRef.current) return;
    buyerSubmittingRef.current = true;
    setBuyerSubmitting(true);
    try {
      const res = await acceptQuotationAction(quote.id, accessToken || quote.accessToken, {
        expectedUpdatedAt: quote.updatedAt ? new Date(quote.updatedAt).toISOString() : null,
        requireQuoted: true,
      });

      if (res.success) {
        const updatedQuote = (res as any).quotation || { ...quote, status: "Accepted" };
        const orderId = (res as any).orderId || updatedQuote.orderId || null;
        const orderAccessToken =
          (res as any).accessToken || updatedQuote.orderAccessToken || null;
        const nextStep = (res as any).nextStep || "";

        const alreadyAccepted = Boolean((res as any).alreadyAccepted);
        setQuote(updatedQuote);
        setBuyerConfirm(null);
        setAcceptedResult({ orderId, orderAccessToken, nextStep });
        if (!alreadyAccepted) {
          toast.success(`Quotation ${quote.id} accepted!`);
        }

        if (!alreadyAccepted) {
          onBuyerActionSuccess?.({
            action: "accepted",
            quotation: updatedQuote,
            orderId,
            orderAccessToken,
            nextStep,
            quotationChatMessage: (res as any).quotationChatMessage || null,
            orderChatMessage: (res as any).orderChatMessage || null,
          });
        }

        // Silent background retry if chat insert failed after status commit
        if ((res as any).notificationFailed && (res as any).notificationRetryPayload) {
          void retryBuyerQuoteNotificationAction({
            ...(res as any).notificationRetryPayload,
            accessToken: accessToken || quote.accessToken,
          }).then((retryRes) => {
            if (retryRes.success) {
              onBuyerActionSuccess?.({
                action: "accepted",
                quotation: updatedQuote,
                orderId,
                orderAccessToken,
                nextStep,
                quotationChatMessage: retryRes.quotationChatMessage || null,
                orderChatMessage: retryRes.orderChatMessage || null,
              });
            }
          });
        }
      } else if ((res as any).stale || (res as any).expired) {
        toast.info(
          (res as any).expired
            ? "This quotation has expired."
            : "This quote was updated. Please review the latest version"
        );
        setBuyerConfirm(null);
        await fetchLatestQuote();
      } else {
        toast.error(res.error || "Failed to accept quotation.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to accept quotation.");
    } finally {
      buyerSubmittingRef.current = false;
      setBuyerSubmitting(false);
    }
  };

  const handleBuyerDecline = async () => {
    if (!quote || buyerSubmitting || buyerSubmittingRef.current) return;
    buyerSubmittingRef.current = true;
    setBuyerSubmitting(true);
    try {
      const res = await declineQuoteForRevisionAction({
        quotationId: quote.id,
        reason: buyerDeclineReason.trim() || null,
        accessToken: accessToken || quote.accessToken,
        expectedUpdatedAt: quote.updatedAt ? new Date(quote.updatedAt).toISOString() : null,
      });

      if (res.success) {
        const updatedQuote = (res as any).quotation || {
          ...quote,
          status: "Revision Requested",
          revisionNotes: buyerDeclineReason.trim() || null,
        };
        setQuote(updatedQuote);
        setBuyerConfirm(null);
        setBuyerDeclineReason("");
        toast.success("Your feedback was sent. Our team will prepare a revised price quote.");

        onBuyerActionSuccess?.({
          action: "declined",
          quotation: updatedQuote,
          orderId: (res as any).linkedOrderId || updatedQuote.orderId || null,
          quotationChatMessage: (res as any).quotationChatMessage || null,
          orderChatMessage: (res as any).orderChatMessage || null,
        });

        // Silent background retry if chat insert failed after status commit
        if ((res as any).notificationFailed && (res as any).notificationRetryPayload) {
          void retryBuyerQuoteNotificationAction({
            ...(res as any).notificationRetryPayload,
            accessToken: accessToken || quote.accessToken,
          }).then((retryRes) => {
            if (retryRes.success) {
              onBuyerActionSuccess?.({
                action: "declined",
                quotation: updatedQuote,
                orderId: (res as any).linkedOrderId || updatedQuote.orderId || null,
                quotationChatMessage: retryRes.quotationChatMessage || null,
                orderChatMessage: retryRes.orderChatMessage || null,
              });
            }
          });
        }
      } else if ((res as any).stale || (res as any).expired) {
        toast.info(
          (res as any).expired
            ? "This quotation has expired."
            : "This quote was updated. Please review the latest version"
        );
        setBuyerConfirm(null);
        await fetchLatestQuote();
      } else {
        toast.error(res.error || "Failed to decline price quote.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to decline price quote.");
    } finally {
      buyerSubmittingRef.current = false;
      setBuyerSubmitting(false);
    }
  };

  const handleAdminSavePricing = async () => {
    if (!quote || quoteSubmitting || quoteSubmittingRef.current) return;
    quoteSubmittingRef.current = true;
    setQuoteSubmitting(true);
    try {
      let subtotal = 0;
      const itemPricings = (quote.items || []).map((item: any) => {
        const uPrice =
          pricingForm.itemPrices[item.id] ||
          Number(item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0);
        const itemSub = uPrice * item.quantity;
        subtotal += itemSub;
        return {
          itemId: item.id,
          adminUnitPrice: uPrice,
          adminSubtotal: itemSub,
        };
      });

      const grandTotal = Math.max(0, subtotal + pricingForm.shippingFee - pricingForm.discount);

      const res = await respondToQuotationAction({
        quotationId: quote.id,
        adminSubtotal: subtotal,
        adminShippingFee: pricingForm.shippingFee,
        adminDiscount: pricingForm.discount,
        adminGrandTotal: grandTotal,
        adminNotes: pricingForm.notes.trim(),
        estimatedDelivery: pricingForm.estimatedDelivery,
        validUntilDays: pricingForm.validUntilDays,
        itemPricings,
      });

      if (res.success) {
        const nextStatus = quote.status === "Accepted" ? "Accepted" : "Quoted";
        const savedNotes =
          typeof (res as any).adminNotes === "string"
            ? (res as any).adminNotes
            : pricingForm.notes.trim();
        const pricingMap = new Map(itemPricings.map((p: any) => [p.itemId, p]));
        const updatedQuote = {
          ...quote,
          status: nextStatus,
          isExpired: false,
          items: (quote.items || []).map((item: any) => {
            const match = pricingMap.get(item.id) as any;
            return match
              ? {
                  ...item,
                  adminUnitPrice: String(match.adminUnitPrice),
                  adminSubtotal: String(match.adminSubtotal),
                }
              : item;
          }),
          adminSubtotal: String(subtotal),
          adminShippingFee: String(pricingForm.shippingFee),
          adminDiscount: String(pricingForm.discount),
          adminGrandTotal: String(grandTotal),
          adminNotes: savedNotes,
          validUntil: (res as any).validUntil ?? quote.validUntil,
          updatedAt: (res as any).updatedAt ?? new Date().toISOString(),
          history: (res as any).history ?? quote.history,
          estimatedDelivery: pricingForm.estimatedDelivery || quote.estimatedDelivery,
        };

        setQuote(updatedQuote);
        onAdminQuotePriced?.({
          quotation: updatedQuote,
          linkedOrderId: (res as any).linkedOrderId || null,
          orderChatMessage: (res as any).orderChatMessage || null,
          quotationChatMessage: (res as any).quotationChatMessage || null,
          subtotal,
          shippingFee: pricingForm.shippingFee,
          discount: pricingForm.discount,
          grandTotal,
          estimatedDelivery: pricingForm.estimatedDelivery || undefined,
          notificationFailed: Boolean((res as any).notificationFailed),
          notificationRetryPayload: (res as any).notificationRetryPayload || null,
        });
        onClose();
      } else {
        toast.error(res.error || "Failed to submit pricing response");
      }
    } finally {
      quoteSubmittingRef.current = false;
      setQuoteSubmitting(false);
    }
  };

  const handleAdminConfirmDecline = async () => {
    if (!quote || adminDeclining || adminDecliningRef.current) return;
    adminDecliningRef.current = true;
    setAdminDeclining(true);
    try {
      const trimmedReason = adminDeclineReason.trim();
      const res = await declineQuotationAction(quote.id, null, trimmedReason || null);
      const updatedQuote = (res as any)?.quotation;
      const affectedRows = Number((res as any)?.affectedRows ?? (updatedQuote ? 1 : 0));

      if (res.success && affectedRows > 0 && updatedQuote?.status === "Declined") {
        const merged = { ...quote, ...updatedQuote };
        setQuote(merged);
        setAdminDeclineConfirm(false);
        setAdminDeclineReason("");
        setMode("view");

        onAdminQuoteDeclined?.({
          quotation: merged,
          cancelledOrders: Array.isArray((res as any).cancelledOrders)
            ? (res as any).cancelledOrders
            : [],
          orderChatMessages: Array.isArray((res as any).orderChatMessages)
            ? (res as any).orderChatMessages
            : [],
          quotationChatMessage: (res as any).quotationChatMessage || null,
          notificationFailed: Boolean((res as any).notificationFailed),
          notificationRetryPayload: (res as any).notificationRetryPayload || null,
        });
      } else {
        toast.error(
          res.error || "Database did not confirm the decline update. Row was left unchanged."
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to decline quotation.");
    } finally {
      adminDecliningRef.current = false;
      setAdminDeclining(false);
    }
  };

  const quoteHistory: any[] = Array.isArray(quote?.history) ? quote.history : [];
  const continueOrderId = acceptedResult?.orderId || quote?.orderId || null;
  const continueOrderToken = acceptedResult?.orderAccessToken || quote?.orderAccessToken || null;
  const continueOrderHref = continueOrderId
    ? `/orders/${continueOrderId}${
        continueOrderToken ? `?access=${encodeURIComponent(continueOrderToken)}` : ""
      }`
    : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quotation-detail-modal-title"
      >
        <div className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b pb-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="quotation-detail-modal-title"
                  className="font-bold text-base sm:text-lg text-neutral-900"
                >
                  {mode === "price" && role === "admin"
                    ? `Respond to Quotation ${quote?.id || quotationId}`
                    : `Quotation ${quote?.id || quotationId}`}
                </h3>
                {quote && <AdminStatusBadge status={effectiveStatus} compact />}
              </div>
              {quote && (
                <p className="text-xs text-neutral-500 break-words">
                  Customer: {quote.customerName || quote.email} ({quote.company || "Individual"})
                  {quote.email ? ` · ${quote.email}` : ""}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={buyerSubmitting || quoteSubmitting || adminDeclining}
              onClick={onClose}
              aria-label="Close modal"
              className="text-neutral-400 hover:text-neutral-600 font-bold text-lg disabled:opacity-40 shrink-0"
            >
              ✕
            </button>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-neutral-500">
              <Loader2 className="w-5 h-5 animate-spin text-neutral-700" />
              <span>Loading latest quotation details...</span>
            </div>
          ) : loadError || !quote ? (
            <div className="py-8 text-center space-y-3">
              <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-red-50 text-red-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-xs text-neutral-700 max-w-sm mx-auto">
                {loadError || "Quotation could not be loaded."}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void fetchLatestQuote()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          ) : mode === "view" || role === "customer" ? (
            <>
              {/* Line Items */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                  Line Items
                </h4>
                <div className="space-y-2">
                  {(quote.items || []).map((item: any) => {
                    const unitPrice = Number(
                      item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0
                    );
                    const lineTotal = Number(
                      item.adminSubtotal || unitPrice * (item.quantity || 1)
                    );
                    return (
                      <div
                        key={item.id}
                        className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 text-xs"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-neutral-900">{item.productName}</div>
                          <div className="text-neutral-500">
                            Qty:{" "}
                            <span className="font-semibold text-neutral-800">{item.quantity}</span>{" "}
                            | Event:{" "}
                            <span className="font-semibold text-neutral-800">
                              {formatEventType(item.eventType, item.eventTypeOther)}
                            </span>
                          </div>
                          {item.printMethod && (
                            <div className="text-[11px] text-neutral-400">
                              Print: {item.printMethod} (
                              {item.placement || item.printPlacement || "Chest"})
                            </div>
                          )}
                          <ItemArtworkSummary item={item} />
                        </div>
                        <div className="text-left sm:text-right shrink-0">
                          <div className="font-semibold text-neutral-900 tabular-nums">
                            {formatPHP(lineTotal)}
                          </div>
                          <div className="text-[11px] text-neutral-500 tabular-nums">
                            {formatPHP(unitPrice)} / unit
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pricing Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-neutral-50 p-3 rounded-lg border border-neutral-200">
                <div>
                  <div className="text-neutral-500">Subtotal</div>
                  <div className="font-semibold text-neutral-900 tabular-nums mt-0.5">
                    {formatPHP(quote.adminSubtotal || quote.estimatedTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">Shipping Fee</div>
                  <div className="font-semibold text-neutral-900 tabular-nums mt-0.5">
                    {formatPHP(quote.adminShippingFee ?? 0)}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">Discount</div>
                  <div className="font-semibold text-neutral-900 tabular-nums mt-0.5">
                    {formatPHP(quote.adminDiscount ?? 0)}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">
                    {quote.adminGrandTotal ? "Formal Quote" : "Estimated Total"}
                  </div>
                  <div className="font-bold text-neutral-900 tabular-nums mt-0.5">
                    {formatPHP(quote.adminGrandTotal || quote.estimatedTotal)}
                  </div>
                </div>
              </div>

              {/* Status Banners */}
              {effectiveStatus === "Declined" &&
                (quote.declinedAt || quote.declinedBy || quote.declineReason) && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 font-semibold">
                      <span>Quotation Declined</span>
                      {quote.declinedAt && (
                        <span className="font-normal text-red-700">
                          on {formatDate(quote.declinedAt)}
                        </span>
                      )}
                      {quote.declinedBy && (
                        <span className="font-normal text-red-700">by {quote.declinedBy}</span>
                      )}
                    </div>
                    {quote.declineReason && (
                      <p className="text-red-800">
                        <span className="font-semibold">Reason: </span>
                        {quote.declineReason}
                      </p>
                    )}
                  </div>
                )}

              {effectiveStatus === "Expired" && (
                <div className="p-3 bg-neutral-100 border border-neutral-200 rounded-lg text-xs text-neutral-700">
                  <span className="font-semibold text-neutral-900">Quotation Expired</span>
                  {quote.validUntil ? ` (valid until ${formatDate(quote.validUntil)})` : ""}. Please
                  message our team in chat if you need an updated price quote.
                </div>
              )}

              {role === "admin" && effectiveStatus === "Completed" && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>Quotation Completed</span>
                    </div>
                    <p className="text-emerald-800">
                      Linked order{" "}
                      <span className="font-mono font-semibold">{quote.orderId || quote.id}</span>{" "}
                      reached{" "}
                      <strong className="text-emerald-950">
                        {quote.orderStatus === "Archive" ? "Archive" : "Completion"}
                      </strong>
                      {quote.orderCompletedAt ? ` on ${formatDate(quote.orderCompletedAt)}` : ""}.
                    </p>
                  </div>
                  {onOpenOrderInTracker && quote.orderId && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenOrderInTracker(quote.orderId, quote.orderStatus);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold transition shrink-0"
                    >
                      <span>Open in Orders &amp; Timeline</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {role === "customer" && effectiveStatus === "Accepted" && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {acceptedResult
                        ? `Quote accepted! Your order ${continueOrderId || quote.id} is confirmed.`
                        : "This quotation has been accepted."}
                    </span>
                  </div>
                  {acceptedResult?.nextStep && (
                    <p className="text-emerald-800">
                      <span className="font-semibold">Next step: </span>
                      {acceptedResult.nextStep}
                    </p>
                  )}
                  {continueOrderHref && (
                    <div>
                      <Link
                        href={continueOrderHref}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition"
                      >
                        <span>Continue to Order</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              )}

              {role === "customer" && effectiveStatus === "Revision Requested" && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                  <div className="font-semibold">Revision Requested</div>
                  <p className="text-amber-800">
                    You declined the previous price quote and requested a new one. Our team will
                    send a revised price quote in this chat shortly.
                  </p>
                </div>
              )}

              {/* Delivery, Validity, Notes */}
              {(quote.estimatedDelivery ||
                quote.validUntil ||
                quote.adminNotes ||
                quote.revisionNotes) && (
                <div className="space-y-2 text-xs">
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-neutral-600">
                    {quote.estimatedDelivery && (
                      <span>
                        Est. Delivery:{" "}
                        <strong className="text-neutral-900">{quote.estimatedDelivery}</strong>
                      </span>
                    )}
                    {quote.validUntil && (
                      <span>
                        Valid Until:{" "}
                        <strong className="text-neutral-900">{formatDate(quote.validUntil)}</strong>
                      </span>
                    )}
                  </div>
                  {quote.adminNotes && (
                    <div className="p-2.5 bg-neutral-50 border border-neutral-200 rounded text-neutral-700">
                      <span className="font-semibold text-neutral-900">Admin Notes: </span>
                      {quote.adminNotes}
                    </div>
                  )}
                  {quote.revisionNotes && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-amber-900">
                      <span className="font-semibold">Customer Revision Notes: </span>
                      {quote.revisionNotes}
                    </div>
                  )}
                </div>
              )}

              {/* Quote History */}
              {quoteHistory.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-neutral-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-neutral-400" />
                    Quote History
                  </h4>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {[...quoteHistory].reverse().map((entry, idx) => (
                      <div
                        key={`${entry.createdAt}-${idx}`}
                        className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-[11px] space-y-0.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-neutral-900">
                            {getHistoryActionLabel(entry.action)}
                          </span>
                          <span className="text-neutral-400">{formatDate(entry.createdAt)}</span>
                        </div>
                        {entry.grandTotal && (
                          <div className="text-neutral-700 tabular-nums">
                            Total: <strong>{formatPHP(entry.grandTotal)}</strong>
                            {Number(entry.discount || 0) > 0
                              ? ` · Discount: ${formatPHP(entry.discount)}`
                              : ""}
                          </div>
                        )}
                        {entry.note && (
                          <p className="text-neutral-600 break-words">
                            <span className="font-medium text-neutral-700">
                              {entry.action === "revision_requested" || entry.action === "declined"
                                ? "Reason: "
                                : "Note: "}
                            </span>
                            {entry.note}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Buyer Confirmation Panels */}
              {role === "customer" && buyerConfirm === "accept" && canBuyerRespond && (
                <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-300 space-y-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-neutral-900">Accept this quote?</div>
                    <p className="text-neutral-600">
                      Confirm accepting{" "}
                      <span className="font-mono font-semibold text-neutral-900">{quote.id}</span>{" "}
                      for{" "}
                      <strong className="text-neutral-900">
                        {formatPHP(quote.adminGrandTotal || quote.estimatedTotal)}
                      </strong>
                      . This will lock in the price and move your order to the next step.
                    </p>
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={buyerSubmitting}
                      onClick={() => setBuyerConfirm(null)}
                      className="px-3.5 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-200/70 rounded-lg disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={buyerSubmitting}
                      onClick={handleBuyerAccept}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-60"
                    >
                      {buyerSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {buyerSubmitting ? "Accepting..." : "Confirm Accept"}
                    </button>
                  </div>
                </div>
              )}

              {role === "customer" && buyerConfirm === "decline" && canBuyerRespond && (
                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-neutral-900">Decline this quote?</div>
                    <p className="text-neutral-600">
                      Your order will remain open and our team will be notified to prepare a new
                      price quote for you.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="buyer-decline-quote-reason"
                      className="block font-medium text-neutral-700"
                    >
                      Reason <span className="text-neutral-400 font-normal">(optional)</span>
                    </label>
                    <textarea
                      id="buyer-decline-quote-reason"
                      rows={3}
                      maxLength={1000}
                      disabled={buyerSubmitting}
                      value={buyerDeclineReason}
                      onChange={(e) => setBuyerDeclineReason(e.target.value)}
                      placeholder="Let us know your target budget, quantity changes, or other adjustments..."
                      className="w-full p-2.5 bg-white border border-neutral-300 rounded-lg text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
                    />
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={buyerSubmitting}
                      onClick={() => {
                        setBuyerConfirm(null);
                        setBuyerDeclineReason("");
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-200/70 rounded-lg disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={buyerSubmitting}
                      onClick={handleBuyerDecline}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent/90 rounded-lg shadow-sm disabled:opacity-60"
                    >
                      {buyerSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {buyerSubmitting ? "Sending..." : "Confirm Decline"}
                    </button>
                  </div>
                </div>
              )}

              {/* Footer */}
              {role === "admin" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
                  <div>
                    {adminCanEditOrDecline && (
                      <button
                        type="button"
                        disabled={adminDeclining}
                        onClick={() => {
                          setAdminDeclineReason("");
                          setAdminDeclineConfirm(true);
                        }}
                        className="px-3 py-2 text-xs font-semibold text-destructive hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                      >
                        Decline Quotation
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {adminCanEditOrDecline && (
                      <button
                        type="button"
                        onClick={() => setMode("price")}
                        className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm"
                      >
                        {effectiveStatus === "Quoted" ? "Edit Pricing" : "Price Quote"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                !buyerConfirm && (
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-3 border-t">
                    <button
                      type="button"
                      disabled={buyerSubmitting}
                      onClick={onClose}
                      className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
                    >
                      Close
                    </button>
                    {canBuyerRespond && (
                      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
                        <button
                          type="button"
                          disabled={buyerSubmitting}
                          onClick={() => setBuyerConfirm("decline")}
                          className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg disabled:opacity-50"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          disabled={buyerSubmitting}
                          onClick={() => setBuyerConfirm("accept")}
                          className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-50"
                        >
                          Accept Quote
                        </button>
                      </div>
                    )}
                  </div>
                )
              )}
            </>
          ) : (
            /* Admin Pricing Mode */
            <>
              {quoteSubmitting && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Processing quotation update... Please wait.</span>
                </div>
              )}

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-neutral-700 uppercase tracking-wider">
                  Line Items Pricing &amp; Customizations
                </h4>
                <div className="space-y-2">
                  {(quote.items || []).map((item: any) => (
                    <div
                      key={item.id}
                      className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex-1">
                        <div className="font-bold text-neutral-900">{item.productName}</div>
                        <div className="text-neutral-500">
                          Qty:{" "}
                          <span className="font-semibold text-neutral-800">{item.quantity}</span> |
                          Event:{" "}
                          <span className="font-semibold text-neutral-800">
                            {formatEventType(item.eventType, item.eventTypeOther)}
                          </span>
                        </div>
                        {item.printMethod && (
                          <div className="text-[11px] text-neutral-400">
                            Print: {item.printMethod} (
                            {item.placement || item.printPlacement || "Chest"})
                          </div>
                        )}
                        <ItemArtworkSummary item={item} />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-neutral-600 font-medium">Unit Price (₱):</label>
                        <input
                          type="number"
                          min="1"
                          value={
                            pricingForm.itemPrices[item.id] ??
                            item.adminUnitPrice ??
                            item.estimatedUnitPrice ??
                            item.unitPrice ??
                            0
                          }
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setPricingForm((prev) => ({
                              ...prev,
                              itemPrices: { ...prev.itemPrices, [item.id]: val },
                            }));
                          }}
                          className="w-24 px-2 py-1 border border-neutral-300 rounded text-right font-mono font-semibold"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-neutral-600 font-medium mb-1">
                    Shipping Fee (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={pricingForm.shippingFee}
                    onChange={(e) =>
                      setPricingForm((prev) => ({ ...prev, shippingFee: Number(e.target.value) }))
                    }
                    className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-neutral-600 font-medium mb-1">Discount (₱)</label>
                  <input
                    type="number"
                    min="0"
                    value={pricingForm.discount}
                    onChange={(e) =>
                      setPricingForm((prev) => ({ ...prev, discount: Number(e.target.value) }))
                    }
                    className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-neutral-600 font-medium mb-1">
                    Quote Validity (Days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={pricingForm.validUntilDays}
                    onChange={(e) =>
                      setPricingForm((prev) => ({
                        ...prev,
                        validUntilDays: Number(e.target.value),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-neutral-600 font-medium mb-1">Delivery Date</label>
                  <input
                    type="date"
                    value={pricingForm.estimatedDelivery}
                    onChange={(e) =>
                      setPricingForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 border border-neutral-300 rounded text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-neutral-600 font-medium mb-1">
                  Notes for Customer
                </label>
                <textarea
                  rows={2}
                  value={pricingForm.notes}
                  placeholder="Optional note to include in the buyer's quote notification..."
                  onChange={(e) => setPricingForm((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full p-2 border border-neutral-300 rounded text-xs focus:ring-2 focus:ring-neutral-900"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t">
                <button
                  type="button"
                  disabled={quoteSubmitting}
                  onClick={() => (initialMode === "view" ? setMode("view") : onClose())}
                  className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={quoteSubmitting}
                  onClick={handleAdminSavePricing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-60"
                >
                  {quoteSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {quoteSubmitting ? "Processing..." : "Send Formal Price Quote"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Admin Confirm Decline Modal */}
      {role === "admin" && adminDeclineConfirm && quote && (
        <div
          className="fixed inset-0 z-[70] bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-decline-quote-modal-title"
        >
          <div className="bg-white rounded-sm max-w-md w-full p-5 sm:p-6 shadow-2xl border border-neutral-200 space-y-4">
            <div className="space-y-1">
              <h3
                id="admin-decline-quote-modal-title"
                className="text-base font-bold text-neutral-900"
              >
                Decline this quotation?
              </h3>
              <p className="text-xs text-neutral-500">
                Quotation{" "}
                <span className="font-mono font-semibold text-neutral-700">{quote.id}</span> will be
                marked as Declined and moved to the Declined tab. All quotation details will be
                preserved.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-decline-quote-reason"
                className="block text-xs font-medium text-neutral-700"
              >
                Reason <span className="text-neutral-400 font-normal">(optional)</span>
              </label>
              <textarea
                id="admin-decline-quote-reason"
                rows={3}
                maxLength={1000}
                disabled={adminDeclining}
                value={adminDeclineReason}
                onChange={(e) => setAdminDeclineReason(e.target.value)}
                placeholder="Add an optional note explaining why this quotation was declined..."
                className="w-full p-2.5 border border-neutral-200 rounded-sm text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 disabled:opacity-50"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                disabled={adminDeclining}
                onClick={() => {
                  setAdminDeclineConfirm(false);
                  setAdminDeclineReason("");
                }}
                className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-sm transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={adminDeclining}
                onClick={handleAdminConfirmDecline}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-destructive hover:bg-red-700 rounded-sm shadow-sm transition-colors disabled:opacity-60"
              >
                {adminDeclining && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {adminDeclining ? "Declining..." : "Decline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
