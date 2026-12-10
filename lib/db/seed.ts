import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "./schema";

import { SEED_FAQS, SEED_PRODUCTS } from "./seed-data";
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
    phone: string;
  }> = [
    {
      userId: "demo-owner-sub",
      email: "owner@miximize.com",
      role: "owner",
      fullName: "Miximize Owner",
      phone: "+63 917 000 0001",
    },
    {
      userId: "demo-admin-sub",
      email: "admin@miximize.com",
      role: "admin",
      fullName: "Miximize Administrator",
      phone: "+63 917 123 4567",
    },
    {
      userId: "demo-customer-sub",
      email: "customer@miximize.com",
      role: "customer",
      fullName: "Maria Santos",
      phone: "+63 928 987 6543",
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

  // 3. Products, Price Tiers, Options, and Tags
  console.log("➡️ Seeding products with tiers & specs...");
  const productsData = SEED_PRODUCTS;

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

  // 4. FAQs
  console.log("➡️ Seeding 14 FAQs...");
  const faqsData = SEED_FAQS;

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
      status: "Mass Production",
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
          status: "Agreement and Purchase Order",
          note: "Quotation accepted and order created.",
          createdAt: "2026-01-10T11:00:00.000Z",
        },
        {
          status: "Payment",
          note: "Bank transfer payment verified by admin. Inventory reserved.",
          createdAt: "2026-01-11T14:00:00.000Z",
        },
        {
          status: "Mass Production",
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
