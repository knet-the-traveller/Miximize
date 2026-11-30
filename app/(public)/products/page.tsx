"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Filter, X, SlidersHorizontal, ArrowUpDown, Check, Sparkles } from "lucide-react";
import { FALLBACK_PRODUCTS } from "@/lib/products";

const CATEGORIES = ["All", "Accessories", "Stationery", "Drinkware", "Apparel", "Bags"];

const EVENT_TAGS = [
  "seminar",
  "conference",
  "onboarding",
  "company anniversary",
  "client gift",
  "trade show",
  "team building",
  "holiday giveaway",
];

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Filter states initialized from URL params if present
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "All");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") || "500");
  const [inStockOnly, setInStockOnly] = useState(searchParams.get("inStock") === "true");
  const [selectedTag, setSelectedTag] = useState(searchParams.get("tag") || "");
  const [sort, setSort] = useState(searchParams.get("sort") || "featured");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync state to URL searchParams
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (category && category !== "All") params.set("category", category);
    if (maxPrice && maxPrice !== "500") params.set("maxPrice", maxPrice);
    if (inStockOnly) params.set("inStock", "true");
    if (selectedTag) params.set("tag", selectedTag);
    if (sort && sort !== "featured") params.set("sort", sort);

    const query = params.toString();
    router.replace(`/products${query ? `?${query}` : ""}`, { scroll: false });
  }, [search, category, maxPrice, inStockOnly, selectedTag, sort, router]);

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setMaxPrice("500");
    setInStockOnly(false);
    setSelectedTag("");
    setSort("featured");
  };

  const hasActiveFilters =
    Boolean(search) ||
    category !== "All" ||
    maxPrice !== "500" ||
    inStockOnly ||
    Boolean(selectedTag);

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    let list = [...FALLBACK_PRODUCTS];

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (category && category !== "All") {
      list = list.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }

    const priceLimit = Number(maxPrice) || Infinity;
    list = list.filter((p) => p.basePrice <= priceLimit);

    if (inStockOnly) {
      list = list.filter((p) => p.stock > 0);
    }

    if (selectedTag) {
      const t = selectedTag.toLowerCase();
      list = list.filter((p) => p.tags.some((tag) => tag.toLowerCase() === t));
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
  }, [search, category, maxPrice, inStockOnly, selectedTag, sort]);

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb & Heading */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Link href="/" className="hover:text-primary transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="text-slate-900 font-semibold">Products</span>
        </div>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Corporate Giveaway Products
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Browse customizable corporate giveaways with verified factory tiered pricing, minimum order quantities, and instant quotation basket.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start md:self-auto">
            <Link href="/mockups">
              <Button variant="outline" size="sm" className="text-xs flex items-center gap-1.5 border-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Launch 3D Studio
              </Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Sidebar Filters (Desktop) */}
        <aside className="hidden lg:block space-y-6 bg-white p-6 rounded-xl border border-slate-200 shadow-xs h-fit sticky top-20">
          <div className="flex items-center justify-between pb-3 border-b">
            <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-primary" />
              Filter Products
            </h2>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="text-[11px] font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Categories */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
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
                      : "text-slate-600 hover:bg-slate-100"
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
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Max Price
              </span>
              <span className="text-xs font-extrabold text-primary">₱{maxPrice}</span>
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

          {/* Availability */}
          <div className="space-y-2 pt-2 border-t">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
              Stock Availability
            </span>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4"
              />
              <span>In stock items only</span>
            </label>
          </div>

          {/* Event Tags */}
          <div className="space-y-2 pt-2 border-t">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
              Suitable Events
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EVENT_TAGS.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(selectedTag === tag ? "" : tag)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                    selectedTag === tag
                      ? "bg-amber-500 text-white border-amber-500"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Products Grid Area */}
        <div className="lg:col-span-3 space-y-6">
          {/* Top Control Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                placeholder="Search products, materials, tags..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 text-xs h-9"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Sort & Mobile Filter Toggle */}
            <div className="flex items-center justify-between w-full sm:w-auto gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
                className="lg:hidden text-xs flex items-center gap-1.5"
              >
                <Filter className="w-3.5 h-3.5" />
                Filters
              </Button>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground whitespace-nowrap">Sort by:</span>
                <Select value={sort} onValueChange={(val) => setSort(val)}>
                  <SelectTrigger className="w-[170px] h-9 text-xs">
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

          {/* Results count & Active filters badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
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
                {selectedTag && (
                  <Badge variant="secondary" className="text-[10px] gap-1">
                    #{selectedTag}
                    <X className="w-3 h-3 cursor-pointer" onClick={() => setSelectedTag("")} />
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
                  className="text-[11px] text-amber-600 font-semibold hover:underline ml-1"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Product Cards Grid */}
          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all group flex flex-col justify-between"
                >
                  <div>
                    {/* Illustration Preview */}
                    <div className="relative aspect-square p-6 bg-slate-50 flex items-center justify-center">
                      <ProductSvg
                        productId={prod.id}
                        className="w-44 h-44 drop-shadow-sm group-hover:scale-105 transition-transform"
                      />
                      {prod.badgeText && (
                        <span className="absolute top-3 right-3">
                          <Badge variant="secondary" className="text-[10px] font-semibold bg-white/90 shadow-xs">
                            {prod.badgeText}
                          </Badge>
                        </span>
                      )}
                    </div>

                    {/* Content */}
                    <div className="p-5 space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {prod.category}
                      </span>
                      <h3 className="font-bold text-slate-900 text-sm line-clamp-1 group-hover:text-primary transition-colors">
                        {prod.name}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        {prod.description}
                      </p>

                      <div className="pt-2 flex items-baseline gap-1">
                        <span className="text-xs text-slate-500">From</span>
                        <span className="text-lg font-black text-slate-900">₱{prod.basePrice}</span>
                        <span className="text-xs text-slate-500">/ pc</span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1">
                        <span>MOQ: <strong>{prod.minQty} pcs</strong></span>
                        <span>•</span>
                        <span className={prod.stock > 0 ? "text-emerald-600 font-medium" : "text-red-500"}>
                          {prod.stock > 100 ? "In Stock" : prod.stock > 0 ? "Low Stock" : "Out of Stock"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 pt-0">
                    <Link href={`/products/${prod.id}`} className="w-full block">
                      <Button className="w-full bg-primary hover:bg-primary/90 text-xs font-semibold h-9">
                        Customize & Request Quote
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Empty State */
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto text-xl font-bold">
                🔍
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">No products match your filters</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Try adjusting your search query, price limit, or clear active tags to view available giveaway items.
                </p>
              </div>
              <Button onClick={clearFilters} variant="outline" size="sm" className="text-xs">
                Clear all filters
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="container mx-auto px-4 py-20 text-center text-xs text-slate-400">Loading products...</div>}>
      <ProductsContent />
    </Suspense>
  );
}
