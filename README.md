# Miximize — Corporate Giveaways & Custom Order Management Platform
> *"Give more. Brand better."*

Miximize is a modern, enterprise-grade B2B e-commerce and custom order management web application tailored for corporate giveaways, branded merchandise procurement, and manufacturing order tracking in the Philippines.

Migrated from client-side vanilla JavaScript to a full-stack, type-safe architecture using **Next.js 16 (App Router, React 19, TypeScript)**, **Drizzle ORM**, **Neon Serverless PostgreSQL**, **Neon Auth**, **Neon Object Storage**, **Tailwind CSS**, and **shadcn/ui**.

---

## 🏗️ Architecture & Target Stack

| Layer | Technology | Version & Notes |
|---|---|---|
| **Frontend Framework** | **Next.js (App Router)** | `v16.4.6` with React 19 and Turbopack |
| **Backend & Business Logic** | **Server Actions + Route Handlers** | Type-safe server actions, atomic transactions, Zod validation |
| **Database & ORM** | **Drizzle ORM + Neon PostgreSQL** | `@neondatabase/serverless` + `drizzle-orm/neon-http`, 16 relational tables |
| **Authentication & RBAC** | **Neon Auth (Managed Better Auth)** | `@neondatabase/auth` + `@neondatabase/neon-js`, session sync & profiles |
| **Asset & File Storage** | **Neon Object Storage (S3-Compatible)** | `@aws-sdk/client-s3`, presigned PUT/GET URLs for logos & proof uploads |
| **Styling & Design System** | **Tailwind CSS + shadcn/ui** | Navy primary (`#1e3a8a`), Amber accent (`#f59e0b`), Radix UI primitives |
| **Edge Protection** | **Next.js 16 Proxy (`proxy.ts`)** | Role-based routing protecting customer portals and admin console |
| **Deployment Target** | **Vercel + Neon** | Zero-cold-start serverless edge deployment |

---

## 👥 Demo Accounts & Role Privileges

The application includes pre-configured demo accounts. Instant 1-click test credentials and demo auto-fill buttons are integrated directly into the sign-in and sign-up pages:

