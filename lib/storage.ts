import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const accessKeyId = process.env.AWS_ACCESS_KEY_ID || "demo-access-key";
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || "demo-secret-key";
const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.NEON_OBJECT_STORAGE_ENDPOINT || "https://storage.neon.tech";
const region = process.env.AWS_REGION || "us-east-1";
export const BUCKET_NAME = process.env.NEON_OBJECT_STORAGE_BUCKET || process.env.AWS_S3_BUCKET_NAME || "miximize-uploads";

export const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
];

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function getS3Client(): S3Client {
  return new S3Client({
    region,
    endpoint,
    forcePathStyle: true, // Required for Neon Object Storage path-style addressing
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

/**
 * Generates a presigned PUT URL for direct browser-to-bucket upload.
 */
export async function createPresignedUpload({
  fileName,
  contentType,
  category,
}: {
  fileName: string;
  contentType: string;
  category: "logo" | "reference" | "proof_of_payment" | "mockup";
}): Promise<{ uploadUrl: string; objectKey: string }> {
  if (!ALLOWED_MIME_TYPES.includes(contentType.toLowerCase())) {
    throw new Error(
      `Invalid file type (${contentType}). Only PNG, JPG, WEBP, and PDF files are allowed.`
    );
  }

  const s3 = getS3Client();
  const sanitizedName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
  const randomSuffix = Math.random().toString(36).substring(2, 8);
  const objectKey = `${category}/${Date.now()}-${randomSuffix}-${sanitizedName}`;

  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: objectKey,
    ContentType: contentType,
  });

  // Valid for 15 minutes (900 seconds)
  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });

  return { uploadUrl, objectKey };
}

/**
 * Generates a short-lived presigned GET URL for viewing private bucket objects.
 */
export async function createPresignedDownload(
  objectKey: string,
  expiresInSeconds = 900
): Promise<string> {
  const s3 = getS3Client();
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: objectKey,
  });

  return getSignedUrl(s3, command, { expiresIn: expiresInSeconds });
}
