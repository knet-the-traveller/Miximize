import {
  pgTable,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  uuid,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const QUOTATION_STATUSES = [
  "Submitted",
  "Under Review",
  "Quoted",
  "Revision Requested",
  "Accepted",
  "Declined",
  "Expired",
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const ORDER_STATUSES = [
  "Pending Payment",
  "Payment Confirmed",
  "In Production",
  "Quality Check",
  "Ready for Shipping",
  "Shipped",
  "Delivered",
  "Cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

// ==========================================
// 1. PROFILES (Linked to Neon Auth User ID)
// ==========================================
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull().unique(), // Neon Auth subject ID
    email: text("email").notNull().unique(),
    role: text("role").notNull().default("customer"), // 'customer' | 'admin'
    fullName: text("full_name").notNull(),
    company: text("company"),
    phone: text("phone"),
    street: text("street"),
    city: text("city"),
    region: text("region"),
    postalCode: text("postal_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index("profiles_user_id_idx").on(table.userId),
    emailIdx: index("profiles_email_idx").on(table.email),
    roleIdx: index("profiles_role_idx").on(table.role),
  })
);

// ==========================================
// 2. CATEGORIES
// ==========================================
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

// ==========================================
// 3. PRODUCTS
// ==========================================
export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(), // e.g. "prod-umbrella"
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
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    categoryIdx: index("products_category_idx").on(table.categoryId),
    activeIdx: index("products_active_idx").on(table.active),
    featuredIdx: index("products_featured_idx").on(table.featured),
  })
);

// ==========================================
// 4. PRODUCT PRICE TIERS
// ==========================================
export const productPriceTiers = pgTable(
  "product_price_tiers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    minQty: integer("min_qty").notNull(),
    discountPercent: integer("discount_percent").notNull().default(0),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    productTierIdx: index("product_tiers_product_id_idx").on(table.productId),
  })
);

// ==========================================
// 5. PRODUCT OPTIONS (Colors, Print Methods, Placements, Sizes)
// ==========================================
export const productOptions = pgTable(
  "product_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: text("product_id")
      .notNull()
      .unique()
      .references(() => products.id, { onDelete: "cascade" }),
    colors: jsonb("colors").notNull(), // Array of { name: string, hex: string }
    printMethods: jsonb("print_methods").notNull(), // Array of string
    placements: jsonb("placements").notNull(), // Array of string
    sizes: jsonb("sizes"), // Array of string or null
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    productOptionsIdx: index("product_options_product_id_idx").on(table.productId),
  })
);

// ==========================================
// 6. PRODUCT TAGS
// ==========================================
export const productTags = pgTable(
  "product_tags",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    tag: text("tag").notNull(),
  },
  (table) => ({
    tagIdx: index("product_tags_tag_idx").on(table.tag),
    productTagIdx: index("product_tags_product_idx").on(table.productId),
  })
);

// ==========================================
// 7. SHIPPING RATES
// ==========================================
export const shippingRates = pgTable("shipping_rates", {
  id: text("id").primaryKey(), // e.g. "reg-mm"
  region: text("region").notNull().unique(),
  rate: numeric("rate", { precision: 10, scale: 2 }).notNull(),
  eta: text("eta").notNull(),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// 8. FAQS
// ==========================================
export const faqs = pgTable(
  "faqs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    category: text("category").notNull(),
    question: text("question").notNull(),
    keywords: jsonb("keywords").notNull().default("[]"),
    answer: text("answer").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    categoryIdx: index("faqs_category_idx").on(table.category),
  })
);

// ==========================================
// 9. INQUIRIES
// ==========================================
export const inquiries = pgTable(
  "inquiries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    customerName: text("customer_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: text("status").notNull().default("Open"), // 'Open' | 'In Progress' | 'Resolved'
    adminReply: text("admin_reply"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index("inquiries_status_idx").on(table.status),
    emailIdx: index("inquiries_email_idx").on(table.email),
  })
);

