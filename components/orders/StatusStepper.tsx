import React from "react";
import { ORDER_STATUSES, OrderStatus } from "@/lib/db/schema";
import { Check, Clock, AlertTriangle, Truck, Package, ShieldCheck, CreditCard, Sparkles } from "lucide-react";

interface StatusStepperProps {
  currentStatus: string;
}

const STEP_ICONS: Record<string, React.ElementType> = {
  "Pending Payment": CreditCard,
  "Payment Confirmed": Check,
  "In Production": Sparkles,
  "Quality Check": ShieldCheck,
  "Ready for Shipping": Package,
  Shipped: Truck,
  Delivered: Check,
};

export function StatusStepper({ currentStatus }: StatusStepperProps) {
  if (currentStatus === "Cancelled") {
    return (
      <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-700 text-xs font-semibold">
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
      <div className="hidden md:flex items-center justify-between relative">
        <div className="absolute top-1/2 left-0 right-0 h-1 bg-slate-200 -translate-y-1/2 z-0" />
        <div
          className="absolute top-1/2 left-0 h-1 bg-emerald-500 -translate-y-1/2 z-0 transition-all duration-500"
          style={{
            width: `${Math.max(0, (currentIndex / (standardSteps.length - 1)) * 100)}%`,
          }}
        />

        {standardSteps.map((step, idx) => {
          const isDone = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const Icon = STEP_ICONS[step] || Clock;

          return (
            <div key={step} className="flex flex-col items-center relative z-10 group">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs ${
                  isDone
                    ? "bg-emerald-600 text-white"
                    : isCurrent
                    ? "bg-amber-500 text-white ring-4 ring-amber-100 scale-110"
                    : "bg-white text-slate-400 border border-slate-300"
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </div>
              <span
                className={`text-[10px] mt-2 font-medium max-w-[80px] text-center leading-tight ${
                  isCurrent
                    ? "font-extrabold text-amber-700"
                    : isDone
                    ? "text-slate-800"
                    : "text-slate-400"
                }`}
              >
                {step}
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
                    ? "bg-emerald-600 text-white"
                    : isCurrent
                    ? "bg-amber-500 text-white ring-2 ring-amber-200"
                    : "bg-slate-100 text-slate-400 border"
                }`}
              >
                {isDone ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
              </div>
              <span
                className={`text-xs ${
                  isCurrent
                    ? "font-bold text-amber-600"
                    : isDone
                    ? "text-slate-800 font-medium"
                    : "text-slate-400"
                }`}
              >
                {step}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
