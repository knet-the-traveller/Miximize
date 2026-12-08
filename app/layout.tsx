import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { brandMark } from "@/lib/constants/catalog";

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
  title: "Miximize Marketing",
  icons: {
    icon: brandMark(64, "png"),
    apple: brandMark(180, "png"),
  },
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
        {children}
        <Toaster position="top-right" richColors />
      </body>
    </html>
  );
}