// ==========================================
// 10. UPLOADS (Neon Object Storage metadata)
// ==========================================
export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id").references(() => profiles.id, { onDelete: "set null" }),
    objectKey: text("object_key").notNull().unique(),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull(),
    contentType: text("content_type").notNull(),
    category: text("category").notNull(), // 'logo' | 'reference' | 'proof_of_payment' | 'mockup'
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    ownerIdx: index("uploads_owner_id_idx").on(table.ownerId),
    objectKeyIdx: index("uploads_object_key_idx").on(table.objectKey),
  })
);

// ==========================================
// 11. QUOTATIONS
// ==========================================
export const quotations = pgTable(
  "quotations",
  {
    id: text("id").primaryKey(), // e.g. "QT-2026-0001"
    customerId: uuid("customer_id").references(() => profiles.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    company: text("company"),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    shippingStreet: text("shipping_street").notNull(),
    shippingCity: text("shipping_city").notNull(),
    shippingRegion: text("shipping_region").notNull(),
    shippingPostalCode: text("shipping_postal_code").notNull(),
    status: text("status").notNull().default("Submitted"),
    estimatedTotal: numeric("estimated_total", { precision: 10, scale: 2 }).notNull(),
    adminSubtotal: numeric("admin_subtotal", { precision: 10, scale: 2 }),
    adminShippingFee: numeric("admin_shipping_fee", { precision: 10, scale: 2 }),
    adminDiscount: numeric("admin_discount", { precision: 10, scale: 2 }).default("0"),
    adminGrandTotal: numeric("admin_grand_total", { precision: 10, scale: 2 }),
    adminNotes: text("admin_notes"),
    revisionNotes: text("revision_notes"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    customerIdx: index("quotations_customer_id_idx").on(table.customerId),
    statusIdx: index("quotations_status_idx").on(table.status),
    emailIdx: index("quotations_email_idx").on(table.email),
  })
);

// ==========================================
// 12. QUOTATION ITEMS
// ==========================================
export const quotationItems = pgTable(
  "quotation_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quotationId: text("quotation_id")
      .notNull()
      .references(() => quotations.id, { onDelete: "cascade" }),
    productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
    productName: text("product_name").notNull(),
    quantity: integer("quantity").notNull(),
    color: text("color").notNull(),
    size: text("size"),
    printMethod: text("print_method").notNull(),
    placement: text("placement").notNull(),
    designNotes: text("design_notes"),
    logoUploadId: uuid("logo_upload_id").references(() => uploads.id, { onDelete: "set null" }),
    referenceUploadId: uuid("reference_upload_id").references(() => uploads.id, { onDelete: "set null" }),
    eventType: text("event_type").notNull(),
    eventTypeOther: text("event_type_other").default(""),
    targetDeliveryDate: text("target_delivery_date"),
    estimatedUnitPrice: numeric("estimated_unit_price", { precision: 10, scale: 2 }).notNull(),
    estimatedSubtotal: numeric("estimated_subtotal", { precision: 10, scale: 2 }).notNull(),
    adminUnitPrice: numeric("admin_unit_price", { precision: 10, scale: 2 }),
    adminSubtotal: numeric("admin_subtotal", { precision: 10, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    quoteIdx: index("quotation_items_quote_id_idx").on(table.quotationId),
  })
);

// ==========================================
// 13. ORDERS
// ==========================================
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(), // e.g. "ORD-2026-0001"
    quotationId: text("quotation_id").notNull(),
    customerId: uuid("customer_id").references(() => profiles.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    company: text("company"),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    shippingStreet: text("shipping_street").notNull(),
    shippingCity: text("shipping_city").notNull(),
    shippingRegion: text("shipping_region").notNull(),
    shippingPostalCode: text("shipping_postal_code").notNull(),
    status: text("status").notNull().default("Pending Payment"),
    stockDeducted: boolean("stock_deducted").notNull().default(false),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    shippingFee: numeric("shipping_fee", { precision: 10, scale: 2 }).notNull(),
    grandTotal: numeric("grand_total", { precision: 10, scale: 2 }).notNull(),
    itemsSnapshot: jsonb("items_snapshot").notNull(), // Complete snapshot of quotation items
    internalNotes: text("internal_notes"),
    estimatedDelivery: text("estimated_delivery"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    customerIdx: index("orders_customer_id_idx").on(table.customerId),
    statusIdx: index("orders_status_idx").on(table.status),
    quotationIdx: index("orders_quotation_id_idx").on(table.quotationId),
  })
);

