"use server";

import { db } from "@/lib/db";
import {
  orders,
  invoices,
  payments,
  products,
  auditLogs,
  profiles,
  orderMessages,
  orderDocuments,
  uploads,
  notifications,
  type OrderStatusEntry,
  type ChatAttachment,
} from "@/lib/db/schema";
import {
  submitPaymentSchema,
  updateOrderStatusSchema,
} from "@/lib/validators/orders";
import crypto from "crypto";
import { getSessionProfile, requireAdmin, requireOwner } from "@/lib/auth/server";
import { publishChatMessage } from "@/lib/chat-events";
import {
  checkAndRecordOtpRateLimit,
  clearClientRequestsCookie,
  clearOtpChallengeCookie,
  generateAccessToken,
  getGrantedClientRequests,
  getOtpChallengeCookie,
  grantClientRequestAccess,
  grantMultipleClientRequests,
  hasClientRequestAccess,
  hashOtpCode,
  setOtpChallengeCookie,
} from "@/lib/auth/client-token";
import { isMailerConfigured, sendAccessCodeEmail } from "@/lib/email/mailer";
import { quotations } from "@/lib/db/schema";
import {
  cleanupOrderMediaAndMetrics,
  loadReferenceImagesForItems,
  sanitizeAttachments,
} from "@/lib/chat-media";
import { eq, desc, sql, inArray, and, ilike } from "drizzle-orm";

const CLOSED_ORDER_STATUSES = new Set(["Delivered", "Completed", "Cancelled"]);

function isOrderClosedForCustomer(status: string | null | undefined): boolean {
  return Boolean(status && CLOSED_ORDER_STATUSES.has(status));
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatOrderForUi<T extends { history?: OrderStatusEntry[] | null; invoices?: any[] }>(o: T) {
  const sortedHistory = [...(o.history || [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return {
    ...o,
    history: sortedHistory,
    invoice: o.invoices?.[0] ?? null,
  };
}

/**
 * Fetches all orders for customer or admin/owner.
 */
export async function getOrdersAction(options?: { clientOnly?: boolean }) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = !options?.clientOnly && (user?.role === "admin" || user?.role === "owner");

    if (isStaff) {
      const results = await db.query.orders.findMany({
        orderBy: [desc(orders.createdAt)],
        with: {
          invoices: true,
          payments: { with: { proofUpload: true } },
          documents: { with: { upload: true } },
        },
      });
      return { success: true, orders: results.map(formatOrderForUi) };
    }

    const { orderIds } = await getGrantedClientRequests();
    if (orderIds.length === 0) {
      return { success: true, orders: [] };
    }

    const results = await db.query.orders.findMany({
      where: inArray(orders.id, orderIds),
      orderBy: [desc(orders.createdAt)],
      with: {
        invoices: true,
        payments: { with: { proofUpload: true } },
        documents: { with: { upload: true } },
      },
    });

    const filtered = results.filter((o) => !isOrderClosedForCustomer(o.status));
    return {
      success: true,
      orders: filtered.map((o) => ({
        ...formatOrderForUi(o),
        accessToken: generateAccessToken("order", o.id),
      })),
    };
  } catch (err: any) {
    return { success: false, orders: [], error: err?.message || "Unable to load orders." };
  }
}

/**
 * Looks up an order by ID from the My Requests tab.
 * Requires either staff session, signed client cookie, or valid ?access= token.
 */
export async function lookupOrderByIdAction(rawOrderId: string, accessToken?: string | null) {
  const orderId = rawOrderId.trim().toUpperCase();
  if (!orderId) {
    return { success: false, error: "Please enter an Order ID." };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));

    if (!hasAccess) {
      return {
        success: false,
        requiresVerification: true,
        error: "Verification required. Request an email access code for this Order ID or open your secret tracking link.",
      };
    }

    const o = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      columns: { id: true, status: true },
    });

    if (!o) {
      return {
        success: false,
        error: `No order found with ID "${orderId}".`,
      };
    }

    if (!isStaff && isOrderClosedForCustomer(o.status)) {
      return {
        success: false,
        closed: true,
        status: o.status,
        error: `Order ${o.id} is marked as ${o.status} and is now closed. Customer access to order details and chat is no longer available.`,
      };
    }

    return {
      success: true,
      orderId: o.id,
      status: o.status,
      accessToken: generateAccessToken("order", o.id),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to look up order." };
  }
}