| Role | Email | Password | Access Privileges |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@miximize.com` | `Admin123!` | Access to `/admin`: Operations KPI overview, Quotations pricing responses, Order 8-stage manufacturing tracker, Product CRUD, Live inventory adjustment, AI Knowledge FAQs CRUD, Customer directory, Inquiries, Shipping matrices, CSV exports. |
| **Corporate Customer** | `customer@miximize.com` | `Customer123!` | Access to `/products`, `/basket`, `/quotations`, `/orders`, `/account`: Browse products, customize items with logo uploads, quotation requests, quote acceptance/revisions, simulated payment, live order timeline. |

---

## 📁 Project Directory Structure

```text
miximize/
├── app/
│   ├── (public)/
│   │   ├── page.tsx                     # Landing page with hero, value props, featured items
│   │   ├── products/
│   │   │   ├── page.tsx                 # Products directory (search, category tabs, price slider, tags, sort)
│   │   │   └── [id]/page.tsx            # Product detail, tier pricing matrix, MOQ, customization + "Others" spec
│   │   └── mockups/page.tsx             # Interactive 3D WebGL product mockup preview studio
│   ├── (customer)/
│   │   ├── basket/page.tsx              # Quotation basket with tier calculations and delivery address form
│   │   ├── quotations/
│   │   │   ├── page.tsx                 # Customer quotation requests list
│   │   │   └── [id]/page.tsx            # Quotation detail breakdown (Accept, Decline, Request Revision)
│   │   ├── orders/
│   │   │   ├── page.tsx                 # Customer orders list
│   │   │   └── [id]/page.tsx            # Order detail, 8-stage StatusStepper, simulated payment & invoice
│   │   └── account/page.tsx             # Profile editor, shipping addresses, active orders summary
│   ├── auth/
│   │   ├── sign-in/page.tsx             # Sign in with 1-click demo accounts
│   │   └── sign-up/page.tsx             # B2B customer registration
│   ├── admin/
│   │   └── page.tsx                     # Unified Admin Console with 9 operational tabs & CSV export
│   ├── api/
│   │   ├── admin/export/route.ts        # CSV export endpoint (quotations & orders with event types)
│   │   ├── assistant/route.ts           # Grounded AI Assistant recommendation endpoint
│   │   ├── auth/[...path]/route.ts      # Neon Auth route handler
│   │   └── uploads/presigned/route.ts   # S3 presigned PUT URL generator for Neon Object Storage
│   ├── globals.css                      # Global Tailwind theme variables and utilities
│   └── layout.tsx                       # Root layout with Navbar, Footer, Sonner Toaster, AssistantWidget
├── components/
│   ├── assistant/AssistantWidget.tsx    # Floating grounded AI Assistant widget with instant prompts
│   ├── illustrations/ProductSvg.tsx     # Vector SVG illustrations for all 8 seed products (offline capable)
│   ├── layout/Navbar.tsx                # Sticky navbar with mobile drawer, basket badge, admin badge
│   ├── layout/Footer.tsx                # Footer with company links and newsletter
│   ├── mockups/MockupStudio.tsx         # WebGL 3D preview canvas with dynamic color and logo placement
│   ├── orders/StatusStepper.tsx         # 8-stage manufacturing and logistics status stepper
│   └── ui/                              # shadcn/ui components (buttons, dialogs, tables, selects, cards, etc.)
├── context/
│   └── basket-context.tsx               # Client-side quotation basket state provider
├── lib/
│   ├── actions/
│   │   ├── admin.ts                     # Admin server actions (metrics, quote pricing, stock, FAQs, inquiries)
│   │   ├── orders.ts                    # Order server actions (payments, status progression, inventory decrement)
│   │   ├── products.ts                  # Products query server actions
│   │   ├── quotations.ts                # Quotation submission, accept-to-order transaction, decline, revision
│   │   └── uploads.ts                   # Presigned upload server action
│   ├── assistant/engine.ts              # Grounded NLP parser, scoring engine, and FAQ keyword matcher
│   ├── auth/
│   │   ├── client.ts                    # Neon Auth client
│   │   └── server.ts                    # Neon Auth server sessions, profile provisioning, requireAdmin
│   ├── db/
│   │   ├── index.ts                     # Neon HTTP database client
│   │   ├── schema.ts                    # 16 Drizzle PostgreSQL tables, relations, and indexes
│   │   └── seed.ts                      # Database seed script for products, FAQs, shipping, demo records
│   ├── storage.ts                       # Neon Object Storage helpers (AWS SDK v3 presigned URLs)
│   ├── products.ts                      # Static products list fallback & tier price calculator
│   ├── utils.ts                         # Utility functions: cn, formatPHP, formatDate, formatEventType
│   └── validators/                      # Shared Zod schemas (quotations, orders, products, uploads)
├── legacy/                              # Preserved original vanilla HTML/CSS/JS files for audit
├── proxy.ts                             # Next.js 16 Edge proxy for route protection
├── drizzle.config.ts                    # Drizzle Kit configuration
├── package.json                         # Pinned dependencies
├── tsconfig.json                        # TypeScript configuration
├── MIGRATION_PLAN.md                    # Detailed migration plan, schema, and route mapping
└── .env.example                         # Documented environment variables template
```

---

## ⚡ Getting Started & Local Setup

### 1. Prerequisites
- **Node.js**: v18.18+ or v20+ (tested on Node v24)
- **Git**

### 2. Clone Repository & Install Dependencies
```bash
git clone https://github.com/knet-the-traveller/Miximize.git
cd Miximize
npm install
```

### 3. Environment Configuration
Copy the template environment file to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in your credentials from the **Neon Console** (or use local defaults for offline preview):
```env
DATABASE_URL="postgresql://neondb_owner:password@ep-sample-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
NEON_AUTH_BASE_URL="https://auth.sample-neon-app.neon.tech"
NEON_AUTH_COOKIE_SECRET="your-32-character-secret-key"
ADMIN_EMAILS="admin@miximize.com"
AWS_ACCESS_KEY_ID="your_neon_storage_key"
AWS_SECRET_ACCESS_KEY="your_neon_storage_secret"
AWS_ENDPOINT_URL_S3="https://storage.neon.tech"
AWS_REGION="auto"
NEON_OBJECT_STORAGE_BUCKET="miximize-uploads"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 4. Database Push & Seeding
Push the Drizzle schema to your Neon PostgreSQL database and seed initial products, FAQs, shipping rates, and demo records:
```bash
# Push schema migrations to Neon
npm run db:push

# Seed database with initial catalog, FAQs, shipping rates, and demo orders
npm run db:seed
```

### 5. Launch Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 🚀 Vercel Deployment Guide

Miximize is fully optimized for **Vercel**:

