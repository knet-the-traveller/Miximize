export function getEstimatedShippingFee(region: string): number {
  if (region === "Metro Manila") return 150;
  if (region.includes("Luzon")) return 250;
  if (region.includes("Visayas")) return 350;
  return 400;
}
