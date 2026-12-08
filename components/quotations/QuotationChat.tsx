"use client";

import { getQuotationMessagesAction, sendQuotationMessageAction } from "@/lib/actions/quotations";
import { EntityChat } from "@/components/chat/EntityChat";

export function QuotationChat({
  quotationId,
  accessToken,
  onQuotationUpdated,
}: {
  quotationId: string;
  accessToken?: string | null;
  onQuotationUpdated?: () => void;
}) {
  return (
    <EntityChat
      kind="quotation"
      entityId={quotationId}
      accessToken={accessToken}
      title="Chat with Miximize Marketing"
      subtitle="Ask about pricing, artwork, or delivery. You can send images here and our team will reply."
      emptyText="No messages yet. Start the conversation or send an image below."
      sectionClassName="mb-8 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-sm space-y-4"
      logLabel="QuotationChat"
      loadMessages={getQuotationMessagesAction}
      sendMessage={sendQuotationMessageAction}
      onEntityUpdated={onQuotationUpdated}
    />
  );
}
