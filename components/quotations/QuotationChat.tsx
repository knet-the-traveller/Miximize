"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getQuotationMessagesAction, sendQuotationMessageAction } from "@/lib/actions/quotations";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

export function QuotationChat({ quotationId }: { quotationId: string }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const loadMessages = async () => {
    const result = await getQuotationMessagesAction(quotationId);
    if (result.success) setMessages(result.messages || []);
    setLoading(false);
  };

  useEffect(() => {
    loadMessages();
  }, [quotationId]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    const result = await sendQuotationMessageAction(quotationId, body);
    setSending(false);
    if (!result.success) {
      toast.error(result.error || "Could not send message.");
      return;
    }
    setMessages((current) => [...current, result.message]);
    setBody("");
  };

  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><MessageCircle className="h-4 w-4" /></div>
        <div><h2 className="text-sm font-bold text-slate-900">Chat with Miximize</h2><p className="mt-0.5 text-xs text-slate-500">Ask about pricing, artwork, or delivery. The team will reply here.</p></div>
      </div>
      <div className="min-h-24 max-h-64 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-3">
        {loading ? <p className="py-5 text-center text-xs text-slate-400">Loading conversation…</p> : messages.length === 0 ? <p className="py-5 text-center text-xs text-slate-500">No messages yet. Start the conversation below.</p> : messages.map((message) => {
          const mine = message.senderRole === "customer";
          return <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${mine ? "bg-primary text-white" : "border border-slate-200 bg-white text-slate-700"}`}><p className="whitespace-pre-wrap">{message.body}</p><p className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-slate-400"}`}>{mine ? "You" : "Miximize team"} · {formatDate(message.createdAt)}</p></div></div>;
        })}
      </div>
      <form onSubmit={send} className="flex items-end gap-2"><Textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder="Write a message…" className="min-h-10 text-xs" /><Button type="submit" size="icon" disabled={sending || !body.trim()} aria-label="Send message"><Send className="h-4 w-4" /></Button></form>
    </section>
  );
}
