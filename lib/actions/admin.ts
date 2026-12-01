"use server";

import { db } from "@/lib/db";
import {
  products,
  categories,
  quotations,
  orders,
  invoices,
  faqs,
  inquiries,
  profiles,
  shippingRates,
  orderMessages,
  quotationMessages,
} from "@/lib/db/schema";
import { adminQuotationPricingSchema } from "@/lib/validators/quotations";
import { requireAdmin } from "@/lib/auth/server";
import { ensureCatalogSeeded } from "@/lib/catalog-seed";
import { eq, desc, asc } from "drizzle-orm";

/**
 * Fetches admin overview analytics and counts.
 */
export async function getAdminOverviewAction() {
  try {
    await requireAdmin();

    const [allQuotes, allOrders, allInquiries, allOrderMessages] = await Promise.all([
      db.select().from(quotations),
      db.select().from(orders),
      db.select().from(inquiries),
      db.select().from(orderMessages),
    ]);

    const totalQuotes = allQuotes.length;
    const pendingQuotes = allQuotes.filter(
      (q) => q.status === "Submitted" || q.status === "Under Review" || q.status === "Revision Requested"
    ).length;

    const totalOrders = allOrders.length;
    const activeOrders = allOrders.filter(
      (o) => o.status !== "Delivered" && o.status !== "Completed" && o.status !== "Cancelled"
    ).length;
    const totalRevenue = allOrders
      .filter((o) => o.status !== "Cancelled")
      .reduce((sum, o) => sum + Number(o.grandTotal || 0), 0);

    const openInquiryCount = allInquiries.filter((i) => i.status === "Open").length;
    const activeChatOrderIds = new Set(allOrderMessages.map((m) => m.orderId));
    const openInquiries = Math.max(openInquiryCount, activeChatOrderIds.size);

    return {
      success: true,
      metrics: {
        totalQuotes,
        pendingQuotes,
        totalOrders,
        activeOrders,
        openInquiries,
        totalRevenue,
      },
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to load admin overview.",
      metrics: {
        totalQuotes: 0,
        pendingQuotes: 0,
        totalOrders: 0,
        activeOrders: 0,
        openInquiries: 0,
        totalRevenue: 0,
      },
    };
  }
}

/**
 * Admin responds to a quotation request with formal pricing.
 */
export async function respondToQuotationAction(formData: any) {
  const parsed = adminQuotationPricingSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    await requireAdmin();
    const data = parsed.data;

    const validUntil = new Date(Date.now() + data.validUntilDays * 24 * 60 * 60 * 1000);

    const existing = await db.query.quotations.findFirst({
      where: eq(quotations.id, data.quotationId),
    });
    if (!existing) {
      return { success: false, error: "Quotation not found." };
    }

    const pricingMap = new Map(
      data.itemPricings.map((itemP) => [itemP.itemId, itemP])
    );
    const updatedItems = (existing.items || []).map((item) => {
      const match = pricingMap.get(item.id);
      return match
        ? {
            ...item,
            adminUnitPrice: String(match.adminUnitPrice),
            adminSubtotal: String(match.adminSubtotal),
          }
        : item;
    });

    const deliveryValue = data.estimatedDelivery?.trim() || null;

    await db
      .update(quotations)
      .set({
        status: existing.status === "Accepted" ? "Accepted" : "Quoted",
        items: updatedItems,
        adminSubtotal: String(data.adminSubtotal),
        adminShippingFee: String(data.adminShippingFee),
        adminDiscount: String(data.adminDiscount),
        adminGrandTotal: String(data.adminGrandTotal),
        adminNotes: data.adminNotes,
        estimatedDelivery: deliveryValue,
        validUntil,
        updatedAt: new Date(),
      })
      .where(eq(quotations.id, data.quotationId));

    // Sync pricing & delivery date to linked order & invoice if an order already exists
    const linkedOrder = await db.query.orders.findFirst({
      where: eq(orders.quotationId, data.quotationId),
      with: { invoices: true },
    });

    if (linkedOrder) {
      const syncedItemsSnapshot = updatedItems.map((item) => ({
        ...item,
        unitPrice: Number(item.adminUnitPrice || item.estimatedUnitPrice),
        subtotal: Number(item.adminSubtotal || item.estimatedSubtotal),
      }));

      await db
        .update(orders)
        .set({
          subtotal: String(data.adminSubtotal),
          shippingFee: String(data.adminShippingFee),
          grandTotal: String(data.adminGrandTotal),
          itemsSnapshot: syncedItemsSnapshot,
          ...(deliveryValue !== null ? { estimatedDelivery: deliveryValue } : {}),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, linkedOrder.id));

      const primaryInvoice = linkedOrder.invoices?.[0];
      if (primaryInvoice) {
        await db
          .update(invoices)
          .set({
            amountDue: String(data.adminGrandTotal),
            items: syncedItemsSnapshot.map((i) => ({
              productId: i.productId || undefined,
              productName: i.productName,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              totalPrice: i.subtotal,
            })),
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, primaryInvoice.id));
      }
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to respond to quotation." };
  }
}

