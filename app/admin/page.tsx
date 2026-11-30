"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { formatPHP, formatDate, formatEventType } from "@/lib/utils";
import { FALLBACK_PRODUCTS } from "@/lib/products";
import { ProductSvg } from "@/components/illustrations/ProductSvg";
import { toast } from "sonner";
import {
  LayoutDashboard,
  FileSpreadsheet,
  Package,
  Boxes,
  Layers,
  HelpCircle,
  Users,
  MessageSquare,
  Truck,
  RotateCcw,
  Download,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  Search,
  ExternalLink,
  ChevronRight,
  AlertTriangle,
} from "lucide-react";

import {
  getAdminOverviewAction,
  respondToQuotationAction,
  updateProductStockAction,
  saveFaqAction,
  deleteFaqAction,
  replyToInquiryAction,
  getCustomersAction,
  getFaqsAdminAction,
  getInquiriesAdminAction,
  getShippingRatesAdminAction,
  saveProductAction,
  resetDemoDataAction,
} from "@/lib/actions/admin";
import { getQuotationsAction } from "@/lib/actions/quotations";
import { getOrdersAction, updateOrderStatusAction, confirmOrderPaymentAction } from "@/lib/actions/orders";
import { getProductsAction } from "@/lib/actions/products";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<
    "overview" | "quotations" | "orders" | "products" | "inventory" | "faqs" | "customers" | "inquiries" | "shipping"
  >("overview");

  // State collections
  const [metrics, setMetrics] = useState<any>({
    totalQuotes: 0,
    pendingQuotes: 0,
    totalOrders: 0,
    activeOrders: 0,
    openInquiries: 0,
    totalRevenue: 0,
  });
  const [quotationsList, setQuotationsList] = useState<any[]>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>(FALLBACK_PRODUCTS);
  const [faqsList, setFaqsList] = useState<any[]>([]);
  const [customersList, setCustomersList] = useState<any[]>([]);
  const [inquiriesList, setInquiriesList] = useState<any[]>([]);
  const [shippingRatesList, setShippingRatesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Searches
  const [quoteSearch, setQuoteSearch] = useState("");
  const [quoteStatusFilter, setQuoteStatusFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [faqSearch, setFaqSearch] = useState("");

  // Dialog States
  const [activeQuoteDialog, setActiveQuoteDialog] = useState<any | null>(null);
  const [quotePricingForm, setQuotePricingForm] = useState({
    shippingFee: 150,
    discount: 0,
    validUntilDays: 15,
    notes: "Special corporate volume package discount applied.",
    itemPrices: {} as Record<string, number>,
  });

  const [activeOrderDialog, setActiveOrderDialog] = useState<any | null>(null);
  const [orderStatusForm, setOrderStatusForm] = useState({
    status: "In Production",
    notes: "Materials sourced and factory print production initiated.",
    trackingNumber: "",
    carrier: "Lalamove Corporate Express",
  });

  const [activeFaqDialog, setActiveFaqDialog] = useState<any | null>(null);
  const [faqForm, setFaqForm] = useState({
    id: "",
    category: "Ordering & Quotations",
    question: "",
    keywords: "",
    answer: "",
  });

  const [activeInquiryDialog, setActiveInquiryDialog] = useState<any | null>(null);
  const [inquiryReply, setInquiryReply] = useState("");

  const [activeProductDialog, setActiveProductDialog] = useState<any | null>(null);
  const [productForm, setProductForm] = useState({
    id: "",
    name: "",
    categoryId: "drinkware",
    basePrice: 250,
    minQty: 25,
    stock: 100,
    leadTimeDays: 7,
    description: "",
  });

  // Load all initial admin data
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [overviewRes, quotesRes, ordersRes, prodsRes, faqsRes, custsRes, inqRes, shipRes] =
          await Promise.all([
            getAdminOverviewAction(),
            getQuotationsAction(),
            getOrdersAction(),
            getProductsAction(),
            getFaqsAdminAction(),
            getCustomersAction(),
            getInquiriesAdminAction(),
            getShippingRatesAdminAction(),
          ]);

        if (overviewRes?.metrics) setMetrics(overviewRes.metrics);
        if (quotesRes?.quotations) setQuotationsList(quotesRes.quotations);
        if (ordersRes?.orders) setOrdersList(ordersRes.orders);
        if (Array.isArray(prodsRes) && prodsRes.length > 0) setProductsList(prodsRes);
        if (faqsRes?.faqs) setFaqsList(faqsRes.faqs);
        if (custsRes?.customers) setCustomersList(custsRes.customers);
        if (inqRes?.inquiries) setInquiriesList(inqRes.inquiries);
        if (shipRes?.rates) setShippingRatesList(shipRes.rates);
      } catch (err) {
        console.error("Admin load error:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Handlers for Quotation Pricing
  const handleOpenQuoteDialog = (quote: any) => {
    setActiveQuoteDialog(quote);
    const initialItemPrices: Record<string, number> = {};
    (quote.items || []).forEach((item: any) => {
      initialItemPrices[item.id] = Number(item.adminUnitPrice || item.unitPrice || 0);
    });
    setQuotePricingForm({
      shippingFee: Number(quote.adminShippingFee || 150),
      discount: Number(quote.adminDiscount || 0),
      validUntilDays: 15,
      notes: quote.adminNotes || "Special corporate volume package discount applied.",
      itemPrices: initialItemPrices,
    });
  };

  const handleSaveQuotePricing = async () => {
    if (!activeQuoteDialog) return;

    let subtotal = 0;
    const itemPricings = (activeQuoteDialog.items || []).map((item: any) => {
      const uPrice = quotePricingForm.itemPrices[item.id] || Number(item.unitPrice || 0);
      const itemSub = uPrice * item.quantity;
      subtotal += itemSub;
      return {
        itemId: item.id,
        adminUnitPrice: uPrice,
        adminSubtotal: itemSub,
      };
    });

    const grandTotal = Math.max(0, subtotal + quotePricingForm.shippingFee - quotePricingForm.discount);

    const payload = {
      quotationId: activeQuoteDialog.id,
      adminSubtotal: subtotal,
      adminShippingFee: quotePricingForm.shippingFee,
      adminDiscount: quotePricingForm.discount,
      adminGrandTotal: grandTotal,
      adminNotes: quotePricingForm.notes,
      validUntilDays: quotePricingForm.validUntilDays,
      itemPricings,
    };

    const res = await respondToQuotationAction(payload);
    if (res.success) {
      toast.success(`Quotation ${activeQuoteDialog.id} pricing submitted!`);
      setQuotationsList((prev) =>
        prev.map((q) =>
          q.id === activeQuoteDialog.id
            ? {
                ...q,
                status: "Quoted",
                adminSubtotal: String(subtotal),
                adminShippingFee: String(quotePricingForm.shippingFee),
                adminDiscount: String(quotePricingForm.discount),
                adminGrandTotal: String(grandTotal),
                adminNotes: quotePricingForm.notes,
              }
            : q
        )
      );
      setActiveQuoteDialog(null);
    } else {
      toast.error(res.error || "Failed to submit pricing response");
    }
  };

  // Handlers for Orders
  const handleOpenOrderDialog = (order: any) => {
    setActiveOrderDialog(order);
    setOrderStatusForm({
      status: order.status || "In Production",
      notes: "Status updated by admin console.",
      trackingNumber: order.trackingNumber || "",
      carrier: order.carrier || "Lalamove Corporate Express",
    });
  };

  const handleSaveOrderStatus = async () => {
    if (!activeOrderDialog) return;
    const noteText = `${orderStatusForm.notes}${
      orderStatusForm.carrier ? ` [Carrier: ${orderStatusForm.carrier}]` : ""
    }${orderStatusForm.trackingNumber ? ` [Tracking: ${orderStatusForm.trackingNumber}]` : ""}`;

    const res = await updateOrderStatusAction({
      orderId: activeOrderDialog.id,
      status: orderStatusForm.status as any,
      note: noteText,
    });
    if (res.success) {
      toast.success(`Order ${activeOrderDialog.id} status updated to ${orderStatusForm.status}!`);
      setOrdersList((prev) =>
        prev.map((o) =>
          o.id === activeOrderDialog.id
            ? {
                ...o,
                status: orderStatusForm.status,
                trackingNumber: orderStatusForm.trackingNumber,
                carrier: orderStatusForm.carrier,
              }
            : o
        )
      );
      setActiveOrderDialog(null);
    } else {
      toast.error(res.error || "Failed to update order status");
    }
  };

  const handleConfirmPayment = async (orderId: string) => {
    const orderToConfirm = ordersList.find((o) => o.id === orderId);
    const paymentId = orderToConfirm?.payments?.[0]?.id || "pay-simulated";
    const res = await confirmOrderPaymentAction(paymentId, orderId);
    if (res.success) {
      toast.success(`Order ${orderId} payment confirmed & moved to In Production!`);
      setOrdersList((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: "In Production",
                payments: [{ status: "Completed" }],
              }
            : o
        )
      );
    } else {
      toast.error(res.error || "Failed to confirm payment");
    }
  };

  // Handlers for Stock Adjustment
  const handleUpdateStock = async (productId: string, currentStock: number, delta: number) => {
    const newStock = Math.max(0, currentStock + delta);
    const res = await updateProductStockAction(productId, newStock);
    if (res.success) {
      toast.success(`Stock updated to ${newStock}`);
      setProductsList((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, stock: newStock } : p))
      );
    } else {
      toast.error(res.error || "Failed to update stock");
    }
  };

  // Handlers for FAQs
  const handleSaveFaq = async () => {
    if (!faqForm.question || !faqForm.answer) {
      toast.error("Question and answer are required");
      return;
    }
    const keywords = faqForm.keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    const res = await saveFaqAction({
      id: faqForm.id || undefined,
      category: faqForm.category,
      question: faqForm.question,
      keywords,
      answer: faqForm.answer,
    });

    if (res.success) {
      toast.success(faqForm.id ? "FAQ updated!" : "New FAQ added!");
      if (faqForm.id) {
        setFaqsList((prev) =>
          prev.map((f) =>
            f.id === faqForm.id
              ? { ...f, category: faqForm.category, question: faqForm.question, keywords, answer: faqForm.answer }
              : f
          )
        );
      } else {
        setFaqsList((prev) => [
          ...prev,
          {
            id: `faq-${Date.now()}`,
            category: faqForm.category,
            question: faqForm.question,
            keywords,
            answer: faqForm.answer,
          },
        ]);
      }
      setActiveFaqDialog(null);
    } else {
      toast.error(res.error || "Failed to save FAQ");
    }
  };

  const handleDeleteFaq = async (faqId: string) => {
    if (!confirm("Are you sure you want to delete this FAQ?")) return;
    const res = await deleteFaqAction(faqId);
    if (res.success) {
      toast.success("FAQ removed");
      setFaqsList((prev) => prev.filter((f) => f.id !== faqId));
    } else {
      toast.error(res.error || "Failed to delete FAQ");
    }
  };

  // Handlers for Inquiries
  const handleReplyInquiry = async () => {
    if (!activeInquiryDialog || !inquiryReply) return;
    const res = await replyToInquiryAction(activeInquiryDialog.id, inquiryReply);
    if (res.success) {
      toast.success(`Reply sent for inquiry ${activeInquiryDialog.id}!`);
      setInquiriesList((prev) =>
        prev.map((inq) =>
          inq.id === activeInquiryDialog.id
            ? { ...inq, status: "Resolved", adminReply: inquiryReply }
            : inq
        )
      );
      setActiveInquiryDialog(null);
      setInquiryReply("");
    } else {
      toast.error(res.error || "Failed to send reply");
    }
  };

  // Handlers for Products CRUD
  const handleSaveProduct = async () => {
    if (!productForm.name) {
      toast.error("Product name is required");
      return;
    }
    const res = await saveProductAction(productForm);
    if (res.success) {
      toast.success(productForm.id ? "Product updated!" : "New product created!");
      if (productForm.id) {
        setProductsList((prev) =>
          prev.map((p) =>
            p.id === productForm.id ? { ...p, ...productForm } : p
          )
        );
      } else {
        setProductsList((prev) => [
          ...prev,
          {
            ...productForm,
            id: `prod-${Date.now()}`,
            slug: productForm.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          },
        ]);
      }
      setActiveProductDialog(null);
    } else {
      toast.error(res.error || "Failed to save product");
    }
  };

  // Reset demo data handler
  const handleResetDemoData = async () => {
    if (confirm("Reset demo data to initial state? This resets quotations, orders, and inquiries.")) {
      const res = await resetDemoDataAction();
      if (res.success) {
        toast.success("Demo data reset successfully!");
        window.location.reload();
      } else {
        toast.error(res.error || "Failed to reset demo data");
      }
    }
  };

  // Filtered Quotations
  const filteredQuotes = quotationsList.filter((q) => {
    const matchesSearch =
      q.id?.toLowerCase().includes(quoteSearch.toLowerCase()) ||
      q.customerName?.toLowerCase().includes(quoteSearch.toLowerCase()) ||
      q.company?.toLowerCase().includes(quoteSearch.toLowerCase());
    const matchesStatus = quoteStatusFilter === "all" || q.status === quoteStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered Orders
  const filteredOrders = ordersList.filter((o) => {
    const matchesSearch =
      o.id?.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.customerName?.toLowerCase().includes(orderSearch.toLowerCase()) ||
      o.company?.toLowerCase().includes(orderSearch.toLowerCase());
    const matchesStatus = orderStatusFilter === "all" || o.status === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered FAQs
  const filteredFaqs = faqsList.filter((f) => {
    return (
      f.question?.toLowerCase().includes(faqSearch.toLowerCase()) ||
      f.answer?.toLowerCase().includes(faqSearch.toLowerCase()) ||
      (f.keywords || []).some((k: string) => k.toLowerCase().includes(faqSearch.toLowerCase()))
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* SIDEBAR NAVIGATION */}
      <aside className="w-full md:w-64 bg-slate-900 text-white shrink-0 flex flex-col justify-between">
        <div>
          <div className="p-6 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-500 text-slate-900 font-extrabold flex items-center justify-center text-xl">
                M
              </div>
              <div>
                <h2 className="font-bold text-lg text-white leading-tight">Admin Console</h2>
                <p className="text-xs text-slate-400">Miximize Operations</p>
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {[
              { id: "overview", label: "Overview & Metrics", icon: LayoutDashboard },
              { id: "quotations", label: "Quotations", icon: FileSpreadsheet, badge: metrics.pendingQuotes },
              { id: "orders", label: "Orders & Timeline", icon: Package, badge: metrics.activeOrders },
              { id: "products", label: "Products CRUD", icon: Layers },
              { id: "inventory", label: "Inventory Stock", icon: Boxes },
              { id: "faqs", label: "AI Knowledge FAQs", icon: HelpCircle },
              { id: "customers", label: "Customers", icon: Users },
              { id: "inquiries", label: "Inquiries", icon: MessageSquare, badge: metrics.openInquiries },
              { id: "shipping", label: "Shipping Rates", icon: Truck },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-amber-500 text-slate-950 font-semibold shadow"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </div>
                  {tab.badge && tab.badge > 0 ? (
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        isActive ? "bg-slate-900 text-amber-400" : "bg-amber-500/20 text-amber-400"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <button
            onClick={handleResetDemoData}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-300 border border-rose-500/30 rounded-lg hover:bg-rose-500/10 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Data
          </button>
          <div className="text-center text-[11px] text-slate-400">
            Signed in as <span className="text-white font-medium">Administrator</span>
          </div>
        </div>
      </aside>

      {/* MAIN VIEWPORT */}
      <main className="flex-1 p-6 md:p-8 max-w-7xl mx-auto w-full overflow-x-hidden">
        {/* ================= TAB: OVERVIEW ================= */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Operations Overview</h1>
                <p className="text-sm text-slate-500">Real-time pipeline metrics and order status distribution.</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/api/admin/export?type=quotations"
                  download
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" /> Export Quotes CSV
                </a>
                <a
                  href="/api/admin/export?type=orders"
                  download
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" /> Export Orders CSV
                </a>
              </div>
            </div>

            {/* Metric KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Confirmed Revenue</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-2">{formatPHP(metrics.totalRevenue)}</div>
                <div className="text-xs text-slate-400 mt-1">From verified customer orders</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Open Quotations</div>
                <div className="text-2xl font-extrabold text-blue-900 mt-2">{metrics.pendingQuotes}</div>
                <div className="text-xs text-slate-400 mt-1">Submitted / Under Review</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Awaiting Payment</div>
                <div className="text-2xl font-extrabold text-amber-600 mt-2">{metrics.activeOrders}</div>
                <div className="text-xs text-slate-400 mt-1">Orders in checkout pipeline</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Customers</div>
                <div className="text-2xl font-extrabold text-emerald-600 mt-2">{customersList.length || 1}</div>
                <div className="text-xs text-slate-400 mt-1">Registered corporate buyers</div>
              </div>
            </div>

            {/* Recent Quotations Quick Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 text-sm">Recent Quotation Requests</h3>
                <button
                  onClick={() => setActiveTab("quotations")}
                  className="text-xs font-medium text-blue-900 hover:underline flex items-center gap-1"
                >
                  View all ({quotationsList.length}) <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Quote ID</th>
                      <th className="px-4 py-3">Customer / Company</th>
                      <th className="px-4 py-3">Event Type</th>
                      <th className="px-4 py-3">Est. Total</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {quotationsList.slice(0, 5).map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">{q.id}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{q.customerName}</div>
                          <div className="text-slate-400 text-[11px]">{q.company || q.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                            {q.items?.[0]
                              ? formatEventType(q.items[0].eventType, q.items[0].eventTypeOther)
                              : "General"}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {formatPHP(q.adminGrandTotal || q.estimatedTotal)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full font-medium text-[10px] ${
                              q.status === "Quoted"
                                ? "bg-emerald-100 text-emerald-800"
                                : q.status === "Accepted"
                                ? "bg-blue-100 text-blue-900"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {q.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleOpenQuoteDialog(q)}
                            className="px-2.5 py-1 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded"
                          >
                            Respond
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: QUOTATIONS ================= */}
        {activeTab === "quotations" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Quotation Management</h1>
                <p className="text-sm text-slate-500">
                  Review submitted quotation requests, apply bulk pricing, set discount tiers, and respond.
                </p>
              </div>
              <a
                href="/api/admin/export?type=quotations"
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> Export Quotes CSV
              </a>
            </div>

            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by quote ID, customer name, company..."
                  value={quoteSearch}
                  onChange={(e) => setQuoteSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
              <select
                value={quoteStatusFilter}
                onChange={(e) => setQuoteStatusFilter(e.target.value)}
                className="w-full sm:w-48 py-2 px-3 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="all">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Quoted">Quoted</option>
                <option value="Accepted">Accepted</option>
                <option value="Declined">Declined</option>
                <option value="Revision Requested">Revision Requested</option>
              </select>
            </div>

            {/* Quotations Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Quote ID</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Customer &amp; Company</th>
                      <th className="px-4 py-3">Items Summary</th>
                      <th className="px-4 py-3">Intended Event</th>
                      <th className="px-4 py-3">Quoted / Est. Total</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredQuotes.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                          No quotation requests found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredQuotes.map((q) => (
                        <tr key={q.id} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">{q.id}</td>
                          <td className="px-4 py-3 text-slate-500">{formatDate(q.createdAt)}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{q.customerName}</div>
                            <div className="text-[11px] text-slate-400">{q.company || q.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-700">
                              {q.items?.[0]?.productName || "Custom Package"}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Qty: {q.items?.[0]?.quantity || 1}
                              {q.items && q.items.length > 1 ? ` (+${q.items.length - 1} more items)` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-medium">
                              {q.items?.[0]
                                ? formatEventType(q.items[0].eventType, q.items[0].eventTypeOther)
                                : "Corporate"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">
                              {formatPHP(q.adminGrandTotal || q.estimatedTotal)}
                            </div>
                            {q.adminGrandTotal && (
                              <div className="text-[10px] text-emerald-600 font-medium">Formal Quote Issued</div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full font-medium text-[10px] ${
                                q.status === "Quoted"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : q.status === "Accepted"
                                  ? "bg-blue-100 text-blue-900"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {q.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => handleOpenQuoteDialog(q)}
                              className="px-3 py-1 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-sm"
                            >
                              Price Quote
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: ORDERS ================= */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Orders &amp; Timeline Tracker</h1>
                <p className="text-sm text-slate-500">
                  Update 8-stage manufacturing timeline, verify payments, and manage tracking couriers.
                </p>
              </div>
              <a
                href="/api/admin/export?type=orders"
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> Export Orders CSV
              </a>
            </div>

            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by order ID, customer name, company..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="w-full sm:w-48 py-2 px-3 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="all">All Statuses</option>
                <option value="Pending Payment">Pending Payment</option>
                <option value="Payment Confirmed">Payment Confirmed</option>
                <option value="Production Queued">Production Queued</option>
                <option value="In Production">In Production</option>
                <option value="Quality Inspection">Quality Inspection</option>
                <option value="Packed & Ready">Packed & Ready</option>
                <option value="Shipped / Out for Delivery">Shipped / Out for Delivery</option>
                <option value="Delivered">Delivered</option>
              </select>
            </div>

            {/* Orders Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Order ID</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Customer / Company</th>
                      <th className="px-4 py-3">Grand Total</th>
                      <th className="px-4 py-3">Payment Status</th>
                      <th className="px-4 py-3">Production Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                          No confirmed orders found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => {
                        const isPaid =
                          o.payments?.some((p: any) => p.status === "Completed") ||
                          o.status !== "Pending Payment";
                        return (
                          <tr key={o.id} className="hover:bg-slate-50/50">
                            <td className="px-4 py-3 font-mono font-bold text-slate-900">{o.id}</td>
                            <td className="px-4 py-3 text-slate-500">{formatDate(o.createdAt)}</td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{o.customerName}</div>
                              <div className="text-[11px] text-slate-400">{o.company || o.email}</div>
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-900">{formatPHP(o.grandTotal)}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full font-medium text-[10px] ${
                                  isPaid ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {isPaid ? "Paid & Verified" : "Pending Payment"}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="inline-block px-2 py-0.5 rounded-full font-semibold text-[10px] bg-blue-100 text-blue-900">
                                {o.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-2">
                              {!isPaid && (
                                <button
                                  onClick={() => handleConfirmPayment(o.id)}
                                  className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded"
                                >
                                  Verify Payment
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenOrderDialog(o)}
                                className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                              >
                                Update Status
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: PRODUCTS CRUD ================= */}
        {activeTab === "products" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Products Catalog Management</h1>
                <p className="text-sm text-slate-500">
                  Manage product specifications, minimum order quantities, base prices, and descriptions.
                </p>
              </div>
              <button
                onClick={() => {
                  setProductForm({
                    id: "",
                    name: "",
                    categoryId: "drinkware",
                    basePrice: 250,
                    minQty: 25,
                    stock: 100,
                    leadTimeDays: 7,
                    description: "",
                  });
                  setActiveProductDialog(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> New Product
              </button>
            </div>

            {/* Products Grid / Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Base Price</th>
                      <th className="px-4 py-3">MOQ</th>
                      <th className="px-4 py-3">Stock Available</th>
                      <th className="px-4 py-3">Lead Time</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {productsList.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 p-1">
                              <ProductSvg productId={p.id} className="w-full h-full" />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono">{p.id}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-600">{p.categoryId || p.category}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{formatPHP(p.basePrice)}</td>
                        <td className="px-4 py-3 text-slate-600">{p.minQty} pcs</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-semibold text-[10px] ${
                              p.stock > 50
                                ? "bg-emerald-100 text-emerald-800"
                                : p.stock > 0
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {p.stock} units
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{p.leadTimeDays} days</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => {
                              setProductForm({
                                id: p.id,
                                name: p.name,
                                categoryId: p.categoryId || "drinkware",
                                basePrice: Number(p.basePrice),
                                minQty: p.minQty,
                                stock: p.stock,
                                leadTimeDays: p.leadTimeDays,
                                description: p.description,
                              });
                              setActiveProductDialog(true);
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: INVENTORY ================= */}
        {activeTab === "inventory" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Inventory Management &amp; Stock Levels</h1>
              <p className="text-sm text-slate-500">
                Direct stock level adjustments for all corporate giveaway items.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {productsList.map((p) => {
                const isLow = p.stock > 0 && p.stock < 50;
                const isOut = p.stock === 0;
                return (
                  <div
                    key={p.id}
                    className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-lg bg-slate-100 p-1">
                          <ProductSvg productId={p.id} className="w-full h-full" />
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            isOut
                              ? "bg-rose-100 text-rose-800"
                              : isLow
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {isOut ? "OUT OF STOCK" : isLow ? "LOW STOCK" : "IN STOCK"}
                        </span>
                      </div>
                      <h4 className="font-semibold text-slate-900 text-sm line-clamp-1">{p.name}</h4>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">{p.id}</p>
                      <div className="mt-4 text-center">
                        <span className="text-3xl font-extrabold text-slate-900">{p.stock}</span>
                        <span className="text-xs text-slate-400 ml-1">units in warehouse</span>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <button
                        onClick={() => handleUpdateStock(p.id, p.stock, -10)}
                        className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
                      >
                        -10
                      </button>
                      <button
                        onClick={() => handleUpdateStock(p.id, p.stock, -1)}
                        className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
                      >
                        -1
                      </button>
                      <button
                        onClick={() => handleUpdateStock(p.id, p.stock, 1)}
                        className="px-2.5 py-1 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 rounded"
                      >
                        +1
                      </button>
                      <button
                        onClick={() => handleUpdateStock(p.id, p.stock, 50)}
                        className="px-2.5 py-1 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-900 rounded"
                      >
                        +50
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB: FAQS ================= */}
        {activeTab === "faqs" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">AI Knowledge Base FAQs</h1>
                <p className="text-sm text-slate-500">
                  Manage the exact grounded question-and-answer pairs used by the customer-facing AI Assistant.
                </p>
              </div>
              <button
                onClick={() => {
                  setFaqForm({
                    id: "",
                    category: "Ordering & Quotations",
                    question: "",
                    keywords: "",
                    answer: "",
                  });
                  setActiveFaqDialog(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add New FAQ
              </button>
            </div>

            {/* Search Input */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search FAQ questions, answers, or keywords..."
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-900"
                />
              </div>
            </div>

            {/* FAQs List */}
            <div className="space-y-3">
              {filteredFaqs.map((faq) => (
                <div
                  key={faq.id}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-start justify-between gap-4"
                >
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-900">
                        {faq.category}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">{faq.id}</span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm">{faq.question}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {(faq.keywords || []).map((kw: string, i: number) => (
                        <span key={i} className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
                          #{kw}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => {
                        setFaqForm({
                          id: faq.id,
                          category: faq.category,
                          question: faq.question,
                          keywords: (faq.keywords || []).join(", "),
                          answer: faq.answer,
                        });
                        setActiveFaqDialog(true);
                      }}
                      className="p-1.5 text-slate-500 hover:text-blue-900 hover:bg-slate-100 rounded"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteFaq(faq.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB: CUSTOMERS ================= */}
        {activeTab === "customers" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Customer Directory</h1>
              <p className="text-sm text-slate-500">
                Registered B2B client accounts, company entities, and contact details.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Customer Name</th>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Joined Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customersList.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{c.fullName}</td>
                        <td className="px-4 py-3 text-slate-700">{c.company || "N/A"}</td>
                        <td className="px-4 py-3 text-slate-600">{c.email}</td>
                        <td className="px-4 py-3 text-slate-600">{c.phone || "N/A"}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {c.city ? `${c.city}, ${c.region || ""}` : "Metro Manila"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold capitalize ${
                              c.role === "admin" ? "bg-purple-100 text-purple-900" : "bg-blue-100 text-blue-900"
                            }`}
                          >
                            {c.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{formatDate(c.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB: INQUIRIES ================= */}
        {activeTab === "inquiries" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Inquiries &amp; Messages</h1>
              <p className="text-sm text-slate-500">
                Messages submitted by prospective clients and giveaway coordinators.
              </p>
            </div>

            <div className="space-y-3">
              {inquiriesList.map((inq) => (
                <div
                  key={inq.id}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          inq.status === "Resolved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {inq.status}
                      </span>
                      <h3 className="font-bold text-slate-900 text-sm mt-1">{inq.subject}</h3>
                    </div>
                    <div className="text-xs text-slate-400">{formatDate(inq.createdAt)}</div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                    &quot;{inq.message}&quot;
                  </p>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                    <div>
                      From: <span className="font-semibold text-slate-900">{inq.name}</span> ({inq.email})
                    </div>
                    <button
                      onClick={() => {
                        setActiveInquiryDialog(inq);
                        setInquiryReply(inq.adminReply || "");
                      }}
                      className="px-3 py-1 font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded text-xs self-start sm:self-auto"
                    >
                      {inq.adminReply ? "Edit Reply" : "Reply to Customer"}
                    </button>
                  </div>

                  {inq.adminReply && (
                    <div className="text-xs bg-emerald-50 text-emerald-900 p-3 rounded-lg border border-emerald-100">
                      <span className="font-semibold block mb-0.5">Admin Response:</span>
                      {inq.adminReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB: SHIPPING ================= */}
        {activeTab === "shipping" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Shipping Rates &amp; Delivery Matrices</h1>
              <p className="text-sm text-slate-500">
                Configured logistics tiers and free delivery thresholds across Philippine delivery zones.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Region</th>
                      <th className="px-4 py-3">Base Shipping Fee</th>
                      <th className="px-4 py-3">Per Kg Rate</th>
                      <th className="px-4 py-3">Free Shipping Threshold</th>
                      <th className="px-4 py-3">Estimated Transit Window</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shippingRatesList.map((rate) => (
                      <tr key={rate.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{rate.region}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{formatPHP(rate.baseFee)}</td>
                        <td className="px-4 py-3 text-slate-600">{formatPHP(rate.perKgFee)} / kg</td>
                        <td className="px-4 py-3 text-emerald-700 font-semibold">
                          Free on orders over {formatPHP(rate.freeThreshold)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {rate.estDaysMin} – {rate.estDaysMax} business days
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ================= MODAL: RESPOND TO QUOTATION ================= */}
      {activeQuoteDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  Respond to Quotation {activeQuoteDialog.id}
                </h3>
                <p className="text-xs text-slate-500">
                  Customer: {activeQuoteDialog.customerName} ({activeQuoteDialog.company || "Individual"})
                </p>
              </div>
              <button
                onClick={() => setActiveQuoteDialog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            {/* Line items pricing input */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Line Items Pricing &amp; Customizations
              </h4>
              <div className="space-y-2">
                {(activeQuoteDialog.items || []).map((item: any) => (
                  <div
                    key={item.id}
                    className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex-1">
                      <div className="font-bold text-slate-900">{item.productName}</div>
                      <div className="text-slate-500">
                        Qty: <span className="font-semibold text-slate-800">{item.quantity}</span> | Event:{" "}
                        <span className="font-semibold text-slate-800">
                          {formatEventType(item.eventType, item.eventTypeOther)}
                        </span>
                      </div>
                      {item.printMethod && (
                        <div className="text-[11px] text-slate-400">
                          Print: {item.printMethod} ({item.printPlacement || "Chest"})
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-slate-600 font-medium">Unit Price (₱):</label>
                      <input
                        type="number"
                        min="1"
                        value={quotePricingForm.itemPrices[item.id] ?? item.unitPrice ?? 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setQuotePricingForm((prev) => ({
                            ...prev,
                            itemPrices: { ...prev.itemPrices, [item.id]: val },
                          }));
                        }}
                        className="w-24 px-2 py-1 border border-slate-300 rounded text-right font-mono font-semibold"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Shipping, discount & validity */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Shipping Fee (₱)</label>
                <input
                  type="number"
                  min="0"
                  value={quotePricingForm.shippingFee}
                  onChange={(e) =>
                    setQuotePricingForm((prev) => ({ ...prev, shippingFee: Number(e.target.value) }))
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Discount (₱)</label>
                <input
                  type="number"
                  min="0"
                  value={quotePricingForm.discount}
                  onChange={(e) =>
                    setQuotePricingForm((prev) => ({ ...prev, discount: Number(e.target.value) }))
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Quote Validity (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={quotePricingForm.validUntilDays}
                  onChange={(e) =>
                    setQuotePricingForm((prev) => ({ ...prev, validUntilDays: Number(e.target.value) }))
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-sm font-semibold"
                />
              </div>
            </div>

            {/* Admin notes */}
            <div className="text-xs">
              <label className="block text-slate-600 font-medium mb-1">Notes for Customer</label>
              <textarea
                rows={2}
                value={quotePricingForm.notes}
                onChange={(e) => setQuotePricingForm((prev) => ({ ...prev, notes: e.target.value }))}
                className="w-full p-2 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-blue-900"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveQuoteDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveQuotePricing}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                Send Formal Price Quote
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: UPDATE ORDER TIMELINE ================= */}
      {activeOrderDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  Update Order {activeOrderDialog.id}
                </h3>
                <p className="text-xs text-slate-500">Customer: {activeOrderDialog.customerName}</p>
              </div>
              <button
                onClick={() => setActiveOrderDialog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Manufacturing &amp; Logistics Stage</label>
                <select
                  value={orderStatusForm.status}
                  onChange={(e) => setOrderStatusForm((prev) => ({ ...prev, status: e.target.value }))}
                  className="w-full p-2 border border-slate-300 rounded text-xs bg-white focus:ring-2 focus:ring-blue-900"
                >
                  <option value="Pending Payment">1. Pending Payment</option>
                  <option value="Payment Confirmed">2. Payment Confirmed</option>
                  <option value="Production Queued">3. Production Queued</option>
                  <option value="In Production">4. In Production</option>
                  <option value="Quality Inspection">5. Quality Inspection</option>
                  <option value="Packed & Ready">6. Packed & Ready</option>
                  <option value="Shipped / Out for Delivery">7. Shipped / Out for Delivery</option>
                  <option value="Delivered">8. Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Status Update Notes</label>
                <textarea
                  rows={2}
                  value={orderStatusForm.notes}
                  onChange={(e) => setOrderStatusForm((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full p-2 border border-slate-300 rounded text-xs focus:ring-2 focus:ring-blue-900"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Courier / Carrier</label>
                <input
                  type="text"
                  value={orderStatusForm.carrier}
                  onChange={(e) => setOrderStatusForm((prev) => ({ ...prev, carrier: e.target.value }))}
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Tracking Number / Waybill</label>
                <input
                  type="text"
                  placeholder="e.g. LLM-90234-PH"
                  value={orderStatusForm.trackingNumber}
                  onChange={(e) =>
                    setOrderStatusForm((prev) => ({ ...prev, trackingNumber: e.target.value }))
                  }
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveOrderDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveOrderStatus}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                Update Order Stage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: FAQ CRUD ================= */}
      {activeFaqDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {faqForm.id ? "Edit Knowledge FAQ" : "Add New Knowledge FAQ"}
              </h3>
              <button
                onClick={() => setActiveFaqDialog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Category</label>
                <select
                  value={faqForm.category}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full p-2 border border-slate-300 rounded text-xs bg-white"
                >
                  <option value="Ordering & Quotations">Ordering & Quotations</option>
                  <option value="Minimum Orders & Pricing">Minimum Orders & Pricing</option>
                  <option value="Customization & Branding">Customization & Branding</option>
                  <option value="Lead Time & Production">Lead Time & Production</option>
                  <option value="Shipping & Delivery">Shipping & Delivery</option>
                  <option value="Payment & Billing">Payment & Billing</option>
                  <option value="Samples & Mock-ups">Samples & Mock-ups</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Question</label>
                <input
                  type="text"
                  value={faqForm.question}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, question: e.target.value }))}
                  placeholder="e.g. Do you accept rush orders?"
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Keywords (comma separated for AI matching)
                </label>
                <input
                  type="text"
                  value={faqForm.keywords}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, keywords: e.target.value }))}
                  placeholder="e.g. rush, urgent, express, turnaround"
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Answer</label>
                <textarea
                  rows={4}
                  value={faqForm.answer}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, answer: e.target.value }))}
                  placeholder="Provide precise, factual details."
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveFaqDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveFaq}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                Save FAQ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: INQUIRY REPLY ================= */}
      {activeInquiryDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">Reply to Inquiry</h3>
              <button
                onClick={() => setActiveInquiryDialog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg text-slate-700">
                <span className="font-bold block text-slate-900 mb-1">{activeInquiryDialog.subject}</span>
                {activeInquiryDialog.message}
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Admin Response</label>
                <textarea
                  rows={4}
                  value={inquiryReply}
                  onChange={(e) => setInquiryReply(e.target.value)}
                  placeholder="Type your official reply..."
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveInquiryDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleReplyInquiry}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                Send Reply &amp; Resolve
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: PRODUCT EDIT/CREATE ================= */}
      {activeProductDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {productForm.id ? "Edit Product" : "New Product"}
              </h3>
              <button
                onClick={() => setActiveProductDialog(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Product Name</label>
                <input
                  type="text"
                  value={productForm.name}
                  onChange={(e) => setProductForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Category</label>
                  <select
                    value={productForm.categoryId}
                    onChange={(e) => setProductForm((prev) => ({ ...prev, categoryId: e.target.value }))}
                    className="w-full p-2 border border-slate-300 rounded text-xs bg-white"
                  >
                    <option value="drinkware">Drinkware</option>
                    <option value="stationery">Stationery</option>
                    <option value="apparel">Apparel</option>
                    <option value="bags">Bags</option>
                    <option value="accessories">Accessories</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">Base Price (₱)</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.basePrice}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, basePrice: Number(e.target.value) }))
                    }
                    className="w-full p-2 border border-slate-300 rounded text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">MOQ (pcs)</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.minQty}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, minQty: Number(e.target.value) }))
                    }
                    className="w-full p-2 border border-slate-300 rounded text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">Initial Stock</label>
                  <input
                    type="number"
                    min="0"
                    value={productForm.stock}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, stock: Number(e.target.value) }))
                    }
                    className="w-full p-2 border border-slate-300 rounded text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.leadTimeDays}
                    onChange={(e) =>
                      setProductForm((prev) => ({ ...prev, leadTimeDays: Number(e.target.value) }))
                    }
                    className="w-full p-2 border border-slate-300 rounded text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Description</label>
                <textarea
                  rows={3}
                  value={productForm.description}
                  onChange={(e) => setProductForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full p-2 border border-slate-300 rounded text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                onClick={() => setActiveProductDialog(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProduct}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shadow-sm"
              >
                Save Product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
