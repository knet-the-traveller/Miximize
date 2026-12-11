/**
 * Single source of truth for the FAQ content shown on the home page preview and on /faq.
 *
 * Every answer is based on what the storefront actually does today (catalog, basket and
 * checkout, quotation flow, payment options, shipping estimates, order tracking).
 * Do not add policies here that the business has not confirmed (for example lead times,
 * return or exchange terms, or fixed discounts).
 */

export const FAQ_CONTACT = {
  phone: "0917 598 6162",
  phoneHref: "tel:+639175986162",
  email: "miximizemarketing@gmail.com",
  emailHref: "mailto:miximizemarketing@gmail.com",
} as const;

export interface FaqLink {
  href: string;
  label: string;
}

export interface FaqItem {
  id: string;
  question: string;
  /** One string per paragraph. */
  answer: string[];
  /** Optional call-to-action shown under the answer. */
  link?: FaqLink;
}

export interface FaqCategory {
  id: string;
  title: string;
  description: string;
  items: FaqItem[];
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: "general",
    title: "General Information",
    description: "Who we are and who we work with.",
    items: [
      {
        id: "what-we-offer",
        question: "What does Miximize Marketing offer?",
        answer: [
          "Miximize Marketing makes corporate and event giveaways and marketing collaterals, including mugs, tote bags, shirts, printed materials, and souvenirs. Nearly everything is made to order with your branding.",
        ],
        link: { href: "/products", label: "Browse the catalog" },
      },
      {
        id: "experience",
        question: "How long has Miximize Marketing been in business?",
        answer: [
          "Miximize Marketing is a privately owned company with about 13 years of experience in custom merchandise and corporate giveaways.",
        ],
      },
      {
        id: "who-we-serve",
        question: "Who can order from Miximize Marketing?",
        answer: [
          "We work with companies, organizations, schools, and event organizers, and with individual customers who need branded merchandise.",
        ],
      },
      {
        id: "areas-served",
        question: "Where do you deliver?",
        answer: [
          "We deliver in Metro Manila and nationwide across the Philippines. Shipping fees are estimated by region. See the Shipping & Delivery section for the rates.",
        ],
      },
      {
        id: "reviews",
        question: "Are the customer reviews on the website real?",
        answer: [
          "Yes. Reviews can only be left by customers after they confirm delivery of their order, and each review appears on the homepage only after our team approves it.",
        ],
      },
    ],
  },
  {
    id: "products",
    title: "Products & Customization",
    description: "What you can order and how to brand it.",
    items: [
      {
        id: "product-categories",
        question: "What kinds of products can I order?",
        answer: [
          "Our catalog is organized into Accessories, Apparel, Bags, Corporate Gifts, Drinkware, Stationery, and Wellness. You can filter the catalog by category and price.",
        ],
        link: { href: "/products", label: "View all products" },
      },
      {
        id: "customize-logo",
        question: "Can I put my company logo or design on the items?",
        answer: [
          "Yes. On each product page you choose the available colors and sizes, upload 1 to 3 reference images or logos, and add design notes such as logo placement or color matching.",
        ],
      },
      {
        id: "file-types",
        question: "What file types can I upload for my logo or design?",
        answer: [
          "Reference images and logos can be PNG, JPG, or WebP files of up to 5 MB each. If your artwork is in another format, you can mention it in your design notes.",
        ],
      },
      {
        id: "custom-product",
        question: "What if the product I need isn't in the catalog?",
        answer: [
          "You can describe it through our custom product request. Custom items don't show an estimated price. Our team reviews your request and quotes the pricing.",
        ],
        link: { href: "/products/custom", label: "Request a custom product" },
      },
      {
        id: "no-specific-item",
        question: "I'm not sure what to give. Can you help me choose?",
        answer: [
          "Start by browsing the catalog by category. If nothing fits, send a custom request describing what you need and the event you have in mind, and our team will review it and respond.",
        ],
        link: { href: "/products/custom", label: "Describe what you need" },
      },
    ],
  },
  {
    id: "pricing",
    title: "Pricing & Quotations",
    description: "Minimum orders, estimates, and how quotes work.",
    items: [
      {
        id: "moq",
        question: "Is there a minimum order quantity?",
        answer: [
          "Yes. Each product has its own minimum order quantity, shown on the product card and the product page. The maximum is 10,000 pieces per item.",
        ],
      },
      {
        id: "how-pricing-works",
        question: "How is pricing determined?",
        answer: [
          "The estimate you see is the product's base price multiplied by your quantity. Because items are made to order, the final price depends on the item, quantity, design, and print size, and our team confirms it in your quotation.",
        ],
      },
      {
        id: "bulk-discounts",
        question: "Do you offer bulk discounts?",
        answer: [
          "Bulk discounts are not applied automatically. Our team applies any discount, shipping adjustment, and the final total when it reviews your order or quotation.",
        ],
      },
      {
        id: "quotation-process",
        question: "How does the quotation process work?",
        answer: [
          "After you submit your basket, our team reviews your request and prepares a quotation with the subtotal, shipping, any discount, notes, and a delivery estimate. You can then accept it, decline it, or request a revision.",
        ],
      },
      {
        id: "quotation-validity",
        question: "How long is a quotation valid?",
        answer: [
          "Each quotation shows its own validity period, set by our team. Quotations that pass their validity date expire, so respond before the date shown on yours.",
        ],
        link: { href: "/requests", label: "View my requests" },
      },
    ],
  },
  {
    id: "orders",
    title: "Orders & Payments",
    description: "Placing an order, paying, and tracking progress.",
    items: [
      {
        id: "need-account",
        question: "Do I need to create an account to order?",
        answer: [
          "No. You can browse, build your basket, and submit an order without an account. After you submit, your browser keeps access to your requests for 30 days.",
        ],
      },
      {
        id: "how-to-order",
        question: "How do I place an order?",
        answer: [
          "Choose a product, set your quantity and options, and upload your logo or reference image. Add it to your quotation basket, then check out with your contact and delivery details. You'll receive an order ID in the format MXM-XXXXXX.",
        ],
        link: { href: "/products", label: "Start browsing" },
      },
      {
        id: "payment-methods",
        question: "What payment methods do you accept?",
        answer: [
          "We accept GCash, bank transfer (BPI), and cash on delivery. For GCash and bank transfer you scan the QR code, then enter the reference number and attach your receipt. For cash on delivery, you pay in cash when the items arrive, after our team reviews your order.",
        ],
      },
      {
        id: "payment-timing",
        question: "Do I have to pay right away?",
        answer: [
          "No. You can choose Pay After Review to confirm the specifications with our team first, or Pay Now by uploading your payment proof at checkout. Orders that include a custom product cannot be paid up front until our team has quoted them.",
        ],
      },
      {
        id: "payment-terms",
        question: "Can I pay in installments?",
        answer: [
          "When paying now, you can choose Full Payment or 50% Downpayment with the remaining 50% upon delivery.",
        ],
      },
      {
        id: "purchase-order",
        question: "Can I submit a Purchase Order (PO)?",
        answer: [
          "Yes. At checkout you can optionally upload your Purchase Order. Purchase Order PDFs can also be signed and downloaded from your order page.",
        ],
      },
      {
        id: "production-start",
        question: "When does production start?",
        answer: [
          "Production starts after our team has reviewed your order and your payment has been confirmed. For cash on delivery, production starts once the order is approved.",
        ],
      },
      {
        id: "track-order",
        question: "How do I track my order?",
        answer: [
          "Open My Requests to see your orders and quotations, including the current stage, payment status, and a chat with our team. If you're on a new device, you can regain access with your tracking link or a 6-digit code sent to your email.",
        ],
        link: { href: "/requests", label: "Track my order" },
      },
    ],
  },
  {
    id: "delivery",
    title: "Shipping & Delivery",
    description: "Rates, timing, and confirming your delivery.",
    items: [
      {
        id: "shipping-fees",
        question: "How much is shipping?",
        answer: [
          "Estimated shipping is a flat rate by region: ₱150 for Metro Manila, ₱250 for the rest of Luzon, ₱350 for the Visayas, and ₱400 for Mindanao and other areas. Our team confirms the final shipping charge in your quotation.",
        ],
      },
      {
        id: "lead-time",
        question: "How long will production and delivery take?",
        answer: [
          "Timing depends on the product, quantity, and design, so we don't publish a single lead time. Your quotation includes a delivery estimate, and our team reviews and confirms the delivery date for your order. If you have a deadline, mention it when you submit your request or in your order chat.",
        ],
      },
      {
        id: "delivery-updates",
        question: "How will I know the status of my delivery?",
        answer: [
          "Your order page shows the current stage, from production through delivery. Our team posts progress updates, sometimes with photos, and key milestones are also sent to your email.",
        ],
      },
      {
        id: "confirm-delivery",
        question: "What do I do when my order arrives?",
        answer: [
          "Confirm receipt on your order page. You can also leave a star rating and a comment, with optional photos of your items. Reviews are shown on our homepage once approved.",
        ],
      },
    ],
  },
  {
    id: "concerns",
    title: "Cancellations, Changes & Concerns",
    description: "Changing your mind or raising an issue.",
    items: [
      {
        id: "edit-before-submit",
        question: "Can I change my items before I submit?",
        answer: [
          "Yes. Items in your quotation basket can be edited, including quantity, color, size, and design notes, before you submit.",
        ],
        link: { href: "/basket", label: "Open my basket" },
      },
      {
        id: "revise-quotation",
        question: "What if I want to change the quantity or ask for a different quote?",
        answer: [
          "Open your quotation and ask for a revision, or message our team in the quotation chat. Since pricing depends on quantity, a new quantity may change the price, and any updated quote is recorded in the quotation's history.",
        ],
      },
      {
        id: "cancel-order",
        question: "Can I cancel my order?",
        answer: [
          "You can cancel from your order page during the early stages, before any payment has been confirmed. After that point, please message our team through the order chat.",
        ],
        link: { href: "/requests", label: "Go to my orders" },
      },
      {
        id: "returns",
        question: "Do you accept returns or exchanges?",
        answer: [
          "Our website doesn't publish a return or exchange policy. Because items are made to order with your design, please contact us right away about any concern with your order so we can review it with you.",
        ],
      },
      {
        id: "contact",
        question: "How can I contact Miximize Marketing?",
        answer: [
          "For an existing order or quotation, use the chat on its page. You can also call 0917 598 6162 or email miximizemarketing@gmail.com.",
        ],
      },
    ],
  },
];

/**
 * Questions previewed on the home page, in display order. All IDs must exist above.
 * Keep this to the five things a new customer needs first: what we offer, MOQ and price
 * (the client's most common questions), then lead time, then how payment works.
 */
export const HOME_FAQ_IDS = [
  "what-we-offer",
  "moq",
  "how-pricing-works",
  "lead-time",
  "payment-methods",
] as const;

export function getHomeFaqs(): FaqItem[] {
  const all = new Map(FAQ_CATEGORIES.flatMap((c) => c.items).map((i) => [i.id, i]));
  return HOME_FAQ_IDS.map((id) => all.get(id)).filter((i): i is FaqItem => Boolean(i));
}
