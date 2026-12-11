import React from "react";
import Link from "next/link";
import { brandMark } from "@/lib/constants/catalog";
import { Mail, Phone, MapPin, ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-neutral-900 text-neutral-300 text-sm print:hidden">
      <div className="container mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Brand Info */}
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center gap-3">
              <img
                src={brandMark(96)}
                alt="Miximize Marketing"
                className="w-10 h-10 object-cover border border-neutral-700"
              />
              <span className="type-brand text-xl text-white">
                MIXIMIZE MARKETING
              </span>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Give more. Brand better. Precision-crafted corporate giveaways and custom merchandise for forward-thinking Philippine businesses.
            </p>
          </div>

          {/* Explore */}
          <div className="space-y-3">
            <h4 className="type-label text-white">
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
              <li>
                <Link href="/faq" className="hover:text-white transition-colors">
                  FAQs
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Portal */}
          <div className="space-y-3">
            <h4 className="type-label text-white">
              Client Portal
            </h4>
            <ul className="space-y-2.5 text-xs text-neutral-400">
              <li>
                <Link href="/requests" className="hover:text-white transition-colors">
                  Track Orders &amp; Requests
                </Link>
              </li>
              <li>
                <Link href="/products" className="hover:text-white transition-colors">
                  Request a Custom Quote
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="type-label text-white">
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
