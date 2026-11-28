/**
 * Miximize - AI Assistant Module
 * Grounded deterministic AI chat assistant strictly powered by local products and FAQ database.
 * Supports guided flows, event/budget/quantity parser, scoring, FAQ matching, and inquiry escalation.
 */

import { STORAGE_KEYS, getStorage, setStorage } from "./storage.js";
import { getAllProducts, calculateTierPrice } from "./products.js";
import { formatPHP, escapeHTML, showToast, showModal, closeModal } from "./ui.js";

const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "aren't",
  "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by", "can",
  "can't", "cannot", "could", "couldn't", "did", "didn't", "do", "does", "doesn't", "doing", "don't", "down",
  "during", "each", "few", "for", "from", "further", "had", "hadn't", "has", "hasn't", "have", "haven't",
  "having", "he", "he'd", "he'll", "he's", "her", "here", "here's", "hers", "herself", "him", "himself",
  "his", "how", "how's", "i", "i'd", "i'll", "i'm", "i've", "if", "in", "into", "is", "isn't", "it",
  "it's", "its", "itself", "let's", "me", "more", "most", "mustn't", "my", "myself", "no", "nor", "not",
  "of", "off", "on", "once", "only", "or", "other", "ought", "our", "ours", "ourselves", "out", "over",
  "own", "same", "shan't", "she", "she'd", "she'll", "she's", "should", "shouldn't", "so", "some", "such",
  "than", "that", "that's", "the", "their", "theirs", "them", "themselves", "then", "there", "there's",
  "these", "they", "they'd", "they'll", "they're", "they've", "this", "those", "through", "to", "too",
  "under", "until", "up", "very", "was", "wasn't", "we", "we'd", "we'll", "we're", "we've", "were",
  "weren't", "what", "what's", "when", "when's", "where", "where's", "which", "while", "who", "who's",
  "whom", "why", "why's", "with", "won't", "would", "wouldn't", "you", "you'd", "you'll", "you're",
  "you've", "your", "yours", "yourself", "yourselves", "please", "tell", "miximize"
]);

const KNOWN_EVENTS = [
  "seminar", "conference", "onboarding", "company anniversary", "anniversary",
  "trade show", "holiday giveaway", "holiday", "client gift", "gift",
  "team building", "outdoor", "sports", "school", "training", "recognition"
];

// State for multi-turn guided flow
let assistantSession = {
  stage: null, // "collect_quantity", "collect_budget", "collect_event"
  pendingParams: {
    eventType: null,
    quantity: null,
    budget: null
  }
};

/**
 * Tokenizes text, lowercases, and removes punctuation & stopwords.
 */
function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(token => token.length > 1 && !STOP_WORDS.has(token));
}

/**
 * Extracts quantity, budget, and event from natural language query.
 */
