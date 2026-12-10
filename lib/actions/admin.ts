"use server";

import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  faqs,
  inquiries,
  invoices,
  orderMessages,
  orders,
  profiles,
  quotationMessages,
  quotations,
  uploads,
  type QuotationHistoryEntry,
} from "@/lib/db/schema";
import { EMPTY_METRICS, getQuotationDisplayStatus } from "@/components/admin/types";
import { adminQuotationPricingSchema } from "@/lib/validators/quotations";
import { requireAdmin } from "@/lib/auth/server";
import { publishChatMessage, publishEntityUpdate } from "@/lib/chat-events";
import { generateAccessToken } from "@/lib/auth/client-token";
import { formatDate, formatPHP } from "@/lib/utils";
import {
  collectItemUploadIds,
  extractReferenceImagesFromItems,
  getOrCreateBusinessMetrics,
  sweepExpiredAndDeclinedQuotations,
} from "@/lib/chat-media";

const DEFAULT_FAQS = [
  { id: "faq-01", category: "Ordering & Quotations", question: "What is the quotation process?", keywords: ["quote", "process", "steps"], answer: "Browse products, add to your quotation basket with customized options, submit your request, and receive formal pricing within 24 hours." },
  { id: "faq-02", category: "Ordering & Quotations", question: "Can I request revisions to a quotation?", keywords: ["revision", "change", "modify"], answer: "Yes, once an admin provides a quote, you can request adjustments directly through your customer dashboard." },
  { id: "faq-03", category: "Minimum Orders & Pricing", question: "What are the minimum order quantities (MOQ)?", keywords: ["moq", "minimum", "quantity"], answer: "MOQs vary by item, typically starting at 25 pieces for premium items and 50 to 100 for smaller accessories." },
  { id: "faq-04", category: "Minimum Orders & Pricing", question: "Are volume discounts available?", keywords: ["bulk", "discount", "tiers"], answer: "Yes! Volume discounts can be manually applied by our team when reviewing your quotation." },
  { id: "faq-05", category: "Customization & Branding", question: "What file formats do you accept for logos?", keywords: ["logo", "format", "artwork", "vector"], answer: "We accept high-resolution PNG, JPG, WEBP, vector AI, EPS, and PDF files. Vector formats yield the sharpest print." },
  { id: "faq-06", category: "Customization & Branding", question: "Can you match specific Pantone (PMS) colors?", keywords: ["pantone", "pms", "color"], answer: "Yes, for silk screen printing and custom dye lots, provide your PMS color codes in your quotation notes." },
  { id: "faq-07", category: "Lead Time & Production", question: "How long does production take?", keywords: ["lead time", "turnaround", "production"], answer: "Standard production ranges from 7 to 14 business days after digital mock-up and payment approval." },
  { id: "faq-08", category: "Lead Time & Production", question: "Do you accept rush orders?", keywords: ["rush", "urgent", "express"], answer: "Rush production (3-5 business days) is available for select items subject to factory capacity and a rush fee." },
  { id: "faq-09", category: "Shipping & Delivery", question: "Where do you ship across the Philippines?", keywords: ["shipping", "delivery", "locations", "nationwide"], answer: "We deliver nationwide across Metro Manila, Greater Luzon, Visayas, and Mindanao via trusted courier partners." },
  { id: "faq-10", category: "Shipping & Delivery", question: "Is free shipping offered?", keywords: ["free shipping", "shipping rate"], answer: "Orders over ₱25,000 within Metro Manila qualify for free standard door-to-door delivery." },
  { id: "faq-11", category: "Payment & Billing", question: "What payment methods are supported?", keywords: ["payment", "bank transfer", "gcash", "terms"], answer: "We accept BDO/BPI corporate bank transfers, GCash, checks for approved corporate accounts, and credit cards." },
  { id: "faq-12", category: "Payment & Billing", question: "Do you issue official receipts (BIR 2307)?", keywords: ["official receipt", "invoice", "bir", "2307"], answer: "Yes, all orders include a BIR-compliant Sales Invoice and Official Receipt. We accommodate 2307 withholding certificates." },
  { id: "faq-13", category: "Samples & Mock-ups", question: "Can I inspect a physical sample before bulk production?", keywords: ["sample", "physical sample", "prototype"], answer: "Pre-production physical samples can be ordered for a minimal fee, which is credited back upon full order confirmation." },
  { id: "faq-14", category: "Samples & Mock-ups", question: "Do you provide free digital 2D/3D mockups?", keywords: ["mockup", "digital proof", "preview"], answer: "Yes, our in-house graphics team provides free digital visual proofs prior to running mass production." },
];

