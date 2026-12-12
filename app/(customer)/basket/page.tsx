"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { useBasket } from "@/context/basket-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { confirmDirectOrderAction } from "@/lib/actions/direct-order";
import { getUnavailableProductIdsAction } from "@/lib/actions/products";
import { formatPHP } from "@/lib/utils";
import { MAX_ORDER_QUANTITY } from "@/lib/constants/catalog";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import { getEstimatedShippingFee } from "@/lib/shipping";
import {
  SHIPPING_REGIONS,
  getCities,
  getProvinces,
  isMetroManila,
  isValidLocation,
} from "@/lib/constants/ph-locations";
import { BasketItemsList } from "@/components/basket/BasketItemsList";
import {
  BasketPaymentSection,
  type UploadedFileRef,
} from "@/components/basket/BasketPaymentSection";

async function uploadToCloudinary(
  file: File,
  category: "purchase_order" | "proof_of_payment"
): Promise<{ success: boolean; ref?: UploadedFileRef; error?: string }> {
  const result = await uploadFileToCloudinary(file, category);
  if (result.success && result.url) {
    return {
      success: true,
      ref: { url: result.url, publicId: result.publicId || null, fileName: file.name },
    };
  }
  return { success: false, error: result.error };
}

export default function BasketPage() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, clearBasket, estimatedTotal } = useBasket();

  const [customerName, setCustomerName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [shippingStreet, setShippingStreet] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingProvince, setShippingProvince] = useState("");
  const [shippingRegion, setShippingRegion] = useState("Metro Manila");
  const [shippingPostalCode, setShippingPostalCode] = useState("");
  const [requestedDeliveryDate, setRequestedDeliveryDate] = useState("");

  const [loading, setLoading] = useState<"confirm" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [poUpload, setPoUpload] = useState<UploadedFileRef | null>(null);
  const [poUploading, setPoUploading] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<
    "GCash" | "Bank Transfer (BPI)" | "Cash on Delivery"
  >("GCash");
  const [paymentTiming, setPaymentTiming] = useState<"pay_now" | "pay_after_review">(
    "pay_after_review"
  );
  const [paymentTerms, setPaymentTerms] = useState<
    "Full Payment" | "50% Downpayment / 50% Upon Delivery"
  >("Full Payment");
  const [payReference, setPayReference] = useState("");
  const [payProof, setPayProof] = useState<UploadedFileRef | null>(null);
  const [payUploading, setPayUploading] = useState(false);
  const [unavailableProductIds, setUnavailableProductIds] = useState<Set<string>>(new Set());

  const catalogProductIdsKey = useMemo(
    () =>
      Array.from(
        new Set(
          items
            .filter((i) => !i.isCustom && i.productId !== "custom")
            .map((i) => i.productId)
        )
      )
        .sort()
        .join("|"),
    [items]
  );

  useEffect(() => {
    const ids = catalogProductIdsKey ? catalogProductIdsKey.split("|") : [];
    if (ids.length === 0) {
      setUnavailableProductIds(new Set());
      return;
    }

    let cancelled = false;
    getUnavailableProductIdsAction(ids)
      .then((res) => {
        if (!cancelled) {
          setUnavailableProductIds(new Set(res?.unavailableIds || []));
        }
      })
      .catch(() => {
        // Keep current state; server checkout still validates availability
      });

    return () => {
      cancelled = true;
    };
  }, [catalogProductIdsKey]);

  const hasUnavailableItems = useMemo(
    () =>
      items.some(
        (i) => !i.isCustom && i.productId !== "custom" && unavailableProductIds.has(i.productId)
      ),
    [items, unavailableProductIds]
  );

  const handlePoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPoUploading(true);
    try {
      const result = await uploadToCloudinary(file, "purchase_order");
      if (result.success && result.ref) {
        setPoUpload(result.ref);
        toast.success(`Attached Purchase Order: ${file.name}`);
      } else {
        toast.error(result.error || "Failed to upload Purchase Order.");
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
      const result = await uploadToCloudinary(file, "proof_of_payment");
      if (result.success && result.ref) {
        setPayProof(result.ref);
        toast.success(`Payment receipt attached: ${file.name}`);
      } else {
        toast.error(result.error || "Failed to upload payment receipt.");
      }
    } catch {
      toast.error("Failed to upload payment receipt.");
    } finally {
      setPayUploading(false);
    }
  };

  const hasCustomItems = items.some((i) => i.isCustom || i.productId === "custom");
  const effectivePaymentTiming = hasCustomItems ? "pay_after_review" : paymentTiming;

  const estimatedShippingFee = getEstimatedShippingFee(shippingRegion);

  const metroManila = isMetroManila(shippingRegion);
  const provinceOptions = useMemo(() => getProvinces(shippingRegion), [shippingRegion]);
  const cityOptions = useMemo(
    () => getCities(shippingRegion, shippingProvince),
    [shippingRegion, shippingProvince]
  );

  // Changing a higher level clears the lower ones so a stale city can never be submitted.
  const handleRegionChange = (region: string) => {
    setShippingRegion(region);
    setShippingProvince("");
    setShippingCity("");
  };
  const handleProvinceChange = (province: string) => {
    setShippingProvince(province);
    setShippingCity("");
  };

  const estimatedGrandTotal = estimatedTotal + estimatedShippingFee;

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError("Your quotation basket is empty.");
      return;
    }
    if (hasUnavailableItems) {
      setError(
        "This product is no longer available. Please remove unavailable items from your basket to continue."
      );
      return;
    }
    const invalidMinItem = items.find((i) => i.quantity < (i.minQty || 1));
    if (invalidMinItem) {
      setError(
        `Minimum order quantity for ${invalidMinItem.productName} is ${invalidMinItem.minQty || 1} pcs.`
      );
      return;
    }
    const invalidMaxItem = items.find((i) => i.quantity > MAX_ORDER_QUANTITY);
    if (invalidMaxItem) {
      setError(
        `Maximum order quantity for ${invalidMaxItem.productName} is ${MAX_ORDER_QUANTITY.toLocaleString()} pcs.`
      );
      return;
    }
    if (!isValidLocation(shippingRegion, shippingProvince, shippingCity)) {
      setError(
        metroManila
          ? "Please select your city."
          : "Please select your province and city from the lists."
      );
      return;
    }
    if (
      paymentMethod !== "Cash on Delivery" &&
      effectivePaymentTiming === "pay_now" &&
      payReference.trim().length < 3
    ) {
      setError("Please enter your GCash/BPI reference number, or switch to Pay After Review.");
      return;
    }
    if (paymentMethod !== "Cash on Delivery" && effectivePaymentTiming === "pay_now" && !payProof?.url) {
      setError("Please upload your GCash/BPI payment screenshot, or switch to Pay After Review.");
      return;
    }

    setLoading("confirm");
    setError(null);

    try {
      const res = await confirmDirectOrderAction({
        customerName,
        company,
        email,
        phone,
        shippingStreet,
        shippingCity,
        shippingProvince,
        shippingRegion,
        shippingPostalCode,
        requestedDeliveryDate,
        poUpload,
        paymentMethod,
        paymentTiming:
          paymentMethod === "Cash on Delivery" ? ("cod" as const) : effectivePaymentTiming,
        paymentTerms,
        paymentProof:
          paymentMethod !== "Cash on Delivery" &&
          effectivePaymentTiming === "pay_now" &&
          payReference.trim()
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
          isCustom: Boolean(i.isCustom || i.productId === "custom"),
          customDescription: i.customDescription || (i.isCustom ? i.productName : ""),
          quantity: i.quantity,
          color: i.color,
          size: i.size || null,
          printMethod: i.printMethod,
          placement: i.placement,
          designNotes: i.designNotes || "",
          logoKey: i.logoImage?.url || i.logoKey || undefined,
          referenceKey: i.referenceKey || undefined,
          logoImage: i.logoImage,
          designPreference: i.designPreference || "existing",
          referenceImages:
            i.designPreference === "custom"
              ? i.referenceImages && i.referenceImages.length > 0
                ? i.referenceImages
                : (i.referenceUrls || []).map((url) => ({ url }))
              : [],
          eventType: i.eventType,
          eventTypeOther: i.eventTypeOther || "",
          targetDeliveryDate: i.targetDeliveryDate || "",
          estimatedUnitPrice: i.estimatedUnitPrice,
          estimatedSubtotal: i.estimatedSubtotal,
        })),
      });

      if (res.success && res.orderId) {
        toast.success(`Order ${res.orderId} submitted for review!`);
        clearBasket();
        const tokenParam = (res as any).accessToken
          ? `&access=${encodeURIComponent((res as any).accessToken)}`
          : "";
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
            Review your customized giveaways, enter your delivery address, and request verified
            pricing.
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
          <BasketItemsList
            items={items}
            onUpdateQuantity={updateQuantity}
            onRemoveItem={removeItem}
            unavailableProductIds={unavailableProductIds}
          />

          {/* Right Column: Customer & Shipping Details Form (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200 p-6 sm:p-7 shadow-sm h-fit space-y-6">
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                Contact &amp; Delivery Details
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="shipRegion" className="text-xs font-bold text-neutral-800">
                    Region *
                  </Label>
                  <Select value={shippingRegion} onValueChange={handleRegionChange}>
                    <SelectTrigger id="shipRegion" className="text-xs h-9">
                      <SelectValue placeholder="Region" />
                    </SelectTrigger>
                    <SelectContent>
                      {SHIPPING_REGIONS.map((r) => (
                        <SelectItem key={r.value} value={r.value} className="text-xs">
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {metroManila ? (
                  <div className="space-y-1">
                    <Label htmlFor="shipCity" className="text-xs font-bold text-neutral-800">
                      City *
                    </Label>
                    <Select value={shippingCity} onValueChange={setShippingCity}>
                      <SelectTrigger id="shipCity" className="text-xs h-9">
                        <SelectValue placeholder="Select city" />
                      </SelectTrigger>
                      <SelectContent>
                        {cityOptions.map((c) => (
                          <SelectItem key={c} value={c} className="text-xs">
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label htmlFor="shipProvince" className="text-xs font-bold text-neutral-800">
                      Province *
                    </Label>
                    <Select value={shippingProvince} onValueChange={handleProvinceChange}>
                      <SelectTrigger id="shipProvince" className="text-xs h-9">
                        <SelectValue placeholder="Select province" />
                      </SelectTrigger>
                      <SelectContent>
                        {provinceOptions.map((p) => (
                          <SelectItem key={p} value={p} className="text-xs">
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {!metroManila && (
                  <div className="space-y-1">
                    <Label htmlFor="shipCity" className="text-xs font-bold text-neutral-800">
                      City / Municipality *
                    </Label>
                    <Select
                      key={shippingProvince || "no-province"}
                      value={shippingCity}
                      onValueChange={setShippingCity}
                      disabled={!shippingProvince}
                    >
                      <SelectTrigger id="shipCity" className="text-xs h-9">
                        <SelectValue
                          placeholder={shippingProvince ? "Select city" : "Select province first"}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {cityOptions.map((c) => (
                          <SelectItem key={c} value={c} className="text-xs">
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1">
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

              {/* Proposed / Preferred Delivery Date */}
              <div className="space-y-1 pt-2 border-t border-neutral-200">
                <Label htmlFor="requestedDeliveryDate" className="text-xs font-bold text-neutral-800">
                  Proposed Delivery Date *
                </Label>
                <Input
                  id="requestedDeliveryDate"
                  type="date"
                  min={new Date().toISOString().split("T")[0]}
                  value={requestedDeliveryDate}
                  onChange={(e) => setRequestedDeliveryDate(e.target.value)}
                  className="text-xs h-9"
                  required
                />
                <span className="text-[11px] text-neutral-500 block">
                  Choose when you want this delivered — this becomes the default expected delivery
                  date, subject to admin approval or adjustment.
                </span>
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
                  <span className="text-[11px] text-neutral-500 block">
                    Uploading Purchase Order...
                  </span>
                )}
                {poUpload && !poUploading && (
                  <div className="flex items-center justify-between text-[11px] text-neutral-800 bg-neutral-50 border border-neutral-200 px-2.5 py-1.5 rounded">
                    <span className="truncate">
                      ✓ Attached: {poUpload.fileName || "Purchase Order"}
                    </span>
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

              <BasketPaymentSection
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                paymentTiming={effectivePaymentTiming}
                setPaymentTiming={setPaymentTiming}
                paymentTerms={paymentTerms}
                setPaymentTerms={setPaymentTerms}
                payReference={payReference}
                setPayReference={setPayReference}
                payProof={payProof}
                setPayProof={setPayProof}
                payUploading={payUploading}
                onPayProofUpload={handlePayProofUpload}
                estimatedGrandTotal={estimatedGrandTotal}
                hasCustomItems={hasCustomItems}
              />

              {/* Pricing Estimate Card */}
              <div className="pt-4 border-t border-neutral-200 space-y-2 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Estimated Items Subtotal:</span>
                  <span className="font-semibold text-neutral-900">
                    {hasCustomItems
                      ? estimatedTotal > 0
                        ? `${formatPHP(estimatedTotal)} + Custom Quote`
                        : "For Admin Quote"
                      : formatPHP(estimatedTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>Estimated Shipping ({shippingRegion}):</span>
                  <span className="font-semibold text-neutral-900">
                    {formatPHP(estimatedShippingFee)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-neutral-900 pt-2 border-t">
                  <span>Estimated Total:</span>
                  <span className="text-primary">
                    {hasCustomItems ? "Pending Custom Quote" : formatPHP(estimatedGrandTotal)}
                  </span>
                </div>
              </div>

              <div className="pt-2 space-y-2">
                {hasUnavailableItems && (
                  <div className="p-2.5 text-xs bg-red-50 text-destructive border border-destructive/40 rounded-md flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                    <span>
                      One or more products in your basket are no longer available. Remove them to
                      submit your request.
                    </span>
                  </div>
                )}
                <Button
                  type="submit"
                  disabled={loading !== null || poUploading || payUploading || hasUnavailableItems}
                  className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 text-xs shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {loading === "confirm" ? "Submitting Order..." : "Submit Order Request"}
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <p className="text-[11px] text-neutral-500 text-center leading-relaxed">
                  Our team will review your order before unlocking payment. You can chat &amp;
                  finalize mockups directly on your order page.
                </p>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-neutral-900">Your Quotation Basket is empty</h2>
            <p className="text-xs text-neutral-500 mt-1">
              You haven&apos;t added any customizable corporate giveaways yet. Browse our products
              to configure quantities, colors, and print methods.
            </p>
          </div>
          <Link href="/products">
            <Button className="bg-primary text-xs font-semibold">Browse Products</Button>
          </Link>
        </div>
      )}
    </div>
  );
}