/**
 * Sends a 6-digit access code via Nodemailer if both Request ID (ORD-/QT-) and Email match.
 * Enforces a 60-second cooldown and non-enumerating response.
 */
export async function requestAccessCodeAction(input: { email: string }) {
  const email = (input.email || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return { success: false, error: "Please enter a valid checkout email address." };
  }

  const existingChallenge = await getOtpChallengeCookie();
  if (
    existingChallenge &&
    existingChallenge.email === email &&
    Date.now() - existingChallenge.sentAt < 60_000
  ) {
    const waitSec = Math.ceil((60_000 - (Date.now() - existingChallenge.sentAt)) / 1000);
    return {
      success: false,
      error: `Please wait ${waitSec}s before requesting another access code.`,
    };
  }

  const rateLimit = await checkAndRecordOtpRateLimit(email);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many access code requests. Please try again later.",
    };
  }

  const genericMessage =
    "If that email matches our records, a 6-digit access code has been sent to your inbox.";

  try {
    const matchedOrder = await db.query.orders.findFirst({
      where: ilike(orders.email, email),
      columns: { id: true },
    });

    if (matchedOrder) {
      if (!isMailerConfigured()) {
        return {
          success: false,
          error: "Email delivery is not configured on this server yet. Please use your secret tracking link.",
        };
      }

      const code = String(crypto.randomInt(100000, 999999));
      const now = Date.now();
      await setOtpChallengeCookie({
        email,
        codeHash: hashOtpCode(email, code),
        sentAt: now,
        expiresAt: now + 15 * 60 * 1000,
        attempts: 0,
      });

      await sendAccessCodeEmail({ to: email, code });
    }

    return { success: true, message: genericMessage };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Unable to send access code right now.",
    };
  }
}

/**
 * Verifies the 6-digit access code and grants the current browser access to all requests for that email.
 */
export async function verifyAccessCodeAction(input: { email: string; code: string }) {
  const email = (input.email || "").trim().toLowerCase();
  const code = (input.code || "").trim();

  if (!email || !code) {
    return { success: false, error: "Email address and 6-digit code are required." };
  }

  const challenge = await getOtpChallengeCookie();
  if (!challenge || challenge.email !== email) {
    return { success: false, error: "No active verification challenge found. Please request a new code." };
  }

  if (Date.now() > challenge.expiresAt) {
    await clearOtpChallengeCookie();
    return { success: false, error: "This access code has expired. Please request a new one." };
  }

  if (challenge.attempts >= 5) {
    await clearOtpChallengeCookie();
    return { success: false, error: "Too many failed attempts. Please request a new access code." };
  }

  if (hashOtpCode(email, code) !== challenge.codeHash) {
    await setOtpChallengeCookie({ ...challenge, attempts: challenge.attempts + 1 });
    return { success: false, error: "Invalid access code. Please check your email and try again." };
  }

  await clearOtpChallengeCookie();

  const matchedOrders = await db.query.orders.findMany({
    where: ilike(orders.email, email),
    columns: { id: true },
  });

  const toUnlock = matchedOrders.map((o) => ({ kind: "order" as const, id: o.id }));

  await grantMultipleClientRequests(toUnlock);

  return {
    success: true,
    unlockedCount: toUnlock.length,
  };
}

/**
 * Clears the current browser's signed client requests cookie.
 */
export async function clearClientRequestsAction() {
  await clearClientRequestsCookie();
  return { success: true };
}

/**
 * Fetches single order by ID with history, invoice, and payment details.
 * Enforces signed client cookie / secret ?access= token / staff session, and closed-order lockout.
 */