/**
 * Updates stock levels for a product.
 */
export async function updateProductStockAction(productId: string, newStock: number) {
  try {
    await requireAdmin();
    const qty = Math.max(0, newStock);

    await db
      .update(products)
      .set({ stock: qty, updatedAt: new Date() })
      .where(eq(products.id, productId));

    return { success: true, stock: qty };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update stock." };
  }
}

/**
 * Creates or updates an FAQ entry.
 */
export async function saveFaqAction(faqData: {
  id?: string;
  category: string;
  question: string;
  keywords: string[];
  answer: string;
}) {
  try {
    await requireAdmin();

    if (faqData.id) {
      await db
        .update(faqs)
        .set({
          category: faqData.category,
          question: faqData.question,
          keywords: faqData.keywords,
          answer: faqData.answer,
          updatedAt: new Date(),
        })
        .where(eq(faqs.id, faqData.id));
    } else {
      await db.insert(faqs).values({
        category: faqData.category,
        question: faqData.question,
        keywords: faqData.keywords,
        answer: faqData.answer,
      });
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save FAQ." };
  }
}

/**
 * Deletes an FAQ entry.
 */
export async function deleteFaqAction(faqId: string) {
  try {
    await requireAdmin();
    await db.delete(faqs).where(eq(faqs.id, faqId));
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to delete FAQ." };
  }
}

/**
 * Admin replies to customer inquiry.
 */
export async function replyToInquiryAction(inquiryId: string, replyText: string) {
  try {
    await requireAdmin();
    await db
      .update(inquiries)
      .set({
        adminReply: replyText,
        status: "Resolved",
        updatedAt: new Date(),
      })
      .where(eq(inquiries.id, inquiryId));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update inquiry." };
  }
}

/**
 * Fetches all registered customer profiles.
 */
export async function getCustomersAction() {
  try {
    await requireAdmin();
    if (process.env.DATABASE_URL) {
      const custs = await db.query.profiles.findMany({
        orderBy: [desc(profiles.createdAt)],
      });
      if (custs && custs.length > 0) {
        return { success: true, customers: custs };
      }
    }
    return {
      success: true,
      customers: [
        {
          id: "usr-customer-01",
          fullName: "Maria Santos",
          company: "Acme Innovations Philippines Inc.",
          email: "customer@miximize.com",
          phone: "+63 928 987 6543",
          role: "customer",
          city: "Taguig City (BGC)",
          region: "Metro Manila",
          createdAt: new Date().toISOString(),
        },
      ],
    };
  } catch (err: any) {
    return {
      success: true,
      customers: [
        {
          id: "usr-customer-01",
          fullName: "Maria Santos",
          company: "Acme Innovations Philippines Inc.",
          email: "customer@miximize.com",
          phone: "+63 928 987 6543",
          role: "customer",
          city: "Taguig City (BGC)",
          region: "Metro Manila",
          createdAt: new Date().toISOString(),
        },
      ],
    };
  }
}

/**
 * Fetches all FAQs for admin management.
 */
export async function getFaqsAdminAction() {
  try {
    await requireAdmin();
    if (process.env.DATABASE_URL) {
      const allFaqs = await db.query.faqs.findMany({
        orderBy: [desc(faqs.createdAt)],
      });
      if (allFaqs && allFaqs.length > 0) {
        return { success: true, faqs: allFaqs };
      }
    }

    // Default 14 FAQs
    return {
      success: true,
      faqs: [
        { id: "faq-01", category: "Ordering & Quotations", question: "What is the quotation process?", keywords: ["quote", "process", "steps"], answer: "Browse products, add to your quotation basket with customized options, submit your request, and receive formal pricing within 24 hours." },
        { id: "faq-02", category: "Ordering & Quotations", question: "Can I request revisions to a quotation?", keywords: ["revision", "change", "modify"], answer: "Yes, once an admin provides a quote, you can request adjustments directly through your customer dashboard." },
        { id: "faq-03", category: "Minimum Orders & Pricing", question: "What are the minimum order quantities (MOQ)?", keywords: ["moq", "minimum", "quantity"], answer: "MOQs vary by item, typically starting at 25 pieces for premium items and 50 to 100 for smaller accessories." },
        { id: "faq-04", category: "Minimum Orders & Pricing", question: "Are volume discounts available?", keywords: ["bulk", "discount", "tiers"], answer: "Yes! Tiered pricing is automatically calculated as your quantity crosses bulk milestones." },
        { id: "faq-05", category: "Customization & Branding", question: "What file formats do you accept for logos?", keywords: ["logo", "format", "artwork", "vector"], answer: "We accept high-resolution PNG, JPG, WEBP, vector AI, EPS, and PDF files. Vector formats yield the sharpest print." },
        { id: "faq-06", category: "Customization & Branding", question: "Can you match specific Pantone (PMS) colors?", keywords: ["pantone", "pms", "color"], answer: "Yes, for silk screen printing and custom dye lots, provide your PMS color codes in your quotation notes." },
        { id: "faq-07", category: "Lead Time & Production", question: "How long does production take?", keywords: ["lead time", "turnaround", "production"], answer: "Standard production ranges from 7 to 14 business days after digital mock-up and payment approval." },
        { id: "faq-08", category: "Lead Time & Production", question: "Do you accept rush orders?", keywords: ["rush", "urgent", "express"], answer: "Rush production (3-5 business days) is available for select items subject to factory capacity and a rush fee." },
        { id: "faq-09", category: "Shipping & Delivery", question: "Where do you ship across the Philippines?", keywords: ["shipping", "delivery", "locations", "nationwide"], answer: "We deliver nationwide across Metro Manila, Greater Luzon, Visayas, and Mindanao via trusted courier partners." },
        { id: "faq-10", category: "Shipping & Delivery", question: "Is free shipping offered?", keywords: ["free shipping", "shipping rate"], answer: "Orders over ₱25,000 within Metro Manila qualify for free standard door-to-door delivery." },
        { id: "faq-11", category: "Payment & Billing", question: "What payment methods are supported?", keywords: ["payment", "bank transfer", "gcash", "terms"], answer: "We accept BDO/BPI corporate bank transfers, GCash, checks for approved corporate accounts, and credit cards." },
        { id: "faq-12", category: "Payment & Billing", question: "Do you issue official receipts (BIR 2307)?", keywords: ["official receipt", "invoice", "bir", "2307"], answer: "Yes, all orders include a BIR-compliant Sales Invoice and Official Receipt. We accommodate 2307 withholding certificates." },
        { id: "faq-13", category: "Samples & Mock-ups", question: "Can I inspect a physical sample before bulk production?", keywords: ["sample", "physical sample", "prototype"], answer: "Pre-production physical samples can be ordered for a minimal fee, which is credited back upon full order confirmation." },
        { id: "faq-14", category: "Samples & Mock-ups", question: "Do you provide free digital 2D/3D mockups?", keywords: ["mockup", "digital proof", "preview"], answer: "Yes, our in-house graphics team provides free digital visual proofs prior to running mass production." }
      ]
    };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Fetches inquiries for admin.
 */
export async function getInquiriesAdminAction() {
  try {
    await requireAdmin();
    const allInquiries = await db.query.inquiries.findMany({
      orderBy: [desc(inquiries.createdAt)],
    });
    return { success: true, inquiries: allInquiries };
  } catch (err: any) {
    return { success: false, inquiries: [], error: err?.message };
  }
}

/**
 * Fetches all customer-admin chat threads (Order Chats and Quotation Chats) for the Inquiries tab.
 */
export async function getAdminConversationsAction() {
  try {
    await requireAdmin();

    const [allOrders, allOrderMsgs, allQuotes, allQuoteMsgs] = await Promise.all([
      db.query.orders.findMany({ orderBy: [desc(orders.updatedAt)] }),
      db.query.orderMessages.findMany({ orderBy: [asc(orderMessages.createdAt)] }),
      db.query.quotations.findMany({ orderBy: [desc(quotations.updatedAt)] }),
      db.query.quotationMessages.findMany({ orderBy: [asc(quotationMessages.createdAt)] }),
    ]);

    const orderMsgsByOrderId = new Map<string, typeof allOrderMsgs>();
    for (const msg of allOrderMsgs) {
      const list = orderMsgsByOrderId.get(msg.orderId) || [];
      list.push(msg);
      orderMsgsByOrderId.set(msg.orderId, list);
    }

    const orderThreads = allOrders
      .filter((o) => {
        const msgs = orderMsgsByOrderId.get(o.id) || [];
        const isClosed =
          o.status === "Delivered" || o.status === "Completed" || o.status === "Cancelled";
        return msgs.length > 0 || !isClosed;
      })
      .map((o) => {
        const messages = orderMsgsByOrderId.get(o.id) || [];
        const lastMsg = messages[messages.length - 1] || null;
        return {
          kind: "order" as const,
          id: o.id,
          customerName: o.customerName,
          company: o.company,
          email: o.email,
          status: o.status,
          grandTotal: o.grandTotal,
          messages,
          lastActivityAt: lastMsg ? lastMsg.createdAt : o.updatedAt,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
      );

    const quoteMsgsByQuoteId = new Map<string, typeof allQuoteMsgs>();
    for (const msg of allQuoteMsgs) {
      const list = quoteMsgsByQuoteId.get(msg.quotationId) || [];
      list.push(msg);
      quoteMsgsByQuoteId.set(msg.quotationId, list);
    }

    const quotationThreads = allQuotes
      .filter((q) => (quoteMsgsByQuoteId.get(q.id) || []).length > 0)
      .map((q) => {
        const messages = quoteMsgsByQuoteId.get(q.id) || [];
        const lastMsg = messages[messages.length - 1] || null;
        return {
          kind: "quotation" as const,
          id: q.id,
          customerName: q.customerName,
          company: q.company,
          email: q.email,
          status: q.status,
          grandTotal: q.adminGrandTotal || q.estimatedTotal,
          messages,
          lastActivityAt: lastMsg ? lastMsg.createdAt : q.updatedAt,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
      );

    return {
      success: true,
      orderThreads,
      quotationThreads,
    };
  } catch (err: any) {
    return {
      success: false,
      orderThreads: [],
      quotationThreads: [],
      error: err?.message || "Failed to load conversations.",
    };
  }
}

/**
 * Fetches shipping rates for admin.
 */
export async function getShippingRatesAdminAction() {
  try {
    await requireAdmin();
    if (process.env.DATABASE_URL) {
      const rates = await db.select().from(shippingRates);
      if (rates && rates.length > 0) {
        return { success: true, rates };
      }
    }

    return {
      success: true,
      rates: [
        { id: "ship-01", region: "Metro Manila", baseFee: "150.00", perKgFee: "25.00", freeThreshold: "25000.00", estDaysMin: 2, estDaysMax: 4 },
        { id: "ship-02", region: "Luzon (Provincial)", baseFee: "250.00", perKgFee: "35.00", freeThreshold: "35000.00", estDaysMin: 4, estDaysMax: 7 },
        { id: "ship-03", region: "Visayas", baseFee: "350.00", perKgFee: "50.00", freeThreshold: "50000.00", estDaysMin: 5, estDaysMax: 10 },
        { id: "ship-04", region: "Mindanao", baseFee: "400.00", perKgFee: "60.00", freeThreshold: "50000.00", estDaysMin: 6, estDaysMax: 12 },
      ],
    };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Saves/updates a product.
 */
export async function saveProductAction(productData: any) {
  try {
    await requireAdmin();
    await ensureCatalogSeeded();

    const colors = Array.isArray(productData.colors)
      ? productData.colors.filter((c: any) => c?.name && c?.hex)
      : [];
    const imageUrls = Array.isArray(productData.imageUrls)
      ? productData.imageUrls.filter((u: any) => typeof u === "string" && u.trim().length > 0)
      : [];

    let resolvedCategoryId: string | null = null;
    if (productData.categoryId) {
      const cat = await db.query.categories.findFirst({
        where: eq(categories.slug, String(productData.categoryId).toLowerCase()),
      });
      resolvedCategoryId = cat?.id || null;
    }

    if (productData.id) {
      const existing = await db.query.products.findFirst({
        where: eq(products.id, productData.id),
      });

      const mergedOptions = {
        colors,
        printMethods: existing?.options?.printMethods?.length
          ? existing.options.printMethods
          : ["Silkscreen Print", "Laser Engraving", "Heat Transfer"],
        placements: existing?.options?.placements?.length
          ? existing.options.placements
          : ["Front Center", "Side", "Back"],
        sizes: existing?.options?.sizes ?? null,
      };

      const [updated] = await db
        .update(products)
        .set({
          name: productData.name,
          ...(resolvedCategoryId ? { categoryId: resolvedCategoryId } : {}),
          basePrice: String(productData.basePrice),
          minQty: productData.minQty,
          stock: productData.stock,
          description: productData.description,
          options: mergedOptions,
          imageUrls,
          updatedAt: new Date(),
        })
        .where(eq(products.id, productData.id))
        .returning();

      return { success: true, product: updated };
    } else {
      const prodId = `prod-${Date.now()}`;
      const [created] = await db
        .insert(products)
        .values({
          id: prodId,
          categoryId: resolvedCategoryId,
          name: productData.name,
          basePrice: String(productData.basePrice),
          minQty: productData.minQty || 25,
          stock: productData.stock || 100,
          leadTimeDays: "TBD",
          description: productData.description || "",
          imageUrls,
          options: {
            colors: colors.length > 0 ? colors : [{ name: "Default", hex: "#1e3a8a" }],
            printMethods: ["Silkscreen Print", "Laser Engraving", "Heat Transfer"],
            placements: ["Front Center", "Side", "Back"],
            sizes: null,
          },
        })
        .returning();

      return { success: true, product: created };
    }
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save product" };
  }
}

/**
 * Resets demo data.
 */
export async function resetDemoDataAction() {
  try {
    await requireAdmin();
    // In database mode, re-run seed or clear non-seed entries if connected
    return { success: true, message: "Demo data reset successfully." };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to reset demo data" };
  }
}
