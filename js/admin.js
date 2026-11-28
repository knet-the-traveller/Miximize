/**
 * Miximize - Admin Dashboard Controller
 * Manages overview analytics, canvas charts, product CRUD, inventory,
 * quotations pricing responses, order status progression, FAQs CRUD, customers, and CSV exports.
 */

import {
  STORAGE_KEYS,
  getStorage,
  setStorage,
  resetDemoData,
  computeAvailability
} from "./storage.js";
import { requireAuth } from "./auth.js";
import { getAllProducts, saveProduct, deleteProduct, updateStock } from "./products.js";
import { getQuotations, respondToQuotation } from "./quotes.js";
import { getOrders, updateOrderStatus, ORDER_STATUSES } from "./orders.js";
import { formatPHP, formatDate, escapeHTML, showToast, showModal, closeModal, formatEventType } from "./ui.js";
import { getProductIllustration } from "./illustrations.js";

/**
 * Initializes the Admin Dashboard.
 */
export function initAdminDashboard() {
  const admin = requireAuth("admin");
  if (!admin) return;

  setupNavigationTabs();
  setupResetDataBtn();
  setupCsvExports();

  // Load initial active tab
  renderOverviewTab();
}

/**
 * Sets up tab navigation in the admin dashboard.
 */
function setupNavigationTabs() {
  const tabLinks = document.querySelectorAll(".admin-tab-btn");
  tabLinks.forEach(btn => {
    btn.addEventListener("click", () => {
      tabLinks.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");

      const tabId = btn.getAttribute("data-tab");
      document.querySelectorAll(".admin-tab-content").forEach(c => c.style.display = "none");

      const target = document.getElementById(`tab-${tabId}`);
      if (target) {
        target.style.display = "block";
      }

      // Refresh data for the selected tab
      switch (tabId) {
        case "overview":
          renderOverviewTab();
          break;
        case "products":
          renderProductsTab();
          break;
        case "inventory":
          renderInventoryTab();
          break;
        case "quotations":
          renderQuotationsTab();
          break;
        case "orders":
          renderOrdersTab();
          break;
        case "faqs":
          renderFaqsTab();
          break;
        case "customers":
          renderCustomersTab();
          break;
        case "inquiries":
          renderInquiriesTab();
          break;
        case "shipping":
          renderShippingTab();
          break;
      }
    });
  });
}

/**
 * Hook up the reset demo data button.
 */
function setupResetDataBtn() {
  const resetBtn = document.getElementById("admin-reset-demo-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (confirm("Are you sure you want to reset all demo data? Any new quotations, orders, or customized items will be restored to default seed.")) {
        resetDemoData();
        showToast("Demo data successfully reset to factory seed!", "success");
        setTimeout(() => window.location.reload(), 600);
      }
    });
  }
}

/**
 * Hook up CSV export buttons.
 */
function setupCsvExports() {
  const exportQuotesBtn = document.getElementById("export-quotes-csv");
  if (exportQuotesBtn) {
    exportQuotesBtn.addEventListener("click", () => {
      const quotes = getQuotations();
      if (quotes.length === 0) return showToast("No quotations to export.", "warning");

      const headers = ["Quote ID", "Customer", "Company", "Email", "Phone", "Status", "Items Count", "Event Type", "Estimated Total", "Admin Total", "Created At"];
      const rows = quotes.map(q => [
        q.id,
        `"${q.customerName.replace(/"/g, '""')}"`,
        `"${(q.company || '').replace(/"/g, '""')}"`,
        q.email,
        q.phone,
        q.status,
        q.items.length,
        `"${(q.items || []).map(i => formatEventType(i.eventType, i.eventTypeOther)).join('; ').replace(/"/g, '""')}"`,
        q.estimatedTotal,
        q.adminPricing ? q.adminPricing.grandTotal : 0,
        q.createdAt
      ]);

      downloadCSV("miximize-quotations.csv", headers, rows);
    });
  }

  const exportOrdersBtn = document.getElementById("export-orders-csv");
  if (exportOrdersBtn) {
    exportOrdersBtn.addEventListener("click", () => {
      const orders = getOrders();
      if (orders.length === 0) return showToast("No orders to export.", "warning");

      const headers = ["Order ID", "Quote Ref", "Customer", "Company", "Status", "Payment Status", "Payment Method", "Event Type", "Grand Total", "Created At"];
      const rows = orders.map(o => [
        o.id,
        o.quotationId,
        `"${o.customerName.replace(/"/g, '""')}"`,
        `"${(o.company || '').replace(/"/g, '""')}"`,
        o.status,
        o.payment ? o.payment.status : "N/A",
        o.payment ? o.payment.method : "N/A",
        `"${(o.items || []).map(i => formatEventType(i.eventType, i.eventTypeOther)).join('; ').replace(/"/g, '""')}"`,
        o.pricing.grandTotal,
        o.createdAt
      ]);

      downloadCSV("miximize-orders.csv", headers, rows);
    });
  }
}

