import React from "react";
import Link from "next/link";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { getProductsAction } from "@/lib/actions/products";
import { BRAND_ASSETS } from "@/lib/products";
import { ArrowRight, Plus, CheckCircle } from "lucide-react";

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

  const heroSpotlight = featured[0] || null;

  return (
    <div className="flex flex-col min-h-screen bg-[#FAF7F2] text-[#1C1917]">
      {/* Swiss Architectural Hero */}
      <section className="relative border-b border-[#E2DBD0] bg-gradient-to-br from-[#F3ECE0] via-[#FAF7F2] to-[#E9DEC9]">
        <div className="container mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Column: Editorial Display Headline + Floating Product Spotlight */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-10">
              <div>
                <span className="inline-block text-[11px] uppercase tracking-[0.22em] text-[#C84B09] font-semibold mb-4">
                  Miximize Corporate Giveaways
                </span>
                <h1 className="font-serif text-5xl sm:text-6xl lg:text-[4.5rem] font-normal leading-[1.03] tracking-[-0.02em] text-[#1C1917]">
                  Give More.
                  <br />
                  Brand Better.
                </h1>
              </div>

              {/* Floating Spotlight Card (Swiss Editorial Pattern) */}
              {heroSpotlight && (
                <div className="max-w-[270px] bg-white border border-[#E2DBD0] p-4 relative group">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#78716C]">
                        {heroSpotlight.category}
                      </p>
                      <h3 className="text-xs font-semibold text-[#1C1917] line-clamp-1 mt-0.5">
                        {heroSpotlight.name}
                      </h3>
                      <p className="text-sm font-bold text-[#1C1917] mt-1">
                        ₱{heroSpotlight.price}
                        <span className="text-[11px] font-normal text-[#78716C]"> / pc</span>
                      </p>
                    </div>
                  </div>
                  <div className="aspect-[4/3] bg-[#FAF7F2] border border-[#EFE9DF] flex items-center justify-center p-3 overflow-hidden">
                    <ProductSvg
                      productId={heroSpotlight.id}
                      imageUrls={heroSpotlight.imageUrls}
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <Link
                    href={`/products/${heroSpotlight.id}`}
                    aria-label={`Customize ${heroSpotlight.name}`}
                    className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white border border-[#E2DBD0] shadow-sm flex items-center justify-center text-[#1C1917] hover:bg-[#1C1917] hover:text-white transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>

            {/* Right Column: Hero Visual + Editorial Copy + Rectangular CTAs */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
              <div className="relative border border-[#D8CEBE] bg-white p-2">
                <img
                  src={BRAND_ASSETS.hero}
                  alt="Miximize Marketing Corporate Giveaways"
                  className="w-full h-auto object-cover"
                />
                <div className="hidden sm:flex items-center gap-2.5 bg-[#1C1917] text-[#FAF7F2] px-3.5 py-2 absolute -bottom-4 right-4 border border-[#3A3532]">
                  <span className="text-sm font-serif font-semibold">500+</span>
                  <span className="text-[10px] uppercase tracking-[0.16em] text-[#D6D0C4]">
                    Corporate Orders
                  </span>
                </div>
              </div>

              <div className="pt-2 space-y-5">
                <p className="text-sm text-[#44403C] leading-relaxed max-w-lg">
                  Precision-crafted corporate merchandise with transparent tiered wholesale pricing, instant quotation baskets, and live production tracking from mockup to delivery.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    href="/products"
                    className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-[#1C1917] hover:bg-[#292524] text-[#FAF7F2] text-xs uppercase tracking-[0.16em] font-semibold transition-colors"
                  >
                    Start Your Quote
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <a
                    href="#campaigns"
                    className="inline-flex items-center justify-center px-7 py-3.5 bg-white hover:bg-[#F2ECE1] text-[#1C1917] border border-[#D6C9B6] text-xs uppercase tracking-[0.16em] font-semibold transition-colors"
                  >
                    View Campaigns
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Metrics Strip */}
      <section className="border-b border-[#E2DBD0] bg-white">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2DBD0]">
            <div className="py-6 md:px-6 first:pl-0">
              <p className="font-serif text-3xl font-semibold text-[#1C1917]">18+</p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#78716C] mt-1">
                Curated Product Lines
              </p>
            </div>
            <div className="py-6 md:px-6">
              <p className="font-serif text-3xl font-semibold text-[#1C1917]">30–100</p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#78716C] mt-1">
                Flexible Factory MOQs
              </p>
            </div>
            <div className="py-6 md:px-6">
              <p className="font-serif text-3xl font-semibold text-[#C84B09]">Up to 35%</p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#78716C] mt-1">
                Bulk Volume Discounts
              </p>
            </div>
            <div className="py-6 md:px-6">
              <p className="font-serif text-3xl font-semibold text-[#1C1917]">Nationwide</p>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#78716C] mt-1">
                Fixed-Rate PH Shipping
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Corporate Giveaways */}
      <section className="py-16 bg-[#FAF7F2]">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 pb-4 border-b border-[#E2DBD0]">
            <div>
              <span className="text-[11px] font-semibold text-[#C84B09] tracking-[0.2em] uppercase">
                Curated Selection
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#1C1917] tracking-tight mt-1">
                Featured Corporate Giveaways
              </h2>
            </div>
            <Link
              href="/products"
              className="mt-4 sm:mt-0 text-xs uppercase tracking-[0.14em] font-semibold text-[#1C1917] hover:text-[#C84B09] inline-flex items-center gap-1.5 transition-colors"
            >
              View all products <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-[#E2DBD0] hover:border-[#1C1917] transition-colors group flex flex-col"
              >
                <div className="relative aspect-square p-5 bg-[#F5F0E7] flex items-center justify-center overflow-hidden">
                  <ProductSvg
                    productId={item.id}
                    imageUrls={item.imageUrls}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 bg-white border border-[#E2DBD0] text-[10px] uppercase tracking-[0.14em] font-semibold text-[#1C1917]">
                    {item.badge}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-semibold text-[#78716C] uppercase tracking-[0.16em]">
                      {item.category}
                    </span>
                    <h3 className="font-serif text-lg font-semibold text-[#1C1917] mt-1 line-clamp-1">
                      {item.name}
                    </h3>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="text-[11px] uppercase tracking-wider text-[#78716C]">From</span>
                      <span className="text-lg font-bold text-[#1C1917]">₱{item.price}</span>
                      <span className="text-xs text-[#78716C]">/ pc</span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-[#57534E]">
                      MOQ: <strong className="text-[#1C1917]">{item.minQty} pcs</strong>
                    </div>
                  </div>
                  <div className="mt-5 pt-4 border-t border-[#EFE9DF]">
                    <Link
                      href={`/products/${item.id}`}
                      className="w-full inline-flex items-center justify-center py-2.5 px-4 border border-[#1C1917] text-[11px] uppercase tracking-[0.14em] font-semibold text-[#1C1917] hover:bg-[#1C1917] hover:text-[#FAF7F2] transition-colors"
                    >
                      Customize &amp; Quote
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Campaigns & Services */}
      <section id="campaigns" className="py-16 bg-white border-y border-[#E2DBD0]">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 pb-4 border-b border-[#E2DBD0]">
            <div>
              <span className="text-[11px] font-semibold text-[#C84B09] tracking-[0.2em] uppercase">
                Miximize Showcase
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#1C1917] tracking-tight mt-1">
                Featured Campaigns &amp; Services
              </h2>
            </div>
            <Link
              href="/products"
              className="mt-4 sm:mt-0 text-xs uppercase tracking-[0.14em] font-semibold text-[#1C1917] hover:text-[#C84B09] inline-flex items-center gap-1.5 transition-colors"
            >
              Browse catalog <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {BRAND_ASSETS.ads.map((adUrl, idx) => (
              <div
                key={adUrl}
                className="group relative aspect-square overflow-hidden border border-[#E2DBD0] bg-[#FAF7F2]"
              >
                <img
                  src={adUrl}
                  alt={`Miximize Marketing Campaign ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How Miximize Works */}
      <section className="py-16 bg-[#FAF7F2]">
        <div className="container mx-auto px-4 sm:px-6 max-w-6xl">
          <div className="mb-12 pb-4 border-b border-[#E2DBD0]">
            <span className="text-[11px] font-semibold text-[#C84B09] tracking-[0.2em] uppercase">
              Streamlined Procurement
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#1C1917] tracking-tight mt-1">
              How Miximize Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              {
                step: "01",
                title: "Select & Customize",
                desc: "Choose colors, print methods, placements, upload your logo, and add items to your basket.",
              },
              {
                step: "02",
                title: "Receive Price Quote",
                desc: "Our sales team verifies factory schedules and issues formal pricing within 1–2 business days.",
              },
              {
                step: "03",
                title: "Confirm & Pay",
                desc: "Accept your quote to generate an official order, pay via Bank Transfer or GCash, and upload proof.",
              },
              {
                step: "04",
                title: "Track Production",
                desc: "Follow your order across 8 production stages from Quality Check to door-to-door delivery.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-6 bg-white border border-[#E2DBD0] flex flex-col justify-between"
              >
                <div>
                  <span className="font-serif text-3xl font-semibold text-[#C84B09] block mb-4">
                    {item.step}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-[#1C1917] mb-2">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#57534E] leading-relaxed">{item.desc}</p>
                </div>
                <div className="mt-6 pt-3 border-t border-[#F2ECE1] flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[#78716C]">
                  <CheckCircle className="w-3 h-3 text-[#C84B09]" />
                  <span>Verified Workflow</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