export async function getOrderByIdAction(rawOrderId: string, accessToken?: string | null) {
  const orderId = rawOrderId.trim();
  if (!orderId) {
    return { success: false, error: "Order ID is required." };
  }

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));

    if (!hasAccess) {
      return {
        success: false,
        unauthorized: true,
        error: "Access denied. Please verify your email with an access code on My Requests or use your secret tracking link.",
      };
    }

    const o = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: {
        invoices: true,
        payments: { with: { proofUpload: true } },
        documents: { with: { upload: true } },
      },
    });

    if (!o) {
      return { success: false, error: "Order not found." };
    }

    if (!isStaff && isOrderClosedForCustomer(o.status)) {
      return {
        success: false,
        closed: true,
        orderId: o.id,
        status: o.status,
        error: `Order ${o.id} has been ${o.status.toLowerCase()} and closed. Access to order details and chat is no longer available.`,
      };
    }

    return {
      success: true,
      order: {
        ...formatOrderForUi(o),
        accessToken: generateAccessToken("order", o.id),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load order." };
  }
}

/**
 * Customer submits simulated payment details and optional proof upload.
 */
export async function submitSimulatedPaymentAction(formData: any) {
  const parsed = submitPaymentSchema.safeParse(formData);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const data = parsed.data;
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, data.orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status === "Pending Review") {
      return { success: false, error: "This order is still pending admin review before payment." };
    }
    if (isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "This order is already closed." };
    }

    const primaryInvoice = order.invoices?.[0];
    const grandTotalNum = Number(order.grandTotal || 0);
    const alreadyPaid = (order.payments || [])
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remainingBalance = Math.max(0, grandTotalNum - alreadyPaid);

    if (remainingBalance <= 0.01) {
      return { success: false, error: "This order is already fully paid." };
    }

    const terms = data.terms || order.paymentArrangement?.terms || "Full Payment";
    const defaultAmount =
      terms === "50% Downpayment / 50% Upon Delivery" && alreadyPaid === 0
        ? Math.round(grandTotalNum * 0.5 * 100) / 100
        : remainingBalance || grandTotalNum;
    const paymentAmount = data.amount ?? defaultAmount;

    let proofUploadId: string | null = null;
    if (data.proofKey) {
      let uploadRow = await db.query.uploads.findFirst({
        where: eq(uploads.objectKey, data.proofKey),
      });
      if (!uploadRow) {
        const [inserted] = await db
          .insert(uploads)
          .values({
            ownerId: order.customerId || null,
            objectKey: data.proofKey,
            fileName: data.proofFileName || `payment-proof-${order.id}`,
            fileSize: 0,
            contentType: "image/jpeg",
            category: "proof_of_payment",
          })
          .returning();
        uploadRow = inserted;
      }
      proofUploadId = uploadRow?.id || null;
    }

    const existingPending = (order.payments || []).find((p) => p.status === "Pending");

    if (existingPending) {
      await db
        .update(payments)
        .set({
          method: data.method,
          scheduleLabel: terms,
          referenceNumber: data.referenceNumber,
          proofUploadId,
          amount: paymentAmount.toFixed(2),
          submittedAt: new Date(),
        })
        .where(eq(payments.id, existingPending.id));
    } else {
      await db.insert(payments).values({
        orderId: order.id,
        invoiceId: primaryInvoice?.id || null,
        method: data.method,
        scheduleLabel: terms,
        referenceNumber: data.referenceNumber,
        proofUploadId,
        amount: paymentAmount.toFixed(2),
        status: "Pending",
        submittedAt: new Date(),
      });
    }

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: order.status,
        note: existingPending
          ? `Customer updated ${terms} payment proof via ${data.method} (Ref: ${data.referenceNumber}). Awaiting admin verification.`
          : `Customer submitted ${terms} payment of ${paymentAmount.toFixed(2)} via ${data.method} (Ref: ${data.referenceNumber}). Awaiting admin verification.`,
        createdAt: new Date().toISOString(),
      },
    ];

    await db
      .update(orders)
      .set({
        paymentArrangement: {
          method: data.method,
          terms,
        },
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to submit payment." };
  }
}

