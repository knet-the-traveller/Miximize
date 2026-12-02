import React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { getProductsAction } from "@/lib/actions/products";
import { BRAND_ASSETS } from "@/lib/products";
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Truck,
  Percent,
  CheckCircle,
  Clock,
  Layers,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const allProducts = await getProductsAction();
  const featured = (allProducts.filter((p) => p.featured).length > 0
    ? allProducts.filter((p) => p.featured)
    : allProducts
  )
    .slice(0, 4)
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.basePrice,
      minQty: p.minQty,
      badge: p.badgeText || "Featured",
      imageUrls: (p as any).imageUrls as string[] | undefined,
    }));

  return (
    <div className="flex flex-col min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-900 via-primary-900 to-slate-900 text-white py-20 lg:py-28">
        <div className="absolute inset-0 bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:24px_24px] opacity-10"></div>
        <div className="container mx-auto px-4 sm:px-6 relative z-10 text-center max-w-4xl">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
            Give more. <span className="text-amber-400">Brand better.</span>
          </h1>
          <p className="mt-6 text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Elevate your corporate gifting with premium customizable merchandise. Transparent tiered wholesale pricing, instant quotation basket, and real-time factory order tracking.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link href="/products">
              <Button size="lg" className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-8 shadow-lg shadow-amber-500/20">
                Explore Products
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
          </div>

          {/* Miximize Hero Banner */}
          <div className="mt-10 rounded-2xl overflow-hidden border border-slate-700/80 shadow-2xl bg-slate-950/60">
            <img
              src={BRAND_ASSETS.hero}
              alt="Miximize Marketing Corporate Giveaways"
              className="w-full h-auto object-cover"
            />
          </div>

          {/* Quick Metrics */}
          <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-slate-800/80 pt-8 text-left">
            <div>
              <p className="text-2xl font-black text-amber-400">100%</p>
              <p className="text-xs text-slate-400 mt-1">Grounded Pricing</p>
            </div>
            <div>
              <p className="text-2xl font-black text-white">30-100</p>
              <p className="text-xs text-slate-400 mt-1">Flexible Factory MOQs</p>
            </div>
            <div>
              <p className="text-2xl font-black text-white">Up to 35%</p>
              <p className="text-xs text-slate-400 mt-1">Bulk Volume Discounts</p>
            </div>
            <div>
              <p className="text-2xl font-black text-emerald-400">Nationwide</p>
              <p className="text-xs text-slate-400 mt-1">Fixed-Rate PH Shipping</p>
            </div>
          </div>
        </div>
      </section>

      {/* Promo & Past Projects Showcase */}
      <section className="py-16 bg-white border-t border-slate-100">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8">
            <div>
              <span className="text-xs font-bold text-amber-600 tracking-wider uppercase">
                Miximize Showcase
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
                Featured Campaigns &amp; Services
              </h2>
            </div>
            <Link
              href="/products"
              className="mt-4 sm:mt-0 text-sm font-semibold text-primary hover:text-primary/80 flex items-center gap-1"
            >
              Browse catalog <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {BRAND_ASSETS.ads.map((adUrl, idx) => (
              <div
                key={adUrl}
                className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shadow-sm hover:shadow-md transition-shadow"
              >
                <img
                  src={adUrl}
                  alt={`Miximize Marketing Promo ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="py-16 bg-slate-50">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10">
            <div>
              <span className="text-xs font-bold text-amber-600 tracking-wider uppercase">
                Curated Selection
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
                Featured Corporate Giveaways
              </h2>
            </div>
            <Link
              href="/products"
              className="mt-4 sm:mt-0 text-sm font-semibold text-primary hover:text-primary/80 flex items-center gap-1"
            >
              View all products <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all group flex flex-col"
              >
                <div className="relative aspect-square p-6 bg-slate-50 flex items-center justify-center">
                  <ProductSvg productId={item.id} imageUrls={item.imageUrls} className="w-44 h-44 drop-shadow-sm group-hover:scale-105 transition-transform" />
                  <span className="absolute top-3 right-3">
                    <Badge variant="secondary" className="text-[10px] font-semibold bg-white/90 shadow-xs">
                      {item.badge}
                    </Badge>
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      {item.category}
                    </span>
                    <h3 className="font-bold text-slate-900 text-sm mt-0.5 line-clamp-1">
                      {item.name}
                    </h3>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="text-xs text-slate-500">From</span>
                      <span className="text-lg font-extrabold text-slate-900">
                        ₱{item.price}
                      </span>
                      <span className="text-xs text-slate-500">/ pc</span>
                    </div>
                    <div className="mt-2 text-xs text-slate-500 flex items-center gap-2">
                      <span>MOQ: <strong>{item.minQty} pcs</strong></span>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <Link href={`/products/${item.id}`} className="w-full">
                      <Button variant="outline" className="w-full text-xs font-semibold hover:bg-primary hover:text-white transition-colors">
                        Customize & Quote
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-16 bg-white border-t border-slate-200">
        <div className="container mx-auto px-4 sm:px-6 max-w-5xl">
          <div className="text-center mb-12">
            <span className="text-xs font-bold text-amber-600 tracking-wider uppercase">
              Streamlined Procurement
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
              How Miximize Works
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-xl mx-auto">
              From inquiry to nationwide delivery in 4 clear steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="p-6 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg mb-4">
                1
              </div>
              <h3 className="font-bold text-sm text-slate-900 mb-1">Select & Customize</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Choose colors, print methods, placements, upload your logo, and add to your basket.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-lg mb-4">
                2
              </div>
              <h3 className="font-bold text-sm text-slate-900 mb-1">Receive Price Quote</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Our sales admins verify factory schedules and provide formal pricing within 1-2 business days.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg mb-4">
                3
              </div>
              <h3 className="font-bold text-sm text-slate-900 mb-1">Accept & Simulate Pay</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Accept quote to generate an official order, simulate Bank Transfer or GCash payment, and upload proof.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold text-lg mb-4">
                4
              </div>
              <h3 className="font-bold text-sm text-slate-900 mb-1">Track Production</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Follow your order across all 8 production stages from Quality Check to door-to-door delivery.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
