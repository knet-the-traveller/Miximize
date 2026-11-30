/**
 * Miximize - Orders & Tracking Module
 * Handles order creation from quotations, order status transitions,
 * inventory deductions, simulated payments, and visual timeline stepper.
 */

import { STORAGE_KEYS, getStorage, setStorage, generateSequenceId, computeAvailability } from "./storage.js";
import { formatPHP, formatDate, escapeHTML } from "./ui.js";

export const ORDER_STATUSES = [
  "Pending Payment",
  "Payment Confirmed",
  "In Production",
  "Quality Check",
  "Ready for Shipping",
  "Shipped",
  "Delivered",
  "Cancelled"
];

/**
 * Creates an order directly from an accepted quotation.
 */
export function createOrderFromQuote(quote) {
  const orders = getStorage(STORAGE_KEYS.ORDERS, []);
  const nextId = generateSequenceId("ORD", orders);
  const now = new Date().toISOString();

  // Pricing from admin pricing, or fallback to estimated
  const subtotal = quote.adminPricing ? quote.adminPricing.subtotal : quote.estimatedTotal;
  const shippingFee = quote.adminPricing ? quote.adminPricing.shippingFee : 150;
  const grandTotal = quote.adminPricing ? quote.adminPricing.grandTotal : subtotal + shippingFee;

  const newOrder = {
    id: nextId,
    quotationId: quote.id,
    customerId: quote.customerId,
    customerName: quote.customerName,
    company: quote.company,
    email: quote.email,
    phone: quote.phone,
    shippingAddress: { ...quote.shippingAddress },
    status: "Pending Payment",
    stockDeducted: false,
    pricing: {
      subtotal,
      shippingFee,
      grandTotal
    },
    payment: {
      method: "Pending Selection",
      status: "Unpaid",
      proofDataUrl: null,
      referenceNumber: "",
      submittedAt: null,
      confirmedAt: null
    },
    items: quote.items.map(i => ({
      productId: i.productId,
      productName: i.productName,
      quantity: i.quantity,
      color: i.color,
      size: i.size || null,
      printMethod: i.printMethod,
      placement: i.placement,
      unitPrice: i.adminUnitPrice || i.estimatedUnitPrice,
      subtotal: i.adminSubtotal || i.estimatedSubtotal,
      designNotes: i.designNotes || "",
      logoDataUrl: i.logoDataUrl || null,
      referenceDataUrl: i.referenceDataUrl || null,
      eventType: i.eventType || "Corporate Giveaway",
      eventTypeOther: i.eventTypeOther || ""
    })),
    timeline: [
      {
        status: "Pending Payment",
        timestamp: now,
        note: `Order generated from quotation ${quote.id}. Awaiting simulated payment.`
      }
    ],
    internalNotes: "",
    createdAt: now,
    updatedAt: now
  };

  orders.unshift(newOrder);
  setStorage(STORAGE_KEYS.ORDERS, orders);
  return newOrder;
}

/**
 * Retrieves orders, optionally filtered by customer ID or email.
 */
export function getOrders(filterCustomerId = null, filterEmail = null) {
  const orders = getStorage(STORAGE_KEYS.ORDERS, []);
  if (filterCustomerId || filterEmail) {
    const cId = filterCustomerId ? String(filterCustomerId).toLowerCase() : "";
    const email = filterEmail ? String(filterEmail).toLowerCase() : "";
    return orders.filter(o => {
      const matchId = cId && (String(o.customerId || "").toLowerCase() === cId);
      const matchEmail = email && (String(o.email || "").toLowerCase() === email);
      return matchId || matchEmail;
    });
  }
  return orders;
}

/**
 * Retrieves a single order by ID.
 */
export function getOrderById(id) {
  const orders = getStorage(STORAGE_KEYS.ORDERS, []);
  return orders.find(o => o.id === id) || null;
}

/**
 * Updates order status and appends timeline log.
 * Deducts inventory when advancing to "Payment Confirmed".
 */
