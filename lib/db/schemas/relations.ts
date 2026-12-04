import { relations } from "drizzle-orm";
import { categories, products, profiles } from "./catalog";
import {
  inquiries,
  invoices,
  notifications,
  orderDocuments,
  orders,
  payments,
  quotations,
  uploads,
} from "./commerce";

export const profilesRelations = relations(profiles, ({ many }) => ({
  inquiries: many(inquiries),
  quotations: many(quotations),
  orders: many(orders),
  uploads: many(uploads),
  notifications: many(notifications),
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
