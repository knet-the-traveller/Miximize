/**
 * Miximize - Product SVG Illustrations
 * Pure vector SVG illustrations for products so the site works 100% offline.
 */

export function getProductIllustration(productId, colorHex = null, className = "product-svg") {
  const primaryColor = colorHex || "#1e3a8a";
  const accentColor = "#f59e0b";

  switch (productId) {
    case "prod-umbrella":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Executive Umbrella">
          <circle cx="100" cy="100" r="92" fill="#eff6ff" />
          <!-- Umbrella Shaft & Tip -->
          <line x1="100" y1="28" x2="100" y2="160" stroke="#334155" stroke-width="5" stroke-linecap="round"/>
          <path d="M100 22 L100 28" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/>
          <!-- Canopy -->
          <path d="M30 115 C30 65, 170 65, 170 115 C150 108, 135 116, 120 110 C105 106, 95 106, 80 110 C65 116, 50 108, 30 115 Z" fill="${primaryColor}" />
          <!-- Inner ribs & highlights -->
          <path d="M100 36 C75 65 60 95 55 112" stroke="#ffffff" stroke-width="2" stroke-opacity="0.3" fill="none"/>
          <path d="M100 36 C125 65 140 95 145 112" stroke="#000000" stroke-width="2" stroke-opacity="0.2" fill="none"/>
          <!-- Handle -->
          <path d="M100 156 C100 172, 82 176, 80 162 C78 150, 92 148, 92 152" fill="none" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/>
          <!-- Subtle rain drops / accents -->
          <circle cx="45" cy="50" r="3" fill="#60a5fa" opacity="0.6"/>
          <circle cx="160" cy="60" r="2.5" fill="#60a5fa" opacity="0.6"/>
          <circle cx="150" cy="150" r="3.5" fill="#93c5fd" opacity="0.4"/>
        </svg>
      `;

    case "prod-notebook":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hardbound Eco Notebook">
          <circle cx="100" cy="100" r="92" fill="#f8fafc" />
          <!-- Shadow -->
          <rect x="52" y="42" width="102" height="130" rx="8" fill="#cbd5e1" opacity="0.5"/>
          <!-- Cover -->
          <rect x="46" y="36" width="102" height="130" rx="8" fill="${primaryColor}" />
          <!-- Spine edge -->
          <path d="M46 44 L46 158" stroke="#ffffff" stroke-opacity="0.25" stroke-width="3" stroke-linecap="round"/>
          <rect x="46" y="36" width="12" height="130" rx="4" fill="#000000" fill-opacity="0.15"/>
          <!-- Elastic Bookmark Ribbon -->
          <path d="M110 36 L110 174 L117 165 L124 174 L124 36 Z" fill="${accentColor}"/>
          <!-- Logo Emboss placeholder -->
          <rect x="80" y="80" width="40" height="30" rx="4" fill="#ffffff" fill-opacity="0.15" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1.5" stroke-dasharray="3 2"/>
          <circle cx="100" cy="95" r="7" fill="#ffffff" fill-opacity="0.3"/>
          <!-- Subtle Pen Clip on side -->
          <rect x="144" y="65" width="6" height="50" rx="3" fill="#64748b"/>
          <rect x="145" y="72" width="4" height="14" rx="2" fill="#f59e0b"/>
        </svg>
      `;

    case "prod-tumbler":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Insulated Stainless Steel Tumbler">
          <circle cx="100" cy="100" r="92" fill="#f1f5f9" />
          <!-- Shadow -->
          <ellipse cx="100" cy="172" rx="32" ry="7" fill="#94a3b8" opacity="0.4"/>
          <!-- Tumbler Body -->
          <path d="M72 65 L77 162 C77 167 82 170 87 170 L113 170 C118 170 123 167 123 162 L128 65 Z" fill="${primaryColor}"/>
          <!-- Light Highlight -->
          <path d="M80 65 L84 162 C84 164 86 166 89 166 L94 166 L89 65 Z" fill="#ffffff" fill-opacity="0.2"/>
          <!-- Lid base -->
          <rect x="70" y="52" width="60" height="14" rx="4" fill="#334155"/>
          <!-- Flip Cap / Handle -->
          <path d="M82 52 C82 42 118 42 118 52 Z" fill="#1e293b"/>
          <rect x="94" y="36" width="12" height="12" rx="3" fill="#64748b"/>
          <!-- Laser Engraved Logo mark -->
          <circle cx="100" cy="105" r="14" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2"/>
          <path d="M96 100 L104 105 L96 110" fill="none" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2" stroke-linecap="round"/>
          <text x="100" y="128" text-anchor="middle" font-size="7" fill="#ffffff" opacity="0.6" font-family="sans-serif" letter-spacing="1">500 ML</text>
        </svg>
      `;

    case "prod-mug":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two-Tone Ceramic Mug">
          <circle cx="100" cy="100" r="92" fill="#fef2f2" />
          <!-- Shadow -->
          <ellipse cx="95" cy="165" rx="42" ry="8" fill="#cbd5e1" opacity="0.6"/>
          <!-- Handle -->
          <path d="M125 80 C155 80 155 135 125 135" stroke="${primaryColor}" stroke-width="14" stroke-linecap="round" fill="none"/>
          <path d="M125 80 C150 80 150 135 125 135" stroke="#ffffff" stroke-width="6" stroke-linecap="round" fill="none"/>
          <!-- Body -->
          <rect x="55" y="70" width="80" height="85" rx="8" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
          <!-- Interior colored rim & oval -->
          <ellipse cx="95" cy="70" rx="40" ry="12" fill="${primaryColor}"/>
          <!-- Logo imprint on mug -->
          <rect x="76" y="96" width="38" height="34" rx="4" fill="#f8fafc" stroke="${primaryColor}" stroke-width="1.5"/>
          <path d="M85 113 L95 104 L105 113" stroke="${primaryColor}" stroke-width="2" stroke-linecap="round" fill="none"/>
          <circle cx="95" cy="120" r="3" fill="${accentColor}"/>
          <!-- Steam curls -->
          <path d="M82 52 C78 44 86 38 82 30" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round" fill="none"/>
          <path d="M96 48 C92 40 100 34 96 26" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round" fill="none"/>
          <path d="M110 52 C106 44 114 38 110 30" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        </svg>
      `;

    case "prod-tshirt":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cotton Corporate T-Shirt">
          <circle cx="100" cy="100" r="92" fill="#f0fdf4" />
          <!-- Shadow -->
          <path d="M50 170 C80 178 120 178 150 170" stroke="#cbd5e1" stroke-width="6" stroke-linecap="round"/>
          <!-- Shirt Silhouette -->
          <path d="M72 45 L50 65 L28 85 L44 105 L60 92 L60 162 C60 166 64 170 68 170 L132 170 C136 170 140 166 140 162 L140 92 L156 105 L172 85 L150 65 L128 45 C120 54 80 54 72 45 Z" fill="${primaryColor}"/>
          <!-- Collar Rib -->
          <path d="M72 45 C80 56 120 56 128 45 C122 62 78 62 72 45 Z" fill="#ffffff" fill-opacity="0.3"/>
          <!-- Left Chest Brand Badge -->
          <rect x="75" y="85" width="20" height="15" rx="3" fill="#ffffff" fill-opacity="0.85"/>
          <circle cx="85" cy="92.5" r="3.5" fill="${accentColor}"/>
          <!-- Subtle folds -->
          <path d="M60 94 L75 106" stroke="#ffffff" stroke-opacity="0.15" stroke-width="2"/>
          <path d="M140 94 L125 106" stroke="#000000" stroke-opacity="0.15" stroke-width="2"/>
        </svg>
      `;

    case "prod-totebag":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Heavy-Duty Canvas Tote Bag">
          <circle cx="100" cy="100" r="92" fill="#fffbeb" />
          <!-- Straps -->
          <path d="M76 90 L76 40 C76 30 124 30 124 40 L124 90" stroke="#78350f" stroke-width="8" stroke-linecap="round" fill="none"/>
          <path d="M76 90 L76 40 C76 32 124 32 124 40 L124 90" stroke="#d97706" stroke-width="4" stroke-linecap="round" fill="none"/>
          <!-- Bag body -->
          <rect x="50" y="80" width="100" height="96" rx="6" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
          <!-- Side Gusset fold -->
          <path d="M52 82 L65 174" stroke="#d97706" stroke-width="1.5" stroke-dasharray="3 3"/>
          <path d="M148 82 L135 174" stroke="#d97706" stroke-width="1.5" stroke-dasharray="3 3"/>
          <!-- Center Screen Print Graphic -->
          <rect x="72" y="102" width="56" height="48" rx="4" fill="${primaryColor}"/>
          <circle cx="100" cy="120" r="11" fill="${accentColor}"/>
          <rect x="84" y="136" width="32" height="4" rx="2" fill="#ffffff" opacity="0.8"/>
        </svg>
      `;

    case "prod-lanyard":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sublimation ID Lanyard">
          <circle cx="100" cy="100" r="92" fill="#f3e8ff" />
          <!-- Neck Strap Curve -->
          <path d="M60 25 C60 100 88 120 95 132" stroke="${primaryColor}" stroke-width="14" stroke-linecap="round" fill="none"/>
          <path d="M140 25 C140 100 112 120 105 132" stroke="${primaryColor}" stroke-width="14" stroke-linecap="round" fill="none"/>
          <!-- Ribbon patterns/repeating branding -->
          <path d="M60 30 C60 80 82 100 95 130" stroke="#ffffff" stroke-width="3" stroke-dasharray="8 6" fill="none"/>
          <path d="M140 30 C140 80 118 100 105 130" stroke="#ffffff" stroke-width="3" stroke-dasharray="8 6" fill="none"/>
          <!-- Plastic Buckle -->
          <rect x="91" y="130" width="18" height="14" rx="2" fill="#1e293b"/>
          <rect x="94" y="134" width="12" height="6" rx="1" fill="#475569"/>
          <!-- Metal Lobster Hook -->
          <path d="M100 144 L100 156" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
          <circle cx="100" cy="160" r="7" stroke="#64748b" stroke-width="3" fill="none"/>
          <!-- Badge Card Holder -->
          <rect x="80" y="166" width="40" height="26" rx="3" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
          <circle cx="90" cy="176" r="4" fill="${accentColor}"/>
          <line x1="98" y1="174" x2="114" y2="174" stroke="#64748b" stroke-width="2" stroke-linecap="round"/>
          <line x1="98" y1="180" x2="110" y2="180" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      `;

    case "prod-pins":
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Enamel Metal Lapel Pin">
          <circle cx="100" cy="100" r="92" fill="#fff7ed" />
          <!-- Pin Shadow -->
          <circle cx="104" cy="104" r="54" fill="#cbd5e1" opacity="0.6"/>
          <!-- Outer Gold Bezel -->
          <circle cx="100" cy="100" r="54" fill="#eab308" stroke="#ca8a04" stroke-width="3"/>
          <!-- Recessed Enamel Base -->
          <circle cx="100" cy="100" r="44" fill="${primaryColor}"/>
          <!-- Inner Gold Emblem (Star & Laurel wreath) -->
          <path d="M100 74 L105 88 L120 89 L108 99 L112 113 L100 104 L88 113 L92 99 L80 89 L95 88 Z" fill="#facc15" stroke="#ca8a04" stroke-width="1.5"/>
          <circle cx="100" cy="98" r="4" fill="#ffffff"/>
          <!-- Metallic Gloss Glare -->
          <path d="M70 70 Q90 60 120 66 Q88 78 70 70 Z" fill="#ffffff" fill-opacity="0.4"/>
          <!-- Text Arc Simulation / Dots -->
          <circle cx="70" cy="100" r="2.5" fill="#fef08a"/>
          <circle cx="130" cy="100" r="2.5" fill="#fef08a"/>
          <circle cx="100" cy="130" r="2.5" fill="#fef08a"/>
        </svg>
      `;

    default:
      return `
        <svg class="${className}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Product Placeholder">
          <rect width="200" height="200" rx="12" fill="#f1f5f9"/>
          <rect x="50" y="50" width="100" height="100" rx="8" fill="#e2e8f0"/>
          <path d="M70 125 L90 95 L115 125 L130 110 L145 125 Z" fill="#94a3b8"/>
          <circle cx="85" cy="80" r="8" fill="#cbd5e1"/>
        </svg>
      `;
  }
}