function downloadCSV(filename, headers, rows) {
  const csvContent = "data:text/csv;charset=utf-8," +
    [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  showToast(`Exported ${filename}`, "success");
}

/* =========================================================================
   TAB 1: OVERVIEW & CANVAS CHARTS
   ========================================================================= */
function renderOverviewTab() {
  const quotations = getQuotations();
  const orders = getOrders();
  const products = getAllProducts(true);

  // Metrics
  const openQuotes = quotations.filter(q => q.status === "Submitted" || q.status === "Revision Requested").length;
  const pendingOrders = orders.filter(o => o.status === "Pending Payment").length;
  const inProdOrders = orders.filter(o => o.status === "In Production" || o.status === "Quality Check").length;
  const lowStockProds = products.filter(p => p.stock < 50).length;

  const confirmedOrders = orders.filter(o => o.status !== "Cancelled" && o.status !== "Pending Payment");
  const totalRevenue = confirmedOrders.reduce((sum, o) => sum + (Number(o.pricing.grandTotal) || 0), 0);

  // Update KPI card elements
  const elRev = document.getElementById("kpi-revenue");
  const elOpenQ = document.getElementById("kpi-open-quotes");
  const elPendingOrd = document.getElementById("kpi-pending-orders");
  const elInProdOrd = document.getElementById("kpi-inprod-orders");
  const elLowStock = document.getElementById("kpi-low-stock");

  if (elRev) elRev.textContent = formatPHP(totalRevenue);
  if (elOpenQ) elOpenQ.textContent = openQuotes;
  if (elPendingOrd) elPendingOrd.textContent = pendingOrders;
  if (elInProdOrd) elInProdOrd.textContent = inProdOrders;
  if (elLowStock) elLowStock.textContent = lowStockProds;

  // Render HTML5 Canvas Chart
  drawOverviewCanvasChart(orders);
}

function drawOverviewCanvasChart(orders) {
  const canvas = document.getElementById("admin-canvas-chart");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.parentElement.clientWidth || 600;
  const height = 260;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.scale(dpr, dpr);

  ctx.clearRect(0, 0, width, height);

  // Group orders by simplified status categories
  const statusCounts = {
    "Pending Payment": 0,
    "Payment Confirmed": 0,
    "In Production": 0,
    "Ready / Shipped": 0,
    "Delivered": 0
  };

  orders.forEach(o => {
    if (o.status === "Pending Payment") statusCounts["Pending Payment"]++;
    else if (o.status === "Payment Confirmed") statusCounts["Payment Confirmed"]++;
    else if (o.status === "In Production" || o.status === "Quality Check") statusCounts["In Production"]++;
    else if (o.status === "Ready for Shipping" || o.status === "Shipped") statusCounts["Ready / Shipped"]++;
    else if (o.status === "Delivered") statusCounts["Delivered"]++;
  });

  const categories = Object.keys(statusCounts);
  const values = Object.values(statusCounts);
  const maxVal = Math.max(5, ...values);

  // Chart layout
  const paddingLeft = 50;
  const paddingBottom = 45;
  const paddingTop = 30;
  const paddingRight = 30;
  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  // Background Grid Lines
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#64748b";
  ctx.font = "11px Inter, sans-serif";
  ctx.textAlign = "right";

  const gridSteps = 4;
  for (let i = 0; i <= gridSteps; i++) {
    const yVal = Math.round((maxVal / gridSteps) * i);
    const yPos = height - paddingBottom - (chartHeight / gridSteps) * i;

    ctx.beginPath();
    ctx.moveTo(paddingLeft, yPos);
    ctx.lineTo(width - paddingRight, yPos);
    ctx.stroke();

    ctx.fillText(String(yVal), paddingLeft - 8, yPos + 4);
  }

  // Draw Bars
  const barColors = ["#f59e0b", "#3b82f6", "#8b5cf6", "#06b6d4", "#10b981"];
  const barWidth = Math.min(50, (chartWidth / categories.length) * 0.55);
  const gap = chartWidth / categories.length;

  categories.forEach((cat, idx) => {
    const val = values[idx];
    const barHeight = (val / maxVal) * chartHeight;
    const xPos = paddingLeft + idx * gap + (gap - barWidth) / 2;
    const yPos = height - paddingBottom - barHeight;

    // Bar rectangle
    ctx.fillStyle = barColors[idx % barColors.length];
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(xPos, yPos, barWidth, barHeight, [4, 4, 0, 0]) : ctx.rect(xPos, yPos, barWidth, barHeight);
    ctx.fill();

    // Value label on top of bar
    ctx.fillStyle = "#1e293b";
    ctx.font = "bold 12px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(val), xPos + barWidth / 2, Math.max(16, yPos - 6));

    // Category label on x-axis
    ctx.fillStyle = "#475569";
    ctx.font = "11px Inter, sans-serif";
    ctx.fillText(cat, xPos + barWidth / 2, height - paddingBottom + 18);
  });
}

/* =========================================================================
   TAB 2: PRODUCTS CRUD
   ========================================================================= */
function renderProductsTab() {
  const container = document.getElementById("admin-products-table-body");
  if (!container) return;

  const products = getAllProducts(true);

  container.innerHTML = products.map(prod => `
    <tr>
      <td style="width: 50px;">
        <div style="width: 44px; height: 44px;">
          ${getProductIllustration(prod.id)}
        </div>
      </td>
      <td>
        <strong>${escapeHTML(prod.name)}</strong>
        <div class="text-muted" style="font-size:0.8rem;">${escapeHTML(prod.id)} &bull; ${escapeHTML(prod.category)}</div>
      </td>
      <td>${formatPHP(prod.basePrice)}/pc</td>
      <td>${prod.minQty} pcs</td>
      <td>
        <span class="badge ${prod.stock < 50 ? 'badge-warning' : 'badge-success'}">${prod.stock}</span>
      </td>
      <td>
        <span class="badge ${prod.active ? 'badge-success' : 'badge-danger'}">
          ${prod.active ? 'Active' : 'Inactive'}
        </span>
      </td>
      <td style="text-align: right;">
        <button class="btn btn-outline-sm edit-prod-btn" data-id="${escapeHTML(prod.id)}">Edit</button>
        <button class="btn btn-outline-sm toggle-prod-btn" data-id="${escapeHTML(prod.id)}">${prod.active ? 'Deactivate' : 'Activate'}</button>
        <button class="btn btn-danger-sm delete-prod-btn" data-id="${escapeHTML(prod.id)}">Delete</button>
      </td>
    </tr>
  `).join("");

  // Attach button events
  container.querySelectorAll(".edit-prod-btn").forEach(btn => {
    btn.addEventListener("click", () => openProductModal(btn.getAttribute("data-id")));
  });

  container.querySelectorAll(".toggle-prod-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const prodId = btn.getAttribute("data-id");
      const prod = products.find(p => p.id === prodId);
      if (prod) {
        prod.active = !prod.active;
        saveProduct(prod);
        showToast(`${prod.name} is now ${prod.active ? 'active' : 'inactive'}.`, "info");
        renderProductsTab();
      }
    });
  });

  container.querySelectorAll(".delete-prod-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const prodId = btn.getAttribute("data-id");
      if (confirm(`Are you sure you want to delete product ${prodId}?`)) {
        deleteProduct(prodId);
        showToast("Product deleted.", "info");
        renderProductsTab();
      }
    });
  });

  // Add Product button
  const addBtn = document.getElementById("admin-add-product-btn");
  if (addBtn) {
    addBtn.onclick = () => openProductModal(null);
  }
}

