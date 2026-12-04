"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, ShoppingBag } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { ProductImageGallery } from "@/components/products/ProductImageGallery";
import {
  ReferenceImagesUploader,
  type ReferenceImageItem,
} from "@/components/products/ReferenceImagesUploader";
import { FALLBACK_PRODUCTS, calculateTierPrice } from "@/lib/products";
import { getProductByIdAction } from "@/lib/actions/products";
import { formatPHP } from "@/lib/utils";

const EVENT_OPTIONS = [
  "Company Seminar / Workshop",
  "Corporate Conference / Summit",
  "Company Anniversary / Gala",
  "Employee Onboarding Kit",
  "Year-End / Holiday Giveaway",
  "VIP Client Appreciation",
  "Trade Show / Exhibition Booth",
  "Team Building & Sportsfest",
  "Others",
];

export default function ProductDetailPage() {
  const params = useParams();
  const { addItem, openBasket } = useBasket();
  const productId = typeof params.id === "string" ? params.id : "";

  const fallbackProduct = FALLBACK_PRODUCTS.find((p) => p.id === productId) || null;
  const [product, setProduct] = useState<any>(fallbackProduct);
  const [loadingProduct, setLoadingProduct] = useState<boolean>(true);

  const [quantity, setQuantity] = useState<number>(fallbackProduct ? fallbackProduct.minQty : 50);
  const [selectedColor, setSelectedColor] = useState<string>(
    fallbackProduct?.options?.colors?.[0]?.name || ""
  );
  const [selectedColorHex, setSelectedColorHex] = useState<string>(
    fallbackProduct?.options?.colors?.[0]?.hex || "#1e3a8a"
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    fallbackProduct?.options?.sizes?.[0] || ""
  );
  const [printMethod, setPrintMethod] = useState<string>(
    fallbackProduct?.options?.printMethods?.[0] || ""
  );
  const [placement, setPlacement] = useState<string>(
    fallbackProduct?.options?.placements?.[0] || ""
  );
  const [designNotes, setDesignNotes] = useState<string>("");
  const [eventType, setEventType] = useState<string>(EVENT_OPTIONS[0]);
  const [eventTypeOther, setEventTypeOther] = useState<string>("");
  const [eventTypeOtherError, setEventTypeOtherError] = useState<string | null>(null);
  const otherInputRef = useRef<HTMLInputElement>(null);

  const [referenceImages, setReferenceImages] = useState<ReferenceImageItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [imageIndex, setImageIndex] = useState<number>(0);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingProduct(true);
    getProductByIdAction(productId)
      .then((res) => {
        if (!active || !res) return;
        setProduct(res);
        setImageIndex(0);
        setQuantity((q) => (q < res.minQty ? res.minQty : q));
        if (res.options?.colors?.length) {
          setSelectedColor(res.options.colors[0].name);
          setSelectedColorHex(res.options.colors[0].hex);
        }
        if (res.options?.sizes?.length) setSelectedSize(res.options.sizes[0]);
        if (res.options?.printMethods?.length) setPrintMethod(res.options.printMethods[0]);
        if (res.options?.placements?.length) setPlacement(res.options.placements[0]);
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  useEffect(() => {
    if (product && product.options?.colors) {
      const match = product.options.colors.find((c: any) => c.name === selectedColor);
      if (match) setSelectedColorHex(match.hex);
    }
  }, [selectedColor, product]);

  const handleEventTypeChange = (val: string) => {
    setEventType(val);
    if (val === "Others") {
      setTimeout(() => otherInputRef.current?.focus(), 50);
    } else {
      setEventTypeOther("");
      setEventTypeOtherError(null);
    }
  };

  const priceCalculation = product ? calculateTierPrice(product, quantity) : null;

  if (loadingProduct && !product) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-xs text-neutral-400">
        Loading product...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-bold text-neutral-900">Product not found</h2>
        <p className="text-sm text-neutral-500">
          The product you are looking for does not exist or has been retired.
        </p>
        <Link href="/products">
          <Button variant="outline" className="text-xs">
            Back to Products
          </Button>
        </Link>
      </div>
    );
  }

  const handleAddToBasket = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setEventTypeOtherError(null);

    if (quantity < product.minQty) {
      setFormError(`Minimum order quantity for this item is ${product.minQty} pieces.`);
      return;
    }

    if (eventType === "Others") {
      const trimmed = eventTypeOther.trim();
      if (!trimmed || trimmed.length < 3 || trimmed.length > 60) {
        setEventTypeOtherError("Please specify your event (between 3 and 60 characters).");
        otherInputRef.current?.focus();
        return;
      }
    }

    if (referenceImages.some((img) => img.uploading)) {
      const msg = "Please wait for your reference image(s) to finish uploading.";
      setUploadError(msg);
      setFormError(msg);
      return;
    }

    const uploadedRefs = referenceImages
      .filter((img) => !img.uploading)
      .map((img) => ({
        url: img.url,
        publicId: img.publicId || null,
        uploadId: img.uploadId || null,
        fileName: img.name || null,
      }));

    if (uploadedRefs.length === 0) {
      const msg =
        "Please upload at least one reference image or logo before adding to your quotation basket.";
      setUploadError(msg);
      setFormError(msg);
      return;
    }

    const unitPrice = priceCalculation?.unitPrice || product.basePrice;
    const subtotal = priceCalculation?.subtotal || unitPrice * quantity;
    const uploadedUrls = uploadedRefs.map((img) => img.url);

    addItem({
      productId: product.id,
      productName: product.name,
      quantity,
      color: selectedColor,
      size: product.options.sizes ? selectedSize : null,
      printMethod: printMethod || "Standard",
      placement: placement || "Standard",
      designNotes,
      logoKey: uploadedUrls[0] || undefined,
      logoUrl: uploadedUrls[0] || undefined,
      referenceKey: uploadedUrls[1] || undefined,
      referenceUrl: uploadedUrls[1] || undefined,
      referenceUrls: uploadedUrls,
      referenceImages: uploadedRefs,
      eventType,
      eventTypeOther: eventType === "Others" ? eventTypeOther.trim() : "",
      targetDeliveryDate: "",
      estimatedUnitPrice: unitPrice,
      estimatedSubtotal: subtotal,
    });

    openBasket();
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/" className="hover:text-primary transition-colors">
          Home
        </Link>
        <span>/</span>
        <Link href="/products" className="hover:text-primary transition-colors">
          Products
        </Link>
        <span>/</span>
        <span className="text-neutral-900 font-semibold">{product.name}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Column: Product Visual (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <ProductImageGallery
            productId={product.id}
            imageUrls={product.imageUrls}
            colorHex={selectedColorHex}
            imageIndex={imageIndex}
            onChangeIndex={setImageIndex}
          />
        </div>

        {/* Right Column: Customization & Quotation Request Form (7 cols) */}
        <div className="lg:col-span-7">
          <div className="pb-6 border-b border-neutral-200 mb-6">
            <span className="block leading-none text-[11px] font-semibold text-accent uppercase tracking-[0.2em]">
              {product.category}
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-neutral-900 tracking-tight mt-1">
              {product.name}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 mt-2 leading-relaxed">
              {product.description}
            </p>
          </div>

          <form onSubmit={handleAddToBasket} className="space-y-6">
            {formError && (
              <div className="p-3 text-xs bg-white text-destructive border border-destructive rounded-md flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* 1. Quantity & Live Price Summary */}
            <div className="p-5 bg-white border border-neutral-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="quantity"
                    className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
                  >
                    Order Quantity (Min: {product.minQty} pcs) *
                  </Label>
                  <p className="text-[11px] text-neutral-600">
                    Tier discounts apply automatically as you increase volume.
                  </p>
                </div>
                <div className="w-32">
                  <Input
                    id="quantity"
                    type="number"
                    min={product.minQty}
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value, 10) || product.minQty)}
                    className="text-center font-bold text-sm bg-white border-neutral-200"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.14em] text-neutral-500 block">
                    Estimated Unit Price
                  </span>
                  <span className="text-base font-bold text-neutral-900">
                    {formatPHP(priceCalculation?.unitPrice || product.basePrice)} / pc
                  </span>
                  {priceCalculation?.discountPercent ? (
                    <span className="ml-2 text-[10px] text-accent font-semibold bg-white border border-accent px-1.5 py-0.5">
                      -{priceCalculation.discountPercent}% bulk
                    </span>
                  ) : null}
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-neutral-500 block">
                    Estimated Subtotal
                  </span>
                  <span className="font-serif text-2xl font-semibold text-neutral-900">
                    {formatPHP(priceCalculation?.subtotal || product.basePrice * quantity)}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Color Selection */}
            <div className="space-y-2.5">
              <Label className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900">
                Color: <span className="text-accent">{selectedColor}</span>
              </Label>
              <div className="flex flex-wrap gap-2">
                {(product.options?.colors || []).map((c: any) => (
                  <button
                    type="button"
                    key={c.name}
                    onClick={() => setSelectedColor(c.name)}
                    className={`flex items-center gap-2 px-3 py-2 border text-xs font-medium transition-colors ${
                      selectedColor === c.name
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-900"
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selection (If Apparel) */}
            {product.options.sizes && (
              <div className="space-y-2.5">
                <Label className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900">
                  Size *
                </Label>
                <div className="flex flex-wrap gap-2">
                  {product.options.sizes.map((sz: string) => (
                    <button
                      type="button"
                      key={sz}
                      onClick={() => setSelectedSize(sz)}
                      className={`min-w-[44px] px-3 h-9 border text-xs font-semibold transition-colors ${
                        selectedSize === sz
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-900"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Reference Images Upload */}
            <ReferenceImagesUploader
              images={referenceImages}
              setImages={setReferenceImages}
              uploadError={uploadError}
              setUploadError={setUploadError}
            />

            {/* 4. Intended Corporate Event */}
            <div className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <Label
                  htmlFor="eventType"
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
                >
                  Intended Corporate Event *
                </Label>
                <Select value={eventType} onValueChange={handleEventTypeChange}>
                  <SelectTrigger id="eventType" className="text-xs h-10 bg-white border-neutral-200">
                    <SelectValue placeholder="Select your event" />
                  </SelectTrigger>
                  <SelectContent>
                    {EVENT_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt} className="text-xs">
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {eventType === "Others" && (
                <div className="space-y-1.5 p-3.5 bg-white border border-neutral-200">
                  <Label htmlFor="eventTypeOther" className="text-xs font-semibold text-neutral-900">
                    Please specify your event *
                  </Label>
                  <Input
                    ref={otherInputRef}
                    id="eventTypeOther"
                    placeholder="e.g., Product launch, Charity run, Graduation"
                    value={eventTypeOther}
                    onChange={(e) => {
                      setEventTypeOther(e.target.value);
                      if (eventTypeOtherError) setEventTypeOtherError(null);
                    }}
                    maxLength={60}
                    className="text-xs bg-white border-neutral-200"
                    required
                  />
                  {eventTypeOtherError && (
                    <p className="text-[11px] text-destructive font-medium mt-1">
                      {eventTypeOtherError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* 5. Design Notes */}
            <div className="space-y-1.5">
              <Label
                htmlFor="designNotes"
                className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
              >
                Design Notes / Instructions
              </Label>
              <Textarea
                id="designNotes"
                placeholder="e.g. Centered logo on front, PMS 286 Blue color matching"
                value={designNotes}
                onChange={(e) => setDesignNotes(e.target.value)}
                className="text-xs min-h-[80px] bg-white border-neutral-200"
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.16em] font-semibold h-12 flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Quotation Basket
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
