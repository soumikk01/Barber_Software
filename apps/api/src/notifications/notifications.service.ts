import { Injectable } from '@nestjs/common';
import { formatINR, stripPhoneForWhatsApp } from '@barber-pos/shared';

export interface ReceiptSummaryInput {
  shopName: string;
  invoiceNumber: string;
  customerName?: string;
  customerPhone?: string;
  grandTotalPaise: number;
  dateLabel: string;
  itemsSummary: string[];
  footerMessage?: string;
}

export interface ReceiptNotificationProvider {
  buildSharePayload(input: ReceiptSummaryInput): {
    channel: 'whatsapp_link';
    url: string;
    message: string;
  };
}

/**
 * Default zero-cost WhatsApp share link provider.
 * Can be swapped later for a paid WhatsApp Business API provider without
 * changing billing or controller contracts.
 */
@Injectable()
export class WhatsAppLinkProvider implements ReceiptNotificationProvider {
  buildSharePayload(input: ReceiptSummaryInput) {
    const lines = [
      `*${input.shopName}*`,
      `Invoice: ${input.invoiceNumber}`,
      `Date: ${input.dateLabel}`,
      ...(input.customerName ? [`Customer: ${input.customerName}`] : []),
      '',
      ...input.itemsSummary,
      '',
      `*Total: ${formatINR(input.grandTotalPaise)}*`,
      ...(input.footerMessage ? ['', input.footerMessage] : []),
    ];

    const message = lines.join('\n');
    const cleanPhone = input.customerPhone ? stripPhoneForWhatsApp(input.customerPhone) : '';
    const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
    const url = `${base}?text=${encodeURIComponent(message)}`;

    return {
      channel: 'whatsapp_link' as const,
      url,
      message,
    };
  }
}

@Injectable()
export class NotificationsService {
  constructor(private readonly whatsappProvider: WhatsAppLinkProvider) {}

  buildReceiptShare(input: ReceiptSummaryInput) {
    return this.whatsappProvider.buildSharePayload(input);
  }
}