function openProductModal(productId = null) {
  const isEdit = !!productId;
  const products = getAllProducts(true);
  const prod = isEdit ? products.find(p => p.id === productId) : {
    name: "",
    category: "Accessories",
    description: "",
    basePrice: 150,
    minQty: 50,
    stock: 200,
    leadTimeDays: "7-10 business days",
    tags: ["conference", "seminar"],
    priceTiers: [
      { minQty: 50, discountPercent: 0, unitPrice: 150 },
      { minQty: 100, discountPercent: 10, unitPrice: 135 },
      { minQty: 250, discountPercent: 20, unitPrice: 120 }
    ],
    customizationOptions: {
      colors: [{ name: "Standard", hex: "#1e3a8a" }],
      printMethods: ["Silkscreen Print"],
      placements: ["Center Front"]
    }
  };

  const content = `
    <form id="product-crud-form">
      <div class="form-grid-2">
        <div class="form-group">
          <label>Product Name *</label>
          <input type="text" id="crud-prod-name" class="form-control" value="${escapeHTML(prod.name)}" required />
        </div>
        <div class="form-group">
          <label>Category *</label>
          <select id="crud-prod-category" class="form-control">
            <option value="Accessories" ${prod.category === "Accessories" ? "selected" : ""}>Accessories</option>
            <option value="Stationery" ${prod.category === "Stationery" ? "selected" : ""}>Stationery</option>
            <option value="Drinkware" ${prod.category === "Drinkware" ? "selected" : ""}>Drinkware</option>
            <option value="Apparel" ${prod.category === "Apparel" ? "selected" : ""}>Apparel</option>
            <option value="Bags" ${prod.category === "Bags" ? "selected" : ""}>Bags</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label>Description *</label>
        <textarea id="crud-prod-desc" class="form-control" rows="3" required>${escapeHTML(prod.description)}</textarea>
      </div>

      <div class="form-grid-3">
        <div class="form-group">
          <label>Base Price (PHP) *</label>
          <input type="number" id="crud-prod-price" class="form-control" value="${prod.basePrice}" required min="1" />
        </div>
        <div class="form-group">
          <label>Minimum Order (MOQ) *</label>
          <input type="number" id="crud-prod-moq" class="form-control" value="${prod.minQty}" required min="1" />
        </div>
        <div class="form-group">
          <label>Initial Stock *</label>
          <input type="number" id="crud-prod-stock" class="form-control" value="${prod.stock}" required min="0" />
        </div>
      </div>

      <div class="form-group">
        <label>Lead Time String</label>
        <input type="text" id="crud-prod-leadtime" class="form-control" value="${escapeHTML(prod.leadTimeDays || '7-10 business days')}" />
      </div>

      <div class="form-group">
        <label>Tags (comma separated for AI matching)</label>
        <input type="text" id="crud-prod-tags" class="form-control" value="${escapeHTML((prod.tags || []).join(', '))}" />
      </div>

      <div style="margin-top: 1.5rem; display: flex; justify-content: flex-end; gap: 0.5rem;">
        <button type="button" class="btn btn-outline" id="crud-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Product'}</button>
      </div>
    </form>
  `;

  showModal({
    title: isEdit ? `Edit Product: ${prod.name}` : "Add New Product",
    contentHtml: content
  });

  document.getElementById("crud-cancel-btn").onclick = closeModal;

  document.getElementById("product-crud-form").onsubmit = (e) => {
    e.preventDefault();

    const name = document.getElementById("crud-prod-name").value.trim();
    const category = document.getElementById("crud-prod-category").value;
    const description = document.getElementById("crud-prod-desc").value.trim();
    const basePrice = Number(document.getElementById("crud-prod-price").value) || 100;
    const minQty = Number(document.getElementById("crud-prod-moq").value) || 30;
    const stock = Number(document.getElementById("crud-prod-stock").value) || 0;
    const leadTimeDays = document.getElementById("crud-prod-leadtime").value.trim();
    const tags = document.getElementById("crud-prod-tags").value.split(",").map(t => t.trim()).filter(Boolean);

    // Build or maintain price tiers
    let priceTiers = prod.priceTiers || [];
    if (!priceTiers || priceTiers.length === 0) {
      priceTiers = [
        { minQty, discountPercent: 0, unitPrice: basePrice },
        { minQty: minQty * 2, discountPercent: 10, unitPrice: Math.round(basePrice * 0.9) },
        { minQty: minQty * 5, discountPercent: 20, unitPrice: Math.round(basePrice * 0.8) }
      ];
    } else {
      // update base tier
      priceTiers[0].unitPrice = basePrice;
      priceTiers[0].minQty = minQty;
    }

    const updated = {
      ...prod,
      name,
      category,
      description,
      basePrice,
      minQty,
      stock,
      leadTimeDays,
      tags,
      priceTiers
    };

    saveProduct(updated);
    closeModal();
    showToast(`Product ${name} successfully saved!`, "success");
    renderProductsTab();
  };
}

