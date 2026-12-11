import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Mail, Phone } from "lucide-react";
import { FaqAccordion } from "@/components/faq/FaqAccordion";
import { FAQ_CATEGORIES, FAQ_CONTACT } from "@/lib/constants/faqs";

export const metadata: Metadata = {
  title: "FAQs | Miximize Marketing",
  description:
    "Answers about ordering custom corporate giveaways from Miximize Marketing: products, minimum orders, quotations, payment, shipping, and order tracking.",
};

export default function FaqPage() {
  return (
    <div className="bg-white text-neutral-900">
      <div className="container mx-auto px-4 sm:px-6 pt-8">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Link href="/" className="hover:text-primary transition-colors">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-neutral-900 font-semibold">FAQs</span>
        </nav>

        {/* Page header */}
        <header className="mt-6 pb-6 border-b border-neutral-200">
          <h1 className="type-h2 sm:text-5xl text-neutral-900">Frequently Asked Questions</h1>
          <p className="type-body-lg text-neutral-600 mt-3 max-w-2xl">
            Answers about our products, quotations, payment, delivery, and how to track your order.
          </p>
        </header>
      </div>

      {/* Category jump bar (phones and tablets): scrolls sideways, stays under the navbar */}
      <nav
        aria-label="FAQ categories"
        className="lg:hidden sticky top-16 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur-md"
      >
        <ul className="container mx-auto no-scrollbar flex gap-2 overflow-x-auto px-4 py-3 sm:px-6">
          {FAQ_CATEGORIES.map((category) => (
            <li key={category.id} className="shrink-0">
              <a
                href={`#${category.id}`}
                className="inline-flex h-10 items-center whitespace-nowrap border border-neutral-300 bg-white px-4 type-label text-neutral-900 transition-colors hover:border-accent hover:text-accent"
              >
                {category.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="container mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Category list (desktop) */}
          <aside className="hidden lg:block lg:col-span-3">
            <nav aria-label="FAQ categories" className="sticky top-24">
              <p className="type-eyebrow text-neutral-500 mb-3">Categories</p>
              <ul className="border-l border-neutral-200">
                {FAQ_CATEGORIES.map((category) => (
                  <li key={category.id}>
                    <a
                      href={`#${category.id}`}
                      className="-ml-px block border-l-2 border-transparent py-2.5 pl-4 type-label text-neutral-600 transition-colors hover:border-accent hover:text-neutral-900"
                    >
                      {category.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          {/* Questions */}
          <div className="space-y-12 sm:space-y-14 lg:col-span-9">
            {FAQ_CATEGORIES.map((category) => (
              <section
                key={category.id}
                id={category.id}
                aria-labelledby={`${category.id}-heading`}
                className="scroll-mt-32 lg:scroll-mt-24"
              >
                <div className="mb-6 pb-4 border-b border-neutral-200">
                  <h2 id={`${category.id}-heading`} className="type-h2 text-neutral-900">
                    {category.title}
                  </h2>
                  <p className="type-body text-neutral-600 mt-2">{category.description}</p>
                </div>
                <FaqAccordion items={category.items} />
              </section>
            ))}
          </div>
        </div>
      </div>

      {/* Still need help */}
      <section aria-labelledby="faq-help-heading" className="py-12 sm:py-16 bg-paper">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl space-y-3">
              <h2 id="faq-help-heading" className="type-h2 text-neutral-900">
                Still have a question?
              </h2>
              <p className="type-body-lg text-neutral-600">
                Tell us what you need and our team will review your request. For an existing order,
                the chat on your order page is the fastest way to reach us.
              </p>
            </div>

            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <ul className="space-y-3 type-body text-neutral-700">
                <li>
                  <a
                    href={FAQ_CONTACT.phoneHref}
                    className="inline-flex items-center gap-2.5 hover:text-accent transition-colors"
                  >
                    <Phone className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                    {FAQ_CONTACT.phone}
                  </a>
                </li>
                <li>
                  <a
                    href={FAQ_CONTACT.emailHref}
                    className="inline-flex items-center gap-2.5 break-all hover:text-accent transition-colors"
                  >
                    <Mail className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
                    {FAQ_CONTACT.email}
                  </a>
                </li>
              </ul>

              <Link
                href="/products/custom"
                className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap bg-neutral-900 px-8 text-xs tracking-[0.14em] text-white transition-colors hover:bg-accent type-label sm:w-auto"
              >
                Request a Quote
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
