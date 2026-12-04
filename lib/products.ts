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
  {
    id: "prod-umbrella",
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225635/miximize/assets/umbrella_1.jpg"],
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
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225629/miximize/assets/notebook_1.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225629/miximize/assets/notebook_2.jpg"],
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
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225621/miximize/assets/insulated_drinkware_1.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225621/miximize/assets/insulated_drinkware_2.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225621/miximize/assets/insulated_drinkware_3.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225624/miximize/assets/insulated_drinkware_4.jpg"],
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
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225626/miximize/assets/mug_1.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225626/miximize/assets/mug_2.jpg"],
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
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225631/miximize/assets/shirt_1.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225632/miximize/assets/shirt_2.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225631/miximize/assets/shirt_3.jpg"],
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
    id: "prod-polo",
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225631/miximize/assets/shirt_4.jpg"],
    name: "Piqué Cotton Corporate Polo Shirt",
    category: "Apparel",
    categorySlug: "apparel",
    description: "Breathable combed cotton piqué knit (220 GSM) with structured rib-knit collar, 2-button placket, and reinforced side vents. Ideal for corporate uniforms, client-facing teams, trade shows, and company events.",
    basePrice: 320,
    minQty: 30,
    stock: 600,
    active: true,
    featured: true,
    leadTimeDays: "10-14 business days",
    badgeText: "Corporate Uniform",
    tags: ["corporate uniform", "team building", "company anniversary", "trade show", "conference", "onboarding"],
    priceTiers: [
      { minQty: 30, discountPercent: 0, unitPrice: 320 },
      { minQty: 100, discountPercent: 10, unitPrice: 288 },
      { minQty: 250, discountPercent: 18, unitPrice: 262 },
      { minQty: 500, discountPercent: 25, unitPrice: 240 },
    ],
    options: {
      colors: [
        { name: "Navy Blue", hex: "#1e3a8a" },
        { name: "Classic White", hex: "#ffffff" },
        { name: "Heather Gray", hex: "#9ca3af" },
        { name: "Pitch Black", hex: "#111827" },
        { name: "Forest Green", hex: "#166534" },
      ],
      printMethods: ["High-Thread Embroidery", "Direct to Film (DTF) Full Color", "Silkscreen High-Density"],
      placements: ["Left Chest Logo (Pocket Area)", "Sleeve Crest", "Upper Back Below Collar"],
      sizes: ["S", "M", "L", "XL", "XXL"],
    },
  },
  {
    id: "prod-totebag",
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225634/miximize/assets/tote_bag_1.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225633/miximize/assets/tote_bag_2.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225635/miximize/assets/totebag_3.jpg"],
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
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225624/miximize/assets/lanyard_1.jpg"],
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
    imageUrls: ["https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225629/miximize/assets/pin_1.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225629/miximize/assets/pin_3.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225629/miximize/assets/pin_4.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225630/miximize/assets/pin_5.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225630/miximize/assets/pin_6.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225630/miximize/assets/pin_7.jpg","https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225630/miximize/assets/pin_8.jpg"],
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
  {
    "id": "prod-envelope",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225621/miximize/assets/envelope_1.jpg"
    ],
    "name": "Custom Woven & Kraft Corporate Envelope",
    "category": "Stationery",
    "categorySlug": "stationery",
    "description": "Custom-branded corporate document and giveaway envelopes with crisp logo printing. Ideal for event kits, welcome packs, and executive correspondence.",
    "basePrice": 45,
    "minQty": 100,
    "stock": 1500,
    "active": true,
    "featured": false,
    "leadTimeDays": "5-7 business days",
    "badgeText": null,
    "tags": [
      "envelope",
      "stationery",
      "event",
      "corporate"
    ],
    "priceTiers": [
      {
        "minQty": 100,
        "unitPrice": 45,
        "discountPercent": 0
      },
      {
        "minQty": 300,
        "unitPrice": 38,
        "discountPercent": 16
      },
      {
        "minQty": 500,
        "unitPrice": 32,
        "discountPercent": 29
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Natural Kraft",
          "hex": "#d6b88d"
        },
        {
          "name": "Classic White",
          "hex": "#ffffff"
        },
        {
          "name": "Charcoal Black",
          "hex": "#1f2937"
        }
      ],
      "printMethods": [
        "Full-Color Offset Print",
        "Foil Stamping",
        "Silkscreen"
      ],
      "placements": [
        "Front Center",
        "Flap Logo"
      ],
      "sizes": [
        "A4",
        "A5",
        "DL"
      ]
    }
  },
  {
    "id": "prod-hygiene-kit",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225622/miximize/assets/hygiene_kit_1.jpg"
    ],
    "name": "Corporate Travel & Hygiene Kit",
    "category": "Wellness",
    "categorySlug": "wellness",
    "description": "Complete branded hygiene and wellness pouch set curated for employee onboarding, conferences, and client care packages.",
    "basePrice": 185,
    "minQty": 50,
    "stock": 400,
    "active": true,
    "featured": true,
    "leadTimeDays": "7-10 business days",
    "badgeText": "Popular Kit",
    "tags": [
      "hygiene",
      "wellness",
      "kit",
      "onboarding"
    ],
    "priceTiers": [
      {
        "minQty": 50,
        "unitPrice": 185,
        "discountPercent": 0
      },
      {
        "minQty": 150,
        "unitPrice": 160,
        "discountPercent": 14
      },
      {
        "minQty": 300,
        "unitPrice": 140,
        "discountPercent": 24
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Frosted Clear",
          "hex": "#e2e8f0"
        },
        {
          "name": "Midnight Navy",
          "hex": "#1e293b"
        },
        {
          "name": "Matte Black",
          "hex": "#111827"
        }
      ],
      "printMethods": [
        "UV Print",
        "Silkscreen",
        "Custom Sticker Seal"
      ],
      "placements": [
        "Pouch Front",
        "Bottle Labels"
      ],
      "sizes": null
    }
  },
  {
    "id": "prod-keychain",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225624/miximize/assets/keychain_1.jpg"
    ],
    "name": "Custom Molded & Metal Corporate Keychain",
    "category": "Accessories",
    "categorySlug": "accessories",
    "description": "Durable custom-shaped PVC, acrylic, or metal keychains with vibrant brand colors. Great for high-volume trade shows and brand recalls.",
    "basePrice": 55,
    "minQty": 100,
    "stock": 2000,
    "active": true,
    "featured": false,
    "leadTimeDays": "7-12 business days",
    "badgeText": null,
    "tags": [
      "keychain",
      "accessories",
      "giveaway",
      "bulk"
    ],
    "priceTiers": [
      {
        "minQty": 100,
        "unitPrice": 55,
        "discountPercent": 0
      },
      {
        "minQty": 300,
        "unitPrice": 46,
        "discountPercent": 16
      },
      {
        "minQty": 500,
        "unitPrice": 38,
        "discountPercent": 31
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Custom Pantone",
          "hex": "#ea580c"
        },
        {
          "name": "Brushed Silver",
          "hex": "#cbd5e1"
        },
        {
          "name": "Matte Black",
          "hex": "#18181b"
        }
      ],
      "printMethods": [
        "Soft PVC 2D/3D",
        "Laser Engraving",
        "UV Full Color"
      ],
      "placements": [
        "Front Face",
        "Back-to-Back"
      ],
      "sizes": null
    }
  },
  {
    "id": "prod-laptop-bag",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225624/miximize/assets/laptop_bag_1.jpg"
    ],
    "name": "Padded Executive Laptop Sleeve & Bag",
    "category": "Bags",
    "categorySlug": "bags",
    "description": "Sleek, water-resistant padded laptop bag with reinforced stitching, front accessory pocket, and custom embroidered or heat-pressed company logo.",
    "basePrice": 480,
    "minQty": 30,
    "stock": 250,
    "active": true,
    "featured": true,
    "leadTimeDays": "10-14 business days",
    "badgeText": "Executive",
    "tags": [
      "laptop",
      "bag",
      "sleeve",
      "onboarding"
    ],
    "priceTiers": [
      {
        "minQty": 30,
        "unitPrice": 480,
        "discountPercent": 0
      },
      {
        "minQty": 100,
        "unitPrice": 420,
        "discountPercent": 13
      },
      {
        "minQty": 250,
        "unitPrice": 375,
        "discountPercent": 22
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Charcoal Gray",
          "hex": "#374151"
        },
        {
          "name": "Jet Black",
          "hex": "#111827"
        },
        {
          "name": "Navy Blue",
          "hex": "#1e3a8a"
        }
      ],
      "printMethods": [
        "Embroidery",
        "DTF Heat Transfer",
        "Rubber Patch"
      ],
      "placements": [
        "Front Pocket Center",
        "Lower Right Corner"
      ],
      "sizes": [
        "14 inch",
        "15.6 inch"
      ]
    }
  },
  {
    "id": "prod-magnet",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225624/miximize/assets/magnet_1.jpg"
    ],
    "name": "Custom Die-Cut Fridge & Office Magnet",
    "category": "Accessories",
    "categorySlug": "accessories",
    "description": "Full-color laminated magnetic giveaways cut to your brand's custom silhouette. Perfect for calendars, promos, and event souvenirs.",
    "basePrice": 35,
    "minQty": 100,
    "stock": 3000,
    "active": true,
    "featured": false,
    "leadTimeDays": "5-7 business days",
    "badgeText": null,
    "tags": [
      "magnet",
      "souvenir",
      "promo",
      "bulk"
    ],
    "priceTiers": [
      {
        "minQty": 100,
        "unitPrice": 35,
        "discountPercent": 0
      },
      {
        "minQty": 300,
        "unitPrice": 28,
        "discountPercent": 20
      },
      {
        "minQty": 500,
        "unitPrice": 22,
        "discountPercent": 37
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Full CMYK Print",
          "hex": "#0284c7"
        }
      ],
      "printMethods": [
        "Glossy Laminated Print",
        "Matte Laminated Print"
      ],
      "placements": [
        "Full Bleed Front"
      ],
      "sizes": [
        "2x2 in",
        "3x3 in",
        "Custom Die-Cut"
      ]
    }
  },
  {
    "id": "prod-jewelry-box",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225626/miximize/assets/mini_jewelry_box_1.jpg"
    ],
    "name": "Mini Travel Jewelry & Keepsake Box",
    "category": "Accessories",
    "categorySlug": "accessories",
    "description": "Compact faux-leather zippered travel jewelry organizer with velvet-lined compartments and subtle debossed or foil-stamped branding.",
    "basePrice": 195,
    "minQty": 30,
    "stock": 300,
    "active": true,
    "featured": false,
    "leadTimeDays": "7-10 business days",
    "badgeText": null,
    "tags": [
      "jewelry box",
      "keepsake",
      "vip",
      "gift"
    ],
    "priceTiers": [
      {
        "minQty": 30,
        "unitPrice": 195,
        "discountPercent": 0
      },
      {
        "minQty": 100,
        "unitPrice": 170,
        "discountPercent": 13
      },
      {
        "minQty": 250,
        "unitPrice": 150,
        "discountPercent": 23
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Blush Pink",
          "hex": "#f472b6"
        },
        {
          "name": "Pearl White",
          "hex": "#f8fafc"
        },
        {
          "name": "Teal",
          "hex": "#0d9488"
        },
        {
          "name": "Midnight Black",
          "hex": "#18181b"
        }
      ],
      "printMethods": [
        "Gold/Silver Foil Stamp",
        "Blind Deboss",
        "UV Print"
      ],
      "placements": [
        "Top Lid Center"
      ],
      "sizes": null
    }
  },
  {
    "id": "prod-pouch",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225630/miximize/assets/pouch_1.jpg"
    ],
    "name": "Multi-Purpose Zippered Canvas & Woven Pouch",
    "category": "Bags",
    "categorySlug": "bags",
    "description": "Versatile zippered organizer pouch for cables, cosmetics, or event kits. Available with full-color print or woven label branding.",
    "basePrice": 95,
    "minQty": 50,
    "stock": 800,
    "active": true,
    "featured": false,
    "leadTimeDays": "7-10 business days",
    "badgeText": null,
    "tags": [
      "pouch",
      "bag",
      "organizer",
      "event"
    ],
    "priceTiers": [
      {
        "minQty": 50,
        "unitPrice": 95,
        "discountPercent": 0
      },
      {
        "minQty": 150,
        "unitPrice": 82,
        "discountPercent": 14
      },
      {
        "minQty": 300,
        "unitPrice": 70,
        "discountPercent": 26
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Natural Canvas",
          "hex": "#fef3c7"
        },
        {
          "name": "Jet Black",
          "hex": "#111827"
        },
        {
          "name": "Navy Blue",
          "hex": "#1e3a8a"
        }
      ],
      "printMethods": [
        "Silkscreen",
        "DTF Heat Transfer",
        "Sublimation"
      ],
      "placements": [
        "Front Center"
      ],
      "sizes": [
        "Small",
        "Medium"
      ]
    }
  },
  {
    "id": "prod-teddy-bear",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225631/miximize/assets/teddy_bear_1.jpg"
    ],
    "name": "Custom Branded Corporate Plush Teddy Bear",
    "category": "Corporate Gifts",
    "categorySlug": "corporate-gifts",
    "description": "Soft, huggable corporate mascot teddy bear wearing a custom-printed mini t-shirt or ribbon with your company logo.",
    "basePrice": 240,
    "minQty": 30,
    "stock": 200,
    "active": true,
    "featured": false,
    "leadTimeDays": "10-14 business days",
    "badgeText": null,
    "tags": [
      "teddy bear",
      "plush",
      "mascot",
      "gift"
    ],
    "priceTiers": [
      {
        "minQty": 30,
        "unitPrice": 240,
        "discountPercent": 0
      },
      {
        "minQty": 100,
        "unitPrice": 210,
        "discountPercent": 13
      },
      {
        "minQty": 250,
        "unitPrice": 185,
        "discountPercent": 23
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Classic Brown",
          "hex": "#92400e"
        },
        {
          "name": "Cream White",
          "hex": "#fef3c7"
        }
      ],
      "printMethods": [
        "Printed Mini Shirt",
        "Custom Satin Ribbon"
      ],
      "placements": [
        "Shirt Chest",
        "Ribbon Print"
      ],
      "sizes": [
        "8 inch",
        "10 inch"
      ]
    }
  },
  {
    "id": "prod-toiletry",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225633/miximize/assets/toiletry_1.jpg",
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225634/miximize/assets/toiletry_2.jpg",
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225633/miximize/assets/toiletry_3.jpg"
    ],
    "name": "Executive Travel Toiletry & Dopp Kit",
    "category": "Bags",
    "categorySlug": "bags",
    "description": "Spacious, water-resistant travel toiletry bag with wide-mouth zipper and side carry handle. Built for corporate retreats and executive travel.",
    "basePrice": 260,
    "minQty": 30,
    "stock": 350,
    "active": true,
    "featured": true,
    "leadTimeDays": "7-12 business days",
    "badgeText": "Travel Favorite",
    "tags": [
      "toiletry",
      "dopp kit",
      "travel",
      "bag"
    ],
    "priceTiers": [
      {
        "minQty": 30,
        "unitPrice": 260,
        "discountPercent": 0
      },
      {
        "minQty": 100,
        "unitPrice": 225,
        "discountPercent": 13
      },
      {
        "minQty": 250,
        "unitPrice": 195,
        "discountPercent": 25
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Charcoal Gray",
          "hex": "#374151"
        },
        {
          "name": "Midnight Navy",
          "hex": "#1e293b"
        },
        {
          "name": "Jet Black",
          "hex": "#111827"
        }
      ],
      "printMethods": [
        "Silkscreen",
        "Embroidery",
        "Leatherette Patch"
      ],
      "placements": [
        "Front Panel",
        "Top Flap"
      ],
      "sizes": null
    }
  },
  {
    "id": "prod-towel",
    "imageUrls": [
      "https://res.cloudinary.com/dfbw0rokq/image/upload/v1796225635/miximize/assets/towel_1.jpg"
    ],
    "name": "Microfiber & Cotton Corporate Sports Towel",
    "category": "Wellness",
    "categorySlug": "wellness",
    "description": "Quick-dry microfiber or plush cotton towel with crisp custom embroidery or sublimation print. Ideal for fun runs, gyms, and wellness campaigns.",
    "basePrice": 135,
    "minQty": 50,
    "stock": 600,
    "active": true,
    "featured": false,
    "leadTimeDays": "7-10 business days",
    "badgeText": null,
    "tags": [
      "towel",
      "sports",
      "wellness",
      "microfiber"
    ],
    "priceTiers": [
      {
        "minQty": 50,
        "unitPrice": 135,
        "discountPercent": 0
      },
      {
        "minQty": 150,
        "unitPrice": 115,
        "discountPercent": 15
      },
      {
        "minQty": 300,
        "unitPrice": 98,
        "discountPercent": 27
      }
    ],
    "options": {
      "colors": [
        {
          "name": "Arctic White",
          "hex": "#f8fafc"
        },
        {
          "name": "Royal Blue",
          "hex": "#2563eb"
        },
        {
          "name": "Charcoal Gray",
          "hex": "#374151"
        },
        {
          "name": "Forest Green",
          "hex": "#166534"
        }
      ],
      "printMethods": [
        "Embroidery",
        "Full Sublimation",
        "Silkscreen"
      ],
      "placements": [
        "Lower Corner",
        "Full Border"
      ],
      "sizes": [
        "Face Towel (30x60cm)",
        "Sports Towel (40x80cm)"
      ]
    }
  }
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
