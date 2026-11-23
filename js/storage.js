/**
 * Miximize - Storage Module
 * Central wrapper for localStorage persistence, data seeding, image processing, and hashing.
 */

import { SEED_DATA } from "../data/seed.js";

export const STORAGE_KEYS = {
  PRODUCTS: "miximize_products",
  USERS: "miximize_users",
  CURRENT_USER: "miximize_currentUser",
  SHIPPING_RATES: "miximize_shippingRates",
  FAQS: "miximize_faqs",
  QUOTATIONS: "miximize_quotations",
  ORDERS: "miximize_orders",
  CART: "miximize_cart",
  INQUIRIES: "miximize_inquiries",
  INITIALIZED: "miximize_initialized_v1"
};

/**
 * Computes availability badge based on numeric stock count.
 */
export function computeAvailability(stock) {
  const count = Number(stock) || 0;
  if (count <= 0) return "Out of Stock";
  if (count < 50) return "Low Stock";
  return "In Stock";
}

/**
 * Initializes localStorage with seed data if not previously set or on reset.
 */
export function initStorage(forceReset = false) {
  try {
    const isInit = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
    if (!isInit || forceReset) {
      // Seed products with computed availability
      const products = SEED_DATA.products.map(p => ({
        ...p,
        availability: computeAvailability(p.stock)
      }));

      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(SEED_DATA.users));
      localStorage.setItem(STORAGE_KEYS.SHIPPING_RATES, JSON.stringify(SEED_DATA.shippingRates));
      localStorage.setItem(STORAGE_KEYS.FAQS, JSON.stringify(SEED_DATA.faqs));
      localStorage.setItem(STORAGE_KEYS.QUOTATIONS, JSON.stringify(SEED_DATA.quotations));
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(SEED_DATA.orders));
      localStorage.setItem(STORAGE_KEYS.INQUIRIES, JSON.stringify(SEED_DATA.inquiries));

      if (forceReset) {
        localStorage.removeItem(STORAGE_KEYS.CART);
        // keep current user logged in if valid
      } else {
        if (!localStorage.getItem(STORAGE_KEYS.CART)) {
          localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify([]));
        }
      }

      localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
      return true;
    }
    return false;
  } catch (err) {
    console.error("Failed to initialize localStorage:", err);
    return false;
  }
}

/**
 * Generic getter with JSON parsing and fallback.
 */
export function getStorage(key, fallback = []) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.error(`Error reading key "${key}" from localStorage:`, err);
    return fallback;
  }
}

/**
 * Generic setter with JSON stringification.
 */
export function setStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`Error writing key "${key}" to localStorage:`, err);
    return false;
  }
}

/**
 * Helper to find item by ID in a storage collection.
 */
export function findItem(key, id) {
  const items = getStorage(key, []);
  return items.find(item => item.id === id) || null;
}

/**
 * Helper to insert an item into a collection.
 */
export function insertItem(key, item) {
  const items = getStorage(key, []);
  items.push(item);
  setStorage(key, items);
  return item;
}

/**
 * Helper to update an item by ID using a patch or callback.
 */
export function updateItem(key, id, updater) {
  const items = getStorage(key, []);
  const index = items.findIndex(item => item.id === id);
  if (index === -1) return null;

  const current = items[index];
  const updated = typeof updater === "function" ? updater(current) : { ...current, ...updater };
  items[index] = updated;
  setStorage(key, items);
  return updated;
}

/**
 * Helper to remove an item by ID.
 */
export function removeItem(key, id) {
  const items = getStorage(key, []);
  const filtered = items.filter(item => item.id !== id);
  setStorage(key, filtered);
  return filtered;
}

/**
 * Resets all demo data to factory seed.
 */
export function resetDemoData() {
  const currentUser = getStorage(STORAGE_KEYS.CURRENT_USER, null);
  initStorage(true);
  if (currentUser) {
    setStorage(STORAGE_KEYS.CURRENT_USER, currentUser);
  }
}

/**
 * Generates next human-readable ID with year and sequence (e.g. QT-2026-0002 or ORD-2026-0002).
 */
export function generateSequenceId(prefix, existingItems) {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  const regex = new RegExp(`^${prefix}-${year}-(\\d+)$`);

  for (const item of existingItems) {
    if (item && item.id) {
      const match = item.id.match(regex);
      if (match && match[1]) {
        const seq = parseInt(match[1], 10);
        if (seq > maxSeq) maxSeq = seq;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(4, "0");
  return `${prefix}-${year}-${nextSeq}`;
}

/**
 * File reader helper: validates type (png/jpg/webp) and size (< 1MB), returns base64 data URL.
 */
export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      return reject(new Error("No file provided"));
    }

    const validTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      return reject(new Error("Invalid file format. Please upload a PNG, JPG, or WEBP image."));
    }

    const MAX_SIZE = 1 * 1024 * 1024; // 1 MB limit
    if (file.size > MAX_SIZE) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
      return reject(new Error(`File is too large (${sizeMB} MB). Maximum allowed size is 1 MB.`));
    }

    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read image file. Please try again."));
    reader.readAsDataURL(file);
  });
}

/**
 * Simple password hashing using Web Crypto SHA-256 with fallback.
 */
export async function hashPassword(plainText) {
  if (!plainText) return "";
  try {
    if (window.crypto && window.crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(plainText);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) {
    console.warn("Web Crypto unavailable, using fallback hash", e);
  }

  // Deterministic fallback hash if crypto.subtle is unavailable
  let hash = 0;
  for (let i = 0; i < plainText.length; i++) {
    const char = plainText.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return "demo_hash_" + Math.abs(hash).toString(16);
}

// Ensure storage is initialized as soon as this module is loaded
initStorage();
