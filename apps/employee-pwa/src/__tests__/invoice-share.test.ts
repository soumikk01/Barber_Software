import { describe, expect, it, vi } from 'vitest';
import {
  PaymentMethod,
  SaleItemType,
  SalePaymentMethod,
  SalePaymentStatus,
  SaleStatus,
  SaleType,
  TaxPricingMode,
  type SaleRecord,
} from '@barber-pos/shared';
import { buildReceiptPdf } from '@/lib/pdf';
import { shareReceipt } from '@/lib/share';

const sampleSale: SaleRecord = {
  id: 'sale-1',
  invoiceNumber: 'INV-2026-27-00009',
  saleType: SaleType.SERVICE,
  employeeId: 'emp-1',
  employeeSnapshot: { name: 'Rohan' },
  items: [
    {
      itemType: SaleItemType.SERVICE,
      itemId: 'svc-1',
      name: 'Classic Haircut',
      quantity: 1,
      unitPricePaise: 25000,
      costPricePaise: 0,
      discountPaise: 0,
      taxRatePercent: 0,
      taxMode: TaxPricingMode.INCLUSIVE,
      taxPaise: 0,
      lineSubtotalPaise: 25000,
      lineTotalPaise: 25000,
    },
  ],
  subtotalPaise: 25000,
  discountPaise: 0,
  taxPaise: 0,
  grandTotalPaise: 25000,
  paidPaise: 25000,
  paymentSummary: [{ method: PaymentMethod.UPI, amountPaise: 25000 }],
  primaryPaymentMethod: SalePaymentMethod.UPI,
  paymentStatus: SalePaymentStatus.PAID,
  status: SaleStatus.COMPLETED,
  createdAt: '2026-12-23T06:00:00.000Z',
  updatedAt: '2026-12-23T06:00:00.000Z',
};

describe('Receipt PDF & WhatsApp Sharing', () => {
  it('generates a paginated multi-page PDF when an invoice has many items', async () => {
    const longSale: SaleRecord = {
      ...sampleSale,
      items: Array.from({ length: 24 }, (_, idx) => ({
        ...sampleSale.items[0],
        itemId: `svc-${idx + 1}`,
        name: `Service #${idx + 1}`,
      })),
    };
    const doc = await buildReceiptPdf({ shopName: 'Hairmo' }, longSale, '23 Dec 2026');
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
  });

  it('falls back to opening WhatsApp share link when Web Share files API is unavailable', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const outcome = await shareReceipt({
      shop: { shopName: 'Hairmo' },
      sale: sampleSale,
      dateLabel: '23 Dec 2026',
      whatsappUrl: 'https://wa.me/919876543210?text=Hello',
      whatsappMessage: 'Your invoice',
    });

    expect(outcome).toBe('opened-whatsapp');
    expect(openSpy).toHaveBeenCalledWith(
      'https://wa.me/919876543210?text=Hello',
      '_blank',
      'noopener,noreferrer',
    );
    openSpy.mockRestore();
  });
});
