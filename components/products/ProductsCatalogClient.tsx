"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, Filter, X, SlidersHorizontal, Check, Plus } from "lucide-react";
import { PRODUCT_CATEGORIES } from "@/lib/constants/catalog";

const CATEGORIES = ["All", ...PRODUCT_CATEGORIES.map((c) => c.name)];

interface ProductsCatalogClientProps {
  initialProducts: any[];
}

export function ProductsCatalogClient({ initialProducts }: ProductsCatalogClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "All");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "500");
  const [inStockOnly, setInStockOnly] = useState(searchParams.get("inStock") === "true");
  const [sort, setSort] = useState(searchParams.get("sort") || "featured");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const lastQueryRef = useRef<string>(searchParams.toString());

  // Debounced URL sync, skipping initial no-op replacements
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (category && category !== "All") params.set("category", category);
    if (maxPrice && maxPrice !== "500") params.set("maxPrice", maxPrice);
    if (inStockOnly) params.set("inStock", "true");
    if (sort && sort !== "featured") params.set("sort", sort);

    const nextQuery = params.toString();
    if (nextQuery === lastQueryRef.current) return;

    const timer = setTimeout(() => {
      lastQueryRef.current = nextQuery;
      router.replace(`/products${nextQuery ? `?${nextQuery}` : ""}`, { scroll: false });
    }, 250);

    return () => clearTimeout(timer);
  }, [search, category, maxPrice, inStockOnly, sort, router]);

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setMaxPrice("500");
    setInStockOnly(false);
    setSort("featured");
  };

  const hasActiveFilters =
    Boolean(search) ||
    category !== "All" ||
    maxPrice !== "500" ||
    inStockOnly;

  const filteredProducts = useMemo(() => {
    let list = [...initialProducts];

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.tags || []).some((t: string) => t.toLowerCase().includes(q))
      );
    }

    if (category && category !== "All") {
      list = list.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }

    const parsedMax = Number(maxPrice);
    const priceLimit = parsedMax && parsedMax < 500 ? parsedMax : Infinity;
    list = list.filter((p) => p.basePrice <= priceLimit);

    if (inStockOnly) {
      list = list.filter((p) => p.stock > 0);
    }

    switch (sort) {
      case "price_asc":
        list.sort((a, b) => a.basePrice - b.basePrice);
        break;
      case "price_desc":
        list.sort((a, b) => b.basePrice - a.basePrice);
        break;
      case "name_asc":
        list.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "name_desc":
        list.sort((a, b) => b.name.localeCompare(a.name));
        break;
      default:
        list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    return list;
  }, [initialProducts, search, category, maxPrice, inStockOnly, sort]);

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb & Heading */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Link href="/" className="hover:text-primary transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="text-neutral-900 font-semibold">Products</span>
        </div>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Sidebar Filters (Desktop) */}
        <aside className="hidden lg:block space-y-6 bg-white p-6 border border-neutral-200 h-fit sticky top-20">
          <div className="flex items-center justify-between pb-3 border-b">
            <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-primary" />
              Filter Products
            </h2>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="text-[11px] font-semibold text-accent hover:text-neutral-900 flex items-center gap-1"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider block">
              Categories
            </span>
            <div className="space-y-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`w-full text-left px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${
                    category === cat
                      ? "bg-primary text-white font-semibold"
                      : "text-neutral-600 hover:bg-neutral-100"
                  }`}
                >
                  <span>{cat}</span>
                  {category === cat && <Check className="w-3 h-3" />}
                </button>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div className="space-y-2 pt-2 border-t">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
                Max Price
              </span>
            <span className="text-xs font-extrabold text-primary">
              {Number(maxPrice) >= 500 ? "₱500+" : `₱${maxPrice}`}
            </span>
            </div>
            <input
              type="range"
              min="50"
              max="500"
              step="10"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="w-full accent-primary cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>₱50</span>
              <span>₱500+</span>
            </div>
          </div>
        </aside>

        {/* Products Grid Area */}
        <div className="lg:col-span-3 space-y-6">
          {/* Top Control Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
              <Input
                placeholder="Search products, materials, tags..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 text-xs h-9"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2.5 text-neutral-400 hover:text-neutral-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Sort & Mobile Filter Toggle */}
            <div className="flex items-center justify-between w-full sm:w-auto gap-2 sm:gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="lg:hidden text-xs flex items-center gap-1.5 shrink-0"
              >
                <Filter className="w-3.5 h-3.5" />
                Filters
              </Button>

              <div className="flex items-center gap-2 min-w-0">
                <span className="hidden sm:inline text-xs text-muted-foreground whitespace-nowrap">
                  Sort by:
                </span>
                <Select value={sort} onValueChange={(val) => setSort(val)}>
                  <SelectTrigger className="w-[155px] sm:w-[170px] h-9 text-xs">
                    <SelectValue placeholder="Sort order" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="featured">Featured Picks</SelectItem>
                    <SelectItem value="price_asc">Price: Low to High</SelectItem>
                    <SelectItem value="price_desc">Price: High to Low</SelectItem>
                    <SelectItem value="name_asc">Name: A to Z</SelectItem>
                    <SelectItem value="name_desc">Name: Z to A</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Mobile Filters Panel */}
          {mobileFiltersOpen && (
            <div className="lg:hidden bg-white p-4 border border-neutral-200 space-y-5">
              <div className="flex items-center justify-between pb-2 border-b">
                <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-primary" />
                  Filter Products
                </h2>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                  className="text-neutral-500 hover:text-neutral-900 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider block">
                  Categories
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        category === cat
                          ? "bg-primary text-white font-semibold"
                          : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
                    Max Price
                  </span>
                  <span className="text-xs font-extrabold text-primary">
                    {Number(maxPrice) >= 500 ? "₱500+" : `₱${maxPrice}`}
                  </span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="500"
                  step="10"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full accent-primary cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>₱50</span>
                  <span>₱500+</span>
                </div>
              </div>
            </div>
          )}

          {/* Results count & Active filters badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
            <span>
              Showing <strong>{filteredProducts.length}</strong> products
            </span>
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-1.5">
                {category !== "All" && (
                  <Badge variant="secondary" className="text-[10px] gap-1">
                    {category}
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setCategory("All")} />
                  </Badge>
                )}
                {inStockOnly && (
                  <Badge variant="secondary" className="text-[10px] gap-1">
                    In Stock Only
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setInStockOnly(false)} />
                  </Badge>
                )}
                <button
                  onClick={clearFilters}
                  className="text-[11px] text-accent font-semibold hover:underline ml-1"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Product Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* 1st Card: Custom Product Not in List */}
            <div className="relative bg-neutral-50 border-2 border-dashed border-neutral-300 hover:border-neutral-900 focus-within:border-neutral-900 transition-colors group flex flex-col justify-between">
              <div>
                <div className="relative aspect-square bg-white border-b border-neutral-200 overflow-hidden flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-14 h-14 rounded-full border border-neutral-900 flex items-center justify-center mb-3 group-hover:bg-neutral-900 group-hover:text-white transition-colors">
                    <Plus className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">
                    Bespoke Request
                  </span>
                  <p className="font-serif text-xl text-neutral-900 mt-1">
                    Custom Item Not Listed?
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1.5 max-w-[200px] leading-relaxed">
                    Tell us the exact product you need and upload your logo or reference photos.
                  </p>
                </div>

                <div className="p-5 space-y-2">
                  <span className="text-[10px] font-semibold text-accent uppercase tracking-[0.16em]">
                    Custom Sourcing
                  </span>
                  <h3 className="font-serif text-lg font-semibold text-neutral-900 line-clamp-1 group-hover:text-accent transition-colors">
                    Custom Product (Not in List)
                  </h3>
                  <p className="text-xs text-neutral-500 line-clamp-2 leading-relaxed">
                    Describe any corporate giveaway (e.g. 1L insulated bottle, custom tech kit), choose quantity &amp; color, and request a tailored quote.
                  </p>

                  <div className="pt-2 flex items-baseline gap-1.5">
                    <span className="text-xs text-neutral-500">Pricing:</span>
                    <span className="text-sm font-extrabold text-neutral-900">For Admin Quote</span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-neutral-500 pt-1">
                    <span>
                      MOQ: <strong>1 pc</strong>
                    </span>
                    <span>•</span>
                    <span className="text-neutral-900 font-medium">Custom Specification</span>
                  </div>
                </div>
              </div>

              <div className="p-5 pt-0">
                <Link
                  href={
                    search.trim()
                      ? `/products/custom?name=${encodeURIComponent(search.trim())}`
                      : "/products/custom"
                  }
                  className="w-full block after:absolute after:inset-0 after:content-['']"
                >
                  <Button className="w-full bg-neutral-900 group-hover:bg-accent text-white text-xs font-semibold h-9">
                    Customize &amp; Request Quote
                  </Button>
                </Link>
              </div>
            </div>

            {filteredProducts.map((prod) => (
              <div
                key={prod.id}
                className="relative bg-white border border-neutral-200 hover:border-neutral-900 focus-within:border-neutral-900 transition-colors group flex flex-col justify-between"
              >
                <div>
                  {/* Illustration / Photo Preview */}
                  <div className="relative aspect-square bg-neutral-100 overflow-hidden">
                    <ProductSvg
                      productId={prod.id}
                      imageUrls={(prod as any).imageUrls}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Content */}
                  <div className="p-5 space-y-2">
                    <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-[0.16em]">
                      {prod.category}
                    </span>
                    <h3 className="font-serif text-lg font-semibold text-neutral-900 line-clamp-1 group-hover:text-accent transition-colors">
                      {prod.name}
                    </h3>
                    <p className="text-xs text-neutral-500 line-clamp-2 leading-relaxed">
                      {prod.description}
                    </p>

                    <div className="pt-2 flex items-baseline gap-1">
                      <span className="text-xs text-neutral-500">From</span>
                      <span className="text-lg font-black text-neutral-900">₱{prod.basePrice}</span>
                      <span className="text-xs text-neutral-500">/ pc</span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-neutral-500 pt-1">
                      <span>
                        MOQ: <strong>{prod.minQty} pcs</strong>
                      </span>
                      <span>•</span>
                      <span className="text-neutral-900 font-medium">Available for Custom Order</span>
                    </div>
                  </div>
                </div>

                <div className="p-5 pt-0">
                  <Link
                    href={`/products/${prod.id}`}
                    className="w-full block after:absolute after:inset-0 after:content-['']"
                  >
                    <Button className="w-full bg-neutral-900 group-hover:bg-accent text-white text-xs font-semibold h-9">
                      Customize &amp; Request Quote
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {filteredProducts.length === 0 && (
            <div className="bg-white rounded-xl border border-neutral-200 p-8 text-center space-y-3">
              <div>
                <h3 className="font-bold text-sm text-neutral-900">
                  No catalog products match your filters
                </h3>
                <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
                  You can use the <strong>Custom Product (Not in List)</strong> card above to request any item, or clear your filters to browse the full catalog.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button onClick={clearFilters} variant="outline" size="sm" className="text-xs">
                  Clear all filters
                </Button>
                <Link
                  href={
                    search.trim()
                      ? `/products/custom?name=${encodeURIComponent(search.trim())}`
                      : "/products/custom"
                  }
                >
                  <Button size="sm" className="text-xs bg-neutral-900 hover:bg-accent text-white">
                    Request Custom Product
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
