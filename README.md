# Miximize

B2B corporate giveaways storefront and custom order management platform built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Drizzle ORM**, **Neon PostgreSQL**, **Neon Auth**, **Cloudinary**, **Nodemailer**, and **Tailwind CSS**.

---

## Core Workflows

### Customer Flow (No Account Required)
1. **Browse & Customize (`/products`, `/products/[id]`)** — Filter catalog items, select colors/sizes, inspect tiered bulk pricing, and upload 1–3 reference images/logos.
2. **Checkout (`/basket`)** — Submit a custom order (`MXM-XXXXXX`) with delivery details, optional Purchase Order (PO) upload, and payment choice (**GCash QR**, **Bank Transfer BPI QR**, or **Cash on Delivery**).
3. **Track & Chat (`/requests`, `/orders/[id]`, `/quotations/[id]`)** — Access requests automatically via a signed browser cookie, a secret `?access=` tracking link, or a 6-digit email OTP code; upload payment proof, print invoices, and chat live with admins (including image attachments).
4. **AI Assistant (`/api/assistant`)** — Floating widget recommending products by quantity, budget, and event type, plus grounded FAQ answers.

### Admin Console (`/admin/login` → `/admin`)
- **Operations Overview** — Live revenue, order pipeline counts, and CSV exports (`/api/admin/export`).
- **Order Review & Timeline** — Approve/reject `Pending Review` orders, verify/decline GCash & BPI payment proofs, and advance orders through manufacturing and shipping stages (`Pending Payment` → `Payment Confirmed` → `In Production` → `Quality Check` → `Ready for Shipping` → `Shipped` → `Delivered` / `Completed`).
- **Quotations & Customer Chats** — Respond with custom bulk pricing/delivery dates and message customers in real time via Server-Sent Events (`/api/chat/stream`).
- **Catalog, FAQs & Admins** — Manage products and sample images (`/api/admin/product-images`), edit AI Assistant FAQs, and create/manage admin accounts (Super Admin controls deletions and cross-admin password resets).
- **Automatic Media Cleanup** — Completed/Cancelled orders and Declined/Expired quotations purge chat messages and Cloudinary attachments while retaining summary metrics in `business_metrics`.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js `16.4.6` (App Router, Turbopack), React `19.3.1`, TypeScript |
| Database & ORM | Neon Serverless PostgreSQL (`@neondatabase/serverless`) + Drizzle ORM |
| Authentication | Neon Auth (`@neondatabase/auth`) for admin portal + HMAC signed cookies/OTP for customers |
| File Uploads | Cloudinary (images & PDFs with magic-byte and URL validation) |
| Email (OTP) | Nodemailer (Gmail App Password or custom SMTP) |
| Styling & UI | Tailwind CSS `3.4` + Radix UI primitives + Lucide icons + Sonner toasts |

---

## Project Structure

```text
miximize/
├── app/
│   ├── (public)/              # Landing page (/), catalog (/products), product detail (/products/[id])
│   ├── (customer)/            # Basket (/basket), tracking (/requests), order & quote views (/orders/[id], /quotations/[id])
│   ├── admin/                 # Admin console (/admin) & login (/admin/login)
│   └── api/                   # Route handlers (auth, assistant, chat SSE stream, uploads, CSV export)
├── components/
│   ├── admin/                 # Modular admin tabs and action dialogs
│   ├── assistant/             # Floating giveaway recommendation & FAQ widget
│   ├── basket/                # Basket items list & payment selector
│   ├── chat/                  # Shared two-way chat thread panel
│   ├── home/                  # Homepage showcase sections
│   ├── illustrations/         # Product SVG fallbacks & image renderer
│   ├── layout/                # Navbar, CartDrawer, Footer
│   ├── orders/                # StatusStepper, billing card, payment modal, OrderChat
│   ├── products/              # Image gallery & reference image uploader
│   ├── quotations/            # QuotationChat
│   └── ui/                    # Reusable UI primitives
├── context/                   # Client-side basket provider
├── lib/
│   ├── actions/               # Server Actions (orders, order-admin, order-access, direct-order, quotations, products, admin, admin-users)
│   ├── assistant/             # Query parser, recommender, and FAQ matcher
│   ├── auth/                  # Neon Auth server/client config & HMAC client-token/OTP helpers
│   ├── catalog/               # Seed/fallback product catalog data
│   ├── db/                    # Drizzle client, modular schemas (lib/db/schemas/*), and seed scripts
│   ├── email/                 # Nodemailer OTP email sender
│   ├── chat-events.ts         # In-memory SSE pub/sub for live chat
│   ├── chat-media.ts          # Media extraction & Cloudinary/DB cleanup on completion/expiry
│   ├── cloudinary.ts          # Signed Cloudinary upload & delete helpers
│   ├── upload-validation.ts   # Magic-byte, trusted-URL, and upload rate-limit checks
│   └── validators/            # Zod schemas for orders and quotations
├── proxy.ts                   # Next.js route guard protecting /admin/*
└── next.config.ts             # Security headers configuration
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create `.env.local` in the project root:

```env
# Database (Neon PostgreSQL)
DATABASE_URL="postgresql://..."

# Neon Auth & Client Access Tokens
NEON_AUTH_BASE_URL="https://..."
NEON_AUTH_COOKIE_SECRET="at-least-32-chars-random-secret"
CLIENT_TOKEN_SECRET="optional-separate-hmac-secret"
ADMIN_EMAILS="admin@miximize.com"
OWNER_EMAILS="owner@miximize.com"

# Cloudinary Uploads
CLOUDINARY_CLOUD_NAME="..."
CLOUDINARY_API_KEY="..."
CLOUDINARY_API_SECRET="..."

# Email OTP (Gmail App Password or SMTP)
GMAIL_USER="your-email@gmail.com"
GMAIL_APP_PASSWORD="your-app-password"
# Or use custom SMTP: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
```

### 3. Push Database Schema & Seed Data
```bash
npm run db:push
npm run db:seed
```

### 4. Run Locally
```bash
npm run dev
```

Open `http://localhost:3000` for the storefront and `http://localhost:3000/admin/login` for the admin console.

---

## Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm start` | Start production server |
| `npm run lint` | Run Next.js ESLint check |
| `npm run db:push` | Push Drizzle schema changes to PostgreSQL |
| `npm run db:generate` | Generate Drizzle SQL migrations |
| `npm run db:migrate` | Run Drizzle migrations |
| `npm run db:seed` | Seed categories, products, FAQs, and demo records |
