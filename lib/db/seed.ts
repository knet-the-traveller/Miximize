import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, sql } from "drizzle-orm";
import * as schema from "./schema";

async function runSeed() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("❌ ERROR: DATABASE_URL is not set in environment or .env.local");
    process.exit(1);
  }

  const client = neon(dbUrl);
  const db = drizzle(client, { schema });

  console.log("🌱 Starting Miximize database seeding...");

  // 1. Categories
  console.log("➡️ Seeding categories...");
  const categoriesData = [
    { name: "Accessories", slug: "accessories", description: "Executive umbrellas, lanyards, and custom lapel pins" },
    { name: "Stationery", slug: "stationery", description: "Hardbound eco leatherette notebooks and journals" },
    { name: "Drinkware", slug: "drinkware", description: "Vacuum insulated tumblers and ceramic coffee mugs" },
    { name: "Apparel", slug: "apparel", description: "Premium combed cotton corporate crewneck t-shirts" },
    { name: "Bags", slug: "bags", description: "Heavy-duty gusseted canvas tote bags" },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categoriesData) {
    const existing = await db
      .select()
      .from(schema.categories)
      .where(eq(schema.categories.slug, cat.slug));
    if (existing.length > 0) {
      categoryMap.set(cat.name, existing[0].id);
    } else {
      const inserted = await db
        .insert(schema.categories)
        .values(cat)
        .returning();
      categoryMap.set(cat.name, inserted[0].id);
    }
  }

  // 2. Demo Profiles
  console.log("➡️ Seeding demo profiles...");
  const ownerEmails = (process.env.OWNER_EMAILS || "owner@miximize.com")
    .split(",")
    .map((e) => e.trim().toLowerCase());
  const adminEmails = (process.env.ADMIN_EMAILS || "admin@miximize.com")
    .split(",")
    .map((e) => e.trim().toLowerCase());

  const demoProfiles: Array<{
    userId: string;
    email: string;
    role: schema.UserRole;
    fullName: string;
    company: string;
    phone: string;
    street: string;
    city: string;
    region: string;
    postalCode: string;
  }> = [
    {
      userId: "demo-owner-sub",
      email: "owner@miximize.com",
      role: "owner",
      fullName: "Miximize Owner",
      company: "Miximize Corporate Supplies",
      phone: "+63 917 000 0001",
      street: "123 Ayala Avenue, Makati Central Business District",
      city: "Makati City",
      region: "Metro Manila",
      postalCode: "1226",
    },
    {
      userId: "demo-admin-sub",
      email: "admin@miximize.com",
      role: "admin",
      fullName: "Miximize Administrator",
      company: "Miximize Corporate Supplies",
      phone: "+63 917 123 4567",
      street: "123 Ayala Avenue, Makati Central Business District",
      city: "Makati City",
      region: "Metro Manila",
      postalCode: "1226",
    },
    {
      userId: "demo-customer-sub",
      email: "customer@miximize.com",
      role: "customer",
      fullName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      phone: "+63 928 987 6543",
      street: "Unit 1402, High Street South Corporate Plaza",
      city: "Taguig City (BGC)",
      region: "Metro Manila",
      postalCode: "1634",
    },
  ];

  let customerProfileId = "";
  let adminProfileId = "";
  let ownerProfileId = "";

  for (const prof of demoProfiles) {
    const emailLower = prof.email.toLowerCase();
    const role: schema.UserRole = ownerEmails.includes(emailLower)
      ? "owner"
      : adminEmails.includes(emailLower)
        ? "admin"
        : prof.role;
    const existing = await db
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.email, prof.email));
    if (existing.length > 0) {
      if (prof.email === "customer@miximize.com") customerProfileId = existing[0].id;
      if (prof.email === "admin@miximize.com") adminProfileId = existing[0].id;
      if (prof.email === "owner@miximize.com") ownerProfileId = existing[0].id;
    } else {
      const inserted = await db
        .insert(schema.profiles)
        .values({ ...prof, role })
        .returning();
      if (prof.email === "customer@miximize.com") customerProfileId = inserted[0].id;
      if (prof.email === "admin@miximize.com") adminProfileId = inserted[0].id;
      if (prof.email === "owner@miximize.com") ownerProfileId = inserted[0].id;
    }
  }

  // 3. Shipping Rates
  console.log("➡️ Seeding shipping rates...");
  const shippingRatesData = [
    { id: "reg-mm", region: "Metro Manila", rate: "150.00", eta: "2-3 business days" },
    { id: "reg-luzon", region: "Luzon (Provincial)", rate: "250.00", eta: "4-6 business days" },
    { id: "reg-visayas", region: "Visayas", rate: "350.00", eta: "6-8 business days" },
    { id: "reg-mindanao", region: "Mindanao", rate: "400.00", eta: "7-10 business days" },
  ];

  for (const rate of shippingRatesData) {
    await db
      .insert(schema.shippingRates)
      .values(rate)
      .onConflictDoUpdate({
        target: schema.shippingRates.id,
        set: { rate: rate.rate, eta: rate.eta, updatedAt: new Date() },
      });
  }

  // 4. Products, Price Tiers, Options, and Tags
  console.log("➡️ Seeding 8 products with tiers & specs...");
  const productsData = [
    {
      id: "prod-umbrella",
      name: "Automatic Executive Golf Umbrella",
      categoryName: "Accessories",
      description: "Premium 30-inch windproof golf umbrella with double canopy, fiberglass ribs, ergonomic rubberized handle, and 1-touch auto-open mechanism. Ideal for high-end corporate gifts, rainy season campaigns, and golf tourneys.",
      basePrice: "320.00",
      minQty: 30,
      stock: 350,
      active: true,
      featured: true,
      leadTimeDays: "10-14 business days",
      badgeText: "Best Seller",
      tags: ["client gift", "outdoor", "executive", "company anniversary", "holiday giveaway", "conference"],
      priceTiers: [
        { minQty: 30, discountPercent: 0, unitPrice: "320.00" },
        { minQty: 50, discountPercent: 8, unitPrice: "295.00" },
        { minQty: 100, discountPercent: 15, unitPrice: "272.00" },
        { minQty: 300, discountPercent: 22, unitPrice: "250.00" },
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
      categoryName: "Stationery",
      description: "A5 hardcover journal with 192 numbered ivory pages (80 GSM acid-free), magnetic buckle or elastic band, expandable back pocket, and ribbon bookmark. Debossed or foiled company logo for understated elegance.",
      basePrice: "180.00",
      minQty: 50,
      stock: 600,
      active: true,
      featured: true,
      leadTimeDays: "7-10 business days",
      badgeText: "Corporate Essential",
      tags: ["seminar", "conference", "onboarding", "company anniversary", "training", "client gift"],
      priceTiers: [
        { minQty: 50, discountPercent: 0, unitPrice: "180.00" },
        { minQty: 100, discountPercent: 10, unitPrice: "162.00" },
        { minQty: 250, discountPercent: 18, unitPrice: "147.00" },
        { minQty: 500, discountPercent: 25, unitPrice: "135.00" },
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
      categoryName: "Drinkware",
      description: "Double-wall vacuum-insulated food grade 304 stainless steel flask. Keeps beverages ice cold for 24 hours or steaming hot for 12 hours. Sweat-free powder coat finish with leak-proof flip lid.",
      basePrice: "290.00",
      minQty: 30,
      stock: 420,
      active: true,
      featured: true,
      leadTimeDays: "7-12 business days",
      badgeText: "Eco-Friendly",
      tags: ["onboarding", "company anniversary", "client gift", "holiday giveaway", "wellness", "trade show"],
      priceTiers: [
        { minQty: 30, discountPercent: 0, unitPrice: "290.00" },
        { minQty: 50, discountPercent: 10, unitPrice: "261.00" },
        { minQty: 100, discountPercent: 17, unitPrice: "240.00" },
        { minQty: 300, discountPercent: 25, unitPrice: "218.00" },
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
      categoryName: "Drinkware",
      description: "Sturdy ceramic mug with colored interior and matching colored C-handle, contrasted with crisp white exterior. Microwave and dishwasher safe, printed with durable ceramic sublimation inks.",
      basePrice: "110.00",
      minQty: 50,
      stock: 500,
      active: true,
      featured: false,
      leadTimeDays: "5-8 business days",
      badgeText: "High Value",
      tags: ["seminar", "onboarding", "budget", "holiday giveaway", "office", "conference"],
      priceTiers: [
        { minQty: 50, discountPercent: 0, unitPrice: "110.00" },
        { minQty: 100, discountPercent: 12, unitPrice: "97.00" },
        { minQty: 250, discountPercent: 20, unitPrice: "88.00" },
        { minQty: 500, discountPercent: 28, unitPrice: "79.00" },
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
      categoryName: "Apparel",
      description: "100% premium combed ring-spun cotton (200 GSM). Pre-shrunk, breathable, soft-hand feel with ribbed collar and double-stitched sleeves and hem. Designed for team building, company events, and daily wear.",
      basePrice: "220.00",
      minQty: 40,
      stock: 850,
      active: true,
      featured: true,
      leadTimeDays: "10-14 business days",
      badgeText: "Popular",
      tags: ["team building", "company anniversary", "seminar", "trade show", "sports", "onboarding"],
      priceTiers: [
        { minQty: 40, discountPercent: 0, unitPrice: "220.00" },
        { minQty: 100, discountPercent: 10, unitPrice: "198.00" },
        { minQty: 250, discountPercent: 18, unitPrice: "180.00" },
        { minQty: 500, discountPercent: 26, unitPrice: "163.00" },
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
      name: "Piqué Cotton Corporate Polo Shirt",
      categoryName: "Apparel",
      description: "Breathable combed cotton piqué knit (220 GSM) with structured rib-knit collar, 2-button placket, and reinforced side vents. Ideal for corporate uniforms, client-facing teams, trade shows, and company events.",
      basePrice: "320.00",
      minQty: 30,
      stock: 600,
      active: true,
      featured: true,
      leadTimeDays: "10-14 business days",
      badgeText: "Corporate Uniform",
      tags: ["corporate uniform", "team building", "company anniversary", "trade show", "conference", "onboarding"],
      priceTiers: [
        { minQty: 30, discountPercent: 0, unitPrice: "320.00" },
        { minQty: 100, discountPercent: 10, unitPrice: "288.00" },
        { minQty: 250, discountPercent: 18, unitPrice: "262.00" },
        { minQty: 500, discountPercent: 25, unitPrice: "240.00" },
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
      name: "Heavy-Duty Canvas Gusseted Tote Bag",
      categoryName: "Bags",
      description: "14oz 100% natural unbleached cotton canvas tote with 3-inch bottom and side gussets for high capacity. Reinforced 24-inch cross-stitched handles and inner zipper pocket for phones and keys.",
      basePrice: "140.00",
      minQty: 50,
      stock: 650,
      active: true,
      featured: true,
      leadTimeDays: "7-10 business days",
      badgeText: "Eco-Trend",
      tags: ["conference", "seminar", "trade show", "eco-friendly", "onboarding", "holiday giveaway"],
      priceTiers: [
        { minQty: 50, discountPercent: 0, unitPrice: "140.00" },
        { minQty: 100, discountPercent: 12, unitPrice: "123.00" },
        { minQty: 250, discountPercent: 20, unitPrice: "112.00" },
        { minQty: 500, discountPercent: 28, unitPrice: "100.00" },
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
      categoryName: "Accessories",
      description: "Silky soft polyester ribbon with vibrant edge-to-edge sublimation printing on both sides. Comes complete with metal lobster clasp, side-release plastic safety buckle, and safety breakaway neck clip.",
      basePrice: "45.00",
      minQty: 100,
      stock: 2400,
      active: true,
      featured: false,
      leadTimeDays: "5-7 business days",
      badgeText: "High Volume",
      tags: ["conference", "seminar", "onboarding", "trade show", "school", "budget"],
      priceTiers: [
        { minQty: 100, discountPercent: 0, unitPrice: "45.00" },
        { minQty: 250, discountPercent: 15, unitPrice: "38.00" },
        { minQty: 500, discountPercent: 25, unitPrice: "33.00" },
        { minQty: 1000, discountPercent: 35, unitPrice: "29.00" },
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
      categoryName: "Accessories",
      description: "Zinc alloy or brass custom molded lapel pins with polished soft or hard enamel color fill. Finished in high-luster gold, silver, or gunmetal plating with secure butterfly clutch or magnetic backing.",
      basePrice: "65.00",
      minQty: 100,
      stock: 1200,
      active: true,
      featured: false,
      leadTimeDays: "12-16 business days",
      badgeText: "Prestige",
      tags: ["company anniversary", "conference", "recognition", "client gift", "collectible", "trade show"],
      priceTiers: [
        { minQty: 100, discountPercent: 0, unitPrice: "65.00" },
        { minQty: 250, discountPercent: 15, unitPrice: "55.00" },
        { minQty: 500, discountPercent: 25, unitPrice: "48.00" },
        { minQty: 1000, discountPercent: 38, unitPrice: "40.00" },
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

  for (const p of productsData) {
    const categoryId = categoryMap.get(p.categoryName) || null;
    await db
      .insert(schema.products)
      .values({
        id: p.id,
        categoryId,
        name: p.name,
        description: p.description,
        basePrice: p.basePrice,
        minQty: p.minQty,
        stock: p.stock,
        active: p.active,
        featured: p.featured,
        leadTimeDays: p.leadTimeDays,
        badgeText: p.badgeText,
        priceTiers: p.priceTiers,
        options: p.options,
        tags: p.tags,
      })
      .onConflictDoUpdate({
        target: schema.products.id,
        set: {
          categoryId,
          name: p.name,
          description: p.description,
          basePrice: p.basePrice,
          minQty: p.minQty,
          stock: p.stock,
          active: p.active,
          featured: p.featured,
          leadTimeDays: p.leadTimeDays,
          badgeText: p.badgeText,
          priceTiers: p.priceTiers,
          options: p.options,
          tags: p.tags,
          updatedAt: new Date(),
        },
      });
  }

  // 4b. Demo Supplier
  console.log("➡️ Seeding demo supplier...");
  await db.insert(schema.suppliers).values({
    name: "Manila Prime Promotional Manufacturing",
    contactPerson: "Elena Reyes",
    email: "orders@manilaprime.ph",
    phone: "+63 917 888 2211",
    notes: "Primary local partner for drinkware laser engraving and canvas tote silkscreen.",
    offerings: [
      { productId: "prod-tumbler", leadTimeDays: 7, unitPrice: 175, minimumOrder: 30 },
      { productId: "prod-totebag", leadTimeDays: 7, unitPrice: 82, minimumOrder: 50 },
    ],
  });

  // 5. FAQs
  console.log("➡️ Seeding 14 FAQs...");
  const faqsData = [
    {
      category: "Quotations",
      question: "How do I request a quotation?",
      keywords: ["request", "quote", "quotation", "how to quote", "how to order", "step", "process"],
      answer: "Requesting a quotation is easy on Miximize: 1) Browse our Products and pick your items. 2) Customize quantity, colors, print methods, and upload your logo on the product detail page. 3) Click 'Add to Quotation Basket'. 4) Review your basket and submit your delivery address and contact details. Our sales admins will reply with verified pricing within 1-2 business days.",
    },
    {
      category: "Ordering",
      question: "What is the Minimum Order Quantity (MOQ)?",
      keywords: ["minimum", "order", "quantity", "moq", "fewest", "least", "pcs", "pieces"],
      answer: "Each product has a specific Minimum Order Quantity (MOQ) calibrated for custom factory production. For instance: Umbrellas: 30 pcs, Tumblers: 30 pcs, T-Shirts: 40 pcs, Notebooks: 50 pcs, Tote Bags: 50 pcs, Ceramic Mugs: 50 pcs, Lanyards: 100 pcs, and Metal Pins: 100 pcs. The product page will indicate the MOQ and will not allow lower quantities in the basket.",
    },
    {
      category: "Customization",
      question: "How does logo customization and branding work?",
      keywords: ["customization", "logo", "branding", "print", "printing", "embroidery", "engraving", "mockup", "placement"],
      answer: "We support industry-grade branding techniques including Silkscreen Printing, Precision Laser Engraving, Full-Color Dye Sublimation, Heat Transfer / DTF, Blind Debossing, and High-Thread Embroidery. During quotation, simply upload your logo and indicate your placement preference. Our art team prepares a digital approval proof before mass production starts.",
    },
    {
      category: "Files & Artwork",
      question: "What file types and sizes are accepted for logo uploads?",
      keywords: ["file", "format", "upload", "logo", "type", "png", "jpg", "jpeg", "webp", "size", "limit", "mb"],
      answer: "We accept high-resolution PNG, JPG/JPEG, and WEBP files up to 5 MB per upload in our web portal. For final production output, our art team may follow up to request vector artwork (such as Adobe Illustrator .AI, .EPS, or editable PDF) to guarantee razor-sharp branding fidelity.",
    },
    {
      category: "Production & Delivery",
      question: "What are your production lead times?",
      keywords: ["lead time", "turnaround", "production time", "days", "schedule", "how long", "delivery time"],
      answer: "Production lead times depend on the item and quantity: Lanyards & Mugs: 5-8 business days; Notebooks & Tote Bags: 7-10 business days; Tumblers: 7-12 business days; T-Shirts & Umbrellas: 10-14 business days; Custom Lapel Pins: 12-16 business days. Lead time begins once your payment is confirmed and digital artwork proof is approved.",
    },
    {
      category: "Payment",
      question: "What payment methods are supported?",
      keywords: ["payment", "methods", "pay", "gcash", "bank transfer", "bdo", "bpi", "cod", "credit card", "simulated"],
      answer: "In this demo version, payment is simulated. In real operations, we accept Bank Transfer (BDO, BPI, UnionBank corporate accounts), GCash Business QR, and Cash on Delivery (COD for Metro Manila repeat corporate accounts with approved credit terms). Once you accept a quotation, you can simulate payment and upload proof of transfer.",
    },
    {
      category: "Shipping",
      question: "What are your shipping rates and regional coverage?",
      keywords: ["shipping", "freight", "delivery", "rate", "cost", "fee", "metro manila", "luzon", "visayas", "mindanao"],
      answer: "We ship nationwide across the Philippines! Our flat estimated rates per order are: Metro Manila (₱150, 2-3 business days), Luzon Provincial (₱250, 4-6 business days), Visayas (₱350, 6-8 business days), and Mindanao (₱400, 7-10 business days). Final shipping fees are verified in your official quotation based on bulk weight.",
    },
    {
      category: "Order Tracking",
      question: "How can I track my order status?",
      keywords: ["track", "tracking", "status", "order progress", "where is my order", "timeline"],
      answer: "You can track your orders in real-time on the 'Orders' page after logging in. Every order features an interactive status stepper tracking: Pending Payment → Payment Confirmed → In Production → Quality Check → Ready for Shipping → Shipped → Delivered, complete with automated timestamps for each transition.",
    },
    {
      category: "Revisions",
      question: "Can I request changes or revisions to my quotation?",
      keywords: ["revision", "change", "modify", "edit quote", "alter quantity", "negotiate"],
      answer: "Yes! Once you receive a pricing response from our sales team, you can review the quotation details on your Quotations page. If you need adjustments (different quantity, different print method, or adjusted delivery schedule), click 'Request Revision' and enter your comments. Our admin team will update the quote promptly.",
    },
    {
      category: "Cancellation",
      question: "What is your order cancellation policy?",
      keywords: ["cancel", "cancellation", "refund", "stop order", "policy"],
      answer: "Orders can be cancelled free of charge while in the 'Pending Payment' stage. Once an order reaches 'Payment Confirmed' and raw materials or custom printing plates/screens have entered production, cancellations are subject to costs incurred. Please contact our support team immediately if you need to alter an active order.",
    },
    {
      category: "Pricing & Discounts",
      question: "Do you offer bulk discounts for large volumes?",
      keywords: ["discount", "bulk", "volume", "wholesale", "tier", "cheap", "cheaper", "large orders", "pricing"],
      answer: "Yes! All Miximize products have tiered pricing built-in. Discounts scale automatically by volume, commonly offering 8% to 15% off at 100+ units, 18% to 25% off at 250-500 units, and up to 35%+ for orders of 1,000 units or more. You can view the complete tiered pricing breakdown on any product page.",
    },
    {
      category: "Support & Contact",
      question: "How do I contact customer support or sales?",
      keywords: ["contact", "support", "sales", "email", "phone", "admin", "talk to human", "inquiry"],
      answer: "You can reach our corporate sales team at sales@miximize.com or call +63 2 8888 6494 (Mon-Fri 8:30 AM - 5:30 PM PHT). You can also use the 'Contact Admin' inquiry form right here in our AI Assistant or on the contact sections to leave an instant message.",
    },
    {
      category: "Samples",
      question: "Can I request physical or digital samples before ordering?",
      keywords: ["sample", "physical sample", "prototype", "specimen", "pre-production"],
      answer: "We provide high-resolution digital 2D/3D mockups free of charge with every confirmed quotation request. For high-volume projects (over ₱50,000), pre-production physical samples can be arranged upon deposit or order confirmation.",
    },
    {
      category: "Rush Orders",
      question: "Do you accept rush or expedited production orders?",
      keywords: ["rush", "urgent", "fast", "express", "deadline", "immediate", "expedite"],
      answer: "Yes, rush orders are accommodated based on current factory queue and material stock. Rush orders may carry an expedited handling surcharge of 15% - 25%. Please specify your target event date during quote request so we can prioritize your timeline.",
    },
  ];

  await db.delete(schema.faqs);
  for (const faq of faqsData) {
    await db.insert(schema.faqs).values({
      category: faq.category,
      question: faq.question,
      keywords: faq.keywords,
      answer: faq.answer,
    });
  }

  // 6. Demo Quotation
  console.log("➡️ Seeding demo quotation QT-2026-0001...");
  await db
    .insert(schema.quotations)
    .values({
      id: "QT-2026-0001",
      version: 1,
      customerId: customerProfileId || null,
      customerName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      email: "customer@miximize.com",
      phone: "+63 928 987 6543",
      shippingStreet: "Unit 1402, High Street South Corporate Plaza",
      shippingCity: "Taguig City (BGC)",
      shippingRegion: "Metro Manila",
      shippingPostalCode: "1634",
      status: "Quoted",
      items: [
        {
          id: "seed-item-1",
          productId: "prod-tumbler",
          productName: "Insulated Stainless Steel Matte Tumbler (500ml)",
          quantity: 100,
          color: "Matte Black",
          size: null,
          printMethod: "Precision Laser Engraving",
          placement: "Vertical Side (Laser)",
          designNotes: "Engrave company logo on front side, tagline on lower back side.",
          eventType: "Company Anniversary",
          eventTypeOther: "",
          targetDeliveryDate: "2026-02-28",
          estimatedUnitPrice: "240.00",
          estimatedSubtotal: "24000.00",
          adminUnitPrice: "235.00",
          adminSubtotal: "23500.00",
        },
        {
          id: "seed-item-2",
          productId: "prod-notebook",
          productName: "Hardbound Eco Leatherette Notebook",
          quantity: 100,
          color: "Charcoal Gray",
          size: null,
          printMethod: "Blind Debossing",
          placement: "Center Front Cover",
          designNotes: "Subtle blind deboss of emblem logo on bottom right.",
          eventType: "Company Anniversary",
          eventTypeOther: "",
          targetDeliveryDate: "2026-02-28",
          estimatedUnitPrice: "162.00",
          estimatedSubtotal: "16200.00",
          adminUnitPrice: "160.00",
          adminSubtotal: "16000.00",
        },
      ],
      estimatedTotal: "40200.00",
      adminSubtotal: "39500.00",
      adminShippingFee: "150.00",
      adminDiscount: "500.00",
      adminGrandTotal: "39150.00",
      adminNotes: "Special corporate volume package discount applied. Free digital proofing included.",
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    })
    .onConflictDoNothing();

  // 7. Demo Order
  console.log("➡️ Seeding demo order ORD-2026-0001...");
  await db
    .insert(schema.orders)
    .values({
      id: "ORD-2026-0001",
      quotationId: "QT-2026-0000",
      customerId: customerProfileId || null,
      customerName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      email: "customer@miximize.com",
      phone: "+63 928 987 6543",
      shippingStreet: "Unit 1402, High Street South Corporate Plaza",
      shippingCity: "Taguig City (BGC)",
      shippingRegion: "Metro Manila",
      shippingPostalCode: "1634",
      status: "In Production",
      stockDeducted: true,
      subtotal: "12300.00",
      shippingFee: "150.00",
      grandTotal: "12450.00",
      itemsSnapshot: [
        {
          productId: "prod-totebag",
          productName: "Heavy-Duty Canvas Gusseted Tote Bag",
          quantity: 100,
          color: "Natural Ecru / Beige",
          printMethod: "Silkscreen Multi-Color",
          placement: "Front Center (A4 Area)",
          unitPrice: 123,
          subtotal: 12300,
          eventType: "Company Anniversary",
          eventTypeOther: "",
          designNotes: "2-color silkscreen print: navy and gold accent.",
        },
      ],
      history: [
        {
          status: "Pending Payment",
          note: "Quotation accepted and order created.",
          createdAt: "2026-01-10T11:00:00.000Z",
        },
        {
          status: "Payment Confirmed",
          note: "Bank transfer payment verified by admin. Inventory reserved.",
          createdAt: "2026-01-11T14:00:00.000Z",
        },
        {
          status: "In Production",
          note: "Silkscreen screens prepared. Canvas printing underway.",
          createdAt: "2026-01-12T09:30:00.000Z",
        },
      ],
      productionAuthorizedBy: ownerProfileId || null,
      productionAuthorizedAt: new Date("2026-01-12T09:00:00.000Z"),
      estimatedDelivery: "2026-01-25",
    })
    .onConflictDoNothing();

  // Invoice & Payment
  await db
    .insert(schema.invoices)
    .values({
      id: "INV-2026-0001",
      orderId: "ORD-2026-0001",
      amountDue: "12450.00",
      status: "Paid",
    })
    .onConflictDoNothing();

  await db
    .insert(schema.payments)
    .values({
      orderId: "ORD-2026-0001",
      invoiceId: "INV-2026-0001",
      method: "Bank Transfer (BDO)",
      referenceNumber: "BDO-TXN-9831420",
      amount: "12450.00",
      status: "Confirmed",
      confirmedAt: new Date("2026-01-11T14:00:00.000Z"),
      confirmedBy: adminProfileId || null,
    })
    .onConflictDoNothing();

  // 8. Demo Inquiry
  console.log("➡️ Seeding demo inquiries...");
  await db
    .insert(schema.inquiries)
    .values({
      referenceNo: "INQ-2026-0001",
      customerName: "David Lee",
      email: "david.lee@innovatecorp.ph",
      phone: "+63 917 555 4321",
      subject: "Custom Wooden USB & Pen Gift Box",
      message: "Do you offer custom wooden pen sets or tech boxes with branded USB flash drives for 250 VIP conference attendees?",
      items: [{ productName: "Custom Wooden USB & Pen Gift Box", quantity: 250 }],
      status: "Open",
    })
    .onConflictDoNothing();

  console.log("✅ Miximize database seeding completed successfully!");
}

runSeed().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exit(1);
});
