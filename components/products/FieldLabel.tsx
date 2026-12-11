import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldLabelProps
  extends Omit<React.ComponentPropsWithoutRef<typeof Label>, "children"> {
  children: React.ReactNode;
  /** Adds a red asterisk. */
  required?: boolean;
  /** Adds "(optional)" after the label. */
  optional?: boolean;
}

/**
 * Label used by every field on the product request forms, so required and optional
 * fields always look the same: required = red asterisk, optional = "(optional)".
 */
export function FieldLabel({
  children,
  required,
  optional,
  className,
  ...props
}: FieldLabelProps) {
  return (
    <Label
      className={cn(
        "text-xs font-semibold uppercase tracking-[0.12em] leading-snug text-neutral-900",
        className
      )}
      {...props}
    >
      {children}
      {required && (
        <>
          <span aria-hidden="true" className="ml-1 text-destructive">
            *
          </span>
          <span className="sr-only"> (required)</span>
        </>
      )}
      {optional && (
        <span className="ml-1.5 text-[11px] font-normal normal-case tracking-normal text-neutral-500">
          (optional)
        </span>
      )}
    </Label>
  );
}
