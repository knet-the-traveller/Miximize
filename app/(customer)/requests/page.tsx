"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  FileText,
  Lock,
  Plus,
  Search,
} from "lucide-react";
import { getOrdersAction, lookupOrderByIdAction } from "@/lib/actions/orders";
import { getQuotationsAction } from "@/lib/actions/quotations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatPHP } from "@/lib/utils";

export default function RequestsPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [quotes, setQuotes] = useState<any[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [orderIdInput, setOrderIdInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<{
    message: string;
    closed?: boolean;
  } | null>(null);

  useEffect(() => {
    async function load() {
      const [orderResult, quoteResult] = await Promise.all([
        getOrdersAction(),
        getQuotationsAction(),
      ]);
      const loadedOrders = orderResult.success ? orderResult.orders || [] : [];
      if (orderResult.success) setOrders(loadedOrders);
      if (quoteResult.success) setQuotes(quoteResult.quotations || []);

      // Check locally remembered order IDs (for guest checkouts) and prune closed ones
      try {
        const stored: string[] = JSON.parse(
          localStorage.getItem("miximize_recent_orders") || "[]"
        );
        if (Array.isArray(stored) && stored.length > 0) {
          const existingIds = new Set(loadedOrders.map((o: any) => o.id));
          const checks = await Promise.all(
            stored
              .filter((id) => !existingIds.has(id))
              .slice(0, 5)
              .map(async (id) => {
                const res = await lookupOrderByIdAction(id);
                return res.success ? id : null;
              })
          );
          const activeRecent = checks.filter((id): id is string => Boolean(id));
          setRecentIds(activeRecent);
          const keptAll = stored.filter(
            (id) => existingIds.has(id) || activeRecent.includes(id)
          );
          localStorage.setItem("miximize_recent_orders", JSON.stringify(keptAll));
        }
      } catch {
        // ignore localStorage errors
      }

      setLoading(false);
    }

    load();
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orderIdInput.trim().toUpperCase();
    if (!trimmed) {
      setLookupError({ message: "Please enter your Order ID (e.g. ORD-2026-0001)." });
      return;
    }

    setLookupLoading(true);
    setLookupError(null);

    try {
      const res = await lookupOrderByIdAction(trimmed);
      if (res.success && res.orderId) {
        router.push(`/orders/${res.orderId}`);
      } else {
        if (res.closed) {
          try {
            const stored: string[] = JSON.parse(
              localStorage.getItem("miximize_recent_orders") || "[]"
            );
            localStorage.setItem(
              "miximize_recent_orders",
              JSON.stringify(stored.filter((id) => id !== trimmed))
            );
          } catch {
            // ignore
          }
          setRecentIds((prev) => prev.filter((id) => id !== trimmed));
        }
        setLookupError({
          message: res.error || "Order not found.",
          closed: Boolean(res.closed),
        });
      }
    } catch {
      setLookupError({ message: "Unable to look up order right now. Please try again." });
    } finally {
      setLookupLoading(false);
    }
  };

  const entries = [
    ...quotes.map((quote) => ({
      ...quote,
      kind: "Quotation",
      href: `/quotations/${quote.id}`,
      amount: quote.adminGrandTotal || quote.estimatedTotal,
    })),
    ...orders.map((order) => ({
      ...order,
      kind: "Order",
      href: `/orders/${order.id}`,
      amount: order.grandTotal,
    })),
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DBD0] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C84B09]">
            Client Portal
          </p>
          <h1 className="mt-1 font-serif text-4xl font-normal tracking-tight text-[#1C1917]">
            My Requests
          </h1>
          <p className="mt-2 text-sm text-[#57534E]">
            Enter your Order ID to view your order details, track progress, and chat with our team.
          </p>
        </div>
        <Link href="/products">
          <Button size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" /> Start a request
          </Button>
        </Link>
      </div>

      {/* Order ID Lookup Box */}
      <section className="border border-[#E2DBD0] bg-white p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Track an Order by Order ID
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Paste the Order ID you received upon confirmation (e.g., <span className="font-mono font-semibold text-slate-700">ORD-2026-0001</span>). Completed orders are automatically closed and removed from customer access.
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              type="text"
              placeholder="Enter Order ID (e.g. ORD-2026-0001)"
              value={orderIdInput}
              onChange={(e) => {
                setOrderIdInput(e.target.value);
                if (lookupError) setLookupError(null);
              }}
              className="pl-9 font-mono text-sm h-10 uppercase"
            />
          </div>
          <Button
            type="submit"
            disabled={lookupLoading}
            className="h-10 px-5 text-xs font-bold gap-1.5"
          >
            {lookupLoading ? "Checking..." : "View Order & Chat"}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        {lookupError && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
              lookupError.closed
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {lookupError.closed ? (
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            )}
            <span>{lookupError.message}</span>
          </div>
        )}

        {recentIds.length > 0 && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Your active orders on this browser:</span>
            {recentIds.map((id) => (
              <Link
                key={id}
                href={`/orders/${id}`}
                className="font-mono font-bold px-2.5 py-1 rounded-md bg-slate-100 hover:bg-primary hover:text-white text-slate-800 transition-colors"
              >
                {id}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Signed-in user's active orders & quotations */}
      {loading ? (
        <p className="py-10 text-center text-sm text-slate-400">
          Loading your active requests…
        </p>
      ) : entries.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Active Account Requests
          </h2>
          {entries.map((entry) => (
            <Link
              key={`${entry.kind}-${entry.id}`}
              href={entry.href}
              className="block rounded-xl border border-slate-200 bg-white p-5 transition hover:border-primary hover:shadow-sm"
            >
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                    entry.kind === "Order"
                      ? "bg-amber-50 text-amber-600"
                      : "bg-blue-50 text-primary"
                  }`}
                >
                  {entry.kind === "Order" ? (
                    <Boxes className="h-5 w-5" />
                  ) : (
                    <FileText className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {entry.id}
                    </span>
                    <Badge variant="outline">{entry.kind}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Created {formatDate(entry.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <Badge>{entry.status}</Badge>
                  <p className="mt-2 text-sm font-bold text-slate-900">
                    {formatPHP(entry.amount)}
                  </p>
                </div>
                <ArrowRight className="hidden h-4 w-4 text-slate-400 sm:block" />
              </div>
            </Link>
          ))}
        </section>
      ) : recentIds.length === 0 ? (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Boxes className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-4 font-bold text-slate-900">No active orders loaded</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter your Order ID above to view your order and chat with our team, or browse products to place a new order.
          </p>
        </div>
      ) : null}
    </main>
  );
}
