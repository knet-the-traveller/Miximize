/**
 * Miximize - Shared UI Module
 * Injects persistent Header, Footer, and AI Assistant widget across all pages.
 * Provides toast notifications, modal dialogues, XSS sanitization, and formatting utilities.
 */

import { getCurrentUser } from "./auth.js";
import { STORAGE_KEYS, getStorage } from "./storage.js";
import { initAssistantWidget } from "./assistant.js";

/**
 * Formats a number as Philippine Peso (PHP).
 */
export function formatPHP(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(num);
}

/**
 * Formats an ISO date string into a readable Philippine standard date.
 */
export function formatDate(isoString, includeTime = false) {
  if (!isoString) return "N/A";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;

  const options = {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Manila"
  };

  if (includeTime) {
    options.hour = "2-digit";
    options.minute = "2-digit";
  }

  return date.toLocaleDateString("en-PH", options);
}

/**
 * Escapes HTML characters to prevent XSS injection.
 */
export function escapeHTML(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Formats event type, appending specified custom event if "Others".
 */
export function formatEventType(eventType, eventTypeOther = "") {
  if (!eventType) return "Corporate Giveaway";
  if (eventType === "Others" || eventType === "Other") {
    const trimmedOther = (eventTypeOther || "").trim();
    return trimmedOther ? `Others: ${trimmedOther}` : "Others";
  }
  return eventType;
}

/**
 * Displays a toast notification in the corner of the screen.
 */
export function showToast(message, type = "info", duration = 4000) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;

  const icons = {
    success: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>`,
    error: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    warning: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    info: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`
  };

  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span class="toast-message">${escapeHTML(message)}</span>
    <button class="toast-close" aria-label="Close">&times;</button>
  `;

  container.appendChild(toast);

  // Close handler
  const closeBtn = toast.querySelector(".toast-close");
  const dismiss = () => {
    toast.classList.add("toast-leaving");
    setTimeout(() => toast.remove(), 250);
  };
  closeBtn.addEventListener("click", dismiss);

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }
}

/**
 * Displays a generic modal window.
 */
export function showModal({ title, contentHtml, footerHtml = "", onClose = null }) {
  closeModal(); // remove any existing

  const backdrop = document.createElement("div");
  backdrop.id = "global-modal-backdrop";
  backdrop.className = "modal-backdrop";

  backdrop.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-header">
        <h3 id="modal-title" class="modal-title">${escapeHTML(title)}</h3>
        <button class="modal-close-btn" id="modal-close-x" aria-label="Close dialog">&times;</button>
      </div>
      <div class="modal-body" id="modal-body-container">
        ${contentHtml}
      </div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ""}
    </div>
  `;

  document.body.appendChild(backdrop);
  document.body.classList.add("modal-open");

  const closeDialog = () => {
    closeModal();
    if (typeof onClose === "function") onClose();
  };

  backdrop.querySelector("#modal-close-x").addEventListener("click", closeDialog);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeDialog();
  });

  return backdrop;
}

/**
 * Closes the active modal window.
 */
export function closeModal() {
  const modal = document.getElementById("global-modal-backdrop");
  if (modal) modal.remove();
  document.body.classList.remove("modal-open");
}

/**
 * Updates basket item count badge in header.
 */
export function updateCartBadge() {
  if (typeof document === "undefined") return;
  const badge = document.getElementById("cart-badge-count");
  if (!badge) return;

  const cart = getStorage(STORAGE_KEYS.CART, []);
  const count = cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);

  if (count > 0) {
    badge.textContent = count > 99 ? "99+" : count;
    badge.style.display = "inline-flex";
  } else {
    badge.textContent = "0";
    badge.style.display = "none";
  }
}

/**
 * Renders and injects shared Header and Footer navigation.
 */
