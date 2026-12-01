"use server";

import { db } from "@/lib/db";
import { uploads } from "@/lib/db/schema";
import { createPresignedUpload, createPresignedDownload } from "@/lib/storage";
import { presignedUploadRequestSchema, saveUploadRecordSchema } from "@/lib/validators/uploads";
import { getSessionProfile } from "@/lib/auth/server";
import { eq } from "drizzle-orm";

/**
 * Server action to request a secure presigned upload URL for direct S3 upload.
 */
export async function getPresignedUploadUrlAction(data: {
  fileName: string;
  contentType: string;
  fileSize: number;
  category: "logo" | "reference" | "proof_of_payment" | "mockup";
}) {
  const parsed = presignedUploadRequestSchema.safeParse(data);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Validation failed for upload request.",
    };
  }

  try {
    const { uploadUrl, objectKey } = await createPresignedUpload(parsed.data);
    return {
      success: true,
      uploadUrl,
      objectKey,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to generate presigned upload URL.",
    };
  }
}

/**
 * Server action to save file metadata to the database after client uploads directly to S3.
 */
export async function recordUploadAction(data: {
  objectKey: string;
  fileName: string;
  fileSize: number;
  contentType: string;
  category: "logo" | "reference" | "proof_of_payment" | "mockup";
}) {
  const parsed = saveUploadRecordSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: "Invalid upload metadata." };
  }

  try {
    const { user } = await getSessionProfile();
    const inserted = await db
      .insert(uploads)
      .values({
        ownerId: user?.id || null,
        objectKey: parsed.data.objectKey,
        fileName: parsed.data.fileName,
        fileSize: parsed.data.fileSize,
        contentType: parsed.data.contentType,
        category: parsed.data.category,
      })
      .returning();

    return {
      success: true,
      upload: inserted[0],
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to record upload in database.",
    };
  }
}

/**
 * Generates a short-lived download URL with authorization checks.
 */
export async function getDownloadUrlAction(objectKey: string) {
  try {
    const { user } = await getSessionProfile();
    const record = await db
      .select()
      .from(uploads)
      .where(eq(uploads.objectKey, objectKey));

    if (record.length > 0 && record[0].ownerId) {
      const isOwner = user && user.id === record[0].ownerId;
      const isStaff = user && (user.role === "admin" || user.role === "owner");
      if (!isOwner && !isStaff) {
        return { success: false, error: "Unauthorized to access this private object." };
      }
    }

    const downloadUrl = await createPresignedDownload(objectKey, 900);
    return {
      success: true,
      url: downloadUrl,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Failed to create download URL.",
    };
  }
}
