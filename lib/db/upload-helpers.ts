import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { uploads } from "@/lib/db/schema";

export interface EnsureUploadRecordInput {
  ownerId: string | null;
  objectKey: string;
  publicId?: string | null;
  fileName: string;
  contentType: string;
  category: string;
  fileSize?: number;
}

/**
 * Finds an existing upload row by objectKey or inserts a new one race-safely.
 */
export async function ensureUploadRecord(
  input: EnsureUploadRecordInput
): Promise<typeof uploads.$inferSelect | null> {
  const existing = await db.query.uploads.findFirst({
    where: eq(uploads.objectKey, input.objectKey),
  });
  if (existing) return existing;

  const [inserted] = await db
    .insert(uploads)
    .values({
      ownerId: input.ownerId,
      objectKey: input.objectKey,
      publicId: input.publicId ?? null,
      fileName: input.fileName,
      fileSize: input.fileSize ?? 0,
      contentType: input.contentType,
      category: input.category,
    })
    .onConflictDoNothing({ target: uploads.objectKey })
    .returning();

  if (inserted) return inserted;

  const fallback = await db.query.uploads.findFirst({
    where: eq(uploads.objectKey, input.objectKey),
  });
  return fallback ?? null;
}
