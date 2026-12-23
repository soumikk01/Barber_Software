import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  PAYMENT_METHOD_LABELS,
  SaleStatus,
  SaleType,
  type PaymentRecord,
  type SaleRecord,
} from '@barber-pos/shared';
import { formatINR } from './utils';

export interface ReceiptShopInfo {
  shopName: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  taxLabel?: string;
  footerMessage?: string;
}

function pdfMoney(paise: number): string {
  return formatINR(paise).replace('₹', 'Rs. ');
}

function formatSaleType(type: SaleType): string {
  switch (type) {
    case SaleType.SERVICE:
      return 'Service';
    case SaleType.PRODUCT:
      return 'Retail Product';
    case SaleType.MIXED:
      return 'Service & Product';
    default:
      return type;
  }
}

/**
 * Ensures `neededHeight` mm fit on the current page before drawing; otherwise
 * adds a new page and returns `topMargin`.
 */
function ensurePageSpace(
  doc: jsPDF,
  currentY: number,
  neededHeight: number,
  topMargin = 16,
  bottomMargin = 14,
): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + neededHeight > pageHeight - bottomMargin) {
    doc.addPage();
    return topMargin;
  }
  return currentY;
}

/**
 * Safely normalizes data URLs (including WebP/SVG) or CORS-enabled remote URLs
 * into a PNG data URL for jsPDF. Returns null gracefully on timeout/error.
 */
function loadLogoPngDataUrl(url?: string): Promise<string | null> {
  if (!url || typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), 2500);
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onerror = () => finish(null);
    img.onload = () => {
      try {
        const size = 160;
        const scale = Math.min(
          1,
          size / Math.max(img.naturalWidth || img.width || 1, img.naturalHeight || img.height || 1),
        );
        const width = Math.max(1, Math.round((img.naturalWidth || img.width || size) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || img.height || size) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish(null);
      }
    };

    img.src = url;
  });
}

