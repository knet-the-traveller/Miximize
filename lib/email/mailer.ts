import nodemailer, { type Transporter } from "nodemailer";

const globalForMailer = globalThis as unknown as {
  __miximizeMailer?: { key: string; transporter: Transporter };
};

function getTransporter(): Transporter | null {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 587);
    const key = `smtp:${process.env.SMTP_HOST}:${port}:${process.env.SMTP_USER}`;
    if (globalForMailer.__miximizeMailer?.key === key) {
      return globalForMailer.__miximizeMailer.transporter;
    }
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      pool: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    globalForMailer.__miximizeMailer = { key, transporter };
    return transporter;
  }

  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    const key = `gmail:${process.env.GMAIL_USER}`;
    if (globalForMailer.__miximizeMailer?.key === key) {
      return globalForMailer.__miximizeMailer.transporter;
    }
    const transporter = nodemailer.createTransport({
      service: "gmail",
      pool: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });
    globalForMailer.__miximizeMailer = { key, transporter };
    return transporter;
  }

  return null;
}

export function isMailerConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) ||
      (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)
  );
}

export async function sendAccessCodeEmail(params: {
  to: string;
  requestId?: string;
  code: string;
}): Promise<{ sent: boolean; error?: string }> {
  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: "Email service is not configured (set GMAIL_USER/GMAIL_APP_PASSWORD or SMTP_* env vars).",
    };
  }

  const from =
    process.env.SMTP_FROM ||
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    "miximizemarketing@gmail.com";

  const subject = params.requestId
    ? `Your Miximize Marketing Access Code for ${params.requestId}`
    : "Your Miximize Marketing Requests Access Code";
  const heading = params.requestId
    ? `Access Code for ${params.requestId}`
    : "Your Requests Access Code";

  await transporter.sendMail({
    from: `"Miximize Marketing" <${from}>`,
    to: params.to,
    subject,
    text: `Your Miximize Marketing verification code is: ${params.code}\n\nThis code expires in 15 minutes. If you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #E5E5E5; background: #FFFFFF; color: #171717;">
        <p style="font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #C84B09; margin: 0 0 8px;">Miximize Marketing</p>
        <h2 style="margin: 0 0 12px; font-size: 20px;">${heading}</h2>
        <p style="font-size: 13px; color: #525252; line-height: 1.5; margin: 0 0 20px;">
          Use the 6-digit verification code below to unlock your orders and quotations on your browser:
        </p>
        <div style="background: #FFFFFF; border: 1px solid #E5E5E5; padding: 16px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 0.25em; color: #171717;">
          ${params.code}
        </div>
        <p style="font-size: 11px; color: #737373; margin: 16px 0 0;">
          This code expires in 15 minutes. If you did not request this code, you can safely ignore this email.
        </p>
      </div>
    `,
  });

  return { sent: true };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getAdminNotificationEmail(): string | null {
  return (
    process.env.ADMIN_NOTIFICATION_EMAIL ||
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    null
  );
}

/**
 * Sends a branded transactional order update or nudge email.
 * Safe to call non-blocking (fire-and-forget); returns `{ sent: false }` if SMTP is not configured.
 */
export async function sendOrderUpdateEmail(params: {
  to: string | null | undefined;
  orderId: string;
  subject: string;
  heading: string;
  message: string;
  ctaLabel?: string;
  ctaPath?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const recipient = (params.to || "").trim();
  if (!recipient) {
    return { sent: false, error: "No recipient email address." };
  }

  const transporter = getTransporter();
  if (!transporter) {
    return {
      sent: false,
      error: "Email service is not configured.",
    };
  }

  const from =
    process.env.SMTP_FROM ||
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    "miximizemarketing@gmail.com";

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  ).replace(/\/$/, "");
  const ctaUrl =
    params.ctaPath && baseUrl
      ? `${baseUrl}${params.ctaPath.startsWith("/") ? "" : "/"}${params.ctaPath}`
      : null;

  const safeHeading = escapeHtml(params.heading);
  const safeMessageHtml = escapeHtml(params.message).replace(/\n/g, "<br />");
  const safeCtaLabel = escapeHtml(params.ctaLabel || `View Order ${params.orderId}`);

  const textLines = [
    params.heading,
    "",
    params.message,
    ctaUrl ? `\n${params.ctaLabel || "View Order"}: ${ctaUrl}` : "",
    "",
    "— Miximize Marketing",
  ].filter((line) => line !== undefined);

  try {
    await transporter.sendMail({
      from: `"Miximize Marketing" <${from}>`,
      to: recipient,
      subject: params.subject,
      text: textLines.join("\n"),
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #E5E5E5; background: #FFFFFF; color: #171717;">
          <p style="font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #C84B09; margin: 0 0 8px;">Miximize Marketing</p>
          <h2 style="margin: 0 0 12px; font-size: 19px; color: #171717;">${safeHeading}</h2>
          <p style="font-size: 13px; color: #404040; line-height: 1.6; margin: 0 0 20px;">
            ${safeMessageHtml}
          </p>
          ${
            ctaUrl
              ? `<div style="margin: 0 0 20px;">
                  <a href="${ctaUrl}" style="display: inline-block; padding: 10px 18px; background: #171717; color: #FFFFFF; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.04em;">
                    ${safeCtaLabel}
                  </a>
                </div>`
              : ""
          }
          <p style="font-size: 11px; color: #737373; border-top: 1px solid #E5E5E5; padding-top: 12px; margin: 0;">
            Order Reference: <strong>${escapeHtml(params.orderId)}</strong> · Miximize Marketing
          </p>
        </div>
      `,
    });
    return { sent: true };
  } catch (err: any) {
    return { sent: false, error: err?.message || "Failed to send email." };
  }
}