function parseUserQuery(message) {
  const text = message.toLowerCase();
  const result = {
    quantity: null,
    budget: null,
    eventType: null
  };

  // 1. Quantity extraction
  // Matches "100 pcs", "100pcs", "100 pieces", "qty 100", "quantity 100", or standalone numbers before/after "people", "attendees"
  const qtyMatch = text.match(/(\d+)\s*(?:pcs|pc|pieces|units|attendees|pax|items)/i) ||
                   text.match(/(?:qty|quantity|count)\s*[:=]?\s*(\d+)/i) ||
                   text.match(/(\d{2,4})\s*(?:for|of)?\s*(?:people|attendees|participants)/i);
  if (qtyMatch) {
    result.quantity = parseInt(qtyMatch[1], 10);
  }

  // 2. Budget extraction
  // Matches "₱20,000", "php 20000", "20k budget", "budget 20,000", "budget ₱20,000"
  let budgetVal = null;
  const budgetKMatch = text.match(/(?:budget|worth|around|max)?\s*(?:₱|php)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (budgetKMatch) {
    budgetVal = parseFloat(budgetKMatch[1]) * 1000;
  } else {
    const budgetMatch = text.match(/(?:₱|php)\s*([\d,]+)/i) ||
                        text.match(/(?:budget|total|around|max)\s*(?:of|is|:)?\s*(?:₱|php)?\s*([\d,]+)/i);
    if (budgetMatch) {
      budgetVal = parseInt(budgetMatch[1].replace(/,/g, ""), 10);
    }
  }

  if (budgetVal && !isNaN(budgetVal) && budgetVal > 0) {
    result.budget = budgetVal;
  }

  // Fallback if message has e.g. "100 pcs ... 20000" without ₱ or budget keyword
  if (!result.budget && result.quantity) {
    const nums = text.match(/\b\d{4,7}\b/g);
    if (nums) {
      const otherNum = nums.map(n => parseInt(n, 10)).find(n => n !== result.quantity && n >= 500);
      if (otherNum) {
        result.budget = otherNum;
      }
    }
  }

  // 3. Event extraction
  for (const evt of KNOWN_EVENTS) {
    if (text.includes(evt)) {
      result.eventType = evt;
      break;
    }
  }

  // If no known event from the list was matched, check if an event phrase or 'others' is mentioned
  if (!result.eventType) {
    if (/\b(?:other|others)\b/i.test(text)) {
      result.eventType = "Others";
    } else {
      const eventPhraseMatch = text.match(/\bfor\s+(?:a|an|the|our)?\s*([a-z0-9\s-]+?)(?:,|\.|\bwith\b|\bbudget\b|\bqty\b|\bquantity\b|\bneed\b|\bwant\b|\blooking\b|\bmax\b|$)/i) ||
                               text.match(/\b(?:event|occasion|campaign|activity)\s*(?:is|:)?\s*([a-z0-9\s-]+?)(?:,|\.|\bwith\b|\bbudget\b|\bqty\b|\bquantity\b|$)/i);
      if (eventPhraseMatch && eventPhraseMatch[1]) {
        const candidate = eventPhraseMatch[1].trim();
        const nonEventWords = new Set(["pcs", "pieces", "units", "items", "budget", "php", "peso", "pesos", "us", "them", "me", "him", "her", "all", "our", "this", "that"]);
        if (candidate.length >= 3 && !nonEventWords.has(candidate) && !/^\d+$/.test(candidate)) {
          result.eventType = "Others";
        }
      }
    }
  }

  return result;
}

/**
 * Scores products based on event match, price fit at quantity, and availability.
 */
function scoreAndRecommendProducts(eventType, quantity, budget) {
  const products = getAllProducts(false);
  const qty = quantity || 50;
  const totalBudget = budget || null;
  const perPieceBudget = (totalBudget && qty > 0) ? (totalBudget / qty) : null;
  const isOther = eventType && eventType.toLowerCase() === "others";

  const scored = [];

  for (const prod of products) {
    let score = 0;
    const reasons = [];

    // Check MOQ
    if (qty < prod.minQty) {
      continue; // Exclude if below minimum factory order
    }

    // Base score for meeting factory MOQ
    score += 10;

    // Tier pricing check
    const tier = calculateTierPrice(prod, qty);
    const unitPrice = tier.unitPrice;
    const itemTotal = tier.subtotal;

    // Budget check
    if (totalBudget !== null) {
      if (itemTotal <= totalBudget) {
        score += 35;
        const savings = totalBudget - itemTotal;
        reasons.push(`Fits within budget with ${formatPHP(savings)} headroom`);
      } else if (itemTotal <= totalBudget * 1.15) {
        score += 15;
        reasons.push(`Slightly exceeds budget (+${Math.round((itemTotal / totalBudget - 1) * 100)}%)`);
      } else {
        // Exceeds budget significantly
        score -= 20;
      }
    }

    // Event tag match: only if NOT "Others"
    if (eventType && !isOther) {
      const normalizedEvt = eventType.toLowerCase();
      const hasTag = prod.tags && prod.tags.some(t => {
        const lowerT = t.toLowerCase();
        return lowerT.includes(normalizedEvt) || normalizedEvt.includes(lowerT);
      });

      if (hasTag) {
        score += 40;
        reasons.push(`Top pick for ${eventType}s`);
      }
    }

    // Discount tier benefit
    if (tier.discountPercent > 0) {
      score += 10;
      reasons.push(`${tier.discountPercent}% wholesale bulk discount applied`);
    }

    // Stock availability
    if (prod.stock >= qty) {
      score += 15;
      reasons.push(`Ready factory inventory (${prod.stock} pcs in stock)`);
    } else {
      score -= 10;
    }

    if (score > 10) {
      scored.push({
        product: prod,
        unitPrice,
        subtotal: itemTotal,
        discountPercent: tier.discountPercent,
        reasons: reasons.slice(0, 2),
        score
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3);
}

/**
 * Searches local FAQ database with keyword overlap scoring.
 */
function findBestFaqMatch(message) {
  const faqs = getStorage(STORAGE_KEYS.FAQS, []);
  const userTokens = tokenize(message);
  if (userTokens.length === 0) return null;

  let bestFaq = null;
  let highestScore = 0;

  for (const faq of faqs) {
    const questionTokens = tokenize(faq.question);
    const keywordTokens = (faq.keywords || []).flatMap(k => tokenize(k));
    const allFaqTokens = new Set([...questionTokens, ...keywordTokens]);

    let matchCount = 0;
    for (const token of userTokens) {
      if (allFaqTokens.has(token)) {
        matchCount += 1.5;
      } else {
        // partial substring match
        for (const ft of allFaqTokens) {
          if (ft.includes(token) || token.includes(ft)) {
            matchCount += 0.8;
            break;
          }
        }
      }
    }

    // Normalize score
    const score = matchCount / Math.sqrt(userTokens.length * (questionTokens.length + 1));
    if (score > highestScore) {
      highestScore = score;
      bestFaq = faq;
    }
  }

  // Confidence threshold
  if (highestScore >= 0.45 && bestFaq) {
    return { faq: bestFaq, confidence: highestScore };
  }

  return null;
}

/**
 * Main AI response handler.
 */
export function generateAssistantReply(userMessage) {
  const trimmed = userMessage.trim();
  const lower = trimmed.toLowerCase();

  // Handle greetings
  if (["hi", "hello", "hey", "good morning", "good afternoon", "good day"].includes(lower)) {
    return {
      type: "greeting",
      text: "Hello! I'm your Miximize Corporate Giveaway Assistant. I can recommend curated products based on your event, attendee count, and budget, or answer any questions about our pricing, minimum order quantities, and custom production timelines.",
      chips: ["Recommend giveaways", "How to request a quote", "What is the MOQ?", "Production lead times"]
    };
  }

  // Handle multi-turn guided flow if in progress
  if (assistantSession.stage) {
    if (assistantSession.stage === "collect_quantity") {
      const q = parseInt(trimmed.replace(/[^\d]/g, ""), 10);
      if (!q || isNaN(q) || q <= 0) {
        return {
          type: "guided",
          text: "Please provide a valid numeric quantity (e.g., 50, 100, or 250 pieces):"
        };
      }
      assistantSession.pendingParams.quantity = q;
      assistantSession.stage = "collect_budget";
      return {
        type: "guided",
        text: `Got it: ${q} pieces! What is your estimated total budget in Philippine Pesos (e.g., ₱15,000 or ₱25,000)? Or type 'no budget' to browse all options.`
      };
    }

    if (assistantSession.stage === "collect_budget") {
      if (!lower.includes("no") && !lower.includes("skip")) {
        const b = parseInt(trimmed.replace(/[^\d]/g, ""), 10);
        if (b && !isNaN(b) && b > 0) {
          assistantSession.pendingParams.budget = b;
        }
      }
      const { eventType, quantity, budget } = assistantSession.pendingParams;
      assistantSession.stage = null; // reset

      const recommendations = scoreAndRecommendProducts(eventType, quantity, budget);
      return formatRecommendationsResponse(recommendations, eventType, quantity, budget);
    }
  }

  // Check if user clicked or asked "Recommend giveaways"
  if (lower.includes("recommend") && !parseUserQuery(lower).eventType && !parseUserQuery(lower).quantity) {
    assistantSession.stage = "collect_event";
    return {
      type: "guided",
      text: "I'd love to help! What type of event or campaign are you planning? (e.g., Seminar, Conference, Onboarding, Company Anniversary, or Client Gift)",
      chips: ["Seminar", "Conference", "Company Anniversary", "Onboarding", "Holiday Giveaway"]
    };
  }

  if (assistantSession.stage === "collect_event") {
    let evt = trimmed;
    const lowerEvt = evt.toLowerCase();
    const isKnown = KNOWN_EVENTS.some(e => lowerEvt.includes(e));
    if (!isKnown || lowerEvt.includes("other")) {
      evt = "Others";
    }
    assistantSession.pendingParams.eventType = evt;
    assistantSession.stage = "collect_quantity";
    return {
      type: "guided",
      text: evt === "Others"
        ? `Great! Approximately how many pieces or attendees are you targeting? (e.g., 50, 100, or 300)`
        : `Great choice for a ${trimmed}! Approximately how many pieces or attendees are you targeting? (e.g., 50, 100, or 300)`
    };
  }

  // Parse natural language query
  const parsed = parseUserQuery(trimmed);

  // If user provided a rich query with event/quantity/budget
  if (parsed.quantity || (parsed.eventType && parsed.budget)) {
    const qty = parsed.quantity || 100;
    const evt = parsed.eventType || null;
    const bgt = parsed.budget || null;

    const recommendations = scoreAndRecommendProducts(evt, qty, bgt);
    if (recommendations.length > 0) {
      return formatRecommendationsResponse(recommendations, evt, qty, bgt);
    }
  }

  // Try FAQ matching
  const faqResult = findBestFaqMatch(trimmed);
  if (faqResult) {
    return {
      type: "faq",
      text: faqResult.faq.answer,
      chips: ["Browse products", "View shipping rates", "Request custom quote", "Talk to admin"]
    };
  }

  // Check for specific product mentions
  const products = getAllProducts(false);
  const matchedProduct = products.find(p => lower.includes(p.name.toLowerCase()) || lower.includes(p.id.replace("prod-", "")));
  if (matchedProduct) {
    return {
      type: "product_info",
      text: `**${matchedProduct.name}** (${matchedProduct.category})\n` +
            `• Wholesale Base Price: from ${formatPHP(matchedProduct.basePrice)}/pc\n` +
            `• Minimum Order Quantity: ${matchedProduct.minQty} pcs\n` +
            `• Factory Lead Time: ${matchedProduct.leadTimeDays}\n` +
            `• Stock Status: ${matchedProduct.stock} pcs available\n\n` +
            `${matchedProduct.description}`,
      link: {
        text: `Customize ${matchedProduct.name}`,
        url: `product.html?id=${encodeURIComponent(matchedProduct.id)}`
      },
      chips: ["View price tiers", "Accepted file types", "How to request a quote"]
    };
  }

  // Fallback: strictly grounded - no guessing or inventing
  return {
    type: "fallback",
    text: "I want to make sure you get 100% accurate information. I don't have verified records in our system regarding this specific inquiry. Would you like to submit an inquiry directly to our corporate sales admin?",
    actionButton: {
      text: "Contact Admin / Send Inquiry",
      action: "openInquiryModal"
    },
    chips: ["Recommend giveaways", "How to request a quote", "Accepted file formats", "Payment methods"]
  };
}

/**
 * Formats product recommendation output.
 */
function formatRecommendationsResponse(recommendations, eventType, quantity, budget) {
  if (!recommendations || recommendations.length === 0) {
    return {
      type: "no_recommendation",
      text: `I couldn't find products strictly matching ${quantity} pcs for ${eventType || "your event"}${budget ? ` under ${formatPHP(budget)}` : ""}. Most items require at least 30-50 pcs. Try adjusting your quantity or check with our admin for custom production runs.`,
      actionButton: {
        text: "Contact Admin",
        action: "openInquiryModal"
      }
    };
  }

  let text = `Here are the **top ${recommendations.length} curated recommendations**`;
  if (eventType && eventType.toLowerCase() !== "others") {
    text += ` for your **${eventType}**`;
  }
  text += ` (${quantity} pcs${budget ? `, budget ${formatPHP(budget)}` : ""}):\n\n`;

  const items = recommendations.map((rec, i) => {
    const { product, unitPrice, subtotal, reasons } = rec;
    return `**${i + 1}. ${product.name}**\n` +
           `• Estimated Unit Price: **${formatPHP(unitPrice)}/pc**\n` +
           `• Estimated Total: **${formatPHP(subtotal)}** (for ${quantity} pcs)\n` +
           `• Highlights: ${reasons.join("; ")}\n` +
           `• [View & Customize →](product.html?id=${encodeURIComponent(product.id)})\n`;
  }).join("\n");

  text += items;

  return {
    type: "recommendations",
    text,
    chips: ["Request quotation", "Ask about lead times", "Accepted file types", "Contact Admin"]
  };
}

/**
 * Injects and manages the floating AI Assistant chat widget on every page.
 */
export function initAssistantWidget() {
  if (document.getElementById("miximize-ai-widget")) return;

  const widgetContainer = document.createElement("div");
  widgetContainer.id = "miximize-ai-widget";
  widgetContainer.className = "ai-widget-container";

  widgetContainer.innerHTML = `
    <!-- Floating Trigger Button -->
    <button id="ai-widget-trigger" class="ai-widget-trigger" aria-label="Open AI Giveaway Assistant" title="Miximize AI Assistant">
      <span class="trigger-icon">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
        </svg>
      </span>
      <span class="trigger-badge">AI</span>
      <span class="trigger-close-icon">&times;</span>
    </button>

    <!-- Chat Window Container -->
    <div id="ai-widget-window" class="ai-widget-window" style="display:none;" role="dialog" aria-labelledby="ai-chat-title">
      <div class="ai-widget-header">
        <div class="ai-header-info">
          <div class="ai-avatar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
            </svg>
          </div>
          <div>
            <h4 id="ai-chat-title">Miximize AI Assistant</h4>
            <span class="ai-status"><span class="status-dot"></span> Products &amp; FAQ Grounded</span>
          </div>
        </div>
        <button id="ai-widget-minimize" class="ai-minimize-btn" aria-label="Close assistant">&times;</button>
      </div>

      <!-- Messages Stream -->
      <div id="ai-messages-list" class="ai-messages-list" role="log" aria-live="polite">
        <div class="ai-msg ai-msg-bot">
          <div class="ai-bubble">
            Hello! I'm your Miximize B2B assistant. Tell me what event, quantity, and budget you have in mind (e.g. <em>"100 pcs for a company seminar, budget ₱20,000"</em>), or ask any question about MOQ, production lead times, and shipping!
          </div>
        </div>
      </div>

      <!-- Quick Reply Chips -->
      <div id="ai-chips-container" class="ai-chips-container">
        <button class="ai-chip" data-chip="100 pcs for a company seminar, budget ₱20,000">100 pcs seminar (₱20k)</button>
        <button class="ai-chip" data-chip="Recommend giveaways">Recommend gifts</button>
        <button class="ai-chip" data-chip="What is the Minimum Order Quantity (MOQ)?">What is MOQ?</button>
        <button class="ai-chip" data-chip="What are your production lead times?">Lead times</button>
      </div>

      <!-- Input Form -->
      <form id="ai-chat-form" class="ai-chat-form">
        <input type="text" id="ai-chat-input" class="ai-chat-input" placeholder="Ask a question or describe your giveaway needs..." autocomplete="off" />
        <button type="submit" id="ai-chat-send" class="ai-chat-send" aria-label="Send message">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="22" y1="2" x2="11" y2="13"/>
            <polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
        </button>
      </form>
    </div>
  `;

  document.body.appendChild(widgetContainer);

  const triggerBtn = widgetContainer.querySelector("#ai-widget-trigger");
  const chatWindow = widgetContainer.querySelector("#ai-widget-window");
  const minimizeBtn = widgetContainer.querySelector("#ai-widget-minimize");
  const chatForm = widgetContainer.querySelector("#ai-chat-form");
  const chatInput = widgetContainer.querySelector("#ai-chat-input");
  const messagesList = widgetContainer.querySelector("#ai-messages-list");
  const chipsContainer = widgetContainer.querySelector("#ai-chips-container");

  const toggleChat = () => {
    const isHidden = chatWindow.style.display === "none";
    chatWindow.style.display = isHidden ? "flex" : "none";
    triggerBtn.classList.toggle("open", isHidden);
    if (isHidden) {
      chatInput.focus();
      scrollChatToBottom();
    }
  };

  triggerBtn.addEventListener("click", toggleChat);
  minimizeBtn.addEventListener("click", toggleChat);

  const scrollChatToBottom = () => {
    messagesList.scrollTop = messagesList.scrollHeight;
  };

  const appendMessage = (sender, content, actionButton = null, link = null) => {
    const msgDiv = document.createElement("div");
    msgDiv.className = `ai-msg ai-msg-${sender}`;

    // Simple markdown link replacement: [text](url) -> <a href="url">text</a>
    let parsedContent = escapeHTML(content)
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br/>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="ai-inline-link">$1</a>');

    let buttonHtml = "";
    if (actionButton) {
      buttonHtml = `<button class="btn btn-primary btn-sm ai-action-btn" data-action="${escapeHTML(actionButton.action)}">${escapeHTML(actionButton.text)}</button>`;
    }

    let linkHtml = "";
    if (link) {
      linkHtml = `<a href="${escapeHTML(link.url)}" class="btn btn-secondary btn-sm ai-action-btn">${escapeHTML(link.text)}</a>`;
    }

    msgDiv.innerHTML = `
      <div class="ai-bubble">
        ${parsedContent}
        ${buttonHtml}
        ${linkHtml}
      </div>
    `;

    messagesList.appendChild(msgDiv);
    scrollChatToBottom();

    // Attach action button listener
    if (actionButton && actionButton.action === "openInquiryModal") {
      const btn = msgDiv.querySelector(".ai-action-btn");
      if (btn) btn.addEventListener("click", openInquiryModal);
    }
  };

  const showTypingIndicator = () => {
    const typing = document.createElement("div");
    typing.id = "ai-typing-indicator";
    typing.className = "ai-msg ai-msg-bot ai-typing";
    typing.innerHTML = `
      <div class="ai-bubble">
        <span class="dot"></span><span class="dot"></span><span class="dot"></span>
      </div>
    `;
    messagesList.appendChild(typing);
    scrollChatToBottom();
    return typing;
  };

  const renderChips = (chips) => {
    chipsContainer.innerHTML = "";
    if (!chips || chips.length === 0) return;

    chips.forEach(chipText => {
      const chipBtn = document.createElement("button");
      chipBtn.className = "ai-chip";
      chipBtn.textContent = chipText;
      chipBtn.addEventListener("click", () => {
        handleUserMessage(chipText);
      });
      chipsContainer.appendChild(chipBtn);
    });
  };

  const handleUserMessage = (text) => {
    const cleanText = text.trim();
    if (!cleanText) return;

    appendMessage("user", cleanText);
    const indicator = showTypingIndicator();

    // Short simulated thinking delay (350ms)
    setTimeout(() => {
      indicator.remove();
      const reply = generateAssistantReply(cleanText);
      appendMessage("bot", reply.text, reply.actionButton, reply.link);
      if (reply.chips) {
        renderChips(reply.chips);
      }
    }, 350);
  };

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = chatInput.value;
    chatInput.value = "";
    handleUserMessage(text);
  });

  // Attach chip listeners
  chipsContainer.querySelectorAll(".ai-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const chipVal = chip.getAttribute("data-chip") || chip.textContent;
      handleUserMessage(chipVal);
    });
  });
}