const ACTIVE_PIPELINE_STAGES = [
  "Agreement and Purchase Order",
  "Pre-Production",
  "Payment",
  "Mass Production",
  "Delivery",
] as const;

/**
 * Fetches admin overview analytics and counts.
 */
export async function getAdminOverviewAction() {
  try {
    await requireAdmin();
    await sweepExpiredAndDeclinedQuotations().catch(() => 0);

    const [
      quoteAggRows,
      orderStatusRows,
      inquiryAggRows,
      chatAggRows,
      quoteChatAggRows,
      adminCountRows,
      persistedMetrics,
      recentOrders,
      recentQuotes,
      recentInquiries,
    ] = await Promise.all([
      db
        .select({
          totalLiveQuotes: sql<number>`count(*)::int`,
          pendingQuotes: sql<number>`count(*) filter (where ${quotations.status} in ('Submitted', 'Under Review', 'Revision Requested'))::int`,
          acceptedQuotes: sql<number>`count(*) filter (where ${quotations.status} = 'Accepted')::int`,
          liveDeclinedQuotes: sql<number>`count(*) filter (where ${quotations.status} = 'Declined')::int`,
          expiringQuotes: sql<number>`count(*) filter (where ${quotations.status} in ('Submitted', 'Under Review', 'Quoted', 'Revision Requested') and ${quotations.validUntil} is not null and ${quotations.validUntil} between now() and now() + interval '48 hours')::int`,
        })
        .from(quotations),
      db
        .select({
          status: orders.status,
          count: sql<number>`count(*)::int`,
          revenue: sql<number>`coalesce(sum(${orders.grandTotal}::numeric), 0)::double precision`,
          archivedCancelledCount: sql<number>`count(*) filter (where ${orders.status} = 'Archive' and coalesce(${orders.history}::text, '') like '%Order archived from Cancelled%')::int`,
          archivedCancelledRevenue: sql<number>`coalesce(sum(${orders.grandTotal}::numeric) filter (where ${orders.status} = 'Archive' and coalesce(${orders.history}::text, '') like '%Order archived from Cancelled%'), 0)::double precision`,
          pendingReviews: sql<number>`count(*) filter (where ${orders.customerReview} is not null and coalesce((${orders.customerReview}->>'approvedForPublic')::boolean, false) = false and coalesce(${orders.customerReview}->>'commentRemovedAt', '') = '')::int`,
        })
        .from(orders)
        .groupBy(orders.status),
      db
        .select({
          openInquiryCount: sql<number>`count(*) filter (where ${inquiries.status} = 'Open')::int`,
        })
        .from(inquiries),
      db
        .select({
          activeChatOrderCount: sql<number>`count(distinct ${orderMessages.orderId}) filter (where ${orderMessages.senderRole} = 'customer')::int`,
        })
        .from(orderMessages),
      db
        .select({
          activeChatQuoteCount: sql<number>`count(distinct ${quotationMessages.quotationId}) filter (where ${quotationMessages.senderRole} = 'customer' and ${quotationMessages.quotationId} not in (select ${orders.quotationId} from ${orders}))::int`,
        })
        .from(quotationMessages),
      db
        .select({
          adminsCount: sql<number>`count(*)::int`,
        })
        .from(profiles)
        .where(and(inArray(profiles.role, ["admin", "owner"]), isNull(profiles.accessRevokedAt))),
      getOrCreateBusinessMetrics(),
      db
        .select({
          id: orders.id,
          customerName: orders.customerName,
          company: orders.company,
          status: orders.status,
          updatedAt: orders.updatedAt,
        })
        .from(orders)
        .orderBy(desc(orders.updatedAt))
        .limit(6),
      db
        .select({
          id: quotations.id,
          customerName: quotations.customerName,
          company: quotations.company,
          status: quotations.status,
          updatedAt: quotations.updatedAt,
        })
        .from(quotations)
        .orderBy(desc(quotations.updatedAt))
        .limit(6),
      db
        .select({
          id: inquiries.id,
          referenceNo: inquiries.referenceNo,
          customerName: inquiries.customerName,
          subject: inquiries.subject,
          status: inquiries.status,
          updatedAt: inquiries.updatedAt,
        })
        .from(inquiries)
        .orderBy(desc(inquiries.updatedAt))
        .limit(6),
    ]);

    const quoteAgg = quoteAggRows[0];
    const byStatus = new Map(orderStatusRows.map((r) => [r.status, r]));
    const adminsCount = adminCountRows[0]?.adminsCount || 0;

    let totalOrders = 0;
    let activeOrders = 0;
    let liveRevenue = 0;
    let nonCancelledOrders = 0;
    let pendingReviewsCount = 0;

    for (const row of orderStatusRows) {
      totalOrders += row.count;
      pendingReviewsCount += row.pendingReviews;
      if (row.status === "Archive") {
        const nonCancelledArchivedCount = Math.max(0, row.count - (row.archivedCancelledCount || 0));
        const nonCancelledArchivedRevenue = Math.max(
          0,
          Number(row.revenue || 0) - Number(row.archivedCancelledRevenue || 0)
        );
        liveRevenue += nonCancelledArchivedRevenue;
        nonCancelledOrders += nonCancelledArchivedCount;
      } else if (row.status !== "Cancelled") {
        liveRevenue += Number(row.revenue || 0);
        nonCancelledOrders += row.count;
      }
      if (!["Completion", "Archive", "Cancelled"].includes(row.status)) {
        activeOrders += row.count;
      }
    }

    const archiveRow = byStatus.get("Archive");
    const archivedCancelledCount = archiveRow?.archivedCancelledCount || 0;
    const archivedCompletedCount = Math.max(0, (archiveRow?.count || 0) - archivedCancelledCount);

    const liveCompletedOrders =
      (byStatus.get("Completion")?.count || 0) + archivedCompletedCount;
    const liveCancelledOrders =
      (byStatus.get("Cancelled")?.count || 0) + archivedCancelledCount;
    const completedOrders = Math.max(liveCompletedOrders, persistedMetrics.completedOrdersCount || 0);
    const cancelledOrdersCount = Math.max(liveCancelledOrders, persistedMetrics.cancelledOrdersCount || 0);
    const pendingOrderActions =
      (byStatus.get("Agreement and Purchase Order")?.count || 0) +
      (byStatus.get("Payment")?.count || 0);

    const deletedDeclinedQuotesCount = persistedMetrics.declinedQuotesCount || 0;
    const liveDeclinedQuotesCount = quoteAgg?.liveDeclinedQuotes || 0;
    const declinedQuotesCount = liveDeclinedQuotesCount + deletedDeclinedQuotesCount;
    const expiredQuotesCount = persistedMetrics.expiredQuotesCount || 0;
    const acceptedQuotesCount = quoteAgg?.acceptedQuotes || 0;
    const expiringQuotesCount = quoteAgg?.expiringQuotes || 0;
    const totalQuotes =
      (quoteAgg?.totalLiveQuotes || 0) + deletedDeclinedQuotesCount + expiredQuotesCount;
    const pendingQuotes = quoteAgg?.pendingQuotes || 0;
    const declinedOrExpiredCount = declinedQuotesCount + expiredQuotesCount + cancelledOrdersCount;

    const totalRevenue = Math.max(liveRevenue, Number(persistedMetrics.totalCompletedRevenue || 0));
    const effectiveOrderCount = Math.max(nonCancelledOrders, completedOrders);
    const avgOrderValue = effectiveOrderCount > 0 ? totalRevenue / effectiveOrderCount : 0;
    const closedQuotes = acceptedQuotesCount + declinedQuotesCount + expiredQuotesCount;
    const conversionRate = closedQuotes > 0 ? Math.round((acceptedQuotesCount / closedQuotes) * 100) : 0;

    const activeCustomerChatCount =
      (chatAggRows[0]?.activeChatOrderCount || 0) +
      (quoteChatAggRows[0]?.activeChatQuoteCount || 0);
    const openInquiries = Math.max(
      inquiryAggRows[0]?.openInquiryCount || 0,
      activeCustomerChatCount
    );

    const orderPipeline = ACTIVE_PIPELINE_STAGES.map((status) => {
      const row = byStatus.get(status);
      return { status, count: row?.count || 0, revenue: Number(row?.revenue || 0) };
    });

    const recentQuoteIds = recentQuotes.map((q) => q.id);
    const recentQuoteOrders =
      recentQuoteIds.length > 0
        ? await db
            .select({ id: orders.id, quotationId: orders.quotationId, status: orders.status })
            .from(orders)
            .where(
              or(inArray(orders.quotationId, recentQuoteIds), inArray(orders.id, recentQuoteIds))
            )
        : [];
    const recentOrderByQuoteId = new Map<string, (typeof recentQuoteOrders)[number]>();
    for (const o of recentQuoteOrders) {
      if (o.quotationId) recentOrderByQuoteId.set(o.quotationId, o);
      if (!recentOrderByQuoteId.has(o.id)) recentOrderByQuoteId.set(o.id, o);
    }

    const recentActivity = [
      ...recentOrders.map((o) => ({
        id: `ord-${o.id}`,
        kind: "order" as const,
        title: o.id,
        subtitle: o.company ? `${o.customerName} · ${o.company}` : o.customerName,
        status: o.status,
        timestamp: o.updatedAt.toISOString(),
        tab: "orders" as const,
      })),
      ...recentQuotes.map((q) => ({
        id: `quo-${q.id}`,
        kind: "quotation" as const,
        title: q.id,
        subtitle: q.company ? `${q.customerName} · ${q.company}` : q.customerName,
        status: getQuotationDisplayStatus(q, recentOrderByQuoteId.get(q.id)),
        timestamp: q.updatedAt.toISOString(),
        tab: "quotations" as const,
      })),
      ...recentInquiries.map((i) => ({
        id: `inq-${i.id}`,
        kind: "inquiry" as const,
        title: i.referenceNo || i.subject,
        subtitle: i.referenceNo ? `${i.customerName} · ${i.subject}` : i.customerName,
        status: i.status,
        timestamp: i.updatedAt.toISOString(),
        tab: "inquiries" as const,
      })),
    ]
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
      .slice(0, 8);

    return {
      success: true,
      metrics: {
        totalQuotes,
        pendingQuotes,
        acceptedQuotesCount,
        expiringQuotesCount,
        totalOrders,
        completedOrders,
        activeOrders,
        pendingOrderActions,
        openInquiries,
        totalRevenue,
        avgOrderValue,
        conversionRate,
        declinedQuotesCount,
        expiredQuotesCount,
        cancelledOrdersCount,
        declinedOrExpiredCount,
        pendingReviewsCount,
        adminsCount,
        orderPipeline,
        recentActivity,
      },
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to load admin overview.",
      metrics: EMPTY_METRICS,
    };
  }
}

