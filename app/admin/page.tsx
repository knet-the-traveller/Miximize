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
import { AdminPaymentVerifyDialog } from "@/components/admin/AdminOrderActionDialogs";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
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

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const knownQuotationIdsRef = useRef<Set<string>>(new Set());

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

  // Subscribe to live chat push events via SSE (zero polling)
  useEffect(() => {
    if (loading || authError) return;
    let cancelled = false;
    let refreshingUnknown = false;

    const hydrateUnknownThread = async () => {
      if (cancelled || refreshingUnknown) return;
      refreshingUnknown = true;
      try {
        const convRes = await getAdminConversationsAction();
        if (cancelled || !convRes?.success) return;
        if (convRes.orderThreads) setOrderThreads(convRes.orderThreads);
        if (convRes.quotationThreads) setQuotationThreads(convRes.quotationThreads);
      } catch {
        // ignore transient refresh error
      } finally {
        refreshingUnknown = false;
      }
    };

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

    const es = new EventSource("/api/chat/stream?scope=admin");
    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (!payload?.message?.id || !payload?.entityId) return;
        const targetId = String(payload.entityId).trim().toUpperCase();
        if (payload.kind === "order") {
          if (!knownOrderIdsRef.current.has(targetId)) {
            void hydrateUnknownThread();
          } else {
            setOrderThreads((prev) => appendMessageToThreads(prev, targetId, payload.message));
          }
        } else if (payload.kind === "quotation") {
          if (!knownQuotationIdsRef.current.has(targetId)) {
            void hydrateUnknownThread();
          } else {
            setQuotationThreads((prev) => appendMessageToThreads(prev, targetId, payload.message));
          }
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => {
      cancelled = true;
      es.close();
    };
  }, [loading, authError]);

  const navItems: {
    id: AdminTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview & Metrics", icon: LayoutDashboard },
    { id: "quotations", label: "Quotations", icon: FileSpreadsheet, badge: metrics.pendingQuotes },
    { id: "orders", label: "Orders & Timeline", icon: Package, badge: metrics.activeOrders },
    { id: "products", label: "Products", icon: Layers },
    { id: "faqs", label: "Knowledge FAQs", icon: HelpCircle },
    { id: "admins", label: "Admins", icon: Users },
    { id: "inquiries", label: "Inquiries", icon: MessageSquare, badge: metrics.openInquiries },
  ];

  return (
    <div className="min-h-screen bg-white flex flex-col md:flex-row">
      {/* SIDEBAR NAVIGATION */}
      <aside className="w-full md:w-64 bg-neutral-900 text-white shrink-0 flex flex-col justify-between border-r border-neutral-800 md:sticky md:top-0 md:self-start md:h-screen md:overflow-y-auto">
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
                <p className="text-[10px] uppercase tracking-[0.18em] text-accent mt-0.5">
                  Miximize Operations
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
      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full overflow-x-hidden">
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
            onReload={loadData}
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
            onReload={loadData}
          />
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
            onReload={loadData}
            onOpenPaymentVerify={setPaymentVerifyOrder}
          />
        )}
      </main>

      <AdminPaymentVerifyDialog
        order={paymentVerifyOrder}
        onClose={() => setPaymentVerifyOrder(null)}
        onReload={loadData}
      />
    </div>
  );
}
