"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useBasket } from "@/context/basket-context";
import { ProductSvg, PRODUCT_GALLERY_MAP } from "@/components/illustrations/ProductSvg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FALLBACK_PRODUCTS, calculateTierPrice } from "@/lib/products";
import { getProductByIdAction } from "@/lib/actions/products";
import { getPresignedUploadUrlAction, recordUploadAction } from "@/lib/actions/uploads";
import { formatPHP } from "@/lib/utils";
import {
  Sparkles,
  Upload,
  CheckCircle,
  AlertCircle,
  X,
  Clock,
  ShieldCheck,
  ShoppingBag,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Info,
} from "lucide-react";
import { toast } from "sonner";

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
  const router = useRouter();
  const { addItem } = useBasket();
  const productId = typeof params.id === "string" ? params.id : "";

  const fallbackProduct = FALLBACK_PRODUCTS.find((p) => p.id === productId) || null;
  const [product, setProduct] = useState<any>(fallbackProduct);
  const [loadingProduct, setLoadingProduct] = useState<boolean>(true);

  // Form State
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
        if (res.options?.sizes?.length) {
          setSelectedSize(res.options.sizes[0]);
        }
        if (res.options?.printMethods?.length) {
          setPrintMethod(res.options.printMethods[0]);
        }
        if (res.options?.placements?.length) {
          setPlacement(res.options.placements[0]);
        }
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);
  const [designNotes, setDesignNotes] = useState<string>("");

  // Event Type & Others Specification
  const [eventType, setEventType] = useState<string>(EVENT_OPTIONS[0]);
  const [eventTypeOther, setEventTypeOther] = useState<string>("");
  const [eventTypeOtherError, setEventTypeOtherError] = useState<string | null>(null);
  const otherInputRef = useRef<HTMLInputElement>(null);

  // Delivery Date
  const [targetDeliveryDate, setTargetDeliveryDate] = useState<string>("");

  // Logo upload state
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoKey, setLogoKey] = useState<string>("");
  const [logoUploading, setLogoUploading] = useState<boolean>(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  // Reference upload state
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [referenceKey, setReferenceKey] = useState<string>("");
  const [referenceUploading, setReferenceUploading] = useState<boolean>(false);

  // Gallery carousel state
  const [imageIndex, setImageIndex] = useState<number>(0);

  // Form errors
  const [formError, setFormError] = useState<string | null>(null);

  // Update selected color hex when color name changes
  useEffect(() => {
    if (product && product.options?.colors) {
      const match = product.options.colors.find((c: any) => c.name === selectedColor);
      if (match) setSelectedColorHex(match.hex);
    }
  }, [selectedColor, product]);

  // Handle Event Type changes (Focus if Others, clear if another option)
  const handleEventTypeChange = (val: string) => {
    setEventType(val);
    if (val === "Others") {
      setTimeout(() => {
        otherInputRef.current?.focus();
      }, 50);
    } else {
      setEventTypeOther("");
      setEventTypeOtherError(null);
    }
  };

  // Live price calculations
  const priceCalculation = product ? calculateTierPrice(product, quantity) : null;

  if (loadingProduct && !product) {
    return (
      <div className="container mx-auto px-4 py-20 text-center text-xs text-slate-400">
        Loading product...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="text-2xl font-bold text-slate-900">Product not found</h2>
        <p className="text-sm text-slate-500">The product you are looking for does not exist or has been retired.</p>
        <Link href="/products">
          <Button variant="outline" className="text-xs">
            Back to Products
          </Button>
        </Link>
      </div>
    );
  }

  // Handle Logo Upload to S3
  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setLogoError("File size exceeds 5 MB. Please select a smaller image.");
      return;
    }

    const validTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setLogoError("Invalid file type. Please upload a PNG, JPG, or WebP logo.");
      return;
    }

    setLogoError(null);
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setLogoUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", "logo");

      const res = await fetch("/api/uploads/cloudinary", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (res.ok && data.success && data.url) {
        setLogoKey(data.url);
        setLogoPreview(data.url);
        toast.success("Logo uploaded to Cloudinary!");
      } else {
        setLogoError(data.error || "Failed to upload logo.");
      }
    } catch {
      setLogoError("Failed to upload logo.");
    } finally {
      setLogoUploading(false);
    }
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setLogoKey("");
    setLogoError(null);
  };

  // Handle Reference Upload
  const handleReferenceChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setReferenceFile(file);
    setReferencePreview(URL.createObjectURL(file));
    setReferenceUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", "mockup");

      const res = await fetch("/api/uploads/cloudinary", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (res.ok && data.success && data.url) {
        setReferenceKey(data.url);
        setReferencePreview(data.url);
        toast.success("Mockup / reference uploaded!");
      } else {
        toast.error(data.error || "Failed to upload mockup.");
      }
    } catch {
      toast.error("Failed to upload mockup.");
    } finally {
      setReferenceUploading(false);
    }
  };

  const removeReference = () => {
    setReferenceFile(null);
    setReferencePreview(null);
    setReferenceKey("");
  };

  // Add to Quotation Basket Submit
  const handleAddToBasket = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setEventTypeOtherError(null);

    // Validate MOQ
    if (quantity < product.minQty) {
      setFormError(`Minimum order quantity for this item is ${product.minQty} pieces.`);
      return;
    }

    // Validate Others Event Specification
    if (eventType === "Others") {
      const trimmed = eventTypeOther.trim();
      if (!trimmed || trimmed.length < 3 || trimmed.length > 60) {
        setEventTypeOtherError("Please specify your event (between 3 and 60 characters).");
        otherInputRef.current?.focus();
        return;
      }
    }

    const unitPrice = priceCalculation?.unitPrice || product.basePrice;
    const subtotal = priceCalculation?.subtotal || unitPrice * quantity;

    addItem({
      productId: product.id,
      productName: product.name,
      quantity,
      color: selectedColor,
      size: product.options.sizes ? selectedSize : null,
      printMethod,
      placement,
      designNotes,
      logoKey: logoKey || undefined,
      logoUrl: logoPreview || undefined,
      referenceKey: referenceKey || undefined,
      referenceUrl: referencePreview || undefined,
      eventType,
      eventTypeOther: eventType === "Others" ? eventTypeOther.trim() : "",
      targetDeliveryDate,
      estimatedUnitPrice: unitPrice,
      estimatedSubtotal: subtotal,
    });

    toast.success(`${product.name} added to your Quotation Basket!`);
    router.push("/basket");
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
        <span className="text-slate-900 font-semibold">{product.name}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Column: Product Visual & Tier Matrix (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Main Illustration Preview */}
          {(() => {
            const customImages: string[] = Array.isArray((product as any).imageUrls)
              ? (product as any).imageUrls
              : [];
            const gallery =
              customImages.length > 0
                ? customImages
                : (PRODUCT_GALLERY_MAP[product.id] ?? []);
            const hasMultiple = gallery.length > 1;
            const handlePrev = () =>
              setImageIndex((prev) => (prev - 1 + gallery.length) % gallery.length);
            const handleNext = () =>
              setImageIndex((prev) => (prev + 1) % gallery.length);

            return (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-xs flex items-center justify-center aspect-square relative group">
                <ProductSvg
                  productId={product.id}
                  colorHex={selectedColorHex}
                  imageIndex={imageIndex}
                  imageUrls={customImages}
                  className="w-64 h-64 drop-shadow-md transition-all duration-300"
                />
                {product.badgeText && (
                  <Badge className="absolute top-4 left-4 bg-primary text-white text-xs px-2.5 py-0.5">
                    {product.badgeText}
                  </Badge>
                )}
                {hasMultiple && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Previous design"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-700 hover:text-slate-950 transition-all"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label="Next design"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-700 hover:text-slate-950 transition-all"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-slate-900/75 text-white text-[11px] font-medium px-2.5 py-1 rounded-full">
                      <span>
                        Design {imageIndex + 1} / {gallery.length}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {/* Price Tier Matrix */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                Wholesale Price Tiers (PHP)
              </h3>
              <span className="text-[11px] text-emerald-600 font-semibold">Bulk Discounts</span>
            </div>

            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 text-[11px]">
                    <TableHead className="font-bold">Quantity</TableHead>
                    <TableHead className="font-bold">Discount</TableHead>
                    <TableHead className="font-bold text-right">Unit Price</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(product.priceTiers || []).map((tier: any) => {
                    const isCurrentTier =
                      priceCalculation?.tier?.minQty === tier.minQty;
                    return (
                      <TableRow
                        key={tier.minQty}
                        className={`text-xs ${
                          isCurrentTier ? "bg-amber-50 font-bold text-amber-900" : ""
                        }`}
                      >
                        <TableCell className="py-2">{tier.minQty}+ pcs</TableCell>
                        <TableCell className="py-2">
                          {tier.discountPercent > 0 ? (
                            <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-800">
                              -{tier.discountPercent}% OFF
                            </Badge>
                          ) : (
                            <span className="text-slate-400">Base</span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 text-right font-extrabold text-slate-900">
                          ₱{tier.unitPrice}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <p className="text-[11px] text-slate-500">
              * Final pricing confirmed by sales admins upon review of artwork placement and setup.
            </p>
          </div>

          {/* Lead Time & Guarantees */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <div className="flex items-center gap-2 text-slate-700">
              <Clock className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Standard Production Lead Time: <strong>{product.leadTimeDays}</strong></span>
            </div>
            <div className="flex items-center gap-2 text-slate-700">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Free digital visual approval proof included prior to mass fabrication.</span>
            </div>
          </div>
        </div>

        {/* Right Column: Customization & Quotation Request Form (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          <div className="pb-6 border-b border-slate-200 mb-6">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              {product.category}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
              {product.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
              {product.description}
            </p>
          </div>

          <form onSubmit={handleAddToBasket} className="space-y-6">
            {formError && (
              <div className="p-3 text-xs bg-red-50 text-red-700 border border-red-200 rounded-md flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {/* 1. Quantity & Live Price Summary */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <Label htmlFor="quantity" className="text-xs font-bold text-slate-900">
                    Order Quantity (Minimum: {product.minQty} pcs) *
                  </Label>
                  <p className="text-[11px] text-slate-500">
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
                    className="text-center font-bold text-sm bg-white"
                    required
                  />
                </div>
              </div>

              {/* Live Price Estimation Display */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-500 block">Estimated Unit Price</span>
                  <span className="text-base font-extrabold text-slate-900">
                    {formatPHP(priceCalculation?.unitPrice || product.basePrice)} / pc
                  </span>
                  {priceCalculation?.discountPercent ? (
                    <span className="ml-2 text-[10px] text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.5 rounded">
                      {priceCalculation.discountPercent}% bulk savings
                    </span>
                  ) : null}
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-500 block">Estimated Subtotal</span>
                  <span className="text-xl font-black text-primary">
                    {formatPHP(priceCalculation?.subtotal || product.basePrice * quantity)}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Color Selection */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-900">
                Choose Color: <span className="text-primary font-semibold">{selectedColor}</span>
              </Label>
              <div className="flex flex-wrap gap-2.5">
                {(product.options?.colors || []).map((c: any) => (
                  <button
                    type="button"
                    key={c.name}
                    onClick={() => setSelectedColor(c.name)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                      selectedColor === c.name
                        ? "border-primary bg-primary/5 text-primary ring-2 ring-primary/20"
                        : "border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Size Selection (If Apparel) */}
            {product.options.sizes && (
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-900">
                  Select Size (Apparel) *
                </Label>
                <div className="flex flex-wrap gap-2">
                  {product.options.sizes.map((sz: string) => (
                    <button
                      type="button"
                      key={sz}
                      onClick={() => setSelectedSize(sz)}
                      className={`w-11 h-9 rounded-md border text-xs font-bold transition-all ${
                        selectedSize === sz
                          ? "border-primary bg-primary text-white"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Print Method & Placement */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="printMethod" className="text-xs font-bold text-slate-900">
                  Branding / Print Method *
                </Label>
                <Select value={printMethod} onValueChange={(val) => setPrintMethod(val)}>
                  <SelectTrigger id="printMethod" className="text-xs h-9">
                    <SelectValue placeholder="Select method" />
                  </SelectTrigger>
                  <SelectContent>
                    {(product.options?.printMethods || []).map((m: string) => (
                      <SelectItem key={m} value={m} className="text-xs">
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="placement" className="text-xs font-bold text-slate-900">
                  Print Placement *
                </Label>
                <Select value={placement} onValueChange={(val) => setPlacement(val)}>
                  <SelectTrigger id="placement" className="text-xs h-9">
                    <SelectValue placeholder="Select placement" />
                  </SelectTrigger>
                  <SelectContent>
                    {(product.options?.placements || []).map((plc: string) => (
                      <SelectItem key={plc} value={plc} className="text-xs">
                        {plc}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* 4. Logo & Reference Uploads (Neon Object Storage) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {/* Logo Upload */}
              <div className="space-y-1.5">
                <Label htmlFor="logoUpload" className="text-xs font-bold text-slate-900">
                  Company Logo (PNG / JPG / WebP up to 5 MB)
                </Label>
                {logoPreview ? (
                  <div className="p-3 border rounded-lg bg-slate-50 flex items-center justify-between">
                    <div className="flex items-center gap-2 truncate">
                      <img
                        src={logoPreview}
                        alt="Logo Preview"
                        className="w-10 h-10 object-contain rounded bg-white border p-0.5"
                      />
                      <div className="truncate">
                        <span className="text-xs font-medium text-slate-800 block truncate">
                          {logoFile?.name || "Logo uploaded"}
                        </span>
                        <span className="text-[10px] text-emerald-600 font-bold">
                          {logoUploading ? "Uploading..." : "✓ Ready"}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={removeLogo}
                      className="text-xs text-red-500 hover:text-red-700 h-8 px-2"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <label
                    htmlFor="logoUpload"
                    className="border-2 border-dashed border-slate-300 hover:border-primary rounded-lg p-3.5 flex flex-col items-center justify-center cursor-pointer transition-colors text-center bg-slate-50 hover:bg-primary/5"
                  >
                    <Upload className="w-5 h-5 text-slate-400 mb-1" />
                    <span className="text-xs font-semibold text-slate-700">Upload Logo</span>
                    <span className="text-[10px] text-slate-400">Max 5 MB</span>
                    <input
                      id="logoUpload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoChange}
                      className="hidden"
                    />
                  </label>
                )}
                {logoError && <p className="text-[11px] text-red-600 mt-1">{logoError}</p>}
              </div>

              {/* Reference Artwork Upload */}
              <div className="space-y-1.5">
                <Label htmlFor="refUpload" className="text-xs font-bold text-slate-900">
                  Design Reference / Peg (Optional)
                </Label>
                {referencePreview ? (
                  <div className="p-3 border rounded-lg bg-slate-50 flex items-center justify-between">
                    <div className="flex items-center gap-2 truncate">
                      <img
                        src={referencePreview}
                        alt="Reference Preview"
                        className="w-10 h-10 object-contain rounded bg-white border p-0.5"
                      />
                      <div className="truncate">
                        <span className="text-xs font-medium text-slate-800 block truncate">
                          {referenceFile?.name || "Reference attached"}
                        </span>
                        <span className="text-[10px] text-emerald-600 font-bold">
                          {referenceUploading ? "Uploading..." : "✓ Attached"}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={removeReference}
                      className="text-xs text-red-500 hover:text-red-700 h-8 px-2"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <label
                    htmlFor="refUpload"
                    className="border-2 border-dashed border-slate-300 hover:border-primary rounded-lg p-3.5 flex flex-col items-center justify-center cursor-pointer transition-colors text-center bg-slate-50 hover:bg-primary/5"
                  >
                    <Upload className="w-5 h-5 text-slate-400 mb-1" />
                    <span className="text-xs font-semibold text-slate-700">Upload Reference Image</span>
                    <span className="text-[10px] text-slate-400">Max 5 MB</span>
                    <input
                      id="refUpload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={handleReferenceChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* 5. Intended Corporate Event + Conditional "Others" Input */}
            <div className="space-y-3 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="eventType" className="text-xs font-bold text-slate-900">
                  Intended Corporate Event *
                </Label>
                <Select value={eventType} onValueChange={handleEventTypeChange}>
                  <SelectTrigger id="eventType" className="text-xs h-9">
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

              {/* Conditional text input for Others */}
              {eventType === "Others" && (
                <div className="space-y-1.5 p-3.5 bg-amber-50/70 border border-amber-200 rounded-lg animate-in fade-in-50">
                  <Label htmlFor="eventTypeOther" className="text-xs font-bold text-amber-900">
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
                    className="text-xs bg-white border-amber-300 focus-visible:ring-amber-500"
                    required
                  />
                  {eventTypeOtherError && (
                    <p className="text-[11px] text-red-600 font-medium mt-1">
                      {eventTypeOtherError}
                    </p>
                  )}
                  <p className="text-[10px] text-amber-700">
                    Specify event type between 3 and 60 characters so our team can provide tailored packaging recommendations.
                  </p>
                </div>
              )}
            </div>

            {/* 6. Target Delivery Date & Design Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="deliveryDate" className="text-xs font-bold text-slate-900">
                  Preferred Delivery Date
                </Label>
                <Input
                  id="deliveryDate"
                  type="date"
                  value={targetDeliveryDate}
                  onChange={(e) => setTargetDeliveryDate(e.target.value)}
                  className="text-xs h-9"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="designNotes" className="text-xs font-bold text-slate-900">
                  Design Notes / Placement Instructions
                </Label>
                <Textarea
                  id="designNotes"
                  placeholder="e.g. Centered logo on front, PMS 286 Blue color matching"
                  value={designNotes}
                  onChange={(e) => setDesignNotes(e.target.value)}
                  className="text-xs min-h-[60px]"
                />
              </div>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 text-sm shadow-md flex items-center justify-center gap-2"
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
