"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Renders its children directly under <body>, after the first client render.
 *
 * Used by the chat drawer and the pop-ups opened from it (image preview, quotation view).
 * A sliding panel uses a CSS transform, and any `position: fixed` element inside a transformed
 * parent is positioned against that parent instead of the screen. Portaling avoids that.
 */
export function BodyPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;
  return createPortal(children, document.body);
}
