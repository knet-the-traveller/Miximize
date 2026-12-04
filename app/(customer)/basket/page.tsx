"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBasket } from "@/context/basket-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { confirmDirectOrderAction } from "@/lib/actions/quotations";
import { formatPHP, formatEventType } from "@/lib/utils";
import {
  ShoppingBag,
  Trash2,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  FileText,
} from "lucide-react";
import { toast } from "sonner";

export default function BasketPage() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, clearBasket, estimatedTotal } = useBasket();

  // Customer Contact Info
  const [customerName, setCustomerName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Delivery Address
  const [shippingStreet, setShippingStreet] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingRegion, setShippingRegion] = useState("Metro Manila");
  const [shippingPostalCode, setShippingPostalCode] = useState("");

  const [loading, setLoading] = useState<"confirm" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [poUpload, setPoUpload] = useState<{
    url: string;
    publicId?: string | null;
    fileName?: string | null;
  } | null>(null);
  const [poUploading, setPoUploading] = useState(false);

  // Payment Selection & Optional Upfront Proof
  const [paymentMethod, setPaymentMethod] = useState<"GCash" | "Bank Transfer (BPI)" | "Cash on Delivery">("GCash");
  const [paymentTiming, setPaymentTiming] = useState<"pay_now" | "pay_after_review">("pay_after_review");
  const [paymentTerms, setPaymentTerms] = useState<"Full Payment" | "50% Downpayment / 50% Upon Delivery">("Full Payment");
  const [payReference, setPayReference] = useState("");
  const [payProof, setPayProof] = useState<{
    url: string;
    publicId?: string | null;
    fileName?: string | null;
  } | null>(null);
  const [payUploading, setPayUploading] = useState(false);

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
        setPoUpload({
          url: data.url,
          publicId: data.publicId || null,
          fileName: file.name,
        });
        toast.success(`Attached Purchase Order: ${file.name}`);
      } else {
        toast.error(data.error || "Failed to upload Purchase Order.");
      }
    } catch {
      toast.error("Failed to upload Purchase Order.");
    } finally {
      setPoUploading(false);
    }
  };

  const handlePayProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPayUploading(true);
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
        setPayProof({
          url: data.url,
          publicId: data.publicId || null,
          fileName: file.name,
        });
        toast.success(`Payment receipt attached: ${file.name}`);
      } else {
        toast.error(data.error || "Failed to upload payment receipt.");
      }
    } catch {
      toast.error("Failed to upload payment receipt.");
    } finally {
      setPayUploading(false);
    }
  };

  const estimatedShippingFee =
    shippingRegion === "Metro Manila"
      ? 150
      : shippingRegion.includes("Luzon")
      ? 250
      : shippingRegion.includes("Visayas")
      ? 350
      : 400;

  const estimatedGrandTotal = estimatedTotal + estimatedShippingFee;

  const buildPayload = () => ({
    customerName,
    company,
    email,
    phone,
    shippingStreet,
    shippingCity,
    shippingRegion,
    shippingPostalCode,
    poUpload,
    paymentMethod,
    paymentTiming: paymentMethod === "Cash on Delivery" ? ("cod" as const) : paymentTiming,
    paymentTerms,
    paymentProof:
      paymentMethod !== "Cash on Delivery" && paymentTiming === "pay_now" && payReference.trim()
        ? {
            referenceNumber: payReference.trim(),
            proofUrl: payProof?.url || null,
            proofPublicId: payProof?.publicId || null,
            proofFileName: payProof?.fileName || null,
          }
        : null,
    items: items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      color: i.color,
      size: i.size || null,
      printMethod: i.printMethod,
      placement: i.placement,
      designNotes: i.designNotes || "",
      logoKey: i.logoKey || undefined,
      referenceKey: i.referenceKey || undefined,
      referenceImages:
        i.referenceImages && i.referenceImages.length > 0
          ? i.referenceImages
          : (i.referenceUrls || []).map((url) => ({ url })),
      eventType: i.eventType,
      eventTypeOther: i.eventTypeOther || "",
      targetDeliveryDate: i.targetDeliveryDate || "",
      estimatedUnitPrice: i.estimatedUnitPrice,
      estimatedSubtotal: i.estimatedSubtotal,
    })),
  });

  const rememberOrderId = (orderId: string) => {
    try {
      const key = "miximize_recent_orders";
      const prev = JSON.parse(localStorage.getItem(key) || "[]");
      const next = [orderId, ...(Array.isArray(prev) ? prev.filter((id) => id !== orderId) : [])].slice(0, 10);
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError("Your quotation basket is empty.");
      return;
    }
    if (
      paymentMethod !== "Cash on Delivery" &&
      paymentTiming === "pay_now" &&
      payReference.trim().length < 3
    ) {
      setError("Please enter your GCash/BPI reference number, or switch to Pay After Review.");
      return;
    }
    if (
      paymentMethod !== "Cash on Delivery" &&
      paymentTiming === "pay_now" &&
      !payProof?.url
    ) {
      setError("Please upload your GCash/BPI payment screenshot, or switch to Pay After Review.");
      return;
    }

    setLoading("confirm");
    setError(null);

    try {
      const res = await confirmDirectOrderAction(buildPayload());
      if (res.success && res.orderId) {
        toast.success(`Order ${res.orderId} submitted for review!`);
        clearBasket();
        const tokenParam = (res as any).accessToken ? `&access=${encodeURIComponent((res as any).accessToken)}` : "";
        router.push(`/orders/${res.orderId}?confirmed=1${tokenParam}`);
      } else {
        setError(res.error || "Failed to submit order.");
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred.");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/" className="hover:text-primary transition-colors">
          Home
        </Link>
        <span>/</span>
        <span className="text-neutral-900 font-semibold">Quotation Basket</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-5 border-b border-neutral-200">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-accent font-semibold block mb-1">
            Order Summary
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-neutral-900 tracking-tight flex items-center gap-3">
            <ShoppingBag className="w-7 h-7 text-neutral-900" />
            Quotation Basket
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Review your customized giveaways, enter your delivery address, and request verified pricing.
          </p>
        </div>
        {items.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearBasket}
            className="text-xs text-destructive hover:text-destructive hover:bg-neutral-100 self-start sm:self-auto"
          >
            Clear Basket
          </Button>
        )}
      </div>

      {items.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left Column: Basket Items List (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
              Selected Products ({items.length})
            </h2>

            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 bg-neutral-100 border border-neutral-200 p-2 shrink-0 flex items-center justify-center">
                      <ProductSvg productId={item.productId} className="w-12 h-12" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-bold text-sm text-neutral-900">{item.productName}</h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                        <span>Color: <strong>{item.color}</strong></span>
                        {item.size && <span>• Size: <strong>{item.size}</strong></span>}
                        <span>• {item.printMethod}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        <span>Placement: {item.placement}</span>
                        <span className="mx-1.5">•</span>
                        <span className="font-medium text-neutral-700">
                          {formatEventType(item.eventType, item.eventTypeOther)}
                        </span>
                      </div>
                      {item.designNotes && (
                        <p className="text-[11px] text-neutral-400 italic">
                          Notes: &quot;{item.designNotes}&quot;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quantity & Subtotal Controls */}
                  <div className="flex sm:flex-col items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-3 sm:pt-0">
                    <div className="flex items-center gap-2">
                      <Label htmlFor={`qty-${item.id}`} className="text-xs text-neutral-500">
                        Qty:
                      </Label>
                      <Input
                        id={`qty-${item.id}`}
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => updateQuantity(item.id, parseInt(e.target.value, 10) || 1)}
                        className="w-20 h-8 text-center text-xs font-bold"
                      />
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-extrabold text-neutral-900 block">
                        {formatPHP(item.estimatedSubtotal)}
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        ({formatPHP(item.estimatedUnitPrice)} / pc)
                      </span>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-xs text-neutral-400 hover:text-destructive p-1"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <Link href="/products" className="inline-flex items-center gap-1.5 text-xs text-primary font-semibold hover:underline pt-2">
              + Add more giveaway products to this quote
            </Link>
          </div>

          {/* Right Column: Customer & Shipping Details Form (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200 p-6 sm:p-7 shadow-xs h-fit space-y-6">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                Contact & Delivery Details
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Where should we send your quotation and deliver the finished goods?
              </p>
            </div>

            {error && (
              <div className="p-3 text-xs bg-white text-destructive border border-destructive rounded-md flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleConfirmOrder} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="custName" className="text-xs font-bold text-neutral-800">
                  Full Name *
                </Label>
                <Input
                  id="custName"
                  placeholder="e.g. Maria Santos"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="text-xs h-9"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="custCompany" className="text-xs font-bold text-neutral-800">
                    Company Name
                  </Label>
                  <Input
                    id="custCompany"
                    placeholder="e.g. Acme Corp PH"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="custPhone" className="text-xs font-bold text-neutral-800">
                    Phone / Mobile *
                  </Label>
                  <Input
                    id="custPhone"
                    placeholder="+63 917 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="text-xs h-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="custEmail" className="text-xs font-bold text-neutral-800">
                  Work Email (Quotation sent here) *
                </Label>
                <Input
                  id="custEmail"
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="text-xs h-9"
                  required
                />
              </div>

              <div className="space-y-1 pt-2 border-t">
                <Label htmlFor="shipStreet" className="text-xs font-bold text-neutral-800">
                  Street Delivery Address *
                </Label>
                <Input
                  id="shipStreet"
                  placeholder="Unit, Building, Street, Barangay"
                  value={shippingStreet}
                  onChange={(e) => setShippingStreet(e.target.value)}
                  className="text-xs h-9"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1 sm:col-span-1">
                  <Label htmlFor="shipCity" className="text-xs font-bold text-neutral-800">
                    City *
                  </Label>
                  <Input
                    id="shipCity"
                    placeholder="e.g. Makati"
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    className="text-xs h-9"
                    required
                  />
                </div>

                <div className="space-y-1 sm:col-span-1">
                  <Label htmlFor="shipRegion" className="text-xs font-bold text-neutral-800">
                    Region *
                  </Label>
                  <Select value={shippingRegion} onValueChange={(val) => setShippingRegion(val)}>
                    <SelectTrigger id="shipRegion" className="text-xs h-9">
                      <SelectValue placeholder="Region" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Metro Manila" className="text-xs">Metro Manila</SelectItem>
                      <SelectItem value="Luzon (Provincial)" className="text-xs">Luzon</SelectItem>
                      <SelectItem value="Visayas" className="text-xs">Visayas</SelectItem>
                      <SelectItem value="Mindanao" className="text-xs">Mindanao</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 sm:col-span-1">
                  <Label htmlFor="shipPostal" className="text-xs font-bold text-neutral-800">
                    Postal Code *
                  </Label>
                  <Input
                    id="shipPostal"
                    placeholder="1226"
                    value={shippingPostalCode}
                    onChange={(e) => setShippingPostalCode(e.target.value)}
                    className="text-xs h-9"
                    required
                  />
                </div>
              </div>

              {/* Optional Purchase Order (PO) Upload */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-200">
                <Label htmlFor="poUpload" className="text-xs font-bold text-neutral-800">
                  Purchase Order / PO (Optional)
                </Label>
                <Input
                  id="poUpload"
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handlePoUpload}
                  disabled={poUploading}
                  className="text-xs h-9"
                />
                {poUploading && (
                  <span className="text-[11px] text-neutral-500 block">Uploading Purchase Order...</span>
                )}
                {poUpload && !poUploading && (
                  <div className="flex items-center justify-between text-[11px] text-neutral-800 bg-neutral-50 border border-neutral-200 px-2.5 py-1.5 rounded">
                    <span className="truncate">✓ Attached: {poUpload.fileName || "Purchase Order"}</span>
                    <button
                      type="button"
                      onClick={() => setPoUpload(null)}
                      className="text-red-600 hover:underline ml-2 shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {/* Payment Options: GCash QR, BPI QR, or Cash on Delivery */}
              <div className="space-y-2.5 pt-2 border-t border-neutral-200">
                <Label className="text-xs font-bold text-neutral-800 block">
                  Payment Method
                </Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["GCash", "Bank Transfer (BPI)", "Cash on Delivery"] as const).map((method) => {
                    const active = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`px-2 py-2 rounded-lg border text-[11px] font-semibold transition-colors text-center ${
                          active
                            ? "bg-neutral-900 text-white border-neutral-900"
                            : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400"
                        }`}
                      >
                        {method === "Bank Transfer (BPI)" ? "BPI" : method === "Cash on Delivery" ? "COD" : "GCash"}
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === "Cash on Delivery" ? (
                  <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-[11px] text-neutral-600 leading-relaxed">
                    <strong className="text-neutral-900 block mb-0.5">Cash on Delivery (COD)</strong>
                    Pay in cash when your items arrive. Our team will review your order first before queuing production.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPaymentTiming("pay_after_review")}
                        className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold text-left transition-colors ${
                          paymentTiming === "pay_after_review"
                            ? "bg-amber-50 border-accent text-neutral-900"
                            : "bg-white border-neutral-200 text-neutral-600 hover:border-neutral-400"
                        }`}
                      >
                        <span className="block">Pay After Review</span>
                        <span className="text-[10px] font-normal text-neutral-500">
                          Negotiate &amp; confirm specs first
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentTiming("pay_now")}
                        className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold text-left transition-colors ${
                          paymentTiming === "pay_now"
                            ? "bg-amber-50 border-accent text-neutral-900"
                            : "bg-white border-neutral-200 text-neutral-600 hover:border-neutral-400"
                        }`}
                      >
                        <span className="block">Pay Now (Scan QR)</span>
                        <span className="text-[10px] font-normal text-neutral-500">
                          Transfer &amp; attach receipt now
                        </span>
                      </button>
                    </div>

                    {paymentTiming === "pay_now" && (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-bold text-neutral-800">
                            Payment Terms
                          </Label>
                          <Select
                            value={paymentTerms}
                            onValueChange={(v: any) => setPaymentTerms(v)}
                          >
                            <SelectTrigger className="text-xs h-8 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Full Payment" className="text-xs">
                                Full Payment ({formatPHP(estimatedGrandTotal)})
                              </SelectItem>
                              <SelectItem value="50% Downpayment / 50% Upon Delivery" className="text-xs">
                                50% Downpayment ({formatPHP(estimatedGrandTotal * 0.5)})
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="flex flex-col items-center bg-white border border-neutral-200 rounded-lg p-3 text-center space-y-1.5">
                          <img
                            src={paymentMethod === "GCash" ? "/images/qr-gcash.jpg" : "/images/qr-bpi.jpg"}
                            alt={`${paymentMethod} QR Code`}
                            className="w-44 h-auto rounded border border-neutral-100 object-contain"
                          />
                          <p className="text-[11px] text-neutral-600">
                            Amount to send:{" "}
                            <strong className="text-neutral-900">
                              {formatPHP(
                                paymentTerms === "50% Downpayment / 50% Upon Delivery"
                                  ? estimatedGrandTotal * 0.5
                                  : estimatedGrandTotal
                              )}
                            </strong>
                          </p>
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor="basketPayRef" className="text-[11px] font-bold text-neutral-800">
                            Reference Number *
                          </Label>
                          <Input
                            id="basketPayRef"
                            placeholder={paymentMethod === "GCash" ? "e.g. GCASH-10293847" : "e.g. BPI-10293847"}
                            value={payReference}
                            onChange={(e) => setPayReference(e.target.value)}
                            className="text-xs h-8 font-mono bg-white"
                            required={paymentTiming === "pay_now"}
                          />
                        </div>

                        <div className="space-y-1">
                          <Label htmlFor="basketPayProof" className="text-[11px] font-bold text-neutral-800">
                            Payment Screenshot / Receipt *
                          </Label>
                          <Input
                            id="basketPayProof"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,application/pdf"
                            onChange={handlePayProofUpload}
                            disabled={payUploading}
                            required={paymentTiming === "pay_now" && !payProof}
                            className="text-xs h-8 bg-white"
                          />
                          {payUploading && (
                            <span className="text-[11px] text-neutral-500 block">Uploading receipt...</span>
                          )}
                          {payProof && !payUploading && (
                            <div className="flex items-center justify-between text-[11px] text-neutral-800 bg-white border border-neutral-200 px-2 py-1 rounded">
                              <span className="truncate">✓ {payProof.fileName || "Receipt attached"}</span>
                              <button
                                type="button"
                                onClick={() => setPayProof(null)}
                                className="text-red-600 hover:underline ml-2 shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pricing Estimate Card */}
              <div className="pt-4 border-t border-neutral-200 space-y-2 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Estimated Items Subtotal:</span>
                  <span className="font-semibold text-neutral-900">{formatPHP(estimatedTotal)}</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>Estimated Shipping ({shippingRegion}):</span>
                  <span className="font-semibold text-neutral-900">{formatPHP(estimatedShippingFee)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-neutral-900 pt-2 border-t">
                  <span>Estimated Total:</span>
                  <span className="text-primary">{formatPHP(estimatedGrandTotal)}</span>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <Button
                  type="submit"
                  disabled={loading !== null || poUploading || payUploading}
                  className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 text-xs shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {loading === "confirm" ? "Submitting Order..." : "Submit Order Request"}
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <p className="text-[11px] text-neutral-500 text-center leading-relaxed">
                  Our team will review your order before unlocking payment. You can chat &amp; finalize mockups directly on your order page.
                </p>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* Empty Basket State */
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-neutral-900">Your Quotation Basket is empty</h2>
            <p className="text-xs text-neutral-500 mt-1">
              You haven&apos;t added any customizable corporate giveaways yet. Browse our products to configure quantities, colors, and print methods.
            </p>
          </div>
          <Link href="/products">
            <Button className="bg-primary text-xs font-semibold">
              Browse Products
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
