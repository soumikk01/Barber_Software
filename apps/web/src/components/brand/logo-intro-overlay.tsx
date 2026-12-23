import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { TensilLogoSvg } from './tensil-logo';

export function canRunLogoIntro(): boolean {
  if (typeof window === 'undefined' || typeof HTMLElement === 'undefined') return false;
  if (typeof HTMLElement.prototype.animate !== 'function') return false;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  return true;
}

export interface LogoIntroOverlayProps {
  targetSelector: string;
  fallbackSelector?: string;
  mode: 'login' | 'admin';
  subtitle?: string;
  onLandingStart?: () => void;
  onLogoLanded?: () => void;
  onComplete: () => void;
}

function getVisibleRect(selector?: string): DOMRect | null {
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) return rect;
  return null;
}

/**
 * Full-screen Keylight midnight-navy intro stage:
 * 1) Displays the Tensil pOs. logo centered with a warm amber halo.
 * 2) Measures the real logo target on the page and glides straight into place
 *    while fading the backdrop away so the page content cascades in cleanly.
 */
export function LogoIntroOverlay({
  targetSelector,
  fallbackSelector,
  mode,
  subtitle,
  onLandingStart,
  onLogoLanded,
  onComplete,
}: LogoIntroOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);

  const callbacksRef = useRef({ onLandingStart, onLogoLanded, onComplete });
  callbacksRef.current = { onLandingStart, onLogoLanded, onComplete };

  useEffect(() => {
    if (!canRunLogoIntro()) {
      callbacksRef.current.onLandingStart?.();
      callbacksRef.current.onLogoLanded?.();
      callbacksRef.current.onComplete();
      return;
    }

    const root = rootRef.current;
    const backdrop = backdropRef.current;
    const logo = logoRef.current;
    const sub = subtitleRef.current;
    const halo = haloRef.current;
    if (!root || !backdrop || !logo) return;

    let cancelled = false;
    let completed = false;
    let landingStarted = false;
    let logoLanded = false;
    const timers: number[] = [];
    const anims: Animation[] = [];

    const EXPO = 'cubic-bezier(0.16, 1, 0.3, 1)';
    const SOFT = 'cubic-bezier(0.33, 1, 0.68, 1)';

    const fireLandingStart = () => {
      if (cancelled || landingStarted) return;
      landingStarted = true;
      callbacksRef.current.onLandingStart?.();
    };

    const fireLogoLanded = () => {
      if (cancelled || logoLanded) return;
      logoLanded = true;
      callbacksRef.current.onLogoLanded?.();
    };

    const finish = () => {
      if (cancelled || completed) return;
      completed = true;
      fireLandingStart();
      fireLogoLanded();
      callbacksRef.current.onComplete();
    };

    // Failsafe so the user is never trapped on the intro overlay
    timers.push(window.setTimeout(finish, 2200));

    // Phase 1: Centered logo entrance (0ms -> 560ms)
    anims.push(
      logo.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.84)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1.25)' },
        ],
        { duration: 540, easing: EXPO, fill: 'forwards' },
      ),
    );

    if (halo) {
      anims.push(
        halo.animate(
          [
            { opacity: 0, transform: 'scale(0.65)' },
            { opacity: 0.9, transform: 'scale(1.08)' },
          ],
          { duration: 580, easing: SOFT, fill: 'forwards' },
        ),
      );
    }

    if (sub) {
      anims.push(
        sub.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 8px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' },
          ],
          { delay: 140, duration: 400, easing: EXPO, fill: 'both' },
        ),
      );
    }

    // Phase 2: Measure target & glide logo into position (560ms -> 1180ms)
    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;

        // Release pointer events as the backdrop begins revealing the page
        root.style.pointerEvents = 'none';

        const targetRect =
          getVisibleRect(targetSelector) ??
          getVisibleRect(fallbackSelector) ??
          new DOMRect(20, 14, 140, 36);

        const logoRect = logo.getBoundingClientRect();
        const currentCenterX = logoRect.left + logoRect.width / 2;
        const currentCenterY = logoRect.top + logoRect.height / 2;
        const targetCenterX = targetRect.left + targetRect.width / 2;
        const targetCenterY = targetRect.top + targetRect.height / 2;

        const dx = +(targetCenterX - currentCenterX).toFixed(2);
        const dy = +(targetCenterY - currentCenterY).toFixed(2);

        const baseWidth = Math.max(1, logo.offsetWidth);
        const endScale =
          mode === 'login'
            ? +(targetRect.width / baseWidth).toFixed(4)
            : +Math.min(0.48, Math.max(0.32, (targetRect.width * 0.72) / baseWidth)).toFixed(4);

        const flightDuration = 600;

        if (mode === 'login') {
          anims.push(
            logo.animate(
              [
                { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1.25)' },
                { opacity: 1, transform: `translate3d(${dx}px, ${dy}px, 0) scale(${endScale})` },
              ],
              { duration: flightDuration, easing: EXPO, fill: 'forwards' },
            ),
          );
        } else {
          anims.push(
            logo.animate(
              [
                { opacity: 1, offset: 0, transform: 'translate3d(0, 0, 0) scale(1.25)' },
                {
                  opacity: 1,
                  offset: 0.72,
                  transform: `translate3d(${dx * 0.94}px, ${dy * 0.94}px, 0) scale(${
                    endScale + (1.25 - endScale) * 0.1
                  })`,
                },
                {
                  opacity: 0,
                  offset: 1,
                  transform: `translate3d(${dx}px, ${dy}px, 0) scale(${endScale})`,
                },
              ],
              { duration: flightDuration, easing: EXPO, fill: 'forwards' },
            ),
          );
        }

        if (halo) {
          anims.push(
            halo.animate(
              [
                { opacity: 0.9, transform: 'scale(1.08)' },
                { opacity: 0, transform: 'scale(1.4)' },
              ],
              { duration: 360, easing: SOFT, fill: 'forwards' },
            ),
          );
        }

        if (sub) {
          anims.push(
            sub.animate(
              [
                { opacity: 1, transform: 'translate3d(0, 0, 0)' },
                { opacity: 0, transform: 'translate3d(0, -6px, 0)' },
              ],
              { duration: 200, easing: SOFT, fill: 'forwards' },
            ),
          );
        }

        anims.push(
          backdrop.animate(
            [{ opacity: 1 }, { opacity: 0 }],
            { duration: 560, easing: EXPO, fill: 'forwards' },
          ),
        );

        // Kick off page content cascade slightly before logo finishes landing
        timers.push(window.setTimeout(fireLandingStart, 180));
        timers.push(window.setTimeout(fireLogoLanded, 580));
        timers.push(window.setTimeout(finish, 660));
      }, 560),
    );

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      anims.forEach((a) => a.cancel());
    };
  }, [targetSelector, fallbackSelector, mode]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden"
    >
      {/* Keylight midnight-navy backdrop with warm amber & cool indigo radial haze */}
      <div
        ref={backdropRef}
        className="absolute inset-0"
        style={{
          backgroundColor: '#0b0a1f',
          backgroundImage:
            'radial-gradient(ellipse 68% 52% at 62% 28%, rgba(255, 162, 66, 0.22) 0%, rgba(180, 83, 9, 0.08) 46%, transparent 78%), radial-gradient(ellipse 75% 58% at 35% 76%, rgba(59, 79, 216, 0.22) 0%, rgba(70, 120, 255, 0.07) 48%, transparent 80%)',
        }}
      />

      {/* Centered logo stage */}
      <div className="relative z-10 flex flex-col items-center justify-center">
        <div
          ref={haloRef}
          className="pointer-events-none absolute h-40 w-64 rounded-full opacity-0"
          style={{
            background:
              'radial-gradient(closest-side, rgba(255, 193, 93, 0.26), rgba(242, 139, 54, 0.08) 58%, transparent)',
            filter: 'blur(18px)',
          }}
        />
        <div
          ref={logoRef}
          className="relative flex items-end gap-[7px] opacity-0 will-change-transform"
          style={{
            fontFamily:
              "'Google Sans', 'Plus Jakarta Sans', 'Inter', ui-sans-serif, system-ui, sans-serif",
          }}
        >
          <span className="inline-flex h-[44px] items-end">
            <TensilLogoSvg className="block h-full w-auto" />
          </span>
          <span
            className="text-[29px] font-bold leading-none tracking-[-0.035em] text-[#f8faff]"
            style={{ marginBottom: '-2.5px' }}
          >
            pOs<span className="text-[#ffc15d]">.</span>
          </span>
        </div>

        {subtitle ? (
          <div
            ref={subtitleRef}
            className="mt-5 text-[11px] font-medium uppercase tracking-[0.22em] text-white/55 opacity-0"
          >
            {subtitle}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
