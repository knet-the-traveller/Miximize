import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FaqAccordion } from "@/components/faq/FaqAccordion";
import { getHomeFaqs } from "@/lib/constants/faqs";

/**
 * Home page FAQ preview. Sits after the reviews band and right above the footer.
 * Uses the same header rule, type styles and square-edged cards as the other home sections.
 */
export function FaqSection() {
  const faqs = getHomeFaqs();

  return (
    <section id="faq" aria-labelledby="home-faq-heading" className="py-12 sm:py-16 bg-white">
      <div className="container mx-auto px-4 sm:px-6">
        <div className="mb-10 pb-4 border-b border-neutral-200">
          <h2 id="home-faq-heading" className="type-h2 text-neutral-900">
            Frequently Asked Questions
          </h2>
        </div>

        <FaqAccordion items={faqs} />

        <div className="mt-8 flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="type-body text-neutral-600">
            Looking for something else? Browse every question on our FAQ page.
          </p>
          <Link
            href="/faq"
            className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap bg-neutral-900 px-8 text-xs tracking-[0.14em] text-white transition-colors hover:bg-accent type-label sm:w-auto"
          >
            View All FAQs
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
