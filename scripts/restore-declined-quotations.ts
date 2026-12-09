/**
 * Restores previously hard-deleted quotations (including Cisco MXM-T7NN49) from their
 * surviving records in the `orders` table, inserting them back into `quotations` with
 * status = "Declined" and preserving customer, address, items, totals, and dates.
 *
 * IMPORTANT: Before running with `--apply`, ensure any deployed production/preview instance
 * sharing this Neon database (e.g. miximize.vercel.app on `main`) is updated with the
 * non-deleting sweep fix, or its legacy `sweepExpiredAndDeclinedQuotations()` will delete
 * restored `"Declined"` rows again.
 *
 * Usage:
 *   Dry-run (default, no DB writes):
 *     npx tsx scripts/restore-declined-quotations.ts
 *
 *   Restore all recoverable quotations:
 *     npx tsx scripts/restore-declined-quotations.ts --apply
 *
 *   Restore specific quotation/order ID(s) only:
 *     npx tsx scripts/restore-declined-quotations.ts --apply --only=MXM-T7NN49
 */

import * as dotenv from "dotenv";
import { eq, sql } from "drizzle-orm";
import type { QuotationItemRecord } from "../lib/db/schema";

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

function mapSnapshotToQuotationItems(snapshot: any[]): QuotationItemRecord[] {
  if (!Array.isArray(snapshot)) return [];
  return snapshot.map((item: any, idx: number) => {
    const unitPrice = String(
      item.estimatedUnitPrice ?? item.unitPrice ?? item.adminUnitPrice ?? "0"
    );
    const subtotal = String(
      item.estimatedSubtotal ?? item.subtotal ?? item.adminSubtotal ?? "0"
    );
    return {
      id: item.id || `restored-item-${idx + 1}`,
      productId: item.productId ?? null,
      productName: item.productName || "Custom Package",
      isCustom: Boolean(item.isCustom || item.productId === "custom"),
      customDescription: item.customDescription || undefined,
      quantity: Number(item.quantity || 1),
      color: item.color || "Standard",
      size: item.size ?? null,
      printMethod: item.printMethod || "Standard",
      placement: item.placement || item.printPlacement || "Front",
      designNotes: item.designNotes || undefined,
      logoUploadId: null,
      referenceUploadId: null,
      referenceImages: Array.isArray(item.referenceImages) ? item.referenceImages : [],
      eventType: item.eventType || "Corporate",
      eventTypeOther: item.eventTypeOther || "",
      targetDeliveryDate: item.targetDeliveryDate ?? null,
      estimatedUnitPrice: unitPrice,
      estimatedSubtotal: subtotal,
      adminUnitPrice: item.adminUnitPrice != null ? String(item.adminUnitPrice) : null,
      adminSubtotal: item.adminSubtotal != null ? String(item.adminSubtotal) : null,
    };
  });
}

function prioritySort(a: { id: string }, b: { id: string }) {
  if (a.id === "MXM-T7NN49") return -1;
  if (b.id === "MXM-T7NN49") return 1;
  return a.id.localeCompare(b.id);
}

