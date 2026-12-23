export type CookieConsentDecision = 'accepted' | 'rejected' | 'custom';

export interface CookieConsentState {
  version: 1;
  decision: CookieConsentDecision;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  updatedAt: string;
}

export const CONSENT_COOKIE_NAME = 'tensil_cookie_consent';
export const ANALYTICS_COOKIE_NAME = 'tensil_analytics_id';
export const CONSENT_STORAGE_KEY = 'tensil_cookie_consent_v1';
export const CONSENT_CHANGE_EVENT = 'tensil:cookie-consent-change';
export const OPEN_COOKIE_SETTINGS_EVENT = 'tensil:open-cookie-settings';

const SIX_MONTHS_SECONDS = 60 * 60 * 24 * 180;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

function writeCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === 'undefined') return;
  const secureFlag =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(
    value,
  )}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secureFlag}`;
}

function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; SameSite=Lax`;
}

function generateAnonymousId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isValidConsentState(value: unknown): value is CookieConsentState {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === 1 &&
    (v.decision === 'accepted' || v.decision === 'rejected' || v.decision === 'custom') &&
    v.necessary === true &&
    typeof v.preferences === 'boolean' &&
    typeof v.analytics === 'boolean' &&
    typeof v.updatedAt === 'string'
  );
}

export function getCookieConsent(): CookieConsentState | null {
  if (typeof window === 'undefined') return null;

  try {
    const stored = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as unknown;
      if (isValidConsentState(parsed)) return parsed;
    }
  } catch {
    // Fallback to cookie parsing if localStorage is unavailable or malformed
  }

  try {
    const rawCookie = readCookie(CONSENT_COOKIE_NAME);
    if (rawCookie) {
      const parsed = JSON.parse(rawCookie) as unknown;
      if (isValidConsentState(parsed)) return parsed;
    }
  } catch {
    // Ignore malformed cookie values
  }

  return null;
}

export function saveCookieConsent(input: {
  decision: CookieConsentDecision;
  preferences: boolean;
  analytics: boolean;
}): CookieConsentState {
  const state: CookieConsentState = {
    version: 1,
    decision: input.decision,
    necessary: true,
    preferences: input.preferences,
    analytics: input.analytics,
    updatedAt: new Date().toISOString(),
  };

  const serialized = JSON.stringify(state);
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, serialized);
  } catch {
    // Continue persisting via document.cookie even if storage is blocked
  }

  writeCookie(CONSENT_COOKIE_NAME, serialized, SIX_MONTHS_SECONDS);

  if (state.analytics) {
    if (!readCookie(ANALYTICS_COOKIE_NAME)) {
      writeCookie(ANALYTICS_COOKIE_NAME, generateAnonymousId(), SIX_MONTHS_SECONDS);
    }
  } else {
    deleteCookie(ANALYTICS_COOKIE_NAME);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<CookieConsentState>(CONSENT_CHANGE_EVENT, { detail: state }));
  }

  return state;
}

export function clearCookieConsent(): void {
  try {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  deleteCookie(CONSENT_COOKIE_NAME);
  deleteCookie(ANALYTICS_COOKIE_NAME);
}

export function openCookiePreferences(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
}
