import type { Metadata } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { brandMark, ogImage } from "@/lib/constants/catalog";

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

const SITE_URL = "https://miximize.vercel.app";
const SITE_TITLE = "Miximize Marketing";
const SITE_DESCRIPTION =
  "Give more. Brand better. Request instant quotations, customize premium corporate giveaways with tiered bulk pricing, and track live production.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: SITE_TITLE,
    title: `${SITE_TITLE} | Corporate Giveaways`,
    description: SITE_DESCRIPTION,
    locale: "en_PH",
    images: [{ url: ogImage(), width: 1200, height: 630, alt: "Miximize logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_TITLE} | Corporate Giveaways`,
    description: SITE_DESCRIPTION,
    images: [ogImage()],
  },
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