import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { BasketProvider } from "@/context/basket-context";
import { Navbar } from "@/components/layout/Navbar";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "@/components/ui/sonner";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";

const serif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-serif",
});

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Miximize | Corporate Giveaways & Custom Merchandising",
  description:
    "Give more. Brand better. Request instant quotations, customize premium corporate giveaways with tiered bulk pricing, and track live production.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body className="min-h-screen flex flex-col bg-white font-sans antialiased text-neutral-900">
        <BasketProvider>
          <Navbar />
          <CartDrawer />
          <div className="flex-1">{children}</div>
          <Footer />
          <AssistantWidget />
          <Toaster position="top-right" richColors />
        </BasketProvider>
      </body>
    </html>
  );
}
