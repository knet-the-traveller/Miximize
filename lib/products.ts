export const FALLBACK_PRODUCTS = [
  {
    id: "prod-umbrella",
    name: "Automatic Executive Golf Umbrella",
    category: "Accessories",
    categorySlug: "accessories",
    description: "Premium 30-inch windproof golf umbrella with double canopy, fiberglass ribs, ergonomic rubberized handle, and 1-touch auto-open mechanism. Ideal for high-end corporate gifts, rainy season campaigns, and golf tourneys.",
    basePrice: 320,
    minQty: 30,
    stock: 350,
    active: true,
    featured: true,
    leadTimeDays: "10-14 business days",
    badgeText: "Best Seller",
    tags: ["client gift", "outdoor", "executive", "company anniversary", "holiday giveaway", "conference"],
    priceTiers: [
      { minQty: 30, discountPercent: 0, unitPrice: 320 },
      { minQty: 50, discountPercent: 8, unitPrice: 295 },
      { minQty: 100, discountPercent: 15, unitPrice: 272 },
      { minQty: 300, discountPercent: 22, unitPrice: 250 },
    ],
    options: {
      colors: [
        { name: "Navy Blue", hex: "#1e3a8a" },
        { name: "Jet Black", hex: "#111827" },
        { name: "Forest Green", hex: "#14532d" },
        { name: "Burgundy Red", hex: "#881337" },
      ],
      printMethods: ["Silkscreen Print", "Heat Transfer Full Color", "Reflective Vinyl"],
      placements: ["1 Panel (Center)", "2 Opposite Panels", "4 Panels Alternating"],
      sizes: null,
    },
  },
  {
    id: "prod-notebook",
    name: "Hardbound Eco Leatherette Notebook",
    category: "Stationery",
    categorySlug: "stationery",
    description: "A5 hardcover journal with 192 numbered ivory pages (80 GSM acid-free), magnetic buckle or elastic band, expandable back pocket, and ribbon bookmark. Debossed or foiled company logo for understated elegance.",
    basePrice: 180,
    minQty: 50,
    stock: 600,
    active: true,
    featured: true,
    leadTimeDays: "7-10 business days",
    badgeText: "Corporate Essential",
    tags: ["seminar", "conference", "onboarding", "company anniversary", "training", "client gift"],
    priceTiers: [
      { minQty: 50, discountPercent: 0, unitPrice: 180 },
      { minQty: 100, discountPercent: 10, unitPrice: 162 },
      { minQty: 250, discountPercent: 18, unitPrice: 147 },
      { minQty: 500, discountPercent: 25, unitPrice: 135 },
    ],
    options: {
      colors: [
        { name: "Charcoal Gray", hex: "#374151" },
        { name: "Caramel Tan", hex: "#b45309" },
        { name: "Midnight Navy", hex: "#1e293b" },
        { name: "Teal Blue", hex: "#0e7490" },
      ],
      printMethods: ["Blind Debossing", "Gold / Silver Foil Stamping", "UV Full Color Print"],
      placements: ["Center Front Cover", "Bottom Right Corner", "Full Cover Pattern"],
      sizes: null,
    },
  },
  {
    id: "prod-tumbler",
    name: "Insulated Stainless Steel Matte Tumbler (500ml)",
    category: "Drinkware",
    categorySlug: "drinkware",
    description: "Double-wall vacuum-insulated food grade 304 stainless steel flask. Keeps beverages ice cold for 24 hours or steaming hot for 12 hours. Sweat-free powder coat finish with leak-proof flip lid.",
    basePrice: 290,
    minQty: 30,
    stock: 420,
    active: true,
    featured: true,
    leadTimeDays: "7-12 business days",
    badgeText: "Eco-Friendly",
    tags: ["onboarding", "company anniversary", "client gift", "holiday giveaway", "wellness", "trade show"],
    priceTiers: [
      { minQty: 30, discountPercent: 0, unitPrice: 290 },
      { minQty: 50, discountPercent: 10, unitPrice: 261 },
      { minQty: 100, discountPercent: 17, unitPrice: 240 },
      { minQty: 300, discountPercent: 25, unitPrice: 218 },
    ],
    options: {
      colors: [
        { name: "Matte Black", hex: "#18181b" },
        { name: "Arctic White", hex: "#f8fafc" },
        { name: "Ocean Blue", hex: "#0284c7" },
        { name: "Olive Green", hex: "#3f6212" },
        { name: "Rose Gold", hex: "#be185d" },
      ],
      printMethods: ["Precision Laser Engraving", "UV Rotary Print (360°)", "Silkscreen Print"],
      placements: ["Vertical Side (Laser)", "Horizontal Middle", "Full Wrap 360°"],
      sizes: null,
    },
  },
  {
    id: "prod-mug",
    name: "Two-Tone Ceramic Coffee Mug (11oz)",
    category: "Drinkware",
    categorySlug: "drinkware",
    description: "Sturdy ceramic mug with colored interior and matching colored C-handle, contrasted with crisp white exterior. Microwave and dishwasher safe, printed with durable ceramic sublimation inks.",
    basePrice: 110,
    minQty: 50,
    stock: 500,
    active: true,
    featured: false,
    leadTimeDays: "5-8 business days",
    badgeText: "High Value",
    tags: ["seminar", "onboarding", "budget", "holiday giveaway", "office", "conference"],
    priceTiers: [
      { minQty: 50, discountPercent: 0, unitPrice: 110 },
      { minQty: 100, discountPercent: 12, unitPrice: 97 },
      { minQty: 250, discountPercent: 20, unitPrice: 88 },
      { minQty: 500, discountPercent: 28, unitPrice: 79 },
    ],
    options: {
      colors: [
        { name: "Royal Blue Interior", hex: "#2563eb" },
        { name: "Crimson Red Interior", hex: "#dc2626" },
        { name: "Bright Orange Interior", hex: "#ea580c" },
        { name: "Lime Green Interior", hex: "#65a30d" },
      ],
      printMethods: ["Full Color Sublimation", "1-Color Silkscreen", "Gold Rim Decal"],
      placements: ["Front Center", "Back Center", "Both Sides Wrap"],
      sizes: null,
    },
  },
  {
    id: "prod-tshirt",
    name: "Combed Cotton Crew-Neck Corporate T-Shirt",
    category: "Apparel",
    categorySlug: "apparel",
    description: "100% premium combed ring-spun cotton (200 GSM). Pre-shrunk, breathable, soft-hand feel with ribbed collar and double-stitched sleeves and hem. Designed for team building, company events, and daily wear.",
    basePrice: 220,
    minQty: 40,
    stock: 850,
    active: true,
    featured: true,
    leadTimeDays: "10-14 business days",
    badgeText: "Popular",
    tags: ["team building", "company anniversary", "seminar", "trade show", "sports", "onboarding"],
    priceTiers: [
      { minQty: 40, discountPercent: 0, unitPrice: 220 },
      { minQty: 100, discountPercent: 10, unitPrice: 198 },
      { minQty: 250, discountPercent: 18, unitPrice: 180 },
      { minQty: 500, discountPercent: 26, unitPrice: 163 },
    ],
    options: {
      colors: [
        { name: "Navy Blue", hex: "#1e3a8a" },
        { name: "Classic White", hex: "#ffffff" },
        { name: "Heather Gray", hex: "#9ca3af" },
        { name: "Pitch Black", hex: "#111827" },
        { name: "Forest Green", hex: "#166534" },
      ],
      printMethods: ["Silkscreen High-Density", "Direct to Film (DTF) Full Color", "High-Thread Embroidery"],
      placements: ["Left Chest Logo (Pocket Area)", "Center Chest Large", "Full Back Across Shoulders"],
      sizes: ["S", "M", "L", "XL", "XXL"],
    },
  },
  {
    id: "prod-totebag",
    name: "Heavy-Duty Canvas Gusseted Tote Bag",
    category: "Bags",
    categorySlug: "bags",
    description: "14oz 100% natural unbleached cotton canvas tote with 3-inch bottom and side gussets for high capacity. Reinforced 24-inch cross-stitched handles and inner zipper pocket for phones and keys.",
    basePrice: 140,
    minQty: 50,
    stock: 650,
    active: true,
    featured: true,
    leadTimeDays: "7-10 business days",
    badgeText: "Eco-Trend",
    tags: ["conference", "seminar", "trade show", "eco-friendly", "onboarding", "holiday giveaway"],
    priceTiers: [
      { minQty: 50, discountPercent: 0, unitPrice: 140 },
      { minQty: 100, discountPercent: 12, unitPrice: 123 },
      { minQty: 250, discountPercent: 20, unitPrice: 112 },
      { minQty: 500, discountPercent: 28, unitPrice: 100 },
    ],
    options: {
      colors: [
        { name: "Natural Ecru / Beige", hex: "#fef3c7" },
        { name: "Midnight Black", hex: "#1f2937" },
        { name: "Olive Drab", hex: "#3f4f34" },
        { name: "Navy Canvas", hex: "#1e293b" },
      ],
      printMethods: ["Silkscreen Multi-Color", "Heat Transfer Vinyl", "Embroidery Patch"],
      placements: ["Front Center (A4 Area)", "One Side Oversized", "Both Sides Printed"],
      sizes: null,
    },
  },
  {
    id: "prod-lanyard",
    name: "Satin Smooth Sublimation ID Lanyard (20mm)",
    category: "Accessories",
    categorySlug: "accessories",
    description: "Silky soft polyester ribbon with vibrant edge-to-edge sublimation printing on both sides. Comes complete with metal lobster clasp, side-release plastic safety buckle, and safety breakaway neck clip.",
    basePrice: 45,
    minQty: 100,
    stock: 2400,
    active: true,
    featured: false,
    leadTimeDays: "5-7 business days",
    badgeText: "High Volume",
    tags: ["conference", "seminar", "onboarding", "trade show", "school", "budget"],
    priceTiers: [
      { minQty: 100, discountPercent: 0, unitPrice: 45 },
      { minQty: 250, discountPercent: 15, unitPrice: 38 },
      { minQty: 500, discountPercent: 25, unitPrice: 33 },
      { minQty: 1000, discountPercent: 35, unitPrice: 29 },
    ],
    options: {
      colors: [
        { name: "Custom CMYK Full Print", hex: "#0284c7" },
        { name: "Navy Blue Tone", hex: "#1e3a8a" },
        { name: "Ruby Red Tone", hex: "#dc2626" },
        { name: "Bright Emerald", hex: "#059669" },
      ],
      printMethods: ["Full Color Dye Sublimation (Both Sides)", "Silkscreen Monocolor", "Woven Jacquard"],
      placements: ["Repeating Logo Pattern Along Strap", "Front Dual Crest with Solid Back"],
      sizes: null,
    },
  },
  {
    id: "prod-pins",
    name: "Enamel Die-Struck Metal Lapel Pin",
    category: "Accessories",
    categorySlug: "accessories",
    description: "Zinc alloy or brass custom molded lapel pins with polished soft or hard enamel color fill. Finished in high-luster gold, silver, or gunmetal plating with secure butterfly clutch or magnetic backing.",
    basePrice: 65,
    minQty: 100,
    stock: 1200,
    active: true,
    featured: false,
    leadTimeDays: "12-16 business days",
    badgeText: "Prestige",
    tags: ["company anniversary", "conference", "recognition", "client gift", "collectible", "trade show"],
    priceTiers: [
      { minQty: 100, discountPercent: 0, unitPrice: 65 },
      { minQty: 250, discountPercent: 15, unitPrice: 55 },
      { minQty: 500, discountPercent: 25, unitPrice: 48 },
      { minQty: 1000, discountPercent: 38, unitPrice: 40 },
    ],
    options: {
      colors: [
        { name: "Gold Plating Finish", hex: "#eab308" },
        { name: "Polished Nickel/Silver", hex: "#cbd5e1" },
        { name: "Antique Bronze", hex: "#78350f" },
        { name: "Gunmetal Black Plating", hex: "#334155" },
      ],
      printMethods: ["Soft Enamel with Epoxy Dome", "Hard Enamel (Cloisonné style)", "Die-Struck 3D Relief"],
      placements: ["Custom Contour Mold (Up to 1.25 inches)", "Circular Crest with Outer Border"],
      sizes: null,
    },
  },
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
