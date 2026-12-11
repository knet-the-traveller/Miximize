# Miximize

B2B corporate giveaways storefront and custom order management platform, built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Drizzle ORM**, **Neon PostgreSQL**, **Neon Auth**, **Cloudinary**, **Pusher**, **Nodemailer**, **pdf-lib**, and **Tailwind CSS**.

Customers browse a catalog (or describe a custom product), upload logos and reference images, and submit an order without creating an account. Admins review, price, verify payment, and move each order through production and delivery from a single console.

---

## Core Workflows

### Customer Flow (no account required)

1. **Browse & customize** (`/products`, `/products/[id]`)
   Filter the catalog by category and price, pick colors, sizes, print method and placement, set the event type and target delivery date, and upload **1–3 reference images or logos** (required per item). Maximum **10,000 pcs per item**; each product enforces its own minimum order quantity (MOQ).

2. **Custom (unlisted) products** (`/products/custom`)
   Describe a product that isn't in the catalog. Custom items have no estimated price and always require admin pricing review (see below).

3. **Basket & checkout** (`/basket`)
   The basket is stored in the browser (`localStorage`). Checkout collects contact and delivery details, an optional **Purchase Order (PO)** upload, and a payment choice:
   - **GCash** (QR)
   - **Bank Transfer (BPI)** (QR)
   - **Cash on Delivery**

   Payment timing is either *pay now* (reference number + receipt screenshot submitted at checkout) or *pay after review*. Terms are **Full Payment** or **50% Downpayment / 50% Upon Delivery**. Orders containing custom items cannot be paid up front.

   Submitting creates an order ID in the format `MXM-XXXXXX`, plus a linked inquiry, quotation record and invoice. Unit prices and MOQs are **recomputed server-side**; client-sent prices are never trusted.

4. **Track & chat** (`/requests`, `/orders/[id]`, `/quotations/[id]`)
   Customers regain access to their requests through any of:
   - a **signed browser cookie** (30 days), set automatically after submitting,
   - a secret **`?access=` tracking link**, or
   - a **6-digit email OTP** (15-minute expiry, 5 attempts, hourly rate limit).

   From there they can view a **quotation status banner & role-aware Quotation modal** (with pricing history and live chat notifications), upload payment proof, sign/download **Purchase Order (PO) PDFs**, print the invoice, chat live with the team (with image attachments and stage photo updates), review target delivery dates, cancel an order, and accept, decline or request a revision on a quotation.

5. **Delivery confirmation & review**
   Once an order is delivered, the customer confirms receipt and leaves a star rating, comment, and **optional delivery review photos** (JPG, PNG, or WebP with metadata stripped). Reviews appear on the homepage (with a photo lightbox gallery) only after an admin approves them.

6. **AI Assistant** (`/api/assistant`)
   A floating widget that recommends products from a stated quantity, budget and event type, and answers FAQs. It is **rule-based** (keyword parsing, scoring and FAQ matching in `lib/assistant/engine.ts`), not an LLM, so answers come only from the catalog and the admin-managed FAQs. When it isn't confident, it points the customer to the sales team.

### Pricing model

The estimated price shown to customers is the product's **base price × quantity**. Bulk discounts are **not applied automatically**: admins apply discounts, shipping adjustments and final totals when they review an order or quotation. Estimated shipping is a flat rate by region:

| Region | Fee |
|---|---|
| Metro Manila | ₱150 |
| Luzon (provincial) | ₱250 |
| Visayas | ₱350 |
| Mindanao / other | ₱400 |

### Order lifecycle (10-Stage B2B Journey)

```
1. Initial Order / Inquiry → 2. Confirmation → 3. Initial Quotation
  → 4. Agreement and Purchase Order → 5. Pre-Production → 6. Payment
  → 7. Mass Production → 8. Delivery → 9. Completion → 10. Archive
                                   (Cancelled at allowed stages)
```

