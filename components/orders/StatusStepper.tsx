import React from "react";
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

  const currentIndex =
    entityKind === "inquiry"
      ? getJourneyStageIndexForInquiry(currentStatus)
      : entityKind === "quotation"
      ? getJourneyStageIndexForQuotation(currentStatus)
      : getJourneyStageIndexForOrder(currentStatus);

  const showPaymentWarning = Boolean(
    entityKind === "order" && needsPayment && currentIndex > PAYMENT_STAGE_INDEX
  );

  const circleSize = compact ? "w-7 h-7" : "w-9 h-9";
  const iconSize = compact ? "w-3.5 h-3.5" : "w-4 h-4";
  const trackTop = compact ? "top-[14px]" : "top-[18px]";

  return (
    <div className={`w-full ${compact ? "py-2" : "py-4"}`}>
      {/* Horizontal 10-Stage Stepper for Desktop */}
      <div className="hidden md:flex items-start justify-between relative">
        <div
          className={`absolute ${trackTop} left-[4.5%] right-[4.5%] h-1 bg-neutral-200 -translate-y-1/2 z-0`}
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
              className="flex-1 flex flex-col items-center relative z-10 group px-0.5"
              title={`${stage.step}. ${stage.label}${isPaymentWarningStep ? " — Needs payment" : ""}`}
            >
              <div
                className={`${circleSize} rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-sm ${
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
                className={`text-[10px] mt-2 font-medium max-w-[82px] text-center leading-tight ${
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
                <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                  Needs payment
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Vertical 10-Stage Stepper for Mobile */}
      <div className="md:hidden space-y-2.5">
        {JOURNEY_STAGES.map((stage, idx) => {
          const isPaymentWarningStep =
            showPaymentWarning && idx === PAYMENT_STAGE_INDEX;
          const isDone = idx < currentIndex && !isPaymentWarningStep;
          const isCurrent = idx === currentIndex;
          const Icon = STAGE_ICONS[stage.key] || Check;

          return (
            <div key={stage.key} className="flex items-center gap-3">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 ${
                  isPaymentWarningStep
                    ? "bg-amber-50 text-amber-700 border-2 border-amber-500"
                    : isDone
                    ? "bg-neutral-900 text-white"
                    : isCurrent
                    ? "bg-accent text-white ring-2 ring-offset-2 ring-accent"
                    : "bg-neutral-100 text-neutral-400 border"
                }`}
              >
                {isPaymentWarningStep ? (
                  <AlertTriangle className="w-3.5 h-3.5" />
                ) : isDone ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Icon className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`text-xs ${
                    isPaymentWarningStep
                      ? "font-bold text-amber-700"
                      : isCurrent
                      ? "font-bold text-accent"
                      : isDone
                      ? "text-neutral-800 font-medium"
                      : "text-neutral-400"
                  }`}
                >
                  {stage.step}. {stage.label}
                </span>
                {isPaymentWarningStep && (
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                    Needs payment
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Warning Message below timeline when past Stage 6 without full payment */}
      {showPaymentWarning && (
        <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-amber-900 text-xs">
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
