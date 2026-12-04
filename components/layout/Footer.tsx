"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND_ASSETS } from "@/lib/products";
import { Mail, Phone, MapPin, ShieldCheck } from "lucide-react";

export function Footer() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="border-t border-neutral-200 bg-neutral-900 text-neutral-300 text-sm">
      <div className="container mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand Info */}
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center gap-3">
              <img
                src={BRAND_ASSETS.logo}
                alt="Miximize Corporate Giveaways"
                className="w-10 h-10 object-cover border border-neutral-700"
              />
              <div>
                <span className="font-serif text-xl font-semibold tracking-[0.06em] text-white block leading-none">
                  MIXIMIZE
                </span>
                <span className="text-[9px] uppercase tracking-[0.2em] text-accent font-semibold mt-1 block">
                  Corporate Giveaways
                </span>
              </div>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Give more. Brand better. Precision-crafted corporate giveaways and custom merchandise for forward-thinking Philippine businesses.
            </p>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.1em] text-neutral-300">
              <ShieldCheck className="w-4 h-4 text-accent" />
              <span>DTI &amp; BIR Registered Supplier</span>
            </div>
          </div>

          {/* Explore */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-semibold text-white uppercase tracking-[0.18em]">
              Catalog
            </h4>
            <ul className="space-y-2.5 text-xs text-neutral-400">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home Overview
                </Link>
              </li>
              <li>
                <Link href="/products" className="hover:text-white transition-colors">
                  All Products
                </Link>
              </li>
              <li>
                <Link href="/basket" className="hover:text-white transition-colors">
                  Quotation Basket
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Portal */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-semibold text-white uppercase tracking-[0.18em]">
              Client Portal
            </h4>
            <ul className="space-y-2.5 text-xs text-neutral-400">
              <li>
                <Link href="/requests" className="hover:text-white transition-colors">
                  Track Orders &amp; Quotations
                </Link>
              </li>
              <li>
                <Link href="/quotations" className="hover:text-white transition-colors">
                  Quotations History
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-white transition-colors">
                  Production Timeline
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-semibold text-white uppercase tracking-[0.18em]">
              Miximize Marketing
            </h4>
            <div className="space-y-2.5 text-xs text-neutral-400">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                <span>Metro Manila &amp; Nationwide PH Delivery</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-accent shrink-0" />
                <span>0917 598 6162</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-accent shrink-0" />
                <span>miximizemarketing@gmail.com</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between text-[11px] text-neutral-500 gap-4">
          <p>© {new Date().getFullYear()} Miximize Marketing. All rights reserved.</p>
          <p className="uppercase tracking-[0.14em]">Give more · Brand better</p>
        </div>
      </div>
    </footer>
  );
}