export function injectSharedLayout() {
  const user = getCurrentUser();
  const isAdmin = user && user.role === "admin";
  const currentPath = window.location.pathname.split("/").pop() || "index.html";

  // 1. INJECT HEADER
  const headerContainer = document.getElementById("site-header");
  if (headerContainer) {
    headerContainer.innerHTML = `
      <header class="header-main">
        <div class="header-inner container">
          <a href="index.html" class="brand-logo" aria-label="Miximize Homepage">
            <span class="brand-icon">
              <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
                <rect width="32" height="32" rx="8" fill="#1e3a8a"/>
                <path d="M8 22 L16 10 L24 22 Z" fill="#f59e0b"/>
                <circle cx="16" cy="18" r="4" fill="#ffffff"/>
              </svg>
            </span>
            <span class="brand-text">
              <span class="brand-name">Miximize</span>
              <span class="brand-tagline">Give more. Brand better.</span>
            </span>
          </a>

          <button class="mobile-nav-toggle" id="mobile-nav-toggle" aria-label="Toggle navigation menu" aria-expanded="false">
            <span class="hamburger-bar"></span>
            <span class="hamburger-bar"></span>
            <span class="hamburger-bar"></span>
          </button>

          <nav class="nav-menu" id="nav-menu" aria-label="Main Navigation">
            <ul class="nav-list">
              <li><a href="index.html" class="nav-link ${currentPath === "index.html" || currentPath === "" ? "active" : ""}">Home</a></li>
              <li><a href="catalog.html" class="nav-link ${currentPath === "catalog.html" || currentPath === "product.html" ? "active" : ""}">Products</a></li>
              <li><a href="mockups.html" class="nav-link ${currentPath === "mockups.html" ? "active" : ""}">Mockups</a></li>
              <li><a href="quotations.html" class="nav-link ${currentPath === "quotations.html" ? "active" : ""}">Quotations</a></li>
              <li><a href="orders.html" class="nav-link ${currentPath === "orders.html" ? "active" : ""}">Orders</a></li>
              ${isAdmin ? `<li><a href="admin.html" class="nav-link nav-admin-link ${currentPath === "admin.html" ? "active" : ""}">Admin</a></li>` : ""}
            </ul>

            <div class="nav-actions">
              <a href="cart.html" class="nav-cart-btn ${currentPath === "cart.html" ? "active" : ""}" aria-label="Quotation Basket">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
                  <line x1="3" y1="6" x2="21" y2="6"/>
                  <path d="M16 10a4 4 0 0 1-8 0"/>
                </svg>
                <span class="cart-label">Basket</span>
                <span id="cart-badge-count" class="cart-badge" style="display:none;">0</span>
              </a>

              <a href="account.html" class="nav-account-btn ${currentPath === "account.html" ? "active" : ""}">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
                <span>${user ? escapeHTML(user.fullName.split(" ")[0]) : "Account"}</span>
              </a>
            </div>
          </nav>
        </div>
      </header>
    `;

    // Mobile nav toggle handler
    const toggleBtn = document.getElementById("mobile-nav-toggle");
    const navMenu = document.getElementById("nav-menu");
    if (toggleBtn && navMenu) {
      toggleBtn.addEventListener("click", () => {
        const isOpen = navMenu.classList.toggle("nav-open");
        toggleBtn.setAttribute("aria-expanded", String(isOpen));
      });
    }

    updateCartBadge();
  }

  // 2. INJECT FOOTER
  const footerContainer = document.getElementById("site-footer");
  if (footerContainer) {
    footerContainer.innerHTML = `
      <footer class="footer-main">
        <div class="container footer-grid">
          <div class="footer-col brand-col">
            <div class="brand-logo footer-logo">
              <span class="brand-icon">
                <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
                  <rect width="32" height="32" rx="8" fill="#3b82f6"/>
                  <path d="M8 22 L16 10 L24 22 Z" fill="#f59e0b"/>
                  <circle cx="16" cy="18" r="4" fill="#ffffff"/>
                </svg>
              </span>
              <span class="brand-text">
                <span class="brand-name">Miximize</span>
                <span class="brand-tagline">Give more. Brand better.</span>
              </span>
            </div>
            <p class="footer-desc">
              The premier B2B custom merchandise and corporate giveaway fulfillment system in the Philippines. Precision branding, tiered wholesale pricing, and verified factory turnaround.
            </p>
            <div class="footer-sample-note">
              <strong>Sample Data Notice:</strong> All products, pricing, and company names shown are for demonstration purposes. Simulated checkout only.
            </div>
          </div>

          <div class="footer-col">
            <h4>Quick Links</h4>
            <ul class="footer-links">
              <li><a href="index.html">Home Overview</a></li>
              <li><a href="catalog.html">Products</a></li>
              <li><a href="mockups.html">Mockups</a></li>
              <li><a href="cart.html">Quotation Basket</a></li>
              <li><a href="quotations.html">Track Quotations</a></li>
              <li><a href="orders.html">Order Status Timeline</a></li>
              <li><a href="account.html">Customer Portal</a></li>
            </ul>
          </div>

          <div class="footer-col">
            <h4>Corporate Solutions</h4>
            <ul class="footer-links">
              <li><a href="catalog.html?category=Accessories">Executive Umbrellas & Pins</a></li>
              <li><a href="catalog.html?category=Drinkware">Matte Tumblers & Ceramic Mugs</a></li>
              <li><a href="catalog.html?category=Apparel">Custom Combed Cotton T-Shirts</a></li>
              <li><a href="catalog.html?category=Bags">Eco Canvas Tote Bags</a></li>
              <li><a href="catalog.html?category=Stationery">Hardbound Leatherette Journals</a></li>
            </ul>
          </div>

          <div class="footer-col contact-col">
            <h4>Headquarters</h4>
            <p class="contact-line">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              <span>123 Ayala Avenue, Makati City, Metro Manila, Philippines 1226</span>
            </p>
            <p class="contact-line">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              <span>sales@miximize.com</span>
            </p>
            <p class="contact-line">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              <span>+63 2 8888 6494 (Mon-Fri 8:30am-5:30pm)</span>
            </p>
            <div class="admin-quick-link">
              <a href="admin.html" class="btn btn-outline-sm">Admin Control Panel</a>
            </div>
          </div>
        </div>

        <div class="footer-bottom">
          <div class="container footer-bottom-inner">
            <p>&copy; ${new Date().getFullYear()} Miximize Philippines Inc. All rights reserved. Built for B2B Corporate Giveaway Excellence.</p>
            <div class="footer-legal-links">
              <span>Sample Philippine Peso (PHP) Wholesale Rates</span>
              <span>&bull;</span>
              <a href="admin.html">Demo Admin Access</a>
            </div>
          </div>
        </div>
      </footer>
    `;
  }

  // 3. INITIALIZE AI ASSISTANT WIDGET
  initAssistantWidget();
}

// Auto-run once DOM is ready
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectSharedLayout);
  } else {
    injectSharedLayout();
  }
}
