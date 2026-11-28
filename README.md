# Miximize — Corporate Giveaways & Custom Order Management System
> *"Give more. Brand better."*

Miximize is a full-featured, responsive, multi-page web application for corporate giveaways, custom merchandise procurement, and order fulfillment in the Philippines. It is engineered with **pure vanilla HTML5, CSS3, and modern JavaScript (ES6 modules)** with zero external frameworks, zero build steps, and zero npm dependencies.

---

## 🚀 How to Run

Because Miximize utilizes modern standard JavaScript ES6 modules (`type="module"`), files should be served via any local HTTP server (to comply with browser CORS security rules for local file modules) or opened directly in modern browsers supporting local modules.

### Option 1: Python Static Server (Built-in)
```bash
# In the project root directory:
python -m http.server 8000
# Then open http://localhost:8000 in your browser
```

### Option 2: VS Code Live Server
1. Open the project folder in VS Code.
2. Right click `index.html` and click **"Open with Live Server"**.

### Option 3: Node.js `npx serve` or `http-server`
```bash
npx serve .
# or
npx http-server -p 8080
```

---

## 👥 Demo Accounts

The system automatically initializes seed data on first load. Demo accounts with hashed credentials and 1-click test login buttons are provided on `account.html`:

| Role | Email | Password | Features & Privileges |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@miximize.com` | `Admin123!` | Access to `/admin.html`: Overview analytics, Canvas chart, Products CRUD, Inventory adjustments, Quotation pricing responses, Order progression & payment verification, FAQs CRUD, Inquiries, Shipping rates, CSV exports, Reset demo data. |
| **Customer** | `customer@miximize.com` | `Customer123!` | Access to `/quotations.html`, `/orders.html`, `/account.html`: Browse products, custom specs & logo uploads, quotation basket submission, quote approval/revision, simulated payment, and live timeline order tracking. |

> **Note:** On `/account.html`, instant **"1-Click Login"** buttons are available for both accounts to speed up evaluation without manual typing!

---

## 📁 File Structure

```text
/
├── index.html            Landing page, featured giveaways, 4-step workflow, stats, AI assistant widget
├── catalog.html          Products page with live search, multi-category filters, price range, in-stock toggle, sorting
├── product.html          Product detail, price tiers table, live calculator, logo (<1MB) & reference image upload
├── cart.html             Quotation basket, quantity adjustments, contact & regional delivery form, quote submission
├── quotations.html       Customer quotations list & detail view (Accept, Decline, Request Revision)
├── orders.html           Customer orders list & visual 7-step timeline tracker with simulated payment
├── account.html          Customer login, corporate registration, profile & address editor, password change
├── admin.html            Admin operations dashboard (9 tabs, KPI metrics, pure Canvas chart, CSV export)
├── css/
│   ├── styles.css        Complete B2B CSS design system, variables, components, responsive layout
│   └── admin.css         Admin dashboard sidebar, KPI cards, tables, chart styles
├── js/
│   ├── storage.js        LocalStorage persistence wrapper, base64 FileReader (<1MB), hashing, reset
│   ├── auth.js           Session handling, authentication, registration, profile update, route guards
│   ├── illustrations.js  Inline pure vector SVG product illustrations (100% offline capable)
│   ├── products.js       Product queries, multi-criteria filtering, sorting, price tier calculator, CRUD
│   ├── quotes.js         Quotation basket, quote creation (QT-2026-XXXX), admin pricing replies, revisions
│   ├── orders.js         Order creation (ORD-2026-XXXX), status lifecycle, simulated payments, timeline stepper
│   ├── assistant.js      Grounded AI chat widget, NLP event/qty/budget parser, scoring, FAQ matcher, inquiry escalation
│   ├── admin.js          Admin tab controller, HTML5 Canvas chart renderer, CRUD, stock, CSV exports
│   └── ui.js             Layout injection (sticky header/footer/widget), currency/date formatting, toast, modals
├── data/
│   └── seed.js           Initial seed products (8), FAQs (14), shipping rates (4 regions), demo users & orders
└── README.md             System documentation and acceptance report
```

---

## 🗄️ Data Model Overview

All application state is maintained in `localStorage` through `js/storage.js`:

### 1. Products (`miximize_products`)
- `id`: Unique identifier (e.g. `prod-umbrella`, `prod-tumbler`)
- `name`, `category`: ("Accessories", "Drinkware", "Apparel", "Stationery", "Bags")
- `description`, `basePrice`, `minQty`: Wholesale base rate and minimum order quantity
- `stock`, `availability`: Physical inventory count; availability is computed as `"In Stock"` (≥50), `"Low Stock"` (<50), or `"Out of Stock"` (≤0)
- `priceTiers`: Array of `{ minQty, discountPercent, unitPrice }` (e.g. 50+, 100+, 300+, 500+)
- `customizationOptions`: Colors with hex codes, print methods, placements, apparel sizes (S–XXL)
- `leadTimeDays`, `tags`: Event tags (e.g. `["seminar", "conference", "onboarding"]`)

### 2. Quotations (`miximize_quotations`)
- `id`: Human-readable sequence ID (e.g. `QT-2026-0001`)
- `customerId`, `customerName`, `company`, `email`, `phone`, `shippingAddress`
- `status`: Lifecycle: `Submitted` → `Under Review` → `Quoted` → `Accepted` / `Declined` / `Revision Requested`
- `items`: Customization specs (color, size, print method, placement, notes, base64 logo, base64 reference mockup, estimated unit price & subtotal)
- `adminPricing`: Verified final breakdown (`subtotal`, `shippingFee`, `discount`, `grandTotal`, `notes`, `validUntil`)

### 3. Orders (`miximize_orders`)
- `id`: Sequence ID (e.g. `ORD-2026-0001`)
- `quotationId`: Reference to accepted quotation snapshot
- `status`: Lifecycle:
  1. `Pending Payment` (Quotation accepted)
  2. `Payment Confirmed` (**Automatically reserves and deducts stock from inventory**)
  3. `In Production`
  4. `Quality Check`
  5. `Ready for Shipping`
  6. `Shipped`
  7. `Delivered`
  8. `Cancelled`
- `payment`: `{ method, referenceNumber, proofDataUrl, status, confirmedAt }`
- `timeline`: Array of `{ status, timestamp, note }` rendered in the visual stepper

### 4. Shipping Rates (`miximize_shippingRates`)
Predefined flat rates across 4 key Philippine geographic zones:
- Metro Manila: ₱150 (2-3 business days)
- Luzon (Provincial): ₱250 (4-6 business days)
- Visayas: ₱350 (6-8 business days)
- Mindanao: ₱400 (7-10 business days)

### 5. FAQs & Inquiries (`miximize_faqs`, `miximize_inquiries`)
- 14 comprehensive corporate giveaway FAQs tokenized for the AI Assistant
- Customer inquiries submitted through AI Assistant fallback escalated directly to Admin

---

## 🔄 End-to-End User Flow

1. **Browsing & Discovery**:
   - Customer browses `/catalog.html`, filters by category, price, or in-stock status, or uses live search.
2. **Product Customization**:
   - Customer opens `/product.html?id=...`.
   - Selects color swatch (updates SVG illustration in real-time), selects size (if apparel), picks print method and placement.
   - Enters quantity; the live tiered pricing calculator instantly highlights the active discount tier and computes estimated subtotal.
   - Uploads high-res PNG/JPG logo (validated for format and <1 MB limit via `FileReader` to base64, with preview and remove button).
   - Clicks **"Add to Quotation Basket"**.
3. **Basket & Quotation Submission**:
   - In `/cart.html`, customer reviews customized line items, adjusts quantities if needed, fills in delivery address (region calculates flat shipping rate), and submits.
   - System generates reference `QT-2026-XXXX` with status `Submitted`.
4. **Admin Review & Formal Pricing**:
   - Admin logs into `/admin.html` and navigates to the **Quotations** tab.
   - Clicks "Review & Reply" to inspect custom specs and uploaded logos.
   - Enters official wholesale unit prices, verified shipping fee, and any volume discounts, then submits. Status becomes `Quoted`.
5. **Customer Acceptance & Order Creation**:
   - Customer views the quote in `/quotations.html`.
   - Can choose **Accept**, **Decline**, or **Request Revision**.
   - Upon clicking **Accept**, order `ORD-2026-XXXX` is generated with initial status `Pending Payment`.
6. **Simulated Payment & Inventory Deduction**:
   - In `/orders.html`, customer clicks **"Pay Now (Simulated Payment)"**, chooses payment channel (Bank Transfer / GCash / COD), enters reference number, and uploads proof.
   - Admin verifies payment in `/admin.html` -> status advances to `Payment Confirmed` and **physical product stock is automatically deducted**.
7. **Production Tracking**:
   - Admin advances order through `In Production`, `Quality Check`, `Ready for Shipping`, and `Delivered`.
   - Customer watches progress in real-time on the visual timeline stepper in `/orders.html`.

---

## 🤖 AI Assistant Capabilities (`js/assistant.js`)

A floating chat widget is available on every page, grounded **strictly** in local data with zero external API calls:

- **Product Recommendations**:
  - Automatically parses event types, quantities, and budgets from natural language (e.g. *"100 pcs for a company seminar, budget ₱20,000"*).
  - Also features an interactive multi-turn guided flow if any parameters are missing.
  - Scores products based on event tag match, price fit at quantity tier, and stock availability.
  - Recommends the top 3 items with specific reasons, estimated unit price, total price, and direct links to customize.
- **FAQ Matching**:
  - Tokenizes customer inquiries, filters stopwords, and performs keyword/similarity matching over 14 seeded FAQs.
- **Strict Grounding & Escalation**:
  - Does **not** invent prices or policies. If an inquiry cannot be answered with high confidence, it offers a "Contact Admin / Send Inquiry" action button that opens an inquiry form, saved directly to the Admin Inquiries tab.

---

## ⚠️ Known Limitations & Out-of-Scope Items

To respect project specifications:
- **Simulated Payment Only**: No real payment gateway (Stripe/PayPal) is integrated.
- **No Courier API**: Shipping rates are predefined flat rates by region.
- **No Advanced Canvas/WebGL Graphic Design Editor**: Customization is focused on corporate specs, print placement, and high-res vector/raster uploads.
- **Client-Side Storage**: All state is stored in browser `localStorage`. Resetting browser data or clicking "Reset Demo Data" in the Admin panel restores initial seed state.

---

## ✅ Acceptance Checklist & Verification Report

| Feature / Test Case | Expected Behavior | Result |
| :--- | :--- | :--- |
| **1. Products Search & Filter** | Live search, category checkboxes, price range, in-stock toggle, sorting (price, name, featured), result count, clear filters, URL persistence | **PASS** |
| **2. Product Customization** | Dynamic color swatches update SVG preview, size picker (apparel), print method/placement options, <1MB logo upload validation, live tiered pricing calculator, MOQ enforcement | **PASS** |
| **3. Quotation & Order Flow** | Basket line items, quantity adjustment, regional delivery calculation, `QT-2026-XXXX` submission, admin pricing response, customer acceptance, `ORD-2026-XXXX` creation | **PASS** |
| **4. Order Tracking Stepper** | Visual 7-step timeline stepper with timestamps and notes, simulated payment modal, admin payment confirmation with automatic inventory deduction | **PASS** |
| **5. Admin Product & Stock Edits** | Full CRUD on products, stock adjustments (+50/-20/direct), low-stock warnings (&lt;50 pcs), products page immediately reflects changes | **PASS** |
| **6. AI Assistant: Seminar Query** | Queries *"100 pcs for a company seminar, budget ₱20,000"* &rarr; parses qty 100, seminar event, ₱20k budget &rarr; returns top 3 items (Notebook, Tote Bag, Mug) with unit prices and direct links | **PASS** |
| **7. AI Assistant: Fallback** | Unmatched or off-topic query &rarr; grounded fallback notice + "Contact Admin" button opening modal &rarr; saved to Admin Inquiries | **PASS** |
| **8. Responsive Design** | Mobile (375px), Tablet (768px), and Desktop (1280px) breakpoints verified with mobile hamburger navigation and flexible grid cards | **PASS** |
| **9. Offline & Self-Contained** | Pure vector SVG product illustrations, zero external images or scripts required, zero console errors | **PASS** |
