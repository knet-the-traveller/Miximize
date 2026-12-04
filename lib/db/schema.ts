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

// ==========================================
// ENUMS & SHARED JSONB TYPES
// ==========================================
export const USER_ROLES = ["customer", "admin", "owner"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const INQUIRY_STATUSES = [
  "Open",
  "Awaiting Clarification",
  "Confirmed",
  "Quoted",
  "Resolved",
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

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
  "Pending Review",
  "Pending Payment",
  "Payment Confirmed",
  "In Production",
  "Quality Check",
  "Ready for Shipping",
  "Shipped",
  "Delivered",
  "Completed",
  "Cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const DOCUMENT_TYPES = ["po", "agreement", "mockup", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "revision_requested",
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export interface ProfileContact {
  name: string;
  role?: string;
  email: string;
  phone?: string;
}

export interface ProductPriceTier {
  minQty: number;
  discountPercent: number;
  unitPrice: number | string;
}

export interface ProductOptions {
  colors: { name: string; hex: string }[];
  printMethods: string[];
  placements: string[];
  sizes: string[] | null;
}

export interface SupplierOffering {
  productId: string;
  leadTimeDays: number;
  unitPrice: number;
  minimumOrder: number;
}

export interface InquiryItem {
  productId?: string;
  productName: string;
  quantity: number;
  notes?: string;
}

export interface ChatAttachment {
  url: string;
  publicId?: string | null;
  uploadId?: string | null;
  fileName?: string | null;
}

export interface QuotationItemRecord {
  id: string;
  productId: string | null;
  productName: string;
  quantity: number;
  color: string;
  size: string | null;
  printMethod: string;
  placement: string;
  designNotes?: string;
  logoUploadId?: string | null;
  referenceUploadId?: string | null;
  referenceImages?: ChatAttachment[];
  eventType: string;
  eventTypeOther?: string;
  targetDeliveryDate?: string | null;
  estimatedUnitPrice: string;
  estimatedSubtotal: string;
  adminUnitPrice?: string | null;
  adminSubtotal?: string | null;
}

export interface QuotationCosting {
  supplierId?: string;
  laborCost: number;
  materialCost: number;
  otherCost: number;
  totalCost: number;
  notes?: string;
}

export interface OrderStatusEntry {
  status: string;
  note: string;
  createdAt: string;
  actorId?: string;
}

export interface PaymentArrangement {
  method: string;
  terms: string;
  revised?: boolean;
  ownerApprovedBy?: string | null;
  ownerApprovedAt?: string | null;
  schedules?: {
    label: string;
    dueDate: string;
    amount: number;
    status: "pending" | "paid";
  }[];
}

export interface DeliveryRecord {
  id: string;
  trackingNumber?: string;
  carrier?: string;
  deliveryDate?: string;
  status: "Scheduled" | "In Transit" | "Delivered";
  items: { productName: string; quantity: number }[];
}

export interface InvoiceItem {
  productId?: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

// ==========================================
// 1. PROFILES (Users, Roles & Contacts)
// ==========================================
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull().unique(),
    email: text("email").notNull().unique(),
    role: text("role").$type<UserRole>().notNull().default("customer"),
    fullName: text("full_name").notNull(),
    company: text("company"),
    phone: text("phone"),
    street: text("street"),
    city: text("city"),
    region: text("region"),
    postalCode: text("postal_code"),
    temporaryAccess: boolean("temporary_access").notNull().default(false),
    accessRevokedAt: timestamp("access_revoked_at", { withTimezone: true }),
    contacts: jsonb("contacts").$type<ProfileContact[]>().notNull().default([]),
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
// 3. PRODUCTS (Includes Tiers, Options & Tags as JSONB)
// ==========================================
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

// ==========================================
// 4. SUPPLIERS (Sourcing & Offerings)
// ==========================================
export const suppliers = pgTable("suppliers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  contactPerson: text("contact_person"),
  email: text("email"),
  phone: text("phone"),
  notes: text("notes"),
  offerings: jsonb("offerings").$type<SupplierOffering[]>().notNull().default([]),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// 5. INQUIRIES (Phase 1-2 Inquiry & Confirmation)
// ==========================================
export const inquiries = pgTable(
  "inquiries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    referenceNo: text("reference_no").unique(),
    customerId: uuid("customer_id").references(() => profiles.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    items: jsonb("items").$type<InquiryItem[]>().notNull().default([]),
    attachmentIds: jsonb("attachment_ids").$type<string[]>().notNull().default([]),
    status: text("status").$type<InquiryStatus>().notNull().default("Open"),
    clarificationNotes: text("clarification_notes"),
    adminReply: text("admin_reply"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index("inquiries_status_idx").on(table.status),
    emailIdx: index("inquiries_email_idx").on(table.email),
    customerIdx: index("inquiries_customer_id_idx").on(table.customerId),
  })
);

// ==========================================
// 6. QUOTATIONS (Versioned Quotes, Items & Costing)
// ==========================================
export const quotations = pgTable(
  "quotations",
  {
    id: text("id").primaryKey(),
    version: integer("version").notNull().default(1),
    parentQuotationId: text("parent_quotation_id"),
    inquiryId: uuid("inquiry_id").references(() => inquiries.id, { onDelete: "set null" }),
    customerId: uuid("customer_id").references(() => profiles.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    company: text("company"),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    shippingStreet: text("shipping_street").notNull(),
    shippingCity: text("shipping_city").notNull(),
    shippingRegion: text("shipping_region").notNull(),
    shippingPostalCode: text("shipping_postal_code").notNull(),
    status: text("status").$type<QuotationStatus>().notNull().default("Submitted"),
    items: jsonb("items").$type<QuotationItemRecord[]>().notNull().default([]),
    costing: jsonb("costing").$type<QuotationCosting | null>(),
    estimatedTotal: numeric("estimated_total", { precision: 10, scale: 2 }).notNull(),
    adminSubtotal: numeric("admin_subtotal", { precision: 10, scale: 2 }),
    adminShippingFee: numeric("admin_shipping_fee", { precision: 10, scale: 2 }),
    adminDiscount: numeric("admin_discount", { precision: 10, scale: 2 }).default("0"),
    adminGrandTotal: numeric("admin_grand_total", { precision: 10, scale: 2 }),
    adminNotes: text("admin_notes"),
    revisionNotes: text("revision_notes"),
    estimatedDelivery: text("estimated_delivery"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    customerIdx: index("quotations_customer_id_idx").on(table.customerId),
    statusIdx: index("quotations_status_idx").on(table.status),
    emailIdx: index("quotations_email_idx").on(table.email),
    parentIdx: index("quotations_parent_id_idx").on(table.parentQuotationId),
  })
);

// ==========================================
// 7. ORDERS (History, Payment Arrangement, Deliveries & Archive)
// ==========================================
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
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
    status: text("status").$type<OrderStatus>().notNull().default("Pending Payment"),
    stockDeducted: boolean("stock_deducted").notNull().default(false),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    shippingFee: numeric("shipping_fee", { precision: 10, scale: 2 }).notNull(),
    grandTotal: numeric("grand_total", { precision: 10, scale: 2 }).notNull(),
    itemsSnapshot: jsonb("items_snapshot").$type<any[]>().notNull(),
    history: jsonb("history").$type<OrderStatusEntry[]>().notNull().default([]),
    paymentArrangement: jsonb("payment_arrangement").$type<PaymentArrangement | null>(),
    deliveries: jsonb("deliveries").$type<DeliveryRecord[]>().notNull().default([]),
    productionAuthorizedBy: uuid("production_authorized_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    productionAuthorizedAt: timestamp("production_authorized_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: uuid("archived_by").references(() => profiles.id, { onDelete: "set null" }),
    archiveReason: text("archive_reason"),
    restoredAt: timestamp("restored_at", { withTimezone: true }),
    restoredBy: uuid("restored_by").references(() => profiles.id, { onDelete: "set null" }),
    internalNotes: text("internal_notes"),
    estimatedDelivery: text("estimated_delivery"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    customerIdx: index("orders_customer_id_idx").on(table.customerId),
    statusIdx: index("orders_status_idx").on(table.status),
    quotationIdx: index("orders_quotation_id_idx").on(table.quotationId),
    archivedIdx: index("orders_archived_at_idx").on(table.archivedAt),
  })
);

// ==========================================
// 8. ORDER DOCUMENTS (POs, Agreements & Mockup Versions)
// ==========================================
export const orderDocuments = pgTable(
  "order_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text("type").$type<DocumentType>().notNull(),
    title: text("title").notNull(),
    version: integer("version").notNull().default(1),
    uploadId: uuid("upload_id").references(() => uploads.id, { onDelete: "set null" }),
    status: text("status").$type<DocumentStatus>().notNull().default("pending"),
    notes: text("notes"),
    uploadedBy: uuid("uploaded_by").references(() => profiles.id, { onDelete: "set null" }),
    reviewedBy: uuid("reviewed_by").references(() => profiles.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("order_documents_order_id_idx").on(table.orderId),
    typeIdx: index("order_documents_type_idx").on(table.type),
  })
);

// ==========================================
// 9. INVOICES (Supports Partial / Multiple Invoices per Order)
// ==========================================
export const invoices = pgTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    amountDue: numeric("amount_due", { precision: 10, scale: 2 }).notNull(),
    status: text("status").notNull().default("Unpaid"),
    items: jsonb("items").$type<InvoiceItem[]>().notNull().default([]),
    dueDate: timestamp("due_date", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("invoices_order_id_idx").on(table.orderId),
  })
);

// ==========================================
// 10. PAYMENTS
// ==========================================
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    invoiceId: text("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    method: text("method").notNull(),
    scheduleLabel: text("schedule_label"),
    referenceNumber: text("reference_number"),
    proofUploadId: uuid("proof_upload_id").references(() => uploads.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    status: text("status").notNull().default("Pending"),
    rejectionReason: text("rejection_reason"),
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
// 11. UPLOADS (Neon Object Storage Metadata)
// ==========================================
export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id").references(() => profiles.id, { onDelete: "set null" }),
    objectKey: text("object_key").notNull().unique(),
    publicId: text("public_id"),
    fileName: text("file_name").notNull(),
    fileSize: integer("file_size").notNull(),
    contentType: text("content_type").notNull(),
    category: text("category").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    ownerIdx: index("uploads_owner_id_idx").on(table.ownerId),
    objectKeyIdx: index("uploads_object_key_idx").on(table.objectKey),
  })
);