- Orders progress through `ORDER_STATUSES` (stages 4–10 plus `Cancelled`), with legacy status names automatically mapped via `LEGACY_ORDER_STATUS_MAP`.
- New orders start in **Agreement and Purchase Order** until reviewed and approved by an admin (including PO issuance/signing and delivery date confirmation).
- Production and later stages require a **confirmed payment** (or an approved COD order). The first admin to move an order into *Mass Production* is recorded as the production authorizer.
- Stage updates can include **photo attachments** and automatically trigger buyer chat notifications and milestone emails.
- Stock is deducted once, guarded against double deduction.
- Customers can cancel only at early pre-payment stages with no confirmed payment. After that they must use the order chat.
- Completed or cancelled orders can be moved to **Archive**, restored, or permanently deleted by admins.

Quotation statuses: `Submitted → Under Review → Quoted → Revision Requested → Accepted / Declined / Expired` (plus a **Completed** view once linked orders finish). Quotation revisions and pricing snapshots are tracked in `quotations.history`, and declined quotes are preserved and synced with order status. Inquiry statuses: `Open`, `Awaiting Clarification`, `Confirmed`, `Quoted`, `Resolved`.

---

## Admin Console (`/admin/login` → `/admin`)

Access is protected by Neon Auth and the `proxy.ts` route guard. Sidebar sections:

| Tab | What it does |
|---|---|
| **Overview & Metrics** | Revenue, order pipeline counts, pending quotes, open inquiries; CSV export |
| **Quotations** | Price quotations (subtotal, shipping, discount, notes, delivery estimate, validity of 1–90 days), view Completed quotations, inspect quote history and chat via the role-aware quotation modal |
| **Orders & Timeline** | Approve or reject new orders, issue/review PO PDFs, review delivery dates, verify or decline payment proofs, advance orders through the 10-stage timeline (with optional photo attachments), archive/restore/delete orders, chat |
| **Reviews** | Approve reviews for the public homepage, moderate comments, and inspect or remove customer review photos |
| **Products** | Create, edit, and soft-delete catalog products (with confirmation dialog), upload product images |
| **Knowledge FAQs** | Edit the FAQs that power the AI assistant |
| **Admins** | Create admin accounts and manage passwords |
| **Inquiries** | Reply to inquiries and view customer conversations |

Wide admin tables (Orders, Quotations, Products) include a synced top horizontal scroll slider (`AdminTableScrollContainer`) when the table overflows the viewport.

**Roles:** `customer`, `admin`, and `owner` (Super Admin). The first admin created becomes the owner, and one active owner is always maintained. Only the Super Admin can delete admin accounts or change another admin's password. Emails listed in `OWNER_EMAILS` / `ADMIN_EMAILS` are assigned those roles on sign-in.

**Automatic cleanup:** when an order is **Completed** or **Cancelled**, or a quotation is **Declined** or **Expired**, its chat messages and Cloudinary attachments are deleted. Summary figures (completed revenue, cancelled orders, declined and expired quotes, quotation numbering) are kept in the `business_metrics` table. A throttled sweep removes unaccepted quotations that are declined, expired or past their `validUntil` date.

---

## Real-time Updates

Live chat and admin/customer refreshes use **Pusher Channels** (private channels), not Server-Sent Events.

- Channels: `private-admin`, `private-order-{id}`, `private-quotation-{id}`.
- Channel authorization happens in the `authorizePusherChannelAction` server action: admins via their session, customers via their verified access token or cookie.
- Events are broadcast from the server after a message or status change (`lib/chat-events.ts`).
- If Pusher isn't configured, the realtime service reports as unavailable and the client falls back (`hooks/use-realtime-channel.ts`).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js `16.4.6` (App Router), React `19.3.1`, TypeScript `5.8` |
| Database & ORM | Neon Serverless PostgreSQL (`@neondatabase/serverless`) + Drizzle ORM |
| Authentication | Neon Auth (`@neondatabase/auth`) for admins; HMAC-signed cookies and email OTP for customers |
| Realtime | Pusher Channels (`pusher`, `pusher-js`) |
| File uploads | Cloudinary (images and PDFs; magic-byte, trusted-URL and rate-limit checks) |
| Email | Nodemailer (Gmail App Password or custom SMTP), used for OTP access codes and order milestone emails |
| PDF Generation | `pdf-lib` (`lib/po-pdf.ts`) for Purchase Order PDF generation and signing |
| Styling & UI | Tailwind CSS `3.4`, Radix UI primitives, Lucide icons, Sonner toasts, Cormorant Garamond + Plus Jakarta Sans |
| Validation | Zod |

