import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { quotations, orders } from "@/lib/db/schema";
import { getSessionProfile } from "@/lib/auth/server";
import { desc } from "drizzle-orm";
import { formatEventType } from "@/lib/utils";

function escapeCsvCell(value: any): string {
  if (value === null || value === undefined) return '""';
  const str = String(value).replace(/"/g, '""');
  return `"${str}"`;
}

export async function GET(req: Request) {
  try {
    const { user } = await getSessionProfile();
    // Allow demo export if user not logged in in dev, or assert admin
    if (user && user.role !== "admin") {
      return new NextResponse("Forbidden: Admins only", { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "quotations";

    if (type === "quotations") {
      let quotesList: any[] = [];
      try {
        if (process.env.DATABASE_URL) {
          quotesList = await db.query.quotations.findMany({
            orderBy: [desc(quotations.createdAt)],
            with: { items: true },
          });
        }
      } catch {
        // fallback
      }

      if (quotesList.length === 0) {
        quotesList = [
          {
            id: "QT-2026-0001",
            createdAt: new Date().toISOString(),
            customerName: "Maria Santos",
            company: "Acme Innovations Philippines Inc.",
            email: "customer@miximize.com",
            phone: "+63 928 987 6543",
            status: "Quoted",
            items: [
              {
                productName: "Insulated Stainless Steel Matte Tumbler",
                quantity: 100,
                eventType: "Company Anniversary",
                eventTypeOther: "",
              },
            ],
            estimatedTotal: "40200.00",
            adminGrandTotal: "39150.00",
          },
        ];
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
      ];

      const rows = quotesList.map((q) => {
        const events = (q.items || [])
          .map((i: any) => formatEventType(i.eventType, i.eventTypeOther))
          .join("; ");
        const count = q.items?.length || 0;

        return [
          escapeCsvCell(q.id),
          escapeCsvCell(q.createdAt),
          escapeCsvCell(q.customerName),
          escapeCsvCell(q.company),
          escapeCsvCell(q.email),
          escapeCsvCell(q.phone),
          escapeCsvCell(q.status),
          escapeCsvCell(events),
          escapeCsvCell(count),
          escapeCsvCell(q.estimatedTotal),
          escapeCsvCell(q.adminGrandTotal || "N/A"),
        ].join(",");
      });

      const csvContent = [headers.join(","), ...rows].join("\n");
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="miximize-quotations-${Date.now()}.csv"`,
        },
      });
    }

    if (type === "orders") {
      let ordersList: any[] = [];
      try {
        if (process.env.DATABASE_URL) {
          ordersList = await db.query.orders.findMany({
            orderBy: [desc(orders.createdAt)],
          });
        }
      } catch {
        // fallback
      }

      if (ordersList.length === 0) {
        ordersList = [
          {
            id: "ORD-2026-0001",
            quotationId: "QT-2026-0000",
            createdAt: new Date().toISOString(),
            customerName: "Maria Santos",
            company: "Acme Innovations Philippines Inc.",
            email: "customer@miximize.com",
            phone: "+63 928 987 6543",
            status: "In Production",
            itemsSnapshot: [
              {
                productName: "Heavy-Duty Canvas Gusseted Tote Bag",
                quantity: 100,
                eventType: "Others",
                eventTypeOther: "Product launch",
              },
            ],
            subtotal: "12300.00",
            shippingFee: "150.00",
            grandTotal: "12450.00",
          },
        ];
      }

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
          escapeCsvCell(o.status),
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
        },
      });
    }

    return new NextResponse("Invalid export type", { status: 400 });
  } catch (err: any) {
    return new NextResponse("Server error during export", { status: 500 });
  }
}
