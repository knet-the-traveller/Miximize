/**
 * One-time backfill script to synchronize mismatched quotations and orders:
 *
 * 1. Declined quotation -> non-Cancelled order:
 *    Sets order status to "Cancelled" and appends a "Cancelled – quotation declined" timeline entry.
 * 2. Orphaned active order whose linked quotation was previously hard-deleted by the legacy
 *    decline bug (e.g. Cisco MXM-T7NN49):
 *    Sets order status to "Cancelled" and appends a "Cancelled – quotation declined" timeline entry.
 * 3. Reverse mismatch (Cancelled order -> non-Declined quotation):
 *    Updates the linked quotation status to "Declined".
 *
 * Usage:
 *   Dry-run (default, no DB writes):
 *     npx tsx scripts/backfill-declined-quote-orders.ts
 *
 *   Apply changes to all detected mismatches:
 *     npx tsx scripts/backfill-declined-quote-orders.ts --apply
 *
 *   Apply changes to specific order ID(s) only (e.g. start with Cisco):
 *     npx tsx scripts/backfill-declined-quote-orders.ts --apply --only=MXM-T7NN49
 */

import * as dotenv from "dotenv";
import { and, eq, ne } from "drizzle-orm";
import type { OrderStatusEntry } from "../lib/db/schema";

dotenv.config({ path: ".env.local" });
dotenv.config();

