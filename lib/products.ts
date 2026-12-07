import { CORE_PRODUCTS } from "./catalog/core-products";
import { CORPORATE_PRODUCTS } from "./catalog/corporate-products";
import { LIFESTYLE_PRODUCTS } from "./catalog/lifestyle-products";

export {
  BRAND_ASSETS,
  PRODUCT_CATEGORIES,
  MAX_ORDER_QUANTITY,
  calculateTierPrice,
} from "./constants/catalog";

export const FALLBACK_PRODUCTS = [
  ...CORE_PRODUCTS,
  ...CORPORATE_PRODUCTS,
  ...LIFESTYLE_PRODUCTS,
];