const LEGACY_DEFAULT_QUOTE_NOTE_REGEX =
  /^special corporate volume package discount applied\.?$/i;

function sanitizeCustomQuoteNote(note: string | undefined | null): string {
  const trimmed = (note || "").trim();
  if (!trimmed || LEGACY_DEFAULT_QUOTE_NOTE_REGEX.test(trimmed)) return "";
  return trimmed;
}

function buildQuotationUpdateChatBody(params: {
  quotationId: string;
  isRevision: boolean;
  customNote?: string;
  items: Array<{ productName?: string; quantity?: number }>;
  grandTotal: number;
  discount: number;
  validUntil?: Date | string | null;
}): string {
  const lines: string[] = [
    params.isRevision
      ? `Quote update: We sent a revised price quote for ${params.quotationId}.`
      : `Quote update: Your formal price quote for ${params.quotationId} is ready.`,
  ];

  const cleanNote = sanitizeCustomQuoteNote(params.customNote);
  if (cleanNote) {
    lines.push(cleanNote);
  }

  if (Array.isArray(params.items) && params.items.length > 0) {
    const firstItem = params.items[0];
    const itemName = firstItem?.productName?.trim() || "Custom Package";
    const itemQty = Number(firstItem?.quantity || 1);
    const extraCount = params.items.length - 1;
    lines.push(
      `Items: ${itemName} (Qty: ${itemQty})${
        extraCount > 0 ? ` (+${extraCount} more items)` : ""
      }`
    );
  }

  lines.push(`Total: ${formatPHP(params.grandTotal)}`);

  if (Number(params.discount) > 0) {
    lines.push(`Discount: ${formatPHP(params.discount)}`);
  }

  if (params.validUntil) {
    lines.push(`Valid until: ${formatDate(params.validUntil)}`);
  }

  lines.push("Please review and accept or request a revision.");
  lines.push(
    `View quotation: /quotations/${params.quotationId}?access=${generateAccessToken(
      "quotation",
      params.quotationId
    )}`
  );

  return lines.join("\n").slice(0, 2000);
}

