"use client";

import React from "react";
import { Input } from "@/components/ui/input";
import { FieldLabel } from "@/components/products/FieldLabel";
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
    <div className="space-y-3">
      <div className="space-y-1.5">
        <FieldLabel htmlFor="eventType" required>
          Intended Corporate Event
        </FieldLabel>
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
        <div className="space-y-1.5 p-3.5 bg-neutral-50 border border-neutral-200">
          <FieldLabel
            htmlFor="eventTypeOther"
            required
            className="normal-case tracking-normal text-xs"
          >
            Please specify your event
          </FieldLabel>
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
