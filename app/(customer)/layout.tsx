import React from "react";
import { StorefrontShell } from "@/components/layout/StorefrontShell";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
