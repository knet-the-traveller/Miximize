# Miximize Migration Plan: Vanilla HTML/JS to Full-Stack Next.js

## Overview
This document outlines the architectural migration of **Miximize** ("Give more. Brand better.") from a client-side vanilla JavaScript / localStorage web application to a modern, type-safe full-stack application using Next.js (App Router), Drizzle ORM, Neon PostgreSQL, Neon Auth (Managed Better Auth), Neon Object Storage, Tailwind CSS, and shadcn/ui.

---

## 1. Page-to-Route Mapping

| Legacy File | New Route (Next.js App Router) | Layout Group | Purpose & Key Features |
|---|---|---|---|
| `index.html` | `/app/(public)/page.tsx` | Public | Hero banner, value props, featured products, how it works, testimonials, CTA, floating AI Assistant widget |
| `catalog.html` | `/app/(public)/products/page.tsx` | Public | Products directory, live search, category filters, price slider/min-max, in-stock toggle, event tags, sort order, URL searchParams sync |
| `product.html` | `/app/(public)/products/[id]/page.tsx` | Public | Product details, vector illustrations, tier pricing matrix, MOQ calculation, customization form (color, size, print method, placement, logo & ref upload, event type + "Others" conditional input, delivery date), add to basket |
| `mockups.html` | `/app/(public)/mockups/page.tsx` | Public | Interactive 3D WebGL product mockup preview studio with logo placement and color selector |
| `cart.html` | `/app/(customer)/basket/page.tsx` | Customer | Quotation basket: item list with tier pricing, quantity updater, delete, company & delivery address form, submit quotation request |
| `quotations.html` | `/app/(customer)/quotations/page.tsx`<br>`/app/(customer)/quotations/[id]/page.tsx` | Customer | Customer quotation requests list & detailed breakdown, status badge, admin pricing details, Accept (converts to Order), Decline, or Request Revision modal |
| `orders.html` | `/app/(customer)/orders/page.tsx`<br>`/app/(customer)/orders/[id]/page.tsx` | Customer | Order history list, detailed order view, interactive status stepper (8 stages) with timestamp history, simulated payment modal (Bank Transfer, GCash, COD) + proof upload, printable invoice view |
| `account.html` | `/app/(customer)/account/page.tsx`<br>`/app/auth/sign-in/page.tsx`<br>`/app/auth/sign-up/page.tsx` | Customer / Auth | Neon Auth sign-in / sign-up forms, user profile management (company, phone, saved addresses), summary of active quotes and orders |
| `admin.html` | `/app/admin/page.tsx`<br>`/app/admin/products/page.tsx`<br>`/app/admin/inventory/page.tsx`<br>`/app/admin/quotations/page.tsx`<br>`/app/admin/orders/page.tsx`<br>`/app/admin/inquiries/page.tsx`<br>`/app/admin/faqs/page.tsx`<br>`/app/admin/customers/page.tsx`<br>`/app/admin/shipping/page.tsx` | Admin | Admin suite with analytics cards, product CRUD & price tiers, stock adjustments with low-stock alerts, quote pricing responses, order status timeline progression, payment confirmation, FAQ management, customer directory, CSV exports |
| N/A | `/app/api/assistant/route.ts` | API | Grounded AI Assistant recommendation and FAQ query endpoint |
| N/A | `/app/api/uploads/presigned/route.ts` | API | Presigned S3 upload URL generation for Neon Object Storage |
| N/A | `/app/api/admin/export/route.ts` | API | CSV export stream for quotations and orders |

---

## 2. Drizzle Table List (PostgreSQL / Neon)

All tables use UUID primary keys (`defaultRandom()`), timestamp tracking (`createdAt`, `updatedAt`), strict foreign keys (`onDelete: "cascade"` or `"restrict"`), and indexes on query lookups.

1. **`profiles`**
   - `id`: `uuid` PK
   - `userId`: `text` NOT NULL UNIQUE (Neon Auth user ID)
   - `email`: `text` NOT NULL
   - `role`: `text` ('customer' | 'admin', default: 'customer')
   - `fullName`: `text` NOT NULL
   - `company`: `text`
   - `phone`: `text`
   - `street`: `text`
   - `city`: `text`
   - `region`: `text`
   - `postalCode`: `text`
   - `createdAt`, `updatedAt`

2. **`categories`**
   - `id`: `uuid` PK
   - `name`: `text` NOT NULL UNIQUE (Accessories, Stationery, Drinkware, Apparel, Bags)
   - `slug`: `text` NOT NULL UNIQUE
   - `description`: `text`
   - `createdAt`, `updatedAt`