/* =========================================================================
   TAB 3: INVENTORY MANAGEMENT
   ========================================================================= */
function renderInventoryTab() {
  const container = document.getElementById("admin-inventory-table-body");
  if (!container) return;

  const products = getAllProducts(true);

  container.innerHTML = products.map(prod => {
    const isLow = prod.stock < 50;
    const isOut = prod.stock <= 0;
    const badgeClass = isOut ? "badge-danger" : isLow ? "badge-warning" : "badge-success";

    return `
      <tr>
        <td>
          <strong>${escapeHTML(prod.name)}</strong>
          <div class="text-muted" style="font-size:0.8rem;">MOQ: ${prod.minQty} pcs</div>
        </td>
        <td>${escapeHTML(prod.category)}</td>
        <td>
          <span class="badge ${badgeClass}">${prod.availability}</span>
        </td>
        <td>
          <div class="inventory-quick-adjust">
            <button class="btn btn-outline-sm inv-minus" data-id="${escapeHTML(prod.id)}">-20</button>
            <input type="number" class="form-control inv-input" data-id="${escapeHTML(prod.id)}" value="${prod.stock}" style="width: 80px; text-align: center;" />
            <button class="btn btn-outline-sm inv-plus" data-id="${escapeHTML(prod.id)}">+50</button>
          </div>
        </td>
        <td>
          <button class="btn btn-primary-sm inv-save" data-id="${escapeHTML(prod.id)}">Update</button>
        </td>
      </tr>
    `;
  }).join("");

  // Event handlers for inventory adjustments
  container.querySelectorAll(".inv-minus").forEach(btn => {
    btn.onclick = () => {
      const prodId = btn.getAttribute("data-id");
      const input = container.querySelector(`.inv-input[data-id="${prodId}"]`);
      input.value = Math.max(0, parseInt(input.value, 10) - 20);
    };
  });

  container.querySelectorAll(".inv-plus").forEach(btn => {
    btn.onclick = () => {
      const prodId = btn.getAttribute("data-id");
      const input = container.querySelector(`.inv-input[data-id="${prodId}"]`);
      input.value = parseInt(input.value, 10) + 50;
    };
  });

  container.querySelectorAll(".inv-save").forEach(btn => {
    btn.onclick = () => {
      const prodId = btn.getAttribute("data-id");
      const input = container.querySelector(`.inv-input[data-id="${prodId}"]`);
      const val = parseInt(input.value, 10);
      updateStock(prodId, val);
      showToast("Stock updated successfully!", "success");
      renderInventoryTab();
    };
  });
}

/* =========================================================================
   TAB 4: QUOTATIONS MANAGEMENT
   ========================================================================= */
function renderQuotationsTab() {
  const container = document.getElementById("admin-quotations-table-body");
  if (!container) return;

  const quotations = getQuotations();

  container.innerHTML = quotations.map(q => {
    let statusClass = "badge-info";
    if (q.status === "Quoted") statusClass = "badge-primary";
    if (q.status === "Accepted") statusClass = "badge-success";
    if (q.status === "Declined") statusClass = "badge-danger";
    if (q.status === "Revision Requested") statusClass = "badge-warning";

    const totalDisplay = q.adminPricing ? formatPHP(q.adminPricing.grandTotal) : `${formatPHP(q.estimatedTotal)} (est)`;

    return `
      <tr>
        <td><strong>${escapeHTML(q.id)}</strong></td>
        <td>
          <div>${escapeHTML(q.customerName)}</div>
          <div class="text-muted" style="font-size:0.8rem;">${escapeHTML(q.company || 'N/A')}</div>
        </td>
        <td>
          <div>${q.items.length} product(s)</div>
          <div class="text-muted" style="font-size:0.75rem;">${escapeHTML((q.items || []).map(i => formatEventType(i.eventType, i.eventTypeOther)).filter((v, idx, a) => a.indexOf(v) === idx).join(', '))}</div>
        </td>
        <td><strong>${totalDisplay}</strong></td>
        <td><span class="badge ${statusClass}">${escapeHTML(q.status)}</span></td>
        <td>${formatDate(q.createdAt)}</td>
        <td style="text-align: right;">
          <button class="btn btn-outline-sm view-quote-btn" data-id="${escapeHTML(q.id)}">Review &amp; Reply</button>
        </td>
      </tr>
    `;
  }).join("");

  container.querySelectorAll(".view-quote-btn").forEach(btn => {
    btn.onclick = () => openQuotationAdminModal(btn.getAttribute("data-id"));
  });
}

