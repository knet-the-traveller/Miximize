"use client";

import React from "react";
import { BRAND_ASSETS } from "@/lib/constants/catalog";
import { formatDate, formatEventType, formatPHP } from "@/lib/utils";

interface PrintableInvoiceProps {
  order: any;
  items: any[];
  confirmedPaidNum: number;
  remainingBalance: number;
}

export function PrintableInvoice({
  order,
  items,
  confirmedPaidNum,
  remainingBalance,
}: PrintableInvoiceProps) {
  const invoiceId = order.invoice?.id || `INV-${order.id}`;
  const invoiceStatus = order.invoice?.status || (remainingBalance <= 0.01 ? "Paid" : "Unpaid");
  const confirmedPayments = (order.payments || []).filter((p: any) => p.status === "Confirmed");

  return (
    <div className="hidden print:block bg-white text-neutral-900 text-xs leading-normal">
      {/* Formal Company & Billing Header */}
      <div className="flex items-start justify-between pb-5 border-b-2 border-neutral-900">
        <div className="flex items-start gap-3">
          <img
            src={BRAND_ASSETS.logo}
            alt="Miximize Marketing"
            className="w-12 h-12 object-cover border border-neutral-300"
          />
          <div>
            <div className="font-serif text-xl font-bold tracking-[0.06em] text-neutral-900 leading-none">
              MIXIMIZE MARKETING
            </div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-600 font-semibold mt-1">
              Corporate Giveaways &amp; Custom Merchandising
            </div>
            <div className="text-[10px] text-neutral-600 mt-1.5 space-y-0.5">
              <p>Metro Manila &amp; Nationwide PH Delivery · DTI &amp; BIR Registered Supplier</p>
              <p>Tel: 0917 598 6162 · Email: miximizemarketing@gmail.com</p>
            </div>
          </div>
        </div>

        <div className="text-right space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-neutral-500">
            Official Billing Statement
          </div>
          <div className="font-mono text-lg font-extrabold text-neutral-900">{invoiceId}</div>
          <div className="text-[11px] text-neutral-600">
            Order Ref: <strong className="font-mono text-neutral-900">{order.id}</strong>
          </div>
          <div className="text-[11px] text-neutral-600">
            Date Issued: <strong className="text-neutral-900">{formatDate(order.createdAt)}</strong>
          </div>
          <div className="pt-1">
            <span className="inline-block px-2.5 py-0.5 border border-neutral-900 text-[10px] font-bold uppercase tracking-wider text-neutral-900">
              Status: {invoiceStatus}
            </span>
          </div>
        </div>
      </div>

      {/* Customer & Delivery Details */}
      <div className="grid grid-cols-2 gap-6 py-4 border-b border-neutral-300">
        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
            Billed To
          </div>
          <div className="font-bold text-sm text-neutral-900">{order.customerName}</div>
          {order.company && <div className="font-medium text-neutral-800">{order.company}</div>}
          <div className="text-neutral-700">{order.email}</div>
          <div className="text-neutral-700">{order.phone}</div>
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
            Delivery &amp; Payment Details
          </div>
          <div className="text-neutral-800">
            {order.shippingStreet}, {order.shippingCity}, {order.shippingRegion}{" "}
            {order.shippingPostalCode}
          </div>
          <div className="text-neutral-700 pt-1">
            Payment Method:{" "}
            <strong className="text-neutral-900">
              {order.paymentArrangement?.method || "Standard"}
            </strong>
            {order.paymentArrangement?.terms ? ` (${order.paymentArrangement.terms})` : ""}
          </div>
          <div className="text-neutral-700">
            Estimated Delivery:{" "}
            <strong className="text-neutral-900">
              {order.estimatedDelivery
                ? formatDate(order.estimatedDelivery)
                : "To be confirmed"}
            </strong>
          </div>
        </div>
      </div>

      {/* Itemized Table */}
      <div className="py-4">
        <table className="w-full border-collapse border border-neutral-300 text-xs">
          <thead>
            <tr className="bg-neutral-100 border-b border-neutral-300 text-[10px] uppercase tracking-wider text-neutral-700">
              <th className="py-2 px-3 text-left font-bold border-r border-neutral-300 w-8">#</th>
              <th className="py-2 px-3 text-left font-bold border-r border-neutral-300">
                Item &amp; Specifications
              </th>
              <th className="py-2 px-3 text-center font-bold border-r border-neutral-300 w-16">
                Qty
              </th>
              <th className="py-2 px-3 text-right font-bold border-r border-neutral-300 w-24">
                Unit Price
              </th>
              <th className="py-2 px-3 text-right font-bold w-28">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {items.map((item: any, idx: number) => (
              <tr key={idx}>
                <td className="py-2.5 px-3 text-neutral-500 border-r border-neutral-200 align-top">
                  {idx + 1}
                </td>
                <td className="py-2.5 px-3 border-r border-neutral-200 align-top">
                  <div className="font-bold text-neutral-900">{item.productName}</div>
                  <div className="text-[11px] text-neutral-600 mt-0.5">
                    Color: {item.color}
                    {item.size ? ` · Size: ${item.size}` : ""}
                    {item.printMethod ? ` · ${item.printMethod}` : ""}
                    {item.placement ? ` (${item.placement})` : ""}
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5">
                    Event: {formatEventType(item.eventType, item.eventTypeOther)}
                  </div>
                  {item.designNotes && (
                    <div className="text-[10px] text-neutral-500 italic mt-0.5">
                      Notes: {item.designNotes}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-center font-semibold border-r border-neutral-200 align-top">
                  {item.quantity}
                </td>
                <td className="py-2.5 px-3 text-right border-r border-neutral-200 align-top tabular-nums">
                  {Number(item.unitPrice || 0) > 0 ? formatPHP(item.unitPrice) : "TBD"}
                </td>
                <td className="py-2.5 px-3 text-right font-bold text-neutral-900 align-top tabular-nums">
                  {Number(item.subtotal || 0) > 0 ? formatPHP(item.subtotal) : "TBD"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals & Verified Payment Summary */}
      <div className="flex justify-between items-start gap-8 pt-2">
        <div className="flex-1 text-[11px] text-neutral-600 space-y-1.5">
          {confirmedPayments.length > 0 && (
            <div className="border border-neutral-300 p-3 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-700">
                Verified Payments Received
              </div>
              {confirmedPayments.map((p: any) => (
                <div key={p.id} className="flex justify-between">
                  <span>
                    {p.method} ({p.referenceNumber || "Confirmed"})
                  </span>
                  <span className="font-semibold text-neutral-900">{formatPHP(p.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="w-64 space-y-1.5 text-xs border border-neutral-300 p-3.5">
          <div className="flex justify-between text-neutral-700">
            <span>Items Subtotal:</span>
            <span className="font-semibold text-neutral-900 tabular-nums">
              {formatPHP(order.subtotal)}
            </span>
          </div>
          <div className="flex justify-between text-neutral-700">
            <span>Shipping Fee:</span>
            <span className="font-semibold text-neutral-900 tabular-nums">
              {formatPHP(order.shippingFee)}
            </span>
          </div>
          <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-2 border-t border-neutral-300">
            <span>Grand Total:</span>
            <span className="tabular-nums">{formatPHP(order.grandTotal)}</span>
          </div>
          {confirmedPaidNum > 0 && (
            <div className="flex justify-between text-neutral-700 pt-1">
              <span>Verified Paid:</span>
              <span className="font-semibold tabular-nums">-{formatPHP(confirmedPaidNum)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-extrabold text-neutral-900 pt-1.5 border-t border-neutral-900">
            <span>Balance Due:</span>
            <span className="tabular-nums">{formatPHP(remainingBalance)}</span>
          </div>
        </div>
      </div>

      {/* Formal Footer */}
      <div className="mt-8 pt-4 border-t border-neutral-300 flex items-center justify-between text-[10px] text-neutral-500">
        <p>
          This is a system-generated Official Billing Statement from Miximize Marketing. For BIR
          Sales Invoice / Form 2307 requests, email miximizemarketing@gmail.com.
        </p>
        <p className="font-mono shrink-0 ml-4">Printed {new Date().toLocaleDateString()}</p>
      </div>
    </div>
  );
}
