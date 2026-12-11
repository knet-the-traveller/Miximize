"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Pencil, ShoppingBag, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useBasket } from "@/context/basket-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ReferenceImageItem } from "@/components/products/ReferenceImagesUploader";
import {
  LogoAndDesignFields,
  type DesignPreference,
} from "@/components/products/LogoAndDesignFields";
import { ProductColorSelector } from "@/components/products/ProductColorSelector";
import { QuantityField } from "@/components/products/QuantityField";
import { FieldLabel } from "@/components/products/FieldLabel";
import { FormSection } from "@/components/products/FormSection";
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
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [selectedColorHex, setSelectedColorHex] = useState<string>("#1E3A8A");

  const [logoImages, setLogoImages] = useState<ReferenceImageItem[]>([]);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [designPreference, setDesignPreference] = useState<DesignPreference>("existing");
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
      // Older items stored "Name (#HEX)" or "Custom (#HEX)"; keep only the name the customer typed.
      const cleaned = editingItem.color.replace(/\s*\(#[0-9a-fA-F]{3,8}\)\s*$/, "").trim();
      const isPlaceholder = !cleaned || /^(custom|not specified)$/i.test(cleaned);
      setSelectedColor(isPlaceholder ? "" : cleaned);
    }
    setDesignNotes(editingItem.designNotes || "");
    setEventType(editingItem.eventType || EVENT_OPTIONS[0]);
    setEventTypeOther(editingItem.eventTypeOther || "");

    if (editingItem.logoImage?.url) {
      setLogoImages([
        {
          url: editingItem.logoImage.url,
          publicId: editingItem.logoImage.publicId || undefined,
          uploadId: editingItem.logoImage.uploadId || undefined,
          name: editingItem.logoImage.fileName || "Company logo",
          uploading: false,
        },
      ]);
    }
    setDesignPreference(editingItem.designPreference === "custom" ? "custom" : "existing");
    const refs = (editingItem.referenceImages || []).map((img, idx) => ({
      url: img.url,
      publicId: img.publicId || undefined,
      uploadId: img.uploadId || undefined,
      name: img.fileName || `Reference ${idx + 1}`,
      uploading: false,
    }));
    if (refs.length > 0) {
      setReferenceImages(refs);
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

    const uploading =
      logoImages.some((img) => img.uploading) ||
      (designPreference === "custom" && referenceImages.some((img) => img.uploading));
    if (uploading) {
      setFormError("Please wait for your image(s) to finish uploading.");
      return;
    }

    const logo = logoImages.find((img) => !img.uploading);
    if (!logo) {
      const msg = "Please upload your company logo before adding to your quotation basket.";
      setLogoError(msg);
      setFormError(msg);
      return;
    }

    // Design references only count when the customer chose to upload them.
    const uploadedRefs =
      designPreference === "custom"
        ? referenceImages
            .filter((img) => !img.uploading)
            .map((img) => ({
              url: img.url,
              publicId: img.publicId || null,
              uploadId: img.uploadId || null,
              fileName: img.name || null,
            }))
        : [];

    if (designPreference === "custom" && uploadedRefs.length === 0) {
      const msg =
        "Upload at least one design reference image, or choose “Use Existing Product Design”.";
      setUploadError(msg);
      setFormError(msg);
      return;
    }

    const logoImage = {
      url: logo.url,
      publicId: logo.publicId || null,
      uploadId: logo.uploadId || null,
      fileName: logo.name || null,
    };

    const uploadedUrls = uploadedRefs.map((img) => img.url);
    const combinedNotes = [customSpecs.trim(), designNotes.trim()].filter(Boolean).join(" — ");

    const payload = {
      productId: "custom",
      productName: trimmedDesc,
      isCustom: true,
      customDescription: trimmedDesc,
      minQty: 1,
      quantity,
      color: selectedColor.trim() || "Not specified",
      size: null,
      printMethod: "Custom Specification",
      placement: "Per Reference / Notes",
      designNotes: combinedNotes,
      logoKey: logoImage.url,
      logoUrl: logoImage.url,
      logoImage,
      designPreference,
      referenceKey: uploadedUrls[0] || undefined,
      referenceUrl: uploadedUrls[0] || undefined,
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

  const previewUrl =
    logoImages.find((img) => !img.uploading)?.url ||
    (designPreference === "custom"
      ? referenceImages.find((img) => !img.uploading)?.url
      : undefined) ||
    logoImages[0]?.url;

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

          <form onSubmit={handleAddToBasket} className="space-y-5">
            <p className="text-[11px] text-neutral-500">
              <span aria-hidden="true" className="font-bold text-destructive">
                *
              </span>{" "}
              Required field
            </p>

            {formError && (
              <div
                role="alert"
                className="p-3 text-xs bg-white text-destructive border border-destructive rounded-md flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* Step 1: what the customer wants */}
            <FormSection step={1} title="Describe your product">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="customDescription" required>
                  Product Description / Item Name
                </FieldLabel>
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
                <FieldLabel htmlFor="customSpecs" optional>
                  Material / Dimensions / Print Preferences
                </FieldLabel>
                <Input
                  id="customSpecs"
                  placeholder="e.g., Matte stainless steel, laser engraved logo on front, gift box packaging"
                  value={customSpecs}
                  onChange={(e) => setCustomSpecs(e.target.value)}
                  maxLength={300}
                  className="text-xs h-9 bg-white border-neutral-200"
                />
              </div>

              <div className="border-t border-neutral-200 pt-5">
                <QuantityField
                  id="customQuantity"
                  value={quantity}
                  minQty={1}
                  maxQty={MAX_ORDER_QUANTITY}
                  onChange={setQuantity}
                />
              </div>

              <div className="border-t border-neutral-200 pt-4 space-y-2">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.14em] text-neutral-500 block">
                      Unit Price
                    </span>
                    <span className="text-sm font-bold text-neutral-900">For Admin Quote</span>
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
                <p className="text-[11px] text-neutral-500">
                  Pricing is quoted by our team based on your specs and volume.
                </p>
              </div>

              <div className="border-t border-neutral-200 pt-5">
                <ProductColorSelector
                  selectedColor={selectedColor}
                  selectedColorHex={selectedColorHex}
                  onSelectColor={(name, hex) => {
                    setSelectedColor(name);
                    setSelectedColorHex(hex);
                  }}
                />
              </div>
            </FormSection>

            {/* Step 2: company logo (required) and design reference (optional) */}
            <FormSection step={2} title="Add your logo or design">
              <LogoAndDesignFields
                logoImages={logoImages}
                setLogoImages={setLogoImages}
                logoError={logoError}
                setLogoError={setLogoError}
                designPreference={designPreference}
                setDesignPreference={setDesignPreference}
                referenceImages={referenceImages}
                setReferenceImages={setReferenceImages}
                referenceError={uploadError}
                setReferenceError={setUploadError}
                isCustomRequest
              />
            </FormSection>

            {/* Step 3: event and instructions */}
            <FormSection step={3} title="Event & instructions">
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

              <div className="space-y-1.5">
                <FieldLabel htmlFor="designNotes" optional>
                  Design Notes / Instructions
                </FieldLabel>
                <Textarea
                  id="designNotes"
                  placeholder="e.g., Centered logo on front, target delivery date, or packaging instructions"
                  value={designNotes}
                  onChange={(e) => setDesignNotes(e.target.value)}
                  className="text-xs min-h-[72px] bg-white border-neutral-200"
                />
              </div>
            </FormSection>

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
