"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBasket } from "@/context/basket-context";
import { brandMark } from "@/lib/constants/catalog";
import { ShoppingBag, Menu, X, Package, Boxes, Home } from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const { itemCount, openBasket } = useBasket();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const navLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/products", label: "Products", icon: Package },
    { href: "/requests", label: "My Requests", icon: Boxes },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-200 bg-white/95 backdrop-blur-md print:hidden">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 sm:px-6">
        {/* Swiss Editorial Brand Mark */}
        <Link href="/" className="flex items-center gap-3 group">
          <img
            src={brandMark(96)}
            alt="Miximize Marketing logo"
            width={40}
            height={40}
            className="w-9 h-9 sm:w-12 sm:h-12 object-cover shrink-0"
          />
          <span className="flex flex-col justify-between h-9 sm:h-12 whitespace-nowrap">
            <span
              aria-label="MIXIMIZE"
              className="type-brand flex justify-between text-2xl sm:text-[1.75rem] text-neutral-900 !tracking-normal"
            >
              {"MIXIMIZE".split("").map((letter, i) => (
                <span key={i} aria-hidden="true">
                  {letter}
                </span>
              ))}
            </span>
            <span className="-mr-[0.22em] font-sans text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.22em] leading-none text-accent-600">
              Corporate Giveaways
            </span>
          </span>
        </Link>

        {/* Centered Minimalist Navigation */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => {
            const isActive =
              link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-1 type-label transition-colors ${
                  isActive
                    ? "text-neutral-900 font-semibold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-accent"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Action Icons */}
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={openBasket}
            aria-label="Open cart"
            className="inline-flex items-center gap-2.5 px-3.5 py-2 transition-colors type-label text-neutral-900 hover:text-accent"
          >
            <ShoppingBag className="w-5 h-5" />
            {itemCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-accent">
                {itemCount}
              </span>
            )}
          </button>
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
            className="relative p-2"
          >
            <ShoppingBag className="w-5 h-5 text-neutral-900" />
            {itemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 text-[10px] font-bold text-white bg-accent flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation"
            className="p-2 text-neutral-900"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden px-4 pt-3 pb-6 space-y-1">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive =
              link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 type-label ${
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
        </div>
      )}
    </header>
  );
}