3. **`products`**
   - `id`: `text` PK (e.g. `prod-umbrella`, `prod-tshirt`)
   - `categoryId`: `uuid` FK -> `categories.id`
   - `name`: `text` NOT NULL
   - `description`: `text` NOT NULL
   - `basePrice`: `numeric(10,2)` NOT NULL
   - `minQty`: `integer` NOT NULL
   - `stock`: `integer` NOT NULL DEFAULT 0
   - `active`: `boolean` NOT NULL DEFAULT true
   - `featured`: `boolean` NOT NULL DEFAULT false
   - `leadTimeDays`: `text` NOT NULL
   - `badgeText`: `text`
   - `createdAt`, `updatedAt`

4. **`product_price_tiers`**
   - `id`: `uuid` PK
   - `productId`: `text` FK -> `products.id` ON DELETE CASCADE
   - `minQty`: `integer` NOT NULL
   - `discountPercent`: `integer` NOT NULL DEFAULT 0
   - `unitPrice`: `numeric(10,2)` NOT NULL
   - `createdAt`

5. **`product_options`**
   - `id`: `uuid` PK
   - `productId`: `text` FK -> `products.id` ON DELETE CASCADE
   - `colors`: `jsonb` NOT NULL (array of `{ name, hex }`)
   - `printMethods`: `jsonb` NOT NULL (array of strings)
   - `placements`: `jsonb` NOT NULL (array of strings)
   - `sizes`: `jsonb` (array of strings e.g. `["S", "M", "L", "XL", "XXL"]` or null)
   - `createdAt`, `updatedAt`

6. **`product_tags`**
   - `id`: `uuid` PK
   - `productId`: `text` FK -> `products.id` ON DELETE CASCADE
   - `tag`: `text` NOT NULL
   - Index on `(tag)`

7. **`shipping_rates`**
   - `id`: `text` PK (e.g. `reg-mm`, `reg-luzon`, `reg-visayas`, `reg-mindanao`)
   - `region`: `text` NOT NULL UNIQUE
   - `rate`: `numeric(10,2)` NOT NULL
   - `eta`: `text` NOT NULL
   - `active`: `boolean` NOT NULL DEFAULT true
   - `updatedAt`

8. **`faqs`**
   - `id`: `uuid` PK
   - `category`: `text` NOT NULL
   - `question`: `text` NOT NULL
   - `keywords`: `jsonb` NOT NULL DEFAULT '[]'
   - `answer`: `text` NOT NULL
   - `createdAt`, `updatedAt`

9. **`inquiries`**
   - `id`: `uuid` PK
   - `customerName`: `text` NOT NULL
   - `email`: `text` NOT NULL
   - `phone`: `text`
   - `subject`: `text` NOT NULL
   - `message`: `text` NOT NULL
   - `status`: `text` NOT NULL DEFAULT 'Open' ('Open' | 'In Progress' | 'Resolved')
   - `adminReply`: `text`
   - `createdAt`, `updatedAt`

10. **`quotations`**
    - `id`: `text` PK (e.g. `QT-2026-0001`)
    - `customerId`: `uuid` FK -> `profiles.id`
    - `customerName`: `text` NOT NULL
    - `company`: `text`
    - `email`: `text` NOT NULL
    - `phone`: `text` NOT NULL
    - `shippingStreet`: `text` NOT NULL
    - `shippingCity`: `text` NOT NULL
    - `shippingRegion`: `text` NOT NULL
    - `shippingPostalCode`: `text` NOT NULL
    - `status`: `text` NOT NULL DEFAULT 'Submitted' (Submitted, Under Review, Quoted, Revision Requested, Accepted, Declined, Expired)
    - `estimatedTotal`: `numeric(10,2)` NOT NULL
    - `adminSubtotal`: `numeric(10,2)`
    - `adminShippingFee`: `numeric(10,2)`
    - `adminDiscount`: `numeric(10,2)` DEFAULT 0
    - `adminGrandTotal`: `numeric(10,2)`
    - `adminNotes`: `text`
    - `revisionNotes`: `text`
    - `validUntil`: `timestamp with time zone`
    - `createdAt`, `updatedAt`

11. **`quotation_items`**
    - `id`: `uuid` PK
    - `quotationId`: `text` FK -> `quotations.id` ON DELETE CASCADE
    - `productId`: `text` FK -> `products.id`
    - `productName`: `text` NOT NULL
    - `quantity`: `integer` NOT NULL
    - `color`: `text` NOT NULL
    - `size`: `text`
    - `printMethod`: `text` NOT NULL
    - `placement`: `text` NOT NULL
    - `designNotes`: `text`
    - `logoUploadId`: `uuid` FK -> `uploads.id`
    - `referenceUploadId`: `uuid` FK -> `uploads.id`
    - `eventType`: `text` NOT NULL
    - `eventTypeOther`: `text` DEFAULT ''
    - `targetDeliveryDate`: `text`
    - `estimatedUnitPrice`: `numeric(10,2)` NOT NULL
    - `estimatedSubtotal`: `numeric(10,2)` NOT NULL
    - `adminUnitPrice`: `numeric(10,2)`
    - `adminSubtotal`: `numeric(10,2)`
    - `createdAt`

