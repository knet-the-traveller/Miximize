import { sql } from "drizzle-orm";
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
import { profiles } from "./catalog";
import type {
  ChatAttachment,
  DocumentStatus,
  DocumentType,
  InquiryItem,
  InquiryStatus,
  InvoiceItem,
  OrderCustomerReview,
  OrderStatus,
  OrderStatusEntry,
  PaymentArrangement,
  QuotationHistoryEntry,
  QuotationItemRecord,
  QuotationStatus,
} from "./types";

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
    adminReply: text("admin_reply"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index("inquiries_status_idx").on(table.status),
    emailIdx: index("inquiries_email_idx").on(table.email),
    customerIdx: index("inquiries_customer_id_idx").on(table.customerId),
    createdAtIdx: index("inquiries_created_at_idx").on(table.createdAt),
  })
);

export const quotations = pgTable(
  "quotations",
  {
    id: text("id").primaryKey(),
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
    estimatedTotal: numeric("estimated_total", { precision: 10, scale: 2 }).notNull(),
    adminSubtotal: numeric("admin_subtotal", { precision: 10, scale: 2 }),
    adminShippingFee: numeric("admin_shipping_fee", { precision: 10, scale: 2 }),
    adminDiscount: numeric("admin_discount", { precision: 10, scale: 2 }).default("0"),
    adminGrandTotal: numeric("admin_grand_total", { precision: 10, scale: 2 }),
    adminNotes: text("admin_notes"),
    revisionNotes: text("revision_notes"),
    history: jsonb("history").$type<QuotationHistoryEntry[]>().notNull().default([]),
    estimatedDelivery: text("estimated_delivery"),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    declinedBy: text("declined_by"),
    declineReason: text("decline_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    customerIdx: index("quotations_customer_id_idx").on(table.customerId),
    statusIdx: index("quotations_status_idx").on(table.status),
    emailIdx: index("quotations_email_idx").on(table.email),
    statusValidUntilIdx: index("quotations_status_valid_until_idx").on(
      table.status,
      table.validUntil
    ),
    createdAtIdx: index("quotations_created_at_idx").on(table.createdAt),
    updatedAtIdx: index("quotations_updated_at_idx").on(table.updatedAt),
  })
);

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
    status: text("status").$type<OrderStatus>().notNull().default("Agreement and Purchase Order"),
    stockDeducted: boolean("stock_deducted").notNull().default(false),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    shippingFee: numeric("shipping_fee", { precision: 10, scale: 2 }).notNull(),
    grandTotal: numeric("grand_total", { precision: 10, scale: 2 }).notNull(),
    itemsSnapshot: jsonb("items_snapshot").$type<any[]>().notNull(),
    history: jsonb("history").$type<OrderStatusEntry[]>().notNull().default([]),
    paymentArrangement: jsonb("payment_arrangement").$type<PaymentArrangement | null>(),
    productionAuthorizedBy: uuid("production_authorized_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    productionAuthorizedAt: timestamp("production_authorized_at", { withTimezone: true }),
    estimatedDelivery: text("estimated_delivery"),
    customerReview: jsonb("customer_review").$type<OrderCustomerReview | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    customerIdx: index("orders_customer_id_idx").on(table.customerId),
    statusIdx: index("orders_status_idx").on(table.status),
    quotationIdx: index("orders_quotation_id_idx").on(table.quotationId),
    emailIdx: index("orders_email_idx").on(table.email),
    createdAtIdx: index("orders_created_at_idx").on(table.createdAt),
    updatedAtIdx: index("orders_updated_at_idx").on(table.updatedAt),
    publicReviewsIdx: index("orders_public_reviews_idx")
      .on(table.updatedAt)
      .where(sql`${table.customerReview} IS NOT NULL AND ${table.status} <> 'Cancelled'`),
  })
);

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
  })
);

export const orderDocuments = pgTable(
  "order_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text("type").$type<DocumentType>().notNull(),
    title: text("title").notNull(),
    uploadId: uuid("upload_id").references(() => uploads.id, { onDelete: "set null" }),
    status: text("status").$type<DocumentStatus>().notNull().default("pending"),
    uploadedBy: uuid("uploaded_by").references(() => profiles.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("order_documents_order_id_idx").on(table.orderId),
    typeIdx: index("order_documents_type_idx").on(table.type),
  })
);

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
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orderIdx: index("invoices_order_id_idx").on(table.orderId),
  })
);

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
    orderStatusIdx: index("payments_order_id_status_idx").on(table.orderId, table.status),
  })
);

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
    orderCreatedIdx: index("order_messages_order_id_created_at_idx").on(
      table.orderId,
      table.createdAt
    ),
  })
);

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
    quotationCreatedIdx: index("quotation_messages_quotation_id_created_at_idx").on(
      table.quotationId,
      table.createdAt
    ),
  })
);
