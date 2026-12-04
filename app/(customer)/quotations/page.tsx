"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getQuotationsAction } from "@/lib/actions/quotations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPHP, formatDate } from "@/lib/utils";
import { FileText, ArrowRight, Clock, Plus, ExternalLink } from "lucide-react";

export default function QuotationsListPage() {
  const [quotationsList, setQuotationsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const res = await getQuotationsAction();
      if (res.success && res.quotations) {
        setQuotationsList(res.quotations);
      }
      setLoading(false);
    }
    load();
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Quoted":
        return <Badge variant="success">Quoted</Badge>;
      case "Accepted":
        return <Badge className="bg-neutral-900 text-white">Accepted</Badge>;
      case "Submitted":
        return <Badge variant="info">Submitted</Badge>;
      case "Under Review":
        return <Badge variant="warning">Under Review</Badge>;
      case "Revision Requested":
        return <Badge className="bg-white text-neutral-800 border-neutral-900">Revision Requested</Badge>;
      case "Declined":
        return <Badge variant="destructive">Declined</Badge>;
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
        <span className="text-neutral-900 font-semibold">Quotations</span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-4 border-b">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight flex items-center gap-2.5">
            <FileText className="w-7 h-7 text-primary" />
            My Quotations
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 mt-1">
            Track your corporate quote requests, review admin pricing responses, and accept proposals.
          </p>
        </div>
        <Link href="/products">
          <Button size="sm" className="bg-primary hover:bg-primary/90 text-xs flex items-center gap-1.5 self-start sm:self-auto">
            <Plus className="w-4 h-4" />
            New Quote Request
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-neutral-400">Loading your quotations...</div>
      ) : quotationsList.length > 0 ? (
        <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-neutral-50 text-xs">
                <TableHead className="font-bold">Quotation Reference</TableHead>
                <TableHead className="font-bold">Date Created</TableHead>
                <TableHead className="font-bold">Items</TableHead>
                <TableHead className="font-bold">Status</TableHead>
                <TableHead className="font-bold text-right">Quoted / Est. Total</TableHead>
                <TableHead className="font-bold text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quotationsList.map((q) => {
                const total = q.adminGrandTotal || q.estimatedTotal;
                return (
                  <TableRow key={q.id} className="text-xs hover:bg-neutral-50 transition-colors">
                    <TableCell className="font-mono font-bold text-primary py-4">
                      {q.id}
                    </TableCell>
                    <TableCell className="text-neutral-500 py-4">
                      {formatDate(q.createdAt)}
                    </TableCell>
                    <TableCell className="py-4 text-neutral-700 font-medium">
                      {q.items?.length || 1} item(s)
                    </TableCell>
                    <TableCell className="py-4">
                      {getStatusBadge(q.status)}
                    </TableCell>
                    <TableCell className="text-right font-extrabold text-neutral-900 py-4">
                      {formatPHP(total)}
                    </TableCell>
                    <TableCell className="text-right py-4">
                      <Link href={`/quotations/${q.id}`}>
                        <Button variant="outline" size="sm" className="text-xs h-8">
                          View Details
                          <ArrowRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-200 p-16 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
            <FileText className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-neutral-900">No quotation requests yet</h2>
            <p className="text-xs text-neutral-500 mt-1">
              Browse our corporate giveaway products and add items to your basket to request an official pricing quote.
            </p>
          </div>
          <Link href="/products">
            <Button className="bg-primary text-xs font-semibold">
              Browse Products
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
