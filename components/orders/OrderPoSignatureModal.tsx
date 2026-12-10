"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, Eraser, FileSignature, FileText, Loader2, PenTool, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import { submitOrderPoSignatureAction } from "@/lib/actions/orders";
import { generatePurchaseOrderPdfBytes } from "@/lib/po-pdf";
import { formatDate, formatPHP } from "@/lib/utils";

interface OrderPoSignatureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: any;
  accessToken?: string | null;
  onSubmitted: () => void | Promise<void>;
}

type SignMode = "drawn" | "uploaded_esig" | "signed_file";

export function OrderPoSignatureModal({
  open,
  onOpenChange,
  order,
  accessToken,
  onSubmitted,
}: OrderPoSignatureModalProps) {
  const [mode, setMode] = useState<SignMode>("drawn");
  const [signerName, setSignerName] = useState(order?.customerName || "");
  const [signerTitle, setSignerTitle] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Canvas state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // File upload state (for uploaded_esig or signed_file)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [showPoDetails, setShowPoDetails] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSignerName((prev: string) => prev || order?.customerName || "");
    setAgreed(false);
    setSelectedFile(null);
    setFilePreviewUrl(null);
    setHasDrawn(false);
  }, [open, order?.customerName]);

  useEffect(() => {
    if (!open || mode !== "drawn") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#171717";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, [open, mode]);

  if (!open || !order) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasDrawn(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be 5 MB or less.");
      return;
    }
    setSelectedFile(file);
    if (file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setFilePreviewUrl(url);
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleDownloadBlankPoPdf = async () => {
    try {
      const pdfBytes = await generatePurchaseOrderPdfBytes({
        order,
        customerSignerName: signerName.trim() || order.customerName,
        customerSignerTitle: signerTitle.trim(),
      });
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

  const fileToPngOrJpegBytes = async (
    file: File
  ): Promise<{ bytes: Uint8Array; mime: "image/png" | "image/jpeg" }> => {
    if (file.type === "image/png" || file.type === "image/jpeg" || file.type === "image/jpg") {
      const buf = await file.arrayBuffer();
      return {
        bytes: new Uint8Array(buf),
        mime: file.type === "image/png" ? "image/png" : "image/jpeg",
      };
    }
    // Convert WEBP or other image formats to PNG via canvas for pdf-lib
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imgUrl;
      });
      const offscreen = document.createElement("canvas");
      offscreen.width = img.naturalWidth || 400;
      offscreen.height = img.naturalHeight || 160;
      const ctx = offscreen.getContext("2d");
      ctx?.drawImage(img, 0, 0);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob(resolve, "image/png")
      );
      if (!pngBlob) throw new Error("Failed to convert signature image.");
      return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), mime: "image/png" };
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) {
      toast.error("Please confirm that you agree to the Purchase Order terms.");
      return;
    }

    if ((mode === "drawn" || mode === "uploaded_esig") && signerName.trim().length < 2) {
      toast.error("Please enter the authorized signer's full name.");
      return;
    }

    let fileToUpload: File | null = null;

    if (mode === "drawn") {
      if (!hasDrawn || !canvasRef.current) {
        toast.error("Please draw your signature before submitting.");
        return;
      }
      const sigBlob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob(resolve, "image/png")
      );
      if (!sigBlob) {
        toast.error("Failed to export signature image.");
        return;
      }
      const sigBytes = new Uint8Array(await sigBlob.arrayBuffer());
      const pdfBytes = await generatePurchaseOrderPdfBytes({
        order,
        customerSignerName: signerName.trim(),
        customerSignerTitle: signerTitle.trim(),
        customerSignatureBytes: sigBytes,
        customerSignatureMime: "image/png",
      });
      fileToUpload = new File(
        [pdfBytes as unknown as BlobPart],
        `PO-${order.id}-signed.pdf`,
        { type: "application/pdf" }
      );
    } else if (mode === "uploaded_esig") {
      if (!selectedFile) {
        toast.error("Please select an e-signature image to upload.");
        return;
      }
      const { bytes, mime } = await fileToPngOrJpegBytes(selectedFile);
      const pdfBytes = await generatePurchaseOrderPdfBytes({
        order,
        customerSignerName: signerName.trim(),
        customerSignerTitle: signerTitle.trim(),
        customerSignatureBytes: bytes,
        customerSignatureMime: mime,
      });
      fileToUpload = new File(
        [pdfBytes as unknown as BlobPart],
        `PO-${order.id}-signed.pdf`,
        { type: "application/pdf" }
      );
    } else {
      if (!selectedFile) {
        toast.error("Please select your signed Purchase Order file.");
        return;
      }
      fileToUpload = selectedFile;
    }

    setSubmitting(true);
    try {
      const uploadRes = await uploadFileToCloudinary(fileToUpload, "purchase_order", {
        kind: "order",
        entityId: order.id,
        accessToken: accessToken || "",
      });

      if (!uploadRes.success || !uploadRes.url) {
        toast.error(uploadRes.error || "Failed to upload signature.");
        return;
      }

      const res = await submitOrderPoSignatureAction({
        orderId: order.id,
        method: mode,
        signerName: signerName.trim(),
        signerTitle: signerTitle.trim(),
        url: uploadRes.url,
        publicId: uploadRes.publicId,
        fileName: uploadRes.fileName || fileToUpload.name,
        accessToken,
      });

      if (res.success) {
        toast.success("Signed Purchase Order submitted for admin verification!");
        onOpenChange(false);
        await onSubmitted();
      } else {
        toast.error(res.error || "Failed to submit Purchase Order signature.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-neutral-200 max-w-xl w-full p-5 sm:p-6 shadow-xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
              <FileSignature className="w-4 h-4 text-primary" />
              Purchase Order &amp; Signature — {order.id}
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Review the Purchase Order summary and submit your signature for admin approval.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
            className="text-neutral-400 hover:text-neutral-700 p-1"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toggleable Formal PO Summary */}
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold text-neutral-900 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-neutral-600" />
              PO-{order.id} Summary ({formatPHP(order.grandTotal)})
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleDownloadBlankPoPdf()}
                className="text-[11px] font-semibold text-neutral-800 hover:text-primary inline-flex items-center gap-1 underline"
              >
                <Download className="w-3 h-3" />
                Download PO PDF
              </button>
              <button
                type="button"
                onClick={() => setShowPoDetails((prev) => !prev)}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                {showPoDetails ? "Hide Details" : "View Full PO Details"}
              </button>
            </div>
          </div>
          {showPoDetails && (
            <div className="pt-2 border-t border-neutral-200 space-y-2 text-[11px] text-neutral-700">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-neutral-400 block">Buyer</span>
                  <strong>{order.customerName}</strong>
                  {order.company ? ` (${order.company})` : ""}
                </div>
                <div>
                  <span className="text-neutral-400 block">Expected Delivery</span>
                  <strong>
                    {order.estimatedDelivery ? formatDate(order.estimatedDelivery) : "TBD"}
                  </strong>
                </div>
              </div>
              <div className="space-y-1">
                {items.map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate">
                      {item.quantity}x {item.productName} ({item.color})
                    </span>
                    <span className="font-semibold shrink-0">{formatPHP(item.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-neutral-900 pt-1 border-t border-neutral-200">
                <span>Grand Total (incl. shipping)</span>
                <span>{formatPHP(order.grandTotal)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 bg-neutral-100 p-1 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setMode("drawn")}
            className={`py-2 px-2 rounded-md font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              mode === "drawn"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-800"
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Draw</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("uploaded_esig")}
            className={`py-2 px-2 rounded-md font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              mode === "uploaded_esig"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-800"
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload E-Sig</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("signed_file")}
            className={`py-2 px-2 rounded-md font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              mode === "signed_file"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-800"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Signed PO File</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {(mode === "drawn" || mode === "uploaded_esig") && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="signerName" className="text-xs font-semibold">
                  Authorized Signer Name *
                </Label>
                <Input
                  id="signerName"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Full Name"
                  className="text-xs h-9"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="signerTitle" className="text-xs font-semibold">
                  Role / Title (Optional)
                </Label>
                <Input
                  id="signerTitle"
                  value={signerTitle}
                  onChange={(e) => setSignerTitle(e.target.value)}
                  placeholder="e.g. Procurement Manager"
                  className="text-xs h-9"
                />
              </div>
            </div>
          )}

          {mode === "drawn" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Draw Signature Below *</Label>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 inline-flex items-center gap-1"
                >
                  <Eraser className="w-3 h-3" />
                  Clear
                </button>
              </div>
              <div className="border-2 border-dashed border-neutral-300 rounded-xl overflow-hidden bg-white">
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={160}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-36 touch-none cursor-crosshair block"
                />
              </div>
              <p className="text-[11px] text-neutral-400">
                Sign clearly using your mouse, trackpad, or finger.
              </p>
            </div>
          )}

          {mode === "uploaded_esig" && (
            <div className="space-y-2">
              <Label htmlFor="esigFile" className="text-xs font-semibold">
                Upload E-Signature Image (PNG, JPG, WEBP) *
              </Label>
              <Input
                id="esigFile"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="text-xs h-9"
              />
              {filePreviewUrl && (
                <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50 flex items-center justify-center">
                  <img
                    src={filePreviewUrl}
                    alt="E-Signature preview"
                    className="max-h-24 object-contain"
                  />
                </div>
              )}
            </div>
          )}

          {mode === "signed_file" && (
            <div className="space-y-2">
              <Label htmlFor="signedPoFile" className="text-xs font-semibold">
                Upload Signed Purchase Order (PDF, PNG, JPG, WEBP) *
              </Label>
              <Input
                id="signedPoFile"
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="text-xs h-9"
              />
              {filePreviewUrl && (
                <div className="p-3 border border-neutral-200 rounded-xl bg-neutral-50 flex items-center justify-center">
                  <img
                    src={filePreviewUrl}
                    alt="Signed PO preview"
                    className="max-h-32 object-contain"
                  />
                </div>
              )}
            </div>
          )}

          <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 rounded border-neutral-300"
            />
            <span>
              I confirm I am authorized to approve Purchase Order <strong>{order.id}</strong> and
              agree to the items, pricing, and delivery terms.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting} className="text-xs gap-1.5">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{submitting ? "Submitting..." : "Submit Signed PO"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