function openQuotationAdminModal(quoteId) {
  const quotes = getQuotations();
  const quote = quotes.find(q => q.id === quoteId);
  if (!quote) return;

  const shippingRates = getStorage(STORAGE_KEYS.SHIPPING_RATES, []);
  const matchingRate = shippingRates.find(r => r.region === quote.shippingAddress.region);
  const defaultShippingFee = matchingRate ? matchingRate.rate : 150;

  const itemsHtml = quote.items.map((item, idx) => `
    <div class="admin-quote-item-card">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>${idx + 1}. ${escapeHTML(item.productName)}</strong>
        <span class="badge badge-outline">${item.quantity} pcs</span>
      </div>
      <div class="item-specs-grid" style="font-size: 0.85rem; margin: 0.5rem 0; color: #475569;">
        <div>Color: <strong>${escapeHTML(item.color)}</strong></div>
        ${item.size ? `<div>Size: <strong>${escapeHTML(item.size)}</strong></div>` : ""}
        <div>Print Method: <strong>${escapeHTML(item.printMethod)}</strong></div>
        <div>Placement: <strong>${escapeHTML(item.placement)}</strong></div>
        <div>Event: <strong>${escapeHTML(formatEventType(item.eventType, item.eventTypeOther))}</strong></div>
        <div>Target Date: <strong>${escapeHTML(item.targetDeliveryDate || 'N/A')}</strong></div>
      </div>
      ${item.designNotes ? `<p style="font-size:0.85rem; background:#f8fafc; padding:6px; border-radius:4px;"><strong>Customer Notes:</strong> ${escapeHTML(item.designNotes)}</p>` : ""}

      <div class="uploaded-artwork-row" style="display:flex; gap:10px; margin-top:8px;">
        ${item.logoDataUrl ? `
          <div class="artwork-preview">
            <span style="font-size:0.75rem; display:block;">Uploaded Logo:</span>
            <img src="${item.logoDataUrl}" alt="Logo" style="max-height: 60px; max-width: 100px; border:1px solid #cbd5e1; border-radius:4px;" />
          </div>
        ` : `<span class="text-muted" style="font-size:0.75rem;">No logo uploaded</span>`}
        ${item.referenceDataUrl ? `
          <div class="artwork-preview">
            <span style="font-size:0.75rem; display:block;">Reference:</span>
            <img src="${item.referenceDataUrl}" alt="Reference" style="max-height: 60px; max-width: 100px; border:1px solid #cbd5e1; border-radius:4px;" />
          </div>
        ` : ""}
      </div>

      <div style="margin-top: 10px; display:flex; gap:10px; align-items:center;">
        <label style="font-size:0.85rem; font-weight:600;">Admin Unit Price (PHP):</label>
        <input type="number" class="form-control admin-item-price-input" data-index="${idx}" data-qty="${item.quantity}" value="${item.adminUnitPrice || item.estimatedUnitPrice}" style="width: 120px;" required min="1" />
        <span class="admin-item-subtotal-display" id="subtotal-disp-${idx}" style="font-size:0.85rem; font-weight:bold; margin-left:auto;">
          Subtotal: ${formatPHP((item.adminUnitPrice || item.estimatedUnitPrice) * item.quantity)}
        </span>
      </div>
    </div>
  `).join("");

  const content = `
    <div class="admin-quote-modal-content">
      <div class="modal-info-bar" style="background:#f1f5f9; padding:10px; border-radius:6px; margin-bottom:1rem;">
        <div><strong>Customer:</strong> ${escapeHTML(quote.customerName)} (${escapeHTML(quote.email)})</div>
        <div><strong>Company:</strong> ${escapeHTML(quote.company)} &bull; <strong>Phone:</strong> ${escapeHTML(quote.phone)}</div>
        <div><strong>Delivery Address:</strong> ${escapeHTML(quote.shippingAddress.street)}, ${escapeHTML(quote.shippingAddress.city)}, ${escapeHTML(quote.shippingAddress.region)}</div>
        ${quote.revisionNotes ? `<div style="margin-top:6px; color:#b45309; font-weight:600;">Customer Revision Request: "${escapeHTML(quote.revisionNotes)}"</div>` : ""}
      </div>

      <h4>Requested Products &amp; Specs</h4>
      <div class="quote-items-list">${itemsHtml}</div>

      <hr style="margin: 1.5rem 0; border: none; border-top: 1px solid #e2e8f0;"/>

      <form id="admin-quote-reply-form">
        <h4>Official Pricing Response</h4>
        <div class="form-grid-3">
          <div class="form-group">
            <label>Shipping Fee (PHP)</label>
            <input type="number" id="reply-shipping-fee" class="form-control" value="${quote.adminPricing ? quote.adminPricing.shippingFee : defaultShippingFee}" required min="0" />
          </div>
          <div class="form-group">
            <label>Special Discount (PHP)</label>
            <input type="number" id="reply-discount" class="form-control" value="${quote.adminPricing ? quote.adminPricing.discount : 0}" min="0" />
          </div>
          <div class="form-group">
            <label>Validity Days</label>
            <input type="number" id="reply-validity" class="form-control" value="30" min="1" max="90" />
          </div>
        </div>

        <div class="form-group">
          <label>Admin Proposal Notes / Terms</label>
          <textarea id="reply-notes" class="form-control" rows="2" placeholder="e.g. Volume discount applied, includes free digital artwork proofing and mockups.">${escapeHTML(quote.adminPricing ? quote.adminPricing.notes : 'Volume corporate discount applied. Free 2D mockup proofing included.')}</textarea>
        </div>

        <div style="background:#f8fafc; padding:12px; border-radius:6px; margin-top:1rem; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:0.85rem; color:#64748b;">Current Status: <span class="badge badge-primary">${quote.status}</span></div>
          </div>
          <div style="text-align:right;">
            <span style="font-size:1.1rem; font-weight:bold; color:#1e3a8a;" id="reply-grand-total">Calculating...</span>
          </div>
        </div>

        <div style="margin-top: 1.5rem; display:flex; gap:0.5rem; justify-content:flex-end;">
          <button type="button" class="btn btn-outline" id="quote-modal-cancel">Close</button>
          <button type="submit" class="btn btn-primary">Send Official Pricing to Customer</button>
        </div>
      </form>
    </div>
  `;

  showModal({
    title: `Review Quotation: ${quote.id}`,
    contentHtml: content
  });

  document.getElementById("quote-modal-cancel").onclick = closeModal;

  // Real-time grand total updater
  const updateGrandTotalDisplay = () => {
    let sub = 0;
    document.querySelectorAll(".admin-item-price-input").forEach(inp => {
      const unit = Number(inp.value) || 0;
      const q = Number(inp.getAttribute("data-qty")) || 1;
      const idx = inp.getAttribute("data-index");
      const itemSub = unit * q;
      sub += itemSub;
      const disp = document.getElementById(`subtotal-disp-${idx}`);
      if (disp) disp.textContent = `Subtotal: ${formatPHP(itemSub)}`;
    });

    const shipping = Number(document.getElementById("reply-shipping-fee").value) || 0;
    const discount = Number(document.getElementById("reply-discount").value) || 0;
    const grand = Math.max(0, sub + shipping - discount);
    document.getElementById("reply-grand-total").textContent = `Grand Total: ${formatPHP(grand)}`;
  };

  document.querySelectorAll(".admin-item-price-input").forEach(inp => {
    inp.addEventListener("input", updateGrandTotalDisplay);
  });
  document.getElementById("reply-shipping-fee").addEventListener("input", updateGrandTotalDisplay);
  document.getElementById("reply-discount").addEventListener("input", updateGrandTotalDisplay);
  updateGrandTotalDisplay();

  document.getElementById("admin-quote-reply-form").onsubmit = (e) => {
    e.preventDefault();

    const itemsPricing = [];
    document.querySelectorAll(".admin-item-price-input").forEach(inp => {
      itemsPricing.push({ unitPrice: Number(inp.value) || 0 });
    });

    const shippingFee = Number(document.getElementById("reply-shipping-fee").value) || 0;
    const discount = Number(document.getElementById("reply-discount").value) || 0;
    const adminNotes = document.getElementById("reply-notes").value.trim();
    const validityDays = Number(document.getElementById("reply-validity").value) || 30;

    respondToQuotation(quote.id, {
      itemsPricing,
      shippingFee,
      discount,
      adminNotes,
      validityDays
    });

    closeModal();
    showToast(`Quotation ${quote.id} updated and marked as "Quoted"! Customer can now review & accept.`, "success");
    renderQuotationsTab();
  };
}

