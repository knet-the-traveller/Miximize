"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { categories, products } from "@/lib/db/schema";
import { eq, inArray } from "drizzle-orm";
import { FALLBACK_PRODUCTS } from "@/lib/products";
import { ensureCatalogSeeded } from "@/lib/catalog-seed";
import { requireAdmin } from "@/lib/auth/server";

interface ProductFilters {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  tag?: string;
  sort?: string;
}

function mapDbProduct(p: any) {
  return {
    id: p.id,
    name: p.name,
    category: p.category?.name || "General",
    categorySlug: p.category?.slug || "",
    description: p.description,
    basePrice: Number(p.basePrice),
    minQty: p.minQty,
    stock: p.stock,
    active: p.active,
    featured: p.featured,
    leadTimeDays: p.leadTimeDays,
    badgeText: p.badgeText,
    imageUrls: Array.isArray(p.imageUrls) ? p.imageUrls : [],
    tags: Array.isArray(p.tags) ? p.tags : [],
    priceTiers: (Array.isArray(p.priceTiers) ? p.priceTiers : [])
      .map((t: any) => ({
        minQty: t.minQty,
        discountPercent: t.discountPercent,
        unitPrice: Number(t.unitPrice),
      }))
      .sort((a: any, b: any) => a.minQty - b.minQty),
    options: p.options || {
      colors: [],
      printMethods: [],
      placements: [],
      sizes: null,
    },
  };
}

function applyProductFiltersAndSort<T extends Record<string, any>>(
  source: T[],
  filters?: ProductFilters
): T[] {
  let results = [...source];

  if (filters?.search) {
    const q = filters.search.toLowerCase();
    results = results.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.tags || []).some((t: string) => t.toLowerCase().includes(q))
    );
  }

  if (filters?.category) {
    const cat = filters.category.toLowerCase();
    results = results.filter(
      (p) =>
        p.category.toLowerCase() === cat ||
        (p.categorySlug || "").toLowerCase() === cat
    );
  }

  if (filters?.minPrice !== undefined) {
    results = results.filter((p) => p.basePrice >= (filters.minPrice || 0));
  }

  if (filters?.maxPrice !== undefined) {
    results = results.filter((p) => p.basePrice <= (filters.maxPrice || Infinity));
  }

  if (filters?.inStockOnly) {
    results = results.filter((p) => p.stock > 0);
  }

  if (filters?.tag) {
    const tQ = filters.tag.toLowerCase();
    results = results.filter((p) =>
      (p.tags || []).some((t: string) => t.toLowerCase().includes(tQ))
    );
  }

  switch (filters?.sort) {
    case "price_asc":
      results.sort((a, b) => a.basePrice - b.basePrice);
      break;
    case "price_desc":
      results.sort((a, b) => b.basePrice - a.basePrice);
      break;
    case "name_asc":
      results.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case "name_desc":
      results.sort((a, b) => b.name.localeCompare(a.name));
      break;
    default:
      results.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
  }

  return results;
}

/**
 * Fetches products list with filtering, searching, and sorting.
 */
export async function getProductsAction(filters?: ProductFilters) {
  try {
    if (process.env.DATABASE_URL) {
      await ensureCatalogSeeded();
      const dbProducts = await db.query.products.findMany({
        where: eq(products.active, true),
        with: {
          category: true,
        },
      });

      return applyProductFiltersAndSort(dbProducts.map(mapDbProduct), filters);
    }
  } catch {
    // fallback
  }

  return applyProductFiltersAndSort(FALLBACK_PRODUCTS, filters);
}

/**
 * Fetches a single active product by ID.
 */
export async function getProductByIdAction(productId: string) {
  try {
    if (process.env.DATABASE_URL) {
      await ensureCatalogSeeded();
      const p = await db.query.products.findFirst({
        where: eq(products.id, productId),
        with: {
          category: true,
        },
      });

      if (!p || !p.active) {
        return null;
      }

      return mapDbProduct(p);
    }
  } catch {
    // fallback
  }

  const found = FALLBACK_PRODUCTS.find((p) => p.id === productId);
  return found || null;
}

/**
 * Checks which catalog product IDs are no longer available (soft-deleted or missing).
 * Used by customer basket and in-progress request forms.
 */
