"use client";

import { getQuotationMessagesAction, sendQuotationMessageAction } from "@/lib/actions/quotations";
import { FloatingChat } from "@/components/chat/FloatingChat";

/** Chat for a quotation, shown as a floating button that opens a slide-out panel. */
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
    <FloatingChat
      kind="quotation"
      entityId={quotationId}
      accessToken={accessToken}
      title="Miximize Marketing"
      subtitle={`Quotation ${quotationId}`}
      emptyText="No messages yet. Ask about pricing, artwork, or delivery, or send an image, and our team will reply here."
      logLabel="QuotationChat"
      loadMessages={getQuotationMessagesAction}
      sendMessage={sendQuotationMessageAction}
      onEntityUpdated={onQuotationUpdated}
    />
  );
}
