import crypto from "crypto";

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  bytes: number;
  format: string;
}

const CLOUDINARY_TIMEOUT_MS = 15_000;

function getCloudinaryCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

function signCloudinaryParams(paramsToSign: string, apiSecret: string): string {
  return crypto
    .createHash("sha1")
    .update(`${paramsToSign}${apiSecret}`)
    .digest("hex");
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryCredentials() !== null;
}

/**
 * Uploads a File/Buffer to Cloudinary using a signed server-side request.
 * When `stripMetadata` is true, applies Cloudinary's incoming `fl_strip_profile`
 * transformation to strip EXIF/GPS/camera metadata on upload.
 */
export async function uploadToCloudinary(
  file: File,
  folder: string,
  options?: { stripMetadata?: boolean }
): Promise<CloudinaryUploadResult> {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error("Cloudinary environment variables are not configured.");
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const transformation = options?.stripMetadata ? "fl_strip_profile" : null;
  const paramsToSign = transformation
    ? `folder=${folder}&timestamp=${timestamp}&transformation=${transformation}`
    : `folder=${folder}&timestamp=${timestamp}`;
  const signature = signCloudinaryParams(paramsToSign, creds.apiSecret);

  const body = new FormData();
  body.append("file", file);
  body.append("api_key", creds.apiKey);
  body.append("timestamp", String(timestamp));
  body.append("folder", folder);
  if (transformation) {
    body.append("transformation", transformation);
  }
  body.append("signature", signature);

  const resourceType = file.type === "application/pdf" ? "raw" : "image";
  const endpoint = `https://api.cloudinary.com/v1_1/${creds.cloudName}/${resourceType}/upload`;

  const response = await fetch(endpoint, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS),
  });

  const data = await response.json();
  if (!response.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message || `Cloudinary upload failed (${response.status}).`
    );
  }

  return {
    secureUrl: data.secure_url,
    publicId: data.public_id,
    bytes: data.bytes,
    format: data.format || "",
  };
}

/**
 * Best-effort extraction of Cloudinary public_id from a secure_url when publicId wasn't saved.
 */
export function extractCloudinaryPublicId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname.includes("cloudinary.com")) return null;
    const match = parsed.pathname.match(/\/upload\/(?:v\d+\/)?(.+)$/);
    if (!match?.[1]) return null;
    return match[1].replace(/\.[^/.]+$/, "");
  } catch {
    return null;
  }
}

/**
 * Deletes an uploaded asset from Cloudinary using its public_id.
 */
export async function deleteFromCloudinary(
  publicId: string,
  resourceType: "image" | "raw" = "image"
): Promise<{ ok: boolean; result?: string; error?: string }> {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    return { ok: false, error: "Cloudinary is not configured." };
  }
  if (!publicId) {
    return { ok: false, error: "Missing publicId." };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams(
    `public_id=${publicId}&timestamp=${timestamp}`,
    creds.apiSecret
  );

  const body = new FormData();
  body.append("public_id", publicId);
  body.append("api_key", creds.apiKey);
  body.append("timestamp", String(timestamp));
  body.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${creds.cloudName}/${resourceType}/destroy`;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: data?.error?.message || `HTTP ${response.status}` };
    }
    return { ok: true, result: data?.result };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Cloudinary delete failed." };
  }
}
