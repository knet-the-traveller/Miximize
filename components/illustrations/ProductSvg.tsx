import React from "react";

interface ProductSvgProps {
  productId: string;
  colorHex?: string | null;
  className?: string;
  size?: number | string;
  imageIndex?: number;
  imageUrls?: string[];
}

export const PRODUCT_GALLERY_MAP: Record<string, string[]> = {};

export function ProductSvg({
  productId,
  colorHex,
  className = "w-full h-full object-contain",
  imageIndex = 0,
  imageUrls,
}: ProductSvgProps) {
  const gallery =
    imageUrls && imageUrls.length > 0 ? imageUrls : PRODUCT_GALLERY_MAP[productId];
  const imageSrc = gallery?.[imageIndex] ?? gallery?.[0];
  if (imageSrc) {
    return (
      <img
        src={imageSrc}
        alt={productId.replace(/^prod-/, "")}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  const primaryColor = colorHex || "#1e3a8a";
  const accentColor = "#C84B09";

  switch (productId) {
    case "prod-umbrella":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Executive Umbrella"
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <line x1="100" y1="28" x2="100" y2="160" stroke="#404040" strokeWidth="5" strokeLinecap="round" />
          <path d="M100 22 L100 28" stroke="#262626" strokeWidth="6" strokeLinecap="round" />
          <path
            d="M30 115 C30 65, 170 65, 170 115 C150 108, 135 116, 120 110 C105 106, 95 106, 80 110 C65 116, 50 108, 30 115 Z"
            fill={primaryColor}
          />
          <path d="M100 36 C75 65 60 95 55 112" stroke="#ffffff" strokeWidth="2" strokeOpacity="0.3" fill="none" />
          <path d="M100 36 C125 65 140 95 145 112" stroke="#000000" strokeWidth="2" strokeOpacity="0.2" fill="none" />
          <path
            d="M100 156 C100 172, 82 176, 80 162 C78 150, 92 148, 92 152"
            fill="none"
            stroke="#262626"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="45" cy="50" r="3" fill="#a3a3a3" opacity="0.6" />
          <circle cx="160" cy="60" r="2.5" fill="#a3a3a3" opacity="0.6" />
          <circle cx="150" cy="150" r="3.5" fill="#d4d4d4" opacity="0.4" />
        </svg>
      );

    case "prod-notebook":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Hardbound Eco Notebook"
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <rect x="52" y="42" width="102" height="130" rx="8" fill="#d4d4d4" opacity="0.5" />
          <rect x="46" y="36" width="102" height="130" rx="8" fill={primaryColor} />
          <path d="M46 44 L46 158" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="3" strokeLinecap="round" />
          <rect x="46" y="36" width="12" height="130" rx="4" fill="#000000" fillOpacity="0.15" />
          <path d="M110 36 L110 174 L117 165 L124 174 L124 36 Z" fill={accentColor} />
          <rect
            x="80"
            y="80"
            width="40"
            height="30"
            rx="4"
            fill="#ffffff"
            fillOpacity="0.15"
            stroke="#ffffff"
            strokeOpacity="0.25"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          <circle cx="100" cy="95" r="7" fill="#ffffff" fillOpacity="0.3" />
          <rect x="144" y="65" width="6" height="50" rx="3" fill="#737373" />
          <rect x="145" y="72" width="4" height="14" rx="2" fill="#C84B09" />
        </svg>
      );

    case "prod-tumbler":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Insulated Stainless Steel Tumbler"
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <ellipse cx="100" cy="172" rx="32" ry="7" fill="#a3a3a3" opacity="0.4" />
          <path
            d="M72 65 L77 162 C77 167 82 170 87 170 L113 170 C118 170 123 167 123 162 L128 65 Z"
            fill={primaryColor}
          />
          <path
            d="M80 65 L84 162 C84 164 86 166 89 166 L94 166 L89 65 Z"
            fill="#ffffff"
            fillOpacity="0.2"
          />
          <rect x="70" y="52" width="60" height="14" rx="4" fill="#404040" />
          <path d="M82 52 C82 42 118 42 118 52 Z" fill="#262626" />
          <rect x="94" y="36" width="12" height="12" rx="3" fill="#737373" />
          <circle cx="100" cy="105" r="14" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2" />
          <path d="M96 100 L104 105 L96 110" fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
          <text x="100" y="128" textAnchor="middle" fontSize="7" fill="#ffffff" opacity="0.6" fontFamily="sans-serif" letterSpacing="1">
            500 ML
          </text>
        </svg>
      );

    case "prod-mug":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Two-Tone Ceramic Mug"
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <ellipse cx="95" cy="165" rx="42" ry="8" fill="#d4d4d4" opacity="0.6" />
          <path d="M125 80 C155 80 155 135 125 135" stroke={primaryColor} strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d="M125 80 C150 80 150 135 125 135" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" fill="none" />
          <rect x="55" y="70" width="80" height="85" rx="8" fill="#ffffff" stroke="#e5e5e5" strokeWidth="2" />
          <ellipse cx="95" cy="70" rx="40" ry="12" fill={primaryColor} />
          <rect x="76" y="96" width="38" height="34" rx="4" fill="#f5f5f5" stroke={primaryColor} strokeWidth="1.5" />
          <path d="M85 113 L95 104 L105 113" stroke={primaryColor} strokeWidth="2" strokeLinecap="round" fill="none" />
          <circle cx="95" cy="120" r="3" fill={accentColor} />
          <path d="M82 52 C78 44 86 38 82 30" stroke="#d4d4d4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M96 48 C92 40 100 34 96 26" stroke="#d4d4d4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <path d="M110 52 C106 44 114 38 110 30" stroke="#d4d4d4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case "prod-tshirt":
    case "prod-polo":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={productId === "prod-polo" ? "Piqué Cotton Corporate Polo Shirt" : "Cotton Crewneck T-Shirt"}
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <ellipse cx="100" cy="175" rx="45" ry="8" fill="#d4d4d4" opacity="0.5" />
          <path
            d="M60 48 L80 48 C85 58 115 58 120 48 L140 48 L170 78 L148 98 L138 85 L138 165 L62 165 L62 85 L52 98 L30 78 Z"
            fill={primaryColor}
          />
          <path d="M80 48 C85 60 115 60 120 48 C115 54 85 54 80 48 Z" fill="#ffffff" fillOpacity="0.4" />
          {productId === "prod-polo" && (
            <>
              <path d="M76 48 L96 62 L100 54 L104 62 L124 48" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="2.5" strokeLinejoin="round" />
              <line x1="100" y1="56" x2="100" y2="78" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />
            </>
          )}
          <rect
            x="76"
            y="85"
            width="48"
            height="32"
            rx="4"
            fill="#ffffff"
            fillOpacity="0.15"
            stroke="#ffffff"
            strokeOpacity="0.4"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          <circle cx="100" cy="98" r="6" fill="#ffffff" fillOpacity="0.3" />
          <path d="M94 106 L106 106" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "prod-totebag":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Canvas Tote Bag"
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <ellipse cx="100" cy="172" rx="42" ry="7" fill="#d4d4d4" opacity="0.6" />
          <path
            d="M74 85 L74 38 C74 30 126 30 126 38 L126 85"
            stroke="#92400e"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M52 82 L148 82 C148 82 144 165 140 168 C136 170 64 170 60 168 C56 165 52 82 52 82 Z"
            fill={primaryColor}
          />
          <rect
            x="72"
            y="105"
            width="56"
            height="42"
            rx="4"
            fill="#ffffff"
            fillOpacity="0.2"
            stroke="#ffffff"
            strokeOpacity="0.4"
            strokeWidth="1.5"
          />
          <path d="M85 126 L100 114 L115 126" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" fill="none" />
          <circle cx="100" cy="135" r="4" fill={accentColor} />
        </svg>
      );

    case "prod-lanyard":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Sublimation ID Lanyard"
        >
          <circle cx="100" cy="100" r="92" fill="#f5f5f5" />
          <path
            d="M60 25 C75 90 95 125 97 138 L103 138 C105 125 125 90 140 25"
            stroke={primaryColor}
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M88 45 L94 48" stroke="#ffffff" strokeWidth="2" strokeOpacity="0.5" strokeLinecap="round" />
          <path d="M92 70 L98 73" stroke="#ffffff" strokeWidth="2" strokeOpacity="0.5" strokeLinecap="round" />
          <path d="M112 45 L106 48" stroke="#ffffff" strokeWidth="2" strokeOpacity="0.5" strokeLinecap="round" />
          <rect x="94" y="136" width="12" height="10" rx="2" fill="#737373" />
          <rect x="97" y="146" width="6" height="8" rx="1" fill="#d4d4d4" />
          <rect x="78" y="154" width="44" height="28" rx="4" fill="#ffffff" stroke="#a3a3a3" strokeWidth="1.5" />
          <rect x="83" y="158" width="12" height="12" rx="2" fill="#171717" opacity="0.6" />
          <line x1="98" y1="162" x2="116" y2="162" stroke="#737373" strokeWidth="2" strokeLinecap="round" />
          <line x1="98" y1="168" x2="112" y2="168" stroke="#d4d4d4" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case "prod-pins":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Enamel Die-Struck Lapel Pin"
        >
          <circle cx="100" cy="100" r="92" fill="#fafaf9" />
          <circle cx="100" cy="104" r="50" fill="#d4d4d4" opacity="0.5" />
          <circle cx="100" cy="100" r="50" fill={accentColor} />
          <circle cx="100" cy="100" r="44" fill={primaryColor} />
          <circle cx="100" cy="100" r="41" stroke="#fbbf24" strokeWidth="2" fill="none" strokeDasharray="4 2" />
          <path
            d="M100 70 L108 86 L126 89 L113 102 L116 120 L100 111 L84 120 L87 102 L74 89 L92 86 Z"
            fill="#fbbf24"
            stroke="#d97706"
            strokeWidth="1.5"
          />
          <circle cx="100" cy="98" r="6" fill="#ffffff" fillOpacity="0.8" />
        </svg>
      );

    case "custom":
      return (
        <svg
          className={className}
          viewBox="0 0 200 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Custom Product Request"
        >
          <rect x="20" y="20" width="160" height="160" rx="8" fill="#f5f5f5" stroke="#d4d4d4" strokeWidth="2" strokeDasharray="6 4" />
          <rect x="58" y="62" width="84" height="76" rx="4" fill={primaryColor} fillOpacity="0.9" />
          <path d="M58 84 L142 84" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" />
          <circle cx="100" cy="110" r="14" fill={accentColor} />
          <path d="M100 103 V117 M93 110 H107" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    default:
      return (
        <div className="w-full h-full flex items-center justify-center bg-neutral-100 rounded-lg text-neutral-400">
          <span className="text-3xl">🎁</span>
        </div>
      );
  }
}
