import { z } from "zod";

export const EVENT_TYPES = [
  "Company Seminar / Workshop",
  "Corporate Conference / Summit",
  "Company Anniversary / Gala",
  "Employee Onboarding Kit",
  "Year-End / Holiday Giveaway",
  "VIP Client Appreciation",
  "Trade Show / Exhibition Booth",
  "Team Building & Sportsfest",
  "Others",
] as const;

export const productCustomizationSchema = z
  .object({
    productId: z.string().min(1, "Product is required"),
    quantity: z.number().int().min(1, "Quantity must be at least 1"),
    color: z.string().min(1, "Please choose a color"),
    size: z.string().nullable().optional(),
    printMethod: z.string().min(1, "Please select a print method"),
    placement: z.string().min(1, "Please select print placement"),
    designNotes: z.string().max(1000).optional().default(""),
    logoKey: z.string().optional(),
    logoUrl: z.string().optional(),
    referenceKey: z.string().optional(),
    referenceUrl: z.string().optional(),
    eventType: z.string().min(1, "Please select an event type"),
    eventTypeOther: z.string().optional().default(""),
    targetDeliveryDate: z.string().optional().default(""),
  })
  .refine(
    (data) => {
      if (data.eventType.toLowerCase() === "others") {
        const trimmed = (data.eventTypeOther || "").trim();
        return trimmed.length >= 3 && trimmed.length <= 60;
      }
      return true;
    },
    {
      message: "Please specify your event (between 3 and 60 characters).",
      path: ["eventTypeOther"],
    }
  );

export const productFilterSchema = z.object({
  search: z.string().optional().default(""),
  category: z.string().optional().default(""),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  inStockOnly: z.coerce.boolean().optional().default(false),
  tag: z.string().optional().default(""),
  sort: z.enum(["price_asc", "price_desc", "name_asc", "name_desc", "featured"]).optional().default("featured"),
});
