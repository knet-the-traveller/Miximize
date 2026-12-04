import { CORE_PRODUCTS } from "./catalog/core-products";
import { CORPORATE_PRODUCTS } from "./catalog/corporate-products";
import { LIFESTYLE_PRODUCTS } from "./catalog/lifestyle-products";

export const BRAND_ASSETS = {
  logo: "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225626/miximize/assets/miximize.jpg",
  hero: "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225626/miximize/assets/miximize_hero.jpg",
  ads: [
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225618/miximize/assets/ad_1.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225618/miximize/assets/ad_3.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225618/miximize/assets/ad_4.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225618/miximize/assets/ad_5.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225619/miximize/assets/ad_6.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225619/miximize/assets/ad_8.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225619/miximize/assets/ad_9.jpg",
    "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225618/miximize/assets/ad_10.jpg",
  ],
};

export const PRODUCT_CATEGORIES = [
  { slug: "accessories", name: "Accessories" },
  { slug: "apparel", name: "Apparel" },
  { slug: "bags", name: "Bags" },
  { slug: "corporate-gifts", name: "Corporate Gifts" },
  { slug: "drinkware", name: "Drinkware" },
  { slug: "stationery", name: "Stationery" },
  { slug: "wellness", name: "Wellness" },
] as const;

export const FALLBACK_PRODUCTS = [
  ...CORE_PRODUCTS,
  ...CORPORATE_PRODUCTS,
  ...LIFESTYLE_PRODUCTS,
];

/**
 * Calculates unit price and subtotal for a given quantity based on tiered discounts.
 */
export function calculateTierPrice(product: any, quantity: number) {
  const qty = Math.max(1, quantity);
  const tiers = [...(product.priceTiers || [])].sort((a, b) => b.minQty - a.minQty);

  let activeTier = null;
  for (const tier of tiers) {
    if (qty >= tier.minQty) {
      activeTier = tier;
      break;
    }
  }

  const unitPrice = activeTier ? Number(activeTier.unitPrice) : Number(product.basePrice);
  const discountPercent = activeTier ? Number(activeTier.discountPercent || 0) : 0;
  const subtotal = Math.round(unitPrice * qty);

  return {
    unitPrice,
    subtotal,
    discountPercent,
    tier: activeTier,
  };
}

