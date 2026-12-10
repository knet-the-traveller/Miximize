"use client";

import React, { useEffect, useRef } from "react";
import {
  JOURNEY_STAGES,
  getJourneyStageIndexForInquiry,
  getJourneyStageIndexForOrder,
  getJourneyStageIndexForQuotation,
} from "@/lib/db/schemas/types";
import {
  Archive,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Factory,
  FileSignature,
  FileText,
  Palette,
  Send,
  Truck,
} from "lucide-react";

interface StatusStepperProps {
  currentStatus: string;
  entityKind?: "inquiry" | "quotation" | "order";
  needsPayment?: boolean;
  compact?: boolean;
}

const STAGE_ICONS: Record<string, React.ElementType> = {
  "Initial Order / Inquiry": Send,
  Confirmation: ClipboardCheck,
  "Initial Quotation": FileText,
  "Agreement and Purchase Order": FileSignature,
  "Pre-Production": Palette,
  Payment: CreditCard,
  "Mass Production": Factory,
  Delivery: Truck,
  Completion: CheckCircle2,
  Archive: Archive,
};

const PAYMENT_STAGE_INDEX = 5; // 0-based index for Stage 6 (Payment)

export function StatusStepper({
  currentStatus,
  entityKind = "order",
  needsPayment = false,
  compact = false,
}: StatusStepperProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeStepRef = useRef<HTMLDivElement | null>(null);

  const isTerminalBanner =
    currentStatus === "Cancelled" ||
    (entityKind === "quotation" &&
      (currentStatus === "Declined" || currentStatus === "Expired"));

  const currentIndex = isTerminalBanner
    ? -1
    : entityKind === "inquiry"
    ? getJourneyStageIndexForInquiry(currentStatus)
    : entityKind === "quotation"
    ? getJourneyStageIndexForQuotation(currentStatus)
    : getJourneyStageIndexForOrder(currentStatus);

  useEffect(() => {
    const container = scrollContainerRef.current;
    const activeEl = activeStepRef.current;
    if (!container || !activeEl) return;
    if (container.scrollWidth <= container.clientWidth) return;

    const targetLeft =
      activeEl.offsetLeft - (container.clientWidth - activeEl.offsetWidth) / 2;
    container.scrollLeft = Math.max(0, targetLeft);
  }, [currentIndex, compact]);

  if (currentStatus === "Cancelled") {
    return (
      <div className="p-4 rounded-xl bg-white border border-destructive flex items-center gap-3 text-destructive text-xs font-semibold">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <span>
          This order was cancelled. Please contact support if you need to reinstate this job.
        </span>
      </div>
    );
  }

  if (entityKind === "quotation" && (currentStatus === "Declined" || currentStatus === "Expired")) {
    return (
      <div className="p-4 rounded-xl bg-white border border-destructive flex items-center gap-3 text-destructive text-xs font-semibold">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <span>
          This quotation is {currentStatus.toLowerCase()}. Please submit a new request or contact our team.
        </span>
      </div>
    );
  }

  const showPaymentWarning = Boolean(
    entityKind === "order" && needsPayment && currentIndex > PAYMENT_STAGE_INDEX
  );

  const circleSize = compact ? "w-7 h-7" : "w-9 h-9";
  const iconSize = compact ? "w-3.5 h-3.5" : "w-4 h-4";
  // pt-1.5 (6px) + half circle height (14px compact / 18px default) keeps track centered & ring unclipped
  const trackTop = compact ? "top-[20px]" : "top-[24px]";

  return (
    <div className={`w-full ${compact ? "py-1.5" : "py-3"}`}>
      {/* Horizontal 10-Stage Equal-Column Stepper (scrolls horizontally only on narrow screens) */}
      <div
        ref={scrollContainerRef}
        className="w-full overflow-x-auto pb-1"
      >
        <div
          className={`relative grid grid-cols-10 items-start pt-1.5 ${
            compact ? "min-w-[680px]" : "min-w-[760px]"
          }`}
        >
          <div
            className={`absolute ${trackTop} left-[5%] right-[5%] h-1 bg-neutral-200 -translate-y-1/2 z-0`}
          >
            <div
              className="h-full bg-neutral-900 transition-all duration-500"
              style={{
                width: `${Math.max(
                  0,
                  (Math.max(0, currentIndex) / (JOURNEY_STAGES.length - 1)) * 100
                )}%`,
              }}
            />
          </div>

          {JOURNEY_STAGES.map((stage, idx) => {
            const isPaymentWarningStep =
              showPaymentWarning && idx === PAYMENT_STAGE_INDEX;
            const isDone = idx < currentIndex && !isPaymentWarningStep;
            const isCurrent = idx === currentIndex;
            const Icon = STAGE_ICONS[stage.key] || Check;

            return (
              <div
                key={stage.key}
                ref={isCurrent ? activeStepRef : undefined}
                className="min-w-0 flex flex-col items-center relative z-10 group px-0.5"
                title={`${stage.step}. ${stage.label}${isPaymentWarningStep ? " — Needs payment" : ""}`}
              >
                <div
                  className={`${circleSize} shrink-0 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-sm ${
                    isPaymentWarningStep
                      ? "bg-amber-50 text-amber-700 border-2 border-amber-500 ring-2 ring-offset-2 ring-amber-400/70"
                      : isDone
                      ? "bg-neutral-900 text-white"
                      : isCurrent
                      ? "bg-accent text-white ring-2 ring-offset-2 ring-accent"
                      : "bg-white text-neutral-400 border border-neutral-300"
                  }`}
                >
                  {isPaymentWarningStep ? (
                    <AlertTriangle className={iconSize} />
                  ) : isDone ? (
                    <Check className={iconSize} />
                  ) : (
                    <Icon className={iconSize} />
                  )}
                </div>
                <span
                  className={`text-[10px] mt-2 font-medium w-full text-center leading-tight break-words ${
                    isPaymentWarningStep
                      ? "font-extrabold text-amber-700"
                      : isCurrent
                      ? "font-extrabold text-accent"
                      : isDone
                      ? "text-neutral-800"
                      : "text-neutral-400"
                  }`}
                >
                  {stage.step}. {compact ? stage.shortLabel : stage.label}
                </span>
                {isPaymentWarningStep && (
                  <span className="mt-0.5 text-[9px] leading-tight text-center font-bold uppercase tracking-wide text-amber-700 bg-amber-100 px-1 py-0.5 rounded max-w-full">
                    Needs payment
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Warning Message below timeline when past Stage 6 without full payment */}
      {showPaymentWarning && (
        <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-amber-900 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Needs payment</p>
            <p className="text-amber-800 text-[11px] mt-0.5">
              This order has progressed past Stage 6 (Payment), but payment is still unsettled or pending verification.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