/* =========================================================================
   TAB 5: ORDERS MANAGEMENT & STATUS TIMELINE
   ========================================================================= */
function renderOrdersTab() {
  const container = document.getElementById("admin-orders-table-body");
  if (!container) return;

  const orders = getOrders();

  container.innerHTML = orders.map(ord => {
    let statusClass = "badge-info";
    if (ord.status === "Payment Confirmed") statusClass = "badge-success";
    if (ord.status === "In Production") statusClass = "badge-primary";
    if (ord.status === "Delivered") statusClass = "badge-success";
    if (ord.status === "Cancelled") statusClass = "badge-danger";

    return `
      <tr>
        <td><strong>${escapeHTML(ord.id)}</strong></td>
        <td>${escapeHTML(ord.quotationId)}</td>
        <td>
          <div>${escapeHTML(ord.customerName)}</div>
          <div class="text-muted" style="font-size:0.8rem;">${escapeHTML(ord.company || 'N/A')}</div>
        </td>
        <td><strong>${formatPHP(ord.pricing.grandTotal)}</strong></td>
        <td>
          <div><span class="badge ${statusClass}">${escapeHTML(ord.status)}</span></div>
          <div class="text-muted" style="font-size:0.75rem; margin-top:2px;">Payment: ${escapeHTML(ord.payment ? ord.payment.status : 'Pending')}</div>
          <div class="text-muted" style="font-size:0.75rem; margin-top:2px;">Event: ${escapeHTML((ord.items || []).map(i => formatEventType(i.eventType, i.eventTypeOther)).filter((v, idx, a) => a.indexOf(v) === idx).join(', '))}</div>
        </td>
        <td>${formatDate(ord.createdAt)}</td>
        <td style="text-align: right;">
          <button class="btn btn-outline-sm manage-order-btn" data-id="${escapeHTML(ord.id)}">Manage Order</button>
        </td>
      </tr>
    `;
  }).join("");

  container.querySelectorAll(".manage-order-btn").forEach(btn => {
    btn.onclick = () => openOrderAdminModal(btn.getAttribute("data-id"));
  });
}

