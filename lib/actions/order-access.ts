"use server";

import crypto from "crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, quotations } from "@/lib/db/schema";
import {
  checkAndRecordOtpRateLimit,
  clearClientRequestsCookie,
  clearOtpChallengeCookie,
  getOtpChallengeCookie,
  grantMultipleClientRequests,
  hashOtpCode,
  setOtpChallengeCookie,
} from "@/lib/auth/client-token";
import { isMailerConfigured, sendAccessCodeEmail } from "@/lib/email/mailer";

/**
 * Sends a 6-digit access code via Nodemailer if the email matches an existing order.
 * Enforces a 60-second cooldown and non-enumerating response.
 */
export async function requestAccessCodeAction(input: { email: string }) {
  const email = (input.email || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return { success: false, error: "Please enter a valid checkout email address." };
  }

  const existingChallenge = await getOtpChallengeCookie();
  if (
    existingChallenge &&
    existingChallenge.email === email &&
    Date.now() - existingChallenge.sentAt < 60_000
  ) {
    const waitSec = Math.ceil((60_000 - (Date.now() - existingChallenge.sentAt)) / 1000);
    return {
      success: false,
      error: `Please wait ${waitSec}s before requesting another access code.`,
    };
  }

  const rateLimit = await checkAndRecordOtpRateLimit(email);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many access code requests. Please try again later.",
    };
  }

  if (!isMailerConfigured()) {
    return {
      success: false,
      error:
        "Email delivery is not configured on this server yet. Please use your secret tracking link.",
    };
  }

  const genericMessage =
    "If that email matches our records, a 6-digit access code has been sent to your inbox.";

  try {
    const [matchedOrder, matchedQuote] = await Promise.all([
      db.query.orders.findFirst({
        where: sql`lower(trim(${orders.email})) = ${email}`,
        columns: { id: true },
      }),
      db.query.quotations.findFirst({
        where: sql`lower(trim(${quotations.email})) = ${email}`,
        columns: { id: true },
      }),
    ]);

    if (matchedOrder || matchedQuote) {
      const code = String(crypto.randomInt(100000, 1000000));
      const now = Date.now();
      await setOtpChallengeCookie({
        email,
        codeHash: hashOtpCode(email, code),
        sentAt: now,
        expiresAt: now + 15 * 60 * 1000,
        attempts: 0,
      });

      await sendAccessCodeEmail({ to: email, code });
    }

    return { success: true, message: genericMessage };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Unable to send access code right now.",
    };
  }
}

/**
 * Verifies the 6-digit access code and grants the current browser access to all requests for that email.
 */
export async function verifyAccessCodeAction(input: { email: string; code: string }) {
  const email = (input.email || "").trim().toLowerCase();
  const code = (input.code || "").trim();

  if (!email || !code) {
    return { success: false, error: "Email address and 6-digit code are required." };
  }

  const challenge = await getOtpChallengeCookie();
  if (!challenge || challenge.email !== email) {
    return {
      success: false,
      error: "No active verification challenge found. Please request a new code.",
    };
  }

  if (Date.now() > challenge.expiresAt) {
    await clearOtpChallengeCookie();
    return { success: false, error: "This access code has expired. Please request a new one." };
  }

  if (challenge.attempts >= 5) {
    await clearOtpChallengeCookie();
    return {
      success: false,
      error: "Too many failed attempts. Please request a new access code.",
    };
  }

  const providedHash = Buffer.from(hashOtpCode(email, code));
  const expectedHash = Buffer.from(challenge.codeHash);
  if (
    providedHash.length !== expectedHash.length ||
    !crypto.timingSafeEqual(providedHash, expectedHash)
  ) {
    await setOtpChallengeCookie({ ...challenge, attempts: challenge.attempts + 1 });
    return {
      success: false,
      error: "Invalid access code. Please check your email and try again.",
    };
  }

  await clearOtpChallengeCookie();

  const [matchedOrders, matchedQuotes] = await Promise.all([
    db.query.orders.findMany({
      where: sql`lower(trim(${orders.email})) = ${email}`,
      columns: { id: true },
    }),
    db.query.quotations.findMany({
      where: sql`lower(trim(${quotations.email})) = ${email}`,
      columns: { id: true },
    }),
  ]);

  const toUnlock = [
    ...matchedOrders.map((o) => ({ kind: "order" as const, id: o.id })),
    ...matchedQuotes.map((q) => ({ kind: "quotation" as const, id: q.id })),
  ];
  await grantMultipleClientRequests(toUnlock);

  return {
    success: true,
    unlockedCount: toUnlock.length,
  };
}

/**
 * Clears the current browser's signed client requests cookie.
 */
export async function clearClientRequestsAction() {
  await clearClientRequestsCookie();
  return { success: true };
}
