"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const EVENT_OPTIONS = [
  "Company Seminar / Workshop",
  "Corporate Conference / Summit",
  "Company Anniversary / Gala",
  "Employee Onboarding Kit",
  "Year-End / Holiday Giveaway",
  "VIP Client Appreciation",
  "Trade Show / Exhibition Booth",
  "Team Building & Sportsfest",
  "Others",
] as const;

interface ProductEventFieldsProps {
  eventType: string;
  eventTypeOther: string;
  eventTypeOtherError: string | null;
  otherInputRef: React.RefObject<HTMLInputElement | null>;
  onEventTypeChange: (val: string) => void;
  onEventTypeOtherChange: (val: string) => void;
}

export function ProductEventFields({
  eventType,
  eventTypeOther,
  eventTypeOtherError,
  otherInputRef,
  onEventTypeChange,
  onEventTypeOtherChange,
}: ProductEventFieldsProps) {
  return (
    <div className="space-y-3 pt-1">
      <div className="space-y-1.5">
        <Label
          htmlFor="eventType"
          className="text-xs font-semibold uppercase tracking-[0.12em] text-neutral-900"
        >
          Intended Corporate Event *
        </Label>
        <Select value={eventType} onValueChange={onEventTypeChange}>
          <SelectTrigger id="eventType" className="text-xs h-10 bg-white border-neutral-200">
            <SelectValue placeholder="Select your event" />
          </SelectTrigger>
          <SelectContent>
            {EVENT_OPTIONS.map((opt) => (
              <SelectItem key={opt} value={opt} className="text-xs">
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {eventType === "Others" && (
        <div className="space-y-1.5 p-3.5 bg-white border border-neutral-200">
          <Label htmlFor="eventTypeOther" className="text-xs font-semibold text-neutral-900">
            Please specify your event *
          </Label>
          <Input
            ref={otherInputRef}
            id="eventTypeOther"
            placeholder="e.g., Product launch, Charity run, Graduation"
            value={eventTypeOther}
            onChange={(e) => onEventTypeOtherChange(e.target.value)}
            maxLength={60}
            className="text-xs bg-white border-neutral-200"
            required
          />
          {eventTypeOtherError && (
            <p className="text-[11px] text-destructive font-medium mt-1">
              {eventTypeOtherError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
