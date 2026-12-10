"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  getQuotationByIdAction,
  acceptQuotationAction,
  declineQuotationAction,
  requestRevisionAction,
} from "@/lib/actions/quotations";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { formatPHP, formatDate, formatEventType } from "@/lib/utils";
import {
  FileText,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Calendar,
  Building,
  MapPin,
  Clock,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { QuotationChat } from "@/components/quotations/QuotationChat";
import { StatusStepper } from "@/components/orders/StatusStepper";

export default function QuotationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const quotationId = typeof params.id === "string" ? params.id : "";

  const [quote, setQuote] = useState<any>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Revision Modal State
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisionNotes, setRevisionNotes] = useState("");

  const silentRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadQuote = useCallback(
    async (tokenOverride?: string | null, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      const token =
        tokenOverride !== undefined
          ? tokenOverride
          : typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("access")
          : null;
      const res = await getQuotationByIdAction(quotationId, token);
      if (res.success && res.quotation) {
        setQuote(res.quotation);
      }
      if (!options?.silent) {
        setLoading(false);
      }
    },
    [quotationId]
  );

  const scheduleSilentQuoteRefresh = useCallback(() => {
    if (silentRefreshTimerRef.current) return;
    silentRefreshTimerRef.current = setTimeout(() => {
      silentRefreshTimerRef.current = null;
      void loadQuote(undefined, { silent: true });
    }, 350);
  }, [loadQuote]);

  useEffect(() => {
    let token: string | null = null;
    if (typeof window !== "undefined") {
      token = new URLSearchParams(window.location.search).get("access");
      setAccessToken(token);
    }
    loadQuote(token);
    return () => {
      if (silentRefreshTimerRef.current) {
        clearTimeout(silentRefreshTimerRef.current);
        silentRefreshTimerRef.current = null;
      }
    };
  }, [quotationId, loadQuote]);

  const handleAccept = async () => {
    if (!confirm("Are you sure you want to accept this quotation? This will create an official order.")) {
      return;
    }

    setActionLoading(true);
    try {
      const res = await acceptQuotationAction(quotationId, accessToken);
      if (res.success && res.orderId) {
        try {
          const key = "miximize_recent_orders";
          const prev = JSON.parse(localStorage.getItem(key) || "[]");
          const next = [res.orderId, ...(Array.isArray(prev) ? prev.filter((id) => id !== res.orderId) : [])].slice(0, 10);
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        toast.success(`Quotation accepted! Order ${res.orderId} created.`);
        const tokenParam = (res as any).accessToken
          ? `&access=${encodeURIComponent((res as any).accessToken)}`
          : "";
        router.push(`/orders/${res.orderId}?confirmed=1${tokenParam}`);
      } else {
        toast.error(res.error || "Failed to accept quotation.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDecline = async () => {
    if (!confirm("Are you sure you want to decline this quotation?")) {
      return;
    }

    setActionLoading(true);
    try {
      const res = await declineQuotationAction(quotationId, accessToken);
      if (res.success) {
        toast.success("Quotation declined.");
        if ((res as any).quotation) {
          setQuote((prev: any) => ({
            ...prev,
            ...(res as any).quotation,
            status: "Declined",
          }));
        } else {
          await loadQuote(accessToken);
        }
      } else {
        toast.error(res.error || "Failed to decline quotation.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionNotes.trim() || revisionNotes.trim().length < 5) {
      toast.error("Please provide at least 5 characters for your revision request.");
      return;
    }

    setActionLoading(true);
    try {
      const res = await requestRevisionAction({
        quotationId,
        revisionNotes: revisionNotes.trim(),
        accessToken,
      });
      if (res.success) {
        toast.success("Revision request sent to our sales team!");
        setRevisionModalOpen(false);
        setRevisionNotes("");
        loadQuote();
      } else {
        toast.error(res.error || "Failed to submit revision.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-xs text-neutral-400">
        Loading quotation details...
      </div>
    );
  }

  if (!quote) {
    return (
      <div className="container mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-neutral-900">Quotation not found</h2>
        <Link href="/requests">
          <Button variant="outline" size="sm" className="text-xs">
            Back to My Requests
          </Button>
        </Link>
      </div>
    );
  }

  const canConfirm = quote.status === "Quoted" || quote.status === "Submitted";
  const isAccepted = quote.status === "Accepted";
  const isDeclined = quote.status === "Declined";

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 max-w-5xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/requests" className="hover:text-primary transition-colors flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to My Requests
        </Link>
        <span>/</span>
        <span className="font-mono font-bold text-neutral-900">{quote.id}</span>
      </div>

      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-4 sm:p-8 shadow-sm mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h1 className="text-xl sm:text-3xl font-black font-mono text-neutral-900 break-all">
                {quote.id}
              </h1>
              <Badge
                className={
                  quote.status === "Quoted"
                    ? "bg-neutral-900 text-white border-neutral-900 text-xs"
                    : quote.status === "Accepted"
                    ? "bg-neutral-900 text-white text-xs"
                    : quote.status === "Declined"
                    ? "bg-red-50 text-red-700 border border-red-200 text-xs"
                    : "bg-white border border-neutral-900 text-neutral-800 text-xs"
                }
              >
                {quote.status}
              </Badge>
            </div>
            <p className="text-xs text-neutral-500 mt-1 flex flex-wrap items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
              <span>Requested on {formatDate(quote.createdAt)}</span>
              {quote.validUntil && (
                <>
                  <span>•</span>
                  <span>Valid until {formatDate(quote.validUntil)}</span>
                </>
              )}
              <span>•</span>
              <span>
                Expected Delivery:{" "}
                <strong className={quote.estimatedDelivery ? "text-neutral-800" : "text-accent"}>
                  {quote.estimatedDelivery
                    ? quote.status === "Submitted" || quote.status === "Under Review"
                      ? `${formatDate(quote.estimatedDelivery)} (Proposed — awaiting admin confirmation)`
                      : formatDate(quote.estimatedDelivery)
                    : "Pending (awaiting admin confirmation)"}
                </strong>
              </span>
            </p>
          </div>

          {/* Action buttons if Quoted or Submitted */}
          {canConfirm && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={handleAccept}
                disabled={actionLoading}
                className="bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 h-auto py-2 whitespace-normal text-left sm:text-center"
              >
                <CheckCircle2 className="w-4 h-4" />
                {quote.status === "Quoted" ? "Accept Proposal & Get Order ID" : "Confirm Order & Get Order ID"}
              </Button>
              <Button
                variant="outline"
                onClick={() => setRevisionModalOpen(true)}
                disabled={actionLoading}
                className="text-xs border-neutral-300"
              >
                Request Revision
              </Button>
              <Button
                variant="ghost"
                onClick={handleDecline}
                disabled={actionLoading}
                className="text-xs text-destructive hover:text-destructive hover:bg-neutral-100"
              >
                Decline
              </Button>
            </div>
          )}

          {isDeclined && (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-700 bg-red-50 px-3 py-2 rounded-lg border border-red-200">
              <XCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>Declined</span>
            </div>
          )}

          {isAccepted && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 bg-white px-3 py-2 rounded-lg border border-neutral-900">
                <CheckCircle2 className="w-4 h-4 text-neutral-900" />
                <span>Confirmed{quote.orderId ? ` — Order ${quote.orderId}` : ""}</span>
              </div>
              {quote.orderId && (
                <Link href={`/orders/${quote.orderId}`}>
                  <Button size="sm" className="text-xs gap-1.5">
                    View Order <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="pt-6 pb-2 border-t mt-6">
          <StatusStepper currentStatus={quote.status} entityKind="quotation" />
        </div>

        {/* Client & Delivery Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 text-xs">
          <div className="space-y-1.5">
            <span className="font-bold text-neutral-400 uppercase tracking-wider block text-[10px]">
              Customer Details
            </span>
            <p className="font-bold text-neutral-900 text-sm">{quote.customerName}</p>
            {quote.company && <p className="text-neutral-600">{quote.company}</p>}
            <p className="text-neutral-600">{quote.email}</p>
            <p className="text-neutral-600">{quote.phone}</p>
          </div>

          <div className="space-y-1.5">
            <span className="font-bold text-neutral-400 uppercase tracking-wider block text-[10px]">
              Destination Address
            </span>
            <div className="flex items-start gap-1.5 text-neutral-700">
              <MapPin className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <span>
                {quote.shippingStreet}, {quote.shippingCity}, {quote.shippingRegion} {quote.shippingPostalCode}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Declined banner if present */}
      {isDeclined && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 mb-8 text-xs text-red-900 space-y-1">
          <div className="font-bold flex flex-wrap items-center gap-2">
            <span>This quotation has been declined.</span>
            {quote.declinedAt && (
              <span className="font-normal text-red-700">
                ({formatDate(quote.declinedAt)})
              </span>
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

      {/* Revision notes banner if present */}
      {quote.revisionNotes && (
        <div className="p-4 rounded-xl bg-white border border-neutral-900 mb-8 text-xs text-neutral-900 space-y-1">
          <span className="font-bold block">Revision Requested:</span>
          <p className="italic">{quote.revisionNotes}</p>
        </div>
      )}

      <QuotationChat
        quotationId={quote.id}
        accessToken={accessToken || quote.accessToken}
        onQuotationUpdated={scheduleSilentQuoteRefresh}
      />

      {/* Items Table */}
      <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden shadow-sm mb-8">
        <div className="p-5 border-b bg-neutral-50">
          <h2 className="font-bold text-sm text-neutral-900 uppercase tracking-wider">
            Quoted Products Breakdown
          </h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="text-xs">
              <TableHead className="font-bold">Item & Specs</TableHead>
              <TableHead className="font-bold">Event Type</TableHead>
              <TableHead className="font-bold text-center">Qty</TableHead>
              <TableHead className="font-bold text-right">Unit Price</TableHead>
              <TableHead className="font-bold text-right">Subtotal</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {quote.items?.map((item: any, idx: number) => {
              const unitPrice = Number(item.adminUnitPrice || item.estimatedUnitPrice);
              const subtotal = Number(item.adminSubtotal || item.estimatedSubtotal);

              return (
                <TableRow key={idx} className="text-xs hover:bg-neutral-50/50">
                  <TableCell className="py-4">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-lg bg-neutral-50 border p-1 shrink-0 flex items-center justify-center">
                        <ProductSvg productId={item.productId} className="w-9 h-9" />
                      </div>
                      <div className="space-y-0.5">
                        <span className="font-bold text-neutral-900 block">{item.productName}</span>
                        <div className="text-[11px] text-neutral-500">
                          Color: <strong>{item.color}</strong>
                          {item.size && ` • Size: ${item.size}`}
                          {` • ${item.printMethod}`}
                        </div>
                        <div className="text-[11px] text-neutral-400">
                          Placement: {item.placement}
                        </div>
                        {item.designNotes && (
                          <div className="text-[10px] text-neutral-400 italic">
                            Notes: &quot;{item.designNotes}&quot;
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-4 font-medium text-neutral-700">
                    {formatEventType(item.eventType, item.eventTypeOther)}
                  </TableCell>
                  <TableCell className="py-4 text-center font-bold text-neutral-900">
                    {item.quantity}
                  </TableCell>
                  <TableCell className="py-4 text-right font-semibold text-neutral-900">
                    {formatPHP(unitPrice)}
                  </TableCell>
                  <TableCell className="py-4 text-right font-extrabold text-neutral-900">
                    {formatPHP(subtotal)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {/* Pricing Summary Footer */}
        <div className="p-6 bg-neutral-50 border-t border-neutral-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="text-xs text-neutral-500 max-w-sm">
            {quote.adminNotes ? (
              <p>
                <strong>Admin Notes:</strong> {quote.adminNotes}
              </p>
            ) : (
              <p>Preliminary pricing based on standard factory tiers. Sales admins verify final rates.</p>
            )}
          </div>
          <div className="space-y-1.5 text-xs text-right w-full sm:w-64">
            <div className="flex justify-between text-neutral-600">
              <span>Items Subtotal:</span>
              <span className="font-semibold text-neutral-900">
                {formatPHP(quote.adminSubtotal || quote.estimatedTotal)}
              </span>
            </div>
            {quote.adminShippingFee && (
              <div className="flex justify-between text-neutral-600">
                <span>Shipping Fee:</span>
                <span className="font-semibold text-neutral-900">
                  {formatPHP(quote.adminShippingFee)}
                </span>
              </div>
            )}
            {Number(quote.adminDiscount) > 0 && (
              <div className="flex justify-between text-neutral-900 font-semibold">
                <span>Volume Discount:</span>
                <span>-{formatPHP(quote.adminDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-neutral-900 pt-2 border-t">
              <span>Total Quoted:</span>
              <span className="text-primary font-black">
                {formatPHP(quote.adminGrandTotal || quote.estimatedTotal)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Revision Modal Dialog */}
      <Dialog open={revisionModalOpen} onOpenChange={setRevisionModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Request Quotation Revision</DialogTitle>
            <DialogDescription className="text-xs">
              Let our sales admin know what adjustments you need (e.g., higher volume discount, adjusted timeline, or print placement).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRevisionSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Textarea
                placeholder="Describe your requested adjustments here..."
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                className="text-xs min-h-[100px]"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRevisionModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={actionLoading || !revisionNotes.trim()}
                className="bg-primary text-xs font-semibold"
              >
                {actionLoading ? "Submitting..." : "Send Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
