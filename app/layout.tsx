import type { Metadata } from "next";
import "./globals.css";
import { BasketProvider } from "@/context/basket-context";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Toaster } from "@/components/ui/sonner";
import { AssistantWidget } from "@/components/assistant/AssistantWidget";

export const metadata: Metadata = {
  title: "Miximize | B2B Corporate Giveaways & Custom Merchandising",
  description:
    "Give more. Brand better. Request instant quotations, customize premium corporate giveaways with tiered bulk pricing, and track live order production.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 font-sans antialiased text-slate-900">
        <BasketProvider>
          <Navbar />
          <div className="flex-1">{children}</div>
          <Footer />
          <AssistantWidget />
          <Toaster position="top-right" richColors />
        </BasketProvider>
      </body>
    </html>
  );
}
