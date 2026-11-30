/**
 * Miximize - Quotations & Basket Module
 * Manages the quotation basket, quotation submissions, pricing responses, and state changes.
 */

import { STORAGE_KEYS, getStorage, setStorage, generateSequenceId, findItem, updateItem } from "./storage.js";
import { getCurrentUser } from "./auth.js";
import { updateCartBadge } from "./ui.js";

/**
 * Returns current quotation basket items.
 */
export function getCart() {
  return getStorage(STORAGE_KEYS.CART, []);
}

/**
 * Adds a customized item to the quotation basket.
 */
export function addToCart(customizedItem) {
  const cart = getCart();
  const item = {
    ...customizedItem,
    cartItemId: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    addedAt: new Date().toISOString()
  };

  cart.push(item);
  setStorage(STORAGE_KEYS.CART, cart);
  updateCartBadge();
  return item;
}

/**
 * Updates quantity of an item in the quotation basket.
 */
export function updateCartQuantity(cartItemId, newQuantity) {
  const cart = getCart();
  const item = cart.find(i => i.cartItemId === cartItemId);
  if (!item) return null;

  item.quantity = Math.max(1, parseInt(newQuantity, 10) || 1);
  item.estimatedSubtotal = Math.round(item.estimatedUnitPrice * item.quantity);

  setStorage(STORAGE_KEYS.CART, cart);
  updateCartBadge();
  return item;
}

/**
 * Removes an item from the quotation basket.
 */
export function removeFromCart(cartItemId) {
  const cart = getCart();
  const filtered = cart.filter(i => i.cartItemId !== cartItemId);
  setStorage(STORAGE_KEYS.CART, filtered);
  updateCartBadge();
  return filtered;
}

/**
 * Clears the entire quotation basket.
 */
export function clearCart() {
  setStorage(STORAGE_KEYS.CART, []);
  updateCartBadge();
}

/**
 * Computes estimated subtotal across all basket items.
 */
export function getCartEstimatedTotal() {
  const cart = getCart();
  return cart.reduce((sum, item) => sum + (Number(item.estimatedSubtotal) || 0), 0);
}

/**
 * Submits a new quotation request from basket items.
 */
export function submitQuotationRequest({ customerInfo, shippingAddress, items }) {
  const quotations = getStorage(STORAGE_KEYS.QUOTATIONS, []);
  const nextId = generateSequenceId("QT", quotations);
  const now = new Date().toISOString();

  // 30 days validity placeholder
  const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const estimatedTotal = items.reduce((sum, item) => sum + (Number(item.estimatedSubtotal) || 0), 0);

  const newQuote = {
    id: nextId,
    customerId: customerInfo.id || `guest-${Date.now()}`,
    customerName: customerInfo.fullName,
    company: customerInfo.company || "N/A",
    email: customerInfo.email,
    phone: customerInfo.phone,
    shippingAddress: {
      street: shippingAddress.street || "",
      city: shippingAddress.city || "",
      region: shippingAddress.region || "Metro Manila",
      postalCode: shippingAddress.postalCode || ""
    },
    status: "Submitted", // Submitted, Under Review, Quoted, Revision Requested, Accepted, Declined, Expired
    createdAt: now,
    updatedAt: now,
    validUntil,
    items: items.map(item => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      color: item.color,
      size: item.size || null,
      printMethod: item.printMethod,
      placement: item.placement,
      designNotes: item.designNotes || "",
      logoDataUrl: item.logoDataUrl || null,
      referenceDataUrl: item.referenceDataUrl || null,
      eventType: item.eventType || "Corporate Giveaway",
      eventTypeOther: item.eventTypeOther || "",
      targetDeliveryDate: item.targetDeliveryDate || null,
      estimatedUnitPrice: item.estimatedUnitPrice,
      estimatedSubtotal: item.estimatedSubtotal,
      adminUnitPrice: item.estimatedUnitPrice,
      adminSubtotal: item.estimatedSubtotal
    })),
    estimatedTotal,
    adminPricing: null,
    revisionNotes: null
  };

  quotations.unshift(newQuote);
  setStorage(STORAGE_KEYS.QUOTATIONS, quotations);
  clearCart();

  return newQuote;
}