async function main() {
  const { db, businessMetrics, orders, quotations } = await import("../lib/db");

  console.log(
    `\n=== Restore Deleted Quotations from Orders (${applyMode ? "APPLY MODE" : "DRY RUN — NO CHANGES WRITTEN"}) ===`
  );
  if (onlyIds) {
    console.log(`Filter --only: ${Array.from(onlyIds).join(", ")}`);
  }

  const [allQuotes, allOrders] = await Promise.all([
    db.select({ id: quotations.id }).from(quotations),
    db.select().from(orders),
  ]);

  const existingQuoteIds = new Set(allQuotes.map((q) => q.id));

  const recoverable = allOrders
    .filter((o) => {
      const quoteId = o.quotationId || o.id;
      if (existingQuoteIds.has(quoteId) || existingQuoteIds.has(o.id)) return false;
      if (
        onlyIds &&
        !onlyIds.has(o.id.toUpperCase()) &&
        !onlyIds.has(quoteId.toUpperCase())
      ) {
        return false;
      }
      return true;
    })
    .sort(prioritySort);

  console.log(`\nRecoverable deleted quotations found in \`orders\`: ${recoverable.length}`);
  for (const o of recoverable) {
    const quoteId = o.quotationId || o.id;
    const cancelEntry = [...(o.history || [])]
      .reverse()
      .find((h) => h.status === "Cancelled");
    const declinedAt = cancelEntry?.createdAt || o.updatedAt.toISOString();
    const reason =
      cancelEntry?.note ||
      "Restored from surviving order record (quotation was previously deleted by legacy decline sweep).";
    console.log(
      `  - Quote ${quoteId} (from Order ${o.id}) | ${o.customerName}${o.company ? ` / ${o.company}` : ""} | orderStatus="${o.status}" | total=PHP ${o.grandTotal} | items=${Array.isArray(o.itemsSnapshot) ? o.itemsSnapshot.length : 0} | declinedAt=${declinedAt}`
    );
    console.log(`    reason: ${reason}`);
  }

  if (recoverable.length === 0) {
    console.log("\nNothing to restore.");
    return;
  }

  if (!applyMode) {
    console.log(
      `\nDry run complete (${recoverable.length} quotation(s) recoverable). Deploy the sweep fix to production first, then run with --apply (or --apply --only=MXM-T7NN49).`
    );
    return;
  }

  let restoredCount = 0;
  for (const o of recoverable) {
    const quoteId = o.quotationId || o.id;
    const cancelEntry = [...(o.history || [])]
      .reverse()
      .find((h) => h.status === "Cancelled");
    const declinedAt = cancelEntry?.createdAt ? new Date(cancelEntry.createdAt) : o.updatedAt;
    const declineReason =
      cancelEntry?.note ||
      "Restored from order record (previously removed by legacy decline cleanup).";
    const items = mapSnapshotToQuotationItems(
      Array.isArray(o.itemsSnapshot) ? o.itemsSnapshot : []
    );

    const inserted = await db
      .insert(quotations)
      .values({
        id: quoteId,
        inquiryId: null,
        customerId: o.customerId,
        customerName: o.customerName,
        company: o.company,
        email: o.email,
        phone: o.phone,
        shippingStreet: o.shippingStreet,
        shippingCity: o.shippingCity,
        shippingRegion: o.shippingRegion,
        shippingPostalCode: o.shippingPostalCode,
        status: "Declined",
        items,
        estimatedTotal: o.grandTotal,
        adminSubtotal: o.subtotal,
        adminShippingFee: o.shippingFee,
        adminDiscount: "0",
        adminGrandTotal: o.grandTotal,
        estimatedDelivery: o.estimatedDelivery,
        declinedAt,
        declinedBy: "Restored from Order History",
        declineReason,
        createdAt: o.createdAt,
        updatedAt: declinedAt,
      })
      .onConflictDoNothing()
      .returning({ id: quotations.id });

    if (inserted.length > 0) {
      restoredCount += 1;
      console.log(`  [RESTORED] Quote ${quoteId} (${o.customerName}) as Declined`);
    }
  }

  if (restoredCount > 0) {
    // Decrement historical deleted-declined counter so Overview metrics don't double-count restored rows
    await db
      .update(businessMetrics)
      .set({
        declinedQuotesCount: sql`GREATEST(0, ${businessMetrics.declinedQuotesCount} - ${restoredCount})`,
        updatedAt: new Date(),
      })
      .where(eq(businessMetrics.id, "global"));
  }

  console.log(
    `\nRestore complete: ${restoredCount} quotation(s) restored as "Declined" (business_metrics.declined_quotes_count adjusted by -${restoredCount}).`
  );
}

main().catch((err) => {
  console.error("Restore error:", err);
  process.exit(1);
});
