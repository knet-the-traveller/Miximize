import React from "react";
import { BasketProvider } from "@/context/basket-context";
import { Navbar } from "@/components/layout/Navbar";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { Footer } from "@/components/layout/Footer";

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  return (
    <BasketProvider>
      <Navbar />
      <CartDrawer />
      <div className="flex-1">{children}</div>
      <Footer />
    </BasketProvider>
  );
}