export function updateOrderStatus(orderId, nextStatus, note = "") {
  const orders = getStorage(STORAGE_KEYS.ORDERS, []);
  const order = orders.find(o => o.id === orderId);
  if (!order) return { success: false, message: "Order not found." };

  const now = new Date().toISOString();

  // Handle inventory deduction on Payment Confirmed
  if (nextStatus === "Payment Confirmed" && !order.stockDeducted) {
    const products = getStorage(STORAGE_KEYS.PRODUCTS, []);
    let insufficientItems = [];

    // Check stock first
    for (const item of order.items) {
      const prod = products.find(p => p.id === item.productId);
      if (prod && prod.stock < item.quantity) {
        insufficientItems.push(`${prod.name} (Available: ${prod.stock}, Needed: ${item.quantity})`);
      }
    }

    if (insufficientItems.length > 0) {
      console.warn("Stock warning on confirmation:", insufficientItems);
    }

    // Deduct stock
    for (const item of order.items) {
      const prod = products.find(p => p.id === item.productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - item.quantity);
        prod.availability = computeAvailability(prod.stock);
      }
    }

    setStorage(STORAGE_KEYS.PRODUCTS, products);
    order.stockDeducted = true;
    order.payment.status = "Confirmed";
    order.payment.confirmedAt = now;
  }

  order.status = nextStatus;
  order.updatedAt = now;

  // Add timeline entry
  const defaultNote = note || `Order status updated to ${nextStatus}.`;
  order.timeline.push({
    status: nextStatus,
    timestamp: now,
    note: defaultNote
  });

  setStorage(STORAGE_KEYS.ORDERS, orders);
  return { success: true, order };
}

/**
 * Submits simulated payment proof by customer.
 */
export function submitSimulatedPayment(orderId, { method, referenceNumber, proofDataUrl }) {
  const orders = getStorage(STORAGE_KEYS.ORDERS, []);
  const order = orders.find(o => o.id === orderId);
  if (!order) return { success: false, message: "Order not found." };

  const now = new Date().toISOString();
  order.payment = {
    ...order.payment,
    method: method || "Bank Transfer",
    referenceNumber: referenceNumber || `REF-${Math.floor(100000 + Math.random() * 900000)}`,
    proofDataUrl: proofDataUrl || null,
    status: "Submitted (Awaiting Admin Verification)",
    submittedAt: now
  };

  order.timeline.push({
    status: "Payment Verification",
    timestamp: now,
    note: `Simulated payment submitted via ${method}. Reference: ${order.payment.referenceNumber}. Awaiting admin verification.`
  });

  order.updatedAt = now;
  setStorage(STORAGE_KEYS.ORDERS, orders);

  return { success: true, order };
}

/**
 * Renders an interactive visual stepper/timeline for order tracking.
 */
export function renderOrderStepper(order) {
  const steps = [
    { key: "Pending Payment", label: "Pending Payment", icon: "1" },
    { key: "Payment Confirmed", label: "Payment Confirmed", icon: "2" },
    { key: "In Production", label: "In Production", icon: "3" },
    { key: "Quality Check", label: "Quality Check", icon: "4" },
    { key: "Ready for Shipping", label: "Ready to Ship", icon: "5" },
    { key: "Shipped", label: "Shipped", icon: "6" },
    { key: "Delivered", label: "Delivered", icon: "✓" }
  ];

  if (order.status === "Cancelled") {
    return `
      <div class="order-cancelled-banner">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
        </svg>
        <div>
          <h4>This Order is Cancelled</h4>
          <p>This order has been cancelled. Contact support if you need further assistance.</p>
        </div>
      </div>
    `;
  }

  const currentIdx = steps.findIndex(s => s.key === order.status);

  return `
    <div class="order-stepper-wrapper">
      <div class="stepper-track">
        ${steps.map((step, index) => {
          let stateClass = "step-upcoming";
          let stepDate = "";

          // Find timestamp from timeline
          const timelineEntry = order.timeline.find(t => t.status === step.key);
          if (timelineEntry) {
            stepDate = formatDate(timelineEntry.timestamp, true);
          }

          if (index < currentIdx) {
            stateClass = "step-completed";
          } else if (index === currentIdx) {
            stateClass = "step-active";
          }

          return `
            <div class="stepper-node ${stateClass}">
              <div class="node-circle" aria-label="${escapeHTML(step.label)}">
                ${stateClass === "step-completed" ? "✓" : step.icon}
              </div>
              <div class="node-info">
                <span class="node-label">${escapeHTML(step.label)}</span>
                ${stepDate ? `<span class="node-date">${escapeHTML(stepDate)}</span>` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
}
