"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { FaqItem } from "@/lib/constants/faqs";

interface FaqAccordionProps {
  items: FaqItem[];
}

/**
 * Click-to-expand FAQ list. Every answer is collapsed on first render.
 * Questions toggle independently, so a visitor can compare several answers at once.
 */
export function FaqAccordion({ items }: FaqAccordionProps) {
  const baseId = useId();
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <ul className="border border-neutral-200 bg-white divide-y divide-neutral-200">
      {items.map((item) => {
        const isOpen = openIds.has(item.id);
        const buttonId = `${baseId}-${item.id}-q`;
        const panelId = `${baseId}-${item.id}-a`;

        return (
          <li key={item.id}>
            <h3>
              <button
                type="button"
                id={buttonId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                className="group flex min-h-14 w-full items-center justify-between gap-4 px-4 py-4 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-900 sm:px-6"
              >
                <span
                  className={`font-serif text-base font-semibold leading-snug transition-colors sm:text-lg ${
                    isOpen ? "text-accent" : "text-neutral-900 group-hover:text-accent"
                  }`}
                >
                  {item.question}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-5 w-5 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${
                    isOpen ? "rotate-180 text-accent" : "text-neutral-500"
                  }`}
                />
              </button>
            </h3>

            {/* grid-rows 0fr -> 1fr animates height without measuring the content */}
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              inert={!isOpen}
              className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
                isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <div className="space-y-3 px-4 pb-5 pt-1 sm:px-6">
                  <div className="max-w-3xl space-y-3">
                    {item.answer.map((paragraph, idx) => (
                      <p key={idx} className="type-body text-neutral-600">
                        {paragraph}
                      </p>
                    ))}
                  </div>
                  {item.link && (
                    <Link
                      href={item.link.href}
                      className="inline-flex items-center gap-1.5 type-label text-neutral-900 transition-colors hover:text-accent"
                    >
                      {item.link.label}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
