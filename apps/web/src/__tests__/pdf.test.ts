import { describe, expect, it } from 'vitest';
import type { jsPDF } from 'jspdf';
import {
  PaymentMethod,
  PaymentType,
  RecordPaymentStatus,
  SaleItemType,
  SalePaymentMethod,
  SalePaymentStatus,
  SaleStatus,
  SaleType,
  TaxPricingMode,
  type PaymentRecord,
  type SaleRecord,
} from '@barber-pos/shared';
import { buildReceiptPdf, type ReceiptShopInfo } from '@/lib/pdf';

const baseShop: ReceiptShopInfo = {
  shopName: 'Hairmo Studio',
  address: '42 MG Road, Indiranagar, Bengaluru 560038',
  phone: '+91 98765 43210',
  email: 'hello@hairmo.in',
  gstin: '29ABCDE1234F1Z5',
  taxLabel: 'GST',
  footerMessage: 'Thank you for visiting Hairmo Studio! We look forward to seeing you again soon.',
};

function makeItems(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    itemType: idx % 2 === 0 ? SaleItemType.SERVICE : SaleItemType.PRODUCT,
    itemId: `item-${idx + 1}`,
    name: `Grooming Item #${idx + 1}`,
    sku: `SKU-${idx + 1}`,
    quantity: 1,
    unitPricePaise: 25000,
    costPricePaise: 10000,
    discountPaise: idx % 3 === 0 ? 1000 : 0,
    taxRatePercent: 18,
    taxMode: TaxPricingMode.INCLUSIVE,
    taxPaise: 3600,
    lineSubtotalPaise: 25000,
    lineTotalPaise: idx % 3 === 0 ? 24000 : 25000,
  }));
}

function makeSale(itemCount: number): SaleRecord {
  const items = makeItems(itemCount);
  const subtotalPaise = items.reduce((s, i) => s + i.lineSubtotalPaise, 0);
  const discountPaise = items.reduce((s, i) => s + i.discountPaise, 0);
  const taxPaise = items.reduce((s, i) => s + i.taxPaise, 0);
  const grandTotalPaise = items.reduce((s, i) => s + i.lineTotalPaise, 0);

  return {
    id: 'sale-test',
    invoiceNumber: 'INV-2026-27-00042',
    saleType: SaleType.MIXED,
    customerSnapshot: { name: 'Arjun Verma', phone: '+919876543210' },
    employeeId: 'emp-1',
    employeeSnapshot: { name: 'Soumik Biswas' },
    items,
    subtotalPaise,
    discountPaise,
    taxPaise,
    grandTotalPaise,
    paidPaise: grandTotalPaise,
    paymentSummary: [{ method: PaymentMethod.UPI, amountPaise: grandTotalPaise }],
    primaryPaymentMethod: SalePaymentMethod.UPI,
    paymentStatus: SalePaymentStatus.PAID,
    status: SaleStatus.COMPLETED,
    createdAt: '2026-12-23T06:00:00.000Z',
    updatedAt: '2026-12-23T06:00:00.000Z',
  };
}

function makePayments(count: number): PaymentRecord[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `pay-${idx + 1}`,
    saleId: 'sale-test',
    invoiceNumber: 'INV-2026-27-00042',
    type: idx === count - 1 ? PaymentType.REFUND : PaymentType.PAYMENT,
    method: idx % 2 === 0 ? PaymentMethod.UPI : PaymentMethod.CASH,
    amountPaise: 5000,
    reference: `REF-${1000 + idx}`,
    status: RecordPaymentStatus.COMPLETED,
    receivedBy: 'emp-1',
    receivedByName: 'Soumik Biswas',
    createdAt: '2026-12-23T06:00:00.000Z',
  }));
}

