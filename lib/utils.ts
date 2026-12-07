import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const PHP_FORMATTER = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const DATE_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

/**
 * Formats a number to Philippine Peso (PHP) currency string.
 */
export function formatPHP(amount: number | string | null | undefined): string {
  const num = typeof amount === "string" ? parseFloat(amount) : Number(amount) || 0;
  return PHP_FORMATTER.format(num);
}

/**
 * Formats an ISO date string or Date object into a readable date string.
 */
export function formatDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "N/A";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(date.getTime())) return "N/A";
  return DATE_FORMATTER.format(date);
}

/**
 * Formats an event type and its 'Others' custom specification.
 */
export function formatEventType(
  eventType: string | null | undefined,
  eventTypeOther?: string | null | undefined
): string {
  if (!eventType) return "Corporate Event";
  if (eventType.toLowerCase() === "others") {
    return eventTypeOther ? `Others: ${eventTypeOther}` : "Others";
  }
  return eventType;
}
