"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { MAX_ORDER_QUANTITY } from "@/lib/constants/catalog";

export interface BasketReferenceImage {
  url: string;
  publicId?: string | null;
  uploadId?: string | null;
  fileName?: string | null;
}

export interface BasketItem {
  id: string;
  productId: string;
  productName: string;
  isCustom?: boolean;
  customDescription?: string;
  minQty?: number;
  quantity: number;
  color: string;
  size?: string | null;
  printMethod: string;
  placement: string;
  designNotes?: string;
  logoKey?: string;
  logoUrl?: string;
  referenceKey?: string;
  referenceUrl?: string;
  referenceUrls?: string[];
  /** Company logo (required). */
  logoImage?: BasketReferenceImage;
  /** "existing" = follow the product's existing design; "custom" = customer uploaded references. */
  designPreference?: "existing" | "custom";
  /** Design reference images only (0-3). Empty when designPreference is "existing". */
  referenceImages?: BasketReferenceImage[];
  eventType: string;
  eventTypeOther?: string;
  targetDeliveryDate?: string;
  estimatedUnitPrice: number;
  estimatedSubtotal: number;
}

interface BasketDataContextType {
  items: BasketItem[];
  addItem: (item: Omit<BasketItem, "id">) => void;
  updateItem: (id: string, updates: Omit<BasketItem, "id">) => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearBasket: () => void;
  itemCount: number;
  estimatedTotal: number;
}

interface BasketDrawerContextType {
  isOpen: boolean;
  openBasket: () => void;
  closeBasket: () => void;
  toggleBasket: () => void;
}

interface BasketContextType extends BasketDataContextType, BasketDrawerContextType {}

const BasketDataContext = createContext<BasketDataContextType | undefined>(undefined);
const BasketDrawerContext = createContext<BasketDrawerContextType | undefined>(undefined);

const BASKET_STORAGE_KEY = "miximize_quotation_basket";

/**
 * Items saved before logos and design references were separate stored every upload in
 * `referenceImages`, with the first one acting as the logo. Split them so old baskets
 * still check out: first image becomes the logo, the rest become design references.
 */
function normalizeStoredItem(item: BasketItem): BasketItem {
  if (item.logoImage || item.designPreference) return item;

  const legacy: BasketReferenceImage[] =
    Array.isArray(item.referenceImages) && item.referenceImages.length > 0
      ? item.referenceImages
      : (item.referenceUrls || []).map((url) => ({ url }));
  if (legacy.length === 0) return item;

  const [logo, ...rest] = legacy;
  return {
    ...item,
    logoImage: logo,
    designPreference: rest.length > 0 ? "custom" : "existing",
    referenceImages: rest,
    referenceUrls: rest.map((img) => img.url),
    referenceUrl: rest[0]?.url,
    referenceKey: rest[0]?.url,
  };
}

export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const openBasket = useCallback(() => setIsOpen(true), []);
  const closeBasket = useCallback(() => setIsOpen(false), []);
  const toggleBasket = useCallback(() => setIsOpen((prev) => !prev), []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(BASKET_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setItems((parsed as BasketItem[]).map(normalizeStoredItem));
        }
      }
    } catch {
      // fallback
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (isLoaded) {
      try {
        localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(items));
      } catch {
        // fallback
      }
    }
  }, [items, isLoaded]);

  const addItem = useCallback((item: Omit<BasketItem, "id">) => {
    const clampedQty = Math.min(MAX_ORDER_QUANTITY, Math.max(1, item.quantity));
    const newItem: BasketItem = {
      ...item,
      quantity: clampedQty,
      estimatedSubtotal: item.isCustom ? 0 : Math.round(item.estimatedUnitPrice * clampedQty),
      id: `basket-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    setItems((prev) => [...prev, newItem]);
  }, []);

  const updateItem = useCallback((id: string, updates: Omit<BasketItem, "id">) => {
    const clampedQty = Math.min(MAX_ORDER_QUANTITY, Math.max(1, updates.quantity));
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...updates,
              id,
              quantity: clampedQty,
              estimatedSubtotal: updates.isCustom
                ? 0
                : Math.round(updates.estimatedUnitPrice * clampedQty),
            }
          : item
      )
    );
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const qty = Math.min(MAX_ORDER_QUANTITY, Math.max(0, quantity));
          return {
            ...item,
            quantity: qty,
            estimatedSubtotal: item.isCustom ? 0 : Math.round(item.estimatedUnitPrice * qty),
          };
        }
        return item;
      })
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearBasket = useCallback(() => {
    setItems([]);
  }, []);

  const { itemCount, estimatedTotal } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const item of items) {
      count += item.quantity;
      total += item.estimatedSubtotal;
    }
    return { itemCount: count, estimatedTotal: total };
  }, [items]);

  const dataValue = useMemo<BasketDataContextType>(
    () => ({
      items,
      addItem,
      updateItem,
      updateQuantity,
      removeItem,
      clearBasket,
      itemCount,
      estimatedTotal,
    }),
    [items, addItem, updateItem, updateQuantity, removeItem, clearBasket, itemCount, estimatedTotal]
  );

  const drawerValue = useMemo<BasketDrawerContextType>(
    () => ({
      isOpen,
      openBasket,
      closeBasket,
      toggleBasket,
    }),
    [isOpen, openBasket, closeBasket, toggleBasket]
  );

  return (
    <BasketDataContext.Provider value={dataValue}>
      <BasketDrawerContext.Provider value={drawerValue}>
        {children}
      </BasketDrawerContext.Provider>
    </BasketDataContext.Provider>
  );
}

export function useBasketData(): BasketDataContextType {
  const context = useContext(BasketDataContext);
  if (!context) {
    throw new Error("useBasketData must be used within a BasketProvider");
  }
  return context;
}

export function useBasketDrawer(): BasketDrawerContextType {
  const context = useContext(BasketDrawerContext);
  if (!context) {
    throw new Error("useBasketDrawer must be used within a BasketProvider");
  }
  return context;
}

export function useBasket(): BasketContextType {
  const data = useBasketData();
  const drawer = useBasketDrawer();
  return useMemo(() => ({ ...data, ...drawer }), [data, drawer]);
}
