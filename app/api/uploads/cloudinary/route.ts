import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { uploads } from "@/lib/db/schema";
import { getSessionProfile } from "@/lib/auth/server";
import { hasClientRequestAccess } from "@/lib/auth/client-token";
import { isCloudinaryConfigured, uploadToCloudinary } from "@/lib/cloudinary";
import { checkUploadRateLimit, verifyMagicBytes } from "@/lib/upload-validation";

const ALLOWED_REVIEW_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);
const ALLOWED_IMAGE_TYPES = new Set([
  ...ALLOWED_REVIEW_IMAGE_TYPES,
  "image/gif",
]);
const ALLOWED_TYPES = new Set([...ALLOWED_IMAGE_TYPES, "application/pdf"]);
const ALLOWED_CATEGORIES = new Set([
  "logo",
  "reference",
  "mockup",
  "proof_of_payment",
  "purchase_order",
  "chat",
  "review",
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

    const secFetchSite = req.headers.get("sec-fetch-site");
    if (secFetchSite && secFetchSite === "cross-site") {
      return NextResponse.json(
        { success: false, error: "Cross-site uploads are not allowed." },
        { status: 403 }
      );
    }

    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin && host) {
      try {
        if (new URL(origin).host !== host) {
          return NextResponse.json(
            { success: false, error: "Invalid upload origin." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { success: false, error: "Invalid upload origin." },
          { status: 403 }
        );
      }
    }

    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "anonymous";
    const uaHash = (req.headers.get("user-agent") || "unknown").slice(0, 48);
    if (!checkUploadRateLimit(`${clientIp}:${uaHash}`)) {
      return NextResponse.json(
        { success: false, error: "Too many uploads. Please try again in a few minutes." },
        { status: 429 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const rawCategory = String(formData.get("category") || "reference");
    const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "reference";

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "No file provided." }, { status: 400 });
    }

    const { user } = await getSessionProfile();
    const isStaff = user?.role === "admin" || user?.role === "owner";

    if (category === "chat" || category === "review") {
      if (!isStaff) {
        const kind = String(formData.get("kind") || (category === "review" ? "order" : ""));
        const entityId = String(formData.get("entityId") || "");
        const accessToken = formData.get("accessToken")
          ? String(formData.get("accessToken"))
          : null;
        if ((kind !== "order" && kind !== "quotation") || !entityId) {
          return NextResponse.json(
            {
              success: false,
              error:
                category === "review"
                  ? "Unauthorized review photo upload."
                  : "Unauthorized chat upload.",
            },
            { status: 403 }
          );
        }
        const allowed = await hasClientRequestAccess(kind, entityId, accessToken);
        if (!allowed) {
          return NextResponse.json(
            {
              success: false,
              error:
                category === "review"
                  ? "Unauthorized review photo upload."
                  : "Unauthorized chat upload.",
            },
            { status: 403 }
          );
        }
      }

      if (category === "review") {
        if (!ALLOWED_REVIEW_IMAGE_TYPES.has(file.type.toLowerCase())) {
          return NextResponse.json(
            {
              success: false,
              error: "Review photos must be JPG, PNG, or WEBP images.",
            },
            { status: 400 }
          );
        }
      } else if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
        return NextResponse.json(
          {
            success: false,
            error: "Chat attachments must be images (PNG, JPG, WEBP, or GIF).",
          },
          { status: 400 }
        );
      }
    } else if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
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

    const magic = await verifyMagicBytes(file, category !== "chat" && category !== "review");
    if (
      !magic.valid ||
      (category === "review" &&
        (!magic.detectedType || !ALLOWED_REVIEW_IMAGE_TYPES.has(magic.detectedType)))
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            category === "review"
              ? "File content must be a valid JPG, PNG, or WEBP image."
              : "File content does not match an allowed image or PDF format.",
        },
        { status: 400 }
      );
    }

    const uploaded = await uploadToCloudinary(file, `miximize/${category}`, {
      stripMetadata: category === "review",
    });

    let uploadId: string | null = null;
    try {
      const [inserted] = await db
        .insert(uploads)
        .values({
          ownerId: user?.id || null,
          objectKey: uploaded.secureUrl,
          publicId: uploaded.publicId,
          fileName: file.name,
          fileSize: file.size,
          contentType: magic.detectedType || file.type,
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
      publicId: uploaded.publicId,
      objectKey: uploaded.secureUrl,
      uploadId,
      fileName: file.name,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to upload file." },
      { status: 500 }
    );
  }
}