function openOrderAdminModal(orderId) {
  const orders = getOrders();
  const order = orders.find(o => o.id === orderId);
  if (!order) return;

  const content = `
    <div class="admin-order-modal">
      <div class="modal-info-bar" style="background:#f1f5f9; padding:10px; border-radius:6px; margin-bottom:1rem;">
        <div><strong>Order:</strong> ${order.id} (From Quote: ${order.quotationId})</div>
        <div><strong>Customer:</strong> ${escapeHTML(order.customerName)} &bull; ${escapeHTML(order.company)}</div>
        <div><strong>Address:</strong> ${escapeHTML(order.shippingAddress.street)}, ${escapeHTML(order.shippingAddress.city)}, ${escapeHTML(order.shippingAddress.region)}</div>
        <div style="margin-top:4px;"><strong>Event:</strong> ${escapeHTML((order.items || []).map(i => formatEventType(i.eventType, i.eventTypeOther)).filter((v, idx, a) => a.indexOf(v) === idx).join(', '))}</div>
        <div><strong>Total Amount:</strong> ${formatPHP(order.pricing.grandTotal)}</div>
      </div>

      <div class="order-payment-box" style="border: 1px solid #e2e8f0; padding:12px; border-radius:6px; margin-bottom:1rem;">
        <h4 style="margin-top:0;">Payment Verification (Simulated)</h4>
        <div><strong>Method:</strong> ${escapeHTML(order.payment ? order.payment.method : 'None')}</div>
        <div><strong>Reference Number:</strong> ${escapeHTML(order.payment ? order.payment.referenceNumber : 'N/A')}</div>
        <div><strong>Payment Status:</strong> <span class="badge ${order.payment && order.payment.status === 'Confirmed' ? 'badge-success' : 'badge-warning'}">${escapeHTML(order.payment ? order.payment.status : 'Unpaid')}</span></div>
        ${order.payment && order.payment.proofDataUrl ? `
          <div style="margin-top:8px;">
            <span style="font-size:0.8rem; display:block;">Uploaded Proof of Payment:</span>
            <img src="${order.payment.proofDataUrl}" alt="Proof" style="max-height:120px; border:1px solid #cbd5e1; border-radius:4px; margin-top:4px;" />
          </div>
        ` : ""}

        ${order.status === "Pending Payment" ? `
          <button class="btn btn-success-sm" id="admin-confirm-payment-btn" style="margin-top:10px;">
            ✓ Confirm Payment &amp; Deduct Inventory
          </button>
        ` : ""}
      </div>

      <form id="admin-status-update-form">
        <h4>Update Order Status</h4>
        <div class="form-group">
          <label>Status</label>
          <select id="admin-order-status-select" class="form-control">
            ${ORDER_STATUSES.map(st => `
              <option value="${st}" ${order.status === st ? 'selected' : ''}>${st}</option>
            `).join("")}
          </select>
        </div>

        <div class="form-group">
          <label>Timeline Note / Activity Log</label>
          <input type="text" id="admin-order-note" class="form-control" placeholder="e.g. Screen printing started in workshop 2" />
        </div>

        <div style="margin-top:1.5rem; display:flex; gap:0.5rem; justify-content:flex-end;">
          <button type="button" class="btn btn-outline" id="order-modal-close">Close</button>
          <button type="submit" class="btn btn-primary">Update Status</button>
        </div>
      </form>
    </div>
  `;

  showModal({
    title: `Manage Order: ${order.id}`,
    contentHtml: content
  });

  document.getElementById("order-modal-close").onclick = closeModal;

  const confirmPayBtn = document.getElementById("admin-confirm-payment-btn");
  if (confirmPayBtn) {
    confirmPayBtn.onclick = () => {
      updateOrderStatus(order.id, "Payment Confirmed", "Payment verified by Admin. Factory stock reserved and deducted.");
      closeModal();
      showToast(`Payment confirmed for ${order.id}! Inventory has been automatically deducted.`, "success");
      renderOrdersTab();
      renderOverviewTab();
    };
  }

  document.getElementById("admin-status-update-form").onsubmit = (e) => {
    e.preventDefault();
    const nextStatus = document.getElementById("admin-order-status-select").value;
    const note = document.getElementById("admin-order-note").value.trim();

    updateOrderStatus(order.id, nextStatus, note);
    closeModal();
    showToast(`Order ${order.id} updated to ${nextStatus}!`, "success");
    renderOrdersTab();
    renderOverviewTab();
  };
}

/* =========================================================================
   TAB 6: FAQS CRUD
   ========================================================================= */
function renderFaqsTab() {
  const container = document.getElementById("admin-faqs-table-body");
  if (!container) return;

  const faqs = getStorage(STORAGE_KEYS.FAQS, []);

  container.innerHTML = faqs.map(faq => `
    <tr>
      <td><strong>${escapeHTML(faq.category)}</strong></td>
      <td><strong>${escapeHTML(faq.question)}</strong></td>
      <td style="max-width: 300px;">${escapeHTML(faq.answer.slice(0, 110))}...</td>
      <td style="text-align: right;">
        <button class="btn btn-outline-sm edit-faq-btn" data-id="${escapeHTML(faq.id)}">Edit</button>
        <button class="btn btn-danger-sm delete-faq-btn" data-id="${escapeHTML(faq.id)}">Delete</button>
      </td>
    </tr>
  `).join("");

  container.querySelectorAll(".edit-faq-btn").forEach(btn => {
    btn.onclick = () => openFaqModal(btn.getAttribute("data-id"));
  });

  container.querySelectorAll(".delete-faq-btn").forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute("data-id");
      if (confirm("Delete this FAQ entry?")) {
        const faqs = getStorage(STORAGE_KEYS.FAQS, []);
        const filtered = faqs.filter(f => f.id !== id);
        setStorage(STORAGE_KEYS.FAQS, filtered);
        showToast("FAQ deleted.", "info");
        renderFaqsTab();
      }
    };
  });

  const addFaqBtn = document.getElementById("admin-add-faq-btn");
  if (addFaqBtn) {
    addFaqBtn.onclick = () => openFaqModal(null);
  }
}