/**
 * Retries sending a quotation update/decline chat notification if the initial notification failed.
 */
export async function retryQuotationNotificationAction(input: {
  quotationId: string;
  orderId?: string | null;
  body: string;
}) {
  try {
    const actor = await requireAdmin();
    const quotationId = (input.quotationId || "").trim();
    const body = (input.body || "").trim().slice(0, 2000);

    if (!quotationId || !body) {
      return { success: false, error: "Invalid notification payload." };
    }

    const quote = await db.query.quotations.findFirst({
      where: eq(quotations.id, quotationId),
      columns: { id: true },
    });
    if (!quote) {
      return { success: false, error: "Quotation not found." };
    }

    const linkedOrder = input.orderId
      ? await db.query.orders.findFirst({
          where: eq(orders.id, input.orderId.trim()),
          columns: { id: true },
        })
      : await db.query.orders.findFirst({
          where: or(eq(orders.quotationId, quotationId), eq(orders.id, quotationId)),
          columns: { id: true },
        });

    const [createdQuoteMsg] = await db
      .insert(quotationMessages)
      .values({
        quotationId,
        senderProfileId: actor.id,
        senderRole: "admin",
        body,
        attachments: [],
      })
      .returning();

    if (!createdQuoteMsg) {
      return { success: false, error: "Failed to create quotation notification message." };
    }

    await publishChatMessage({
      kind: "quotation",
      entityId: quotationId,
      message: createdQuoteMsg,
    });

    let createdOrderMsg: typeof orderMessages.$inferSelect | null = null;
    if (linkedOrder) {
      const [orderMsg] = await db
        .insert(orderMessages)
        .values({
          orderId: linkedOrder.id,
          senderProfileId: actor.id,
          senderRole: "admin",
          body,
          attachments: [],
        })
        .returning();

      if (!orderMsg) {
        return { success: false, error: "Failed to create order notification message." };
      }

      createdOrderMsg = orderMsg;
      await publishChatMessage({
        kind: "order",
        entityId: linkedOrder.id,
        message: orderMsg,
      });
    }

    return {
      success: true,
      quotationChatMessage: createdQuoteMsg,
      orderChatMessage: createdOrderMsg,
      linkedOrderId: linkedOrder?.id || null,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to retry customer notification.",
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
    const actor = await requireAdmin();
    const data = parsed.data;
    const validUntil = new Date(Date.now() + data.validUntilDays * 24 * 60 * 60 * 1000);

    const existing = await db.query.quotations.findFirst({
      where: eq(quotations.id, data.quotationId),
    });
    if (!existing) {
      return { success: false, error: "Quotation not found." };
    }
    if (existing.status === "Declined") {
      return { success: false, error: "Declined quotations cannot be priced or edited." };
    }

    const pricingMap = new Map(data.itemPricings.map((itemP) => [itemP.itemId, itemP]));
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
    const cleanAdminNotes = sanitizeCustomQuoteNote(data.adminNotes);
    const nextStatus = existing.status === "Accepted" ? "Accepted" : "Quoted";

    const itemsChanged = (existing.items || []).some((item) => {
      const match = pricingMap.get(item.id);
      if (!match) return false;
      return (
        Number(item.adminUnitPrice ?? NaN) !== Number(match.adminUnitPrice) ||
        Number(item.adminSubtotal ?? NaN) !== Number(match.adminSubtotal)
      );
    });
    const totalsChanged =
      Number(existing.adminSubtotal ?? NaN) !== Number(data.adminSubtotal) ||
      Number(existing.adminShippingFee ?? NaN) !== Number(data.adminShippingFee) ||
      Number(existing.adminDiscount ?? NaN) !== Number(data.adminDiscount) ||
      Number(existing.adminGrandTotal ?? NaN) !== Number(data.adminGrandTotal);
    const notesChanged = sanitizeCustomQuoteNote(existing.adminNotes) !== cleanAdminNotes;
    const deliveryChanged = (existing.estimatedDelivery || "").trim() !== (deliveryValue || "");
    const statusChanged = existing.status !== nextStatus;
    const hasChanges =
      statusChanged || itemsChanged || totalsChanged || notesChanged || deliveryChanged;

    const now = new Date();
    const isRevision =
      existing.status === "Revision Requested" || existing.status === "Quoted";
    const existingHistory: QuotationHistoryEntry[] = Array.isArray(existing.history)
      ? [...existing.history]
      : [];

    // Preserve previous pricing snapshot if an older quote was priced before history tracking existed
    const hasPriorPricingEntry = existingHistory.some(
      (entry) => entry.action === "quoted" || entry.action === "revised"
    );
    if (isRevision && existing.adminGrandTotal && !hasPriorPricingEntry) {
      existingHistory.push({
        action: "quoted",
        status: "Quoted",
        actorRole: "admin",
        actorName: "Miximize Marketing",
        note: sanitizeCustomQuoteNote(existing.adminNotes) || null,
        subtotal: existing.adminSubtotal || existing.estimatedTotal,
        shippingFee: existing.adminShippingFee ?? "0",
        discount: existing.adminDiscount ?? "0",
        grandTotal: existing.adminGrandTotal,
        validUntil: existing.validUntil ? new Date(existing.validUntil).toISOString() : null,
        estimatedDelivery: existing.estimatedDelivery || null,
        itemPricings: (existing.items || []).map((item) => ({
          itemId: item.id,
          productName: item.productName,
          quantity: item.quantity,
          unitPrice: String(item.adminUnitPrice || item.estimatedUnitPrice || "0"),
          subtotal: String(item.adminSubtotal || item.estimatedSubtotal || "0"),
        })),
        createdAt: existing.updatedAt ? new Date(existing.updatedAt).toISOString() : now.toISOString(),
      });
    }

    const nextHistory: QuotationHistoryEntry[] = hasChanges
      ? [
          ...existingHistory,
          {
            action: isRevision ? "revised" : "quoted",
            status: nextStatus,
            actorRole: "admin",
            actorName: actor.fullName || actor.email || "Miximize Marketing",
            note: cleanAdminNotes || null,
            subtotal: String(data.adminSubtotal),
            shippingFee: String(data.adminShippingFee),
            discount: String(data.adminDiscount),
            grandTotal: String(data.adminGrandTotal),
            validUntil: validUntil.toISOString(),
            estimatedDelivery: deliveryValue,
            itemPricings: updatedItems.map((item) => ({
              itemId: item.id,
              productName: item.productName,
              quantity: item.quantity,
              unitPrice: String(item.adminUnitPrice || item.estimatedUnitPrice || "0"),
              subtotal: String(item.adminSubtotal || item.estimatedSubtotal || "0"),
            })),
            createdAt: now.toISOString(),
          },
        ]
      : existingHistory;

    await db
      .update(quotations)
      .set({
        status: nextStatus,
        items: updatedItems,
        adminSubtotal: String(data.adminSubtotal),
        adminShippingFee: String(data.adminShippingFee),
        adminDiscount: String(data.adminDiscount),
        adminGrandTotal: String(data.adminGrandTotal),
        adminNotes: cleanAdminNotes,
        history: nextHistory,
        estimatedDelivery: deliveryValue,
        validUntil,
        updatedAt: now,
      })
      .where(eq(quotations.id, data.quotationId));

    const linkedOrder = await db.query.orders.findFirst({
      where: or(eq(orders.quotationId, data.quotationId), eq(orders.id, data.quotationId)),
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

    await publishEntityUpdate("quotation", data.quotationId, "quotation_priced");
    if (linkedOrder) {
      await publishEntityUpdate("order", linkedOrder.id, "order_priced");
    }

    const shouldNotifyBuyer = nextStatus === "Quoted" && hasChanges;

    let quotationChatMessage: typeof quotationMessages.$inferSelect | null = null;
    let orderChatMessage: typeof orderMessages.$inferSelect | null = null;
    let notificationFailed = false;
    let notificationRetryPayload:
      | { quotationId: string; orderId: string | null; body: string }
      | null = null;

    if (shouldNotifyBuyer) {
      const chatBody = buildQuotationUpdateChatBody({
        quotationId: data.quotationId,
        isRevision,
        customNote: cleanAdminNotes,
        items: updatedItems,
        grandTotal: data.adminGrandTotal,
        discount: data.adminDiscount,
        validUntil,
      });

      try {
        const [createdQuoteMsg] = await db
          .insert(quotationMessages)
          .values({
            quotationId: data.quotationId,
            senderProfileId: actor.id,
            senderRole: "admin",
            body: chatBody,
            attachments: [],
          })
          .returning();

        if (!createdQuoteMsg) {
          throw new Error("Failed to insert quotation chat message.");
        }
        quotationChatMessage = createdQuoteMsg;
        await publishChatMessage({
          kind: "quotation",
          entityId: data.quotationId,
          message: createdQuoteMsg,
        });

        if (linkedOrder) {
          const [createdOrderMsg] = await db
            .insert(orderMessages)
            .values({
              orderId: linkedOrder.id,
              senderProfileId: actor.id,
              senderRole: "admin",
              body: chatBody,
              attachments: [],
            })
            .returning();

          if (!createdOrderMsg) {
            throw new Error("Failed to insert linked order chat message.");
          }
          orderChatMessage = createdOrderMsg;
          await publishChatMessage({
            kind: "order",
            entityId: linkedOrder.id,
            message: createdOrderMsg,
          });
        }
      } catch (notifyErr) {
        console.error(
          `[respondToQuotationAction] Quote ${data.quotationId} saved, but buyer chat notification failed:`,
          notifyErr
        );
        notificationFailed = true;
        notificationRetryPayload = {
          quotationId: data.quotationId,
          orderId: linkedOrder?.id || null,
          body: chatBody,
        };
      }
    }

    return {
      success: true,
      validUntil: validUntil.toISOString(),
      updatedAt: now.toISOString(),
      adminNotes: cleanAdminNotes,
      history: nextHistory,
      linkedOrderId: linkedOrder?.id || null,
      quotationChatMessage,
      orderChatMessage,
      notificationFailed,
      notificationRetryPayload,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to respond to quotation." };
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
      const [updated] = await db
        .update(faqs)
        .set({
          category: faqData.category,
          question: faqData.question,
          keywords: faqData.keywords,
          answer: faqData.answer,
          updatedAt: new Date(),
        })
        .where(eq(faqs.id, faqData.id))
        .returning();
      return { success: true, faq: updated };
    } else {
      const [created] = await db
        .insert(faqs)
        .values({
          category: faqData.category,
          question: faqData.question,
          keywords: faqData.keywords,
          answer: faqData.answer,
        })
        .returning();
      return { success: true, faq: created };
    }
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

    await publishEntityUpdate("inquiry", inquiryId, "inquiry_replied");

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update inquiry." };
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
    return { success: true, faqs: DEFAULT_FAQS };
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
    await sweepExpiredAndDeclinedQuotations().catch(() => 0);

    const [allOrders, allOrderMsgs, allQuotes, allQuoteMsgs] = await Promise.all([
      db.query.orders.findMany({ orderBy: [desc(orders.updatedAt)] }),
      db.query.orderMessages.findMany({ orderBy: [asc(orderMessages.createdAt)] }),
      db.query.quotations.findMany({ orderBy: [desc(quotations.updatedAt)] }),
      db.query.quotationMessages.findMany({ orderBy: [asc(quotationMessages.createdAt)] }),
    ]);

    const uploadIds = Array.from(
      new Set([
        ...allOrders.flatMap((o) => collectItemUploadIds(o.itemsSnapshot)),
        ...allQuotes.flatMap((q) => collectItemUploadIds(q.items)),
      ])
    );
    const uploadRows = uploadIds.length
      ? await db.select().from(uploads).where(inArray(uploads.id, uploadIds))
      : [];
    const uploadsById = new Map(uploadRows.map((u) => [u.id, u]));
    const quotesById = new Map(allQuotes.map((q) => [q.id, q]));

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
          o.status === "Completion" || o.status === "Archive" || o.status === "Cancelled";
        return msgs.length > 0 || !isClosed;
      })
      .map((o) => {
        const messages = orderMsgsByOrderId.get(o.id) || [];
        const lastMsg = messages[messages.length - 1] || null;
        let referenceImages = extractReferenceImagesFromItems(o.itemsSnapshot, uploadsById);
        if (referenceImages.length === 0 && o.quotationId) {
          const linkedQ = quotesById.get(o.quotationId);
          if (linkedQ) {
            referenceImages = extractReferenceImagesFromItems(linkedQ.items, uploadsById);
          }
        }
        return {
          kind: "order" as const,
          id: o.id,
          customerName: o.customerName,
          company: o.company,
          email: o.email,
          status: o.status,
          grandTotal: o.grandTotal,
          messages,
          referenceImages,
          lastActivityAt: lastMsg ? lastMsg.createdAt : o.updatedAt,
        };
      })
      .sort(
        (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
      );

    const orderIdsSet = new Set(allOrders.map((o) => o.id));
    const linkedOrderQuoteIds = new Set(
      allOrders.map((o) => o.quotationId).filter((id): id is string => Boolean(id))
    );

    const quoteMsgsByQuoteId = new Map<string, typeof allQuoteMsgs>();
    for (const msg of allQuoteMsgs) {
      const list = quoteMsgsByQuoteId.get(msg.quotationId) || [];
      list.push(msg);
      quoteMsgsByQuoteId.set(msg.quotationId, list);
    }

    const quotationThreads = allQuotes
      .filter(
        (q) =>
          q.status !== "Accepted" &&
          !linkedOrderQuoteIds.has(q.id) &&
          !orderIdsSet.has(q.id)
      )
      .map((q) => {
        const messages = quoteMsgsByQuoteId.get(q.id) || [];
        const referenceImages = extractReferenceImagesFromItems(q.items, uploadsById);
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
          referenceImages,
          lastActivityAt: lastMsg ? lastMsg.createdAt : q.updatedAt,
        };
      })
      .filter((t) => t.messages.length > 0 || t.referenceImages.length > 0)
      .sort(
        (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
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
