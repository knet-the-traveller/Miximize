"use client";

import React from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { formatPHP } from "@/lib/utils";

export interface ReviewFormState {
  estimatedDelivery: string;
  note: string;
}

interface AdminOrderReviewDialogProps {
  order: any | null;
  reviewForm: ReviewFormState;
  setReviewForm: React.Dispatch<React.SetStateAction<ReviewFormState>>;
  submitting: boolean;
  onClose: () => void;
  onSubmitDecision: (
    orderId: string,
    decision: "approve" | "reject",
    options?: { verifyUpfrontPayment?: boolean; useModalForm?: boolean }
  ) => Promise<void>;
}

export function AdminOrderReviewDialog({
  order,
  reviewForm,
  setReviewForm,
  submitting,
  onClose,
  onSubmitDecision,
}: AdminOrderReviewDialogProps) {
  if (!order) return null;

  const hasPendingPayment = (order.payments || []).some((p: any) => p.status === "Pending");
  const hasUnpricedItems =
    Number(order.subtotal || 0) <= 0 ||
    (order.itemsSnapshot || []).some(
      (item: any) => Number(item.subtotal || item.adminSubtotal || item.estimatedSubtotal || 0) <= 0
    );

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h3 className="font-bold text-lg text-neutral-900">Review Order — {order.id}</h3>
            <p className="text-xs text-neutral-500">
              {order.customerName}
              {order.company ? ` • ${order.company}` : ""} •{" "}
              {order.paymentArrangement?.method || "GCash"}
            </p>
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
            <span>Processing order review... Please wait.</span>
          </div>
        )}

        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
            <div className="font-bold text-neutral-800">Items &amp; Delivery</div>
            {(order.itemsSnapshot || []).map((item: any, idx: number) => {
              const amount = Number(item.subtotal || item.estimatedSubtotal || 0);
              const isCustom = Boolean(item.isCustom || item.productId === "custom");
              return (
                <div key={idx} className="flex justify-between text-neutral-700 gap-2">
                  <span>
                    {item.productName} × {item.quantity} ({item.color})
                    {isCustom && (
                      <span className="ml-1.5 text-[10px] font-semibold uppercase text-accent">
                        [Custom — Price in Quotations]
                      </span>
                    )}
                  </span>
                  <span className="font-semibold shrink-0">
                    {amount > 0 ? formatPHP(amount) : "TBD"}
                  </span>
                </div>
              );
            })}
            <div className="text-[11px] text-neutral-500 pt-1 border-t border-neutral-200">
              {order.shippingStreet}, {order.shippingCity}, {order.shippingRegion}{" "}
              {order.shippingPostalCode}
            </div>
          </div>

          {(order.documents || []).some((d: any) => d.type === "po") && (
            <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
              <div className="font-bold text-neutral-800">Attached Purchase Order (PO)</div>
              {(order.documents || [])
                .filter((d: any) => d.type === "po")
                .map((doc: any) => (
                  <div key={doc.id} className="flex items-center justify-between">
                    <span className="text-neutral-700 truncate">{doc.title}</span>
                    {doc.upload?.objectKey && (
                      <a
                        href={doc.upload.objectKey}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary font-semibold underline shrink-0"
                      >
                        View PO
                      </a>
                    )}
                  </div>
                ))}
            </div>
          )}

          {(order.payments || []).length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <div className="font-bold text-neutral-900">Upfront Payment Proof Attached</div>
              {(order.payments || []).map((p: any) => (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex justify-between text-neutral-700">
                    <span>
                      {p.method} ({p.scheduleLabel || "Full"})
                    </span>
                    <span className="font-bold text-neutral-900">{formatPHP(p.amount)}</span>
                  </div>
                  <div className="text-[11px] font-mono text-neutral-600">
                    Ref: {p.referenceNumber}
                  </div>
                  {p.proofUpload?.objectKey && (
                    <div className="space-y-1">
                      {!p.proofUpload.objectKey.toLowerCase().endsWith(".pdf") && (
                        <a href={p.proofUpload.objectKey} target="_blank" rel="noreferrer">
                          <img
                            src={p.proofUpload.objectKey}
                            alt="Upfront payment proof"
                            className="w-full max-h-52 object-contain rounded border border-neutral-200 bg-white"
                          />
                        </a>
                      )}
                      <a
                        href={p.proofUpload.objectKey}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary font-semibold underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open Full Receipt
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
            <div className="flex justify-between text-neutral-600">
              <span>Items Subtotal:</span>
              <span className="font-semibold text-neutral-900">
                {Number(order.subtotal || 0) > 0 ? formatPHP(order.subtotal) : "Pending Quote"}
              </span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Shipping Fee:</span>
              <span className="font-semibold text-neutral-900">{formatPHP(order.shippingFee || 0)}</span>
            </div>
            <div className="flex justify-between items-center pt-1.5 border-t border-neutral-200 font-bold text-neutral-900">
              <span>Grand Total:</span>
              <span>
                {Number(order.grandTotal || 0) > 0 ? formatPHP(order.grandTotal) : "Pending Quote"}
              </span>
            </div>
          </div>

          {hasUnpricedItems && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs leading-relaxed">
              This order contains unpriced items. Please set unit pricing, shipping, or discounts in
              the <strong>Quotations</strong> tab first before approving this order.
            </div>
          )}

          <div>
            <label className="block text-neutral-600 font-medium mb-1">
              Confirmed Delivery Date (Final Admin Schedule)
            </label>
            <input
              type="date"
              value={reviewForm.estimatedDelivery}
              onChange={(e) =>
                setReviewForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))
              }
              className="w-full p-2 border border-neutral-300 rounded text-xs"
            />
            {order.estimatedDelivery && (
              <p className="text-[11px] text-neutral-500 mt-1">
                Pre-filled with customer&apos;s proposed date — adjust if needed before approving.
              </p>
            )}
          </div>

          <div>
            <label className="block text-neutral-600 font-medium mb-1">
              Approval / Negotiation Note (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Confirmed 200pcs print specs and delivery schedule."
              value={reviewForm.note}
              onChange={(e) => setReviewForm((prev) => ({ ...prev, note: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 pt-3 border-t">
          <button
            type="button"
            disabled={submitting}
            onClick={() => onSubmitDecision(order.id, "reject")}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Reject Order
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-40"
            >
              Cancel
            </button>
            {hasPendingPayment ? (
              <>
                <button
                  type="button"
                  disabled={submitting || hasUnpricedItems}
                  onClick={() =>
                    onSubmitDecision(order.id, "approve", {
                      useModalForm: true,
                      verifyUpfrontPayment: false,
                    })
                  }
                  className="px-3 py-2 text-xs font-semibold text-neutral-900 bg-white border border-neutral-900 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
                >
                  Approve Order Only
                </button>
                <button
                  type="button"
                  disabled={submitting || hasUnpricedItems}
                  onClick={() =>
                    onSubmitDecision(order.id, "approve", {
                      useModalForm: true,
                      verifyUpfrontPayment: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? "Processing..." : "Approve & Verify Payment"}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={submitting || hasUnpricedItems}
                onClick={() => onSubmitDecision(order.id, "approve", { useModalForm: true })}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submitting
                  ? "Processing..."
                  : order.paymentArrangement?.method === "Cash on Delivery"
                  ? "Approve COD Order"
                  : "Approve & Unlock Payment"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
