import type { PaymentRecord, SaleRecord } from '@barber-pos/shared';
import { createReceiptPdfBlob, downloadReceiptPdf, type ReceiptShopInfo } from './pdf';

export type ShareOutcome = 'shared-file' | 'opened-whatsapp' | 'downloaded' | 'cancelled';

/**
 * Manual receipt sharing workflow:
 * 1) Tries Web Share API with the PDF file when supported on mobile browsers.
 * 2) Falls back to opening the prefilled WhatsApp link (employee confirms send).
 * 3) Falls back to downloading the PDF receipt.
 */
export async function shareReceipt(params: {
  shop: ReceiptShopInfo;
  sale: SaleRecord;
  dateLabel: string;
  payments?: PaymentRecord[];
  whatsappUrl: string;
  whatsappMessage: string;
}): Promise<ShareOutcome> {
  const { shop, sale, dateLabel, payments, whatsappUrl, whatsappMessage } = params;
  const filename = `${sale.invoiceNumber}.pdf`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const blob = await createReceiptPdfBlob(shop, sale, dateLabel, payments);
      const file = new File([blob], filename, { type: 'application/pdf' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: `Invoice ${sale.invoiceNumber}`,
          text: whatsappMessage,
        });
        return 'shared-file';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to WhatsApp link fallback
    }
  }

  if (whatsappUrl && typeof window !== 'undefined') {
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    return 'opened-whatsapp';
  }

  await downloadReceiptPdf(shop, sale, dateLabel, payments);
  return 'downloaded';
}
