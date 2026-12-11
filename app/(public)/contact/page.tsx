import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CircleHelp, ExternalLink, FileText, Mail, MessageCircle, Phone } from "lucide-react";
import { CONTACT_INFO } from "@/lib/constants/contact";

export const metadata: Metadata = {
  title: "Contact Us | Miximize Marketing",
  description:
    "Get in touch with Miximize Marketing by phone, email, or Facebook for questions about custom corporate giveaways, quotations, and existing orders.",
};

/** lucide-react has no brand icons, so this is drawn in the same 24px outline style. */
function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

const CHANNELS = [
  {
    key: "phone",
    icon: Phone,
    title: "Phone",
    value: CONTACT_INFO.phone,
    description: "Call us to talk through your giveaway requirements.",
    href: CONTACT_INFO.phoneHref,
    action: "Call us",
    external: false,
  },
  {
    key: "email",
    icon: Mail,
    title: "Email",
    value: CONTACT_INFO.email,
    description: "Send us your questions or project details.",
    href: CONTACT_INFO.emailHref,
    action: "Send an email",
    external: false,
  },
  {
    key: "facebook",
    icon: FacebookIcon,
    title: "Facebook",
    value: CONTACT_INFO.facebookName,
    description: "Visit our official page and send us a message.",
    href: CONTACT_INFO.facebookUrl,
    action: "Open Facebook",
    external: true,
  },
] as const;

const GUIDANCE = [
  {
    key: "orders",
    icon: MessageCircle,
    title: "Existing orders",
    text: "If you've already placed an order, use the chat on your Order Details page for the fastest help.",
    link: { href: "/requests", label: "Go to My Requests" },
  },
  {
    key: "general",
    icon: CircleHelp,
    title: "General inquiries",
    text: "For anything else, call us, email us, or message us on Facebook using the details above.",
    link: { href: "/faq", label: "Browse the FAQs" },
  },
  {
    key: "quotes",
    icon: FileText,
    title: "Products and quotations",
    text: "Interested in customized giveaways or bulk orders? Submit a quotation request through the website.",
    link: { href: "/products/custom", label: "Request a Quote" },
  },
] as const;

export default function ContactPage() {
  return (
    <div className="bg-white text-neutral-900">
      <div className="container mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pb-16">
        {/* Page header (same pattern as the FAQ and Products pages) */}
        <header className="pb-5 border-b border-neutral-200">
          <h1 className="type-h2 text-neutral-900">Get in Touch</h1>
          <p className="type-body text-neutral-600 mt-2 max-w-2xl">
            Have a question, need assistance, or want to discuss your corporate giveaway
            requirements? We&apos;d love to hear from you. Get in touch with our team through any of
            the channels below.
          </p>
        </header>

        {/* Contact channels: each card is one big tap target */}
        <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          {CHANNELS.map((channel) => {
            const Icon = channel.icon;
            return (
              <li key={channel.key}>
                <a
                  href={channel.href}
                  {...(channel.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="group flex h-full flex-col border border-neutral-200 bg-white p-5 transition-colors hover:border-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 sm:p-6"
                >
                  <span className="flex h-11 w-11 items-center justify-center border border-neutral-200 text-accent transition-colors group-hover:border-accent">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h2 className="type-h3 mt-5 text-neutral-900">{channel.title}</h2>
                  <p className="mt-1 break-all font-sans text-base font-semibold text-neutral-900 transition-colors group-hover:text-accent">
                    {channel.value}
                  </p>
                  <p className="type-small mt-2 text-neutral-600">{channel.description}</p>
                  <span className="type-label mt-auto inline-flex items-center gap-1.5 pt-5 text-neutral-900 transition-colors group-hover:text-accent">
                    {channel.action}
                    {channel.external ? (
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {channel.external && <span className="sr-only"> (opens in a new tab)</span>}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Which channel to use */}
      <section aria-labelledby="contact-guidance-heading" className="bg-paper py-12 sm:py-16">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="mb-8 border-b border-neutral-200 pb-4">
            <h2 id="contact-guidance-heading" className="type-h2 text-neutral-900">
              Which channel should I use?
            </h2>
            <p className="type-body mt-2 text-neutral-600">
              Pick the option that matches your concern so we can help you faster.
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
            {GUIDANCE.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.key} className="flex flex-col border border-neutral-200 bg-white p-5 sm:p-6">
                  <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                  <h3 className="type-h3 mt-3 text-neutral-900">{item.title}</h3>
                  <p className="type-small mt-2 text-neutral-600">{item.text}</p>
                  {item.link && (
                    <Link
                      href={item.link.href}
                      className="type-label mt-auto inline-flex items-center gap-1.5 pt-4 text-neutral-900 transition-colors hover:text-accent"
                    >
                      {item.link.label}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
