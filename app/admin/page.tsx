"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { toast } from "sonner";
import {
  LayoutDashboard,
  FileSpreadsheet,
  Package,
  Layers,
  HelpCircle,
  Users,
  MessageSquare,
  AlertTriangle,
  Star,
} from "lucide-react";
import {
  getAdminOverviewAction,
  getFaqsAdminAction,
  getInquiriesAdminAction,
  getAdminConversationsAction,
} from "@/lib/actions/admin";
import { getAdminsAction } from "@/lib/actions/admin-users";
import { getQuotationsAction } from "@/lib/actions/quotations";
import { getOrdersAction } from "@/lib/actions/orders";
import { getProductsAction } from "@/lib/actions/products";
import {
  EMPTY_METRICS,
  doesOrderNeedAttention,
  isQuotationNeedsAction,
  type AdminMetrics,
  type AdminTabId,
  type SelectedThread,
} from "@/components/admin/types";
import { AdminSidebar, type AdminNavItem } from "@/components/admin/AdminSidebar";
import { AdminOverviewTab } from "@/components/admin/AdminOverviewTab";
import { AdminQuotationsTab } from "@/components/admin/AdminQuotationsTab";
import { AdminOrdersTab } from "@/components/admin/AdminOrdersTab";
import { AdminProductsTab } from "@/components/admin/AdminProductsTab";
import { AdminFaqsTab } from "@/components/admin/AdminFaqsTab";
import { AdminUsersTab } from "@/components/admin/AdminUsersTab";
import { AdminInquiriesTab } from "@/components/admin/AdminInquiriesTab";
import { AdminReviewsTab } from "@/components/admin/AdminReviewsTab";
import { AdminPaymentVerifyDialog } from "@/components/admin/AdminOrderActionDialogs";
import {
  useRealtimeChannel,
  type RealtimeConnectionState,
} from "@/hooks/use-realtime-channel";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [metrics, setMetrics] = useState<AdminMetrics>(EMPTY_METRICS);
  const [quotationsList, setQuotationsList] = useState<any[]>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);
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
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [quotationsLoaded, setQuotationsLoaded] = useState(false);
  const [adminsLoaded, setAdminsLoaded] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [realtimeState, setRealtimeState] = useState<RealtimeConnectionState>("connecting");

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const knownQuotationIdsRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef<boolean>(false);
  const queuedDomainsRef = useRef<Set<"order" | "quotation" | "inquiry" | "all">>(new Set());
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedResourcesRef = useRef<Set<string>>(new Set());
  const loadingResourcesRef = useRef<Set<string>>(new Set());
  const refreshSeqRef = useRef<number>(0);
  const recentToastRef = useRef<Map<string, number>>(new Map());
  const lastLocalRefreshAtRef = useRef<Record<string, number>>({});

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

  const ensureTabLoaded = useCallback(async (tab: AdminTabId) => {
    const loaded = loadedResourcesRef.current;
    const inFlight = loadingResourcesRef.current;

    const needed: string[] = [];
    if (tab === "quotations") needed.push("quotations");
    if (tab === "orders" || tab === "reviews") needed.push("orders");
    if (tab === "products") needed.push("products");
    if (tab === "faqs") needed.push("faqs");
    if (tab === "admins") needed.push("admins");
    if (tab === "inquiries") needed.push("inquiries", "conversations", "orders");

    const toFetch = needed.filter((key) => !loaded.has(key) && !inFlight.has(key));
    if (toFetch.length === 0) return;

    toFetch.forEach((key) => inFlight.add(key));
    if (tab === "inquiries") setInquiriesLoading(true);

    try {
      const results = await Promise.all(
        toFetch.map(async (key) => {
          switch (key) {
            case "quotations":
              return [key, await getQuotationsAction()] as const;
            case "orders":
              return [key, await getOrdersAction()] as const;
            case "products":
              return [key, await getProductsAction()] as const;
            case "faqs":
              return [key, await getFaqsAdminAction()] as const;
            case "admins":
              return [key, await getAdminsAction()] as const;
            case "inquiries":
              return [key, await getInquiriesAdminAction()] as const;
            case "conversations":
              return [key, await getAdminConversationsAction()] as const;
            default:
              return [key, null] as const;
          }
        })
      );

      for (const [key, res] of results) {
        inFlight.delete(key);
        if (!res) continue;

        if (key === "quotations" && (res as any)?.quotations) {
          setQuotationsList((res as any).quotations);
          setQuotationsLoaded(true);
          loaded.add(key);
        } else if (key === "orders" && (res as any)?.orders) {
          setOrdersList((res as any).orders);
          setOrdersLoaded(true);
          loaded.add(key);
        } else if (key === "products" && Array.isArray(res)) {
          if (res.length > 0) setProductsList(res);
          loaded.add(key);
        } else if (key === "faqs" && (res as any)?.faqs) {
          setFaqsList((res as any).faqs);
          loaded.add(key);
        } else if (key === "admins" && (res as any)?.admins) {
          setAdminsList((res as any).admins);
          setCurrentAdminId((res as any).currentAdminId || null);
          setSuperAdminId((res as any).superAdminId || null);
          setIsSuperAdmin(Boolean((res as any).isSuperAdmin));
          setAdminsLoaded(true);
          loaded.add(key);
        } else if (key === "inquiries" && (res as any)?.inquiries) {
          setInquiriesList((res as any).inquiries);
          loaded.add(key);
        } else if (key === "conversations") {
          const convRes = res as any;
          if (convRes?.orderThreads) {
            setOrderThreads(convRes.orderThreads);
          }
          if (convRes?.quotationThreads) {
            setQuotationThreads(convRes.quotationThreads);
          }
          setSelectedThread((prev) => {
            if (prev) return prev;
            if (convRes?.orderThreads?.length > 0) {
              return { kind: "order", id: convRes.orderThreads[0].id };
            }
            if (convRes?.quotationThreads?.length > 0) {
              return { kind: "quotation", id: convRes.quotationThreads[0].id };
            }
            return null;
          });
          loaded.add(key);
        }
      }
    } catch {
      toFetch.forEach((key) => inFlight.delete(key));
    } finally {
      if (tab === "inquiries") setInquiriesLoading(false);
    }
  }, []);

  const refreshDomains = useCallback(
    async (domains: Set<"order" | "quotation" | "inquiry" | "all">) => {
      if (refreshInFlightRef.current) {
        domains.forEach((d) => queuedDomainsRef.current.add(d));
        return;
      }

      refreshInFlightRef.current = true;
      const seq = ++refreshSeqRef.current;
      const loaded = loadedResourcesRef.current;
      const isAll = domains.has("all");
      const needOrders = (isAll || domains.has("order")) && loaded.has("orders");
      const needQuotes =
        (isAll || domains.has("quotation") || domains.has("order")) && loaded.has("quotations");
      const needInquiries = (isAll || domains.has("inquiry")) && loaded.has("inquiries");
      const needConversations =
        (isAll || domains.has("order") || domains.has("quotation") || domains.has("inquiry")) &&
        loaded.has("conversations");

      try {
        const [overviewRes, ordersRes, quotesRes, inqRes, convRes] = await Promise.all([
          getAdminOverviewAction(),
          needOrders ? getOrdersAction() : Promise.resolve(null),
          needQuotes ? getQuotationsAction() : Promise.resolve(null),
          needInquiries ? getInquiriesAdminAction() : Promise.resolve(null),
          needConversations ? getAdminConversationsAction() : Promise.resolve(null),
        ]);

        if (seq !== refreshSeqRef.current) return;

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
    },
    []
  );

  const scheduleDomainRefresh = useCallback(
    (domain: "order" | "quotation" | "inquiry" | "all") => {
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
    },
    [refreshDomains]
  );

  const reloadDomain = useCallback(
    async (domain: "order" | "quotation" | "inquiry" | "all") => {
      const now = Date.now();
      lastLocalRefreshAtRef.current[domain] = now;
      if (domain === "all") {
        lastLocalRefreshAtRef.current.order = now;
        lastLocalRefreshAtRef.current.quotation = now;
        lastLocalRefreshAtRef.current.inquiry = now;
      }
      await refreshDomains(new Set([domain]));
    },
    [refreshDomains]
  );

  const reloadOrders = useCallback(() => reloadDomain("order"), [reloadDomain]);
  const reloadQuotations = useCallback(() => reloadDomain("quotation"), [reloadDomain]);
  const reloadAll = useCallback(() => reloadDomain("all"), [reloadDomain]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    loadedResourcesRef.current.clear();
    loadingResourcesRef.current.clear();
    setOrdersLoaded(false);
    setQuotationsLoaded(false);
    setAdminsLoaded(false);
    try {
      const overviewRes = await getAdminOverviewAction();
      if (!overviewRes?.success && (overviewRes as any)?.error) {
        setAuthError((overviewRes as any).error);
      }
      if (overviewRes?.metrics) {
        setMetrics(overviewRes.metrics);
      }
    } catch (err: any) {
      console.error("Admin load error:", err);
      setAuthError(err?.message || "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (loading || authError) return;
    void ensureTabLoaded(activeTab);
  }, [activeTab, loading, authError, ensureTabLoaded]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const handleRealtimePayload = useCallback(
    (payload: any) => {
      if (!payload) return;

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

      if (payload.type === "entity_updated") {
        const entityId = payload.entityId ? String(payload.entityId).trim() : "";
        if (
          payload.domain === "quotation" &&
          entityId &&
          (payload.action === "quotation_accepted" || payload.action === "revision_requested")
        ) {
          const toastKey = `${payload.action}:${entityId}`;
          const now = Date.now();
          const lastShown = recentToastRef.current.get(toastKey) || 0;
          if (now - lastShown > 4000) {
            recentToastRef.current.set(toastKey, now);
            if (payload.action === "quotation_accepted") {
              toast.success(`Customer accepted ${entityId}`);
            } else {
              toast.info(`Customer requested a revision on ${entityId}`);
            }
          }
          scheduleDomainRefresh("all");
          return;
        }

        const domain =
          payload.domain === "order" ||
          payload.domain === "quotation" ||
          payload.domain === "inquiry"
            ? payload.domain
            : "all";
        const lastLocal = lastLocalRefreshAtRef.current[domain] || 0;
        if (Date.now() - lastLocal < 1200) {
          return;
        }
        scheduleDomainRefresh(domain);
        return;
      }

      if (payload.refetch && (payload.kind === "order" || payload.kind === "quotation")) {
        scheduleDomainRefresh(payload.kind);
        return;
      }

      if (!payload?.message?.id || !payload?.entityId) return;
      const targetId = String(payload.entityId).trim().toUpperCase();
      const isCustomerMessage = payload.message.senderRole === "customer";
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
      if (isCustomerMessage) {
        scheduleDomainRefresh("inquiry");
      }
    },
    [scheduleDomainRefresh]
  );

  const handleRealtimeSyncAll = useCallback(() => {
    scheduleDomainRefresh("all");
  }, [scheduleDomainRefresh]);

  useRealtimeChannel({
    enabled: !loading && !authError,
    channelName: "private-admin",
    logLabel: "Admin",
    onEvent: handleRealtimePayload,
    onBroadcast: handleRealtimePayload,
    onReconnect: handleRealtimeSyncAll,
    onVisibilitySync: handleRealtimeSyncAll,
    onStateChange: setRealtimeState,
  });

  const pendingReviewsCount = useMemo(() => {
    if (!ordersLoaded) return metrics.pendingReviewsCount ?? 0;
    return ordersList.filter(
      (o) =>
        o.customerReview &&
        !o.customerReview.approvedForPublic &&
        !o.customerReview.commentRemovedAt
    ).length;
  }, [ordersLoaded, ordersList, metrics.pendingReviewsCount]);

  const needsActionQuotesCount = useMemo(() => {
    if (!quotationsLoaded) return metrics.pendingQuotes;
    return quotationsList.filter((q) => isQuotationNeedsAction(q.status)).length;
  }, [quotationsLoaded, quotationsList, metrics.pendingQuotes]);

  const ordersNeedingAttentionCount = useMemo(() => {
    if (!ordersLoaded) return metrics.pendingOrderActions;
    return ordersList.filter((o) => doesOrderNeedAttention(o)).length;
  }, [ordersLoaded, ordersList, metrics.pendingOrderActions]);

  const effectiveAdminsCount = adminsLoaded
    ? adminsList.length
    : metrics.adminsCount ?? adminsList.length;

  const navItems: AdminNavItem[] = [
    { id: "overview", label: "Overview & Metrics", icon: LayoutDashboard },
    { id: "quotations", label: "Quotations", icon: FileSpreadsheet, badge: needsActionQuotesCount },
    { id: "orders", label: "Orders & Timeline", icon: Package, badge: ordersNeedingAttentionCount },
    { id: "reviews", label: "Reviews", icon: Star, badge: pendingReviewsCount },
    { id: "products", label: "Products", icon: Layers },
    { id: "faqs", label: "Knowledge FAQs", icon: HelpCircle },
    { id: "admins", label: "Admins", icon: Users },
    { id: "inquiries", label: "Inquiries", icon: MessageSquare, badge: metrics.openInquiries },
  ];

  const handleOpenOrderInTracker = useCallback(
    (orderId: string, orderStatus?: string | null) => {
      const matched = ordersList.find((o) => o.id === orderId);
      const effectiveStatus = orderStatus ?? matched?.status ?? null;
      setOrderStatusFilter(effectiveStatus === "Archive" ? "Archive" : "all");
      setFocusOrderId(orderId);
      setActiveTab("orders");
    },
    [ordersList]
  );

  const activeNavLabel = navItems.find((item) => item.id === activeTab)?.label || "Admin Console";

  return (
    <div className="min-h-screen bg-white flex flex-col md:flex-row">
      <AdminSidebar
        navItems={navItems}
        activeTab={activeTab}
        activeNavLabel={activeNavLabel}
        mobileNavOpen={mobileNavOpen}
        realtimeState={realtimeState}
        onSelectTab={setActiveTab}
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        onCloseMobileNav={() => setMobileNavOpen(false)}
      />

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
          <AdminOverviewTab
            metrics={metrics}
            adminsCount={effectiveAdminsCount}
            pendingReviewsCount={pendingReviewsCount}
            onNavigate={(tab, statusFilter) => {
              if (tab === "orders") setOrderStatusFilter(statusFilter ?? "all");
              setActiveTab(tab);
            }}
          />
        )}

        {activeTab === "quotations" && (
          <AdminQuotationsTab
            quotationsList={quotationsList}
            setQuotationsList={setQuotationsList}
            ordersList={ordersList}
            setOrdersList={setOrdersList}
            setOrderThreads={setOrderThreads}
            setQuotationThreads={setQuotationThreads}
            onLinkedOrdersCancelled={(cancelledOrders) => {
              if (!ordersLoaded && cancelledOrders.length > 0) {
                setMetrics((prev) => ({
                  ...prev,
                  pendingOrderActions: Math.max(
                    0,
                    prev.pendingOrderActions - cancelledOrders.length
                  ),
                }));
              }
            }}
            onOpenOrderInTracker={handleOpenOrderInTracker}
            onReload={reloadAll}
          />
        )}

        {activeTab === "orders" && (
          <AdminOrdersTab
            ordersList={ordersList}
            setOrdersList={setOrdersList}
            setQuotationsList={setQuotationsList}
            setOrderThreads={setOrderThreads}
            statusFilter={orderStatusFilter}
            onStatusFilterChange={setOrderStatusFilter}
            onOpenPaymentVerify={setPaymentVerifyOrder}
            onOpenOrderChat={(orderId) => {
              setSelectedThread({ kind: "order", id: orderId });
              setActiveTab("inquiries");
            }}
            focusOrderId={focusOrderId}
            onFocusOrderHandled={() => setFocusOrderId(null)}
            onReload={reloadAll}
            loading={!ordersLoaded}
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
            setOrdersList={setOrdersList}
            quotationsList={quotationsList}
            setQuotationsList={setQuotationsList}
            inquiriesList={inquiriesList}
            setInquiriesList={setInquiriesList}
            loading={loading || inquiriesLoading}
            onReload={reloadAll}
            onOpenPaymentVerify={setPaymentVerifyOrder}
            onOpenOrderInTracker={handleOpenOrderInTracker}
          />
        )}
      </main>

      <AdminPaymentVerifyDialog
        order={paymentVerifyOrder}
        onClose={() => setPaymentVerifyOrder(null)}
        onReload={reloadAll}
        onChatMessageCreated={(orderId, chatMessage) => {
          if (!chatMessage?.id) return;
          setOrderThreads((prev) => {
            let found = false;
            const next = prev.map((t) => {
              if (t.id !== orderId) return t;
              found = true;
              const existing = Array.isArray(t.messages) ? t.messages : [];
              if (existing.some((m: any) => m.id === chatMessage.id)) return t;
              return {
                ...t,
                messages: [...existing, chatMessage],
                lastActivityAt: chatMessage.createdAt,
              };
            });
            if (!found) return prev;
            return next.sort(
              (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
            );
          });
        }}
      />
    </div>
  );
}
