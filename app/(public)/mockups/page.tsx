import React from "react";
import Link from "next/link";
import { MockupStudio } from "@/components/mockups/MockupStudio";
import { Sparkles } from "lucide-react";

export const metadata = {
  title: "3D Product Mockup Studio | Miximize",
  description: "Preview your company logo and brand colors on 3D rotatable products before requesting your official quote.",
};

export default function MockupsPage() {
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
        <Link href="/" className="hover:text-primary transition-colors">
          Home
        </Link>
        <span>/</span>
        <span className="text-slate-900 font-semibold">3D Mockup Studio</span>
      </div>

      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
          <Sparkles className="w-7 h-7 text-amber-500" />
          Interactive 3D Product Mockups
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
          Choose any product, test corporate colorways, and upload your high-resolution logo to preview artwork placement before requesting formal factory pricing.
        </p>
      </div>

      <MockupStudio />
    </div>
  );
}
