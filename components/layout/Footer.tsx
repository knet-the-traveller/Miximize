import React from "react";
import Link from "next/link";
import { Mail, Phone, MapPin, ShieldCheck, HeartHandshake, Sparkles } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t bg-slate-900 text-slate-300 text-sm">
      <div className="container mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Info */}
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-white font-bold text-base shadow">
                M
              </div>
              <span className="font-extrabold text-xl text-white tracking-tight">
                Mix<span className="text-amber-500">imize</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Give more. Brand better. The trusted corporate giveaways and custom merchandise procurement platform for modern businesses in the Philippines.
            </p>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>DTI & BIR Registered Supplier</span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
              Explore
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/" className="hover:text-white transition-colors">
                  Home Overview
                </Link>
              </li>
              <li>
                <Link href="/products" className="hover:text-white transition-colors">
                  Products
                </Link>
              </li>
              <li>
                <Link href="/mockups" className="hover:text-white transition-colors">
                  3D Product Mockups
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
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
              Customer Services
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/quotations" className="hover:text-white transition-colors">
                  Track Quotations
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-white transition-colors">
                  Order Status Timeline
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-white transition-colors">
                  My Profile & History
                </Link>
              </li>
              <li>
                <span className="text-slate-500">Sample data for demonstration</span>
              </li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
              Corporate Office
            </h4>
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>123 Ayala Ave, Makati Central Business District, Metro Manila</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-amber-500 shrink-0" />
                <span>+63 2 8888 6494 (Mon-Fri 8:30-5:30)</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-amber-500 shrink-0" />
                <span>sales@miximize.com</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <p>© {new Date().getFullYear()} Miximize Corporate Supplies. All rights reserved.</p>
          <p className="flex items-center gap-1">
            Built with modern Next.js, Neon PostgreSQL & Tailwind CSS.
          </p>
        </div>
      </div>
    </footer>
  );
}
