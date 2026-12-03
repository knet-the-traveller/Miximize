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

  const loadMessages = async () => {
    const result = await getQuotationMessagesAction(quotationId, accessToken);
    if (result.success) {
      setMessages(result.messages || []);
      setReferenceImages(result.referenceImages || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadMessages();
  }, [quotationId]);

  const handleSend = async (body: string, attachments: ChatAttachment[]) => {
    const result = await sendQuotationMessageAction(quotationId, body, accessToken, attachments);
    if (!result.success) {
      toast.error(result.error || "Could not send message.");
      return false;
    }
    setMessages((current) => [...current, result.message]);
    return true;
  };

  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <MessageCircle className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900">Chat with Miximize</h2>
          <p className="mt-0.5 text-xs text-slate-500">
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