const args = process.argv.slice(2);
const applyMode = args.includes("--apply");
const onlyArg = args.find((a) => a.startsWith("--only="));
const onlyIds = onlyArg
  ? new Set(
      onlyArg
        .slice("--only=".length)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  : null;

function prioritySort(a: { id: string }, b: { id: string }) {
  if (a.id === "MXM-T7NN49") return -1;
  if (b.id === "MXM-T7NN49") return 1;
  return a.id.localeCompare(b.id);
}

async function main() {
  const { db, orders, quotations } = await import("../lib/db");
  console.log(
    `\n=== Quotation <-> Order Sync Backfill (${applyMode ? "APPLY MODE" : "DRY RUN — NO CHANGES WRITTEN"}) ===`
  );
  if (onlyIds) {
    console.log(`Filter --only: ${Array.from(onlyIds).join(", ")}`);
  }

  const [allQuotes, allOrders] = await Promise.all([
    db.select().from(quotations),
    db.select().from(orders),
  ]);

  const quoteById = new Map(allQuotes.map((q) => [q.id, q]));

  const declinedQuoteOrders: Array<{
    order: typeof orders.$inferSelect;
    quote: typeof quotations.$inferSelect;
  }> = [];

  const orphanedActiveOrders: Array<{
    order: typeof orders.$inferSelect;
  }> = [];

  const cancelledOrderNonDeclinedQuotes: Array<{
    order: typeof orders.$inferSelect;
    quote: typeof quotations.$inferSelect;
  }> = [];

  for (const order of allOrders) {
    if (onlyIds && !onlyIds.has(order.id.toUpperCase())) continue;

    const linkedQuote = quoteById.get(order.quotationId) || quoteById.get(order.id) || null;

    if (linkedQuote) {
      if (linkedQuote.status === "Declined" && order.status !== "Cancelled") {
        declinedQuoteOrders.push({ order, quote: linkedQuote });
      } else if (order.status === "Cancelled" && linkedQuote.status !== "Declined") {
        cancelledOrderNonDeclinedQuotes.push({ order, quote: linkedQuote });
      }
    } else if (
      order.status !== "Cancelled" &&
      order.status !== "Completion" &&
      order.status !== "Archive"
    ) {
      orphanedActiveOrders.push({ order });
    }
  }

  declinedQuoteOrders.sort((a, b) => prioritySort(a.order, b.order));
  orphanedActiveOrders.sort((a, b) => prioritySort(a.order, b.order));
  cancelledOrderNonDeclinedQuotes.sort((a, b) => prioritySort(a.order, b.order));

  console.log(
    `\n[1] Orders with Declined quotation but non-Cancelled order status: ${declinedQuoteOrders.length}`
  );
  for (const { order, quote } of declinedQuoteOrders) {
    console.log(
      `  - Order ${order.id} (${order.customerName}${order.company ? ` / ${order.company}` : ""}): order="${order.status}" -> "Cancelled" | quote=${quote.id} ("${quote.status}") | history=${(order.history || []).length} -> ${(order.history || []).length + 1}`
    );
  }

  console.log(
    `\n[2] Active orders whose linked quotation was previously hard-deleted (legacy decline/sweep bug): ${orphanedActiveOrders.length}`
  );
  for (const { order } of orphanedActiveOrders) {
    console.log(
      `  - Order ${order.id} (${order.customerName}${order.company ? ` / ${order.company}` : ""}): order="${order.status}" -> "Cancelled" | missing quote=${order.quotationId} | history=${(order.history || []).length} -> ${(order.history || []).length + 1}`
    );
  }

  console.log(
    `\n[3] Reverse mismatch — Cancelled orders whose linked quotation is not Declined: ${cancelledOrderNonDeclinedQuotes.length}`
  );
  for (const { order, quote } of cancelledOrderNonDeclinedQuotes) {
    console.log(
      `  - Quote ${quote.id} (${quote.customerName}${quote.company ? ` / ${quote.company}` : ""}): quote="${quote.status}" -> "Declined" | linked order=${order.id} ("${order.status}")`
    );
  }

  const totalMatches =
    declinedQuoteOrders.length +
    orphanedActiveOrders.length +
    cancelledOrderNonDeclinedQuotes.length;

  if (totalMatches === 0) {
    console.log("\nNo mismatches found. Everything is in sync.");
    return;
  }

  if (!applyMode) {
    console.log(
      `\nDry run complete (${totalMatches} total mismatch(es) found). Re-run with --apply (or --apply --only=MXM-T7NN49) to update the database.`
    );
    return;
  }

  const now = new Date();
  let ordersUpdated = 0;
  let quotesUpdated = 0;

  for (const { order, quote } of declinedQuoteOrders) {
    const noteParts = [
      `Cancelled – quotation declined${quote.declinedBy ? ` by ${quote.declinedBy}` : ""}`,
    ];
    if (quote.declineReason) {
      noteParts.push(`Reason: ${quote.declineReason}`);
    }
    const cancelEntry: OrderStatusEntry = {
      status: "Cancelled",
      note: noteParts.join(". "),
      createdAt: (quote.declinedAt ?? now).toISOString(),
    };
    const nextHistory: OrderStatusEntry[] = [...(order.history || []), cancelEntry];

    const updated = await db
      .update(orders)
      .set({
        status: "Cancelled",
        history: nextHistory,
        updatedAt: now,
      })
      .where(and(eq(orders.id, order.id), ne(orders.status, "Cancelled")))
      .returning({ id: orders.id });

    if (updated.length > 0) {
      ordersUpdated += 1;
      console.log(`  [APPLIED] Cancelled order ${order.id} (linked declined quote ${quote.id})`);
    }
  }

  for (const { order } of orphanedActiveOrders) {
    const cancelEntry: OrderStatusEntry = {
      status: "Cancelled",
      note: "Cancelled – quotation declined (synced via backfill; linked quotation was previously removed).",
      createdAt: now.toISOString(),
    };
    const nextHistory: OrderStatusEntry[] = [...(order.history || []), cancelEntry];

    const updated = await db
      .update(orders)
      .set({
        status: "Cancelled",
        history: nextHistory,
        updatedAt: now,
      })
      .where(and(eq(orders.id, order.id), ne(orders.status, "Cancelled")))
      .returning({ id: orders.id });

    if (updated.length > 0) {
      ordersUpdated += 1;
      console.log(`  [APPLIED] Cancelled orphaned order ${order.id} (missing quote ${order.quotationId})`);
    }
  }

  for (const { order, quote } of cancelledOrderNonDeclinedQuotes) {
    const lastCancelEntry = [...(order.history || [])]
      .reverse()
      .find((h) => h.status === "Cancelled");

    const updated = await db
      .update(quotations)
      .set({
        status: "Declined",
        declinedAt: lastCancelEntry?.createdAt ? new Date(lastCancelEntry.createdAt) : now,
        declinedBy: "System Backfill",
        declineReason: lastCancelEntry?.note || "Linked order was cancelled.",
        updatedAt: now,
      })
      .where(and(eq(quotations.id, quote.id), ne(quotations.status, "Declined")))
      .returning({ id: quotations.id });

    if (updated.length > 0) {
      quotesUpdated += 1;
      console.log(`  [APPLIED] Marked quote ${quote.id} as Declined (linked cancelled order ${order.id})`);
    }
  }

  console.log(
    `\nBackfill complete: ${ordersUpdated} order(s) cancelled, ${quotesUpdated} quotation(s) marked Declined.`
  );
}

main().catch((err) => {
  console.error("Backfill error:", err);
  process.exit(1);
});
