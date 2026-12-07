"use client";

import React from "react";
import { MapPin, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatEventType, formatPHP } from "@/lib/utils";

interface OrderBillingCardProps {
  order: any;
  items: any[];
  confirmedPaidNum: number;
  remainingBalance: number;
  canSubmitPayment: boolean;
  isCodOrder: boolean;
}

export function OrderBillingCard({
  order,
  items,
  confirmedPaidNum,
  remainingBalance,
  canSubmitPayment,
  isCodOrder,
}: OrderBillingCardProps) {
  return (
    <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200 p-4 sm:p-7 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b">
        <div className="min-w-0">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
            Official Billing
          </span>
          <h2 className="font-mono font-bold text-neutral-900 text-sm sm:text-base break-all">
            {order.invoice?.id || `INV-${order.id}`}
          </h2>
        </div>
        <Badge
          variant={order.invoice?.status === "Paid" ? "success" : "warning"}
          className="text-xs font-bold"
        >
          {order.invoice?.status || "Unpaid"}
        </Badge>
      </div>

      {/* Order Items Table */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
          Ordered Products
        </h3>
        <div className="rounded-lg border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-neutral-50 text-[11px]">
                <TableHead className="font-bold">Item</TableHead>
                <TableHead className="font-bold text-center">Qty</TableHead>
                <TableHead className="font-bold text-right">Unit Price</TableHead>
                <TableHead className="font-bold text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item: any, idx: number) => (
                <TableRow key={idx} className="text-xs">
                  <TableCell className="py-3">
                    <span className="font-semibold text-neutral-900 block">{item.productName}</span>
                    <span className="text-[11px] text-neutral-500">
                      {item.color} • {formatEventType(item.eventType, item.eventTypeOther)}
                    </span>
                  </TableCell>
                  <TableCell className="py-3 text-center font-bold">{item.quantity}</TableCell>
                  <TableCell className="py-3 text-right">
                    {Number(item.unitPrice || 0) > 0 ? formatPHP(item.unitPrice) : "TBD"}
                  </TableCell>
                  <TableCell className="py-3 text-right font-bold text-neutral-900">
                    {Number(item.subtotal || 0) > 0 ? formatPHP(item.subtotal) : "TBD"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Totals */}
      <div className="space-y-1.5 text-xs border-t pt-4">
        <div className="flex justify-between text-neutral-600">
          <span>Subtotal:</span>
          <span className="font-semibold text-neutral-900">{formatPHP(order.subtotal)}</span>
        </div>
        <div className="flex justify-between text-neutral-600">
          <span>Shipping Fee ({order.shippingRegion}):</span>
          <span className="font-semibold text-neutral-900">{formatPHP(order.shippingFee)}</span>
        </div>
        <div className="flex justify-between text-base font-extrabold text-neutral-900 pt-2 border-t">
          <span>Grand Total:</span>
          <span className="text-primary font-black">{formatPHP(order.grandTotal)}</span>
        </div>
        {confirmedPaidNum > 0 && (
          <>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Verified Paid:</span>
              <span>-{formatPHP(confirmedPaidNum)}</span>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-1 border-t border-dashed">
              <span>Remaining Balance:</span>
              <span className={remainingBalance > 0 ? "text-accent" : "text-emerald-700"}>
                {formatPHP(remainingBalance)}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Static Payment Instructions (Unlocked once approved) */}
      {canSubmitPayment &&
        (isCodOrder ? (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs space-y-1.5">
            <div className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
              Cash on Delivery (COD) — {formatPHP(remainingBalance)} Due Upon Delivery
            </div>
            <p className="text-[11px] text-neutral-600 leading-relaxed">
              Please prepare{" "}
              <strong className="text-neutral-900">{formatPHP(remainingBalance)}</strong> in cash
              for our courier/rider when your items arrive. Prefer to pay online instead? Click{" "}
              <strong>Submit Payment Proof</strong> above to pay via GCash or BPI QR.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs space-y-3">
            <div className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
              Scan to Pay (GCash or BPI)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white border border-neutral-200 p-3 rounded-lg flex flex-col items-center text-center space-y-1.5">
                <span className="font-bold text-neutral-900 text-xs">GCash — Miximize</span>
                <img
                  src="/images/qr-gcash.jpg"
                  alt="Miximize GCash QR Code"
                  className="w-36 h-auto rounded border border-neutral-100 object-contain"
                />
              </div>
              <div className="bg-white border border-neutral-200 p-3 rounded-lg flex flex-col items-center text-center space-y-1.5">
                <span className="font-bold text-neutral-900 text-xs">BPI — Miximize</span>
                <img
                  src="/images/qr-bpi.jpg"
                  alt="Miximize BPI QR Code"
                  className="w-36 h-auto rounded border border-neutral-100 object-contain"
                />
              </div>
            </div>
            <p className="text-[11px] text-neutral-500">
              Use <strong className="font-mono text-neutral-800">{order.id}</strong> as your
              transfer note, then click <strong>Submit Payment Proof</strong> above.
            </p>
          </div>
        ))}

      {/* Customer & Shipping Details */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t text-xs">
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1">
            <User className="w-3 h-3" /> Customer Details
          </span>
          <p className="font-bold text-neutral-900">{order.customerName}</p>
          {order.company && <p className="text-neutral-600">{order.company}</p>}
          <p className="text-neutral-600 break-all">{order.email}</p>
          <p className="text-neutral-600">{order.phone}</p>
        </div>
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1">
            <MapPin className="w-3 h-3" /> Delivery Address
          </span>
          <p className="text-neutral-700">{order.shippingStreet}</p>
          <p className="text-neutral-600">
            {order.shippingCity}, {order.shippingRegion} {order.shippingPostalCode}
          </p>
        </div>
      </div>
    </div>
  );
}