export async function buildReceiptPdf(
  shop: ReceiptShopInfo,
  sale: SaleRecord,
  dateLabel: string,
  payments?: PaymentRecord[],
): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const topMargin = 16;
  const bottomMargin = 14;
  const rightX = pageWidth - margin;

  const logoPng = await loadLogoPngDataUrl(shop.logoUrl);
  let textStartX = margin;

  if (logoPng) {
    try {
      doc.setDrawColor(236, 236, 236);
      doc.roundedRect(margin, 13, 14, 14, 2.5, 2.5, 'S');
      doc.addImage(logoPng, 'PNG', margin + 1, 14, 12, 12, undefined, 'FAST');
      textStartX = margin + 18;
    } catch {
      textStartX = margin;
    }
  }

  // Left: Shop identity
  doc.setTextColor(3, 7, 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(shop.shopName, textStartX, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(82, 82, 91);
  let leftY = 22.5;
  if (shop.address) {
    const addrLines = doc.splitTextToSize(shop.address, 58) as string[];
    doc.text(addrLines, textStartX, leftY);
    leftY += addrLines.length * 3.4;
  }
  const contactLine = [shop.phone, shop.email].filter(Boolean).join(' • ');
  if (contactLine) {
    const contactLines = doc.splitTextToSize(contactLine, 58) as string[];
    doc.text(contactLines, textStartX, leftY);
    leftY += contactLines.length * 3.4;
  }
  if (shop.gstin) {
    doc.setTextColor(113, 113, 122);
    doc.text(`GSTIN: ${shop.gstin}`, textStartX, leftY);
    leftY += 3.5;
  }

  // Right: Invoice metadata
  const isTaxInvoice = Boolean(shop.gstin || sale.taxPaise > 0);
  const isCompleted = sale.status === SaleStatus.COMPLETED;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(113, 113, 122);
  doc.text(isTaxInvoice ? 'TAX INVOICE' : 'INVOICE', rightX, 15.5, { align: 'right' });

  doc.setFontSize(10);
  doc.setTextColor(3, 7, 18);
  doc.text(sale.invoiceNumber, rightX, 20.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(113, 113, 122);
  doc.text(dateLabel, rightX, 24.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  if (isCompleted) {
    doc.setTextColor(4, 120, 87);
    doc.text('COMPLETED', rightX, 29, { align: 'right' });
  } else {
    doc.setTextColor(185, 28, 28);
    doc.text('CANCELLED', rightX, 29, { align: 'right' });
  }

  // Divider below header
  let y = Math.max(leftY, 31) + 3;
  doc.setDrawColor(232, 232, 232);
  doc.setLineWidth(0.3);
  doc.line(margin, y, rightX, y);
  y += 5.5;

  // Two-column metadata strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(113, 113, 122);
  doc.text('BILLED TO', margin, y);
  doc.text('SERVED BY', rightX, y, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(3, 7, 18);
  doc.text(sale.customerSnapshot?.name ?? 'Walk-in Customer', margin, y + 4.2);
  doc.text(sale.employeeSnapshot.name, rightX, y + 4.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  if (sale.customerSnapshot?.phone) {
    doc.text(sale.customerSnapshot.phone, margin, y + 8);
  }
  doc.text(formatSaleType(sale.saleType), rightX, y + 8, { align: 'right' });

  y += 12.5;
  doc.setDrawColor(232, 232, 232);
  doc.line(margin, y, rightX, y);

  // Minimalist pure-white autoTable (explicit top/bottom margins for multi-page tables)
  autoTable(doc, {
    startY: y + 4,
    theme: 'plain',
    head: [['DESCRIPTION', 'QTY', 'RATE', 'DISC', 'AMOUNT']],
    body: sale.items.map((item) => [
      item.sku ? `${item.name}\n${item.itemType} • ${item.sku}` : `${item.name}\n${item.itemType}`,
      String(item.quantity),
      pdfMoney(item.unitPricePaise),
      item.discountPaise > 0 ? `- ${pdfMoney(item.discountPaise)}` : '-',
      pdfMoney(item.lineTotalPaise),
    ]),
    styles: {
      fontSize: 7.8,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2, right: 2 },
      textColor: [3, 7, 18],
      lineColor: [240, 240, 240],
      lineWidth: { bottom: 0.25 },
      valign: 'top',
    },
    headStyles: {
      fillColor: [250, 250, 250],
      textColor: [113, 113, 122],
      fontSize: 6.5,
      fontStyle: 'bold',
      lineColor: [220, 220, 220],
      lineWidth: { bottom: 0.4 },
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: margin, right: margin, top: 14, bottom: 16 },
  });

  const lastTableY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const labelX = 82;
  const showDiscountRow = sale.discountPaise > 0;
  const showTaxRow = sale.taxPaise > 0 || Boolean(shop.gstin);

  // Exact vertical footprint for the right-side Totals block
  const totalsRowCount = 1 + (showDiscountRow ? 1 : 0) + (showTaxRow ? 1 : 0);
  const totalsHeight = totalsRowCount * 4.8 + 4 + 4;

  // Ensure the Totals block (and Payment header) start cleanly on a page with enough room
  const summaryStartY = ensurePageSpace(
    doc,
    lastTableY + 6,
    Math.max(totalsHeight, 16),
    topMargin,
    bottomMargin,
  );
  const summaryStartPage = doc.getNumberOfPages();

  // Right: Totals breakdown (stays intact on summaryStartPage)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(82, 82, 91);

  let totY = summaryStartY;
  doc.text('Subtotal', labelX, totY);
  doc.text(pdfMoney(sale.subtotalPaise), rightX, totY, { align: 'right' });
  totY += 4.8;

  if (showDiscountRow) {
    doc.text('Discount', labelX, totY);
    doc.text(`- ${pdfMoney(sale.discountPaise)}`, rightX, totY, { align: 'right' });
    totY += 4.8;
  }

  if (showTaxRow) {
    doc.text(shop.taxLabel ?? 'Tax', labelX, totY);
    doc.text(pdfMoney(sale.taxPaise), rightX, totY, { align: 'right' });
    totY += 4.8;
  }

  doc.setDrawColor(212, 212, 216);
  doc.setLineWidth(0.35);
  doc.line(labelX, totY - 1, rightX, totY - 1);
  totY += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(3, 7, 18);
  doc.text('Total Amount', labelX, totY);
  doc.text(pdfMoney(sale.grandTotalPaise), rightX, totY, { align: 'right' });

  // Left: Payment Ledger (flows safely onto subsequent pages if many entries exist)
  let payY = summaryStartY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(113, 113, 122);
  doc.text('PAYMENT', margin, payY);
  payY += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(82, 82, 91);

  const ledgerLines =
    payments && payments.length > 0
      ? payments.map(
          (p) =>
            `${p.type === 'REFUND' ? 'Refund' : 'Payment'} • ${PAYMENT_METHOD_LABELS[p.method]}${
              p.reference ? ` (${p.reference})` : ''
            }: ${p.type === 'REFUND' ? '- ' : ''}${pdfMoney(p.amountPaise)}`,
        )
      : sale.paymentSummary.map(
          (p) => `${PAYMENT_METHOD_LABELS[p.method]}: ${pdfMoney(p.amountPaise)}`,
        );

  for (const rawLine of ledgerLines) {
    const wrapped = doc.splitTextToSize(rawLine, 62) as string[];
    const entryHeight = wrapped.length * 3.8;
    if (payY + entryHeight > pageHeight - bottomMargin) {
      doc.addPage();
      payY = topMargin;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(113, 113, 122);
      doc.text('PAYMENT (CONT.)', margin, payY);
      payY += 4.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(82, 82, 91);
    }
    doc.text(wrapped, margin, payY);
    payY += entryHeight;
  }

  // Position footer below whichever column ended lowest on the final page
  const afterSummaryY =
    doc.getNumberOfPages() > summaryStartPage ? payY : Math.max(totY, payY);
  doc.setPage(doc.getNumberOfPages());

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const footerLines = shop.footerMessage
    ? (doc.splitTextToSize(shop.footerMessage, pageWidth - margin * 2) as string[])
    : [];
  const footerTextHeight = footerLines.length > 0 ? footerLines.length * 3.6 + 1.5 : 0;
  const footerHeight = 4 + footerTextHeight + 4;

  const footerTopY = ensurePageSpace(doc, afterSummaryY + 8, footerHeight, topMargin, bottomMargin);
  doc.setDrawColor(236, 236, 236);
  doc.setLineWidth(0.25);
  doc.line(margin, footerTopY, rightX, footerTopY);

  let footY = footerTopY + 4.5;
  if (footerLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text(footerLines, pageWidth / 2, footY, { align: 'center' });
    footY += footerLines.length * 3.6 + 1.5;
  }
  doc.setFontSize(6.8);
  doc.setTextColor(161, 161, 170);
  doc.text('Computer-generated invoice • Currency: INR (Rs.)', pageWidth / 2, footY, {
    align: 'center',
  });

  // Add subtle page numbering when the invoice spans multiple pages
  const totalPages = doc.getNumberOfPages();
  if (totalPages > 1) {
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      doc.setPage(pageNum);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(161, 161, 170);
      doc.text(`Page ${pageNum} of ${totalPages}`, rightX, pageHeight - 7, { align: 'right' });
    }
  }

  return doc;
}

export async function downloadReceiptPdf(
  shop: ReceiptShopInfo,
  sale: SaleRecord,
  dateLabel: string,
  payments?: PaymentRecord[],
): Promise<void> {
  const doc = await buildReceiptPdf(shop, sale, dateLabel, payments);
  doc.save(`${sale.invoiceNumber}.pdf`);
}

export function exportReportTablePdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  filename: string,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 14, 16);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(113, 113, 122);
  doc.text(subtitle, 14, 22);
  doc.setTextColor(0, 0, 0);

  autoTable(doc, {
    startY: 28,
    head: [headers],
    body: rows.map((r) => r.map((cell) => String(cell).replace('₹', 'Rs. '))),
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [24, 24, 27] },
  });

  doc.save(filename);
}