---

## Database

Schema lives in `lib/db/schemas/` (re-exported from `lib/db/schema.ts`); migrations are in `drizzle/`.

| Area | Tables |
|---|---|
| Catalog | `categories`, `products` (price tiers, options, tags and image URLs stored as JSONB), `faqs` |
| Commerce | `inquiries`, `quotations`, `orders`, `invoices`, `payments`, `order_documents`, `uploads`, `notifications` |
| Chat | `order_messages`, `quotation_messages` |
| People & metrics | `profiles`, `business_metrics` |

---

## Project Structure

```text
miximize/
├── app/
│   ├── (public)/              # Home (/), catalog (/products), product detail, custom product (/products/custom)
│   ├── (customer)/            # /basket, /requests, /orders/[id], /quotations/[id]
│   ├── admin/                 # Admin console (/admin) and login (/admin/login)
│   └── api/
│       ├── admin/             # export (CSV), product-images (admin uploads)
│       ├── assistant/         # AI assistant endpoint
│       ├── auth/[...path]/    # Neon Auth handler
│       └── uploads/cloudinary/# Customer/chat uploads
├── components/
│   ├── admin/                 # Admin tabs, sidebar, dialogs, table primitives & top scroll slider
│   ├── assistant/             # Floating assistant widget
│   ├── basket/                # Items list and payment section
│   ├── chat/                  # Shared chat thread and EntityChat
│   ├── home/                  # Campaign showcase (with category links & lightbox), verified reviews
│   ├── illustrations/         # Product SVG fallbacks
│   ├── layout/                # Navbar, CartDrawer, Footer, StorefrontShell
│   ├── orders/                # 10-stage StatusStepper, billing card, payment modal, invoice, chat, review dialog
│   ├── products/              # Catalog, detail, gallery, selectors, uploaders, filters
│   ├── quotations/            # QuotationChat, role-aware QuotationDetailModal
│   ├── reviews/               # ReviewPhotoGallery with lightbox
│   └── ui/                    # Reusable UI primitives
├── context/                   # Basket provider
├── hooks/                     # use-realtime-channel
├── lib/
│   ├── actions/               # Server Actions (see below)
│   ├── assistant/             # Query parser, recommender, FAQ matcher
│   ├── auth/                  # Neon Auth config, client tokens/OTP, entity access
│   ├── catalog/               # Seed/fallback catalog (core, corporate, lifestyle)
│   ├── constants/             # Brand assets, categories, MOQ cap, price helper
│   ├── db/                    # Drizzle client, schemas, seed scripts, upload helpers
│   ├── email/                 # Nodemailer OTP sender
│   ├── validators/            # Zod schemas for orders and quotations
│   ├── chat-events.ts         # Pusher event publishing
│   ├── chat-media.ts          # Media cleanup and metrics on completion/expiry
│   ├── cloudinary.ts          # Signed upload and delete helpers
│   ├── po-pdf.ts              # Purchase Order PDF generator (pdf-lib)
│   ├── pusher-client.ts / pusher-server.ts / client-realtime.ts
│   ├── reviews.ts             # Public verified reviews (with sample fallback)
│   ├── shipping.ts            # Regional shipping estimates
│   └── upload-validation.ts   # Magic bytes, trusted URLs, upload rate limit
├── drizzle/                   # SQL migrations (including quotation history)
├── scripts/                   # One-off data backfill & restore utilities
├── public/images/             # GCash and BPI payment QR codes
├── proxy.ts                   # Route guard for /admin/*
└── next.config.ts             # Security headers
```

### Server Actions (`lib/actions/`)

