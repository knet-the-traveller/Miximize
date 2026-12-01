import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { uploads } from "@/lib/db/schema";
import { getSessionProfile } from "@/lib/auth/server";
import { isCloudinaryConfigured, uploadToCloudinary } from "@/lib/cloudinary";

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "application/pdf",
]);
const ALLOWED_CATEGORIES = new Set([
  "logo",
  "reference",
  "mockup",
  "proof_of_payment",
]);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  try {
    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        { success: false, error: "Cloudinary is not configured." },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const rawCategory = String(formData.get("category") || "reference");
    const category = ALLOWED_CATEGORIES.has(rawCategory)
      ? rawCategory
      : "reference";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No file provided." },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: `Unsupported file type "${file.type}". Use PNG, JPG, WEBP, GIF, or PDF.`,
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File size exceeds 5 MB limit." },
        { status: 400 }
      );
    }

    const uploaded = await uploadToCloudinary(file, `miximize/${category}`);

    let uploadId: string | null = null;
    try {
      const { user } = await getSessionProfile();
      const [inserted] = await db
        .insert(uploads)
        .values({
          ownerId: user?.id || null,
          objectKey: uploaded.secureUrl,
          fileName: file.name,
          fileSize: file.size,
          contentType: file.type,
          category,
        })
        .returning({ id: uploads.id });
      uploadId = inserted?.id || null;
    } catch {
      // Non-fatal if uploads metadata table write fails
    }

    return NextResponse.json({
      success: true,
      url: uploaded.secureUrl,
      objectKey: uploaded.secureUrl,
      uploadId,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to upload file." },
      { status: 500 }
    );
  }
}
