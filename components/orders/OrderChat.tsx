"use client";

import { getOrderMessagesAction, sendOrderMessageAction } from "@/lib/actions/orders";
import { EntityChat } from "@/components/chat/EntityChat";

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
    <EntityChat
      kind="order"
      entityId={orderId}
      accessToken={accessToken}
      title="Messages with Miximize Marketing"
      subtitle="Ask about your order, delivery, artwork, or payment. You can attach reference images too."
      emptyText="No messages yet. Send a message or reference image and the team will reply here."
      logLabel="OrderChat"
      loadMessages={getOrderMessagesAction}
      sendMessage={sendOrderMessageAction}
      onEntityUpdated={onOrderUpdated}
    />
  );
}
