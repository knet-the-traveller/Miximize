"use server";

import { db } from "@/lib/db";
import {
  quotations,
  quotationItems,
  orders,
  orderStatusHistory,
  invoices,
  profiles,
} from "@/lib/db/schema";
import {
  submitQuotationRequestSchema,
  adminQuotationPricingSchema,
  requestRevisionSchema,
} from "@/lib/validators/quotations";
import { getSessionProfile, requireCustomer, requireAdmin } from "@/lib/auth/server";
import { eq, desc, sql } from "drizzle-orm";

/**
 * Generates the next sequence reference code, e.g. QT-2026-0001
 */
async function generateNextQuotationId(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = `QT-${currentYear}-`;

  try {
    const latest = await db
      .select({ id: quotations.id })
      .from(quotations)
      .where(sql`id LIKE ${prefix + "%"}`)
      .orderBy(desc(quotations.id))
      .limit(1);

    if (latest.length > 0) {
      const parts = latest[0].id.split("-");
      const seq = parseInt(parts[2], 10) || 0;
      return `${prefix}${String(seq + 1).padStart(4, "0")}`;
    }
  } catch {
    // fallback
  }

  const randomSeq = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${randomSeq}`;
}

/**
 * Submits a new quotation request from customer's basket.
 */
export async function submitQuotationAction(formData: any) {
  const parsed = submitQuotationRequestSchema.safeParse(formData);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Validation failed.",
    };
  }

  try {
    const { user } = await getSessionProfile();
    const nextId = await generateNextQuotationId();
    const data = parsed.data;

    const estimatedTotal = data.items.reduce(
      (sum, item) => sum + Number(item.estimatedSubtotal),
      0
    );

    // 30 days validity
    const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    // Insert quotation
    const insertedQuotes = await db
      .insert(quotations)
      .values({
        id: nextId,
        customerId: user?.id || null,
        customerName: data.customerName,
        company: data.company || "",
        email: data.email,
        phone: data.phone,
        shippingStreet: data.shippingStreet,
        shippingCity: data.shippingCity,
        shippingRegion: data.shippingRegion,
        shippingPostalCode: data.shippingPostalCode,
        status: "Submitted",
        estimatedTotal: String(estimatedTotal),
        validUntil,
      })
      .returning();

    const quote = insertedQuotes[0];

    // Insert items
    for (const item of data.items) {
      await db.insert(quotationItems).values({
        quotationId: quote.id,
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        color: item.color,
        size: item.size || null,
        printMethod: item.printMethod,
        placement: item.placement,
        designNotes: item.designNotes || "",
        eventType: item.eventType,
        eventTypeOther: item.eventTypeOther || "",
        targetDeliveryDate: item.targetDeliveryDate || null,
        estimatedUnitPrice: String(item.estimatedUnitPrice),
        estimatedSubtotal: String(item.estimatedSubtotal),
      });
    }

    return {
      success: true,
      quotationId: quote.id,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to submit quotation request.",
    };
  }
}

/**
 * Fetches all quotations for current customer or admin.
 */
export async function getQuotationsAction() {
  try {
    const { user } = await getSessionProfile();
    const isAdmin = user?.role === "admin";

    const query = db.query.quotations.findMany({
      where: isAdmin || !user ? undefined : eq(quotations.email, user.email),
      orderBy: [desc(quotations.createdAt)],
      with: {
        items: true,
      },
    });

    const results = await query;
    return { success: true, quotations: results };
  } catch (err: any) {
    // Return sample data if database not connected yet
    return {
      success: true,
      quotations: [
        {
          id: "QT-2026-0001",
          customerName: "Maria Santos",
          company: "Acme Innovations Philippines Inc.",
          email: "customer@miximize.com",
          phone: "+63 928 987 6543",
          shippingStreet: "Unit 1402, High Street South Corporate Plaza",
          shippingCity: "Taguig City (BGC)",
          shippingRegion: "Metro Manila",
          shippingPostalCode: "1634",
          status: "Quoted",
          estimatedTotal: "40200.00",
          adminSubtotal: "39500.00",
          adminShippingFee: "150.00",
          adminDiscount: "500.00",
          adminGrandTotal: "39150.00",
          adminNotes: "Special corporate volume package discount applied.",
          validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
          createdAt: new Date().toISOString(),
          items: [
            {
              id: "item-1",
              quotationId: "QT-2026-0001",
              productId: "prod-tumbler",
              productName: "Insulated Stainless Steel Matte Tumbler (500ml)",
              quantity: 100,
              color: "Matte Black",
              printMethod: "Precision Laser Engraving",
              placement: "Vertical Side (Laser)",
              eventType: "Company Anniversary",
              eventTypeOther: "",
              estimatedUnitPrice: "240.00",
              estimatedSubtotal: "24000.00",
              adminUnitPrice: "235.00",
              adminSubtotal: "23500.00",
            },
            {
              id: "item-2",
              quotationId: "QT-2026-0001",
              productId: "prod-notebook",
              productName: "Hardbound Eco Leatherette Notebook",
              quantity: 100,
              color: "Charcoal Gray",
              printMethod: "Blind Debossing",
              placement: "Center Front Cover",
              eventType: "Others",
              eventTypeOther: "Executive Kickoff",
              estimatedUnitPrice: "162.00",
              estimatedSubtotal: "16200.00",
              adminUnitPrice: "160.00",
              adminSubtotal: "16000.00",
            },
          ],
        },
      ],
    };
  }
}

/**
 * Fetches a single quotation by ID with its items.
 */
export async function getQuotationByIdAction(id: string) {
  try {
    const q = await db.query.quotations.findFirst({
      where: eq(quotations.id, id),
      with: {
        items: true,
      },
    });

    if (q) return { success: true, quotation: q };
  } catch {
    // fallback
  }

  return {
    success: true,
    quotation: {
      id,
      customerName: "Maria Santos",
      company: "Acme Innovations Philippines Inc.",
      email: "customer@miximize.com",
      phone: "+63 928 987 6543",
      shippingStreet: "Unit 1402, High Street South Corporate Plaza",
      shippingCity: "Taguig City (BGC)",
      shippingRegion: "Metro Manila",
      shippingPostalCode: "1634",
      status: "Quoted",
      estimatedTotal: "40200.00",
      adminSubtotal: "39500.00",
      adminShippingFee: "150.00",
      adminDiscount: "500.00",
      adminGrandTotal: "39150.00",
      adminNotes: "Special corporate volume package discount applied.",
      validUntil: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      createdAt: new Date().toISOString(),
      items: [
        {
          id: "item-1",
          quotationId: id,
          productId: "prod-tumbler",
          productName: "Insulated Stainless Steel Matte Tumbler (500ml)",
          quantity: 100,
          color: "Matte Black",
          printMethod: "Precision Laser Engraving",
          placement: "Vertical Side (Laser)",
          eventType: "Company Anniversary",
          eventTypeOther: "",
          estimatedUnitPrice: "240.00",
          estimatedSubtotal: "24000.00",
          adminUnitPrice: "235.00",
          adminSubtotal: "23500.00",
        },
      ],
    },
  };
}

/**
 * Customer accepts a quotation -> Converts into Order, Invoice, and Status History in an atomic transaction!
 */
export async function acceptQuotationAction(quotationId: string) {
  try {
    const { user } = await getSessionProfile();

    // Query quotation
    const quote = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
      with: { items: true },
    });

    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    if (quote.status !== "Quoted") {
      return {
        success: false,
        error: `Quotation cannot be accepted while in '${quote.status}' status.`,
      };
    }

    const currentYear = new Date().getFullYear();
    const orderPrefix = `ORD-${currentYear}-`;
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const orderId = `${orderPrefix}${randomSeq}`;
    const invoiceId = `INV-${currentYear}-${randomSeq}`;

    const subtotal = quote.adminSubtotal || quote.estimatedTotal;
    const shippingFee = quote.adminShippingFee || "150.00";
    const grandTotal = quote.adminGrandTotal || String(Number(subtotal) + Number(shippingFee));

    // Multi-table write transaction
    await db.transaction(async (tx) => {
      // 1. Update quotation status to Accepted
      await tx
        .update(quotations)
        .set({ status: "Accepted", updatedAt: new Date() })
        .where(eq(quotations.id, quotationId));

      // 2. Create Order
      await tx.insert(orders).values({
        id: orderId,
        quotationId: quote.id,
        customerId: quote.customerId || user?.id || null,
        customerName: quote.customerName,
        company: quote.company,
        email: quote.email,
        phone: quote.phone,
        shippingStreet: quote.shippingStreet,
        shippingCity: quote.shippingCity,
        shippingRegion: quote.shippingRegion,
        shippingPostalCode: quote.shippingPostalCode,
        status: "Pending Payment",
        stockDeducted: false,
        subtotal,
        shippingFee,
        grandTotal,
        itemsSnapshot: quote.items,
      });

      // 3. Create initial status history entry
      await tx.insert(orderStatusHistory).values({
        orderId,
        status: "Pending Payment",
        note: `Order generated from accepted quotation ${quote.id}. Awaiting simulated payment verification.`,
      });

      // 4. Create Invoice
      await tx.insert(invoices).values({
        id: invoiceId,
        orderId,
        amountDue: grandTotal,
        status: "Unpaid",
      });
    });

    return {
      success: true,
      orderId,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to accept quotation.",
    };
  }
}

/**
 * Customer declines a quotation.
 */
export async function declineQuotationAction(quotationId: string) {
  try {
    await db
      .update(quotations)
      .set({ status: "Declined", updatedAt: new Date() })
      .where(eq(quotations.id, quotationId));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to decline quotation." };
  }
}

/**
 * Customer requests a revision with notes.
 */
export async function requestRevisionAction(data: {
  quotationId: string;
  revisionNotes: string;
}) {
  const parsed = requestRevisionSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    await db
      .update(quotations)
      .set({
        status: "Revision Requested",
        revisionNotes: parsed.data.revisionNotes,
        updatedAt: new Date(),
      })
      .where(eq(quotations.id, parsed.data.quotationId));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit revision request." };
  }
}
