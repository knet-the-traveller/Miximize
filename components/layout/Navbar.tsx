"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBasket } from "@/context/basket-context";
import { BRAND_ASSETS } from "@/lib/products";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingBag,
  Menu,
  X,
  Shield,
  User,
  Package,
  Boxes,
  Home,
  Sparkles,
} from "lucide-react";

interface NavbarProps {
  user?: {
    id: string;
    email: string;
    role: "customer" | "admin";
    fullName: string;
  } | null;
}

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const { itemCount } = useBasket();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = user?.role === "admin";

  const navLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/products", label: "Products", icon: Package },
    { href: "/requests", label: "My Requests", icon: Boxes },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-white/95 backdrop-blur shadow-sm">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-6">
        {/* Brand Logo & Tagline */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <img
            src={BRAND_ASSETS.logo}
            alt="Miximize Corporate Giveaways"
            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shadow-sm group-hover:scale-105 transition-transform"
          />
          <div className="flex flex-col">
            <span className="font-extrabold text-xl leading-none text-slate-900 tracking-tight">
              Mix<span className="text-amber-500">imize</span>
            </span>
            <span className="text-[10px] text-muted-foreground font-medium tracking-wide">
              Give more. Brand better.
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1 lg:gap-2">
          {navLinks.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? "text-primary font-semibold bg-primary/10"
                    : "text-slate-600 hover:text-slate-950 hover:bg-slate-100"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          {isAdmin && (
            <Link
              href="/admin"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold transition-colors ${
                pathname.startsWith("/admin")
                  ? "bg-amber-500 text-white shadow-sm"
                  : "text-amber-700 bg-amber-50 hover:bg-amber-100"
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Admin
            </Link>
          )}
        </nav>

        {/* Right Action Icons: Basket & Account */}
        <div className="hidden md:flex items-center gap-3">
          <Link href="/basket">
            <Button
              variant="outline"
              size="sm"
              className="relative flex items-center gap-2 border-slate-300 hover:border-primary"
            >
              <ShoppingBag className="w-4 h-4 text-slate-700" />
              <span className="text-xs font-semibold">Basket</span>
              {itemCount > 0 && (
                <span className="ml-1 inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-bold leading-none text-white bg-amber-500 rounded-full shadow-sm">
                  {itemCount}
                </span>
              )}
            </Button>
          </Link>

          {user ? (
            <Link href="/account">
              <Button variant="ghost" size="sm" className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center text-xs font-bold text-slate-700">
                  {user.fullName ? user.fullName[0].toUpperCase() : "U"}
                </div>
                <span className="text-xs font-medium max-w-[100px] truncate text-slate-700">
                  {user.fullName || user.email}
                </span>
              </Button>
            </Link>
          ) : null}
        </div>

        {/* Mobile Menu Button */}
        <div className="flex md:hidden items-center gap-2">
          <Link href="/basket" className="relative p-2">
            <ShoppingBag className="w-5 h-5 text-slate-700" />
            {itemCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 text-[10px] font-bold text-white bg-amber-500 rounded-full flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b bg-white px-4 pt-2 pb-6 space-y-2 shadow-lg animate-in slide-in-from-top-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium ${
                  isActive
                    ? "bg-primary/10 text-primary font-bold"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                {link.label}
              </Link>
            );
          })}

          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-bold text-amber-700 bg-amber-50"
            >
              <Shield className="w-4 h-4" />
              Admin Dashboard
            </Link>
          )}

          <div className="pt-3 border-t mt-2 flex flex-col gap-2">
            {user ? (
              <Link
                href="/account"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700"
              >
                <User className="w-4 h-4" />
                Account ({user.fullName || user.email})
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </header>
  );
}