// ==========================================
// 12. NOTIFICATIONS & COMMUNICATIONS
// ==========================================
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => profiles.id, { onDelete: "cascade" }),
    orderId: text("order_id").references(() => orders.id, { onDelete: "cascade" }),
    channel: text("channel").notNull().default("in_app"),
    type: text("type").notNull().default("system"),
    title: text("title").notNull(),
    message: text("message").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("notifications_user_id_idx").on(table.userId),
    orderIdx: index("notifications_order_id_idx").on(table.orderId),
  })
);

// ==========================================
// 13. ORDER MESSAGES (Customer ↔ Admin conversation)
// ==========================================
export const orderMessages = pgTable(
  "order_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    senderProfileId: uuid("sender_profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    senderRole: text("sender_role").notNull(),
    body: text("body").notNull().default(""),
    attachments: jsonb("attachments").$type<ChatAttachment[]>().notNull().default([]),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("order_messages_order_id_idx").on(table.orderId),
  })
);

// ==========================================
// 14. QUOTATION MESSAGES (Customer ↔ Admin before order confirmation)
// ==========================================
export const quotationMessages = pgTable(
  "quotation_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    quotationId: text("quotation_id")
      .notNull()
      .references(() => quotations.id, { onDelete: "cascade" }),
    senderProfileId: uuid("sender_profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    senderRole: text("sender_role").notNull(),
    body: text("body").notNull().default(""),
    attachments: jsonb("attachments").$type<ChatAttachment[]>().notNull().default([]),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    quotationIdx: index("quotation_messages_quotation_id_idx").on(table.quotationId),
  })
);

