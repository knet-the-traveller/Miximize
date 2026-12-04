"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getOrdersAction } from "@/lib/actions/orders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPHP, formatDate } from "@/lib/utils";
import { Boxes, ArrowRight, Clock, Plus } from "lucide-react";

export default function OrdersListPage() {
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const res = await getOrdersAction();
      if (res.success && res.orders) {
        setOrdersList(res.orders);
      }
      setLoading(false);
    }
    load();
  }, []);

  const getOrderStatusBadge = (status: string) => {
    switch (status) {
      case "Pending Payment":
        return <Badge variant="warning">Pending Payment</Badge>;
      case "Payment Confirmed":
        return <Badge variant="info">Payment Confirmed</Badge>;
      case "In Production":
        return <Badge className="bg-neutral-900 text-white">In Production</Badge>;
      case "Quality Check":
        return <Badge className="bg-neutral-900 text-white">Quality Check</Badge>;
      case "Ready for Shipping":
        return <Badge className="bg-accent text-white">Ready for Shipping</Badge>;
      case "Shipped":
        return <Badge className="bg-neutral-900 text-white">Shipped</Badge>;
      case "Delivered":
        return <Badge variant="success">Delivered</Badge>;
      case "Cancelled":
        return <Badge variant="destructive">Cancelled</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/" className="hover:text-primary transition-colors">
          Home
        </Link>
        <span>/</span>
        <span className="text-neutral-900 font-semibold">Orders</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-4 border-b">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight flex items-center gap-2.5">
            <Boxes className="w-7 h-7 text-primary" />
            Order Production Tracker
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Track active production runs, upload payment slips, and view official invoices.
          </p>
        </div>
        <Link href="/products">
          <Button size="sm" className="bg-primary hover:bg-primary/90 text-xs flex items-center gap-1.5 self-start sm:self-auto">
            <Plus className="w-4 h-4" />
            Browse Products
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-neutral-400">Loading your orders...</div>
      ) : ordersList.length > 0 ? (
        <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-neutral-50 text-xs">
                <TableHead className="font-bold">Order Reference</TableHead>
                <TableHead className="font-bold">Quotation ID</TableHead>
                <TableHead className="font-bold">Date Created</TableHead>
                <TableHead className="font-bold">Status</TableHead>
                <TableHead className="font-bold text-right">Grand Total</TableHead>
                <TableHead className="font-bold text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordersList.map((o) => (
                <TableRow key={o.id} className="text-xs hover:bg-neutral-50 transition-colors">
                  <TableCell className="font-mono font-bold text-primary py-4">
                    {o.id}
                  </TableCell>
                  <TableCell className="font-mono text-neutral-500 py-4">
                    {o.quotationId}
                  </TableCell>
                  <TableCell className="text-neutral-500 py-4">
                    {formatDate(o.createdAt)}
                  </TableCell>
                  <TableCell className="py-4">
                    {getOrderStatusBadge(o.status)}
                  </TableCell>
                  <TableCell className="text-right font-extrabold text-neutral-900 py-4">
                    {formatPHP(o.grandTotal)}
                  </TableCell>
                  <TableCell className="text-right py-4">
                    <Link href={`/orders/${o.id}`}>
                      <Button variant="outline" size="sm" className="text-xs h-8">
                        Track Order
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
            <Boxes className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-neutral-900">No active orders found</h2>
            <p className="text-xs text-neutral-500 mt-1">
              When you accept a formal price quotation, your project converts into a tracked factory production order here.
            </p>
          </div>
          <Link href="/quotations">
            <Button variant="outline" className="text-xs font-semibold">
              View Quotations
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
