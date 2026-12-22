import { TaxPricingMode } from '../constants/domain';

/**
 * Convert a rupee amount (e.g. 249.50) to integer paise (24950).
 * Throws if input is not finite or negative when disallowNegative is true.
 */
export function rupeesToPaise(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error('Monetary amount must be a finite number');
  }
  return Math.round((amount + Number.EPSILON) * 100);
}

/**
 * Convert integer paise (e.g. 24950) to rupees (249.5).
 */
export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise)) {
    return 0;
  }
  return Math.round(paise) / 100;
}

/**
 * Format integer paise as Indian Rupee currency string (e.g. "₹1,250.00").
 */
export function formatINR(paise: number, options?: { showDecimals?: boolean }): string {
  const showDecimals = options?.showDecimals ?? true;
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);
}

export interface LineCalculationInput {
  unitPricePaise: number;
  quantity: number;
  discountPaise: number;
  taxable: boolean;
  taxRatePercent: number;
  taxMode: TaxPricingMode;
}

export interface LineCalculationResult {
  lineGrossPaise: number;
  discountPaise: number;
  lineSubtotalPaise: number; // taxable base (before tax)
  taxPaise: number;
  lineTotalPaise: number; // final payable amount for line
}

/**
 * Exact integer-paise line total calculation supporting both tax-inclusive
 * and tax-exclusive pricing modes.
 */
export function calculateLineTotals(input: LineCalculationInput): LineCalculationResult {
  const unitPrice = Math.round(input.unitPricePaise);
  const qty = Math.round(input.quantity);
  const lineGrossPaise = unitPrice * qty;
  const discountPaise = Math.max(0, Math.min(Math.round(input.discountPaise), lineGrossPaise));
  const afterDiscount = lineGrossPaise - discountPaise;

  if (!input.taxable || input.taxRatePercent <= 0) {
    return {
      lineGrossPaise,
      discountPaise,
      lineSubtotalPaise: afterDiscount,
      taxPaise: 0,
      lineTotalPaise: afterDiscount,
    };
  }

  const rate = input.taxRatePercent;

  if (input.taxMode === TaxPricingMode.INCLUSIVE) {
    // base = afterDiscount * 100 / (100 + rate)
    const lineSubtotalPaise = Math.round((afterDiscount * 100) / (100 + rate));
    const taxPaise = afterDiscount - lineSubtotalPaise;
    return {
      lineGrossPaise,
      discountPaise,
      lineSubtotalPaise,
      taxPaise,
      lineTotalPaise: afterDiscount,
    };
  }

  // EXCLUSIVE
  const taxPaise = Math.round((afterDiscount * rate) / 100);
  return {
    lineGrossPaise,
    discountPaise,
    lineSubtotalPaise: afterDiscount,
    taxPaise,
    lineTotalPaise: afterDiscount + taxPaise,
  };
}
