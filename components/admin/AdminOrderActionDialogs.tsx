"use client";

import React, { useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatPHP } from "@/lib/utils";
import { confirmOrderPaymentAction, declineOrderPaymentAction } from "@/lib/actions/order-admin";

interface PaymentVerifyDialogProps {
  order: any | null;
  onClose: () => void;
  onReload: () => Promise<void>;
}

export function AdminPaymentVerifyDialog({ order, onClose, onReload }: PaymentVerifyDialogProps) {
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [decliningPayment, setDecliningPayment] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  if (!order) return null;

  const hasPendingPayment = (order.payments || []).some((p: any) => p.status === "Pending");

  const handleClose = () => {
    setDeclineReason("");
    onClose();
  };

  const handleConfirmPayment = async () => {
    setConfirmingPayment(true);
    const pendingPayment = order.payments?.find((p: any) => p.status === "Pending");
    const paymentId = pendingPayment?.id || order.payments?.[0]?.id || "";
    const expectedRef = pendingPayment ? pendingPayment.referenceNumber || "" : undefined;
    const res = await confirmOrderPaymentAction(paymentId, order.id, expectedRef);
    setConfirmingPayment(false);
    if (res.success) {
      toast.success(`Order ${order.id} payment verified!`);
      handleClose();
      onReload();
    } else {
      toast.error(res.error || "Failed to confirm payment");
      onReload();
    }
  };

  const handleDeclinePayment = async () => {
    const pendingPayment = order.payments?.find((p: any) => p.status === "Pending");
    if (!pendingPayment) return;
    setDecliningPayment(true);
    const res = await declineOrderPaymentAction(pendingPayment.id, order.id, declineReason);
    setDecliningPayment(false);
    if (res.success) {
      toast.success("Payment proof declined. Customer will be notified to resubmit.");
      handleClose();
      onReload();
    } else {
      toast.error(res.error || "Failed to decline payment proof");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h3 className="font-bold text-lg text-neutral-900">Verify Payment — {order.id}</h3>
            <p className="text-xs text-neutral-500">
              {order.customerName} • Order Total: {formatPHP(order.grandTotal)}
            </p>
          </div>
          <button
            type="button"
            disabled={confirmingPayment || decliningPayment}
            onClick={handleClose}
            className="text-neutral-400 hover:text-neutral-600 font-bold text-lg disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {(order.payments || []).length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
              {order.paymentArrangement?.method === "Cash on Delivery"
                ? "This is a Cash on Delivery (COD) order. Click Confirm & Mark Verified once the cash payment has been collected upon delivery."
                : "No payment screenshot or reference number has been submitted by the customer yet. Confirming now will record a manual verification payment for the remaining balance."}
            </div>
          ) : (
            (order.payments || []).map((p: any) => {
              const proofUrl = p.proofUpload?.objectKey;
              const isPdf = proofUrl?.toLowerCase().endsWith(".pdf");
              return (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl border border-neutral-200 bg-neutral-50 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-900">
                      {p.method} {p.scheduleLabel ? `(${p.scheduleLabel})` : ""}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-sm font-semibold ${
                        p.status === "Confirmed"
                          ? "bg-neutral-900 text-white"
                          : p.status === "Declined"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>

                  {p.status === "Declined" && p.rejectionReason && (
                    <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-sm">
                      Declined reason: {p.rejectionReason}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-neutral-600">
                    <div>
                      Amount: <strong className="text-neutral-900">{formatPHP(p.amount)}</strong>
                    </div>
                    <div>
                      Ref:{" "}
                      <strong className="font-mono text-neutral-900">
                        {p.referenceNumber || "N/A"}
                      </strong>
                    </div>
                  </div>

                  {proofUrl ? (
                    <div className="space-y-1.5 pt-1">
                      {!isPdf && (
                        <a href={proofUrl} target="_blank" rel="noreferrer" className="block">
                          <img
                            src={proofUrl}
                            alt={`Payment proof for ${order.id}`}
                            className="w-full max-h-72 object-contain rounded-lg border border-neutral-200 bg-white"
                          />
                        </a>
                      )}
                      <a
                        href={proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary font-semibold underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {isPdf ? "Open PDF Receipt" : "Open Full Screenshot"}
                      </a>
                    </div>
                  ) : (
                    <p className="text-[11px] text-neutral-500 italic">
                      No receipt image attached to this submission.
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>

        {hasPendingPayment && (
          <div className="space-y-1.5 pt-2 border-t">
            <label className="block text-[11px] font-semibold text-neutral-700">
              Decline Reason (if declining proof)
            </label>
            <input
              type="text"
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g. Reference number not found or blurry screenshot"
              className="w-full px-3 py-1.5 text-xs border border-neutral-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-neutral-900"
            />
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t">
          <button
            type="button"
            disabled={confirmingPayment || decliningPayment}
            onClick={handleClose}
            className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-sm disabled:opacity-40"
          >
            Close
          </button>
          {hasPendingPayment && (
            <button
              type="button"
              disabled={decliningPayment || confirmingPayment}
              onClick={handleDeclinePayment}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-destructive bg-white border border-destructive hover:bg-destructive hover:text-white rounded-sm disabled:opacity-50"
            >
              {decliningPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {decliningPayment ? "Processing..." : "Decline Proof"}
            </button>
          )}
          <button
            type="button"
            disabled={confirmingPayment || decliningPayment}
            onClick={handleConfirmPayment}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-sm disabled:opacity-50"
          >
            {confirmingPayment && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {confirmingPayment ? "Processing..." : "Confirm & Mark Verified"}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface OrderStatusFormState {
  status: string;
  notes: string;
  trackingNumber: string;
  carrier: string;
  estimatedDelivery: string;
}

interface OrderTimelineDialogProps {
  order: any | null;
  form: OrderStatusFormState;
  setForm: React.Dispatch<React.SetStateAction<OrderStatusFormState>>;
  submitting?: boolean;
  onClose: () => void;
  onSave: () => Promise<void>;
}

const PRODUCTION_AND_LATER_STATUSES = new Set([
  "In Production",
  "Quality Check",
  "Ready for Shipping",
  "Shipped",
  "Delivered",
  "Completed",
]);

export function AdminOrderTimelineDialog({
  order,
  form,
  setForm,
  submitting = false,
  onClose,
  onSave,
}: OrderTimelineDialogProps) {
  if (!order) return null;

  const hasConfirmedPayment = (order.payments || []).some((p: any) => p.status === "Confirmed");
  const canAdvanceToProduction =
    hasConfirmedPayment ||
    order.status === "Payment Confirmed" ||
    PRODUCTION_AND_LATER_STATUSES.has(order.status) ||
    (order.history || []).some((h: any) => h.status === "Payment Confirmed");

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h3 className="font-bold text-lg text-neutral-900">Update Order {order.id}</h3>
            <p className="text-xs text-neutral-500">Customer: {order.customerName}</p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600 font-bold text-lg disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        {submitting && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Processing order status update... Please wait.</span>
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-neutral-600 font-medium mb-1">
              Manufacturing &amp; Logistics Stage
            </label>
            <select
              disabled={submitting}
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs bg-white focus:ring-2 focus:ring-neutral-900 disabled:opacity-60"
            >
              <option value="Pending Review">0. Pending Review</option>
              <option value="Pending Payment">1. Pending Payment</option>
              <option value="Payment Confirmed">2. Payment Confirmed</option>
              <option value="In Production" disabled={!canAdvanceToProduction}>
                3. In Production{!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Quality Check" disabled={!canAdvanceToProduction}>
                4. Quality Check{!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Ready for Shipping" disabled={!canAdvanceToProduction}>
                5. Ready for Shipping{!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Shipped" disabled={!canAdvanceToProduction}>
                6. Shipped{!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Delivered" disabled={!canAdvanceToProduction}>
                7. Delivered (Awaiting Customer Confirmation &amp; Review)
              </option>
              <option value="Completed" disabled={!canAdvanceToProduction}>
                8. Completed (Done — Closes Customer Access)
              </option>
              <option value="Cancelled">Cancelled (Closes Customer Access)</option>
            </select>
            {!canAdvanceToProduction && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded mt-1.5">
                Verify payment (or approve COD order) first before advancing to In Production or
                later stages.
              </p>
            )}
          </div>

          <div>
            <label className="block text-neutral-600 font-medium mb-1">Status Update Notes</label>
            <textarea
              disabled={submitting}
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs focus:ring-2 focus:ring-neutral-900 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-neutral-600 font-medium mb-1">
              Estimated Delivery Date
            </label>
            <input
              disabled={submitting}
              type="date"
              value={form.estimatedDelivery}
              onChange={(e) => setForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-neutral-600 font-medium mb-1">Courier / Carrier</label>
            <input
              disabled={submitting}
              type="text"
              value={form.carrier}
              onChange={(e) => setForm((prev) => ({ ...prev, carrier: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-neutral-600 font-medium mb-1">
              Tracking Number / Waybill
            </label>
            <input
              disabled={submitting}
              type="text"
              placeholder="e.g. LLM-90234-PH"
              value={form.trackingNumber}
              onChange={(e) => setForm((prev) => ({ ...prev, trackingNumber: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs disabled:opacity-60"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {submitting ? "Processing..." : "Update Order Stage"}
          </button>
        </div>
      </div>
    </div>
  );
}