// ==========================================
// 14. ORDER STATUS HISTORY
// ==========================================
export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("order_history_order_id_idx").on(table.orderId),
  })
);

// ==========================================
// 15. INVOICES
// ==========================================
export const invoices = pgTable(
  "invoices",
  {
    id: text("id").primaryKey(), // e.g. "INV-2026-0001"
    orderId: text("order_id")
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    amountDue: numeric("amount_due", { precision: 10, scale: 2 }).notNull(),
    status: text("status").notNull().default("Unpaid"), // 'Unpaid' | 'Paid' | 'Cancelled'
    dueDate: timestamp("due_date", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("invoices_order_id_idx").on(table.orderId),
  })
);

// ==========================================
// 16. PAYMENTS (Simulated / Admin Confirmed)
// ==========================================
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    method: text("method").notNull(), // 'Bank Transfer (BDO)' | 'Bank Transfer (BPI)' | 'GCash' | 'Cash on Delivery'
    referenceNumber: text("reference_number"),
    proofUploadId: uuid("proof_upload_id").references(() => uploads.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    status: text("status").notNull().default("Pending"), // 'Pending' | 'Confirmed' | 'Rejected'
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: uuid("confirmed_by").references(() => profiles.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("payments_order_id_idx").on(table.orderId),
    statusIdx: index("payments_status_idx").on(table.status),
  })
);

// ==========================================
// DRIZZLE RELATIONS
// ==========================================
export const profilesRelations = relations(profiles, ({ many }) => ({
  quotations: many(quotations),
  orders: many(orders),
  uploads: many(uploads),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
  priceTiers: many(productPriceTiers),
  options: one(productOptions, {
    fields: [products.id],
    references: [productOptions.productId],
  }),
  tags: many(productTags),
}));

export const productPriceTiersRelations = relations(productPriceTiers, ({ one }) => ({
  product: one(products, {
    fields: [productPriceTiers.productId],
    references: [products.id],
  }),
}));

export const productOptionsRelations = relations(productOptions, ({ one }) => ({
  product: one(products, {
    fields: [productOptions.productId],
    references: [products.id],
  }),
}));

export const productTagsRelations = relations(productTags, ({ one }) => ({
  product: one(products, {
    fields: [productTags.productId],
    references: [products.id],
  }),
}));

export const quotationsRelations = relations(quotations, ({ one, many }) => ({
  customer: one(profiles, {
    fields: [quotations.customerId],
    references: [profiles.id],
  }),
  items: many(quotationItems),
}));

export const quotationItemsRelations = relations(quotationItems, ({ one }) => ({
  quotation: one(quotations, {
    fields: [quotationItems.quotationId],
    references: [quotations.id],
  }),
  product: one(products, {
    fields: [quotationItems.productId],
    references: [products.id],
  }),
  logoUpload: one(uploads, {
    fields: [quotationItems.logoUploadId],
    references: [uploads.id],
  }),
  referenceUpload: one(uploads, {
    fields: [quotationItems.referenceUploadId],
    references: [uploads.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(profiles, {
    fields: [orders.customerId],
    references: [profiles.id],
  }),
  history: many(orderStatusHistory),
  invoice: one(invoices, {
    fields: [orders.id],
    references: [invoices.orderId],
  }),
  payments: many(payments),
}));

export const orderStatusHistoryRelations = relations(orderStatusHistory, ({ one }) => ({
  order: one(orders, {
    fields: [orderStatusHistory.orderId],
    references: [orders.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  order: one(orders, {
    fields: [invoices.orderId],
    references: [orders.id],
  }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
  invoice: one(invoices, {
    fields: [payments.invoiceId],
    references: [invoices.id],
  }),
  proofUpload: one(uploads, {
    fields: [payments.proofUploadId],
    references: [uploads.id],
  }),
}));
