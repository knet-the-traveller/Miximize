"use client";

import React, { useState, useEffect, useRef } from "react";
import { BRAND_ASSETS, FALLBACK_PRODUCTS } from "@/lib/products";
import {
  LayoutDashboard,
  FileSpreadsheet,
  Package,
  Layers,
  HelpCircle,
  Users,
  MessageSquare,
  AlertTriangle,
  LogOut,
  Menu,
  Star,
  X,
} from "lucide-react";
import {
  getAdminOverviewAction,
  getFaqsAdminAction,
  getInquiriesAdminAction,
  getAdminConversationsAction,
} from "@/lib/actions/admin";
import { getAdminsAction } from "@/lib/actions/admin-users";
import { signOut } from "@/lib/auth/client";
import { getQuotationsAction } from "@/lib/actions/quotations";
import { getOrdersAction } from "@/lib/actions/orders";
import { getProductsAction } from "@/lib/actions/products";
import { EMPTY_METRICS, type AdminMetrics, type AdminTabId, type SelectedThread } from "@/components/admin/types";
import { AdminOverviewTab } from "@/components/admin/AdminOverviewTab";
import { AdminQuotationsTab } from "@/components/admin/AdminQuotationsTab";
import { AdminOrdersTab } from "@/components/admin/AdminOrdersTab";
import { AdminProductsTab } from "@/components/admin/AdminProductsTab";
import { AdminFaqsTab } from "@/components/admin/AdminFaqsTab";
import { AdminUsersTab } from "@/components/admin/AdminUsersTab";
import { AdminInquiriesTab } from "@/components/admin/AdminInquiriesTab";
import { AdminReviewsTab } from "@/components/admin/AdminReviewsTab";
import { AdminPaymentVerifyDialog } from "@/components/admin/AdminOrderActionDialogs";
import { subscribeClientRealtime } from "@/lib/client-realtime";
import { createPusherClient, disconnectPusherClient } from "@/lib/pusher-client";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [metrics, setMetrics] = useState<AdminMetrics>(EMPTY_METRICS);
  const [quotationsList, setQuotationsList] = useState<any[]>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>(FALLBACK_PRODUCTS);
  const [faqsList, setFaqsList] = useState<any[]>([]);
  const [adminsList, setAdminsList] = useState<any[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
  const [superAdminId, setSuperAdminId] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [inquiriesList, setInquiriesList] = useState<any[]>([]);
  const [orderThreads, setOrderThreads] = useState<any[]>([]);
  const [quotationThreads, setQuotationThreads] = useState<any[]>([]);
  const [selectedThread, setSelectedThread] = useState<SelectedThread | null>(null);
  const [paymentVerifyOrder, setPaymentVerifyOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [realtimeState, setRealtimeState] = useState<"connecting" | "live" | "fallback">("connecting");

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const knownQuotationIdsRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef<boolean>(false);
  const queuedDomainsRef = useRef<Set<"order" | "quotation" | "inquiry" | "all">>(new Set());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastVisibilitySyncRef = useRef<number>(0);

  useEffect(() => {
    knownOrderIdsRef.current = new Set(
      orderThreads.map((t) => String(t.id).trim().toUpperCase())
    );
  }, [orderThreads]);

  useEffect(() => {
    knownQuotationIdsRef.current = new Set(
      quotationThreads.map((t) => String(t.id).trim().toUpperCase())
    );
  }, [quotationThreads]);

  useEffect(() => {
    if (!paymentVerifyOrder) return;
    const latest = ordersList.find((o) => o.id === paymentVerifyOrder.id);
    if (latest && latest !== paymentVerifyOrder) {
      setPaymentVerifyOrder(latest);
    }
  }, [ordersList, paymentVerifyOrder]);

  const refreshDomains = async (domains: Set<"order" | "quotation" | "inquiry" | "all">) => {
    if (refreshInFlightRef.current) {
      domains.forEach((d) => queuedDomainsRef.current.add(d));
      return;
    }

    refreshInFlightRef.current = true;
    const isAll = domains.has("all");
    const needOrders = isAll || domains.has("order");
    const needQuotes = isAll || domains.has("quotation");
    const needInquiries = isAll || domains.has("inquiry");

    try {
      const [overviewRes, ordersRes, quotesRes, inqRes, convRes] = await Promise.all([
        getAdminOverviewAction(),
        needOrders ? getOrdersAction() : Promise.resolve(null),
        needQuotes ? getQuotationsAction() : Promise.resolve(null),
        needInquiries ? getInquiriesAdminAction() : Promise.resolve(null),
        needOrders || needQuotes || needInquiries
          ? getAdminConversationsAction()
          : Promise.resolve(null),
      ]);

      if (overviewRes?.metrics) setMetrics(overviewRes.metrics);
      if (ordersRes?.orders) setOrdersList(ordersRes.orders);
      if (quotesRes?.quotations) setQuotationsList(quotesRes.quotations);
      if (inqRes?.inquiries) setInquiriesList(inqRes.inquiries);
      if (convRes?.orderThreads) setOrderThreads(convRes.orderThreads);
      if (convRes?.quotationThreads) setQuotationThreads(convRes.quotationThreads);
    } catch {
      // ignore transient background refresh errors
    } finally {
      refreshInFlightRef.current = false;
      if (queuedDomainsRef.current.size > 0) {
        const next = new Set(queuedDomainsRef.current);
        queuedDomainsRef.current.clear();
        void refreshDomains(next);
      }
    }
  };

  const scheduleDomainRefresh = (domain: "order" | "quotation" | "inquiry" | "all") => {
    queuedDomainsRef.current.add(domain);
    if (debounceTimerRef.current) return;
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      const batch = new Set(queuedDomainsRef.current);
      queuedDomainsRef.current.clear();
      if (batch.size > 0) {
        void refreshDomains(batch);
      }
    }, 350);
  };

  const silentReload = async () => {
    await refreshDomains(new Set(["all"]));
  };

  const loadData = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const [overviewRes, quotesRes, ordersRes, prodsRes, faqsRes, adminsRes, inqRes, convRes] =
        await Promise.all([
          getAdminOverviewAction(),
          getQuotationsAction(),
          getOrdersAction(),
          getProductsAction(),
          getFaqsAdminAction(),
          getAdminsAction(),
          getInquiriesAdminAction(),
          getAdminConversationsAction(),
        ]);

      const firstError =
        (!overviewRes?.success && (overviewRes as any)?.error) ||
        (!convRes?.success && convRes?.error) ||
        (!inqRes?.success && inqRes?.error) ||
        null;
      if (firstError) setAuthError(firstError);

      if (overviewRes?.metrics) setMetrics(overviewRes.metrics);
      if (quotesRes?.quotations) setQuotationsList(quotesRes.quotations);
      if (ordersRes?.orders) setOrdersList(ordersRes.orders);
      if (Array.isArray(prodsRes) && prodsRes.length > 0) setProductsList(prodsRes);
      if (faqsRes?.faqs) setFaqsList(faqsRes.faqs);
      if (adminsRes?.admins) {
        setAdminsList(adminsRes.admins);
        setCurrentAdminId(adminsRes.currentAdminId || null);
        setSuperAdminId(adminsRes.superAdminId || null);
        setIsSuperAdmin(Boolean(adminsRes.isSuperAdmin));
      }
      if (inqRes?.inquiries) setInquiriesList(inqRes.inquiries);
      if (convRes?.orderThreads) {
        setOrderThreads(convRes.orderThreads);
        setSelectedThread((prev) =>
          prev ||
          (convRes.orderThreads.length > 0
            ? { kind: "order", id: convRes.orderThreads[0].id }
            : null)
        );
      }
      if (convRes?.quotationThreads) {
        setQuotationThreads(convRes.quotationThreads);
        setSelectedThread((prev) =>
          prev ||
          ((!convRes?.orderThreads || convRes.orderThreads.length === 0) &&
          convRes.quotationThreads.length > 0
            ? { kind: "quotation", id: convRes.quotationThreads[0].id }
            : null)
        );
      }
    } catch (err: any) {
      console.error("Admin load error:", err);
      setAuthError(err?.message || "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Subscribe to live chat & order/quotation/inquiry push events via SSE + Postgres LISTEN/NOTIFY (zero polling)
  useEffect(() => {
    if (loading || authError) return;
    let cancelled = false;
    let hasConnectedOnce = false;

    const appendMessageToThreads = (threads: any[], targetId: string, incoming: any): any[] => {
      let found = false;
      const next = threads.map((t) => {
        if (String(t.id).trim().toUpperCase() !== targetId) return t;
        found = true;
        const existing = Array.isArray(t.messages) ? t.messages : [];
        if (existing.some((m: any) => m.id === incoming.id)) return t;
        return {
          ...t,
          messages: [...existing, incoming],
          lastActivityAt: incoming.createdAt,
        };
      });
      if (!found) return threads;
      return next.sort(
        (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
      );
    };

    const handleRealtimePayload = (payload: any) => {
      if (cancelled || !payload) return;

      if (payload.type === "entity_updated") {
        const domain =
          payload.domain === "order" ||
          payload.domain === "quotation" ||
          payload.domain === "inquiry"
            ? payload.domain
            : "all";
        scheduleDomainRefresh(domain);
        return;
      }

      if (payload.refetch && (payload.kind === "order" || payload.kind === "quotation")) {
        scheduleDomainRefresh(payload.kind);
        return;
      }

      if (!payload?.message?.id || !payload?.entityId) return;
      const targetId = String(payload.entityId).trim().toUpperCase();
      if (payload.kind === "order") {
        if (!knownOrderIdsRef.current.has(targetId)) {
          scheduleDomainRefresh("order");
        } else {
          setOrderThreads((prev) => {
            const next = appendMessageToThreads(prev, targetId, payload.message);
            if (next === prev && !prev.some((t) => String(t.id).trim().toUpperCase() === targetId)) {
              scheduleDomainRefresh("order");
            }
            return next;
          });
        }
      } else if (payload.kind === "quotation") {
        if (!knownQuotationIdsRef.current.has(targetId)) {
          scheduleDomainRefresh("quotation");
        } else {
          setQuotationThreads((prev) => {
            const next = appendMessageToThreads(prev, targetId, payload.message);
            if (next === prev && !prev.some((t) => String(t.id).trim().toUpperCase() === targetId)) {
              scheduleDomainRefresh("quotation");
            }
            return next;
          });
        }
      }
    };

    const pusher = createPusherClient();
    let es: EventSource | null = null;
    let pusherChannel: any = null;
    let pusherSubscribedOnce = false;

    const startSseFallback = () => {
      if (es || cancelled) return;
      setRealtimeState("fallback");
      es = new EventSource("/api/chat/stream?scope=admin");

      es.onopen = () => {
        if (cancelled) return;
        if (hasConnectedOnce) {
          scheduleDomainRefresh("all");
        }
        hasConnectedOnce = true;
      };

      es.onmessage = (event) => {
        if (cancelled) return;
        try {
          handleRealtimePayload(JSON.parse(event.data));
        } catch {
          // ignore malformed frames
        }
      };
    };

    if (pusher) {
      pusherChannel = pusher.subscribe("private-admin");
      pusherChannel.bind("pusher:subscription_succeeded", () => {
        if (cancelled) return;
        setRealtimeState("live");
        if (pusherSubscribedOnce) {
          scheduleDomainRefresh("all");
        }
        pusherSubscribedOnce = true;
      });
      pusherChannel.bind("pusher:subscription_error", (err: any) => {
        console.error("Admin Pusher subscription failed, falling back to SSE:", err);
        startSseFallback();
      });
      pusherChannel.bind("realtime-event", (payload: any) => {
        handleRealtimePayload(payload);
      });
    } else {
      startSseFallback();
    }

    const unsubBroadcast = subscribeClientRealtime((event) => {
      handleRealtimePayload(event);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (pusher?.connection.state === "connected") return;
      const now = Date.now();
      if (now - lastVisibilitySyncRef.current < 15000) return;
      lastVisibilitySyncRef.current = now;
      scheduleDomainRefresh("all");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      unsubBroadcast();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      es?.close();
      disconnectPusherClient(pusher, pusherChannel);
    };
  }, [loading, authError]);

  const pendingReviewsCount = ordersList.filter(
    (o) =>
      o.customerReview &&
      !o.customerReview.approvedForPublic &&
      !o.customerReview.commentRemovedAt
  ).length;

  const navItems: {
    id: AdminTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview & Metrics", icon: LayoutDashboard },
    { id: "quotations", label: "Quotations", icon: FileSpreadsheet, badge: metrics.pendingQuotes },
    { id: "orders", label: "Orders & Timeline", icon: Package, badge: metrics.activeOrders },
    { id: "reviews", label: "Reviews", icon: Star, badge: pendingReviewsCount },
    { id: "products", label: "Products", icon: Layers },
    { id: "faqs", label: "Knowledge FAQs", icon: HelpCircle },
    { id: "admins", label: "Admins", icon: Users },
    { id: "inquiries", label: "Inquiries", icon: MessageSquare, badge: metrics.openInquiries },
  ];

  const activeNavLabel = navItems.find((item) => item.id === activeTab)?.label || "Admin Console";

  return (
    <div className="min-h-screen bg-white flex flex-col md:flex-row">
      {/* MOBILE TOP BAR (< md) */}
      <header className="sticky top-0 z-40 md:hidden bg-neutral-900 text-white border-b border-neutral-800 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={BRAND_ASSETS.logo}
            alt="Miximize"
            className="w-8 h-8 object-cover border border-neutral-700 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="font-serif text-base font-semibold text-white leading-tight truncate">
              {activeNavLabel}
            </h2>
            <p className="text-[9px] uppercase tracking-[0.16em] text-accent flex items-center gap-1.5">
              <span>Miximize Admin</span>
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  realtimeState === "live"
                    ? "bg-emerald-400"
                    : realtimeState === "fallback"
                    ? "bg-amber-400"
                    : "bg-neutral-500"
                }`}
              />
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((prev) => !prev)}
          aria-label="Toggle admin navigation"
          className="p-2 text-white shrink-0"
        >
          {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* MOBILE SLIDE-OVER DRAWER (< md) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-neutral-900 text-white h-full flex flex-col justify-between border-r border-neutral-800 overflow-y-auto shadow-2xl">
            <div>
              <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={BRAND_ASSETS.logo}
                    alt="Miximize"
                    className="w-9 h-9 object-cover border border-neutral-700"
                  />
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-white leading-tight">
                      Admin Console
                    </h2>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-accent">
                      Miximize Operations
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation"
                  className="p-1.5 text-neutral-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="p-3 space-y-1">
                {navItems.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? "bg-accent text-white font-semibold"
                          : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{tab.label}</span>
                      </div>
                      {tab.badge && tab.badge > 0 ? (
                        <span className={`text-xs px-2 py-0.5 ${isActive ? "text-white" : "text-accent"}`}>
                          {tab.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-3 border-t border-neutral-800">
              <button
                onClick={async () => {
                  await signOut();
                  window.location.href = "/admin/login";
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* DESKTOP SIDEBAR NAVIGATION (md+) */}
      <aside className="hidden md:flex md:w-64 bg-neutral-900 text-white shrink-0 flex-col justify-between border-r border-neutral-800 sticky top-0 self-start h-screen overflow-y-auto">
        <div>
          <div className="p-6 border-b border-neutral-800">
            <div className="flex items-center gap-3">
              <img
                src={BRAND_ASSETS.logo}
                alt="Miximize"
                className="w-10 h-10 object-cover border border-neutral-700"
              />
              <div>
                <h2 className="font-serif text-xl font-semibold text-white leading-tight tracking-wide">
                  Admin Console
                </h2>
                <p className="text-[10px] uppercase tracking-[0.18em] text-accent mt-0.5 flex items-center gap-1.5">
                  <span>Miximize Operations</span>
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full ${
                      realtimeState === "live"
                        ? "bg-emerald-400"
                        : realtimeState === "fallback"
                        ? "bg-amber-400"
                        : "bg-neutral-500"
                    }`}
                    title={
                      realtimeState === "live"
                        ? "Realtime connected (Pusher)"
                        : realtimeState === "fallback"
                        ? "Realtime fallback (SSE)"
                        : "Connecting realtime..."
                    }
                  />
                </p>
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-accent text-white font-semibold"
                      : "text-neutral-300 hover:bg-neutral-800 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </div>
                  {tab.badge && tab.badge > 0 ? (
                    <span className={`text-xs px-2 py-0.5 ${isActive ? "text-white" : "text-accent"}`}>
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-neutral-800">
          <button
            onClick={async () => {
              await signOut();
              window.location.href = "/admin/login";
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm font-medium text-neutral-300 hover:bg-neutral-800 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* MAIN VIEWPORT */}
      <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl mx-auto w-full min-w-0 overflow-x-hidden">
        {authError && (
          <div className="mb-6 p-4 rounded-xl bg-white border border-destructive text-destructive text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-destructive" />
              <span>{authError}</span>
            </div>
            <button
              onClick={loadData}
              className="px-3 py-1 rounded bg-white border border-destructive hover:bg-destructive hover:text-white font-semibold text-destructive shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === "overview" && (
          <AdminOverviewTab metrics={metrics} adminsCount={adminsList.length} />
        )}

        {activeTab === "quotations" && (
          <AdminQuotationsTab
            quotationsList={quotationsList}
            setQuotationsList={setQuotationsList}
            setOrdersList={setOrdersList}
            onReload={silentReload}
          />
        )}

        {activeTab === "orders" && (
          <AdminOrdersTab
            ordersList={ordersList}
            setOrdersList={setOrdersList}
            setOrderThreads={setOrderThreads}
            onOpenPaymentVerify={setPaymentVerifyOrder}
            onOpenOrderChat={(orderId) => {
              setSelectedThread({ kind: "order", id: orderId });
              setActiveTab("inquiries");
            }}
            onReload={silentReload}
          />
        )}

        {activeTab === "reviews" && (
          <AdminReviewsTab ordersList={ordersList} setOrdersList={setOrdersList} />
        )}

        {activeTab === "products" && (
          <AdminProductsTab productsList={productsList} setProductsList={setProductsList} />
        )}

        {activeTab === "faqs" && (
          <AdminFaqsTab faqsList={faqsList} setFaqsList={setFaqsList} />
        )}

        {activeTab === "admins" && (
          <AdminUsersTab
            adminsList={adminsList}
            currentAdminId={currentAdminId}
            superAdminId={superAdminId}
            isSuperAdmin={isSuperAdmin}
            onAdminsUpdated={({ admins, currentAdminId: cur, superAdminId: sup, isSuperAdmin: isSup }) => {
              setAdminsList(admins);
              setCurrentAdminId(cur);
              setSuperAdminId(sup);
              setIsSuperAdmin(isSup);
            }}
          />
        )}

        {activeTab === "inquiries" && (
          <AdminInquiriesTab
            orderThreads={orderThreads}
            quotationThreads={quotationThreads}
            setOrderThreads={setOrderThreads}
            setQuotationThreads={setQuotationThreads}
            selectedThread={selectedThread}
            setSelectedThread={setSelectedThread}
            ordersList={ordersList}
            inquiriesList={inquiriesList}
            setInquiriesList={setInquiriesList}
            loading={loading}
            onReload={silentReload}
            onOpenPaymentVerify={setPaymentVerifyOrder}
          />
        )}
      </main>

      <AdminPaymentVerifyDialog
        order={paymentVerifyOrder}
        onClose={() => setPaymentVerifyOrder(null)}
        onReload={silentReload}
      />
    </div>
  );
}
