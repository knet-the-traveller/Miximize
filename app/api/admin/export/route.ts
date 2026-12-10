import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { quotations, orders } from "@/lib/db/schema";
import { getSessionProfile } from "@/lib/auth/server";
import { formatEventType } from "@/lib/utils";
import { getAdminStatusLabel, getQuotationDisplayStatus } from "@/components/admin/types";

function escapeCsvCell(value: any): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  try {
    const { user } = await getSessionProfile();
    if (!user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    if (user.role !== "admin" && user.role !== "owner") {
      return new NextResponse("Forbidden: Admins only", { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "quotations";

    if (type === "quotations") {
      const [quotesList, linkedOrdersList] = process.env.DATABASE_URL
        ? await Promise.all([
            db.query.quotations.findMany({ orderBy: [desc(quotations.createdAt)] }),
            db
              .select({ id: orders.id, quotationId: orders.quotationId, status: orders.status })
              .from(orders),
          ])
        : [[], []];

      const orderByQuoteId = new Map<string, (typeof linkedOrdersList)[number]>();
      for (const o of linkedOrdersList) {
        if (o.quotationId) orderByQuoteId.set(o.quotationId, o);
        if (!orderByQuoteId.has(o.id)) orderByQuoteId.set(o.id, o);
      }

      const headers = [
        "Quotation ID",
        "Created Date",
        "Customer Name",
        "Company",
        "Email",
        "Phone",
        "Status",
        "Event Type(s)",
        "Items Count",
        "Estimated Total (PHP)",
        "Quoted Total (PHP)",
        "Declined At",
        "Declined By",
        "Decline Reason",
      ];

      const rows = quotesList.map((q) => {
        const events = (q.items || [])
          .map((i: any) => formatEventType(i.eventType, i.eventTypeOther))
          .join("; ");
        const count = q.items?.length || 0;
        const displayStatus = getQuotationDisplayStatus(q, orderByQuoteId.get(q.id));

        return [
          escapeCsvCell(q.id),
          escapeCsvCell(q.createdAt),
          escapeCsvCell(q.customerName),
          escapeCsvCell(q.company),
          escapeCsvCell(q.email),
          escapeCsvCell(q.phone),
          escapeCsvCell(displayStatus),
          escapeCsvCell(events),
          escapeCsvCell(count),
          escapeCsvCell(q.estimatedTotal),
          escapeCsvCell(q.adminGrandTotal || "N/A"),
          escapeCsvCell(q.declinedAt || ""),
          escapeCsvCell(q.declinedBy || ""),
          escapeCsvCell(q.declineReason || ""),
        ].join(",");
      });

      const csvContent = [headers.join(","), ...rows].join("\n");
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="miximize-quotations-${Date.now()}.csv"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (type === "orders") {
      const ordersList = process.env.DATABASE_URL
        ? await db.query.orders.findMany({ orderBy: [desc(orders.createdAt)] })
        : [];

      const headers = [
        "Order ID",
        "Quotation ID",
        "Created Date",
        "Customer Name",
        "Company",
        "Email",
        "Phone",
        "Status",
        "Event Type(s)",
        "Subtotal (PHP)",
        "Shipping Fee (PHP)",
        "Grand Total (PHP)",
      ];

      const rows = ordersList.map((o) => {
        const events = (Array.isArray(o.itemsSnapshot) ? o.itemsSnapshot : [])
          .map((i: any) => formatEventType(i.eventType, i.eventTypeOther))
          .join("; ");

        return [
          escapeCsvCell(o.id),
          escapeCsvCell(o.quotationId),
          escapeCsvCell(o.createdAt),
          escapeCsvCell(o.customerName),
          escapeCsvCell(o.company),
          escapeCsvCell(o.email),
          escapeCsvCell(o.phone),
          escapeCsvCell(getAdminStatusLabel(o.status)),
          escapeCsvCell(events),
          escapeCsvCell(o.subtotal),
          escapeCsvCell(o.shippingFee),
          escapeCsvCell(o.grandTotal),
        ].join(",");
      });

      const csvContent = [headers.join(","), ...rows].join("\n");
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="miximize-orders-${Date.now()}.csv"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return new NextResponse("Invalid export type", { status: 400 });
  } catch {
    return new NextResponse("Server error during export", { status: 500 });
  }
}
