"use client";

import React, { useState } from "react";
import { MessageSquare, X, Send, Sparkles, HelpCircle, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AssistantWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<
    { role: "assistant" | "user"; text: string; recommendations?: any[] }[]
  >([
    {
      role: "assistant",
      text: "👋 Hi! I'm the Miximize Marketing Assistant. Need gift recommendations based on your event, budget, or quantity? Or have questions about MOQs and lead times?",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setIsLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: data.reply,
            recommendations: data.recommendations,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: "I couldn't process your question right now. You can reach our sales team directly at miximizemarketing@gmail.com or submit an inquiry.",
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "I'm having trouble connecting right now. Please browse our Products page or contact support directly.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-3 right-3 sm:bottom-6 sm:right-6 z-50 print:hidden">
      {/* Floating Toggle Button */}
      {!isOpen && (
        <Button
          onClick={() => setIsOpen(true)}
          className="rounded-full h-14 w-14 bg-primary text-white shadow-xl hover:bg-primary/90 flex items-center justify-center p-0 transition-transform hover:scale-105"
          aria-label="Open AI Assistant"
        >
          <MessageSquare className="w-6 h-6 text-white" />
        </Button>
      )}

      {/* Floating Chat Modal */}
      {isOpen && (
        <div className="w-[calc(100vw-1.5rem)] sm:w-[380px] h-[520px] max-h-[calc(100dvh-2rem)] bg-white rounded-2xl shadow-2xl border flex flex-col overflow-hidden animate-in zoom-in-95">
          {/* Header */}
          <div className="bg-primary px-4 py-3 flex items-center justify-between text-white">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                <MessageSquare className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Miximize Marketing Assistant</h3>
                <p className="text-[10px] text-neutral-200">Grounded in Miximize Marketing catalog & FAQs</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-white/80 hover:text-white p-1 rounded-md"
              aria-label="Close Assistant"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-primary text-white rounded-br-none"
                      : "bg-white text-neutral-800 border shadow-sm rounded-bl-none"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{m.text.replace(/\*\*/g, "")}</p>
                </div>

                {/* Product recommendations cards if any */}
                {m.recommendations && m.recommendations.length > 0 && (
                  <div className="w-full mt-2 space-y-1.5">
                    {m.recommendations.map((rec: any, rIdx: number) => (
                      <div
                        key={rIdx}
                        className="bg-white border rounded-lg p-2.5 shadow-sm flex items-center justify-between gap-2"
                      >
                        <div className="truncate">
                          <p className="font-semibold text-neutral-900 truncate">
                            {rec.productName || rec.name}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            ₱{rec.unitPrice}/pc • {rec.reasons?.[0] || "Recommended"}
                          </p>
                        </div>
                        <a
                          href={`/products/${rec.productId || rec.id}`}
                          className="shrink-0 text-primary hover:underline font-medium text-[11px] flex items-center gap-0.5"
                        >
                          View <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {isLoading && (
              <div className="flex items-center gap-1.5 text-neutral-400 text-xs pl-2">
                <span className="w-2 h-2 rounded-full bg-neutral-400 animate-pulse"></span>
                <span className="w-2 h-2 rounded-full bg-neutral-400 animate-pulse delay-150"></span>
                <span className="w-2 h-2 rounded-full bg-neutral-400 animate-pulse delay-300"></span>
                <span className="ml-1 text-[11px]">Thinking...</span>
              </div>
            )}
          </div>

          {/* Quick suggestions */}
          <div className="px-3 py-1.5 bg-neutral-100 border-t flex gap-1.5 overflow-x-auto text-[10px]">
            <button
              onClick={() => setInput("100 pcs for a company seminar, budget 20,000")}
              className="shrink-0 bg-white border rounded-sm px-2.5 py-1 text-neutral-600 hover:border-primary hover:text-primary"
            >
              💼 100 pcs Seminar (₱20k)
            </button>
            <button
              onClick={() => setInput("What is the minimum order quantity?")}
              className="shrink-0 bg-white border rounded-sm px-2.5 py-1 text-neutral-600 hover:border-primary hover:text-primary"
            >
              ❓ MOQ details
            </button>
            <button
              onClick={() => setInput("How does logo printing work?")}
              className="shrink-0 bg-white border rounded-sm px-2.5 py-1 text-neutral-600 hover:border-primary hover:text-primary"
            >
              🎨 Logo printing
            </button>
          </div>

          {/* Input Form */}
          <form onSubmit={handleSend} className="p-2.5 border-t bg-white flex gap-2 items-center">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about gifts, budget, FAQs..."
              className="text-xs h-9 focus-visible:ring-1"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 inline-flex items-center justify-center text-neutral-700 hover:text-neutral-900 disabled:opacity-40 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}