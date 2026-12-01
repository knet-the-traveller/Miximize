"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getOrderMessagesAction, sendOrderMessageAction } from "@/lib/actions/orders";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

export function OrderChat({ orderId }: { orderId: string }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [closedError, setClosedError] = useState<string | null>(null);

  const loadMessages = async () => {
    const result = await getOrderMessagesAction(orderId);
    if (result.success) {
      setMessages(result.messages || []);
      setClosedError(null);
    } else if ((result as any).closed) {
      setClosedError(result.error || "This order is closed. Chat is no longer available.");
    }
    setLoading(false);
  };

  useEffect(() => {
    loadMessages();
  }, [orderId]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim() || closedError) return;
    setSending(true);
    const result = await sendOrderMessageAction(orderId, body);
    setSending(false);
    if (!result.success) {
      if ((result as any).closed) {
        setClosedError(result.error || "This order is closed.");
      }
      toast.error(result.error || "Could not send message.");
      return;
    }
    setMessages((current) => [...current, result.message]);
    setBody("");
  };

  if (closedError) {
    return (
      <section className="bg-amber-50 rounded-2xl border border-amber-200 p-6 text-xs text-amber-900">
        {closedError}
      </section>
    );
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <MessageCircle className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900">Messages with Miximize</h2>
          <p className="text-xs text-slate-500 mt-0.5">Ask about your order, delivery, artwork, or payment.</p>
        </div>
      </div>

      <div className="min-h-24 max-h-64 overflow-y-auto rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-3">
        {loading ? (
          <p className="text-xs text-slate-400 text-center py-5">Loading conversation…</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-5">No messages yet. Send a message and the team will reply here.</p>
        ) : messages.map((message) => {
          const mine = message.senderRole === "customer";
          return (
            <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${mine ? "bg-primary text-white" : "bg-white border border-slate-200 text-slate-700"}`}>
                <p className="whitespace-pre-wrap">{message.body}</p>
                <p className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-slate-400"}`}>
                  {mine ? "You" : "Miximize team"} · {formatDate(message.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={send} className="flex gap-2 items-end">
        <Textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder="Write a message…" className="min-h-10 text-xs" />
        <Button type="submit" size="icon" disabled={sending || !body.trim()} aria-label="Send message">
          <Send className="w-4 h-4" />
        </Button>
      </form>
    </section>
  );
}
