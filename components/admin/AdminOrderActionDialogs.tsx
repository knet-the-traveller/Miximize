"use client";

import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, ImagePlus, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { formatPHP } from "@/lib/utils";
import {
  confirmOrderPaymentAction,
  declineOrderPaymentAction,
  retryOrderNotificationAction,
} from "@/lib/actions/order-admin";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import { broadcastClientRealtime } from "@/lib/client-realtime";
import { getAdminStatusLabel } from "./types";
import type { ChatAttachment } from "@/lib/db/schema";

interface PaymentVerifyDialogProps {
  order: any | null;
  onClose: () => void;
  onReload: () => Promise<void>;
  onChatMessageCreated?: (orderId: string, chatMessage: any) => void;
}

export function AdminPaymentVerifyDialog({
  order,
  onClose,
  onReload,
  onChatMessageCreated,
}: PaymentVerifyDialogProps) {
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
    if (confirmingPayment) return;
    setConfirmingPayment(true);
    const pendingPayment = order.payments?.find((p: any) => p.status === "Pending");
    const paymentId = pendingPayment?.id || order.payments?.[0]?.id || "";
    const expectedRef = pendingPayment ? pendingPayment.referenceNumber || "" : undefined;
    const res = await confirmOrderPaymentAction(paymentId, order.id, expectedRef);
    setConfirmingPayment(false);
    if (res.success) {
      const chatMessage = (res as any).chatMessage;
      if (chatMessage) {
        onChatMessageCreated?.(order.id, chatMessage);
        broadcastClientRealtime({
          type: "chat_message",
          kind: "order",
          entityId: order.id,
          message: chatMessage,
        });
      }
      if ((res as any).notificationFailed && (res as any).notificationRetryPayload) {
        const retryPayload = (res as any).notificationRetryPayload;
        toast.warning("Payment verified, but the customer notification failed", {
          action: {
            label: "Retry",
            onClick: async () => {
              const retryRes = await retryOrderNotificationAction(retryPayload);
              if (retryRes.success && retryRes.chatMessage) {
                onChatMessageCreated?.(retryPayload.orderId, retryRes.chatMessage);
                broadcastClientRealtime({
                  type: "chat_message",
                  kind: "order",
                  entityId: retryPayload.orderId,
                  message: retryRes.chatMessage,
                });
                toast.success("Customer notification sent.");
              } else {
                toast.error(retryRes.error || "Retry failed.");
              }
            },
          },
        });
      } else {
        toast.success(`Order ${order.id} payment verified!`);
      }
      handleClose();
      onReload();
    } else {
      toast.error(res.error || "Failed to confirm payment");
      onReload();
    }
  };

  const handleDeclinePayment = async () => {
    const pendingPayment = order.payments?.find((p: any) => p.status === "Pending");
    if (!pendingPayment || decliningPayment) return;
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
  attachments: ChatAttachment[];
}

interface PendingStagePhoto {
  localId: string;
  previewUrl: string;
  fileName: string;
  uploading: boolean;
  attachment?: ChatAttachment;
}

interface OrderTimelineDialogProps {
  order: any | null;
  form: OrderStatusFormState;
  setForm: React.Dispatch<React.SetStateAction<OrderStatusFormState>>;
  submitting?: boolean;
  onClose: () => void;
  onSave: () => Promise<void>;
}

