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

  const categoryIdBySlug = new Map<string, string>();
  for (const [slug, name] of uniqueCategories) {
    const [row] = await db
      .insert(categories)
      .values({ name, slug })
      .onConflictDoUpdate({ target: categories.slug, set: { name } })
      .returning({ id: categories.id });
    categoryIdBySlug.set(slug, row.id);
  }

  for (const p of FALLBACK_PRODUCTS) {
    await db
      .insert(products)
      .values({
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
      })
      .onConflictDoNothing();
  }
}