/**
 * Admin updates order status along the 8-stage pipeline.
 */
export async function updateOrderStatusAction(data: {
  orderId: string;
  status: any;
  note: string;
  estimatedDelivery?: string;
}) {
  const parsed = updateOrderStatusSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message };
  }

  try {
    const actor = await requireAdmin();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, parsed.data.orderId),
    });
    if (!order) return { success: false, error: "Order not found." };

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: parsed.data.status,
        note: parsed.data.note,
        createdAt: new Date().toISOString(),
        actorId: actor.id,
      },
    ];

    const deliveryUpdate =
      parsed.data.estimatedDelivery !== undefined
        ? { estimatedDelivery: parsed.data.estimatedDelivery.trim() || null }
        : {};

    await db
      .update(orders)
      .set({
        status: parsed.data.status,
        history: nextHistory,
        ...deliveryUpdate,
        ...(parsed.data.status === "In Production" && !order.productionAuthorizedBy
          ? { productionAuthorizedBy: actor.id, productionAuthorizedAt: new Date() }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, parsed.data.orderId));

    // Delete chats, chat images, and reference images when Completed or Cancelled,
    // while keeping the lightweight order record and updating business_metrics.
    if (parsed.data.status === "Completed" || parsed.data.status === "Cancelled") {
      await cleanupOrderMediaAndMetrics(
        order.id,
        parsed.data.status,
        order.status
      );
    }

    // Preserve the transaction record while ending access for temporary accounts.
    if (
      (parsed.data.status === "Delivered" ||
        parsed.data.status === "Completed" ||
        parsed.data.status === "Cancelled") &&
      order.customerId
    ) {
      const customer = await db.query.profiles.findFirst({
        where: eq(profiles.id, order.customerId),
      });
      if (
        customer &&
        customer.temporaryAccess
      ) {
        await db
          .update(profiles)
          .set({ accessRevokedAt: new Date(), updatedAt: new Date() })
          .where(eq(profiles.id, customer.id));
      }
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update order status." };
  }
}

/** Customer (by Order ID) or staff reads the order conversation. Closed orders block non-staff access. */
export async function getOrderMessagesAction(orderId: string, accessToken?: string | null) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) return { success: false, error: "Order not found." };

    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return {
        success: false,
        closed: true,
        error: "This order has been completed and closed. Chat is no longer available.",
      };
    }

    const [messages, refImagesFromSnapshot] = await Promise.all([
      db.query.orderMessages.findMany({
        where: eq(orderMessages.orderId, orderId),
        orderBy: [orderMessages.createdAt],
      }),
      loadReferenceImagesForItems(order.itemsSnapshot),
    ]);

    let referenceImages = refImagesFromSnapshot;
    if (referenceImages.length === 0 && order.quotationId && !isOrderClosedForCustomer(order.status)) {
      const linkedQuote = await db.query.quotations.findFirst({
        where: eq(quotations.id, order.quotationId),
        columns: { items: true },
      });
      if (linkedQuote) {
        referenceImages = await loadReferenceImagesForItems(linkedQuote.items);
      }
    }

    return { success: true, messages, referenceImages };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to load messages." };
  }
}

