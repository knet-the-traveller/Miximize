import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface GeneratePoPdfParams {
  order: any;
  customerSignerName?: string;
  customerSignerTitle?: string;
  customerSignatureBytes?: Uint8Array | null;
  customerSignatureMime?: "image/png" | "image/jpeg";
  signedAtLabel?: string;
}

const MIXIMIZE_DUMMY_SIGNER_NAME = "Alex Rivera";
const MIXIMIZE_DUMMY_SIGNER_TITLE = "Authorized Representative, Miximize Marketing";

function formatPhpAscii(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return `PHP ${num.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSimpleDate(raw: string | Date | null | undefined): string {
  if (!raw) return "TBD";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function sanitizePdfText(input: string | null | undefined): string {
  if (!input) return "";
  // Standard Helvetica supports WinAnsi; replace unsupported unicode symbols cleanly
  return String(input)
    .replace(/₱/g, "PHP ")
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, " ")
    .trim();
}

/**
 * Generates a formal A4 Purchase Order PDF containing order details,
 * customer name + signature (when provided), and Miximize's dummy representative
 * name + handwritten-style vector signature.
 */
export async function generatePurchaseOrderPdfBytes(
  params: GeneratePoPdfParams
): Promise<Uint8Array> {
  const {
    order,
    customerSignerName,
    customerSignerTitle,
    customerSignatureBytes,
    customerSignatureMime = "image/png",
    signedAtLabel,
  } = params;

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const margin = 44;
  let y = height - margin;

  const dark = rgb(0.09, 0.09, 0.09);
  const muted = rgb(0.42, 0.42, 0.42);
  const lineGray = rgb(0.84, 0.84, 0.84);
  const accent = rgb(0.78, 0.29, 0.04);

  // Header bar
  page.drawText("MIXIMIZE MARKETING", {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: dark,
  });
  page.drawText("PURCHASE ORDER", {
    x: width - margin - 145,
    y,
    size: 15,
    font: fontBold,
    color: accent,
  });

  y -= 16;
  page.drawText("Corporate Giveaways & Custom Merchandising", {
    x: margin,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  page.drawText(sanitizePdfText(`PO No: PO-${order.id}`), {
    x: width - margin - 145,
    y,
    size: 9.5,
    font: fontBold,
    color: dark,
  });

  y -= 13;
  page.drawText(
    sanitizePdfText(`Issue Date: ${formatSimpleDate(order.createdAt || new Date())}`),
    {
      x: width - margin - 145,
      y,
      size: 8.5,
      font: fontRegular,
      color: muted,
    }
  );
  y -= 12;
  page.drawText(
    sanitizePdfText(`Expected Delivery: ${formatSimpleDate(order.estimatedDelivery)}`),
    {
      x: width - margin - 145,
      y,
      size: 8.5,
      font: fontBold,
      color: dark,
    }
  );

  y -= 14;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1.2,
    color: dark,
  });

  // Buyer & Delivery Info
  y -= 20;
  page.drawText("BUYER / BILL TO", {
    x: margin,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText("SHIPPING & PAYMENT TERMS", {
    x: width / 2 + 10,
    y,
    size: 8.5,
    font: fontBold,
    color: muted,
  });

  y -= 14;
  page.drawText(sanitizePdfText(order.customerName || "Customer"), {
    x: margin,
    y,
    size: 10,
    font: fontBold,
    color: dark,
  });
  const addressLine1 = sanitizePdfText(
    [order.shippingStreet, order.shippingCity].filter(Boolean).join(", ")
  );
  page.drawText(addressLine1.slice(0, 48), {
    x: width / 2 + 10,
    y,
    size: 9,
    font: fontRegular,
    color: dark,
  });

  y -= 13;
  if (order.company) {
    page.drawText(sanitizePdfText(order.company), {
      x: margin,
      y,
      size: 9,
      font: fontRegular,
      color: dark,
    });
  }
  const addressLine2 = sanitizePdfText(
    [order.shippingRegion, order.shippingPostalCode].filter(Boolean).join(" ")
  );
  page.drawText(addressLine2, {
    x: width / 2 + 10,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  y -= 13;
  page.drawText(
    sanitizePdfText([order.email, order.phone].filter(Boolean).join(" | ")),
    {
      x: margin,
      y,
      size: 8.5,
      font: fontRegular,
      color: muted,
    }
  );
  const payTerms = sanitizePdfText(
    order.paymentArrangement?.method
      ? `${order.paymentArrangement.method} (${order.paymentArrangement.terms || "Standard"})`
      : "Standard Terms"
  );
  page.drawText(`Payment: ${payTerms}`.slice(0, 48), {
    x: width / 2 + 10,
    y,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });

  // Items Table Header
  y -= 28;
  page.drawRectangle({
    x: margin,
    y: y - 5,
    width: width - margin * 2,
    height: 20,
    color: rgb(0.95, 0.95, 0.95),
  });
  page.drawText("ITEM DESCRIPTION", { x: margin + 6, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("QTY", { x: width - margin - 200, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("UNIT PRICE", { x: width - margin - 150, y, size: 8.5, font: fontBold, color: dark });
  page.drawText("SUBTOTAL", { x: width - margin - 72, y, size: 8.5, font: fontBold, color: dark });

  y -= 22;
  const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : [];
  for (const item of items.slice(0, 12)) {
    const title = sanitizePdfText(item.productName || "Custom Item").slice(0, 44);
    const specs = sanitizePdfText(
      [item.color, item.size, item.printMethod].filter(Boolean).join(" - ")
    ).slice(0, 50);

    page.drawText(title, { x: margin + 6, y, size: 9, font: fontBold, color: dark });
    page.drawText(String(item.quantity || 0), {
      x: width - margin - 198,
      y,
      size: 9,
      font: fontRegular,
      color: dark,
    });
    page.drawText(formatPhpAscii(item.unitPrice || item.estimatedUnitPrice), {
      x: width - margin - 150,
      y,
      size: 8.5,
      font: fontRegular,
      color: dark,
    });
    page.drawText(formatPhpAscii(item.subtotal || item.estimatedSubtotal), {
      x: width - margin - 72,
      y,
      size: 8.5,
      font: fontBold,
      color: dark,
    });

    y -= 12;
    if (specs) {
      page.drawText(specs, { x: margin + 6, y, size: 8, font: fontRegular, color: muted });
      y -= 11;
    }
    page.drawLine({
      start: { x: margin, y: y + 4 },
      end: { x: width - margin, y: y + 4 },
      thickness: 0.5,
      color: lineGray,
    });
    y -= 8;
  }

  // Totals
  y -= 8;
  const totalsX = width - margin - 190;
  page.drawText("Subtotal:", { x: totalsX, y, size: 9, font: fontRegular, color: muted });
  page.drawText(formatPhpAscii(order.subtotal), {
    x: width - margin - 88,
    y,
    size: 9,
    font: fontBold,
    color: dark,
  });

  y -= 15;
  page.drawText("Shipping Fee:", { x: totalsX, y, size: 9, font: fontRegular, color: muted });
  page.drawText(formatPhpAscii(order.shippingFee), {
    x: width - margin - 88,
    y,
    size: 9,
    font: fontBold,
    color: dark,
  });

  y -= 18;
  page.drawLine({
    start: { x: totalsX, y: y + 12 },
    end: { x: width - margin, y: y + 12 },
    thickness: 1,
    color: dark,
  });
  page.drawText("GRAND TOTAL:", { x: totalsX, y, size: 10.5, font: fontBold, color: dark });
  page.drawText(formatPhpAscii(order.grandTotal), {
    x: width - margin - 95,
    y,
    size: 10.5,
    font: fontBold,
    color: accent,
  });

  // Terms note
  const sigSectionTop = 210;
  page.drawLine({
    start: { x: margin, y: sigSectionTop + 36 },
    end: { x: width - margin, y: sigSectionTop + 36 },
    thickness: 0.75,
    color: lineGray,
  });
  page.drawText(
    "By signing below, both parties confirm the items, quantities, pricing, and delivery terms for this Purchase Order.",
    {
      x: margin,
      y: sigSectionTop + 20,
      size: 8,
      font: fontItalic,
      color: muted,
    }
  );

  // Signature Blocks (Left = Customer, Right = Miximize)
  const leftX = margin;
  const rightX = width / 2 + 20;
  const sigLineY = 118;
  const sigBoxWidth = 215;

  page.drawText("AUTHORIZED BY (CUSTOMER)", {
    x: leftX,
    y: sigSectionTop - 2,
    size: 8.5,
    font: fontBold,
    color: muted,
  });
  page.drawText("ISSUED & CONFIRMED BY (MIXIMIZE)", {
    x: rightX,
    y: sigSectionTop - 2,
    size: 8.5,
    font: fontBold,
    color: muted,
  });

  // Embed Customer Signature image if provided
  if (customerSignatureBytes && customerSignatureBytes.length > 0) {
    try {
      const embeddedImg =
        customerSignatureMime === "image/jpeg"
          ? await pdfDoc.embedJpg(customerSignatureBytes)
          : await pdfDoc.embedPng(customerSignatureBytes);
      const dims = embeddedImg.scaleToFit(185, 58);
      page.drawImage(embeddedImg, {
        x: leftX + 8,
        y: sigLineY + 6,
        width: dims.width,
        height: dims.height,
      });
    } catch {
      page.drawText("[Signed Electronically]", {
        x: leftX + 8,
        y: sigLineY + 22,
        size: 11,
        font: fontItalic,
        color: dark,
      });
    }
  } else {
    page.drawText("Awaiting Customer Signature", {
      x: leftX + 8,
      y: sigLineY + 22,
      size: 9,
      font: fontItalic,
      color: muted,
    });
  }

  // Draw Miximize Dummy Handwritten-style Vector Signature
  const mixSigPath =
    "M 10 22 C 18 4, 28 38, 38 14 C 46 28, 56 6, 68 24 C 78 10, 92 32, 108 16 C 122 24, 140 12, 162 20";
  page.drawSvgPath(mixSigPath, {
    x: rightX + 8,
    y: sigLineY + 48,
    borderColor: rgb(0.08, 0.16, 0.36),
    borderWidth: 1.8,
  });
  page.drawText("Alex Rivera", {
    x: rightX + 42,
    y: sigLineY + 12,
    size: 13,
    font: fontItalic,
    color: rgb(0.08, 0.16, 0.36),
  });

  // Signature Lines
  page.drawLine({
    start: { x: leftX, y: sigLineY },
    end: { x: leftX + sigBoxWidth, y: sigLineY },
    thickness: 1,
    color: dark,
  });
  page.drawLine({
    start: { x: rightX, y: sigLineY },
    end: { x: rightX + sigBoxWidth, y: sigLineY },
    thickness: 1,
    color: dark,
  });

  // Names & Titles under Signature Lines
  const finalCustomerName = sanitizePdfText(
    customerSignerName || order.customerName || "Customer"
  );
  const finalCustomerTitle = sanitizePdfText(
    customerSignerTitle || order.company || "Authorized Customer Signatory"
  );
  page.drawText(finalCustomerName, {
    x: leftX,
    y: sigLineY - 14,
    size: 9.5,
    font: fontBold,
    color: dark,
  });
  page.drawText(finalCustomerTitle.slice(0, 40), {
    x: leftX,
    y: sigLineY - 26,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  page.drawText(
    `Date: ${signedAtLabel || formatSimpleDate(new Date())}`,
    {
      x: leftX,
      y: sigLineY - 38,
      size: 8,
      font: fontRegular,
      color: muted,
    }
  );

  page.drawText(MIXIMIZE_DUMMY_SIGNER_NAME, {
    x: rightX,
    y: sigLineY - 14,
    size: 9.5,
    font: fontBold,
    color: dark,
  });
  page.drawText(MIXIMIZE_DUMMY_SIGNER_TITLE, {
    x: rightX,
    y: sigLineY - 26,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  page.drawText(`Date: ${formatSimpleDate(order.createdAt || new Date())}`, {
    x: rightX,
    y: sigLineY - 38,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  return pdfDoc.save();
}