function extractPdfTexts(doc: jsPDF): Array<{ page: number; text: string; yMm: number }> {
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  const results: Array<{ page: number; text: string; yMm: number }> = [];
  const internal = doc.internal as unknown as { pages: Array<string[] | undefined> };

  for (let page = 1; page <= totalPages; page += 1) {
    const rawLines = (internal.pages[page] ?? []).join('\n').split('\n');
    let currentYpt = 0;
    let leadingPt = 0;

    for (const line of rawLines) {
      const trimmed = line.trim();
      if (trimmed === 'BT' || trimmed.startsWith('BT ') || trimmed === 'ET') {
        currentYpt = 0;
      }

      const tlMatch = /([-\d.]+)\s+TL\b/.exec(trimmed);
      if (tlMatch) leadingPt = Number(tlMatch[1]);

      const tdMatch = /([-\d.]+)\s+([-\d.]+)\s+Td\b/.exec(trimmed);
      if (tdMatch) {
        currentYpt += Number(tdMatch[2]);
      } else if (trimmed === 'T*') {
        currentYpt -= leadingPt;
      }

      const tjMatch = /\((.*)\)\s+Tj\b/.exec(trimmed);
      if (tjMatch) {
        const yMm = pageHeight - (currentYpt * 25.4) / 72;
        results.push({
          page,
          text: tjMatch[1].replace(/\\\(/g, '(').replace(/\\\)/g, ')'),
          yMm,
        });
      }
    }
  }

  return results;
}

describe('buildReceiptPdf pagination', () => {
  it('keeps a compact 1-item invoice on a single A5 page', async () => {
    const doc = await buildReceiptPdf(baseShop, makeSale(1), '23 Dec 2026, 11:30 am');
    expect(doc.getNumberOfPages()).toBe(1);
    const texts = extractPdfTexts(doc);
    expect(texts.some((t) => t.text.includes('Total Amount'))).toBe(true);
    expect(texts.some((t) => t.text.includes('Page 1 of'))).toBe(false);
  });

  it('moves totals and footer cleanly to page 2 when items fill page 1 without clipping', async () => {
    const doc = await buildReceiptPdf(baseShop, makeSale(12), '23 Dec 2026, 11:30 am');
    const pageHeight = doc.internal.pageSize.getHeight(); // 210mm on A5
    const texts = extractPdfTexts(doc);

    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect(texts.some((t) => t.text.includes('Total Amount'))).toBe(true);

    const bodyTexts = texts.filter((entry) => !/^Page \d+ of \d+$/.test(entry.text));
    for (const entry of bodyTexts) {
      expect(entry.yMm).toBeLessThanOrEqual(pageHeight - 10);
      expect(entry.yMm).toBeGreaterThanOrEqual(0);
    }
  });

  it('paginates long invoices with 25 items, 12 payment entries, and multi-line footer cleanly', async () => {
    const longFooter =
      'Thank you for choosing Hairmo Studio! All retail products can be exchanged unopened within 7 days with a valid invoice. Follow us for seasonal grooming packages and offers.';

    const doc = await buildReceiptPdf(
      { ...baseShop, footerMessage: longFooter },
      makeSale(25),
      '23 Dec 2026, 11:30 am',
      makePayments(12),
    );
    const pageHeight = doc.internal.pageSize.getHeight();
    const totalPages = doc.getNumberOfPages();
    const texts = extractPdfTexts(doc);

    expect(totalPages).toBeGreaterThanOrEqual(2);
    expect(texts.some((t) => t.text === `Page 1 of ${totalPages}`)).toBe(true);
    expect(texts.some((t) => t.text === `Page ${totalPages} of ${totalPages}`)).toBe(true);
    expect(texts.some((t) => t.text.includes('Total Amount'))).toBe(true);
    expect(texts.some((t) => t.text.includes('REF-1011'))).toBe(true);

    const bodyTexts = texts.filter((entry) => !/^Page \d+ of \d+$/.test(entry.text));
    for (const entry of bodyTexts) {
      expect(entry.yMm).toBeLessThanOrEqual(pageHeight - 10);
      expect(entry.yMm).toBeGreaterThanOrEqual(0);
    }
  });
});
