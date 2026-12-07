import { db } from "@/lib/db";
import { categories, products } from "@/lib/db/schema";
import { FALLBACK_PRODUCTS } from "@/lib/products";
import { sql } from "drizzle-orm";

let seedPromise: Promise<void> | null = null;

/**
 * Ensures the categories and products tables contain the base catalog.
 * Idempotent: only inserts rows that are missing. Without this, admin edits
 * (images, colors, stock) to fallback products had no database row to update.
 */
export function ensureCatalogSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed() {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products);
  if (count > 0) return;

  const uniqueCategories = new Map<string, string>();
  for (const p of FALLBACK_PRODUCTS) {
    uniqueCategories.set(p.categorySlug, p.category);
  }

  const categoryRows = Array.from(uniqueCategories.entries()).map(([slug, name]) => ({
    name,
    slug,
  }));

  const insertedCategories = categoryRows.length
    ? await db
        .insert(categories)
        .values(categoryRows)
        .onConflictDoUpdate({
          target: categories.slug,
          set: { name: sql`excluded.name` },
        })
        .returning({ id: categories.id, slug: categories.slug })
    : [];

  const categoryIdBySlug = new Map(insertedCategories.map((row) => [row.slug, row.id]));

  if (FALLBACK_PRODUCTS.length > 0) {
    await db
      .insert(products)
      .values(
        FALLBACK_PRODUCTS.map((p) => ({
          id: p.id,
          categoryId: categoryIdBySlug.get(p.categorySlug) || null,
          name: p.name,
          description: p.description,
          basePrice: String(p.basePrice),
          minQty: p.minQty,
          stock: p.stock,
          active: p.active,
          featured: p.featured,
          leadTimeDays: p.leadTimeDays || "TBD",
          badgeText: p.badgeText || null,
          priceTiers: p.priceTiers,
          options: p.options as any,
          tags: p.tags,
          imageUrls: (p as any).imageUrls || [],
        }))
      )
      .onConflictDoNothing();
  }
}