12. **`orders`**
    - `id`: `text` PK (e.g. `ORD-2026-0001`)
    - `quotationId`: `text` NOT NULL
    - `customerId`: `uuid` FK -> `profiles.id`
    - `customerName`: `text` NOT NULL
    - `company`: `text`
    - `email`: `text` NOT NULL
    - `phone`: `text` NOT NULL
    - `shippingStreet`: `text` NOT NULL
    - `shippingCity`: `text` NOT NULL
    - `shippingRegion`: `text` NOT NULL
    - `shippingPostalCode`: `text` NOT NULL
    - `status`: `text` NOT NULL DEFAULT 'Pending Payment' (Pending Payment, Payment Confirmed, In Production, Quality Check, Ready for Shipping, Shipped, Delivered, Cancelled)
    - `stockDeducted`: `boolean` NOT NULL DEFAULT false
    - `subtotal`: `numeric(10,2)` NOT NULL
    - `shippingFee`: `numeric(10,2)` NOT NULL
    - `grandTotal`: `numeric(10,2)` NOT NULL
    - `itemsSnapshot`: `jsonb` NOT NULL
    - `internalNotes`: `text`
    - `estimatedDelivery`: `text`
    - `createdAt`, `updatedAt`

13. **`order_status_history`**
    - `id`: `uuid` PK
    - `orderId`: `text` FK -> `orders.id` ON DELETE CASCADE
    - `status`: `text` NOT NULL
    - `note`: `text` NOT NULL
    - `createdAt`

14. **`invoices`**
    - `id`: `text` PK (e.g. `INV-2026-0001`)
    - `orderId`: `text` FK -> `orders.id` ON DELETE CASCADE
    - `amountDue`: `numeric(10,2)` NOT NULL
    - `status`: `text` NOT NULL DEFAULT 'Unpaid' ('Unpaid' | 'Paid' | 'Cancelled')
    - `dueDate`: `timestamp with time zone`
    - `createdAt`, `updatedAt`

15. **`payments`**
    - `id`: `uuid` PK
    - `orderId`: `text` FK -> `orders.id` ON DELETE CASCADE
    - `invoiceId`: `text` FK -> `invoices.id`
    - `method`: `text` NOT NULL ('Bank Transfer (BDO)' | 'Bank Transfer (BPI)' | 'GCash' | 'Cash on Delivery')
    - `referenceNumber`: `text`
    - `proofUploadId`: `uuid` FK -> `uploads.id`
    - `amount`: `numeric(10,2)` NOT NULL
    - `status`: `text` NOT NULL DEFAULT 'Pending' ('Pending' | 'Confirmed' | 'Rejected')
    - `submittedAt`: `timestamp with time zone`
    - `confirmedAt`: `timestamp with time zone`
    - `confirmedBy`: `uuid` FK -> `profiles.id`
    - `createdAt`

16. **`uploads`**
    - `id`: `uuid` PK
    - `ownerId`: `uuid` FK -> `profiles.id` (or null for guest uploads pending quote)
    - `objectKey`: `text` NOT NULL UNIQUE
    - `fileName`: `text` NOT NULL
    - `fileSize`: `integer` NOT NULL
    - `contentType`: `text` NOT NULL
    - `category`: `text` NOT NULL ('logo' | 'reference' | 'proof_of_payment' | 'mockup')
    - `createdAt`

---

## 3. Module-to-Folder Mapping

