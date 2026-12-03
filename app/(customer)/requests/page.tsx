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
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  clearClientRequestsAction,
  getOrdersAction,
  requestAccessCodeAction,
  verifyAccessCodeAction,
} from "@/lib/actions/orders";
import { getQuotationsAction } from "@/lib/actions/quotations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatPHP } from "@/lib/utils";
import { toast } from "sonner";

export default function RequestsPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [quotes, setQuotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState<"all" | "Order" | "Quotation">("all");

  // Cross-device Email Access Code (OTP)
  const [otpRequestId, setOtpRequestId] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpStep, setOtpStep] = useState<"request" | "verify">("request");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    const [orderResult, quoteResult] = await Promise.all([
      getOrdersAction({ clientOnly: true }),
      getQuotationsAction({ clientOnly: true }),
    ]);
    if (orderResult.success) setOrders(orderResult.orders || []);
    if (quoteResult.success) setQuotes(quoteResult.quotations || []);
    setLoading(false);
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleClearCookie = async () => {
    await clearClientRequestsAction();
    setOrders([]);
    setQuotes([]);
    toast.success("Cleared this browser's saved requests cookie.");
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpSending(true);
    setOtpError(null);
    setOtpMessage(null);

    try {
      const res = await requestAccessCodeAction({
        requestId: otpRequestId,
        email: otpEmail,
      });
      if (!res.success) {
        setOtpError(res.error || "Unable to send access code.");
        return;
      }
      setOtpMessage(res.message || "Check your email for the 6-digit access code.");
      setOtpStep("verify");
      toast.success("Access code requested.");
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
        requestId: otpRequestId,
        email: otpEmail,
        code: otpCode,
      });
      if (!res.success) {
        setOtpError(res.error || "Invalid verification code.");
        return;
      }
      toast.success("Access verified! Opening your request...");
      const base = res.kind === "quotation" ? `/quotations/${res.id}` : `/orders/${res.id}`;
      const tokenParam = res.accessToken ? `?access=${encodeURIComponent(res.accessToken)}` : "";
      router.push(`${base}${tokenParam}`);
    } catch {
      setOtpError("Unable to verify access code right now.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const entries = [
    ...quotes.map((quote) => ({
      ...quote,
      kind: "Quotation" as const,
      href: quote.accessToken
        ? `/quotations/${quote.id}?access=${encodeURIComponent(quote.accessToken)}`
        : `/quotations/${quote.id}`,
      amount: quote.adminGrandTotal || quote.estimatedTotal,
    })),
    ...orders.map((order) => ({
      ...order,
      kind: "Order" as const,
      href: order.accessToken
        ? `/orders/${order.id}?access=${encodeURIComponent(order.accessToken)}`
        : `/orders/${order.id}`,
      amount: order.grandTotal,
    })),
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const visibleEntries =
    filterKind === "all" ? entries : entries.filter((e) => e.kind === filterKind);

  return (
    <main className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DBD0] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C84B09]">
            Client Portal
          </p>
          <h1 className="mt-1 font-serif text-4xl font-normal tracking-tight text-[#1C1917]">
            My Requests
          </h1>
          <p className="mt-2 text-sm text-[#57534E]">
            Requests placed from this browser appear below automatically. On another device, unlock with your Email Access Code.
          </p>
        </div>
        <Link href="/products">
          <Button size="sm" className="gap-1.5 bg-[#1C1917] hover:bg-[#292524] text-[#FAF7F2] text-xs uppercase tracking-[0.12em]">
            <Plus className="w-4 h-4" /> Start a request
          </Button>
        </Link>
      </div>

      {/* Email Access Code Verification */}
      <section className="border border-[#E2DBD0] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#1C1917]">
          <ShieldCheck className="w-4 h-4 text-[#C84B09]" />
          <span>Unlock Request via Email Access Code</span>
        </div>
        <p className="text-xs text-[#57534E]">
          Enter your Order or Quotation ID along with the email used at checkout to receive a 6-digit verification code.
        </p>

        {otpStep === "request" ? (
          <form onSubmit={handleSendOtp} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              type="text"
              placeholder="Order or Quotation ID (ORD-... / QT-...)"
              value={otpRequestId}
              onChange={(e) => setOtpRequestId(e.target.value)}
              className="font-mono text-xs h-10 uppercase bg-[#FAF7F2] border-[#E2DBD0]"
              required
            />
            <Input
              type="email"
              placeholder="Checkout Email Address"
              value={otpEmail}
              onChange={(e) => setOtpEmail(e.target.value)}
              className="text-xs h-10 bg-[#FAF7F2] border-[#E2DBD0]"
              required
            />
            <Button
              type="submit"
              disabled={otpSending}
              className="h-10 text-xs uppercase tracking-[0.12em] font-semibold bg-[#1C1917] hover:bg-[#292524] text-[#FAF7F2] gap-1.5"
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
              className="font-mono text-sm tracking-[0.2em] text-center h-10 bg-[#FAF7F2] border-[#E2DBD0]"
              required
            />
            <Button
              type="submit"
              disabled={otpVerifying}
              className="h-10 text-xs uppercase tracking-[0.12em] font-semibold bg-[#C84B09] hover:bg-[#9E3905] text-white"
            >
              {otpVerifying ? "Verifying..." : "Verify & Open"}
            </Button>
            <button
              type="button"
              onClick={() => {
                setOtpStep("request");
                setOtpCode("");
                setOtpError(null);
              }}
              className="text-xs text-[#57534E] hover:text-[#1C1917] underline text-left sm:text-center"
            >
              Change ID / Resend Code
            </button>
          </form>
        )}

        {otpMessage && (
          <div className="flex items-center gap-2 text-xs text-[#1C1917] bg-[#FAF7F2] border border-[#E2DBD0] p-3">
            <CheckCircle2 className="w-4 h-4 text-[#C84B09] shrink-0" />
            <span>{otpMessage}</span>
          </div>
        )}

        {otpError && (
          <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 p-3">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{otpError}</span>
          </div>
        )}
      </section>

      {/* This Browser's Active Requests */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#57534E]">
              This Browser&apos;s Requests ({entries.length})
            </h2>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={handleClearCookie}
                className="inline-flex items-center gap-1 text-[11px] text-[#78716C] hover:text-[#C84B09] transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                Clear device cookie
              </button>
            )}
          </div>

        </div>

        {loading ? (
          <div className="border border-[#E2DBD0] bg-white p-10 text-center text-xs text-[#78716C]">
            Loading your requests...
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="border border-[#E2DBD0] bg-white p-10 text-center space-y-2">
            <p className="font-serif text-xl text-[#1C1917]">No requests in this browser yet</p>
            <p className="text-xs text-[#57534E] max-w-md mx-auto">
              Submit a quotation or order from the catalog, or use <strong>Unlock Request via Email Access Code</strong> above.
            </p>
          </div>
        ) : (
          <div className="border border-[#E2DBD0] bg-white divide-y divide-[#E2DBD0]">
            {visibleEntries.map((entry) => (
              <Link
                key={`${entry.kind}-${entry.id}`}
                href={entry.href}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 hover:bg-[#FAF7F2] transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 items-center justify-center border border-[#E2DBD0] bg-[#FAF7F2] text-[#1C1917] shrink-0">
                    {entry.kind === "Order" ? (
                      <Boxes className="h-4 w-4 text-[#C84B09]" />
                    ) : (
                      <FileText className="h-4 w-4 text-[#1C1917]" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-[#1C1917]">
                        {entry.id}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] font-semibold border border-[#E2DBD0] bg-[#FAF7F2] text-[#57534E]">
                        {entry.kind}
                      </span>
                    </div>
                    <p className="text-xs text-[#78716C] mt-0.5">
                      Created {formatDate(entry.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="sm:text-right">
                    <span className="inline-block px-2.5 py-0.5 text-[10px] uppercase tracking-[0.12em] font-semibold bg-[#1C1917] text-[#FAF7F2]">
                      {entry.status}
                    </span>
                    <div className="mt-1 text-sm font-bold text-[#1C1917]">
                      {formatPHP(entry.amount)}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#78716C]" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
