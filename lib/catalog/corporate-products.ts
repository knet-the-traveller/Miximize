export const CORPORATE_PRODUCTS = [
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
];
