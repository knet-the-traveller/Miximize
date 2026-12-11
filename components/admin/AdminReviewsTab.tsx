"use client";

import React, { useMemo, useState } from "react";
import { AdminPagination } from "./AdminPagination";
import { usePagination } from "@/hooks/use-pagination";
import { Camera, Eye, EyeOff, Loader2, Search, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import {
  removeOrderReviewCommentAction,
  removeOrderReviewPhotoAction,
  setOrderReviewVisibilityAction,
} from "@/lib/actions/order-admin";
import { ReviewPhotoGallery } from "@/components/reviews/ReviewPhotoGallery";
import type { ChatAttachment } from "@/lib/db/schema";

interface AdminReviewsTabProps {
  ordersList: any[];
  setOrdersList: React.Dispatch<React.SetStateAction<any[]>>;
}

function isReviewPublished(rev: any): boolean {
  return rev?.approvedForPublic === true && !rev?.commentRemovedAt;
}

export function AdminReviewsTab({ ordersList, setOrdersList }: AdminReviewsTabProps) {
  const [search, setSearch] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState<
    "all" | "published" | "hidden" | "removed"
  >("all");
  const [ratingFilter, setRatingFilter] = useState<"all" | "5" | "4" | "low">("all");
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [removingPhotoUrl, setRemovingPhotoUrl] = useState<string | null>(null);

  const reviewedOrders = useMemo(() => {
    return ordersList
      .filter((o) => o.customerReview && Number(o.customerReview.rating) >= 1)
      .sort((a, b) => {
        const aTime = new Date(a.customerReview?.submittedAt || a.updatedAt || 0).getTime();
        const bTime = new Date(b.customerReview?.submittedAt || b.updatedAt || 0).getTime();
        return bTime - aTime;
      });
  }, [ordersList]);

  const { totalCount, averageRating, publishedCount, hiddenCount } = useMemo(() => {
    const count = reviewedOrders.length;
    const avg =
      count > 0
        ? Math.round(
            (reviewedOrders.reduce((sum, o) => sum + Number(o.customerReview?.rating || 0), 0) /
              count) *
              10
          ) / 10
        : 0;
    const pub = reviewedOrders.filter((o) => isReviewPublished(o.customerReview)).length;
    return {
      totalCount: count,
      averageRating: avg,
      publishedCount: pub,
      hiddenCount: count - pub,
    };
  }, [reviewedOrders]);

  const filteredReviews = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reviewedOrders.filter((o) => {
      const rev = o.customerReview;
      const matchesSearch =
        !query ||
        o.id?.toLowerCase().includes(query) ||
        o.customerName?.toLowerCase().includes(query) ||
        o.company?.toLowerCase().includes(query) ||
        rev.comment?.toLowerCase().includes(query);

      const isPublished = isReviewPublished(rev);

      const matchesVisibility =
        visibilityFilter === "all" ||
        (visibilityFilter === "published" && isPublished) ||
        (visibilityFilter === "hidden" && !isPublished && !rev.commentRemovedAt) ||
        (visibilityFilter === "removed" && Boolean(rev.commentRemovedAt));

      const rating = Number(rev.rating || 0);
      const matchesRating =
        ratingFilter === "all" ||
        (ratingFilter === "5" && rating === 5) ||
        (ratingFilter === "4" && rating === 4) ||
        (ratingFilter === "low" && rating <= 3);

      return matchesSearch && matchesVisibility && matchesRating;
    });
  }, [reviewedOrders, search, visibilityFilter, ratingFilter]);

  // Pages are cut from the full filtered list. Changing the search or either filter
  // returns to page 1.
  const pagination = usePagination(filteredReviews, {
    resetKey: `${visibilityFilter}|${ratingFilter}|${search.trim().toLowerCase()}`,
  });

  const handleTogglePublic = async (order: any, nextApproved: boolean) => {
    setBusyOrderId(order.id);
    try {
      const res = await setOrderReviewVisibilityAction(order.id, nextApproved);
      if (res.success) {
        toast.success(
          nextApproved
            ? `Review for ${order.id} is now featured on the homepage.`
            : `Review for ${order.id} hidden from the homepage.`
        );
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, customerReview: (res as any).customerReview } : o
          )
        );
      } else {
        toast.error(res.error || "Failed to update testimonial visibility.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update testimonial visibility.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRemoveComment = async (order: any) => {
    if (
      !confirm(
        `Remove the customer's review comment on order ${order.id}? Its numeric star rating will still count toward the overall store rating, and the comment will be permanently cleared.`
      )
    ) {
      return;
    }

    setBusyOrderId(order.id);
    try {
      const res = await removeOrderReviewCommentAction(order.id);
      if (res.success) {
        toast.success(`Review comment removed from ${order.id}.`);
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  customerReview: (res as any).customerReview,
                  history: (res as any).history || o.history,
                }
              : o
          )
        );
      } else {
        toast.error(res.error || "Failed to remove review comment.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove review comment.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRemovePhoto = async (order: any, photo: ChatAttachment) => {
    if (
      !confirm(
        `Remove this customer review photo from order ${order.id}? It will be permanently deleted from storage.`
      )
    ) {
      return;
    }

    setRemovingPhotoUrl(photo.url);
    try {
      const res = await removeOrderReviewPhotoAction(order.id, photo.url);
      if (res.success) {
        toast.success(`Review photo removed from ${order.id}.`);
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  customerReview: (res as any).customerReview,
                  history: (res as any).history || o.history,
                }
              : o
          )
        );
      } else {
        toast.error(res.error || "Failed to remove review photo.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove review photo.");
    } finally {
      setRemovingPhotoUrl(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">
          Reviews &amp; Testimonials
        </h1>
        <p className="text-sm text-neutral-500">
          All customer ratings count toward your total store score. Select which appropriate
          reviews should appear publicly on the homepage.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Overall Customer Rating
          </div>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-2xl font-extrabold text-neutral-900">
              {totalCount > 0 ? averageRating.toFixed(1) : "—"}
            </span>
            <span className="text-xs text-neutral-500">/ 5</span>
            <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            Based on {totalCount} verified {totalCount === 1 ? "order" : "orders"}
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Featured on Homepage
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-2">{publishedCount}</div>
          <div className="text-xs text-neutral-400 mt-1">
            Approved testimonials shown publicly
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 shadow-sm">
          <div className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
            Internal / Hidden
          </div>
          <div className="text-2xl font-extrabold text-neutral-800 mt-2">{hiddenCount}</div>
          <div className="text-xs text-neutral-400 mt-1">
            Not displayed as public testimonials
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search by order ID, customer, company, or comment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
        </div>
        <select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value as any)}
          className="w-full sm:w-48 py-2 px-3 border border-neutral-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
        >
          <option value="all">All Reviews</option>
          <option value="published">Featured on Homepage</option>
          <option value="hidden">Internal / Hidden</option>
          <option value="removed">Comment Removed</option>
        </select>
        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value as any)}
          className="w-full sm:w-40 py-2 px-3 border border-neutral-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
        >
          <option value="all">All Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="low">3 Stars &amp; Below</option>
        </select>
      </div>

      {/* Reviews List */}
      <div className="space-y-3">
        {filteredReviews.length === 0 ? (
          <div className="bg-white rounded-xl border border-neutral-200 p-10 text-center text-xs text-neutral-500">
            {totalCount === 0
              ? "No customer order reviews have been submitted yet. Reviews appear here once customers confirm delivery."
              : "No reviews match your current filters."}
          </div>
        ) : (
          pagination.pageItems.map((order) => {
            const rev = order.customerReview;
            const commentText = (rev.comment || "").trim();
            const reviewPhotos: ChatAttachment[] = Array.isArray(rev.photos) ? rev.photos : [];
            const isPublished = isReviewPublished(rev);
            const isBusy = busyOrderId === order.id;

            const handleRemovePhoto = async (order: any, photo: ChatAttachment) => {
    if (
      !confirm(
        `Remove this customer review photo from order ${order.id}? It will be permanently deleted from storage.`
      )
    ) {
      return;
    }

    setRemovingPhotoUrl(photo.url);
    try {
      const res = await removeOrderReviewPhotoAction(order.id, photo.url);
      if (res.success) {
        toast.success(`Review photo removed from ${order.id}.`);
        setOrdersList((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  customerReview: (res as any).customerReview,
                  history: (res as any).history || o.history,
                }
              : o
          )
        );
      } else {
        toast.error(res.error || "Failed to remove review photo.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove review photo.");
    } finally {
      setRemovingPhotoUrl(null);
    }
  };

  return (
              <div
                key={order.id}
                className="bg-white rounded-xl border border-neutral-200 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-neutral-900">{order.id}</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= Number(rev.rating)
                              ? "fill-amber-400 text-amber-500"
                              : "text-neutral-300"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-semibold text-neutral-700">
                      ({rev.rating}/5)
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-sm font-semibold uppercase tracking-wider ${
                        isPublished
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : rev.commentRemovedAt
                          ? "bg-red-50 text-red-700 border border-red-200"
                          : "bg-neutral-100 text-neutral-600 border border-neutral-200"
                      }`}
                    >
                      {isPublished
                        ? "Featured on Homepage"
                        : rev.commentRemovedAt
                        ? "Comment Removed"
                        : "Hidden (Internal Only)"}
                    </span>
                    {reviewPhotos.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-sm font-semibold bg-neutral-100 text-neutral-700 border border-neutral-200">
                        <Camera className="w-3 h-3 text-neutral-500" />
                        {reviewPhotos.length} {reviewPhotos.length === 1 ? "photo" : "photos"}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-neutral-600">
                    <strong className="text-neutral-900">{order.customerName}</strong>
                    {order.company ? ` · ${order.company}` : ""}
                    <span className="text-neutral-400 mx-1.5">·</span>
                    <span>{formatDate(rev.submittedAt || order.updatedAt)}</span>
                  </div>

                  {commentText ? (
                    <p className="text-sm text-neutral-800 bg-neutral-50 border border-neutral-200 rounded-lg p-3 leading-relaxed break-words">
                      &ldquo;{commentText}&rdquo;
                    </p>
                  ) : (
                    <p className="text-xs text-neutral-400 italic">
                      {rev.commentRemovedAt
                        ? `Comment removed by ${rev.commentRemovedBy || "admin"}.`
                        : "Customer submitted a star rating without a written comment."}
                    </p>
                  )}

                  {reviewPhotos.length > 0 && (
                    <ReviewPhotoGallery
                      photos={reviewPhotos}
                      size="md"
                      removable
                      removingUrl={removingPhotoUrl}
                      onRemovePhoto={(photo) => handleRemovePhoto(order, photo)}
                    />
                  )}
                </div>

                <div className="flex flex-wrap lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
                  {!rev.commentRemovedAt && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTogglePublic(order, !isPublished)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-50 ${
                        isPublished
                          ? "bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-100"
                          : "bg-neutral-900 text-white border-neutral-900 hover:bg-neutral-800"
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isPublished ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {isPublished ? "Hide from Homepage" : "Feature on Homepage"}
                    </button>
                  )}

                  {commentText && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveComment(order)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-600 hover:text-white rounded-lg transition-colors disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Remove Comment
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <AdminPagination
        pagination={pagination}
        noun="reviews"
        className="rounded-xl border border-neutral-200 bg-white"
      />
    </div>
  );
}