const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_PHOTO_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_PHOTOS_PER_UPDATE = 5;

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
  const [photos, setPhotos] = useState<PendingStagePhoto[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());

  // Reset local photo state whenever modal opens for a different order or closes
  useEffect(() => {
    const urls = previewUrlsRef.current;
    for (const u of urls) {
      URL.revokeObjectURL(u);
    }
    urls.clear();
    setPhotos([]);
    setUploadError(null);
    setIsDragging(false);
  }, [order?.id]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.clear();
    };
  }, []);

  // Sync uploaded attachments into parent form state
  useEffect(() => {
    const uploaded = photos
      .map((p) => p.attachment)
      .filter((a): a is ChatAttachment => Boolean(a));
    setForm((prev) => {
      if (
        prev.attachments.length === uploaded.length &&
        prev.attachments.every((a, i) => a.url === uploaded[i]?.url)
      ) {
        return prev;
      }
      return { ...prev, attachments: uploaded };
    });
  }, [photos, setForm]);

  if (!order) return null;

  const isUploadingAny = photos.some((p) => p.uploading);

  const hasConfirmedPayment = (order.payments || []).some((p: any) => p.status === "Confirmed");
  const canAdvanceToProduction =
    hasConfirmedPayment ||
    order.status === "Payment Confirmed" ||
    PRODUCTION_AND_LATER_STATUSES.has(order.status) ||
    (order.history || []).some((h: any) => h.status === "Payment Confirmed");

  const handleSelectedFiles = async (incomingFiles: File[]) => {
    if (incomingFiles.length === 0 || submitting) return;
    setUploadError(null);

    const remaining = MAX_PHOTOS_PER_UPDATE - photos.length;
    if (remaining <= 0) {
      const msg = `You can attach up to ${MAX_PHOTOS_PER_UPDATE} photos per update.`;
      setUploadError(msg);
      toast.error(msg);
      return;
    }

    const errors: string[] = [];
    if (incomingFiles.length > remaining) {
      errors.push(
        `Only ${remaining} more photo${remaining === 1 ? "" : "s"} allowed (max ${MAX_PHOTOS_PER_UPDATE} per update).`
      );
    }

    const validFiles: File[] = [];
    for (const file of incomingFiles.slice(0, remaining)) {
      const mime = (file.type || "").toLowerCase();
      if (!ALLOWED_PHOTO_TYPES.has(mime)) {
        errors.push(`"${file.name}" rejected: only JPG, PNG, and WEBP images are allowed.`);
        continue;
      }
      if (file.size > MAX_PHOTO_SIZE) {
        errors.push(`"${file.name}" rejected: exceeds the 5 MB file size limit.`);
        continue;
      }
      validFiles.push(file);
    }

    if (errors.length > 0) {
      setUploadError(errors[0]);
      for (const err of errors) {
        toast.error(err);
      }
    }

    if (validFiles.length === 0) return;

    await Promise.all(
      validFiles.map(async (file) => {
        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);

        setPhotos((prev) => [
          ...prev,
          { localId, previewUrl, fileName: file.name, uploading: true },
        ]);

        const res = await uploadFileToCloudinary(file, "chat", {
          kind: "order",
          entityId: order.id,
        });

        if (!res.success || !res.url) {
          setPhotos((prev) => prev.filter((p) => p.localId !== localId));
          URL.revokeObjectURL(previewUrl);
          previewUrlsRef.current.delete(previewUrl);
          const errMsg = res.error || `Failed to upload "${file.name}".`;
          setUploadError(errMsg);
          toast.error(errMsg);
          return;
        }

        setPhotos((prev) =>
          prev.map((p) =>
            p.localId === localId
              ? {
                  ...p,
                  uploading: false,
                  attachment: {
                    url: res.url!,
                    publicId: res.publicId || null,
                    uploadId: res.uploadId || null,
                    fileName: res.fileName || file.name,
                  },
                }
              : p
          )
        );
      })
    );
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    void handleSelectedFiles(files);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (submitting) return;
    const files = Array.from(e.dataTransfer.files || []);
    void handleSelectedFiles(files);
  };

  const handleRemovePhoto = (localId: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.localId === localId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((p) => p.localId !== localId);
    });
    setUploadError(null);
  };

  const disableActions = submitting || isUploadingAny;

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <div>
            <h3 className="font-bold text-lg text-neutral-900">Update Order {order.id}</h3>
            <p className="text-xs text-neutral-500">Customer: {order.customerName}</p>
          </div>
          <button
            type="button"
            disabled={disableActions}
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
              <option value="Payment Confirmed">
                2. {getAdminStatusLabel("Payment Confirmed")}
              </option>
              <option value="In Production" disabled={!canAdvanceToProduction}>
                3. {getAdminStatusLabel("In Production")}
                {!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Quality Check" disabled={!canAdvanceToProduction}>
                4. {getAdminStatusLabel("Quality Check")}
                {!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Ready for Shipping" disabled={!canAdvanceToProduction}>
                5. {getAdminStatusLabel("Ready for Shipping")}
                {!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Shipped" disabled={!canAdvanceToProduction}>
                6. {getAdminStatusLabel("Shipped")}
                {!canAdvanceToProduction ? " (Confirm Payment First)" : ""}
              </option>
              <option value="Delivered" disabled={!canAdvanceToProduction}>
                7. {getAdminStatusLabel("Delivered")} (Awaiting Customer Confirmation &amp; Review)
              </option>
              <option value="Completed" disabled={!canAdvanceToProduction}>
                8. {getAdminStatusLabel("Completed")} (Done — Closes Customer Access)
              </option>
              <option value="Cancelled">
                {getAdminStatusLabel("Cancelled")} (Closes Customer Access)
              </option>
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
              placeholder="Optional note to include in the timeline and customer chat update..."
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
              className="w-full p-2 border border-neutral-300 rounded text-xs focus:ring-2 focus:ring-neutral-900 disabled:opacity-60"
            />
          </div>

          {/* Optional Photo Attachment */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-neutral-600 font-medium">
                Attach Photos{" "}
                <span className="text-neutral-400 font-normal">(mockups, progress shots)</span>
              </label>
              <span className="text-[11px] text-neutral-400 tabular-nums">
                {photos.length}/{MAX_PHOTOS_PER_UPDATE}
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!submitting) setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={handleDrop}
              onClick={() => {
                if (!submitting && photos.length < MAX_PHOTOS_PER_UPDATE) {
                  fileInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (
                  (e.key === "Enter" || e.key === " ") &&
                  !submitting &&
                  photos.length < MAX_PHOTOS_PER_UPDATE
                ) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border border-dashed rounded-lg p-3 text-center transition-colors ${
                submitting || photos.length >= MAX_PHOTOS_PER_UPDATE
                  ? "border-neutral-200 bg-neutral-50 text-neutral-400 cursor-not-allowed"
                  : isDragging
                  ? "border-accent bg-orange-50/60 text-accent cursor-pointer"
                  : "border-neutral-300 bg-neutral-50/50 hover:border-neutral-900 hover:bg-neutral-50 text-neutral-600 cursor-pointer"
              }`}
            >
              <div className="flex flex-col items-center gap-1">
                {isUploadingAny ? (
                  <Loader2 className="w-4 h-4 animate-spin text-neutral-700" />
                ) : isDragging ? (
                  <Upload className="w-4 h-4 text-accent" />
                ) : (
                  <ImagePlus className="w-4 h-4 text-neutral-500" />
                )}
                <span className="text-[11px] font-medium">
                  {isUploadingAny
                    ? "Uploading photos..."
                    : photos.length >= MAX_PHOTOS_PER_UPDATE
                    ? `Maximum ${MAX_PHOTOS_PER_UPDATE} photos attached`
                    : "Click to upload or drag and drop photos"}
                </span>
                <span className="text-[10px] text-neutral-400">
                  JPG, PNG, or WEBP · Max 5 MB each · Up to {MAX_PHOTOS_PER_UPDATE} photos
                </span>
              </div>
            </div>

            {uploadError && (
              <p className="text-[11px] text-destructive mt-1.5">{uploadError}</p>
            )}

            {photos.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {photos.map((photo) => (
                  <div
                    key={photo.localId}
                    className="relative w-16 h-16 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0"
                    title={photo.fileName}
                  >
                    <img
                      src={photo.previewUrl}
                      alt={photo.fileName}
                      className="w-full h-full object-cover"
                    />
                    {photo.uploading && (
                      <div className="absolute inset-0 bg-neutral-900/60 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 text-white animate-spin" />
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePhoto(photo.localId);
                      }}
                      aria-label={`Remove ${photo.fileName}`}
                      className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-neutral-900/80 hover:bg-destructive text-white flex items-center justify-center transition-colors disabled:opacity-40"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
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
              placeholder="e.g. Lalamove Corporate Express"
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
            disabled={disableActions}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={disableActions}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm disabled:opacity-60"
          >
            {(submitting || isUploadingAny) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isUploadingAny
              ? "Uploading Photos..."
              : submitting
              ? "Processing..."
              : "Update Order Stage"}
          </button>
        </div>
      </div>
    </div>
  );
}
