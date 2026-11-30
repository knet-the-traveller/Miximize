/**
 * Miximize - Seed Data
 * Contains initial seed products, FAQs, shipping rates, and demo accounts.
 */

export const SEED_DATA = {
  users: [
    {
      id: "usr-admin-01",
      email: "admin@miximize.com",
      passwordHash: "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9", // Admin123!
      role: "admin",
      fullName: "Miximize Administrator",
      company: "Miximize Corporate Supplies",
      phone: "+63 917 123 4567",
      createdAt: "2026-01-01T08:00:00.000Z",
      address: {
        street: "123 Ayala Avenue, Makati Central Business District",
        city: "Makati City",
        region: "Metro Manila",
        postalCode: "1226"
      }
    },
    {
      id: "usr-customer-01",
      email: "customer@miximize.com",
      passwordHash: "46d0a7a01d67f130b92d6e3c544ac68b1a8d0e74f07e59fd5ec4e22a45fb2e38", // Customer123!
      role: "customer",
      fullName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      phone: "+63 928 987 6543",
      createdAt: "2026-01-10T10:30:00.000Z",
      address: {
        street: "Unit 1402, High Street South Corporate Plaza",
        city: "Taguig City (BGC)",
        region: "Metro Manila",
        postalCode: "1634"
      }
    }
  ],

  shippingRates: [
    { id: "reg-mm", region: "Metro Manila", rate: 150, eta: "2-3 business days" },
    { id: "reg-luzon", region: "Luzon (Provincial)", rate: 250, eta: "4-6 business days" },
    { id: "reg-visayas", region: "Visayas", rate: 350, eta: "6-8 business days" },
    { id: "reg-mindanao", region: "Mindanao", rate: 400, eta: "7-10 business days" }
  ],

  products: [
    {
      id: "prod-umbrella",
      name: "Automatic Executive Golf Umbrella",
      category: "Accessories",
      description: "Premium 30-inch windproof golf umbrella with double canopy, fiberglass ribs, ergonomic rubberized handle, and 1-touch auto-open mechanism. Ideal for high-end corporate gifts, rainy season campaigns, and golf tourneys.",
      basePrice: 320,
      minQty: 30,
      stock: 350,
      active: true,
      featured: true,
      leadTimeDays: "10-14 business days",
      tags: ["client gift", "outdoor", "executive", "company anniversary", "holiday giveaway", "conference"],
      priceTiers: [
        { minQty: 30, discountPercent: 0, unitPrice: 320 },
        { minQty: 50, discountPercent: 8, unitPrice: 295 },
        { minQty: 100, discountPercent: 15, unitPrice: 272 },
        { minQty: 300, discountPercent: 22, unitPrice: 250 }
      ],
      customizationOptions: {
        colors: [
          { name: "Navy Blue", hex: "#1e3a8a" },
          { name: "Jet Black", hex: "#111827" },
          { name: "Forest Green", hex: "#14532d" },
          { name: "Burgundy Red", hex: "#881337" }
        ],
        printMethods: ["Silkscreen Print", "Heat Transfer Full Color", "Reflective Vinyl"],
        placements: ["1 Panel (Center)", "2 Opposite Panels", "4 Panels Alternating"],
        sizes: null
      },
      badgeText: "Best Seller"
    },
    {
      id: "prod-notebook",
      name: "Hardbound Eco Leatherette Notebook",
      category: "Stationery",
      description: "A5 hardcover journal with 192 numbered ivory pages (80 GSM acid-free), magnetic buckle or elastic band, expandable back pocket, and ribbon bookmark. Debossed or foiled company logo for understated elegance.",
      basePrice: 180,
      minQty: 50,
      stock: 600,
      active: true,
      featured: true,
      leadTimeDays: "7-10 business days",
      tags: ["seminar", "conference", "onboarding", "company anniversary", "training", "client gift"],
      priceTiers: [
        { minQty: 50, discountPercent: 0, unitPrice: 180 },
        { minQty: 100, discountPercent: 10, unitPrice: 162 },
        { minQty: 250, discountPercent: 18, unitPrice: 147 },
        { minQty: 500, discountPercent: 25, unitPrice: 135 }
      ],
      customizationOptions: {
        colors: [
          { name: "Charcoal Gray", hex: "#374151" },
          { name: "Caramel Tan", hex: "#b45309" },
          { name: "Midnight Navy", hex: "#1e293b" },
          { name: "Teal Blue", hex: "#0e7490" }
        ],
        printMethods: ["Blind Debossing", "Gold / Silver Foil Stamping", "UV Full Color Print"],
        placements: ["Center Front Cover", "Bottom Right Corner", "Full Cover Pattern"],
        sizes: null
      },
      badgeText: "Corporate Essential"
    },
    {
      id: "prod-tumbler",
      name: "Insulated Stainless Steel Matte Tumbler (500ml)",
      category: "Drinkware",
      description: "Double-wall vacuum-insulated food grade 304 stainless steel flask. Keeps beverages ice cold for 24 hours or steaming hot for 12 hours. Sweat-free powder coat finish with leak-proof flip lid.",
      basePrice: 290,
      minQty: 30,
      stock: 420,
      active: true,
      featured: true,
      leadTimeDays: "7-12 business days",
      tags: ["onboarding", "company anniversary", "client gift", "holiday giveaway", "wellness", "trade show"],
      priceTiers: [
        { minQty: 30, discountPercent: 0, unitPrice: 290 },
        { minQty: 50, discountPercent: 10, unitPrice: 261 },
        { minQty: 100, discountPercent: 17, unitPrice: 240 },
        { minQty: 300, discountPercent: 25, unitPrice: 218 }
      ],
      customizationOptions: {
        colors: [
          { name: "Matte Black", hex: "#18181b" },
          { name: "Arctic White", hex: "#f8fafc" },
          { name: "Ocean Blue", hex: "#0284c7" },
          { name: "Olive Green", hex: "#3f6212" },
          { name: "Rose Gold", hex: "#be185d" }
        ],
        printMethods: ["Precision Laser Engraving", "UV Rotary Print (360°)", "Silkscreen Print"],
        placements: ["Vertical Side (Laser)", "Horizontal Middle", "Full Wrap 360°"],
        sizes: null
      },
      badgeText: "Eco-Friendly"
    },
    {
      id: "prod-mug",
      name: "Two-Tone Ceramic Coffee Mug (11oz)",
      category: "Drinkware",
      description: "Sturdy ceramic mug with colored interior and matching colored C-handle, contrasted with crisp white exterior. Microwave and dishwasher safe, printed with durable ceramic sublimation inks.",
      basePrice: 110,
      minQty: 50,
      stock: 500,
      active: true,
      featured: false,
      leadTimeDays: "5-8 business days",
      tags: ["seminar", "onboarding", "budget", "holiday giveaway", "office", "conference"],
      priceTiers: [
        { minQty: 50, discountPercent: 0, unitPrice: 110 },
        { minQty: 100, discountPercent: 12, unitPrice: 97 },
        { minQty: 250, discountPercent: 20, unitPrice: 88 },
        { minQty: 500, discountPercent: 28, unitPrice: 79 }
      ],
      customizationOptions: {
        colors: [
          { name: "Royal Blue Interior", hex: "#2563eb" },
          { name: "Crimson Red Interior", hex: "#dc2626" },
          { name: "Bright Orange Interior", hex: "#ea580c" },
          { name: "Lime Green Interior", hex: "#65a30d" }
        ],
        printMethods: ["Full Color Sublimation", "1-Color Silkscreen", "Gold Rim Decal"],
        placements: ["Front Center", "Back Center", "Both Sides Wrap"],
        sizes: null
      },
      badgeText: "High Value"
    },
    {
      id: "prod-tshirt",
      name: "Combed Cotton Crew-Neck Corporate T-Shirt",
      category: "Apparel",
      description: "100% premium combed ring-spun cotton (200 GSM). Pre-shrunk, breathable, soft-hand feel with ribbed collar and double-stitched sleeves and hem. Designed for team building, company events, and daily wear.",
      basePrice: 220,
      minQty: 40,
      stock: 850,
      active: true,
      featured: true,
      leadTimeDays: "10-14 business days",
      tags: ["team building", "company anniversary", "seminar", "trade show", "sports", "onboarding"],
      priceTiers: [
        { minQty: 40, discountPercent: 0, unitPrice: 220 },
        { minQty: 100, discountPercent: 10, unitPrice: 198 },
        { minQty: 250, discountPercent: 18, unitPrice: 180 },
        { minQty: 500, discountPercent: 26, unitPrice: 163 }
      ],
      customizationOptions: {
        colors: [
          { name: "Navy Blue", hex: "#1e3a8a" },
          { name: "Classic White", hex: "#ffffff" },
          { name: "Heather Gray", hex: "#9ca3af" },
          { name: "Pitch Black", hex: "#111827" },
          { name: "Forest Green", hex: "#166534" }
        ],
        printMethods: ["Silkscreen High-Density", "Direct to Film (DTF) Full Color", "High-Thread Embroidery"],
        placements: ["Left Chest Logo (Pocket Area)", "Center Chest Large", "Full Back Across Shoulders"],
        sizes: ["S", "M", "L", "XL", "XXL"]
      },
      badgeText: "Popular"
    },
    {
      id: "prod-totebag",
      name: "Heavy-Duty Canvas Gusseted Tote Bag",
      category: "Bags",
      description: "14oz 100% natural unbleached cotton canvas tote with 3-inch bottom and side gussets for high capacity. Reinforced 24-inch cross-stitched handles and inner zipper pocket for phones and keys.",
      basePrice: 140,
      minQty: 50,
      stock: 650,
      active: true,
      featured: true,
      leadTimeDays: "7-10 business days",
      tags: ["conference", "seminar", "trade show", "eco-friendly", "onboarding", "holiday giveaway"],
      priceTiers: [
        { minQty: 50, discountPercent: 0, unitPrice: 140 },
        { minQty: 100, discountPercent: 12, unitPrice: 123 },
        { minQty: 250, discountPercent: 20, unitPrice: 112 },
        { minQty: 500, discountPercent: 28, unitPrice: 100 }
      ],
      customizationOptions: {
        colors: [
          { name: "Natural Ecru / Beige", hex: "#fef3c7" },
          { name: "Midnight Black", hex: "#1f2937" },
          { name: "Olive Drab", hex: "#3f4f34" },
          { name: "Navy Canvas", hex: "#1e293b" }
        ],
        printMethods: ["Silkscreen Multi-Color", "Heat Transfer Vinyl", "Embroidery Patch"],
        placements: ["Front Center (A4 Area)", "One Side Oversized", "Both Sides Printed"],
        sizes: null
      },
      badgeText: "Eco-Trend"
    },
    {
      id: "prod-lanyard",
      name: "Satin Smooth Sublimation ID Lanyard (20mm)",
      category: "Accessories",
      description: "Silky soft polyester ribbon with vibrant edge-to-edge sublimation printing on both sides. Comes complete with metal lobster clasp, side-release plastic safety buckle, and safety breakaway neck clip.",
      basePrice: 45,
      minQty: 100,
      stock: 2400,
      active: true,
      featured: false,
      leadTimeDays: "5-7 business days",
      tags: ["conference", "seminar", "onboarding", "trade show", "school", "budget"],
      priceTiers: [
        { minQty: 100, discountPercent: 0, unitPrice: 45 },
        { minQty: 250, discountPercent: 15, unitPrice: 38 },
        { minQty: 500, discountPercent: 25, unitPrice: 33 },
        { minQty: 1000, discountPercent: 35, unitPrice: 29 }
      ],
      customizationOptions: {
        colors: [
          { name: "Custom CMYK Full Print", hex: "#0284c7" },
          { name: "Navy Blue Tone", hex: "#1e3a8a" },
          { name: "Ruby Red Tone", hex: "#dc2626" },
          { name: "Bright Emerald", hex: "#059669" }
        ],
        printMethods: ["Full Color Dye Sublimation (Both Sides)", "Silkscreen Monocolor", "Woven Jacquard"],
        placements: ["Repeating Logo Pattern Along Strap", "Front Dual Crest with Solid Back"],
        sizes: null
      },
      badgeText: "High Volume"
    },
    {
      id: "prod-pins",
      name: "Enamel Die-Struck Metal Lapel Pin",
      category: "Accessories",
      description: "Zinc alloy or brass custom molded lapel pins with polished soft or hard enamel color fill. Finished in high-luster gold, silver, or gunmetal plating with secure butterfly clutch or magnetic backing.",
      basePrice: 65,
      minQty: 100,
      stock: 1200,
      active: true,
      featured: false,
      leadTimeDays: "12-16 business days",
      tags: ["company anniversary", "conference", "recognition", "client gift", "collectible", "trade show"],
      priceTiers: [
        { minQty: 100, discountPercent: 0, unitPrice: 65 },
        { minQty: 250, discountPercent: 15, unitPrice: 55 },
        { minQty: 500, discountPercent: 25, unitPrice: 48 },
        { minQty: 1000, discountPercent: 38, unitPrice: 40 }
      ],
      customizationOptions: {
        colors: [
          { name: "Gold Plating Finish", hex: "#eab308" },
          { name: "Polished Nickel/Silver", hex: "#cbd5e1" },
          { name: "Antique Bronze", hex: "#78350f" },
          { name: "Gunmetal Black Plating", hex: "#334155" }
        ],
        printMethods: ["Soft Enamel with Epoxy Dome", "Hard Enamel (Cloisonné style)", "Die-Struck 3D Relief"],
        placements: ["Custom Contour Mold (Up to 1.25 inches)", "Circular Crest with Outer Border"],
        sizes: null
      },
      badgeText: "Prestige"
    }
  ],

  faqs: [
    {
      id: "faq-01",
      category: "Quotations",
      question: "How do I request a quotation?",
      keywords: ["request", "quote", "quotation", "how to quote", "how to order", "step", "process"],
      answer: "Requesting a quotation is easy on Miximize: 1) Browse our Products and pick your items. 2) Customize quantity, colors, print methods, and upload your logo on the product detail page. 3) Click 'Add to Quotation Basket'. 4) Review your basket and submit your delivery address and contact details. Our sales admins will reply with verified pricing within 1-2 business days."
    },
    {
      id: "faq-02",
      category: "Ordering",
      question: "What is the Minimum Order Quantity (MOQ)?",
      keywords: ["minimum", "order", "quantity", "moq", "fewest", "least", "pcs", "pieces"],
      answer: "Each product has a specific Minimum Order Quantity (MOQ) calibrated for custom factory production. For instance: Umbrellas: 30 pcs, Tumblers: 30 pcs, T-Shirts: 40 pcs, Notebooks: 50 pcs, Tote Bags: 50 pcs, Ceramic Mugs: 50 pcs, Lanyards: 100 pcs, and Metal Pins: 100 pcs. The product page will indicate the MOQ and will not allow lower quantities in the basket."
    },
    {
      id: "faq-03",
      category: "Customization",
      question: "How does logo customization and branding work?",
      keywords: ["customization", "logo", "branding", "print", "printing", "embroidery", "engraving", "mockup", "placement"],
      answer: "We support industry-grade branding techniques including Silkscreen Printing, Precision Laser Engraving, Full-Color Dye Sublimation, Heat Transfer / DTF, Blind Debossing, and High-Thread Embroidery. During quotation, simply upload your logo and indicate your placement preference. Our art team prepares a digital approval proof before mass production starts."
    },
    {
      id: "faq-04",
      category: "Files & Artwork",
      question: "What file types and sizes are accepted for logo uploads?",
      keywords: ["file", "format", "upload", "logo", "type", "png", "jpg", "jpeg", "webp", "size", "limit", "mb"],
      answer: "We accept high-resolution PNG, JPG/JPEG, and WEBP files up to 1 MB per upload in our web portal. For final production output, our art team may follow up to request vector artwork (such as Adobe Illustrator .AI, .EPS, or editable PDF) to guarantee razor-sharp branding fidelity."
    },
    {
      id: "faq-05",
      category: "Production & Delivery",
      question: "What are your production lead times?",
      keywords: ["lead time", "turnaround", "production time", "days", "schedule", "how long", "delivery time"],
      answer: "Production lead times depend on the item and quantity: Lanyards & Mugs: 5-8 business days; Notebooks & Tote Bags: 7-10 business days; Tumblers: 7-12 business days; T-Shirts & Umbrellas: 10-14 business days; Custom Lapel Pins: 12-16 business days. Lead time begins once your payment is confirmed and digital artwork proof is approved."
    },
    {
      id: "faq-06",
      category: "Payment",
      question: "What payment methods are supported?",
      keywords: ["payment", "methods", "pay", "gcash", "bank transfer", "bdo", "bpi", "cod", "credit card", "simulated"],
      answer: "In this demo version, payment is simulated. In real operations, we accept Bank Transfer (BDO, BPI, UnionBank corporate accounts), GCash Business QR, and Cash on Delivery (COD for Metro Manila repeat corporate accounts with approved credit terms). Once you accept a quotation, you can simulate payment and upload proof of transfer."
    },
    {
      id: "faq-07",
      category: "Shipping",
      question: "What are your shipping rates and regional coverage?",
      keywords: ["shipping", "freight", "delivery", "rate", "cost", "fee", "metro manila", "luzon", "visayas", "mindanao"],
      answer: "We ship nationwide across the Philippines! Our flat estimated rates per order are: Metro Manila (₱150, 2-3 business days), Luzon Provincial (₱250, 4-6 business days), Visayas (₱350, 6-8 business days), and Mindanao (₱400, 7-10 business days). Final shipping fees are verified in your official quotation based on bulk weight."
    },
    {
      id: "faq-08",
      category: "Order Tracking",
      question: "How can I track my order status?",
      keywords: ["track", "tracking", "status", "order progress", "where is my order", "timeline"],
      answer: "You can track your orders in real-time on the 'Orders' page after logging in. Every order features an interactive status stepper tracking: Pending Payment → Payment Confirmed → In Production → Quality Check → Ready for Shipping → Shipped → Delivered, complete with automated timestamps for each transition."
    },
    {
      id: "faq-09",
      category: "Revisions",
      question: "Can I request changes or revisions to my quotation?",
      keywords: ["revision", "change", "modify", "edit quote", "alter quantity", "negotiate"],
      answer: "Yes! Once you receive a pricing response from our sales team, you can review the quotation details on your Quotations page. If you need adjustments (different quantity, different print method, or adjusted delivery schedule), click 'Request Revision' and enter your comments. Our admin team will update the quote promptly."
    },
    {
      id: "faq-10",
      category: "Cancellation",
      question: "What is your order cancellation policy?",
      keywords: ["cancel", "cancellation", "refund", "stop order", "policy"],
      answer: "Orders can be cancelled free of charge while in the 'Pending Payment' stage. Once an order reaches 'Payment Confirmed' and raw materials or custom printing plates/screens have entered production, cancellations are subject to costs incurred. Please contact our support team immediately if you need to alter an active order."
    },
    {
      id: "faq-11",
      category: "Pricing & Discounts",
      question: "Do you offer bulk discounts for large volumes?",
      keywords: ["discount", "bulk", "volume", "wholesale", "tier", "cheap", "cheaper", "large orders", "pricing"],
      answer: "Yes! All Miximize products have tiered pricing built-in. Discounts scale automatically by volume, commonly offering 8% to 15% off at 100+ units, 18% to 25% off at 250-500 units, and up to 35%+ for orders of 1,000 units or more. You can view the complete tiered pricing breakdown on any product page."
    },
    {
      id: "faq-12",
      category: "Support & Contact",
      question: "How do I contact customer support or sales?",
      keywords: ["contact", "support", "sales", "email", "phone", "admin", "talk to human", "inquiry"],
      answer: "You can reach our corporate sales team at sales@miximize.com or call +63 2 8888 6494 (Mon-Fri 8:30 AM - 5:30 PM PHT). You can also use the 'Contact Admin' inquiry form right here in our AI Assistant or on the contact sections to leave an instant message."
    },
    {
      id: "faq-13",
      category: "Samples",
      question: "Can I request physical or digital samples before ordering?",
      keywords: ["sample", "physical sample", "prototype", "specimen", "pre-production"],
      answer: "We provide high-resolution digital 2D/3D mockups free of charge with every confirmed quotation request. For high-volume projects (over ₱50,000), pre-production physical samples can be arranged upon deposit or order confirmation."
    },
    {
      id: "faq-14",
      category: "Rush Orders",
      question: "Do you accept rush or expedited production orders?",
      keywords: ["rush", "urgent", "fast", "express", "deadline", "immediate", "expedite"],
      answer: "Yes, rush orders are accommodated based on current factory queue and material stock. Rush orders may carry an expedited handling surcharge of 15% - 25%. Please specify your target event date during quote request so we can prioritize your timeline."
    }
  ],

  quotations: [
    {
      id: "QT-2026-0001",
      customerId: "usr-customer-01",
      customerName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      email: "customer@miximize.com",
      phone: "+63 928 987 6543",
      shippingAddress: {
        street: "Unit 1402, High Street South Corporate Plaza",
        city: "Taguig City (BGC)",
        region: "Metro Manila",
        postalCode: "1634"
      },
      status: "Quoted", // Submitted, Under Review, Quoted, Revision Requested, Accepted, Declined, Expired
      createdAt: "2026-01-12T09:00:00.000Z",
      updatedAt: "2026-01-13T11:20:00.000Z",
      validUntil: "2026-02-13T23:59:59.000Z",
      items: [
        {
          productId: "prod-tumbler",
          productName: "Insulated Stainless Steel Matte Tumbler (500ml)",
          quantity: 100,
          color: "Matte Black",
          size: null,
          printMethod: "Precision Laser Engraving",
          placement: "Vertical Side (Laser)",
          designNotes: "Engrave company logo on front side, tagline on lower back side.",
          logoDataUrl: null, // sample
          referenceDataUrl: null,
          eventType: "Company Anniversary",
          eventTypeOther: "",
          targetDeliveryDate: "2026-02-28",
          estimatedUnitPrice: 240,
          estimatedSubtotal: 24000,
          adminUnitPrice: 235,
          adminSubtotal: 23500
        },
        {
          productId: "prod-notebook",
          productName: "Hardbound Eco Leatherette Notebook",
          quantity: 100,
          color: "Charcoal Gray",
          size: null,
          printMethod: "Blind Debossing",
          placement: "Center Front Cover",
          designNotes: "Subtle blind deboss of emblem logo on bottom right.",
          logoDataUrl: null,
          referenceDataUrl: null,
          eventType: "Company Anniversary",
          eventTypeOther: "",
          targetDeliveryDate: "2026-02-28",
          estimatedUnitPrice: 162,
          estimatedSubtotal: 16200,
          adminUnitPrice: 160,
          adminSubtotal: 16000
        }
      ],
      estimatedTotal: 40200,
      adminPricing: {
        subtotal: 39500,
        shippingFee: 150,
        discount: 500,
        grandTotal: 39150,
        notes: "Special corporate volume package discount applied. Free digital proofing included."
      },
      revisionNotes: null
    }
  ],

  orders: [
    {
      id: "ORD-2026-0001",
      quotationId: "QT-2026-0000",
      customerId: "usr-customer-01",
      customerName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      email: "customer@miximize.com",
      phone: "+63 928 987 6543",
      shippingAddress: {
        street: "Unit 1402, High Street South Corporate Plaza",
        city: "Taguig City (BGC)",
        region: "Metro Manila",
        postalCode: "1634"
      },
      status: "In Production",
      // Statuses: "Pending Payment", "Payment Confirmed", "In Production", "Quality Check", "Ready for Shipping", "Shipped", "Delivered", "Cancelled"
      payment: {
        method: "Bank Transfer (BDO)",
        status: "Confirmed",
        proofDataUrl: null,
        referenceNumber: "BDO-TXN-9831420",
        confirmedAt: "2026-01-11T14:00:00.000Z"
      },
      items: [
        {
          productId: "prod-totebag",
          productName: "Heavy-Duty Canvas Gusseted Tote Bag",
          quantity: 100,
          color: "Natural Ecru / Beige",
          size: null,
          printMethod: "Silkscreen Multi-Color",
          placement: "Front Center (A4 Area)",
          unitPrice: 123,
          subtotal: 12300,
          eventType: "Company Anniversary",
          eventTypeOther: "",
          designNotes: "2-color silkscreen print: navy and gold accent."
        }
      ],
      pricing: {
        subtotal: 12300,
        shippingFee: 150,
        grandTotal: 12450
      },
      timeline: [
        { status: "Pending Payment", timestamp: "2026-01-10T11:00:00.000Z", note: "Quotation accepted and order created." },
        { status: "Payment Confirmed", timestamp: "2026-01-11T14:00:00.000Z", note: "Bank transfer payment verified by admin. Inventory reserved." },
        { status: "In Production", timestamp: "2026-01-12T09:30:00.000Z", note: "Silkscreen screens prepared. Canvas printing underway." }
      ],
      createdAt: "2026-01-10T11:00:00.000Z",
      estimatedDelivery: "2026-01-25"
    }
  ],

  inquiries: [
    {
      id: "inq-01",
      customerName: "David Lee",
      email: "david.lee@innovatecorp.ph",
      phone: "+63 917 555 4321",
      subject: "Custom Wooden USB & Pen Gift Box",
      message: "Do you offer custom wooden pen sets or tech boxes with branded USB flash drives for 250 VIP conference attendees?",
      createdAt: "2026-01-14T15:20:00.000Z",
      status: "Open"
    }
  ]
};
