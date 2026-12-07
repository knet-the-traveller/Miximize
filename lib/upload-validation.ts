/**
 * Magic-byte file signature checks and trusted-URL validation for uploads.
 */

const UPLOAD_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const UPLOAD_RATE_MAX = 30;
const uploadRateMap = new Map<string, number[]>();

export function checkUploadRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const cutoff = now - UPLOAD_RATE_WINDOW_MS;
  if (uploadRateMap.size > 500) {
    for (const [k, stamps] of uploadRateMap.entries()) {
      const valid = stamps.filter((t) => t > cutoff);
      if (valid.length === 0) uploadRateMap.delete(k);
      else uploadRateMap.set(k, valid);
    }
  }
  const history = (uploadRateMap.get(clientKey) || []).filter((t) => t > cutoff);
  if (history.length >= UPLOAD_RATE_MAX) {
    return false;
  }
  history.push(now);
  uploadRateMap.set(clientKey, history);
  return true;
}

export async function verifyMagicBytes(
  file: File,
  allowPdf: boolean
): Promise<{ valid: boolean; detectedType?: string }> {
  const buf = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (buf.length < 4) return { valid: false };

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { valid: true, detectedType: "image/png" };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { valid: true, detectedType: "image/jpeg" };
  }

  // GIF: GIF87a / GIF89a
  if (
    buf.length >= 6 &&
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { valid: true, detectedType: "image/gif" };
  }

  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { valid: true, detectedType: "image/webp" };
  }

  // PDF: %PDF-
  if (
    allowPdf &&
    buf.length >= 5 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { valid: true, detectedType: "application/pdf" };
  }

  return { valid: false };
}

/**
 * Strictly verifies a URL points to Cloudinary (matching configured cloud name when set).
 * Used for payment proofs and purchase orders so static storefront paths cannot be spoofed.
 */
export function isTrustedCloudinaryUrl(rawUrl: string): boolean {
  const url = (rawUrl || "").trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (parsed.hostname !== "res.cloudinary.com") return false;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    if (cloudName && !parsed.pathname.startsWith(`/${cloudName}/`)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Verifies an attachment/upload URL points to Cloudinary (matching configured cloud name when set)
 * or an internal `/product_pictures/` / `/images/` path — blocking arbitrary external URL injection.
 */
export function isTrustedUploadUrl(rawUrl: string): boolean {
  const url = (rawUrl || "").trim();
  if (!url) return false;
  if (url.startsWith("/product_pictures/") || url.startsWith("/images/")) {
    return !url.includes("..") && !url.startsWith("//");
  }
  return isTrustedCloudinaryUrl(url);
}
