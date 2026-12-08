const CLOUDINARY_BASE = "https://res.cloudinary.com/dfbw0rokq/image/upload";

/**
 * Square brand mark (M logo). Cloudinary resizes it on the fly, so the
 * 1.08 MB original is never sent to the browser.
 * Usage: brandMark(160) for the navbar/footer, brandMark(64, "png") for the favicon.
 */
export function brandMark(width = 160, format: "auto" | "png" = "auto") {
  return `${CLOUDINARY_BASE}/f_${format},q_auto,w_${width},h_${width},c_fill/miximize-logo.png`;
}

/**
 * 1200x630 link-preview image (Messenger, Facebook, Viber, etc.).
 * Logo is scaled to 420px tall and centered on a white canvas, so nothing gets cropped.
 */
export function ogImage() {
  return `${CLOUDINARY_BASE}/c_fit,h_420/c_pad,w_1200,h_630,b_white/f_jpg,q_auto/miximize-logo.png`;
}

/**
 * Cover photo resized by Cloudinary. Only used by the phone-sized <source> in the hero,
 * so desktop keeps loading BRAND_ASSETS.cover exactly as before.
 */
export function coverPhoto(width: number) {
  return `${CLOUDINARY_BASE}/f_auto,q_auto,w_${width}/cover_photo.png`;
}

export const BRAND_ASSETS = {
  logo: "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225626/miximize/assets/miximize.jpg",
  cover:
    "https://res.cloudinary.com/dfbw0rokq/image/upload/f_auto,q_auto/cover_photo.png",
  hero: "https://res.cloudinary.com/dfbw0rokq/image/upload/e_upscale/e_sharpen:60/q_auto:best,f_auto/v1796225626/miximize/assets/miximize_hero.jpg",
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

export const MAX_ORDER_QUANTITY = 10000;

/**
 * Calculates estimated unit price and subtotal using the product's base price.
 * Any bulk/volume discounts are applied manually by an admin upon review.
 */
export function calculateTierPrice(product: any, quantity: number) {
  const qty = Math.min(MAX_ORDER_QUANTITY, Math.max(1, Math.round(quantity || 1)));
  const unitPrice = Number(product.basePrice || 0);
  const subtotal = Math.round(unitPrice * qty);

  return {
    unitPrice,
    subtotal,
    discountPercent: 0,
    tier: null,
  };
}