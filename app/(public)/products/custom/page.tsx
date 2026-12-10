"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Pencil, ShoppingBag, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useBasket } from "@/context/basket-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ReferenceImagesUploader,
  type ReferenceImageItem,
} from "@/components/products/ReferenceImagesUploader";
import { ProductColorSelector } from "@/components/products/ProductColorSelector";
import { ProductQuantityInput } from "@/components/products/ProductQuantityInput";
import { MAX_ORDER_QUANTITY } from "@/lib/constants/catalog";
import {
  EVENT_OPTIONS,
  ProductEventFields,
} from "@/components/products/ProductEventFields";

function CustomProductContent() {
  const searchParams = useSearchParams();
  const initialName = searchParams.get("name") || "";
  const editId = searchParams.get("edit");
  const { items, addItem, updateItem, openBasket } = useBasket();
  const editingItem = editId ? items.find((i) => i.id === editId) : undefined;
  const hydratedEditIdRef = useRef<string | null>(null);

  const [productDescription, setProductDescription] = useState<string>(initialName);
  const [customSpecs, setCustomSpecs] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [selectedColor, setSelectedColor] = useState<string>("Custom (#1E3A8A)");
  const [selectedColorHex, setSelectedColorHex] = useState<string>("#1E3A8A");

  const [referenceImages, setReferenceImages] = useState<ReferenceImageItem[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [eventType, setEventType] = useState<string>(EVENT_OPTIONS[0]);
  const [eventTypeOther, setEventTypeOther] = useState<string>("");
  const [eventTypeOtherError, setEventTypeOtherError] = useState<string | null>(null);
  const otherInputRef = useRef<HTMLInputElement>(null);

  const [designNotes, setDesignNotes] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingItem || hydratedEditIdRef.current === editingItem.id) return;
    hydratedEditIdRef.current = editingItem.id;
    setProductDescription(editingItem.customDescription || editingItem.productName || "");
    setQuantity(editingItem.quantity);
    if (editingItem.color) {
      setSelectedColor(editingItem.color);
      const hexMatch = editingItem.color.match(/#[0-9a-fA-F]{3,8}/);
      if (hexMatch) setSelectedColorHex(hexMatch[0]);
    }
    setDesignNotes(editingItem.designNotes || "");
    setEventType(editingItem.eventType || EVENT_OPTIONS[0]);
    setEventTypeOther(editingItem.eventTypeOther || "");

    const imgs: ReferenceImageItem[] =
      Array.isArray(editingItem.referenceImages) && editingItem.referenceImages.length > 0
        ? editingItem.referenceImages.map((img, idx) => ({
            id: `edit-ref-${idx}-${Date.now()}`,
            url: img.url,
            publicId: img.publicId || undefined,
            uploadId: img.uploadId || undefined,
            name: img.fileName || `Reference ${idx + 1}`,
            uploading: false,
          }))
        : (editingItem.referenceUrls || []).map((url, idx) => ({
            id: `edit-ref-${idx}-${Date.now()}`,
            url,
            name: `Reference ${idx + 1}`,
            uploading: false,
          }));
    if (imgs.length > 0) {
      setReferenceImages(imgs);
    }
  }, [editingItem]);

  const handleEventTypeChange = (val: string) => {
    setEventType(val);
    if (val === "Others") {
      setTimeout(() => otherInputRef.current?.focus(), 50);
    } else {
      setEventTypeOther("");
      setEventTypeOtherError(null);
    }
  };

  const handleAddToBasket = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setEventTypeOtherError(null);

    const trimmedDesc = productDescription.trim();
    if (trimmedDesc.length < 3) {
      setFormError(
        "Please enter a product description (at least 3 characters, e.g. 1L insulated water bottle)."
      );
      return;
    }

    if (quantity < 1) {
      setFormError("Minimum order quantity for a custom product request is 1 piece.");
      return;
    }
    if (quantity > MAX_ORDER_QUANTITY) {
      setFormError(`Maximum order quantity per item is ${MAX_ORDER_QUANTITY.toLocaleString()} pieces.`);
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

    const uploadedUrls = uploadedRefs.map((img) => img.url);
    const combinedNotes = [customSpecs.trim(), designNotes.trim()].filter(Boolean).join(" — ");

    const payload = {
      productId: "custom",
      productName: trimmedDesc,
      isCustom: true,
      customDescription: trimmedDesc,
      minQty: 1,
      quantity,
      color: selectedColor || `Custom (${selectedColorHex})`,
      size: null,
      printMethod: "Custom Specification",
      placement: "Per Reference / Notes",
      designNotes: combinedNotes,
      logoKey: uploadedUrls[0] || undefined,
      logoUrl: uploadedUrls[0] || undefined,
      referenceKey: uploadedUrls[1] || undefined,
      referenceUrl: uploadedUrls[1] || undefined,
      referenceUrls: uploadedUrls,
      referenceImages: uploadedRefs,
      eventType,
      eventTypeOther: eventType === "Others" ? eventTypeOther.trim() : "",
      targetDeliveryDate: "",
      estimatedUnitPrice: 0,
      estimatedSubtotal: 0,
    };

    if (editingItem) {
      updateItem(editingItem.id, payload);
      toast.success("Custom cart item updated!");
    } else {
      addItem(payload);
    }

    openBasket();
  };

  const previewUrl = referenceImages.find((img) => !img.uploading)?.url || referenceImages[0]?.url;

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
        <span className="text-neutral-900 font-semibold">Custom Product Request</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Column: Custom Order Preview & Info (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-neutral-200 aspect-square relative overflow-hidden flex flex-col items-center justify-center p-8 text-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={productDescription || "Custom product reference"}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="space-y-4 max-w-xs">
                
                <div className="space-y-1.5">
            
                  <h2 className="font-serif text-2xl text-neutral-900">
                    {productDescription.trim() || "Custom Product"}
                  </h2>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Upload your product reference or brand logo on the right to preview it here.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="border border-neutral-200 bg-neutral-50 p-5 space-y-2.5 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-500 block">
              How Custom Orders Work
            </span>
            <p className="text-neutral-700 leading-relaxed">
              1. Describe the exact product you need and upload reference photos or your logo.
            </p>
            <p className="text-neutral-700 leading-relaxed">
              2. Submit your basket with no upfront payment required.
            </p>
            <p className="text-neutral-700 leading-relaxed">
              3. Our team sources the item, sets formal unit &amp; shipping pricing, and unlocks
              payment once approved.
            </p>
          </div>
        </div>

        {/* Right Column: Custom Product Form (7 cols) */}
        <div className="lg:col-span-7">
          <div className="pb-6 border-b border-neutral-200 mb-6">
            <h1 className="font-serif text-3xl sm:text-4xl font-normal leading-none text-neutral-900 tracking-tight">
              Request a Custom Product
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 mt-2 leading-relaxed">
              Tell us the item you have in mind, specify your preferred quantity and color, and
              attach your logo or inspiration photos.
            </p>
          </div>

          <form onSubmit={handleAddToBasket} className="space-y-6">
            {formError && (
              <div className="p-3 text-xs bg-white text-destructive border border-destructive rounded-md flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* 1. Product Description (First field!) */}
            <div className="p-5 bg-white border border-neutral-200 space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="customDescription"
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
                >
                  Product Description / Item Name *
                </Label>
                <Input
                  id="customDescription"
                  placeholder="e.g., 1L insulated water bottle, Laptop sleeve 14-inch, Custom gift box"
                  value={productDescription}
                  onChange={(e) => setProductDescription(e.target.value)}
                  maxLength={200}
                  className="text-xs h-10 bg-white border-neutral-300"
                  required
                />
                <p className="text-[11px] text-neutral-500">
                  Be as specific as possible (size, capacity, material, or style).
                </p>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="customSpecs"
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-700"
                >
                  Material / Dimensions / Print Preferences (Optional)
                </Label>
                <Input
                  id="customSpecs"
                  placeholder="e.g., Matte stainless steel, laser engraved logo on front, gift box packaging"
                  value={customSpecs}
                  onChange={(e) => setCustomSpecs(e.target.value)}
                  maxLength={300}
                  className="text-xs h-9 bg-white border-neutral-200"
                />
              </div>
            </div>

            {/* 2. Quantity */}
            <div className="p-5 bg-white border border-neutral-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="customQuantity"
                    className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
                  >
                    Order Quantity (Min: 1 – Max: {MAX_ORDER_QUANTITY.toLocaleString()} pcs) *
                  </Label>
                  <p className="text-[11px] text-neutral-600">
                    Pricing is quoted by our team based on your specs and volume.
                  </p>
                </div>
                <div className="w-32">
                  <ProductQuantityInput
                    id="customQuantity"
                    value={quantity}
                    minQty={1}
                    onChange={setQuantity}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.14em] text-neutral-500 block">
                    Unit Price
                  </span>
                  <span className="text-sm font-bold text-neutral-900">
                    For Admin Quote
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-neutral-500 block">
                    Estimated Subtotal
                  </span>
                  <span className="font-serif text-xl font-semibold text-accent">
                    Quoted Upon Review
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Color Selection (with Text Input + Color Picker) */}
            <ProductColorSelector
              selectedColor={selectedColor}
              selectedColorHex={selectedColorHex}
              defaultCustomOpen={true}
              onSelectColor={(name, hex) => {
                setSelectedColor(name);
                setSelectedColorHex(hex);
              }}
            />

            {/* 4. Reference Images & Logo Upload */}
            <ReferenceImagesUploader
              images={referenceImages}
              setImages={setReferenceImages}
              uploadError={uploadError}
              setUploadError={setUploadError}
            />

            {/* 5. Intended Corporate Event */}
            <ProductEventFields
              eventType={eventType}
              eventTypeOther={eventTypeOther}
              eventTypeOtherError={eventTypeOtherError}
              otherInputRef={otherInputRef}
              onEventTypeChange={handleEventTypeChange}
              onEventTypeOtherChange={(val) => {
                setEventTypeOther(val);
                if (eventTypeOtherError) setEventTypeOtherError(null);
              }}
            />

            {/* 6. Design Notes */}
            <div className="space-y-1.5">
              <Label
                htmlFor="designNotes"
                className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
              >
                Design Notes / Instructions
              </Label>
              <Textarea
                id="designNotes"
                placeholder="e.g., Centered logo on front, target delivery date, or packaging instructions"
                value={designNotes}
                onChange={(e) => setDesignNotes(e.target.value)}
                className="text-xs min-h-[80px] bg-white border-neutral-200"
              />
            </div>

            {editingItem && (
              <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium">
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>Editing custom item in your cart — save changes below when ready.</span>
              </div>
            )}

            <Button
              type="submit"
              className="w-full bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.16em] font-semibold h-12 flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              {editingItem ? "Save Changes" : "Add Custom Order to Basket"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function CustomProductPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-20 text-center text-xs text-neutral-400">
          Loading custom product configurator...
        </div>
      }
    >
      <CustomProductContent />
    </Suspense>
  );
}
