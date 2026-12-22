/**
 * Normalizes Indian and international phone numbers to E.164-like format.
 * Examples:
 *  - "98765 43210"      -> "+919876543210"
 *  - "09876543210"      -> "+919876543210"
 *  - "919876543210"     -> "+919876543210"
 *  - "+91-98765-43210"  -> "+919876543210"
 *  - "+1 (415) 5550199" -> "+14155550199"
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (!digits) {
    return '';
  }

  if (hasPlus) {
    return `+${digits}`;
  }

  // Standard 10-digit Indian mobile number
  if (digits.length === 10) {
    return `+91${digits}`;
  }

  // Leading 0 followed by 10-digit Indian number
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }

  // 91 prefix without +
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }

  return `+${digits}`;
}

export function isValidNormalizedPhone(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone);
}

export function stripPhoneForWhatsApp(phone: string): string {
  return normalizePhone(phone).replace(/\D/g, '');
}