/** Customer (by Order ID) or staff sends text and/or images on an active order. Closed orders block non-staff messaging. */
export async function sendOrderMessageAction(
  orderId: string,
  body: string,
  accessToken?: string | null,
  rawAttachments?: ChatAttachment[],
  preferredRole?: "customer" | "admin"
) {
  const message = (body || "").trim();
  const attachments = sanitizeAttachments(rawAttachments);
  if (!message && attachments.length === 0) {
    return { success: false, error: "Message or image attachment is required." };
  }
  if (message.length > 2000) return { success: false, error: "Message must be 2,000 characters or less." };

  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", orderId, accessToken));
    if (!hasAccess) {
      return { success: false, unauthorized: true, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
    });
    if (!order) return { success: false, error: "Order not found." };

    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return {
        success: false,
        closed: true,
        error: "This order has been completed and closed. Chat is no longer available.",
      };
    }

    const senderRole = isStaff && preferredRole !== "customer" ? "admin" : "customer";
    const [created] = await db
      .insert(orderMessages)
      .values({
        orderId,
        senderProfileId: user?.id || null,
        senderRole,
        body: message,
        attachments,
      })
      .returning();

    publishChatMessage({
      kind: "order",
      entityId: orderId,
      message: created,
    });

    if (senderRole === "customer") {
      const preview = message || `Sent ${attachments.length} image${attachments.length === 1 ? "" : "s"}`;
      await db
        .insert(notifications)
        .values({
          channel: "in_app",
          type: "order_message",
          orderId,
          title: `New message on ${orderId}`,
          message: `${order.customerName}: ${preview.slice(0, 120)}`,
        })
        .catch(() => undefined);
    }

    return { success: true, message: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Unable to send message." };
  }
}

/**
 * Admin confirms payment -> marks invoice Paid, moves order to Payment Confirmed, and deducts inventory.
 */
