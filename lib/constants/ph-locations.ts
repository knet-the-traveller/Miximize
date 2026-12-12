import { PH_LOCATIONS, type ShippingRegion } from "./ph-locations-data";

export type { ShippingRegion };

/**
 * The four shipping regions. `value` is what gets stored on orders/quotations and drives
 * the flat shipping fee in lib/shipping.ts, so do not rename the values.
 */
export const SHIPPING_REGIONS: ReadonlyArray<{ value: ShippingRegion; label: string }> = [
  { value: "Metro Manila", label: "Metro Manila" },
  { value: "Luzon (Provincial)", label: "Luzon" },
  { value: "Visayas", label: "Visayas" },
  { value: "Mindanao", label: "Mindanao" },
];

export const METRO_MANILA: ShippingRegion = "Metro Manila";

function isShippingRegion(region: string): region is ShippingRegion {
  return Object.prototype.hasOwnProperty.call(PH_LOCATIONS, region);
}

export function isMetroManila(region: string): boolean {
  return region === METRO_MANILA;
}

/** Provinces for a region. Metro Manila has no province step, so it returns an empty list. */
export function getProvinces(region: string): string[] {
  if (!isShippingRegion(region) || isMetroManila(region)) return [];
  return Object.keys(PH_LOCATIONS[region]);
}

/** Cities/municipalities for a region (and province, except in Metro Manila). */
export function getCities(region: string, province: string): string[] {
  if (!isShippingRegion(region)) return [];
  const byProvince = PH_LOCATIONS[region];
  if (isMetroManila(region)) return byProvince[METRO_MANILA] ?? [];
  if (!Object.prototype.hasOwnProperty.call(byProvince, province)) return [];
  return byProvince[province];
}

/** True only when the city belongs to the given province (or Metro Manila) in the given region. */
export function isValidLocation(region: string, province: string, city: string): boolean {
  if (!isShippingRegion(region)) return false;
  if (!isMetroManila(region) && !getProvinces(region).includes(province)) return false;
  return getCities(region, province).includes(city);
}

/** Value saved in the existing `shipping_city` column: "City, Province" (just "City" in Metro Manila). */
export function formatShippingCity(region: string, province: string, city: string): string {
  return isMetroManila(region) || !province ? city : `${city}, ${province}`;
}
