"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { Sparkles, RotateCcw, ArrowLeft, ArrowRight, Upload, X } from "lucide-react";
import { FALLBACK_PRODUCTS } from "@/lib/products";

const MOCKUP_PRODUCTS = [
  { key: "tshirt", name: "Cotton T-shirt", id: "prod-tshirt" },
  { key: "mug", name: "Ceramic Mug", id: "prod-mug" },
  { key: "umbrella", name: "Executive Umbrella", id: "prod-umbrella" },
  { key: "tumbler", name: "Matte Tumbler", id: "prod-tumbler" },
  { key: "totebag", name: "Canvas Tote Bag", id: "prod-totebag" },
  { key: "pins", name: "Enamel Lapel Pin", id: "prod-pins" },
  { key: "notebook", name: "Hardbound Notebook", id: "prod-notebook" },
];

export function MockupStudio() {
  const [selectedProductKey, setSelectedProductKey] = useState("tshirt");
  const [rotation, setRotation] = useState(0);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoSize, setLogoSize] = useState(60);
  const [selectedColor, setSelectedColor] = useState<string>("#1e3a8a");

  const currentProduct =
    FALLBACK_PRODUCTS.find((p) =>
      p.id.includes(selectedProductKey === "totebag" ? "totebag" : selectedProductKey)
    ) || FALLBACK_PRODUCTS[0];

  const colors = currentProduct?.options?.colors || [
    { name: "Navy Blue", hex: "#1e3a8a" },
    { name: "Jet Black", hex: "#111827" },
    { name: "Classic White", hex: "#ffffff" },
  ];

  useEffect(() => {
    if (colors.length > 0) {
      setSelectedColor(colors[0].hex);
    }
  }, [selectedProductKey]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const removeLogo = () => {
    setLogoPreview(null);
  };

  return (
    <div className="space-y-8">
      {/* Product Selector Buttons */}
      <div className="flex flex-wrap gap-2 pb-2 border-b">
        {MOCKUP_PRODUCTS.map((p) => (
          <button
            key={p.key}
            onClick={() => {
              setSelectedProductKey(p.key);
              setRotation(0);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              selectedProductKey === p.key
                ? "bg-primary text-white shadow-xs"
                : "bg-white text-slate-700 border hover:bg-slate-50"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* 3D Stage Canvas Area (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-8 shadow-xs flex flex-col items-center justify-center relative overflow-hidden min-h-[460px]">
          {/* Rotatable Visual Stage */}
          <div
            className="w-72 h-72 relative flex items-center justify-center transition-transform duration-300 select-none cursor-grab active:cursor-grabbing"
            style={{ transform: `rotateY(${rotation}deg)` }}
          >
            <ProductSvg
              productId={currentProduct.id}
              colorHex={selectedColor}
              className="w-full h-full drop-shadow-xl"
            />

            {/* Overlaid Logo imprint preview */}
            {logoPreview && (
              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{
                  transform: `translateY(${
                    selectedProductKey === "tshirt"
                      ? "-5%"
                      : selectedProductKey === "mug"
                      ? "5%"
                      : selectedProductKey === "totebag"
                      ? "10%"
                      : "0%"
                  })`,
                }}
              >
                <img
                  src={logoPreview}
                  alt="Placed Logo"
                  className="object-contain drop-shadow"
                  style={{
                    width: `${logoSize}px`,
                    height: `${logoSize}px`,
                  }}
                />
              </div>
            )}
          </div>

          {/* Rotation Controls */}
          <div className="mt-8 flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRotation((prev) => prev - 30)}
              className="text-xs h-8 px-3"
            >
              ⟲ Rotate Left
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRotation(0)}
              className="text-xs h-8 px-3 bg-white"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1" /> Reset View
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRotation((prev) => prev + 30)}
              className="text-xs h-8 px-3"
            >
              Rotate Right ⟳
            </Button>
          </div>
          <span className="text-[11px] text-slate-400 mt-2">
            Simulated 3D view: {rotation}°
          </span>
        </div>

        {/* Mockup Customization Controls (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs space-y-6">
          <div>
            <span className="text-xs font-bold text-amber-600 uppercase tracking-wider block">
              3D Mockup Studio
            </span>
            <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
              {currentProduct.name}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Select product colors and preview your uploaded logo in real-time.
            </p>
          </div>

          {/* Color Switcher */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-800">
              Product Color
            </Label>
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setSelectedColor(c.hex)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                    selectedColor === c.hex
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

          {/* Logo Upload */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-800">
              Upload Your Logo
            </Label>
            {logoPreview ? (
              <div className="p-3 border rounded-lg bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={logoPreview}
                    alt="Logo preview"
                    className="w-10 h-10 object-contain rounded bg-white border p-0.5"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-800 block">
                      Custom Logo Applied
                    </span>
                    <span className="text-[10px] text-emerald-600 font-bold">
                      ✓ Imprinted on model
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
              <label className="border-2 border-dashed border-slate-300 hover:border-primary rounded-lg p-4 flex flex-col items-center justify-center cursor-pointer transition-colors text-center bg-slate-50 hover:bg-primary/5">
                <Upload className="w-5 h-5 text-slate-400 mb-1" />
                <span className="text-xs font-semibold text-slate-700">Choose Logo File</span>
                <span className="text-[10px] text-slate-400">PNG, JPG, or WebP up to 5 MB</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Logo Size Slider */}
          {logoPreview && (
            <div className="space-y-1.5 pt-2 border-t">
              <div className="flex justify-between items-center text-xs">
                <Label className="font-bold text-slate-800">Imprint Size</Label>
                <span className="text-slate-500">{logoSize}px</span>
              </div>
              <input
                type="range"
                min="30"
                max="100"
                value={logoSize}
                onChange={(e) => setLogoSize(parseInt(e.target.value, 10))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          )}

          <div className="pt-4 border-t space-y-3">
            <p className="text-[11px] text-slate-400">
              * Print size, placement, and color rendering on the 3D model are approximate previews. Formal approval proofs are provided with your quotation.
            </p>
            <Link href={`/products/${currentProduct.id}`} className="w-full block">
              <Button className="w-full bg-primary hover:bg-primary/90 text-xs font-semibold h-10 flex items-center justify-center gap-2">
                Configure Specs & Request Quotation
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