function openFaqModal(faqId = null) {
  const isEdit = !!faqId;
  const faqs = getStorage(STORAGE_KEYS.FAQS, []);
  const faq = isEdit ? faqs.find(f => f.id === faqId) : {
    category: "General",
    question: "",
    keywords: [],
    answer: ""
  };

  const content = `
    <form id="faq-crud-form">
      <div class="form-group">
        <label>Category</label>
        <input type="text" id="faq-cat" class="form-control" value="${escapeHTML(faq.category)}" required />
      </div>
      <div class="form-group">
        <label>Question *</label>
        <input type="text" id="faq-q" class="form-control" value="${escapeHTML(faq.question)}" required />
      </div>
      <div class="form-group">
        <label>Keywords (comma separated for AI search)</label>
        <input type="text" id="faq-kw" class="form-control" value="${escapeHTML((faq.keywords || []).join(', '))}" />
      </div>
      <div class="form-group">
        <label>Answer *</label>
        <textarea id="faq-ans" class="form-control" rows="4" required>${escapeHTML(faq.answer)}</textarea>
      </div>
      <div style="margin-top:1.5rem; display:flex; gap:0.5rem; justify-content:flex-end;">
        <button type="button" class="btn btn-outline" id="faq-modal-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save FAQ</button>
      </div>
    </form>
  `;

  showModal({
    title: isEdit ? "Edit FAQ Entry" : "Add FAQ Entry",
    contentHtml: content
  });

  document.getElementById("faq-modal-cancel").onclick = closeModal;

  document.getElementById("faq-crud-form").onsubmit = (e) => {
    e.preventDefault();
    const updatedFaq = {
      id: isEdit ? faq.id : `faq-${Date.now()}`,
      category: document.getElementById("faq-cat").value.trim(),
      question: document.getElementById("faq-q").value.trim(),
      keywords: document.getElementById("faq-kw").value.split(",").map(k => k.trim()).filter(Boolean),
      answer: document.getElementById("faq-ans").value.trim()
    };

    if (isEdit) {
      const idx = faqs.findIndex(f => f.id === faqId);
      if (idx !== -1) faqs[idx] = updatedFaq;
    } else {
      faqs.push(updatedFaq);
    }

    setStorage(STORAGE_KEYS.FAQS, faqs);
    closeModal();
    showToast("FAQ saved successfully!", "success");
    renderFaqsTab();
  };
}

/* =========================================================================
   TAB 7: CUSTOMERS LIST
   ========================================================================= */
function renderCustomersTab() {
  const container = document.getElementById("admin-customers-table-body");
  if (!container) return;

  const users = getStorage(STORAGE_KEYS.USERS, []);
  const customers = users.filter(u => u.role !== "admin");
  const quotations = getQuotations();
  const orders = getOrders();

  container.innerHTML = customers.map(cust => {
    const quoteCount = quotations.filter(q => q.customerId === cust.id || q.email === cust.email).length;
    const orderCount = orders.filter(o => o.customerId === cust.id || o.email === cust.email).length;

    return `
      <tr>
        <td>
          <strong>${escapeHTML(cust.fullName)}</strong>
          <div class="text-muted" style="font-size:0.8rem;">Joined: ${formatDate(cust.createdAt)}</div>
        </td>
        <td>${escapeHTML(cust.company || 'N/A')}</td>
        <td>${escapeHTML(cust.email)}</td>
        <td>${escapeHTML(cust.phone || 'N/A')}</td>
        <td><span class="badge badge-outline">${quoteCount} quotes</span></td>
        <td><span class="badge badge-primary">${orderCount} orders</span></td>
      </tr>
    `;
  }).join("");
}

/* =========================================================================
   TAB 8: INQUIRIES LIST
   ========================================================================= */
function renderInquiriesTab() {
  const container = document.getElementById("admin-inquiries-table-body");
  if (!container) return;

  const inquiries = getStorage(STORAGE_KEYS.INQUIRIES, []);

  container.innerHTML = inquiries.map(inq => `
    <tr>
      <td><strong>${escapeHTML(inq.customerName)}</strong></td>
      <td>${escapeHTML(inq.email)} &bull; ${escapeHTML(inq.phone)}</td>
      <td><strong>${escapeHTML(inq.subject)}</strong></td>
      <td style="max-width:280px;">${escapeHTML(inq.message)}</td>
      <td><span class="badge badge-info">${escapeHTML(inq.status || 'Open')}</span></td>
      <td>${formatDate(inq.createdAt)}</td>
    </tr>
  `).join("");
}

/* =========================================================================
   TAB 9: SHIPPING RATES
   ========================================================================= */
function renderShippingTab() {
  const container = document.getElementById("admin-shipping-table-body");
  if (!container) return;

  const rates = getStorage(STORAGE_KEYS.SHIPPING_RATES, []);

  container.innerHTML = rates.map((r, idx) => `
    <tr>
      <td><strong>${escapeHTML(r.region)}</strong></td>
      <td>
        <input type="number" class="form-control ship-rate-input" data-idx="${idx}" value="${r.rate}" style="width: 120px;" min="0" />
      </td>
      <td>${escapeHTML(r.eta)}</td>
      <td>
        <button class="btn btn-primary-sm save-rate-btn" data-idx="${idx}">Save</button>
      </td>
    </tr>
  `).join("");

  container.querySelectorAll(".save-rate-btn").forEach(btn => {
    btn.onclick = () => {
      const idx = btn.getAttribute("data-idx");
      const input = container.querySelector(`.ship-rate-input[data-idx="${idx}"]`);
      rates[idx].rate = Number(input.value) || 0;
      setStorage(STORAGE_KEYS.SHIPPING_RATES, rates);
      showToast(`Shipping rate for ${rates[idx].region} updated!`, "success");
    };
  });
}
