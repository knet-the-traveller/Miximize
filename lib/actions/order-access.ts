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
 * Sends a 6-digit access code via Nodemailer if the email matches an existing order or quotation.
 * Returns `found: false` when nothing is linked to the email, so the page can say so.
 * Enforces a 60-second cooldown between codes and an hourly request limit.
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

    // No request is linked to this email: tell the customer instead of leaving them waiting
    // for an email that will never arrive. No code is generated or sent.
    if (!matchedOrder && !matchedQuote) {
      return { success: true as const, found: false as const };
    }

    if (!isMailerConfigured()) {
      return {
        success: false as const,
        error:
          "Email delivery is not configured on this server yet. Please contact support for assistance.",
      };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const now = Date.now();

    // Send first, then start the 60-second cooldown, so a failed send doesn't lock the customer out.
    await sendAccessCodeEmail({ to: email, code });
    await setOtpChallengeCookie({
      email,
      codeHash: hashOtpCode(email, code),
      sentAt: now,
      expiresAt: now + 15 * 60 * 1000,
      attempts: 0,
    });

    return {
      success: true as const,
      found: true as const,
      message: `We sent a 6-digit access code to ${email}. It expires in 15 minutes.`,
    };
  } catch (err) {
    console.error("requestAccessCodeAction failed", err);
    return {
      success: false as const,
      error: "We couldn't send the access code right now. Please try again in a few minutes.",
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