/**
 * Returns quotations list, filtered by customer if not admin.
 */
export function getQuotations(filterCustomerId = null, filterEmail = null) {
  const quotations = getStorage(STORAGE_KEYS.QUOTATIONS, []);
  if (filterCustomerId || filterEmail) {
    const cId = filterCustomerId ? String(filterCustomerId).toLowerCase() : "";
    const email = filterEmail ? String(filterEmail).toLowerCase() : "";
    return quotations.filter(q => {
      const matchId = cId && (String(q.customerId || "").toLowerCase() === cId);
      const matchEmail = email && (String(q.email || "").toLowerCase() === email);
      return matchId || matchEmail;
    });
  }
  return quotations;
}

/**
 * Finds a single quotation by ID.
 */
export function getQuotationById(id) {
  return findItem(STORAGE_KEYS.QUOTATIONS, id);
}

/**
 * Admin: Responds to a quotation with official verified pricing.
 */
export function respondToQuotation(quoteId, { itemsPricing, shippingFee, discount = 0, adminNotes, validityDays = 30 }) {
  const quotations = getStorage(STORAGE_KEYS.QUOTATIONS, []);
  const quote = quotations.find(q => q.id === quoteId);
  if (!quote) return null;

  let calculatedSubtotal = 0;
  if (Array.isArray(itemsPricing)) {
    quote.items.forEach((item, index) => {
      const price = itemsPricing[index];
      if (price !== undefined) {
        item.adminUnitPrice = Number(price.unitPrice);
        item.adminSubtotal = Math.round(item.adminUnitPrice * item.quantity);
        calculatedSubtotal += item.adminSubtotal;
      }
    });
  } else {
    calculatedSubtotal = quote.items.reduce((sum, i) => sum + (i.adminSubtotal || i.estimatedSubtotal), 0);
  }

  const fee = Number(shippingFee) || 0;
  const disc = Number(discount) || 0;
  const grandTotal = Math.max(0, calculatedSubtotal + fee - disc);

  quote.adminPricing = {
    subtotal: calculatedSubtotal,
    shippingFee: fee,
    discount: disc,
    grandTotal,
    notes: adminNotes || ""
  };

  quote.status = "Quoted";
  quote.updatedAt = new Date().toISOString();
  quote.validUntil = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000).toISOString();

  setStorage(STORAGE_KEYS.QUOTATIONS, quotations);
  return quote;
}

/**
 * Customer: Accepts quotation.
 */
export function acceptQuotation(quoteId) {
  const quotations = getStorage(STORAGE_KEYS.QUOTATIONS, []);
  const quote = quotations.find(q => q.id === quoteId);
  if (!quote) return null;

  quote.status = "Accepted";
  quote.updatedAt = new Date().toISOString();
  setStorage(STORAGE_KEYS.QUOTATIONS, quotations);
  return quote;
}

/**
 * Customer: Declines quotation.
 */
export function declineQuotation(quoteId, reason = "") {
  const quotations = getStorage(STORAGE_KEYS.QUOTATIONS, []);
  const quote = quotations.find(q => q.id === quoteId);
  if (!quote) return null;

  quote.status = "Declined";
  quote.declineReason = reason;
  quote.updatedAt = new Date().toISOString();
  setStorage(STORAGE_KEYS.QUOTATIONS, quotations);
  return quote;
}

/**
 * Customer: Requests revision on quotation.
 */
export function requestRevision(quoteId, revisionComments) {
  const quotations = getStorage(STORAGE_KEYS.QUOTATIONS, []);
  const quote = quotations.find(q => q.id === quoteId);
  if (!quote) return null;

  quote.status = "Revision Requested";
  quote.revisionNotes = revisionComments;
  quote.updatedAt = new Date().toISOString();
  setStorage(STORAGE_KEYS.QUOTATIONS, quotations);
  return quote;
}
