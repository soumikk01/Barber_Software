import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CookieConsentBanner } from '@/components/cookie-consent-banner';
import {
  ANALYTICS_COOKIE_NAME,
  CONSENT_COOKIE_NAME,
  clearCookieConsent,
  getCookieConsent,
  openCookiePreferences,
} from '@/lib/cookie-consent';

describe('CookieConsentBanner', () => {
  beforeEach(() => {
    clearCookieConsent();
  });

  it('displays Accept All, Reject Non-Essential, and Customize options when no consent is saved', async () => {
    render(<CookieConsentBanner delayMs={0} />);

    expect(await screen.findByRole('dialog', { name: /cookie preferences/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /accept all/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reject all/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /customize/i })).toBeInTheDocument();
  });

  it('persists accepted consent and sets analytics cookie on Accept All', async () => {
    render(<CookieConsentBanner delayMs={0} />);

    await userEvent.click(await screen.findByRole('button', { name: /accept all/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).not.toBeInTheDocument();
    });

    const saved = getCookieConsent();
    expect(saved?.decision).toBe('accepted');
    expect(saved?.preferences).toBe(true);
    expect(saved?.analytics).toBe(true);
    expect(document.cookie).toContain(`${CONSENT_COOKIE_NAME}=`);
    expect(document.cookie).toContain(`${ANALYTICS_COOKIE_NAME}=`);
  });

  it('persists rejected consent and clears analytics cookie on Reject Non-Essential', async () => {
    document.cookie = `${ANALYTICS_COOKIE_NAME}=old-id; path=/`;
    render(<CookieConsentBanner delayMs={0} />);

    await userEvent.click(await screen.findByRole('button', { name: /reject all/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).not.toBeInTheDocument();
    });

    const saved = getCookieConsent();
    expect(saved?.decision).toBe('rejected');
    expect(saved?.preferences).toBe(false);
    expect(saved?.analytics).toBe(false);
    expect(document.cookie).toContain(`${CONSENT_COOKIE_NAME}=`);
    expect(document.cookie).not.toContain(`${ANALYTICS_COOKIE_NAME}=`);
  });

  it('saves custom preferences and reloads them when reopened', async () => {
    render(<CookieConsentBanner delayMs={0} />);

    await userEvent.click(await screen.findByRole('button', { name: /customize/i }));
    const analyticsSwitch = await screen.findByRole('switch', {
      name: /toggle analytics and tracking cookies/i,
    });
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(analyticsSwitch);
    expect(analyticsSwitch).toHaveAttribute('aria-checked', 'false');

    await userEvent.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /cookie preferences/i })).not.toBeInTheDocument();
    });

    const saved = getCookieConsent();
    expect(saved?.decision).toBe('custom');
    expect(saved?.preferences).toBe(true);
    expect(saved?.analytics).toBe(false);
    expect(document.cookie).not.toContain(`${ANALYTICS_COOKIE_NAME}=`);

    // Reopen via footer/profile trigger event and verify saved switches persist
    openCookiePreferences();
    const reopenedAnalytics = await screen.findByRole('switch', {
      name: /toggle analytics and tracking cookies/i,
    });
    const reopenedPrefs = screen.getByRole('switch', { name: /toggle preferences cookies/i });
    expect(reopenedPrefs).toHaveAttribute('aria-checked', 'true');
    expect(reopenedAnalytics).toHaveAttribute('aria-checked', 'false');
  });
});
