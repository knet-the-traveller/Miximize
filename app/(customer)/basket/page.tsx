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
import { confirmDirectOrderAction, submitQuotationAction } from "@/lib/actions/quotations";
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

  const [loading, setLoading] = useState<"confirm" | "quote" | null>(null);
  const [error, setError] = useState<string | null>(null);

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

    setLoading("confirm");
    setError(null);

    try {
      const res = await confirmDirectOrderAction(buildPayload());
      if (res.success && res.orderId) {
        toast.success(`Order ${res.orderId} confirmed!`);
        clearBasket();
        const tokenParam = (res as any).accessToken ? `&access=${encodeURIComponent((res as any).accessToken)}` : "";
        router.push(`/orders/${res.orderId}?confirmed=1${tokenParam}`);
      } else {
        setError(res.error || "Failed to confirm order.");
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred.");
    } finally {
      setLoading(null);
    }
  };

  const handleRequestQuote = async () => {
    if (items.length === 0) {
      setError("Your quotation basket is empty.");
      return;
    }

    setLoading("quote");
    setError(null);

    try {
      const res = await submitQuotationAction(buildPayload());
      if (res.success && res.quotationId) {
        toast.success(`Quotation request ${res.quotationId} submitted!`);
        clearBasket();
        const tokenParam = (res as any).accessToken ? `?access=${encodeURIComponent((res as any).accessToken)}` : "";
        router.push(`/quotations/${res.quotationId}${tokenParam}`);
      } else {
        setError(res.error || "Failed to submit quotation request.");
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
        <span className="text-slate-900 font-semibold">Quotation Basket</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-5 border-b border-[#E2DBD0]">
        <div>
          <span className="text-[11px] uppercase tracking-[0.2em] text-[#C84B09] font-semibold block mb-1">
            Order Summary
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#1C1917] tracking-tight flex items-center gap-3">
            <ShoppingBag className="w-7 h-7 text-[#1C1917]" />
            Quotation Basket
          </h1>
          <p className="text-xs sm:text-sm text-[#57534E] mt-1">
            Review your customized giveaways, enter your delivery address, and request verified pricing.
          </p>
        </div>
        {items.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearBasket}
            className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 self-start sm:self-auto"
          >
            Clear Basket
          </Button>
        )}
      </div>

      {items.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left Column: Basket Items List (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Selected Products ({items.length})
            </h2>

            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#E2DBD0] p-5 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 bg-[#F5F0E7] border border-[#E2DBD0] p-2 shrink-0 flex items-center justify-center">
                      <ProductSvg productId={item.productId} className="w-12 h-12" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-bold text-sm text-slate-900">{item.productName}</h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>Color: <strong>{item.color}</strong></span>
                        {item.size && <span>• Size: <strong>{item.size}</strong></span>}
                        <span>• {item.printMethod}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <span>Placement: {item.placement}</span>
                        <span className="mx-1.5">•</span>
                        <span className="font-medium text-slate-700">
                          {formatEventType(item.eventType, item.eventTypeOther)}
                        </span>
                      </div>
                      {item.designNotes && (
                        <p className="text-[11px] text-slate-400 italic">
                          Notes: &quot;{item.designNotes}&quot;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quantity & Subtotal Controls */}
                  <div className="flex sm:flex-col items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-3 sm:pt-0">
                    <div className="flex items-center gap-2">
                      <Label htmlFor={`qty-${item.id}`} className="text-xs text-slate-500">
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
                      <span className="text-sm font-extrabold text-slate-900 block">
                        {formatPHP(item.estimatedSubtotal)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        ({formatPHP(item.estimatedUnitPrice)} / pc)
                      </span>
                    </div>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-xs text-slate-400 hover:text-red-500 p-1"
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
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs h-fit space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Contact & Delivery Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Where should we send your quotation and deliver the finished goods?
              </p>
            </div>

            {error && (
              <div className="p-3 text-xs bg-red-50 text-red-700 border border-red-200 rounded-md flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleConfirmOrder} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="custName" className="text-xs font-bold text-slate-800">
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
                  <Label htmlFor="custCompany" className="text-xs font-bold text-slate-800">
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
                  <Label htmlFor="custPhone" className="text-xs font-bold text-slate-800">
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
                <Label htmlFor="custEmail" className="text-xs font-bold text-slate-800">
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
                <Label htmlFor="shipStreet" className="text-xs font-bold text-slate-800">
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
                  <Label htmlFor="shipCity" className="text-xs font-bold text-slate-800">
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
                  <Label htmlFor="shipRegion" className="text-xs font-bold text-slate-800">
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
                  <Label htmlFor="shipPostal" className="text-xs font-bold text-slate-800">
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

              {/* Pricing Estimate Card */}
              <div className="pt-4 border-t border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Items Subtotal:</span>
                  <span className="font-semibold text-slate-900">{formatPHP(estimatedTotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimated Shipping ({shippingRegion}):</span>
                  <span className="font-semibold text-slate-900">{formatPHP(estimatedShippingFee)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t">
                  <span>Estimated Total:</span>
                  <span className="text-primary">{formatPHP(estimatedGrandTotal)}</span>
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <Button
                  type="submit"
                  disabled={loading !== null}
                  className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 text-xs shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {loading === "confirm" ? "Confirming Order..." : "Confirm Order & Get Order ID"}
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRequestQuote}
                  disabled={loading !== null}
                  className="w-full h-10 text-xs font-semibold flex items-center justify-center gap-1.5 border-slate-300"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {loading === "quote" ? "Submitting Quote..." : "Request Custom Quote Review Instead"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* Empty Basket State */
        <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Your Quotation Basket is empty</h2>
            <p className="text-xs text-slate-500 mt-1">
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
