import crypto from "crypto";
import { cookies } from "next/headers";

export type RequestKind = "order" | "quotation";

const CLIENT_TOKEN_COOKIE = "miximize_client_token";
const OTP_CHALLENGE_COOKIE = "miximize_otp_challenge";
const MAX_GRANTED_ITEMS = 50;

function getSecret(): string {
  return (
    process.env.CLIENT_TOKEN_SECRET ||
    process.env.NEON_AUTH_COOKIE_SECRET ||
    "miximize-client-token-dev-secret-change-in-production"
  );
}

function signPayload(payloadJson: string): string {
  const encoded = Buffer.from(payloadJson, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyAndParse<T>(raw: string | undefined): T | null {
  if (!raw || !raw.includes(".")) return null;
  const [encoded, sig] = raw.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/**
 * Generates an unguessable 24-char HMAC access token for a specific order or quotation.
 * Used for secret tracking links (?access=...) shared or bookmarked across devices.
 */
export function generateAccessToken(kind: RequestKind, id: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`access:${kind}:${id.trim().toUpperCase()}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Constant-time verification of a secret ?access=... token.
 */
export function verifyAccessToken(
  kind: RequestKind,
  id: string,
  token?: string | null
): boolean {
  if (!token) return false;
  const expected = generateAccessToken(kind, id);
  const a = Buffer.from(token.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Reads all granted order & quotation IDs from the signed HttpOnly client cookie.
 */
export async function getGrantedClientRequests(): Promise<{
  orderIds: string[];
  quotationIds: string[];
}> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(CLIENT_TOKEN_COOKIE)?.value;
  const parsed = verifyAndParse<{ granted?: string[] }>(raw);
  const entries = Array.isArray(parsed?.granted) ? parsed.granted : [];

  const orderIds: string[] = [];
  const quotationIds: string[] = [];

  for (const entry of entries) {
    if (typeof entry !== "string") continue;
    if (entry.startsWith("order:")) {
      orderIds.push(entry.slice("order:".length));
    } else if (entry.startsWith("quotation:")) {
      quotationIds.push(entry.slice("quotation:".length));
    }
  }

  return { orderIds, quotationIds };
}

/**
 * Grants this browser's signed HttpOnly cookie access to an order or quotation.
 */
export async function grantClientRequestAccess(
  kind: RequestKind,
  id: string
): Promise<void> {
  const normalizedId = id.trim().toUpperCase();
  const key = `${kind}:${normalizedId}`;
  const cookieStore = await cookies();
  const existing = verifyAndParse<{ granted?: string[] }>(
    cookieStore.get(CLIENT_TOKEN_COOKIE)?.value
  );
  const prev = Array.isArray(existing?.granted) ? existing.granted : [];
  const next = [key, ...prev.filter((item) => item !== key)].slice(0, MAX_GRANTED_ITEMS);

  cookieStore.set(CLIENT_TOKEN_COOKIE, signPayload(JSON.stringify({ granted: next })), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
}

/**
 * Checks whether the current browser has access via signed HttpOnly cookie OR secret ?access= token.
 */
export async function hasClientRequestAccess(
  kind: RequestKind,
  id: string,
  accessToken?: string | null
): Promise<boolean> {
  if (verifyAccessToken(kind, id, accessToken)) {
    return true;
  }
  const normalizedId = id.trim().toUpperCase();
  const { orderIds, quotationIds } = await getGrantedClientRequests();
  return kind === "order"
    ? orderIds.includes(normalizedId)
    : quotationIds.includes(normalizedId);
}

export interface OtpChallenge {
  kind: RequestKind;
  id: string;
  email: string;
  codeHash: string;
  sentAt: number;
  expiresAt: number;
  attempts: number;
}

export function hashOtpCode(id: string, email: string, code: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`otp:${id.trim().toUpperCase()}:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest("hex");
}

export async function getOtpChallengeCookie(): Promise<OtpChallenge | null> {
  const cookieStore = await cookies();
  return verifyAndParse<OtpChallenge>(cookieStore.get(OTP_CHALLENGE_COOKIE)?.value);
}

export async function setOtpChallengeCookie(challenge: OtpChallenge): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(OTP_CHALLENGE_COOKIE, signPayload(JSON.stringify(challenge)), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 15, // 15 minutes
  });
}

export async function clearOtpChallengeCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(OTP_CHALLENGE_COOKIE);
}

export async function clearClientRequestsCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(CLIENT_TOKEN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
