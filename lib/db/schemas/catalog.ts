import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { ProductOptions, ProductPriceTier, UserRole } from "./types";

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull().unique(),
    email: text("email").notNull().unique(),
    role: text("role").$type<UserRole>().notNull().default("customer"),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    temporaryAccess: boolean("temporary_access").notNull().default(false),
    accessRevokedAt: timestamp("access_revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index("profiles_user_id_idx").on(table.userId),
    emailIdx: index("profiles_email_idx").on(table.email),
    roleIdx: index("profiles_role_idx").on(table.role),
  })
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull().unique(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    slugIdx: index("categories_slug_idx").on(table.slug),
  })
);

export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description").notNull(),
    basePrice: numeric("base_price", { precision: 10, scale: 2 }).notNull(),
    minQty: integer("min_qty").notNull(),
    stock: integer("stock").notNull().default(0),
    active: boolean("active").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    leadTimeDays: text("lead_time_days").notNull(),
    badgeText: text("badge_text"),
    imageUrls: jsonb("image_urls").$type<string[]>().notNull().default([]),
    priceTiers: jsonb("price_tiers").$type<ProductPriceTier[]>().notNull().default([]),
    options: jsonb("options")
      .$type<ProductOptions>()
      .notNull()
      .default({ colors: [], printMethods: [], placements: [], sizes: null }),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    categoryIdx: index("products_category_idx").on(table.categoryId),
    activeIdx: index("products_active_idx").on(table.active),
    featuredIdx: index("products_featured_idx").on(table.featured),
  })
);

export const businessMetrics = pgTable("business_metrics", {
  id: text("id").primaryKey().default("global"),
  completedOrdersCount: integer("completed_orders_count").notNull().default(0),
  totalCompletedRevenue: numeric("total_completed_revenue", { precision: 12, scale: 2 })
    .notNull()
    .default("0.00"),
  cancelledOrdersCount: integer("cancelled_orders_count").notNull().default(0),
  declinedQuotesCount: integer("declined_quotes_count").notNull().default(0),
  expiredQuotesCount: integer("expired_quotes_count").notNull().default(0),
  lastQuotationSeq: integer("last_quotation_seq").notNull().default(0),
  lastQuotationYear: integer("last_quotation_year").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const faqs = pgTable(
  "faqs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    category: text("category").notNull(),
    question: text("question").notNull(),
    keywords: jsonb("keywords").$type<string[]>().notNull().default([]),
    answer: text("answer").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    categoryIdx: index("faqs_category_idx").on(table.category),
  })
);
