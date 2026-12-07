"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { MAX_ORDER_QUANTITY } from "@/lib/products";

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
  referenceImages?: BasketReferenceImage[];
  eventType: string;
  eventTypeOther?: string;
  targetDeliveryDate?: string;
  estimatedUnitPrice: number;
  estimatedSubtotal: number;
}

interface BasketContextType {
  items: BasketItem[];
  addItem: (item: Omit<BasketItem, "id">) => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearBasket: () => void;
  itemCount: number;
  estimatedTotal: number;
  isOpen: boolean;
  openBasket: () => void;
  closeBasket: () => void;
  toggleBasket: () => void;
}

const BasketContext = createContext<BasketContextType | undefined>(undefined);

const BASKET_STORAGE_KEY = "miximize_quotation_basket";

export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const openBasket = () => setIsOpen(true);
  const closeBasket = () => setIsOpen(false);
  const toggleBasket = () => setIsOpen((prev) => !prev);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(BASKET_STORAGE_KEY);
      if (stored) {
        setItems(JSON.parse(stored));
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

  const addItem = (item: Omit<BasketItem, "id">) => {
    const clampedQty = Math.min(MAX_ORDER_QUANTITY, Math.max(1, item.quantity));
    const newItem: BasketItem = {
      ...item,
      quantity: clampedQty,
      estimatedSubtotal: item.isCustom ? 0 : Math.round(item.estimatedUnitPrice * clampedQty),
      id: `basket-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    setItems((prev) => [...prev, newItem]);
  };

  const updateQuantity = (id: string, quantity: number) => {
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
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearBasket = () => {
    setItems([]);
  };

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const estimatedTotal = items.reduce((sum, item) => sum + item.estimatedSubtotal, 0);

  return (
    <BasketContext.Provider
      value={{
        items,
        addItem,
        updateQuantity,
        removeItem,
        clearBasket,
        itemCount,
        estimatedTotal,
        isOpen,
        openBasket,
        closeBasket,
        toggleBasket,
      }}
    >
      {children}
    </BasketContext.Provider>
  );
}

export function useBasket() {
  const context = useContext(BasketContext);
  if (!context) {
    throw new Error("useBasket must be used within a BasketProvider");
  }
  return context;
}
