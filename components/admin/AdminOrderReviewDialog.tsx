"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import { formatPHP } from "@/lib/utils";

export interface ReviewFormState {
  subtotal: string;
  shippingFee: string;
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

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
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
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600 font-bold text-lg"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
            <div className="font-bold text-neutral-800">Items &amp; Delivery</div>
            {(order.itemsSnapshot || []).map((item: any, idx: number) => (
              <div key={idx} className="flex justify-between text-neutral-700">
                <span>
                  {item.productName} × {item.quantity} ({item.color})
                </span>
                <span className="font-semibold">
                  {formatPHP(item.subtotal || item.estimatedSubtotal || 0)}
                </span>
              </div>
            ))}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 font-medium mb-1">
                Final Items Subtotal (₱)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={reviewForm.subtotal}
                onChange={(e) => setReviewForm((prev) => ({ ...prev, subtotal: e.target.value }))}
                className="w-full p-2 border border-neutral-300 rounded text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-neutral-600 font-medium mb-1">
                Final Shipping Fee (₱)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={reviewForm.shippingFee}
                onChange={(e) =>
                  setReviewForm((prev) => ({ ...prev, shippingFee: e.target.value }))
                }
                className="w-full p-2 border border-neutral-300 rounded text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex justify-between items-center p-2.5 rounded bg-neutral-100 font-bold text-neutral-900">
            <span>Final Grand Total:</span>
            <span>
              {formatPHP((Number(reviewForm.subtotal) || 0) + (Number(reviewForm.shippingFee) || 0))}
            </span>
          </div>

          <div>
            <label className="block text-neutral-600 font-medium mb-1">
              Estimated Delivery Date (Optional)
            </label>
            <input
              type="date"
              value={reviewForm.estimatedDelivery}
              onChange={(e) =>
                setReviewForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))
              }
              className="w-full p-2 border border-neutral-300 rounded text-xs"
            />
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
            className="px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg"
          >
            Reject Order
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg"
            >
              Cancel
            </button>
            {hasPendingPayment ? (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    onSubmitDecision(order.id, "approve", {
                      useModalForm: true,
                      verifyUpfrontPayment: false,
                    })
                  }
                  className="px-3 py-2 text-xs font-semibold text-neutral-900 bg-white border border-neutral-900 hover:bg-neutral-100 rounded-lg"
                >
                  Approve Order Only
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    onSubmitDecision(order.id, "approve", {
                      useModalForm: true,
                      verifyUpfrontPayment: true,
                    })
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg"
                >
                  {submitting ? "Saving..." : "Approve & Verify Payment"}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => onSubmitDecision(order.id, "approve", { useModalForm: true })}
                className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg"
              >
                {submitting
                  ? "Approving..."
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
