import * as React from "react";

interface FormSectionProps {
  step: number;
  title: string;
  description?: string;
  children: React.ReactNode;
}

/**
 * One short, numbered group of fields on the product request forms.
 * Splitting the form into three of these keeps each screenful small and scannable.
 */
export function FormSection({ step, title, description, children }: FormSectionProps) {
  return (
    <section className="border border-neutral-200 bg-white">
      <header className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3 sm:px-5">
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center bg-neutral-900 text-[11px] font-bold text-white"
        >
          {step}
        </span>
        <div className="min-w-0">
          <h2 className="type-label text-neutral-900">{title}</h2>
          {description && (
            <p className="mt-0.5 text-[11px] leading-snug text-neutral-500">{description}</p>
          )}
        </div>
      </header>
      <div className="space-y-5 px-4 py-5 sm:px-5">{children}</div>
    </section>
  );
}
