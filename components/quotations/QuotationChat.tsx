"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { getQuotationMessagesAction, sendQuotationMessageAction } from "@/lib/actions/quotations";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import type { ChatAttachment } from "@/lib/db/schema";
import { toast } from "sonner";

export function QuotationChat({ quotationId, accessToken }: { quotationId: string; accessToken?: string | null }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [referenceImages, setReferenceImages] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      const result = await getQuotationMessagesAction(quotationId, accessToken);
      if (cancelled) return;
      if (result.success) {
        setMessages(result.messages || []);
        setReferenceImages(result.referenceImages || []);
      }
      setLoading(false);
    };

    loadInitial();

    const params = new URLSearchParams({ kind: "quotation", entityId: quotationId });
    if (accessToken) params.set("accessToken", accessToken);
    const es = new EventSource(`/api/chat/stream?${params.toString()}`);

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (!payload?.message?.id) return;
        setMessages((current) =>
          current.some((m) => m.id === payload.message.id)
            ? current
            : [...current, payload.message]
        );
      } catch {
        // ignore malformed frames
      }
    };

    return () => {
      cancelled = true;
      es.close();
    };
  }, [quotationId, accessToken]);

  const handleSend = async (body: string, attachments: ChatAttachment[]) => {
    const result = await sendQuotationMessageAction(quotationId, body, accessToken, attachments, "customer");
    if (!result.success || !result.message) {
      toast.error(result.error || "Could not send message.");
      return false;
    }
    const created = result.message;
    setMessages((current) =>
      current.some((m) => m.id === created.id) ? current : [...current, created]
    );
    return true;
  };

  return (
    <section className="mb-8 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MessageCircle className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Chat with Miximize</h2>
          <p className="mt-0.5 text-xs text-neutral-500">
            Ask about pricing, artwork, or delivery. You can send images here and our team will reply.
          </p>
        </div>
      </div>

      <ChatThreadPanel
        kind="quotation"
        entityId={quotationId}
        accessToken={accessToken}
        viewerRole="customer"
        otherPartyLabel="Miximize team"
        messages={messages}
        referenceImages={referenceImages}
        loading={loading}
        emptyText="No messages yet. Start the conversation or send an image below."
        onSendMessage={handleSend}
      />
    </section>
  );
}