export async function confirmOrderPaymentAction(
  paymentId: string,
  orderId: string,
  expectedRef?: string
) {
  try {
    const admin = await requireAdmin();

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };

    const primaryInvoice = order.invoices?.[0];
    const grandTotalNum = Number(order.grandTotal || 0);
    const alreadyPaid = (order.payments || [])
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const remainingBalance = Math.max(0, grandTotalNum - alreadyPaid);
    const pendingPayments = (order.payments || []).filter((p) => p.status === "Pending");
    const isCod = order.paymentArrangement?.method === "Cash on Delivery";

    // 1. Confirm existing pending payment row(s) or record manual/COD collection for remaining balance
    if (paymentId && UUID_REGEX.test(paymentId)) {
      const targetPayment = (order.payments || []).find((p) => p.id === paymentId);
      if (!targetPayment) {
        return { success: false, error: "Payment record not found." };
      }
      if (targetPayment.status !== "Pending") {
        return { success: false, error: `Payment is already ${targetPayment.status.toLowerCase()}.` };
      }
      if (expectedRef !== undefined && (targetPayment.referenceNumber || "") !== expectedRef) {
        return {
          success: false,
          error: "Customer updated their payment proof while you were viewing it. Please review the latest proof.",
        };
      }
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(eq(payments.id, paymentId));
    } else if (pendingPayments.length > 0) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(and(eq(payments.orderId, orderId), eq(payments.status, "Pending")));
    } else {
      const collectAmount = remainingBalance > 0 ? remainingBalance : grandTotalNum;
      await db.insert(payments).values({
        orderId: order.id,
        invoiceId: primaryInvoice?.id || null,
        method: isCod ? "Cash on Delivery" : "Manual Verification",
        scheduleLabel: isCod ? "Collected on Delivery" : "Manual Verification",
        referenceNumber: isCod ? `COD-${order.id}` : `ADMIN-${Date.now()}`,
        amount: collectAmount.toFixed(2),
        status: "Confirmed",
        submittedAt: new Date(),
        confirmedAt: new Date(),
        confirmedBy: admin.id,
      });
    }

    // 2. Mark invoice as Paid or Partial based on confirmed payments
    const updatedPayments = await db.query.payments.findMany({
      where: eq(payments.orderId, orderId),
    });
    const totalConfirmed = updatedPayments
      .filter((p) => p.status === "Confirmed")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const invoiceStatus = totalConfirmed + 0.01 >= grandTotalNum ? "Paid" : "Partial";

    if (primaryInvoice?.id) {
      await db
        .update(invoices)
        .set({ status: invoiceStatus, updatedAt: new Date() })
        .where(eq(invoices.id, primaryInvoice.id));
    }

    // 3. Move order to Payment Confirmed if still Pending Payment or Pending Review
    if (order.status === "Pending Payment" || order.status === "Pending Review") {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: "Payment Confirmed",
          note: isCod
            ? `Cash on Delivery payment collected and confirmed by ${admin.fullName}.`
            : `Payment verified by administrator (${admin.fullName}). Queued for production.`,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];

      await db
        .update(orders)
        .set({
          status: "Payment Confirmed",
          stockDeducted: true,
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId));
    } else if (isCod) {
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: order.status,
          note: `Cash on Delivery payment of ${remainingBalance > 0 ? remainingBalance.toFixed(2) : grandTotalNum.toFixed(2)} marked collected by ${admin.fullName}.`,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];
      await db
        .update(orders)
        .set({ history: nextHistory, updatedAt: new Date() })
        .where(eq(orders.id, orderId));
    }

    // 4. Deduct inventory if not already deducted
    if (!order.stockDeducted && Array.isArray(order.itemsSnapshot)) {
      for (const item of order.itemsSnapshot as any[]) {
        if (item.productId && item.quantity) {
          await db
            .update(products)
            .set({
              stock: sql`GREATEST(0, ${products.stock} - ${item.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(products.id, item.productId));
        }
      }
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to confirm payment." };
  }
}

/**
 * Admin declines a pending payment proof with a reason so the customer can resubmit.
 */
export async function declineOrderPaymentAction(
  paymentId: string,
  orderId: string,
  reason: string
) {
  try {
    const admin = await requireAdmin();

    if (!paymentId || !UUID_REGEX.test(paymentId)) {
      return { success: false, error: "Invalid payment ID." };
    }

    const cleanReason = (reason || "").trim() || "Payment proof could not be verified. Please upload a valid screenshot.";

    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };

    const targetPayment = (order.payments || []).find((p) => p.id === paymentId);
    if (!targetPayment) {
      return { success: false, error: "Payment record not found." };
    }
    if (targetPayment.status !== "Pending") {
      return { success: false, error: `Payment is already ${targetPayment.status.toLowerCase()}.` };
    }

    await db
      .update(payments)
      .set({
        status: "Declined",
        rejectionReason: cleanReason,
        confirmedAt: new Date(),
        confirmedBy: admin.id,
      })
      .where(eq(payments.id, paymentId));

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: order.status,
        note: `Payment proof (Ref: ${targetPayment.referenceNumber || "N/A"}) declined by ${admin.fullName}: ${cleanReason}`,
        createdAt: new Date().toISOString(),
        actorId: admin.id,
      },
    ];

    await db
      .update(orders)
      .set({
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to decline payment proof." };
  }
}

/**
 * Admin reviews a newly submitted order (anti-spam / validation gate).
 * Approve moves Pending Review -> Pending Payment (and optionally adjusts pricing/ETA).
 * Reject cancels the order and cleans up media.
 */
export async function reviewOrderAction(input: {
  orderId: string;
  decision: "approve" | "reject";
  note?: string;
  subtotal?: number;
  shippingFee?: number;
  estimatedDelivery?: string;
  verifyUpfrontPayment?: boolean;
}) {
  try {
    const admin = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, input.orderId),
      with: { invoices: true, payments: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Pending Review") {
      return { success: false, error: "Only orders in Pending Review can be reviewed." };
    }

    if (input.decision === "reject") {
      const rejectNote =
        input.note?.trim() || `Order rejected during admin review by ${admin.fullName}.`;
      const nextHistory: OrderStatusEntry[] = [
        ...(order.history || []),
        {
          status: "Cancelled",
          note: rejectNote,
          createdAt: new Date().toISOString(),
          actorId: admin.id,
        },
      ];

      await db
        .update(orders)
        .set({
          status: "Cancelled",
          history: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      if (order.quotationId) {
        await db
          .update(quotations)
          .set({ status: "Declined", updatedAt: new Date() })
          .where(eq(quotations.id, order.quotationId));
      }

      await cleanupOrderMediaAndMetrics(order.id, "Cancelled", order.status);
      return { success: true };
    }

    const nextSubtotal =
      input.subtotal !== undefined && input.subtotal >= 0
        ? input.subtotal
        : Number(order.subtotal);
    const nextShipping =
      input.shippingFee !== undefined && input.shippingFee >= 0
        ? input.shippingFee
        : Number(order.shippingFee);
    const nextGrandTotal = nextSubtotal + nextShipping;

    const isCod = order.paymentArrangement?.method === "Cash on Delivery";
    const pendingPayments = (order.payments || []).filter((p) => p.status === "Pending");
    const shouldVerifyUpfront = Boolean(input.verifyUpfrontPayment && pendingPayments.length > 0);
    const nextStatus = isCod || shouldVerifyUpfront ? "Payment Confirmed" : "Pending Payment";

    const approveNote =
      input.note?.trim() ||
      (isCod
        ? `COD order approved by ${admin.fullName}. Queued for production; cash to be collected on delivery.`
        : shouldVerifyUpfront
        ? `Order approved and upfront payment verified by ${admin.fullName}. Queued for production.`
        : `Order verified and approved by ${admin.fullName}. Payment instructions unlocked.`);

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: nextStatus,
        note: approveNote,
        createdAt: new Date().toISOString(),
        actorId: admin.id,
      },
    ];

    const deliveryUpdate =
      input.estimatedDelivery !== undefined
        ? { estimatedDelivery: input.estimatedDelivery.trim() || null }
        : {};

    await db
      .update(orders)
      .set({
        status: nextStatus,
        subtotal: nextSubtotal.toFixed(2),
        shippingFee: nextShipping.toFixed(2),
        grandTotal: nextGrandTotal.toFixed(2),
        ...deliveryUpdate,
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    const primaryInvoice = order.invoices?.[0];

    if (shouldVerifyUpfront) {
      await db
        .update(payments)
        .set({
          status: "Confirmed",
          confirmedAt: new Date(),
          confirmedBy: admin.id,
        })
        .where(and(eq(payments.orderId, order.id), eq(payments.status, "Pending")));

      const totalConfirmed = pendingPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
      if (primaryInvoice) {
        await db
          .update(invoices)
          .set({
            amountDue: nextGrandTotal.toFixed(2),
            status: totalConfirmed + 0.01 >= nextGrandTotal ? "Paid" : "Partial",
            updatedAt: new Date(),
          })
          .where(eq(invoices.id, primaryInvoice.id));
      }
    } else if (primaryInvoice) {
      await db
        .update(invoices)
        .set({ amountDue: nextGrandTotal.toFixed(2), updatedAt: new Date() })
        .where(eq(invoices.id, primaryInvoice.id));
    }

    if (order.quotationId) {
      await db
        .update(quotations)
        .set({
          status: "Accepted",
          adminSubtotal: nextSubtotal.toFixed(2),
          adminShippingFee: nextShipping.toFixed(2),
          adminGrandTotal: nextGrandTotal.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(quotations.id, order.quotationId));
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to review order." };
  }
}

/**
 * Customer attaches an optional Purchase Order (PO) document to an existing order.
 */
export async function uploadOrderPoAction(input: {
  orderId: string;
  url: string;
  publicId?: string | null;
  fileName?: string | null;
  accessToken?: string | null;
}) {
  try {
    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";
    const hasAccess = isStaff || (await hasClientRequestAccess("order", input.orderId, input.accessToken));
    if (!hasAccess) {
      return { success: false, error: "Access denied." };
    }

    const order = await db.query.orders.findFirst({ where: eq(orders.id, input.orderId) });
    if (!order) return { success: false, error: "Order not found." };
    if (!isStaff && isOrderClosedForCustomer(order.status)) {
      return { success: false, error: "Order is already closed." };
    }

    let uploadRow = await db.query.uploads.findFirst({
      where: eq(uploads.objectKey, input.url),
    });
    if (!uploadRow) {
      const [inserted] = await db
        .insert(uploads)
        .values({
          ownerId: user?.id || order.customerId || null,
          objectKey: input.url,
          publicId: input.publicId || null,
          fileName: input.fileName || `PO-${order.id}`,
          fileSize: 0,
          contentType: "application/octet-stream",
          category: "purchase_order",
        })
        .returning();
      uploadRow = inserted;
    }

    if (uploadRow) {
      await db.insert(orderDocuments).values({
        orderId: order.id,
        type: "po",
        title: input.fileName || "Purchase Order",
        version: 1,
        uploadId: uploadRow.id,
        status: "pending",
        uploadedBy: user?.id || order.customerId || null,
      });
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to attach Purchase Order." };
  }
}

/**
 * Admin authorizes an order to enter Mass Production.
 */
export async function authorizeOrderProductionAction(orderId: string, note?: string) {
  try {
    const owner = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order) return { success: false, error: "Order not found." };

    const nextHistory: OrderStatusEntry[] = [
      ...(order.history || []),
      {
        status: "In Production",
        note: note || `Mass production authorized by Owner (${owner.fullName}).`,
        createdAt: new Date().toISOString(),
        actorId: owner.id,
      },
    ];

    await db
      .update(orders)
      .set({
        status: "In Production",
        productionAuthorizedBy: owner.id,
        productionAuthorizedAt: new Date(),
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: owner.id,
      actorRole: owner.role,
      action: "AUTHORIZE_PRODUCTION",
      entityType: "order",
      entityId: orderId,
      details: { note: note || null },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to authorize production." };
  }
}

/**
 * Admin approves a revised payment arrangement.
 */
export async function approvePaymentArrangementAction(orderId: string) {
  try {
    const owner = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order || !order.paymentArrangement) {
      return { success: false, error: "Order or payment arrangement not found." };
    }

    const updatedArrangement = {
      ...order.paymentArrangement,
      ownerApprovedBy: owner.id,
      ownerApprovedAt: new Date().toISOString(),
    };

    await db
      .update(orders)
      .set({ paymentArrangement: updatedArrangement, updatedAt: new Date() })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: owner.id,
      actorRole: owner.role,
      action: "APPROVE_PAYMENT_ARRANGEMENT",
      entityType: "order",
      entityId: orderId,
      details: updatedArrangement,
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to approve payment arrangement." };
  }
}

/**
 * Phase 10: Archive a completed and financially settled order.
 */
export async function archiveOrderAction(orderId: string, reason: string) {
  try {
    const actor = await requireAdmin();
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, orderId),
      with: { invoices: true },
    });

    if (!order) return { success: false, error: "Order not found." };
    if (order.status !== "Completed" && order.status !== "Delivered") {
      return { success: false, error: "Only completed or delivered orders can be archived." };
    }

    const hasUnpaidInvoice = (order.invoices || []).some((inv) => inv.status !== "Paid");
    if (hasUnpaidInvoice) {
      return { success: false, error: "Order has an unpaid balance and cannot be archived." };
    }

    await db
      .update(orders)
      .set({
        archivedAt: new Date(),
        archivedBy: actor.id,
        archiveReason: reason,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "ARCHIVE_ORDER",
      entityType: "order",
      entityId: orderId,
      details: { reason },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to archive order." };
  }
}

/**
 * Admin restores an archived order within 3 calendar days of archival.
 */
export async function restoreOrderAction(orderId: string) {
  try {
    const owner = await requireAdmin();
    const order = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!order || !order.archivedAt) {
      return { success: false, error: "Archived order not found." };
    }

    const msSinceArchive = Date.now() - new Date(order.archivedAt).getTime();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    if (msSinceArchive > threeDaysMs) {
      return {
        success: false,
        error: "Restoration window expired: orders can only be restored within 3 calendar days of archival.",
      };
    }

    await db
      .update(orders)
      .set({
        archivedAt: null,
        restoredAt: new Date(),
        restoredBy: owner.id,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId));

    await db.insert(auditLogs).values({
      actorId: owner.id,
      actorRole: owner.role,
      action: "RESTORE_ARCHIVED_ORDER",
      entityType: "order",
      entityId: orderId,
      details: { archivedAt: order.archivedAt },
    });

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to restore order." };
  }
}
