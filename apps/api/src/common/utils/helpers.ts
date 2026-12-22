/**
 * Helper to escape special regex characters before constructing MongoDB $regex filters.
 */
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Helper to convert optional blank strings to undefined so sparse unique indexes never collide.
 */
export function normalizeOptionalString(value?: string | null): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Generates a URL-safe lowercase slug from a category name.
 */
export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Escapes a single CSV cell safely (guards against formula injection as well).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

/**
 * Parses a duration string like "15m", "7d", "24h" into milliseconds.
 */
export function parseDurationToMs(input: string, fallbackMs: number): number {
  const match = /^(\d+)(s|m|h|d)$/i.exec(input.trim());
  if (!match) {
    return fallbackMs;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

export function toId(doc: unknown): string {
  if (!doc) return '';
  if (typeof doc === 'string') return doc;
  const obj = doc as { _id?: { toString(): string }; id?: string; toString?(): string };
  if (obj.id) return String(obj.id);
  if (obj._id) return obj._id.toString();
  return obj.toString ? obj.toString() : '';
}