// ==========================================
// 15. BUSINESS METRICS (Persistent summary counters across deletions)
// ==========================================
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

// ==========================================
// 15. AUDIT LOGS (Owner Approvals & Admin Actions)
// ==========================================
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => profiles.id, { onDelete: "set null" }),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    details: jsonb("details").$type<Record<string, any>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    actorIdx: index("audit_logs_actor_id_idx").on(table.actorId),
    entityIdx: index("audit_logs_entity_idx").on(table.entityType, table.entityId),
  })
);

// ==========================================
// 14. FAQS
// ==========================================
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

// ==========================================
// 15. SHIPPING RATES
// ==========================================
export const shippingRates = pgTable("shipping_rates", {
  id: text("id").primaryKey(),
  region: text("region").notNull().unique(),
  rate: numeric("rate", { precision: 10, scale: 2 }).notNull(),
  eta: text("eta").notNull(),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// DRIZZLE RELATIONS
// ==========================================
export const profilesRelations = relations(profiles, ({ many }) => ({
  inquiries: many(inquiries),
  quotations: many(quotations),
  orders: many(orders),
  uploads: many(uploads),
  notifications: many(notifications),
  auditLogs: many(auditLogs),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
}));

export const inquiriesRelations = relations(inquiries, ({ one, many }) => ({
  customer: one(profiles, {
    fields: [inquiries.customerId],
    references: [profiles.id],
  }),
  quotations: many(quotations),
}));

export const quotationsRelations = relations(quotations, ({ one }) => ({
  customer: one(profiles, {
    fields: [quotations.customerId],
    references: [profiles.id],
  }),
  inquiry: one(inquiries, {
    fields: [quotations.inquiryId],
    references: [inquiries.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(profiles, {
    fields: [orders.customerId],
    references: [profiles.id],
  }),
  documents: many(orderDocuments),
  invoices: many(invoices),
  payments: many(payments),
  notifications: many(notifications),
}));

export const orderDocumentsRelations = relations(orderDocuments, ({ one }) => ({
  order: one(orders, {
    fields: [orderDocuments.orderId],
    references: [orders.id],
  }),
  upload: one(uploads, {
    fields: [orderDocuments.uploadId],
    references: [uploads.id],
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

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(profiles, {
    fields: [notifications.userId],
    references: [profiles.id],
  }),
  order: one(orders, {
    fields: [notifications.orderId],
    references: [orders.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(profiles, {
    fields: [auditLogs.actorId],
    references: [profiles.id],
  }),
}));
