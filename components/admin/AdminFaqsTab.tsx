"use client";

import React, { useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { saveFaqAction, deleteFaqAction } from "@/lib/actions/admin";

interface AdminFaqsTabProps {
  faqsList: any[];
  setFaqsList: React.Dispatch<React.SetStateAction<any[]>>;
}

export function AdminFaqsTab({ faqsList, setFaqsList }: AdminFaqsTabProps) {
  const [faqSearch, setFaqSearch] = useState("");
  const [activeFaqDialog, setActiveFaqDialog] = useState(false);
  const [faqForm, setFaqForm] = useState({
    id: "",
    category: "Ordering & Quotations",
    question: "",
    keywords: "",
    answer: "",
  });

  const handleSaveFaq = async () => {
    if (!faqForm.question || !faqForm.answer) {
      toast.error("Question and answer are required");
      return;
    }
    const keywords = faqForm.keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    const res = await saveFaqAction({
      id: faqForm.id || undefined,
      category: faqForm.category,
      question: faqForm.question,
      keywords,
      answer: faqForm.answer,
    });

    if (res.success) {
      toast.success(faqForm.id ? "FAQ updated!" : "New FAQ added!");
      if (faqForm.id) {
        setFaqsList((prev) =>
          prev.map((f) =>
            f.id === faqForm.id
              ? {
                  ...f,
                  category: faqForm.category,
                  question: faqForm.question,
                  keywords,
                  answer: faqForm.answer,
                }
              : f
          )
        );
      } else {
        setFaqsList((prev) => [
          ...prev,
          {
            id: `faq-${Date.now()}`,
            category: faqForm.category,
            question: faqForm.question,
            keywords,
            answer: faqForm.answer,
          },
        ]);
      }
      setActiveFaqDialog(false);
    } else {
      toast.error(res.error || "Failed to save FAQ");
    }
  };

  const handleDeleteFaq = async (faqId: string) => {
    if (!confirm("Are you sure you want to delete this FAQ?")) return;
    const res = await deleteFaqAction(faqId);
    if (res.success) {
      toast.success("FAQ removed");
      setFaqsList((prev) => prev.filter((f) => f.id !== faqId));
    } else {
      toast.error(res.error || "Failed to delete FAQ");
    }
  };

  const filteredFaqs = faqsList.filter((f) => {
    const query = faqSearch.toLowerCase();
    return (
      f.question?.toLowerCase().includes(query) ||
      f.answer?.toLowerCase().includes(query) ||
      (f.keywords || []).some((k: string) => k.toLowerCase().includes(query))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-neutral-900">AI Knowledge Base FAQs</h1>
          <p className="text-sm text-neutral-500">
            Manage the exact grounded question-and-answer pairs used by the customer-facing AI Assistant.
          </p>
        </div>
        <button
          onClick={() => {
            setFaqForm({
              id: "",
              category: "Ordering & Quotations",
              question: "",
              keywords: "",
              answer: "",
            });
            setActiveFaqDialog(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" /> Add New FAQ
        </button>
      </div>

      {/* Search Input */}
      <div className="bg-white">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search FAQ questions, answers, or keywords..."
            value={faqSearch}
            onChange={(e) => setFaqSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900"
          />
        </div>
      </div>

      {/* FAQs List */}
      <div className="space-y-3">
        {filteredFaqs.map((faq) => (
          <div
            key={faq.id}
            className="bg-white p-5 rounded-xl border border-neutral-200 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-4"
          >
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-white border border-neutral-900 text-neutral-900">
                  {faq.category}
                </span>
                <span className="text-xs text-neutral-400 font-mono">{faq.id}</span>
              </div>
              <h3 className="font-bold text-neutral-900 text-sm">{faq.question}</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">{faq.answer}</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {(faq.keywords || []).map((kw: string, i: number) => (
                  <span
                    key={i}
                    className="text-[10px] bg-neutral-100 text-neutral-500 px-1.5 py-0.5 rounded"
                  >
                    #{kw}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  setFaqForm({
                    id: faq.id,
                    category: faq.category,
                    question: faq.question,
                    keywords: (faq.keywords || []).join(", "),
                    answer: faq.answer,
                  });
                  setActiveFaqDialog(true);
                }}
                className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleDeleteFaq(faq.id)}
                className="p-1.5 text-neutral-400 hover:text-destructive hover:bg-neutral-100 rounded"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal: FAQ CRUD */}
      {activeFaqDialog && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-neutral-900">
                {faqForm.id ? "Edit Knowledge FAQ" : "Add New Knowledge FAQ"}
              </h3>
              <button
                onClick={() => setActiveFaqDialog(false)}
                className="text-neutral-400 hover:text-neutral-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-600 font-medium mb-1">Category</label>
                <select
                  value={faqForm.category}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full p-2 border border-neutral-300 rounded text-xs bg-white"
                >
                  <option value="Ordering & Quotations">Ordering &amp; Quotations</option>
                  <option value="Minimum Orders & Pricing">Minimum Orders &amp; Pricing</option>
                  <option value="Customization & Branding">Customization &amp; Branding</option>
                  <option value="Lead Time & Production">Lead Time &amp; Production</option>
                  <option value="Shipping & Delivery">Shipping &amp; Delivery</option>
                  <option value="Payment & Billing">Payment &amp; Billing</option>
                  <option value="Samples & Mock-ups">Samples &amp; Mock-ups</option>
                </select>
              </div>

              <div>
                <label className="block text-neutral-600 font-medium mb-1">Question</label>
                <input
                  type="text"
                  value={faqForm.question}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, question: e.target.value }))}
                  placeholder="e.g. Do you accept rush orders?"
                  className="w-full p-2 border border-neutral-300 rounded text-xs"
                />
              </div>

              <div>
                <label className="block text-neutral-600 font-medium mb-1">
                  Keywords (comma separated for AI matching)
                </label>
                <input
                  type="text"
                  value={faqForm.keywords}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, keywords: e.target.value }))}
                  placeholder="e.g. rush, urgent, express, turnaround"
                  className="w-full p-2 border border-neutral-300 rounded text-xs"
                />
              </div>

              <div>
                <label className="block text-neutral-600 font-medium mb-1">Answer</label>
                <textarea
                  rows={4}
                  value={faqForm.answer}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, answer: e.target.value }))}
                  placeholder="Provide precise, factual details."
                  className="w-full p-2 border border-neutral-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveFaqDialog(false)}
                className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveFaq}
                className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-lg shadow-sm"
              >
                Save FAQ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
