import "dotenv/config";
import { db } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import { LEGACY_ORDER_STATUS_MAP, type OrderStatus } from "@/lib/db/schemas/types";
import { eq } from "drizzle-orm";

/**
 * One-time backfill script to migrate legacy order.status values
 * to the 10-stage User Journey Map statuses.
 *
 * Usage:
 *   npx tsx scripts/backfill-journey-order-statuses.ts
 */
async function main() {
  const allOrders = await db.select().from(orders);
  let updatedCount = 0;

  for (const order of allOrders) {
    const legacyTarget = LEGACY_ORDER_STATUS_MAP[order.status as string] as OrderStatus | undefined;
    if (!legacyTarget) continue;

    await db
      .update(orders)
      .set({
        status: legacyTarget,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    updatedCount += 1;
    console.log(`Updated order ${order.id}: "${order.status}" -> "${legacyTarget}"`);
  }

  console.log(`Done. Migrated ${updatedCount} order(s) out of ${allOrders.length} total.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
