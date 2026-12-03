"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { getOrderMessagesAction, sendOrderMessageAction } from "@/lib/actions/orders";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import type { ChatAttachment } from "@/lib/db/schema";
import { toast } from "sonner";

export function OrderChat({ orderId, accessToken }: { orderId: string; accessToken?: string | null }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [referenceImages, setReferenceImages] = useState<ChatAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [closedError, setClosedError] = useState<string | null>(null);

  const loadMessages = async () => {
    const result = await getOrderMessagesAction(orderId, accessToken);
    if (result.success) {
      setMessages(result.messages || []);
      setReferenceImages(result.referenceImages || []);
      setClosedError(null);
    } else if ((result as any).closed) {
      setClosedError(result.error || "This order is closed. Chat is no longer available.");
    }
    setLoading(false);
  };

  useEffect(() => {
    loadMessages();
  }, [orderId]);

  const handleSend = async (body: string, attachments: ChatAttachment[]) => {
    if (closedError) return false;
    const result = await sendOrderMessageAction(orderId, body, accessToken, attachments);
    if (!result.success) {
      if ((result as any).closed) {
        setClosedError(result.error || "This order is closed.");
      }
      toast.error(result.error || "Could not send message.");
      return false;
    }
    setMessages((current) => [...current, result.message]);
    return true;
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
          <p className="text-xs text-slate-500 mt-0.5">
            Ask about your order, delivery, artwork, or payment. You can attach reference images too.
          </p>
        </div>
      </div>

      <ChatThreadPanel
        kind="order"
        entityId={orderId}
        accessToken={accessToken}
        viewerRole="customer"
        otherPartyLabel="Miximize team"
        messages={messages}
        referenceImages={referenceImages}
        loading={loading}
        emptyText="No messages yet. Send a message or reference image and the team will reply here."
        onSendMessage={handleSend}
      />
    </section>
  );
}
