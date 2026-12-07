import React from "react";
import { BasketProvider } from "@/context/basket-context";
import { Navbar } from "@/components/layout/Navbar";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { Footer } from "@/components/layout/Footer";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  return (
    <BasketProvider>
      <Navbar />
      <CartDrawer />
      <div className="flex-1">{children}</div>
      <Footer />
      <AssistantWidget />
    </BasketProvider>
  );
}
