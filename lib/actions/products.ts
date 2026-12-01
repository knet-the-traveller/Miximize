"use server";

import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { FALLBACK_PRODUCTS, calculateTierPrice } from "@/lib/products";
import { ensureCatalogSeeded } from "@/lib/catalog-seed";

/**
 * Server action to calculate tier price asynchronously.
 */
export async function calculateTierPriceAction(product: any, quantity: number) {
  return calculateTierPrice(product, quantity);
}

/**
 * Fetches products list with filtering, searching, and sorting.
 */
export async function getProductsAction(filters?: {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  tag?: string;
  sort?: string;
}) {
  try {
    if (process.env.DATABASE_URL) {
      await ensureCatalogSeeded();
      const dbProducts = await db.query.products.findMany({
        where: eq(products.active, true),
        with: {
          category: true,
        },
      });

      if (dbProducts.length > 0) {
        let results = dbProducts.map((p) => ({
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
            .map((t) => ({
              minQty: t.minQty,
              discountPercent: t.discountPercent,
              unitPrice: Number(t.unitPrice),
            }))
            .sort((a, b) => a.minQty - b.minQty),
          options: p.options || {
            colors: [],
            printMethods: [],
            placements: [],
            sizes: null,
          },
        }));

        if (filters?.search) {
          const q = filters.search.toLowerCase();
          results = results.filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              p.description.toLowerCase().includes(q) ||
              p.tags.some((t) => t.toLowerCase().includes(q))
          );
        }

        if (filters?.category) {
          const cat = filters.category.toLowerCase();
          results = results.filter(
            (p) => p.category.toLowerCase() === cat || p.categorySlug.toLowerCase() === cat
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
            p.tags.some((t) => t.toLowerCase().includes(tQ))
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
    }
  } catch {
    // fallback
  }

  let results = [...FALLBACK_PRODUCTS];
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    results = results.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  if (filters?.category) {
    const cat = filters.category.toLowerCase();
    results = results.filter(
      (p) => p.category.toLowerCase() === cat || p.categorySlug.toLowerCase() === cat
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
      p.tags.some((t) => t.toLowerCase().includes(tQ))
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
 * Fetches a single product by ID.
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

      if (p) {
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
            .map((t) => ({
              minQty: t.minQty,
              discountPercent: t.discountPercent,
              unitPrice: Number(t.unitPrice),
            }))
            .sort((a, b) => a.minQty - b.minQty),
          options: p.options || {
            colors: [],
            printMethods: [],
            placements: [],
            sizes: null,
          },
        };
      }
    }
  } catch {
    // fallback
  }

  const found = FALLBACK_PRODUCTS.find((p) => p.id === productId);
  return found || null;
}