| Legacy File | New TypeScript Module / Component | Purpose |
|---|---|---|
| `js/storage.js` | `lib/db/index.ts`, `lib/db/schema.ts` | Replaces localStorage with Drizzle ORM client, schema, transactions, and sequence ID generators |
| `data/seed.js` | `lib/db/seed.ts` | Database seeding script inserting products, price tiers, shipping rates, FAQs, demo users, quotes, and orders |
| `js/auth.js` | `lib/auth/server.ts`, `lib/auth/client.ts`, `lib/actions/auth.ts`, `proxy.ts` (or `middleware.ts`) | Neon Auth integration, session verification, profile creation, and role authorization |
| `js/products.js` | `lib/actions/products.ts`, `lib/validators/products.ts` | Product querying, tier price calculations, MOQ validation, and admin product mutations |
| `js/quotes.js` | `lib/actions/quotations.ts`, `lib/validators/quotations.ts`, `context/basket-context.tsx` | Quotation basket state, submission, admin pricing response, accept/decline/revision actions |
| `js/orders.js` | `lib/actions/orders.ts`, `lib/validators/orders.ts` | Order conversion, transaction-based creation, simulated payment flow, status progression, inventory deduction |
| `js/admin.js` | `lib/actions/admin.ts`, `app/admin/...` | Admin analytics, product management, inventory alerts, quote responses, payment confirmations, CSV export |
| `js/assistant.js` | `lib/assistant/engine.ts`, `lib/assistant/rules.ts`, `lib/actions/assistant.ts`, `components/assistant/AssistantWidget.tsx` | Pure deterministic NLP parser, scoring algorithms, tag ignoring for "Others", FAQ matching, inquiry generation |
| `js/illustrations.js` | `components/illustrations/ProductSvg.tsx` | Clean React SVG component rendering offline vector product artwork with dynamic color props |
| `js/mockup-renderer.js`, `js/mockups.js` | `components/mockups/MockupStudio.tsx`, `lib/mockups/renderer.ts` | Interactive 3D WebGL product mockups in React |
| `js/ui.js` | `components/layout/Navbar.tsx`, `components/layout/Footer.tsx`, `components/ui/sonner.tsx`, formatting utilities in `lib/utils.ts` | Shared shell layout, toasts, formatters (`formatPHP`, `formatDate`, `formatEventType`) |
| `css/styles.css`, `css/mockups.css` | `app/globals.css`, `tailwind.config.ts` | Tailwind CSS variables, brand tokens (`#1e3a8a`, `#f59e0b`), card shadows, responsive layout |

---

## 4. Build Order

1. **Step 0: Plan & Archive**
   - Write `MIGRATION_PLAN.md`.
   - Copy legacy files to `/legacy` folder for safekeeping and verification.
2. **Step 1: Next.js + Tailwind + shadcn/ui Scaffolding**
   - Set up `package.json` with pinned versions of Next.js, React, TypeScript, Tailwind, Drizzle, Neon, and AWS SDK.
   - Configure `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs`, `components.json`, and `app/globals.css`.
   - Build base layout, shared `Navbar`, `Footer`, and theme tokens.
3. **Step 2: Drizzle ORM Schema, Neon Client & Seeding**
   - Create `lib/db/schema.ts`, `lib/db/index.ts`, `drizzle.config.ts`.
   - Create `lib/db/seed.ts` migrating all 8 products, tiers, shipping rates, FAQs, and demo records.
   - Configure `package.json` db scripts (`db:generate`, `db:push`, `db:seed`).
4. **Step 3: Neon Auth, Profiles & Route Protection**
   - Implement `lib/auth/server.ts`, `lib/auth/client.ts`, `app/api/auth/[...neonauth]/route.ts`.
   - Profile sync on sign-in and admin promotion via `ADMIN_EMAILS`.
   - Setup route middleware / proxy for role enforcement and session checks.
5. **Step 4: Neon Object Storage & Zod Validators**
   - Implement `lib/storage.ts` using `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` for private bucket presigned PUT & GET URLs.
   - Define shared Zod validators in `lib/validators/`.
6. **Step 5: Public Pages & Customer Experience**
   - `/` (Home page with hero, featured products, illustrations, value props).
   - `/products` (Products catalog with search, category filters, price range, in-stock toggle, event tags, sort order).
   - `/products/[id]` (Product detail, tier table, MOQ check, customization form with "Others: <specify>" event logic, logo upload preview, add to basket).
   - `/basket` (Quotation basket, item management, delivery details, quote submission).
   - `/mockups` (3D interactive studio).
7. **Step 6: Quotation & Ordering Flow**
   - Customer `/quotations` & `/quotations/[id]` (view quote, admin pricing, accept, decline, request revision).
   - Customer `/orders` & `/orders/[id]` (status stepper with timestamps, simulated payment modal, proof upload, invoice view).
   - Customer `/account` (profile, order and quotation history).
8. **Step 7: Admin Dashboard & CSV Exports**
   - `/admin` tabs: Overview metrics, Products CRUD, Inventory alerts, Quotations review & price response, Orders progression & payment verification, FAQs, Inquiries, Customers.
   - Atomic database transactions for quote acceptance (order + invoice + status history) and payment confirmation (inventory deduction).
   - Streaming CSV export for quotations and orders.
9. **Step 8: AI Assistant & Inquiries**
   - Pure TypeScript rule-based recommendation & FAQ matching engine in `lib/assistant/`.
   - Budget & quantity parsing, event matching (ignoring tags on "Others"), MOQ enforcement.
   - Floating chat widget on all pages with seamless fallback to "Contact Admin" saving in `inquiries`.
10. **Step 9: Quality, Verification & Documentation**
    - Responsive test pass (375px, 768px, 1280px).
    - Run `npm run build` and `npm run lint`.
    - Create `.env.example` with variable names (no secrets).
    - Update `README.md` with setup and Vercel deployment instructions.
