"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { formatPHP, formatDate, formatEventType } from "@/lib/utils";
import { BRAND_ASSETS, FALLBACK_PRODUCTS } from "@/lib/products";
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
  ChevronDown,
  X,
} from "lucide-react";

import {
  getAdminOverviewAction,
  respondToQuotationAction,
  saveFaqAction,
  deleteFaqAction,
  replyToInquiryAction,
  getAdminsAction,
  createAdminAccountAction,
  changeAdminPasswordAction,
  deleteAdminAccountAction,
  getFaqsAdminAction,
  getInquiriesAdminAction,
  getAdminConversationsAction,
  getShippingRatesAdminAction,
  saveProductAction,
  resetDemoDataAction,
} from "@/lib/actions/admin";
import { signOut } from "@/lib/auth/client";
import {
  getQuotationsAction,
  sendQuotationMessageAction,
  declineQuotationAction,
} from "@/lib/actions/quotations";
import {
  getOrdersAction,
  updateOrderStatusAction,
  confirmOrderPaymentAction,
  sendOrderMessageAction,
} from "@/lib/actions/orders";
import { getProductsAction } from "@/lib/actions/products";
import { ChatThreadPanel } from "@/components/chat/ChatThreadPanel";
import type { ChatAttachment } from "@/lib/db/schema";

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<
    "overview" | "quotations" | "orders" | "products" | "faqs" | "admins" | "inquiries" | "shipping"
  >("overview");

  // State collections
  const [metrics, setMetrics] = useState<any>({
    totalQuotes: 0,
    pendingQuotes: 0,
    totalOrders: 0,
    completedOrders: 0,
    activeOrders: 0,
    openInquiries: 0,
    totalRevenue: 0,
    declinedQuotesCount: 0,
    expiredQuotesCount: 0,
    cancelledOrdersCount: 0,
    declinedOrExpiredCount: 0,
  });
  const [quotationsList, setQuotationsList] = useState<any[]>([]);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [productsList, setProductsList] = useState<any[]>(FALLBACK_PRODUCTS);
  const [faqsList, setFaqsList] = useState<any[]>([]);
  const [adminsList, setAdminsList] = useState<any[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState<string | null>(null);
  const [superAdminId, setSuperAdminId] = useState<string | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Admin Management Modals
  const [createAdminModalOpen, setCreateAdminModalOpen] = useState(false);
  const [newAdminForm, setNewAdminForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const [passwordModalAdmin, setPasswordModalAdmin] = useState<any | null>(null);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [changingPassword, setChangingPassword] = useState(false);
  const [inquiriesList, setInquiriesList] = useState<any[]>([]);
  const [orderThreads, setOrderThreads] = useState<any[]>([]);
  const [quotationThreads, setQuotationThreads] = useState<any[]>([]);
  const [selectedThread, setSelectedThread] = useState<{ kind: "order" | "quotation"; id: string } | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [shippingRatesList, setShippingRatesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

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
    estimatedDelivery: "",
    notes: "Special corporate volume package discount applied.",
    itemPrices: {} as Record<string, number>,
  });

  const [activeOrderDialog, setActiveOrderDialog] = useState<any | null>(null);
  const [orderStatusForm, setOrderStatusForm] = useState({
    status: "In Production",
    notes: "Materials sourced and factory print production initiated.",
    trackingNumber: "",
    carrier: "Lalamove Corporate Express",
    estimatedDelivery: "",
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
    description: "",
    colors: [] as { name: string; hex: string }[],
    imageUrls: [] as string[],
  });
  const [newColorName, setNewColorName] = useState("");
  const [newColorHex, setNewColorHex] = useState("#1e3a8a");
  const [uploadingProductImages, setUploadingProductImages] = useState(false);

  // Load all initial admin data
  const loadData = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const [overviewRes, quotesRes, ordersRes, prodsRes, faqsRes, adminsRes, inqRes, convRes, shipRes] =
        await Promise.all([
          getAdminOverviewAction(),
          getQuotationsAction(),
          getOrdersAction(),
          getProductsAction(),
          getFaqsAdminAction(),
          getAdminsAction(),
          getInquiriesAdminAction(),
          getAdminConversationsAction(),
          getShippingRatesAdminAction(),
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
          prev || (convRes.orderThreads.length > 0 ? { kind: "order", id: convRes.orderThreads[0].id } : null)
        );
      }
      if (convRes?.quotationThreads) {
        setQuotationThreads(convRes.quotationThreads);
        setSelectedThread((prev) =>
          prev ||
          ((!convRes?.orderThreads || convRes.orderThreads.length === 0) && convRes.quotationThreads.length > 0
            ? { kind: "quotation", id: convRes.quotationThreads[0].id }
            : null)
        );
      }
      if (shipRes?.rates) setShippingRatesList(shipRes.rates);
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

  // Handlers for Quotation Pricing
  const handleOpenQuoteDialog = (quote: any) => {
    setActiveQuoteDialog(quote);
    const initialItemPrices: Record<string, number> = {};
    (quote.items || []).forEach((item: any) => {
      initialItemPrices[item.id] = Number(item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0);
    });
    setQuotePricingForm({
      shippingFee: Number(quote.adminShippingFee || 150),
      discount: Number(quote.adminDiscount || 0),
      validUntilDays: 15,
      estimatedDelivery: quote.estimatedDelivery || "",
      notes: quote.adminNotes || "Special corporate volume package discount applied.",
      itemPrices: initialItemPrices,
    });
  };

  const handleSaveQuotePricing = async () => {
    if (!activeQuoteDialog) return;

    let subtotal = 0;
    const itemPricings = (activeQuoteDialog.items || []).map((item: any) => {
      const uPrice =
        quotePricingForm.itemPrices[item.id] ||
        Number(item.adminUnitPrice || item.estimatedUnitPrice || item.unitPrice || 0);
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
      estimatedDelivery: quotePricingForm.estimatedDelivery,
      validUntilDays: quotePricingForm.validUntilDays,
      itemPricings,
    };

    const res = await respondToQuotationAction(payload);
    if (res.success) {
      toast.success(`Quotation ${activeQuoteDialog.id} pricing submitted!`);
      const nextStatus = activeQuoteDialog.status === "Accepted" ? "Accepted" : "Quoted";
      setQuotationsList((prev) =>
        prev.map((q) =>
          q.id === activeQuoteDialog.id
            ? {
                ...q,
                status: nextStatus,
                adminSubtotal: String(subtotal),
                adminShippingFee: String(quotePricingForm.shippingFee),
                adminDiscount: String(quotePricingForm.discount),
                adminGrandTotal: String(grandTotal),
                adminNotes: quotePricingForm.notes,
                estimatedDelivery: quotePricingForm.estimatedDelivery || q.estimatedDelivery,
              }
            : q
        )
      );
      if (quotePricingForm.estimatedDelivery) {
        setOrdersList((prev) =>
          prev.map((o) =>
            o.quotationId === activeQuoteDialog.id || o.id === activeQuoteDialog.id
              ? { ...o, estimatedDelivery: quotePricingForm.estimatedDelivery }
              : o
          )
        );
      }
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
      estimatedDelivery: order.estimatedDelivery || "",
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
      estimatedDelivery: orderStatusForm.estimatedDelivery,
    });
    if (res.success) {
      toast.success(`Order ${activeOrderDialog.id} status updated to ${orderStatusForm.status}!`);
      const newEntry = {
        status: orderStatusForm.status,
        note: noteText,
        createdAt: new Date().toISOString(),
      };
      setOrdersList((prev) =>
        prev.map((o) =>
          o.id === activeOrderDialog.id
            ? {
                ...o,
                status: orderStatusForm.status,
                trackingNumber: orderStatusForm.trackingNumber,
                carrier: orderStatusForm.carrier,
                estimatedDelivery: orderStatusForm.estimatedDelivery || null,
                history: [newEntry, ...(o.history || [])],
              }
            : o
        )
      );
      setOrderThreads((prev) =>
        orderStatusForm.status === "Completed" || orderStatusForm.status === "Cancelled"
          ? prev.filter((t) => t.id !== activeOrderDialog.id)
          : prev.map((t) =>
              t.id === activeOrderDialog.id ? { ...t, status: orderStatusForm.status } : t
            )
      );
      setActiveOrderDialog(null);
      if (orderStatusForm.status === "Completed" || orderStatusForm.status === "Cancelled") {
        loadData();
      }
    } else {
      toast.error(res.error || "Failed to update order status");
    }
  };

  const handleConfirmPayment = async (orderId: string) => {
    const orderToConfirm = ordersList.find((o) => o.id === orderId);
    const paymentId = orderToConfirm?.payments?.[0]?.id || "";
    const res = await confirmOrderPaymentAction(paymentId, orderId);
    if (res.success) {
      toast.success(`Order ${orderId} payment confirmed!`);
      const newEntry = {
        status: "Payment Confirmed",
        note: "Payment verified by administrator. Inventory reserved and queued for production.",
        createdAt: new Date().toISOString(),
      };
      setOrdersList((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: o.status === "Pending Payment" ? "Payment Confirmed" : o.status,
                payments: [{ status: "Confirmed" }],
                history:
                  o.status === "Pending Payment"
                    ? [newEntry, ...(o.history || [])]
                    : o.history,
              }
            : o
        )
      );
    } else {
      toast.error(res.error || "Failed to confirm payment");
    }
  };

  const handleSendThreadMessage = async (
    kind: "order" | "quotation",
    threadId: string,
    body: string,
    attachments: ChatAttachment[]
  ): Promise<boolean> => {
    if (kind === "order") {
      const res = await sendOrderMessageAction(threadId, body, null, attachments);
      if (res.success && res.message) {
        setOrderThreads((prev) =>
          prev.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  messages: [...(t.messages || []), res.message],
                  lastActivityAt: res.message.createdAt,
                }
              : t
          )
        );
        return true;
      }
      toast.error(res.error || "Failed to send message.");
      return false;
    }

    const res = await sendQuotationMessageAction(threadId, body, null, attachments);
    if (res.success && res.message) {
      setQuotationThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
                ...t,
                messages: [...(t.messages || []), res.message],
                lastActivityAt: res.message.createdAt,
              }
            : t
        )
      );
      return true;
    }
    toast.error(res.error || "Failed to send message.");
    return false;
  };

  const handleDeclineQuoteAdmin = async (quotationId: string) => {
    if (
      !confirm(
        `Decline and permanently delete quotation ${quotationId} (including its chat and images)? The declined count will still be kept in Overview metrics.`
      )
    ) {
      return;
    }
    const res = await declineQuotationAction(quotationId);
    if (res.success) {
      toast.success(`Quotation ${quotationId} declined and cleaned up.`);
      loadData();
    } else {
      toast.error(res.error || "Failed to decline quotation.");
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
  const handleAddProductColor = () => {
    const name = newColorName.trim();
    if (!name) {
      toast.error("Please enter a color name (e.g. Matte Black).");
      return;
    }
    setProductForm((prev) => ({
      ...prev,
      colors: [...prev.colors, { name, hex: newColorHex }],
    }));
    setNewColorName("");
  };

  const handleRemoveProductColor = (idx: number) => {
    setProductForm((prev) => ({
      ...prev,
      colors: prev.colors.filter((_, i) => i !== idx),
    }));
  };

  const handleUploadProductImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingProductImages(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch("/api/admin/product-images", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to upload product images.");
        return;
      }
      setProductForm((prev) => ({
        ...prev,
        imageUrls: [...prev.imageUrls, ...(data.urls || [])],
      }));
      toast.success(`${(data.urls || []).length} sample image(s) uploaded!`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload images.");
    } finally {
      setUploadingProductImages(false);
      e.target.value = "";
    }
  };

  const handleSaveProduct = async () => {
    if (!productForm.name) {
      toast.error("Product name is required");
      return;
    }
    const res = await saveProductAction(productForm);
    if (res.success) {
      toast.success(productForm.id ? "Product updated!" : "New product created!");
      const saved = (res as any).product;
      if (productForm.id) {
        setProductsList((prev) =>
          prev.map((p) =>
            p.id === productForm.id
              ? {
                  ...p,
                  ...productForm,
                  options: saved?.options || { ...(p.options || {}), colors: productForm.colors },
                  imageUrls: saved?.imageUrls || productForm.imageUrls,
                }
              : p
          )
        );
      } else {
        setProductsList((prev) => [
          ...prev,
          {
            ...productForm,
            id: saved?.id || `prod-${Date.now()}`,
            options: saved?.options || { colors: productForm.colors },
            imageUrls: saved?.imageUrls || productForm.imageUrls,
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
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col md:flex-row">
      {/* SIDEBAR NAVIGATION */}
      <aside className="w-full md:w-64 bg-[#1C1917] text-[#FAF7F2] shrink-0 flex flex-col justify-between border-r border-[#2E2A27]">
        <div>
          <div className="p-6 border-b border-[#2E2A27]">
            <div className="flex items-center gap-3">
              <img
                src={BRAND_ASSETS.logo}
                alt="Miximize"
                className="w-10 h-10 object-cover border border-[#3A3532]"
              />
              <div>
                <h2 className="font-serif text-xl font-semibold text-white leading-tight tracking-wide">
                  Admin Console
                </h2>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#E66C2C] mt-0.5">
                  Miximize Operations
                </p>
              </div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {[
              { id: "overview", label: "Overview & Metrics", icon: LayoutDashboard },
              { id: "quotations", label: "Quotations", icon: FileSpreadsheet, badge: metrics.pendingQuotes },
              { id: "orders", label: "Orders & Timeline", icon: Package, badge: metrics.activeOrders },
              { id: "products", label: "Products CRUD", icon: Layers },
              { id: "faqs", label: "AI Knowledge FAQs", icon: HelpCircle },
              { id: "admins", label: "Admins", icon: Users },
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
        {authError && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{authError}</span>
            </div>
            <button
              onClick={loadData}
              className="px-3 py-1 rounded bg-red-100 hover:bg-red-200 font-semibold text-red-900 shrink-0"
            >
              Retry
            </button>
          </div>
        )}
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Confirmed Revenue</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-2">{formatPHP(metrics.totalRevenue)}</div>
                <div className="text-xs text-slate-400 mt-1">From non-cancelled customer orders</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Completed Orders</div>
                <div className="text-2xl font-extrabold text-emerald-600 mt-2">{metrics.completedOrders}</div>
                <div className="text-xs text-slate-400 mt-1">Fulfilled orders (chats &amp; media purged)</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Open Quotations</div>
                <div className="text-2xl font-extrabold text-blue-900 mt-2">{metrics.pendingQuotes}</div>
                <div className="text-xs text-slate-400 mt-1">Submitted / Under Review</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Orders</div>
                <div className="text-2xl font-extrabold text-amber-600 mt-2">{metrics.activeOrders}</div>
                <div className="text-xs text-slate-400 mt-1">Orders currently in pipeline</div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Declined / Expired / Cancelled</div>
                <div className="text-2xl font-extrabold text-rose-600 mt-2">{metrics.declinedOrExpiredCount}</div>
                <div className="text-xs text-slate-400 mt-1">
                  {metrics.declinedQuotesCount} declined · {metrics.expiredQuotesCount} expired · {metrics.cancelledOrdersCount} cancelled
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active Admins</div>
                <div className="text-2xl font-extrabold text-slate-800 mt-2">{adminsList.length || 1}</div>
                <div className="text-xs text-slate-400 mt-1">Authorized admin accounts</div>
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
                      <th className="px-4 py-3">Order ID</th>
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
                  placeholder="Search by order ID, customer name, company..."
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
                      <th className="px-4 py-3">Order ID</th>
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
                          <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={() => handleOpenQuoteDialog(q)}
                              className="px-3 py-1 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded shadow-sm"
                            >
                              Price Quote
                            </button>
                            {q.status !== "Accepted" && (
                              <button
                                onClick={() => handleDeclineQuoteAdmin(q.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded"
                              >
                                Decline
                              </button>
                            )}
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
                <option value="In Production">In Production</option>
                <option value="Quality Check">Quality Check</option>
                <option value="Ready for Shipping">Ready for Shipping</option>
                <option value="Shipped">Shipped</option>
                <option value="Delivered">Delivered</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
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
                      <th className="px-4 py-3">Latest Timeline</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                          No confirmed orders found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => {
                        const isPaid =
                          o.payments?.some((p: any) => p.status === "Confirmed" || p.status === "Completed") ||
                          o.status !== "Pending Payment";
                        const isExpanded = expandedOrderId === o.id;
                        const timelineEntries = Array.isArray(o.history) ? o.history : [];
                        const latestEntry = timelineEntries[0];
                        return (
                          <React.Fragment key={o.id}>
                            <tr className="hover:bg-slate-50/50">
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
                              <td className="px-4 py-3 max-w-[220px]">
                                {latestEntry ? (
                                  <div>
                                    <div className="font-medium text-slate-700 truncate">{latestEntry.note}</div>
                                    <div className="text-[10px] text-slate-400">
                                      {timelineEntries.length} timeline step{timelineEntries.length === 1 ? "" : "s"}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">No entries</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                                  className="px-2.5 py-1 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded inline-flex items-center gap-1"
                                >
                                  <Clock className="w-3 h-3" />
                                  {isExpanded ? "Hide Timeline" : "Timeline"}
                                </button>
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
                            {isExpanded && (
                              <tr className="bg-slate-50/70">
                                <td colSpan={8} className="px-6 py-4">
                                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                    <div className="lg:col-span-6 space-y-2.5">
                                      <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                                        Order Timeline ({timelineEntries.length})
                                      </h4>
                                      <div className="space-y-3 pl-4 border-l-2 border-blue-200 ml-1">
                                        {timelineEntries.map((h: any, idx: number) => (
                                          <div key={idx} className="relative">
                                            <span className="w-2.5 h-2.5 rounded-full bg-blue-900 absolute -left-[21px] top-1 border-2 border-white" />
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-bold text-slate-900">{h.status}</span>
                                              <span className="text-[10px] text-slate-400">{formatDate(h.createdAt)}</span>
                                            </div>
                                            <p className="text-slate-600 text-xs">{h.note}</p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                    <div className="lg:col-span-6 space-y-2.5">
                                      <div className="flex items-center justify-between">
                                        <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                                          Items &amp; Delivery
                                        </h4>
                                        <button
                                          onClick={() => {
                                            setSelectedThread({ kind: "order", id: o.id });
                                            setActiveTab("inquiries");
                                          }}
                                          className="text-xs font-semibold text-blue-900 hover:underline flex items-center gap-1"
                                        >
                                          <MessageSquare className="w-3.5 h-3.5" /> Open Customer Chat
                                        </button>
                                      </div>
                                      <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5">
                                        {(o.itemsSnapshot || []).map((item: any, idx: number) => (
                                          <div key={idx} className="flex justify-between text-xs border-b last:border-b-0 pb-1 last:pb-0">
                                            <span>
                                              <strong>{item.productName}</strong> × {item.quantity} ({item.color})
                                            </span>
                                            <span className="font-semibold">
                                              {formatPHP(item.subtotal || item.adminSubtotal || item.estimatedSubtotal || 0)}
                                            </span>
                                          </div>
                                        ))}
                                        <div className="pt-2 text-[11px] text-slate-500">
                                          Ship to: {o.shippingStreet}, {o.shippingCity}, {o.shippingRegion} {o.shippingPostalCode}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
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
                    description: "",
                    colors: [],
                    imageUrls: [],
                  });
                  setNewColorName("");
                  setNewColorHex("#1e3a8a");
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
                      <th className="px-4 py-3">Colors</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {productsList.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 p-1">
                              <ProductSvg
                                productId={p.id}
                                imageUrls={p.imageUrls}
                                className="w-full h-full"
                              />
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono">{p.id}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-600">{p.categorySlug || p.categoryId || p.category}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{formatPHP(p.basePrice)}</td>
                        <td className="px-4 py-3 text-slate-600">{p.minQty} pcs</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1">
                            {(p.options?.colors || []).slice(0, 5).map((c: any, idx: number) => (
                              <span
                                key={idx}
                                title={c.name}
                                className="w-4 h-4 rounded-full border border-slate-300 inline-block"
                                style={{ backgroundColor: c.hex }}
                              />
                            ))}
                            {(p.options?.colors || []).length > 5 && (
                              <span className="text-[10px] text-slate-500 ml-0.5">
                                +{p.options.colors.length - 5}
                              </span>
                            )}
                            {(!p.options?.colors || p.options.colors.length === 0) && (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => {
                              setProductForm({
                                id: p.id,
                                name: p.name,
                                categoryId: p.categorySlug || p.categoryId || "drinkware",
                                basePrice: Number(p.basePrice),
                                minQty: p.minQty,
                                stock: p.stock,
                                description: p.description,
                                colors: Array.isArray(p.options?.colors) ? p.options.colors : [],
                                imageUrls: Array.isArray(p.imageUrls) ? p.imageUrls : [],
                              });
                              setNewColorName("");
                              setNewColorHex("#1e3a8a");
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

        {/* ================= TAB: ADMINS ================= */}
        {activeTab === "admins" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Admin Management</h1>
                <p className="text-sm text-slate-500">
                  Manage administrator accounts, passwords, and Super Admin privileges. Only the Super Admin can delete admin accounts.
                </p>
              </div>
              <button
                onClick={() => {
                  setNewAdminForm({ fullName: "", email: "", phone: "", password: "" });
                  setCreateAdminModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Create Admin Account
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">Admin Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Joined Date</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminsList.map((admin) => {
                      const isRowSuperAdmin = admin.id === superAdminId || admin.role === "owner";
                      const isSelf = admin.id === currentAdminId;
                      return (
                        <tr key={admin.id} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {admin.fullName}
                            {isSelf && (
                              <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                You
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{admin.email}</td>
                          <td className="px-4 py-3 text-slate-600">{admin.phone || "N/A"}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                                isRowSuperAdmin
                                  ? "bg-amber-100 text-amber-900 border border-amber-200"
                                  : "bg-purple-100 text-purple-900"
                              }`}
                            >
                              {isRowSuperAdmin ? "Super Admin" : "Admin"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-500">{formatDate(admin.createdAt)}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => {
                                  setPasswordModalAdmin(admin);
                                  setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200"
                              >
                                Change Password
                              </button>
                              {isSuperAdmin && adminsList.length > 1 && (
                                <button
                                  onClick={async () => {
                                    const confirmMsg = isSelf
                                      ? "Delete your Super Admin account? Super Admin privileges will automatically pass to the next earliest admin, and you will be signed out."
                                      : `Delete admin account "${admin.fullName}" (${admin.email})?`;
                                    if (!window.confirm(confirmMsg)) return;
                                    const res = await deleteAdminAccountAction(admin.id);
                                    if (!res.success) {
                                      toast.error(res.error || "Failed to delete admin account.");
                                      return;
                                    }
                                    toast.success("Admin account deleted.");
                                    if (res.selfDeleted) {
                                      await signOut();
                                      window.location.href = "/admin/login";
                                      return;
                                    }
                                    const refreshed = await getAdminsAction();
                                    if (refreshed?.admins) {
                                      setAdminsList(refreshed.admins);
                                      setCurrentAdminId(refreshed.currentAdminId || null);
                                      setSuperAdminId(refreshed.superAdminId || null);
                                      setIsSuperAdmin(Boolean(refreshed.isSuperAdmin));
                                    }
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded border border-rose-200"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Create Admin Modal */}
            {createAdminModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">Create Admin Account</h2>
                    <button
                      onClick={() => setCreateAdminModalOpen(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Full Name</label>
                      <input
                        type="text"
                        value={newAdminForm.fullName}
                        onChange={(e) => setNewAdminForm((p) => ({ ...p, fullName: e.target.value }))}
                        placeholder="Juan Dela Cruz"
                        className="w-full p-2 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Email</label>
                      <input
                        type="email"
                        value={newAdminForm.email}
                        onChange={(e) => setNewAdminForm((p) => ({ ...p, email: e.target.value }))}
                        placeholder="admin@miximize.com"
                        className="w-full p-2 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Phone (optional)</label>
                      <input
                        type="text"
                        value={newAdminForm.phone}
                        onChange={(e) => setNewAdminForm((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="0917..."
                        className="w-full p-2 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Initial Password (min 8 chars)</label>
                      <input
                        type="password"
                        value={newAdminForm.password}
                        onChange={(e) => setNewAdminForm((p) => ({ ...p, password: e.target.value }))}
                        placeholder="••••••••"
                        className="w-full p-2 border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => setCreateAdminModalOpen(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={creatingAdmin}
                      onClick={async () => {
                        setCreatingAdmin(true);
                        const res = await createAdminAccountAction(newAdminForm);
                        setCreatingAdmin(false);
                        if (!res.success) {
                          toast.error(res.error || "Failed to create admin account.");
                          return;
                        }
                        toast.success("Admin account created!");
                        setCreateAdminModalOpen(false);
                        const refreshed = await getAdminsAction();
                        if (refreshed?.admins) {
                          setAdminsList(refreshed.admins);
                          setCurrentAdminId(refreshed.currentAdminId || null);
                          setSuperAdminId(refreshed.superAdminId || null);
                          setIsSuperAdmin(Boolean(refreshed.isSuperAdmin));
                        }
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-blue-950 hover:bg-blue-900 text-white rounded-lg disabled:opacity-50"
                    >
                      {creatingAdmin ? "Creating..." : "Create Admin"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Change Password Modal */}
            {passwordModalAdmin && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
                <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-slate-900">
                      Change Password — {passwordModalAdmin.fullName}
                    </h2>
                    <button
                      onClick={() => setPasswordModalAdmin(null)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-3 text-xs">
                    {passwordModalAdmin.id === currentAdminId && (
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">Current Password</label>
                        <input
                          type="password"
                          value={passwordForm.currentPassword}
                          onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                          placeholder="••••••••"
                          className="w-full p-2 border border-slate-300 rounded"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">New Password (min 8 chars)</label>
                      <input
                        type="password"
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                        placeholder="••••••••"
                        className="w-full p-2 border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Confirm New Password</label>
                      <input
                        type="password"
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                        placeholder="••••••••"
                        className="w-full p-2 border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => setPasswordModalAdmin(null)}
                      className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={changingPassword}
                      onClick={async () => {
                        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
                          toast.error("Passwords do not match.");
                          return;
                        }
                        setChangingPassword(true);
                        const res = await changeAdminPasswordAction({
                          targetProfileId: passwordModalAdmin.id,
                          currentPassword: passwordForm.currentPassword || undefined,
                          newPassword: passwordForm.newPassword,
                        });
                        setChangingPassword(false);
                        if (!res.success) {
                          toast.error(res.error || "Failed to update password.");
                          return;
                        }
                        toast.success("Password updated successfully.");
                        setPasswordModalAdmin(null);
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-blue-950 hover:bg-blue-900 text-white rounded-lg disabled:opacity-50"
                    >
                      {changingPassword ? "Updating..." : "Update Password"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB: INQUIRIES ================= */}
        {activeTab === "inquiries" && (() => {
          const allThreads = [
            ...orderThreads.map((t) => ({ ...t, kind: "order" as const })),
            ...quotationThreads.map((t) => ({ ...t, kind: "quotation" as const })),
          ].sort(
            (a, b) =>
              new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime()
          );

          const activeThread = selectedThread
            ? allThreads.find(
                (t) => t.kind === selectedThread.kind && t.id === selectedThread.id
              ) || allThreads[0] || null
            : allThreads[0] || null;

          return (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    Inquiries &amp; Customer Chats
                  </h1>
                  <p className="text-sm text-slate-500">
                    Live conversations with customers on their orders and quotations, plus general inquiries.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 shadow-sm self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {loading ? "Refreshing..." : "Refresh Chats"}
                </button>
              </div>

              {/* Customer Chats Split Inbox */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
                {/* Left: Conversations List */}
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                  <div className="p-3.5 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Customer Conversations ({allThreads.length})
                  </div>
                  {allThreads.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No active order or quotation chats yet.
                    </div>
                  ) : (
                    allThreads.map((thread) => {
                      const isSelected =
                        activeThread?.kind === thread.kind && activeThread?.id === thread.id;
                      const lastMsg = thread.messages?.[thread.messages.length - 1];
                      return (
                        <button
                          key={`${thread.kind}-${thread.id}`}
                          type="button"
                          onClick={() =>
                            setSelectedThread({ kind: thread.kind, id: thread.id })
                          }
                          className={`w-full text-left p-4 transition-colors hover:bg-slate-50 ${
                            isSelected ? "bg-blue-50/70 border-l-4 border-l-blue-900" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {thread.id}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                              {thread.status}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-800 mt-1">
                            {thread.customerName}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {lastMsg
                              ? `${lastMsg.senderRole === "admin" ? "You: " : ""}${
                                  lastMsg.body ||
                                  (lastMsg.attachments?.length
                                    ? `[${lastMsg.attachments.length} image${
                                        lastMsg.attachments.length === 1 ? "" : "s"
                                      }]`
                                    : "")
                                }`
                              : thread.referenceImages?.length
                              ? `${thread.referenceImages.length} reference image${
                                  thread.referenceImages.length === 1 ? "" : "s"
                                } attached`
                              : "No messages yet — click to message customer"}
                          </p>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1.5">
                            <span>{thread.kind === "order" ? "Order Chat" : "Quote Chat"}</span>
                            <span>
                              {thread.messages?.length || 0} msgs
                              {thread.referenceImages?.length
                                ? ` · ${thread.referenceImages.length} refs`
                                : ""}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Right: Active Chat Thread */}
                <div className="lg:col-span-8 flex flex-col justify-between bg-slate-50/40">
                  {activeThread ? (
                    <>
                      <div className="p-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm text-slate-900">
                              {activeThread.id}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 font-semibold">
                              {activeThread.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {activeThread.customerName} ({activeThread.email})
                            {activeThread.company ? ` • ${activeThread.company}` : ""}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-slate-900">
                          {formatPHP(activeThread.grandTotal)}
                        </div>
                      </div>

                      <div className="p-4 flex-1">
                        <ChatThreadPanel
                          kind={activeThread.kind}
                          entityId={activeThread.id}
                          viewerRole="admin"
                          otherPartyLabel={activeThread.customerName}
                          messages={activeThread.messages || []}
                          referenceImages={activeThread.referenceImages || []}
                          maxListHeightClass="max-h-[360px]"
                          placeholder={`Reply or send an image to ${activeThread.customerName} on ${activeThread.id}...`}
                          emptyText="No messages in this thread yet. Send a message or image below to reach the customer."
                          onSendMessage={(msgBody, attachments) =>
                            handleSendThreadMessage(
                              activeThread.kind,
                              activeThread.id,
                              msgBody,
                              attachments
                            )
                          }
                        />
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-400">
                      Select a conversation on the left to view and reply.
                    </div>
                  )}
                </div>
              </div>

              {/* General Inquiries Log */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Submitted Inquiries &amp; Request Records ({inquiriesList.length})
                </h2>
                {inquiriesList.length === 0 ? (
                  <div className="bg-white p-6 rounded-xl border border-slate-200 text-center text-xs text-slate-400">
                    No general inquiries submitted yet.
                  </div>
                ) : (
                  inquiriesList.map((inq) => (
                    <div
                      key={inq.id}
                      className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              inq.status === "Resolved" || inq.status === "Confirmed"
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
                          From:{" "}
                          <span className="font-semibold text-slate-900">
                            {inq.customerName || inq.name}
                          </span>{" "}
                          ({inq.email})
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
                  ))
                )}
              </div>
            </div>
          );
        })()}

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
                          Print: {item.printMethod} ({item.placement || item.printPlacement || "Chest"})
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-slate-600 font-medium">Unit Price (₱):</label>
                      <input
                        type="number"
                        min="1"
                        value={
                          quotePricingForm.itemPrices[item.id] ??
                          item.adminUnitPrice ??
                          item.estimatedUnitPrice ??
                          item.unitPrice ??
                          0
                        }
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

            {/* Shipping, discount, validity & delivery date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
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

              <div>
                <label className="block text-slate-600 font-medium mb-1">Delivery Date</label>
                <input
                  type="date"
                  value={quotePricingForm.estimatedDelivery}
                  onChange={(e) =>
                    setQuotePricingForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))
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
                  <option value="In Production">3. In Production</option>
                  <option value="Quality Check">4. Quality Check</option>
                  <option value="Ready for Shipping">5. Ready for Shipping</option>
                  <option value="Shipped">6. Shipped</option>
                  <option value="Delivered">7. Delivered (Done — Closes Customer Access)</option>
                  <option value="Completed">8. Completed (Done — Closes Customer Access)</option>
                  <option value="Cancelled">Cancelled (Closes Customer Access)</option>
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
                <label className="block text-slate-600 font-medium mb-1">Estimated Delivery Date</label>
                <input
                  type="date"
                  value={orderStatusForm.estimatedDelivery}
                  onChange={(e) =>
                    setOrderStatusForm((prev) => ({ ...prev, estimatedDelivery: e.target.value }))
                  }
                  className="w-full p-2 border border-slate-300 rounded text-xs"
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

              <div className="grid grid-cols-2 gap-3">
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
              </div>

              {/* Available Colors */}
              <div className="space-y-2 pt-1">
                <label className="block text-slate-600 font-medium">Available Colors</label>
                {productForm.colors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {productForm.colors.map((c, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-800"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-slate-300"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                        <button
                          type="button"
                          onClick={() => handleRemoveProductColor(idx)}
                          className="text-slate-400 hover:text-red-600 ml-0.5 font-bold"
                          aria-label={`Remove ${c.name}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="w-9 h-8 p-0.5 border border-slate-300 rounded cursor-pointer bg-white"
                    title="Pick color"
                  />
                  <input
                    type="text"
                    placeholder="Color name (e.g. Matte Black)"
                    value={newColorName}
                    onChange={(e) => setNewColorName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddProductColor();
                      }
                    }}
                    className="flex-1 p-2 border border-slate-300 rounded text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddProductColor}
                    className="px-3 py-2 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {/* Sample Product Pictures */}
              <div className="space-y-2 pt-1">
                <label className="block text-slate-600 font-medium">Sample Product Pictures</label>
                {productForm.imageUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {productForm.imageUrls.map((url, idx) => (
                      <div key={idx} className="relative w-14 h-14 rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                        <img src={url} alt={`Sample ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({
                              ...prev,
                              imageUrls: prev.imageUrls.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/75 text-white text-[10px] flex items-center justify-center hover:bg-red-600"
                          aria-label="Remove image"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  disabled={uploadingProductImages}
                  onChange={handleUploadProductImages}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                />
                {uploadingProductImages && (
                  <p className="text-[11px] text-blue-700">Uploading sample images...</p>
                )}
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
