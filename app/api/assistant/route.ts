import { NextResponse } from "next/server";
import {
  parseUserQuery,
  scoreAndRecommendProducts,
  findBestFaqMatch,
} from "@/lib/assistant/engine";
import { FALLBACK_PRODUCTS } from "@/lib/products";
import { db } from "@/lib/db";
import { faqs, products } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { ensureCatalogSeeded } from "@/lib/catalog-seed";
import { formatPHP } from "@/lib/utils";

export async function POST(req: Request) {
  try {
    const { message } = await req.json();
    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Invalid query message" }, { status: 400 });
    }

    const trimmed = message.trim().slice(0, 500);

    // 0. Greetings: reply with a friendly intro instead of a random FAQ
    if (/^(hi|hello|hey|yo|good (morning|afternoon|evening)|kumusta|musta|hola)\b[\s!.?]*$/i.test(trimmed)) {
      return NextResponse.json({
        reply:
          "Hi! I'm the Miximize Marketing Assistant. I can recommend giveaways for your budget and event, or answer questions about MOQ, logo printing, payment, lead times and shipping. What do you need?",
        recommendations: [],
      });
    }

    // 1. Check if user is asking for recommendations (mentions quantity, budget, or event)
    const parsed = parseUserQuery(trimmed);

    if (parsed.quantity || parsed.budget || parsed.eventType) {
      // Fetch active products from DB or fallback
      let productsList = FALLBACK_PRODUCTS;
      try {
        if (process.env.DATABASE_URL) {
          await ensureCatalogSeeded();
          const dbProducts = await db.query.products.findMany({
            where: eq(products.active, true),
          });
          productsList = dbProducts.map((p) => ({
            id: p.id,
            name: p.name,
            category: "Accessories",
            description: p.description,
            basePrice: Number(p.basePrice),
            minQty: p.minQty,
            stock: p.stock,
            tags: Array.isArray(p.tags) ? p.tags : [],
            priceTiers: (Array.isArray(p.priceTiers) ? p.priceTiers : []).map((t) => ({
              minQty: t.minQty,
              discountPercent: t.discountPercent,
              unitPrice: Number(t.unitPrice),
            })),
          })) as any;
        }
      } catch {
        // use fallback
      }

      const recommendations = scoreAndRecommendProducts(
        parsed.eventType,
        parsed.quantity,
        parsed.budget,
        productsList
      );

      if (recommendations.length > 0) {
        let reply = `Here are our top recommended giveaways based on your criteria`;
        if (parsed.quantity) reply += ` (${parsed.quantity} pcs)`;
        if (parsed.budget) reply += ` within budget ${formatPHP(parsed.budget)}`;
        if (parsed.eventType && parsed.eventType.toLowerCase() !== "others") {
          reply += ` for ${parsed.eventType}`;
        }
        reply += `:\n\n`;

        recommendations.forEach((rec, idx) => {
          reply += `${idx + 1}. ${rec.name} — ₱${rec.unitPrice}/pc (Est. ₱${rec.subtotal.toLocaleString()})\n`;
          if (rec.reasons?.length > 0) {
            reply += rec.reasons.map((r: string) => `   • ${r}\n`).join("");
          }
        });

        reply += `\nYou can click on any product card below to configure branding and add it directly to your Quotation Basket!`;

        return NextResponse.json({
          reply,
          recommendations,
          parsed,
        });
      }
    }

    // 2. FAQ Matching
    let faqsList: any[] = [];
    try {
      if (process.env.DATABASE_URL) {
        faqsList = await db.query.faqs.findMany();
      }
    } catch {
      // fallback
    }

    if (faqsList.length === 0) {
      // Static FAQ fallback
      faqsList = [
        {
          question: "What is the Minimum Order Quantity (MOQ)?",
          keywords: ["minimum", "order", "quantity", "moq", "fewest", "least", "pcs"],
          answer: "Our Minimum Order Quantities (MOQ) are: Umbrellas: 30 pcs, Tumblers: 30 pcs, T-Shirts: 40 pcs, Notebooks: 50 pcs, Tote Bags: 50 pcs, Ceramic Mugs: 50 pcs, Lanyards: 100 pcs, and Metal Pins: 100 pcs.",
        },
        {
          question: "How does logo customization and branding work?",
          keywords: ["customization", "logo", "branding", "print", "printing", "embroidery", "engraving"],
          answer: "We support Silkscreen, Laser Engraving, Full-Color Dye Sublimation, Heat Transfer / DTF, Blind Debossing, and High-Thread Embroidery. Upload your logo during quotation and our team prepares a digital approval proof.",
        },
        {
          question: "What are your production lead times?",
          keywords: ["lead time", "turnaround", "production time", "days", "schedule", "how long"],
          answer: "Standard production lead times: Lanyards & Mugs: 5-8 business days; Notebooks & Tote Bags: 7-10 business days; Tumblers: 7-12 business days; T-Shirts & Umbrellas: 10-14 business days; Lapel Pins: 12-16 business days.",
        },
        {
          question: "What payment methods are supported?",
          keywords: ["payment", "methods", "pay", "gcash", "bank transfer", "bdo", "bpi", "cod"],
          answer: "We support Bank Transfer (BDO, BPI corporate accounts), GCash Business QR, and Cash on Delivery (COD for Metro Manila repeat corporate accounts). Payment is simulated in this web portal demo.",
        },
        {
          question: "What are your shipping rates?",
          keywords: ["shipping", "delivery", "rate", "cost", "fee", "metro manila", "provincial"],
          answer: "We ship nationwide across the Philippines! Flat estimated rates: Metro Manila (₱150, 2-3 days), Luzon Provincial (₱250, 4-6 days), Visayas (₱350, 6-8 days), and Mindanao (₱400, 7-10 days).",
        },
      ];
    }

    const faqMatch = findBestFaqMatch(trimmed, faqsList);
    if (faqMatch && faqMatch.score >= 0.35) {
      return NextResponse.json({
        reply: faqMatch.faq.answer,
        recommendations: [],
      });
    }

    // 3. Fallback when out of scope or unconfident
    return NextResponse.json({
      reply: `I cannot confirm an exact answer for that question based on our current catalog and FAQs. To make sure you get accurate specifications and wholesale rates, please contact our corporate sales team at miximizemarketing@gmail.com or submit an inquiry using our Contact form.`,
      recommendations: [],
      escalateToAdmin: true,
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to process query" }, { status: 500 });
  }
}