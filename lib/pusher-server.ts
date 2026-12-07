import Pusher from "pusher";

const globalForPusher = globalThis as unknown as {
  __miximizePusher?: Pusher;
};

export function isPusherConfigured(): boolean {
  return Boolean(
    process.env.PUSHER_APP_ID &&
      process.env.PUSHER_KEY &&
      process.env.PUSHER_SECRET &&
      process.env.PUSHER_CLUSTER
  );
}

export function getPusherServer(): Pusher | null {
  if (!isPusherConfigured()) return null;
  if (!globalForPusher.__miximizePusher) {
    globalForPusher.__miximizePusher = new Pusher({
      appId: process.env.PUSHER_APP_ID!,
      key: process.env.PUSHER_KEY!,
      secret: process.env.PUSHER_SECRET!,
      cluster: process.env.PUSHER_CLUSTER!,
      useTLS: true,
    });
  }
  return globalForPusher.__miximizePusher;
}