export async function getUnavailableProductIdsAction(productIds: string[]) {
  const cleanIds = Array.from(
    new Set(
      (Array.isArray(productIds) ? productIds : [])
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0 && id !== "custom")
    )
  );

  if (cleanIds.length === 0) {
    return { unavailableIds: [] as string[] };
  }

  try {
    if (process.env.DATABASE_URL) {
      await ensureCatalogSeeded();
      const rows = await db
        .select({ id: products.id, active: products.active })
        .from(products)
        .where(inArray(products.id, cleanIds));

      const activeById = new Map(rows.map((row) => [row.id, row.active]));
      const unavailableIds = cleanIds.filter((id) => activeById.get(id) !== true);
      return { unavailableIds };
    }
  } catch {
    // fallback
  }

  const fallbackIds = new Set(FALLBACK_PRODUCTS.map((p) => p.id));
  return {
    unavailableIds: cleanIds.filter((id) => !fallbackIds.has(id)),
  };
}

/**
 * Admin creates or updates a catalog product.
 */
export async function saveProductAction(productData: any) {
  try {
    await requireAdmin();
    await ensureCatalogSeeded();

    const colors = Array.isArray(productData.colors)
      ? productData.colors.filter((c: any) => c?.name && c?.hex)
      : [];
    const imageUrls = Array.isArray(productData.imageUrls)
      ? productData.imageUrls.filter((u: any) => typeof u === "string" && u.trim().length > 0)
      : [];

    let resolvedCategoryId: string | null = null;
    if (productData.categoryId) {
      const cat = await db.query.categories.findFirst({
        where: eq(categories.slug, String(productData.categoryId).toLowerCase()),
      });
      resolvedCategoryId = cat?.id || null;
    }

    if (productData.id) {
      const existing = await db.query.products.findFirst({
        where: eq(products.id, productData.id),
      });

      const mergedOptions = {
        colors,
        printMethods: existing?.options?.printMethods?.length
          ? existing.options.printMethods
          : ["Silkscreen Print", "Laser Engraving", "Heat Transfer"],
        placements: existing?.options?.placements?.length
          ? existing.options.placements
          : ["Front Center", "Side", "Back"],
        sizes: existing?.options?.sizes ?? null,
      };

      const [updated] = await db
        .update(products)
        .set({
          name: productData.name,
          ...(resolvedCategoryId ? { categoryId: resolvedCategoryId } : {}),
          basePrice: String(productData.basePrice),
          minQty: productData.minQty,
          stock: productData.stock,
          description: productData.description,
          options: mergedOptions,
          imageUrls,
          updatedAt: new Date(),
        })
        .where(eq(products.id, productData.id))
        .returning();

      return { success: true, product: updated };
    }

    const prodId = `prod-${Date.now()}`;
    const [created] = await db
      .insert(products)
      .values({
        id: prodId,
        categoryId: resolvedCategoryId,
        name: productData.name,
        basePrice: String(productData.basePrice),
        minQty: productData.minQty || 25,
        stock: productData.stock || 100,
        leadTimeDays: "TBD",
        description: productData.description || "",
        imageUrls,
        options: {
          colors: colors.length > 0 ? colors : [{ name: "Default", hex: "#1e3a8a" }],
          printMethods: ["Silkscreen Print", "Laser Engraving", "Heat Transfer"],
          placements: ["Front Center", "Side", "Back"],
          sizes: null,
        },
      })
      .returning();

    return { success: true, product: created };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save product" };
  }
}

/**
 * Admin soft-deletes a catalog product (sets active = false) so it disappears
 * from the admin list and customer-facing catalog while preserving existing
 * quotations, orders, invoices, and preventing seed resurrection.
 */
export async function deleteProductAction(productId: string) {
  try {
    await requireAdmin();

    const trimmedId = typeof productId === "string" ? productId.trim() : "";
    if (!trimmedId || trimmedId.length > 128 || !/^[a-zA-Z0-9._-]+$/.test(trimmedId)) {
      return { success: false, error: "Invalid product ID." };
    }

    await ensureCatalogSeeded();

    const existing = await db.query.products.findFirst({
      where: eq(products.id, trimmedId),
    });

    if (!existing || !existing.active) {
      return {
        success: true,
        alreadyDeleted: true,
        productId: trimmedId,
        message: "This product was already deleted.",
      };
    }

    await db
      .update(products)
      .set({
        active: false,
        featured: false,
        updatedAt: new Date(),
      })
      .where(eq(products.id, trimmedId));

    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath(`/products/${trimmedId}`);

    return {
      success: true,
      alreadyDeleted: false,
      productId: trimmedId,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to delete product." };
  }
}
