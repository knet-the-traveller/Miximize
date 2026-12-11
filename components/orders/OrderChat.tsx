"use client";

import { getOrderMessagesAction, sendOrderMessageAction } from "@/lib/actions/orders";
import { FloatingChat } from "@/components/chat/FloatingChat";

/**
 * Chat for an order, shown as a floating button that opens a slide-out panel.
 * Messaging, uploads and realtime are unchanged: this only changes how the chat is displayed.
 */
export function OrderChat({
  orderId,
  accessToken,
  onOrderUpdated,
}: {
  orderId: string;
  accessToken?: string | null;
  onOrderUpdated?: () => void;
}) {
  return (
    <FloatingChat
      kind="order"
      entityId={orderId}
      accessToken={accessToken}
      title="Miximize Marketing"
      subtitle={`Order ${orderId}`}
      emptyText="No messages yet. Ask about your order, delivery, artwork, or payment, or send a reference image, and the team will reply here."
      logLabel="OrderChat"
      loadMessages={getOrderMessagesAction}
      sendMessage={sendOrderMessageAction}
      onEntityUpdated={onOrderUpdated}
    />
  );
}
