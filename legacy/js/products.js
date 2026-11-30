/**
 * Miximize - Products Module
 * Handles querying, filtering, sorting, price tier calculations, and card rendering.
 */

import { STORAGE_KEYS, getStorage, setStorage, computeAvailability } from "./storage.js";
import { formatPHP, escapeHTML } from "./ui.js";
import { getProductIllustration } from "./illustrations.js";

/**
 * Returns all active products, or all products if includeInactive is true.
 */
export function getAllProducts(includeInactive = false) {
  const products = getStorage(STORAGE_KEYS.PRODUCTS, []);
  return includeInactive ? products : products.filter(p => p.active !== false);
}

/**
 * Gets a single product by its ID.
 */
export function getProductById(id) {
  const products = getStorage(STORAGE_KEYS.PRODUCTS, []);
  return products.find(p => p.id === id) || null;
}

/**
 * Calculates unit price and discount based on quantity and product price tiers.
 */
export function calculateTierPrice(product, quantity) {
  const qty = parseInt(quantity, 10) || 0;
  if (!product) return { unitPrice: 0, discountPercent: 0, subtotal: 0, isBelowMin: true };

  const minQty = product.minQty || 1;
  const isBelowMin = qty < minQty;

  // Find the highest qualifying tier
  let applicableTier = null;
  if (Array.isArray(product.priceTiers) && product.priceTiers.length > 0) {
    const sortedTiers = [...product.priceTiers].sort((a, b) => b.minQty - a.minQty);
    applicableTier = sortedTiers.find(t => qty >= t.minQty);
  }

  const unitPrice = applicableTier ? applicableTier.unitPrice : product.basePrice;
  const discountPercent = applicableTier ? applicableTier.discountPercent : 0;
  const subtotal = Math.round(unitPrice * qty);

  return {
    unitPrice,
    discountPercent,
    subtotal,
    isBelowMin,
    minQty,
    applicableTier
  };
}

/**
 * Filters and sorts products list.
 */
export function filterProducts({
  search = "",
  categories = [],
  minPrice = null,
  maxPrice = null,
  inStockOnly = false,
  sortBy = "featured"
} = {}) {
  let list = getAllProducts(false);

  // Search filter
  const term = (search || "").trim().toLowerCase();
  if (term) {
    list = list.filter(p => {
      const nameMatch = p.name.toLowerCase().includes(term);
      const descMatch = p.description.toLowerCase().includes(term);
      const catMatch = p.category.toLowerCase().includes(term);
      const tagMatch = Array.isArray(p.tags) && p.tags.some(t => t.toLowerCase().includes(term));
      return nameMatch || descMatch || catMatch || tagMatch;
    });
  }

  // Categories filter
  if (Array.isArray(categories) && categories.length > 0) {
    list = list.filter(p => categories.includes(p.category));
  }

  // Price range (checks product.basePrice)
  if (minPrice !== null && !isNaN(minPrice)) {
    list = list.filter(p => p.basePrice >= Number(minPrice));
  }
  if (maxPrice !== null && !isNaN(maxPrice)) {
    list = list.filter(p => p.basePrice <= Number(maxPrice));
  }

  // In-stock only
  if (inStockOnly) {
    list = list.filter(p => Number(p.stock) > 0);
  }

  // Sort
  list.sort((a, b) => {
    switch (sortBy) {
      case "price-asc":
        return a.basePrice - b.basePrice;
      case "price-desc":
        return b.basePrice - a.basePrice;
      case "name-asc":
        return a.name.localeCompare(b.name);
      case "name-desc":
        return b.name.localeCompare(a.name);
      case "featured":
      default:
        // featured first, then by name
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return a.name.localeCompare(b.name);
    }
  });

  return list;
}

/**
 * Renders HTML for a single product card.
 */
export function renderProductCard(product) {
  const availability = computeAvailability(product.stock);
  const availClass = availability === "In Stock" ? "badge-success" : availability === "Low Stock" ? "badge-warning" : "badge-danger";

  // Calculate lowest possible price tier
  let lowestPrice = product.basePrice;
  if (Array.isArray(product.priceTiers) && product.priceTiers.length > 0) {
    lowestPrice = Math.min(...product.priceTiers.map(t => t.unitPrice));
  }

  return `
    <article class="product-card" data-id="${escapeHTML(product.id)}">
      <div class="product-card-media">
        <a href="product.html?id=${encodeURIComponent(product.id)}" class="product-media-link" aria-label="View ${escapeHTML(product.name)}">
          ${getProductIllustration(product.id)}
        </a>
        <div class="product-card-badges">
          ${product.badgeText ? `<span class="badge badge-accent">${escapeHTML(product.badgeText)}</span>` : ""}
          <span class="badge ${availClass}">${escapeHTML(availability)}</span>
        </div>
      </div>

      <div class="product-card-body">
        <span class="product-category">${escapeHTML(product.category)}</span>
        <h3 class="product-title">
          <a href="product.html?id=${encodeURIComponent(product.id)}">${escapeHTML(product.name)}</a>
        </h3>
        <p class="product-desc">${escapeHTML(product.description.slice(0, 95))}...</p>

        <div class="product-card-meta">
          <div class="product-pricing">
            <span class="price-label">Wholesale from</span>
            <span class="price-val">${formatPHP(lowestPrice)}<small>/pc</small></span>
          </div>
          <div class="product-moq">
            <span class="moq-label">MOQ</span>
            <span class="moq-val">${product.minQty} pcs</span>
          </div>
        </div>

        <div class="product-card-footer">
          <a href="product.html?id=${encodeURIComponent(product.id)}" class="btn btn-primary btn-block">
            <span>Customize &amp; Quote</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
          </a>
        </div>
      </div>
    </article>
  `;
}

/**
 * Admin: Add or update a product.
 */
export function saveProduct(productData) {
  const products = getStorage(STORAGE_KEYS.PRODUCTS, []);
  const isNew = !productData.id;
  const id = isNew ? `prod-${Date.now()}` : productData.id;

  const product = {
    ...productData,
    id,
    stock: Number(productData.stock) || 0,
    basePrice: Number(productData.basePrice) || 0,
    minQty: Number(productData.minQty) || 1,
    availability: computeAvailability(productData.stock),
    active: productData.active !== false
  };

  if (isNew) {
    products.push(product);
  } else {
    const idx = products.findIndex(p => p.id === id);
    if (idx !== -1) {
      products[idx] = product;
    } else {
      products.push(product);
    }
  }

  setStorage(STORAGE_KEYS.PRODUCTS, products);
  return product;
}

/**
 * Admin: Delete a product by ID.
 */
export function deleteProduct(id) {
  const products = getStorage(STORAGE_KEYS.PRODUCTS, []);
  const filtered = products.filter(p => p.id !== id);
  setStorage(STORAGE_KEYS.PRODUCTS, filtered);
  return true;
}

/**
 * Admin: Update stock and sync availability.
 */
export function updateStock(id, newStock) {
  const products = getStorage(STORAGE_KEYS.PRODUCTS, []);
  const product = products.find(p => p.id === id);
  if (!product) return null;

  product.stock = Math.max(0, Number(newStock) || 0);
  product.availability = computeAvailability(product.stock);
  setStorage(STORAGE_KEYS.PRODUCTS, products);
  return product;
}
