import React from "react";
import { ORDER_STATUSES } from "@/lib/db/schemas/types";
import { getCustomerOrderStatusLabel } from "@/components/admin/types";
import { Check, Clock, AlertTriangle, Truck, Package, ShieldCheck, CreditCard, Cog } from "lucide-react";

interface StatusStepperProps {
  currentStatus: string;
}

const STEP_ICONS: Record<string, React.ElementType> = {
  "Pending Review": Clock,
  "Pending Payment": CreditCard,
  "Payment Confirmed": Check,
  "In Production": Cog,
  "Quality Check": ShieldCheck,
  "Ready for Shipping": Package,
  Shipped: Truck,
  Delivered: Check,
};

export function StatusStepper({ currentStatus }: StatusStepperProps) {
  if (currentStatus === "Cancelled") {
    return (
      <div className="p-4 rounded-xl bg-white border border-destructive flex items-center gap-3 text-destructive text-xs font-semibold">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <span>This order was cancelled. Please contact support if you need to reinstate this job.</span>
      </div>
    );
  }

  const standardSteps = ORDER_STATUSES.filter((s) => s !== "Cancelled");
  const currentIndex = standardSteps.indexOf(currentStatus as any);

  return (
    <div className="w-full py-4">
      {/* Horizontal Stepper for Desktop */}
      <div className="hidden md:flex items-start justify-between relative">
        <div className="absolute top-[18px] left-[5.5%] right-[5.5%] h-1 bg-neutral-200 -translate-y-1/2 z-0">
          <div
            className="h-full bg-neutral-900 transition-all duration-500"
            style={{
              width: `${Math.max(0, (currentIndex / (standardSteps.length - 1)) * 100)}%`,
            }}
          />
        </div>

        {standardSteps.map((step, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const Icon = STEP_ICONS[step] || Clock;

          return (
            <div key={step} className="flex-1 flex flex-col items-center relative z-10 group">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-sm ${
                  isDone
                    ? "bg-neutral-900 text-white"
                    : isCurrent
                    ? "bg-accent text-white ring-2 ring-offset-2 ring-accent"
                    : "bg-white text-neutral-400 border border-neutral-300"
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </div>
              <span
                className={`text-[10px] mt-2 font-medium max-w-[84px] text-center leading-tight ${
                  isCurrent
                    ? "font-extrabold text-accent"
                    : isDone
                    ? "text-neutral-800"
                    : "text-neutral-400"
                }`}
              >
                {getCustomerOrderStatusLabel(step)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Vertical Stepper for Mobile */}
      <div className="md:hidden space-y-3">
        {standardSteps.map((step, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const Icon = STEP_ICONS[step] || Clock;

          return (
            <div key={step} className="flex items-center gap-3">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 ${
                  isDone
                    ? "bg-neutral-900 text-white"
                    : isCurrent
                    ? "bg-accent text-white ring-2 ring-offset-2 ring-accent"
                    : "bg-neutral-100 text-neutral-400 border"
                }`}
              >
                {isDone ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
              </div>
              <span
                className={`text-xs ${
                  isCurrent
                    ? "font-bold text-accent"
                    : isDone
                    ? "text-neutral-800 font-medium"
                    : "text-neutral-400"
                }`}
              >
                {getCustomerOrderStatusLabel(step)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
