"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useBasket } from "@/context/basket-context";
import { brandMark } from "@/lib/constants/catalog";
import { ShoppingBag, Menu, X, Package, Boxes, Home, CircleHelp, Phone } from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const { itemCount, openBasket } = useBasket();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Close the phone menu on navigation, on Escape, and when the screen grows to the desktop nav.
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => {
      if (mq.matches) setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onChange);
    };
  }, [mobileMenuOpen]);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const navLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/products", label: "Products", icon: Package },
    { href: "/faq", label: "FAQs", icon: CircleHelp },
    { href: "/contact", label: "Contact", icon: Phone },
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
            <span className="type-brand text-2xl sm:text-[1.9rem] text-neutral-900">
              MIXIMIZE
            </span>
            <span className="-mr-[0.16em] font-sans text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.16em] leading-none text-accent">
              Corporate Giveaways
            </span>
          </span>
        </Link>

        {/* Centered Minimalist Navigation */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-8">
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
        <div className="flex md:hidden items-center -mr-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openBasket();
            }}
            aria-label="Open cart"
            className="relative flex h-11 w-11 items-center justify-center"
          >
            <ShoppingBag className="w-5 h-5 text-neutral-900" />
            {itemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 text-[10px] font-bold text-white bg-accent flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav"
            className="flex h-11 w-11 items-center justify-center text-neutral-900"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-neutral-200 bg-white px-4 pt-2 pb-4 animate-in fade-in-0 slide-in-from-top-2 duration-200"
        >
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive =
              link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex min-h-12 items-center gap-3 px-3 type-label ${
                  isActive
                    ? "bg-neutral-50 text-neutral-900 font-semibold border-l-2 border-accent"
                    : "text-neutral-600 hover:bg-neutral-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}