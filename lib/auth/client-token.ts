import crypto from "crypto";
import { cookies } from "next/headers";

export type RequestKind = "order" | "quotation";

const CLIENT_TOKEN_COOKIE = "miximize_client_token";
const OTP_CHALLENGE_COOKIE = "miximize_otp_challenge";
const OTP_RATE_LIMIT_COOKIE = "miximize_otp_rl";
const MAX_GRANTED_ITEMS = 50;
const OTP_RATE_LIMIT_MAX = 3;
const OTP_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

const emailRateLimitMap = new Map<string, number[]>();

function getSecret(): string {
  const secret = process.env.CLIENT_TOKEN_SECRET || process.env.NEON_AUTH_COOKIE_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("CLIENT_TOKEN_SECRET or NEON_AUTH_COOKIE_SECRET must be configured in production.");
  }
  return "miximize-client-token-dev-secret-change-in-production";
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
 * Generates an unguessable 32-char HMAC access token for a specific order or quotation.
 */
export function generateAccessToken(kind: RequestKind, id: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`access:${kind}:${id.trim().toUpperCase()}`)
    .digest("hex")
    .slice(0, 32);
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
    maxAge: 60 * 60 * 24 * 30,
  });
}

/**
 * Grants this browser's signed HttpOnly cookie access to multiple orders/quotations at once.
 */
export async function grantMultipleClientRequests(
  items: { kind: RequestKind; id: string }[]
): Promise<void> {
  if (items.length === 0) return;
  const cookieStore = await cookies();
  const existing = verifyAndParse<{ granted?: string[] }>(
    cookieStore.get(CLIENT_TOKEN_COOKIE)?.value
  );
  const prev = Array.isArray(existing?.granted) ? existing.granted : [];
  const newKeys = items.map((item) => `${item.kind}:${item.id.trim().toUpperCase()}`);
  const merged = [...newKeys, ...prev.filter((k) => !newKeys.includes(k))].slice(
    0,
    MAX_GRANTED_ITEMS
  );

  cookieStore.set(CLIENT_TOKEN_COOKIE, signPayload(JSON.stringify({ granted: merged })), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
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
  email: string;
  codeHash: string;
  sentAt: number;
  expiresAt: number;
  attempts: number;
}

export function hashOtpCode(email: string, code: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`otp:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest("hex");
}

function pruneExpiredRateLimits(cutoff: number) {
  if (emailRateLimitMap.size <= 500) return;
  for (const [k, stamps] of emailRateLimitMap.entries()) {
    const active = stamps.filter((t) => t > cutoff);
    if (active.length === 0) emailRateLimitMap.delete(k);
    else emailRateLimitMap.set(k, active);
  }
}

/**
 * Enforces max 3 OTP requests per 1 hour (both per browser cookie and per target email).
 */
export async function checkAndRecordOtpRateLimit(
  email: string
): Promise<{ allowed: boolean; retryAfterMinutes?: number }> {
  const now = Date.now();
  const cutoff = now - OTP_RATE_LIMIT_WINDOW_MS;
  const normalizedEmail = email.trim().toLowerCase();

  pruneExpiredRateLimits(cutoff);

  const cookieStore = await cookies();
  const parsed = verifyAndParse<{ timestamps?: number[] }>(
    cookieStore.get(OTP_RATE_LIMIT_COOKIE)?.value
  );
  const browserTimestamps = (Array.isArray(parsed?.timestamps) ? parsed.timestamps : []).filter(
    (t) => typeof t === "number" && t > cutoff
  );

  if (browserTimestamps.length >= OTP_RATE_LIMIT_MAX) {
    const oldest = Math.min(...browserTimestamps);
    const retryAfterMinutes = Math.max(
      1,
      Math.ceil((oldest + OTP_RATE_LIMIT_WINDOW_MS - now) / 60_000)
    );
    return { allowed: false, retryAfterMinutes };
  }

  const emailTimestamps = (emailRateLimitMap.get(normalizedEmail) || []).filter((t) => t > cutoff);
  if (emailTimestamps.length >= OTP_RATE_LIMIT_MAX) {
    const oldest = Math.min(...emailTimestamps);
    const retryAfterMinutes = Math.max(
      1,
      Math.ceil((oldest + OTP_RATE_LIMIT_WINDOW_MS - now) / 60_000)
    );
    return { allowed: false, retryAfterMinutes };
  }

  const nextBrowser = [...browserTimestamps, now];
  const nextEmail = [...emailTimestamps, now];
  emailRateLimitMap.set(normalizedEmail, nextEmail);

  cookieStore.set(
    OTP_RATE_LIMIT_COOKIE,
    signPayload(JSON.stringify({ timestamps: nextBrowser })),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60,
    }
  );

  return { allowed: true };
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
    maxAge: 60 * 15,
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
