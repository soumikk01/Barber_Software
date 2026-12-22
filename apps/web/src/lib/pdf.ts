import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SaleRecord } from '@barber-pos/shared';
import { formatINR } from './utils';

interface ReceiptShopInfo {
  shopName: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  taxLabel?: string;
  footerMessage?: string;
}

export function downloadReceiptPdf(shop: ReceiptShopInfo, sale: SaleRecord, dateLabel: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });

  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(shop.shopName, 14, 16);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  let y = 21;
  if (shop.address) {
    doc.text(shop.address, 14, y);
    y += 4;
  }
  if (shop.phone) {
    doc.text(`Phone: ${shop.phone}`, 14, y);
    y += 4;
  }
  if (shop.gstin) {
    doc.text(`GSTIN: ${shop.gstin}`, 14, y);
    y += 4;
  }

  y += 2;
  doc.setDrawColor(220);
  doc.line(14, y, 134, y);
  y += 6;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice: ${sale.invoiceNumber}`, 14, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${dateLabel}`, 14, y + 5);
  doc.text(`Customer: ${sale.customerSnapshot?.name ?? 'Walk-in'}`, 14, y + 10);
  doc.text(`Served by: ${sale.employeeSnapshot.name}`, 14, y + 15);
  if (sale.status === 'CANCELLED') {
    doc.setTextColor(185, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.text('CANCELLED', 110, y);
    doc.setTextColor(0, 0, 0);
  }

  autoTable(doc, {
    startY: y + 20,
    head: [['Item', 'Qty', 'Rate', 'Disc', 'Amount']],
    body: sale.items.map((item) => [
      item.name,
      String(item.quantity),
      formatINR(item.unitPricePaise).replace('₹', 'Rs. '),
      item.discountPaise ? formatINR(item.discountPaise).replace('₹', 'Rs. ') : '-',
      formatINR(item.lineTotalPaise).replace('₹', 'Rs. '),
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [24, 24, 27] },
    margin: { left: 14, right: 14 },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  doc.setFontSize(9);
  doc.text(`Subtotal:`, 80, finalY);
  doc.text(formatINR(sale.subtotalPaise).replace('₹', 'Rs. '), 134, finalY, { align: 'right' });

  doc.text(`Discount:`, 80, finalY + 5);
  doc.text(`- ${formatINR(sale.discountPaise).replace('₹', 'Rs. ')}`, 134, finalY + 5, {
    align: 'right',
  });

  doc.text(`${shop.taxLabel ?? 'Tax'}:`, 80, finalY + 10);
  doc.text(formatINR(sale.taxPaise).replace('₹', 'Rs. '), 134, finalY + 10, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Grand Total:`, 80, finalY + 17);
  doc.text(formatINR(sale.grandTotalPaise).replace('₹', 'Rs. '), 134, finalY + 17, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Payment: ${sale.paymentSummary.map((p) => `${p.method} ${formatINR(p.amountPaise).replace('₹', 'Rs. ')}`).join(', ')}`,
    14,
    finalY + 26,
  );

  if (shop.footerMessage) {
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(shop.footerMessage, 74, finalY + 35, { align: 'center' });
  }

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
