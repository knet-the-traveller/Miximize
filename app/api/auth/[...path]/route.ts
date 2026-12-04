import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

const handler = auth.handler();

export const { GET, PUT, DELETE, PATCH } = handler;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  if (Array.isArray(path) && path[0] === "sign-up") {
    return NextResponse.json(
      { error: "Public account registration is disabled. Contact an administrator." },
      { status: 403 }
    );
  }
  return handler.POST(req, context);
}