1. **Push to GitHub**: Ensure all commits are pushed to the `main` branch.
2. **Import into Vercel**: Connect your GitHub repository to Vercel.
3. **Configure Environment Variables**:
   In the Vercel project settings, add the following variables matching `.env.example`:
   - `DATABASE_URL` (Direct or pooled Neon PostgreSQL connection)
   - `NEON_AUTH_BASE_URL`
   - `NEON_AUTH_COOKIE_SECRET`
   - `ADMIN_EMAILS`
   - `AWS_ACCESS_KEY_ID`
   - `AWS_SECRET_ACCESS_KEY`
   - `AWS_ENDPOINT_URL_S3`
   - `AWS_REGION`
   - `NEON_OBJECT_STORAGE_BUCKET`
   - `NEXT_PUBLIC_APP_URL` (Set to your Vercel production domain, e.g. `https://miximize.vercel.app`)
4. **Deploy**: Click **Deploy**. Vercel will execute `npm run build` using Next.js 16 and Turbopack.

---

## 🤝 Group Collaboration Guide (5 Teammates)

Because this is a multi-developer group project, the codebase has been cleanly partitioned into decoupled modules so 5 teammates can work simultaneously without merge conflicts:

| Teammate | Focus Area | Key Files & Modules Owned |
|---|---|---|
| **Member 1** | **Database, Auth & Security** | `lib/db/schema.ts`, `lib/db/index.ts`, `lib/auth/server.ts`, `proxy.ts`, `app/auth/` |
| **Member 2** | **Product Catalog & Customization** | `app/(public)/products/`, `components/illustrations/`, `lib/actions/products.ts`, `lib/validators/products.ts` |
| **Member 3** | **Quotation Basket & Customer Flow** | `app/(customer)/basket/`, `app/(customer)/quotations/`, `lib/actions/quotations.ts`, `context/basket-context.tsx` |
| **Member 4** | **Orders, Payments & 3D Mockups** | `app/(customer)/orders/`, `components/orders/StatusStepper.tsx`, `components/mockups/`, `lib/actions/orders.ts` |
| **Member 5** | **Admin Operations & AI Assistant** | `app/admin/page.tsx`, `app/api/admin/export/`, `lib/actions/admin.ts`, `lib/assistant/engine.ts`, `components/assistant/` |

---

## 🎯 Verification & Acceptance Checklist

| Feature / Requirement | Status | Verification Notes |
|---|---|---|
| **Next.js App Router & TypeScript** | **PASS** | Built on Next.js 16.4.6, React 19, strict TypeScript, zero type errors. |
| **Drizzle ORM & Neon PostgreSQL** | **PASS** | 16 normalized relational tables, indexes, cascading foreign keys, seed script. |
| **Neon Auth (Managed Better Auth)** | **PASS** | Session validation, profile auto-provisioning, admin email auto-promotion. |
| **Neon Object Storage (S3-Compatible)** | **PASS** | Presigned PUT (15-min) and GET URLs using AWS SDK v3 with `forcePathStyle: true`. |
| **Tailwind CSS & shadcn/ui** | **PASS** | Cohesive design system, navy/amber branding, accessible Radix components. |
| **All 8 Seed Products** | **PASS** | Umbrella, notebook, tumbler, mug, t-shirt, tote bag, lanyard, pins with price tiers. |
| **"Products" Naming Verified** | **PASS** | Nav links, titles, breadcrumbs, buttons, and AI text use "Products" (never "Catalog"). |
| **Event Type "Others" with Specification** | **PASS** | Required input (3–60 chars), saved as `eventTypeOther`, rendered as `"Others: <spec>"` everywhere. |
| **Strictly Grounded AI Assistant** | **PASS** | Pure rule-based engine matching database products and 14 FAQs; no third-party hallucinations. |
| **End-to-End Customer Flow** | **PASS** | Browse -> customize -> basket -> quote -> accept -> order -> track -> simulated payment. |
| **Comprehensive Admin Dashboard** | **PASS** | 9 operational tabs: Overview, Quotations, Orders, Products, Inventory, FAQs, Customers, Inquiries, Shipping, and CSV exports. |
| **Route Protection with Next.js 16 Proxy** | **PASS** | `proxy.ts` verifies session cookies and redirects unauthorized users away from protected routes. |
| **Build & Compilation** | **PASS** | `npm run build` generates 15 static and dynamic pages with 0 warnings/errors. |

---

## 📄 License
MIT License. Developed for academic and corporate giveaway operations demonstration.
