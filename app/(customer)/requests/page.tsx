"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  FileText,
  Info,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { getOrdersAction } from "@/lib/actions/orders";
import {
  clearClientRequestsAction,
  requestAccessCodeAction,
  verifyAccessCodeAction,
} from "@/lib/actions/order-access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatPHP } from "@/lib/utils";
import { getCustomerOrderStatusLabel } from "@/components/admin/types";
import { toast } from "sonner";

export default function RequestsPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Cross-device Email Access Code (OTP)
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpStep, setOtpStep] = useState<"request" | "verify">("request");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  // Set when the email is valid but has no requests linked to it (not an error).
  const [otpNotFoundEmail, setOtpNotFoundEmail] = useState<string | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    const orderResult = await getOrdersAction({ clientOnly: true });
    if (orderResult.success) setOrders(orderResult.orders || []);
    setLoading(false);
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleClearCookie = async () => {
    await clearClientRequestsAction();
    setOrders([]);
    toast.success("Cleared this browser's saved requests cookie.");
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpSending(true);
    setOtpError(null);
    setOtpMessage(null);
    setOtpNotFoundEmail(null);

    try {
      const res = await requestAccessCodeAction({
        email: otpEmail,
      });
      if (!res.success) {
        setOtpError(res.error || "Unable to send access code.");
        return;
      }
      if (!res.found) {
        setOtpNotFoundEmail(otpEmail.trim());
        return;
      }
      setOtpMessage(res.message || "Check your email for the 6-digit access code.");
      setOtpStep("verify");
      toast.success("Access code sent.");
    } catch {
      setOtpError("Unable to send access code right now.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpVerifying(true);
    setOtpError(null);

    try {
      const res = await verifyAccessCodeAction({
        email: otpEmail,
        code: otpCode,
      });
      if (!res.success) {
        setOtpError(res.error || "Invalid verification code.");
        return;
      }
      const unlocked = res.unlockedCount ?? 0;
      const unlockedText =
        unlocked > 0
          ? `Unlocked ${unlocked} request${unlocked === 1 ? "" : "s"}. You can see ${
              unlocked === 1 ? "it" : "them"
            } in the list below.`
          : "Access verified.";
      toast.success(unlockedText);
      setOtpStep("request");
      setOtpCode("");
      setOtpMessage(unlockedText);
      await loadRequests();
    } catch {
      setOtpError("Unable to verify access code right now.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const entries = orders
    .map((order) => ({
      ...order,
      kind: "Order" as const,
      href: order.accessToken
        ? `/orders/${order.id}?access=${encodeURIComponent(order.accessToken)}`
        : `/orders/${order.id}`,
      amount: order.grandTotal,
    }))
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  const visibleEntries = entries;

  return (
    <main className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-neutral-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="type-h2 text-neutral-900">My Requests</h1>
          <p className="type-body text-neutral-600 mt-2 max-w-2xl">
            Requests placed from this browser appear below automatically. On another device, unlock with your Email Access Code.
          </p>
        </div>
        <Link href="/products">
          <Button size="sm" className="gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs uppercase tracking-[0.12em]">
            <Plus className="w-4 h-4" /> Start a request
          </Button>
        </Link>
      </div>

      {/* Email Access Code Verification */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-neutral-900">
          <span>Unlock Request via Email Access Code</span>
        </div>
        <p className="text-xs text-neutral-600">
          Enter the email address you used when placing your order to receive a 6-digit verification code and access your requests.
        </p>
        <div className="flex items-start gap-2.5 border border-neutral-200 border-l-4 border-l-accent bg-neutral-50 px-3.5 py-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <p className="text-xs font-semibold leading-relaxed text-neutral-900">
            Only email addresses associated with an existing order or request can be used.
          </p>
        </div>

        {otpStep === "request" ? (
          <form onSubmit={handleSendOtp} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              type="email"
              placeholder="Checkout Email Address"
              value={otpEmail}
              onChange={(e) => {
                setOtpEmail(e.target.value);
                // Old results no longer apply once the email changes.
                if (otpNotFoundEmail) setOtpNotFoundEmail(null);
                if (otpError) setOtpError(null);
              }}
              aria-label="Checkout email address"
              className="sm:col-span-2 text-xs h-10 bg-white border-neutral-200"
              required
            />
            <Button
              type="submit"
              disabled={otpSending}
              className="h-10 text-xs uppercase tracking-[0.12em] font-semibold bg-neutral-900 hover:bg-neutral-800 text-white gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              {otpSending ? "Sending..." : "Email Access Code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              type="text"
              placeholder="6-Digit Code"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              maxLength={6}
              className="font-mono text-sm tracking-[0.2em] text-center h-10 bg-white border-neutral-200"
              required
            />
            <Button
              type="submit"
              disabled={otpVerifying}
              className="h-10 text-xs uppercase tracking-[0.12em] font-semibold bg-accent hover:bg-accent-600 text-white"
            >
              {otpVerifying ? "Verifying..." : "Verify & Unlock"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setOtpStep("request");
                setOtpCode("");
                setOtpError(null);
                setOtpMessage(null);
              }}
              className="text-xs text-neutral-600 hover:text-neutral-900 underline text-left sm:text-center"
            >
              Change Email / Resend Code
            </button>
          </form>
        )}

        {otpMessage && (
          <div
            role="status"
            className="flex items-start gap-2 text-xs text-neutral-900 bg-white border border-neutral-200 p-3"
          >
            <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
            <span>{otpMessage}</span>
          </div>
        )}

        {otpNotFoundEmail && (
          <div
            role="status"
            className="flex items-start gap-3 border border-neutral-200 bg-neutral-50 p-4"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-neutral-900">
                No requests found for this email address yet.
              </p>
              <p className="leading-relaxed text-neutral-600">
                You haven&apos;t submitted any requests using{" "}
                <span className="break-all font-medium text-neutral-900">{otpNotFoundEmail}</span>.
                Once you place a request, you can track its status here. If you expected to see
                one, check the spelling or try the email you used at checkout.
              </p>
              <Link
                href="/products"
                className="inline-flex items-center gap-1.5 type-label text-neutral-900 transition-colors hover:text-accent"
              >
                Start a request <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}

        {otpError && (
          <div
            role="alert"
            className="flex items-start gap-2 text-xs text-destructive bg-white border border-destructive p-3"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{otpError}</span>
          </div>
        )}
      </section>

      {/* This Browser's Active Requests */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-600">
              This Browser&apos;s Requests ({entries.length})
            </h2>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleClearCookie}
                className="inline-flex items-center gap-1 text-[11px] text-neutral-500 hover:text-accent transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                Clear device cookie
              </button>
            )}
          </div>

        </div>

        {loading ? (
          <div className="border border-neutral-200 bg-white p-10 text-center text-xs text-neutral-500">
            Loading your requests...
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="border border-neutral-200 bg-white p-10 text-center space-y-2">
            <p className="font-serif text-xl text-neutral-900">No requests in this browser yet</p>
            <p className="text-xs text-neutral-600 max-w-md mx-auto">
              Submit an order from the catalog, or use <strong>Unlock Request via Email Access Code</strong> above.
            </p>
          </div>
        ) : (
          <div className="border border-neutral-200 bg-white divide-y divide-neutral-200">
            {visibleEntries.map((entry) => (
              <Link
                key={`${entry.kind}-${entry.id}`}
                href={entry.href}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 hover:bg-neutral-100 transition-colors"
              >
                <div className="flex items-center gap-3.5">
                
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-neutral-900">
                        {entry.id}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] font-semibold border border-neutral-200 bg-white text-neutral-600">
                        {entry.kind}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Created {formatDate(entry.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="sm:text-right">
                    <span className="inline-block px-2.5 py-0.5 text-[10px] uppercase tracking-[0.12em] font-semibold bg-neutral-900 text-white">
                      {getCustomerOrderStatusLabel(entry.status)}
                    </span>
                    <div className="mt-1 text-sm font-bold text-neutral-900">
                      {formatPHP(entry.amount)}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-neutral-500" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
