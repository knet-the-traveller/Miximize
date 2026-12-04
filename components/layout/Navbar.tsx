"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBasket } from "@/context/basket-context";
import { BRAND_ASSETS } from "@/lib/products";
import {
  ShoppingBag,
  Menu,
  X,
  Shield,
  User,
  Package,
  Boxes,
  Home,
} from "lucide-react";

interface NavbarProps {
  user?: {
    id: string;
    email: string;
    role: "customer" | "admin" | "owner";
    fullName: string;
  } | null;
}

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const { itemCount, openBasket } = useBasket();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const isAdmin = user?.role === "admin" || user?.role === "owner";

  const navLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/products", label: "Products", icon: Package },
    { href: "/requests", label: "My Requests", icon: Boxes },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-200 bg-white/95 backdrop-blur-md">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-6">
        {/* Swiss Editorial Brand Mark */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex flex-col">
            <span className="font-serif text-2xl font-semibold leading-none tracking-[0.06em] text-neutral-900">
              MIXIMIZE
            </span>
            <span className="text-[9px] uppercase tracking-[0.22em] text-accent font-semibold mt-0.5">
              Corporate Giveaways
            </span>
          </div>
        </Link>

        {/* Centered Minimalist Navigation */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-1 text-xs uppercase tracking-[0.14em] transition-colors ${
                  isActive
                    ? "text-neutral-900 font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-accent"
                    : "text-neutral-600 hover:text-neutral-900 font-medium"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          {isAdmin && (
            <Link
              href="/admin"
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-[0.12em] font-semibold border transition-colors ${
                pathname.startsWith("/admin")
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "text-accent border-accent hover:bg-accent hover:text-white"
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Admin
            </Link>
          )}
        </nav>

        {/* Right Action Icons */}
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={openBasket}
            aria-label="Open cart"
            className="inline-flex items-center gap-2.5 px-3.5 py-2 transition-colors text-xs uppercase tracking-[0.12em] font-semibold text-neutral-900 hover:text-accent"
          >
            <ShoppingBag className="w-5 h-5" />

            {itemCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-accent">
                {itemCount}
              </span>
            )}
          </button>

          {user ? (
            <Link
              href="/account"
              className="inline-flex items-center gap-2 px-2.5 py-1.5 border border-transparent hover:border-neutral-200 transition-colors"
            >
              <div className="w-7 h-7 bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold">
                {user.fullName ? user.fullName[0].toUpperCase() : "A"}
              </div>
              <span className="text-xs font-medium max-w-[110px] truncate text-neutral-900">
                {user.fullName || user.email}
              </span>
            </Link>
          ) : null}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openBasket();
            }}
            aria-label="Open cart"
            className="relative p-2 border border-neutral-200 bg-white"
          >
            <ShoppingBag className="w-4 h-4 text-neutral-900" />
            {itemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 text-[10px] font-bold text-white bg-accent flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation"
            className="p-2 border border-neutral-200 text-neutral-900"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-neutral-200 bg-white px-4 pt-3 pb-6 space-y-1">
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
                className={`flex items-center gap-3 px-3 py-2.5 text-xs uppercase tracking-[0.14em] ${
                  isActive
                    ? "bg-white text-neutral-900 font-semibold border-l-2 border-accent"
                    : "text-neutral-600 hover:bg-neutral-100"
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
              className="flex items-center gap-3 px-3 py-2.5 text-xs uppercase tracking-[0.14em] font-semibold text-accent bg-white border-l-2 border-accent"
            >
              <Shield className="w-4 h-4" />
              Admin Console
            </Link>
          )}

          {user ? (
            <div className="pt-2 border-t border-neutral-200 mt-2">
              <Link
                href="/account"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-neutral-900"
              >
                <User className="w-4 h-4" />
                Account ({user.fullName || user.email})
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </header>
  );
}