| File | Responsibility |
|---|---|
| `direct-order.ts` | Checkout: creates inquiry, quotation, order, invoice, optional payment proof and PO |
| `orders.ts` | Customer order views, payment proof, messages, PO upload, delivery confirmation and review, cancellation |
| `order-admin.ts` | Status updates (with stage photo attachments), confirm/decline payments, PO issuance/review, delivery date review, archive/restore/permanent delete, review visibility & photo/comment moderation |
| `order-access.ts` | Email OTP request/verify and clearing saved requests |
| `quotations.ts` | Customer quotation views, history, messages, accept / decline / request revision |
| `admin.ts` | Overview metrics, quotation pricing, FAQs, inquiries, conversations |
| `admin-users.ts` | Admin account creation, password changes, deletion |
| `products.ts` | Product reads, admin saves, and soft-delete |
| `realtime.ts` | Pusher channel authorization |

---

## Getting Started

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Create `.env.local` in the project root:

```env
# Database (Neon PostgreSQL)
DATABASE_URL="postgresql://..."

# Neon Auth & customer access tokens
NEON_AUTH_BASE_URL="https://..."
NEON_AUTH_COOKIE_SECRET="at-least-32-chars-random-secret"
CLIENT_TOKEN_SECRET="optional-separate-hmac-secret"   # falls back to NEON_AUTH_COOKIE_SECRET
NEXT_PUBLIC_APP_URL="http://localhost:3000"           # used when creating admin accounts
ADMIN_EMAILS="admin@miximize.com"
OWNER_EMAILS="owner@miximize.com"

# Cloudinary uploads
CLOUDINARY_CLOUD_NAME="..."
CLOUDINARY_API_KEY="..."
CLOUDINARY_API_SECRET="..."

# Pusher (realtime chat and live updates)
PUSHER_APP_ID="..."
PUSHER_KEY="..."
PUSHER_SECRET="..."
PUSHER_CLUSTER="..."
NEXT_PUBLIC_PUSHER_KEY="..."
NEXT_PUBLIC_PUSHER_CLUSTER="..."

# Email OTP: Gmail App Password...
GMAIL_USER="your-email@gmail.com"
GMAIL_APP_PASSWORD="your-app-password"
# ...or custom SMTP
# SMTP_HOST=  SMTP_PORT=  SMTP_USER=  SMTP_PASS=  SMTP_FROM=
```

In production, `CLIENT_TOKEN_SECRET` or `NEON_AUTH_COOKIE_SECRET` **must** be set.

### 3. Push the schema and seed data
```bash
npm run db:push
npm run db:seed
```
The seed creates categories, products, FAQs and demo profiles (`owner@`, `admin@`, `customer@miximize.com`).

### 4. Run locally
```bash
npm run dev
```
Storefront: `http://localhost:3000` · Admin: `http://localhost:3000/admin/login`

> **Note for contributors:** `AGENTS.md` warns that this Next.js version has breaking changes. Check `node_modules/next/dist/docs/` before writing framework-level code.

---

## Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production bundle |
| `npm start` | Start the production server |
| `npm run lint` | Run `next lint` |
| `npm run db:push` | Push Drizzle schema changes to PostgreSQL |
| `npm run db:generate` | Generate Drizzle SQL migrations |
| `npm run db:migrate` | Run Drizzle migrations |
| `npm run db:seed` | Seed categories, products, FAQs and demo records |

---

## Security Notes

- **Headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict referrer policy, and camera/microphone/geolocation disabled (`next.config.ts`).
- **Uploads:** PNG, JPEG, WebP, GIF and PDF only (JPG/PNG/WebP only with metadata stripped for `review` photos), max 5 MB, verified by magic bytes, same-origin only, rate-limited (30 per window per IP + user agent), and tied to an allowed category (`logo`, `reference`, `mockup`, `proof_of_payment`, `purchase_order`, `chat`, `review`).
- **Attachment URLs** submitted with orders must come from trusted Cloudinary locations.
- **Server-side pricing:** totals and MOQs are recomputed on the server at checkout.
- **Access control:** every order/quotation read, message, and Pusher channel is checked against staff session or a verified customer token.