import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  getCookieConsent,
  OPEN_COOKIE_SETTINGS_EVENT,
  saveCookieConsent,
} from '@/lib/cookie-consent';
import { EASE_OUT } from '@/lib/ease';
import { cn } from '@/lib/utils';

interface CookieConsentBannerProps {
  delayMs?: number;
}

export function CookieConsentBanner({ delayMs = 1200 }: CookieConsentBannerProps) {
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [hasSavedConsent, setHasSavedConsent] = useState(false);
  const [preferencesEnabled, setPreferencesEnabled] = useState(true);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);

  useEffect(() => {
    const existing = getCookieConsent();
    if (existing) {
      setHasSavedConsent(true);
      setPreferencesEnabled(existing.preferences);
      setAnalyticsEnabled(existing.analytics);
      return;
    }

    if (delayMs <= 0) {
      setOpen(true);
      return;
    }

    const timer = window.setTimeout(() => {
      if (!getCookieConsent()) {
        setOpen(true);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [delayMs]);

  useEffect(() => {
    const handleOpenSettings = () => {
      const existing = getCookieConsent();
      if (existing) {
        setHasSavedConsent(true);
        setPreferencesEnabled(existing.preferences);
        setAnalyticsEnabled(existing.analytics);
      } else {
        setPreferencesEnabled(true);
        setAnalyticsEnabled(true);
      }
      setCustomizeOpen(true);
      setOpen(true);
    };

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
  }, []);

  const handleAcceptAll = () => {
    saveCookieConsent({ decision: 'accepted', preferences: true, analytics: true });
    setHasSavedConsent(true);
    setPreferencesEnabled(true);
    setAnalyticsEnabled(true);
    setCustomizeOpen(false);
    setOpen(false);
  };

  const handleReject = () => {
    saveCookieConsent({ decision: 'rejected', preferences: false, analytics: false });
    setHasSavedConsent(true);
    setPreferencesEnabled(false);
    setAnalyticsEnabled(false);
    setCustomizeOpen(false);
    setOpen(false);
  };

  const handleSaveCustom = () => {
    saveCookieConsent({
      decision: 'custom',
      preferences: preferencesEnabled,
      analytics: analyticsEnabled,
    });
    setHasSavedConsent(true);
    setCustomizeOpen(false);
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          role="dialog"
          aria-modal="false"
          aria-label="Cookie preferences"
          initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: 14, scale: 0.97 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.24, ease: EASE_OUT }}
          className="no-print fixed bottom-4 left-4 right-4 z-[90] overflow-hidden rounded-2xl border border-white/85 bg-white/80 p-4 text-[#030712] ring-1 ring-[#030712]/[0.08] backdrop-blur-xl backdrop-saturate-150 shadow-[0_22px_50px_-14px_rgba(3,7,18,0.28),0_6px_16px_-4px_rgba(3,7,18,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] sm:left-auto sm:w-[410px]"
        >
          {/* Specular top glass highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/70 to-transparent"
          />

          <div className="relative z-10">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#e5e5e5]/80 bg-white/90 text-[#030712] shadow-sm">
                  <Cookie className="h-4 w-4 text-amber-600" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold tracking-[-0.015em] text-[#030712]">
                    Cookie preferences
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#4a4d54]">
                    We use essential cookies to keep you signed in securely. Choose whether to
                    allow optional preference and analytics cookies.
                  </p>
                </div>
              </div>
              {hasSavedConsent && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close cookie preferences"
                  className="rounded-lg p-1 text-[#71717a] transition-colors hover:bg-[#030712]/[0.06] hover:text-[#030712]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {customizeOpen && (
                <motion.div
                  key="cookie-categories"
                  initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
                  transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  <div className="mt-3.5 space-y-2 rounded-xl border border-[#030712]/[0.07] bg-white/65 p-3">
                    {/* Essential (Always on) */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[#030712]">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Essential Session Cookies</span>
                        </div>
                        <p className="text-[11px] text-[#71717a]">
                          Required for authentication and security.
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Always on
                      </span>
                    </div>

                    <div className="h-px bg-[#030712]/[0.06]" />

                    {/* Preferences */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#030712]">
                          Preferences Cookies
                        </div>
                        <p className="text-[11px] text-[#71717a]">
                          Remember display and workspace preferences.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={preferencesEnabled}
                        aria-label="Toggle preferences cookies"
                        onClick={() => setPreferencesEnabled((prev) => !prev)}
                        className={cn(
                          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a3a3a3]',
                          preferencesEnabled ? 'bg-[#030712]' : 'bg-zinc-300',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform',
                            preferencesEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]',
                          )}
                        />
                      </button>
                    </div>

                    <div className="h-px bg-[#030712]/[0.06]" />

                    {/* Analytics */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#030712]">
                          Analytics &amp; Tracking
                        </div>
                        <p className="text-[11px] text-[#71717a]">
                          Anonymous usage metrics to improve speed and UX.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={analyticsEnabled}
                        aria-label="Toggle analytics and tracking cookies"
                        onClick={() => setAnalyticsEnabled((prev) => !prev)}
                        className={cn(
                          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a3a3a3]',
                          analyticsEnabled ? 'bg-[#030712]' : 'bg-zinc-300',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform',
                            analyticsEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]',
                          )}
                        />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {customizeOpen ? (
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="inline-flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-lg bg-[#030712] px-3 text-xs font-medium text-[#f9fafb] shadow-sm transition-colors hover:bg-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ca3af]"
                >
                  Save Preferences
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="inline-flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-lg bg-[#030712] px-3 text-xs font-medium text-[#f9fafb] shadow-sm transition-colors hover:bg-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ca3af]"
                >
                  Accept All
                </button>
              )}

              <button
                type="button"
                onClick={handleReject}
                className="inline-flex h-9 flex-1 items-center justify-center whitespace-nowrap rounded-lg border border-[#d6d3d1]/90 bg-white/90 px-3 text-xs font-medium text-[#030712] shadow-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ca3af]"
              >
                Reject All
              </button>

              <button
                type="button"
                aria-expanded={customizeOpen}
                onClick={() => setCustomizeOpen((prev) => !prev)}
                className="inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-[#4a4d54] transition-colors hover:bg-[#030712]/[0.06] hover:text-[#030712] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ca3af]"
              >
                <SlidersHorizontal className="h-3 w-3" />
                <span>{customizeOpen ? 'Hide' : 'Customize'}</span>
              </button>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
