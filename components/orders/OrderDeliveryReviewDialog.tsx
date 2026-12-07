"use client";

import React, { useState } from "react";
import { CheckCircle2, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { confirmOrderDeliveryAndReviewAction } from "@/lib/actions/orders";

interface OrderDeliveryReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  accessToken?: string | null;
  onCompleted: (review: { rating: number; comment: string; submittedAt: string }) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

export function OrderDeliveryReviewDialog({
  open,
  onOpenChange,
  orderId,
  accessToken,
  onCompleted,
}: OrderDeliveryReviewDialogProps) {
  const [rating, setRating] = useState<number>(5);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [comment, setComment] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      toast.error("Please select a star rating from 1 to 5.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await confirmOrderDeliveryAndReviewAction({
        orderId,
        rating,
        comment,
        accessToken,
      });

      if (res.success && res.review) {
        toast.success("Order delivery confirmed and review submitted! Thank you.");
        onOpenChange(false);
        onCompleted(res.review);
      } else {
        toast.error(res.error || "Failed to submit confirmation and review.");
      }
    } catch (err: any) {
      toast.error(err?.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  };

  const displayRating = hoveredRating || rating;

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            Confirm Order Received &amp; Leave Review
          </DialogTitle>
          <DialogDescription className="text-xs">
            Confirm that you received order <span className="font-mono font-semibold">{orderId}</span> in good condition and rate your experience to mark this order as Completed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-bold text-neutral-800 block">
              How would you rate your order? *
            </Label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= displayRating;
                return (
                  <button
                    key={star}
                    type="button"
                    disabled={submitting}
                    onMouseEnter={() => setHoveredRating(star)}
                    onMouseLeave={() => setHoveredRating(0)}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} star${star === 1 ? "" : "s"}`}
                    className="p-1 focus:outline-none disabled:opacity-50"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        active
                          ? "fill-amber-400 text-amber-500"
                          : "text-neutral-300"
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-xs font-semibold text-neutral-700">
                {RATING_LABELS[displayRating] || ""} ({displayRating}/5)
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="orderReviewComment" className="text-xs font-bold text-neutral-800">
              Review / Feedback (Optional)
            </Label>
            <Textarea
              id="orderReviewComment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={submitting}
              maxLength={1000}
              rows={3}
              placeholder="Share your thoughts on product quality, logo print accuracy, packaging, or delivery..."
              className="text-xs bg-white border-neutral-300"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold gap-1.5"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? "Processing..." : "Confirm Delivery & Submit Review"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
