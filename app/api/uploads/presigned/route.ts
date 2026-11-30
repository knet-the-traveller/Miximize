import { NextResponse } from "next/server";
import { getPresignedUploadUrlAction } from "@/lib/actions/uploads";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await getPresignedUploadUrlAction(body);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
