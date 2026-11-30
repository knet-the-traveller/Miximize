import { FALLBACK_PRODUCTS, calculateTierPrice } from "@/lib/products";
import { formatPHP } from "@/lib/utils";

export const STOP_WORDS = new Set([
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

export const KNOWN_EVENTS = [
  "seminar", "conference", "onboarding", "company anniversary", "anniversary",
  "trade show", "holiday giveaway", "holiday", "client gift", "gift",
  "team building", "outdoor", "sports", "school", "training", "recognition"
];

export function tokenize(text: string): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function parseUserQuery(message: string): {
  quantity: number | null;
  budget: number | null;
  eventType: string | null;
} {
  const text = message.toLowerCase();
  const result: { quantity: number | null; budget: number | null; eventType: string | null } = {
    quantity: null,
    budget: null,
    eventType: null,
  };

  // 1. Quantity extraction
  const qtyMatch =
    text.match(/(\d+)\s*(?:pcs|pc|pieces|units|attendees|pax|items)/i) ||
    text.match(/(?:qty|quantity|count)\s*[:=]?\s*(\d+)/i) ||
    text.match(/(\d{2,4})\s*(?:for|of)?\s*(?:people|attendees|participants)/i);

  if (qtyMatch) {
    result.quantity = parseInt(qtyMatch[1], 10);
  }

  // 2. Budget extraction
  let budgetVal: number | null = null;
  const budgetKMatch = text.match(/(?:budget|worth|around|max)?\s*(?:₱|php)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (budgetKMatch) {
    budgetVal = parseFloat(budgetKMatch[1]) * 1000;
  } else {
    const budgetMatch =
      text.match(/(?:₱|php)\s*([\d,]+)/i) ||
      text.match(/(?:budget|total|around|max)\s*(?:of|is|:)?\s*(?:₱|php)?\s*([\d,]+)/i);
    if (budgetMatch) {
      budgetVal = parseInt(budgetMatch[1].replace(/,/g, ""), 10);
    }
  }

  if (budgetVal && !isNaN(budgetVal) && budgetVal > 0) {
    result.budget = budgetVal;
  } else if (!result.budget && result.quantity) {
    const nums = text.match(/\b\d{4,7}\b/g);
    if (nums) {
      const otherNum = nums.map((n) => parseInt(n, 10)).find((n) => n !== result.quantity && n >= 500);
      if (otherNum) result.budget = otherNum;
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
      const eventPhraseMatch =
        text.match(/\bfor\s+(?:a|an|the|our)?\s*([a-z0-9\s-]+?)(?:,|\.|\bwith\b|\bbudget\b|\bqty\b|\bquantity\b|\bneed\b|\bwant\b|\blooking\b|\bmax\b|$)/i) ||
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

export function scoreAndRecommendProducts(
  eventType: string | null,
  quantity: number | null,
  budget: number | null,
  allProducts: any[] = FALLBACK_PRODUCTS
) {
  const qty = quantity || 50;
  const totalBudget = budget || null;
  const isOther = eventType && eventType.toLowerCase() === "others";

  const scored: any[] = [];

  for (const prod of allProducts) {
    let score = 0;
    const reasons: string[] = [];

    // Check MOQ
    if (qty < prod.minQty) {
      continue;
    }

    score += 10;

    const tier = calculateTierPrice(prod, qty);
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
        score -= 20;
      }
    }

    // Event tag match: CRITICAL RULE: only if NOT "Others"!
    if (eventType && !isOther) {
      const normalizedEvt = eventType.toLowerCase();
      const hasTag =
        prod.tags &&
        prod.tags.some((t: string) => {
          const lowerT = t.toLowerCase();
          return lowerT.includes(normalizedEvt) || normalizedEvt.includes(lowerT);
        });

      if (hasTag) {
        score += 40;
        reasons.push(`Top pick for ${eventType}`);
      }
    }

    if (tier.discountPercent > 0) {
      score += 10;
      reasons.push(`${tier.discountPercent}% wholesale bulk discount applied`);
    }

    if (prod.stock >= qty) {
      score += 15;
      reasons.push(`Ready factory inventory (${prod.stock} pcs in stock)`);
    } else {
      score -= 10;
    }

    if (score > 10) {
      scored.push({
        id: prod.id,
        productId: prod.id,
        name: prod.name,
        productName: prod.name,
        unitPrice: tier.unitPrice,
        subtotal: itemTotal,
        discountPercent: tier.discountPercent,
        reasons: reasons.slice(0, 2),
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3);
}

export function findBestFaqMatch(message: string, faqsList: any[]): { faq: any; score: number } | null {
  const userTokens = tokenize(message);
  if (userTokens.length === 0) return null;

  let bestFaq: any = null;
  let highestScore = 0;

  for (const faq of faqsList) {
    const questionTokens = tokenize(faq.question);
    const keywordTokens = Array.isArray(faq.keywords)
      ? faq.keywords.flatMap((k: string) => tokenize(k))
      : [];
    const allFaqTokens = new Set([...questionTokens, ...keywordTokens]);

    let matchCount = 0;
    for (const token of userTokens) {
      if (allFaqTokens.has(token)) {
        matchCount += 1.5;
      } else {
        for (const ft of allFaqTokens) {
          if (ft.includes(token) || token.includes(ft)) {
            matchCount += 0.8;
            break;
          }
        }
      }
    }

    const score = matchCount / Math.max(1, userTokens.length);
    if (score > highestScore && score >= 0.35) {
      highestScore = score;
      bestFaq = faq;
    }
  }

  return bestFaq ? { faq: bestFaq, score: highestScore } : null;
}