/**
 * Opens a modal to submit an escalated inquiry to the admin team.
 */
export function openInquiryModal() {
  const content = `
    <form id="assistant-inquiry-form" class="inquiry-form">
      <p class="text-muted" style="margin-bottom: 1rem;">
        Can't find what you're looking for? Submit your specific requirements and our corporate sales team will reply within 24 hours.
      </p>
      <div class="form-group">
        <label for="inq-name">Your Full Name *</label>
        <input type="text" id="inq-name" class="form-control" required placeholder="e.g. Maria Santos" />
      </div>
      <div class="form-group">
        <label for="inq-email">Business Email *</label>
        <input type="email" id="inq-email" class="form-control" required placeholder="name@company.com" />
      </div>
      <div class="form-group">
        <label for="inq-phone">Contact Number *</label>
        <input type="tel" id="inq-phone" class="form-control" required placeholder="+63 9XX XXX XXXX" />
      </div>
      <div class="form-group">
        <label for="inq-subject">Inquiry Subject *</label>
        <input type="text" id="inq-subject" class="form-control" required placeholder="e.g. Custom VIP gift set, special MOQ request" />
      </div>
      <div class="form-group">
        <label for="inq-message">Message / Details *</label>
        <textarea id="inq-message" class="form-control" rows="3" required placeholder="Please provide event date, desired specs, quantities, or special requests..."></textarea>
      </div>
      <div style="margin-top: 1.5rem; display: flex; gap: 0.5rem; justify-content: flex-end;">
        <button type="button" class="btn btn-outline" id="inq-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Send Inquiry</button>
      </div>
    </form>
  `;

  showModal({
    title: "Send Inquiry to Sales Admin",
    contentHtml: content
  });

  const form = document.getElementById("assistant-inquiry-form");
  const cancelBtn = document.getElementById("inq-cancel-btn");

  if (cancelBtn) {
    cancelBtn.addEventListener("click", closeModal);
  }

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const inq = {
        id: `inq-${Date.now()}`,
        customerName: document.getElementById("inq-name").value.trim(),
        email: document.getElementById("inq-email").value.trim(),
        phone: document.getElementById("inq-phone").value.trim(),
        subject: document.getElementById("inq-subject").value.trim(),
        message: document.getElementById("inq-message").value.trim(),
        status: "Open",
        createdAt: new Date().toISOString()
      };

      const inquiries = getStorage(STORAGE_KEYS.INQUIRIES, []);
      inquiries.unshift(inq);
      setStorage(STORAGE_KEYS.INQUIRIES, inquiries);

      closeModal();
      showToast("Your inquiry has been sent to our sales admin team!", "success");
    });
  }
}
