import React from "react";
import Link from "next/link";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { HeroSection } from "@/components/home/HeroSection";
import { CampaignShowcase } from "@/components/home/CampaignShowcase";
import { VerifiedReviewsSection } from "@/components/home/VerifiedReviewsSection";
import { getProductsAction } from "@/lib/actions/products";
import { getPublicVerifiedReviews } from "@/lib/reviews";
import { BRAND_ASSETS } from "@/lib/constants/catalog";
import { ArrowRight, Plus } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [allProducts, reviewsSummary] = await Promise.all([
    getProductsAction(),
    getPublicVerifiedReviews(6),
  ]);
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
    <div className="flex flex-col min-h-screen bg-white text-neutral-900">
      <HeroSection />

      {/* Editorial Tagline & Product Spotlight (Moved Below Hero) */}
      <section className="py-12 sm:py-16 bg-neutral-50">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="space-y-3">
              <h2 className="type-display text-neutral-900">
                Give More.
                <br />
                Brand Better.
              </h2>
            </div>

            {/* Floating Spotlight Card (Swiss Editorial Pattern) */}
            {heroSpotlight && (
              <div className="w-full sm:max-w-[270px] mx-auto md:mx-0 bg-white border border-neutral-200 p-4 relative group shrink-0">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <p className="type-eyebrow text-neutral-500">
                      {heroSpotlight.category}
                    </p>
                    <h3 className="type-h3 text-base text-neutral-900 break-words mt-0.5">
                      {heroSpotlight.name}
                    </h3>
                    <p className="type-price text-sm text-neutral-900 mt-1">
                      ₱{heroSpotlight.price}
                      <span className="type-meta font-normal text-neutral-500"> / pc</span>
                    </p>
                  </div>
                </div>
                <div className="aspect-[4/3] bg-white overflow-hidden">
                  <ProductSvg
                    productId={heroSpotlight.id}
                    imageUrls={heroSpotlight.imageUrls}
                    className="w-full h-full object-cover"
                  />
                </div>
                <Link
                  href={`/products/${heroSpotlight.id}`}
                  aria-label={`Customize ${heroSpotlight.name}`}
                  className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white border border-neutral-200 shadow-sm flex items-center justify-center text-neutral-900 hover:bg-neutral-900 hover:text-white transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Featured Corporate Giveaways */}
      <section className="py-12 sm:py-16 bg-white">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-10 pb-4 border-b border-neutral-200">
            <div>
              <h2 className="type-h2 text-neutral-900 mt-1">
                Featured Corporate Giveaways
              </h2>
            </div>
            <Link
              href="/products"
              className="mt-4 sm:mt-0 type-label text-neutral-900 hover:text-accent inline-flex items-center gap-1.5 transition-colors"
            >
              View all products <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((item) => (
              <div
                key={item.id}
                className="relative bg-white border border-neutral-200 hover:border-neutral-900 transition-colors group flex flex-col"
              >
                <div className="relative aspect-square bg-neutral-100 overflow-hidden">
                  <ProductSvg
                    productId={item.id}
                    imageUrls={item.imageUrls}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <span className="type-eyebrow text-neutral-500">
                    {item.category}
                  </span>
                  <h3 className="type-h3 text-neutral-900 mt-1 leading-snug break-words group-hover:text-accent transition-colors">
                    {item.name}
                  </h3>

                  {/* Spacer: keeps price, min. order and Customize on the same line in every card */}
                  <div className="flex-1" aria-hidden="true" />

                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="type-meta uppercase tracking-wider text-neutral-500">From</span>
                    <span className="type-price text-lg text-neutral-900">₱{item.price}</span>
                    <span className="type-meta text-neutral-500">/ pc</span>
                  </div>
                  <div className="mt-1.5 type-meta text-neutral-600">
                    Min. order: <strong className="text-neutral-900">{item.minQty} pcs</strong>
                  </div>

                  <div className="mt-4">
                    <Link
                      href={`/products/${item.id}`}
                      className="inline-flex items-center gap-1.5 type-label text-neutral-900 group-hover:text-accent transition-colors after:absolute after:inset-0 after:content-['']"
                    >
                      Customize
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Campaigns & Services */}
      <CampaignShowcase ads={BRAND_ASSETS.ads} />

      {/* How Miximize Marketing Works */}
      <section className="py-12 sm:py-16 bg-white">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="mb-12 pb-4 border-b border-neutral-200">
            <h2 className="type-h2 text-neutral-900 mt-1">
              How Miximize Marketing Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              {
                step: "1",
                title: "Select & Customize",
                desc: "Choose colors, print methods, placements, upload your logo, and add items to your basket.",
              },
              {
                step: "2",
                title: "Receive Price Quote",
                desc: "Our sales team verifies factory schedules and issues formal pricing within 1–2 business days.",
              },
              {
                step: "3",
                title: "Confirm & Pay",
                desc: "Accept your quote to generate an official order, pay via Bank Transfer or GCash, and upload proof.",
              },
              {
                step: "4",
                title: "Track Production",
                desc: "Follow your order across 8 production stages from Quality Check to door-to-door delivery.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-6 bg-white border border-neutral-200 flex flex-col justify-between"
              >
                <div>
                  <span className="type-h3 text-3xl sm:text-3xl text-accent block mb-4">
                    {item.step}
                  </span>
                  <h3 className="type-h3 text-neutral-900 mb-2">
                    {item.title}
                  </h3>
                  <p className="type-small text-neutral-600">{item.desc}</p>
                </div>
             
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Verified Customer Reviews */}
      <VerifiedReviewsSection summary={reviewsSummary} />
    </div>
  );
}