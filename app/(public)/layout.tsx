import React from "react";
import { StorefrontShell } from "@/components/layout/StorefrontShell";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <StorefrontShell>{children}</StorefrontShell>;
}
