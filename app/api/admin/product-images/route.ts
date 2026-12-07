import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { requireAdmin } from "@/lib/auth/server";
import { isCloudinaryConfigured, uploadToCloudinary } from "@/lib/cloudinary";
import { verifyMagicBytes } from "@/lib/upload-validation";

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json(
      { success: false, error: "Forbidden: Admin privileges required." },
      { status: 403 }
    );
  }

  try {
    const formData = await req.formData();
    const files = formData.getAll("files").filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { success: false, error: "No image files provided." },
        { status: 400 }
      );
    }

    const useCloudinary = isCloudinaryConfigured();

    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type)) {
        return NextResponse.json(
          {
            success: false,
            error: `Unsupported file type "${file.type}". Use PNG, JPG, WEBP, or GIF.`,
          },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          {
            success: false,
            error: `File "${file.name}" exceeds the 5 MB limit.`,
          },
          { status: 400 }
        );
      }

      const magic = await verifyMagicBytes(file, false);
      if (!magic.valid) {
        return NextResponse.json(
          {
            success: false,
            error: `File "${file.name}" is not a valid image file.`,
          },
          { status: 400 }
        );
      }
    }

    let uploadDir: string | null = null;
    if (!useCloudinary) {
      uploadDir = path.join(process.cwd(), "public", "product_pictures", "custom");
      await mkdir(uploadDir, { recursive: true });
    }

    const urls = await Promise.all(
      files.map(async (file) => {
        if (useCloudinary) {
          const uploaded = await uploadToCloudinary(file, "miximize/products");
          return uploaded.secureUrl;
        }
        const ext = path.extname(file.name) || ".jpg";
        const base = path
          .basename(file.name, ext)
          .replace(/[^a-zA-Z0-9_-]/g, "-")
          .slice(0, 40);
        const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${base}${ext}`;
        const buffer = Buffer.from(await file.arrayBuffer());
        await writeFile(path.join(uploadDir!, filename), buffer);
        return `/product_pictures/custom/${filename}`;
      })
    );

    return NextResponse.json({ success: true, urls });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to upload product images." },
      { status: 500 }
    );
  }
}
