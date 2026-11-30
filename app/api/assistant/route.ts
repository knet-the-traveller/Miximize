import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { message } = await req.json();
    return NextResponse.json({
      reply: `Thank you for your question: "${message}". I can recommend products based on your event, budget, and quantity. Explore our Products catalog for full tiered pricing!`,
      recommendations: [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to process message" }, { status: 500 });
  }
}
