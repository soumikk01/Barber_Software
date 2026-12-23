import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Role } from '@barber-pos/shared';
import { useAuth } from '@/stores/auth-context';
import { openCookiePreferences } from '@/lib/cookie-consent';
import { EASE_OUT } from '@/lib/ease';
import { TensilLogoSvg } from '@/components/brand/tensil-logo';
import {
  canRunLogoIntro,
  LogoIntroOverlay,
} from '@/components/brand/logo-intro-overlay';
import './login-page.css';

const LIQUID_CARD_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction * 28,
    scale: 0.97,
    filter: 'blur(8px)',
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      opacity: { duration: 0.28, ease: EASE_OUT },
      filter: { duration: 0.32, ease: EASE_OUT },
      x: { type: 'spring' as const, stiffness: 300, damping: 28, mass: 0.8 },
      scale: { type: 'spring' as const, stiffness: 300, damping: 28, mass: 0.8 },
    },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction * -22,
    scale: 0.975,
    filter: 'blur(6px)',
    transition: { duration: 0.16, ease: EASE_OUT },
  }),
};

const LIQUID_THUMB_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 24,
  mass: 0.72,
};

const LIQUID_HEIGHT_SPRING = {
  type: 'spring' as const,
  stiffness: 300,
  damping: 30,
  mass: 0.75,
};

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email, phone number, or employee code is required'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z
  .object({
    ownerName: z.string().trim().min(2, 'Owner name must be at least 2 characters'),
    shopName: z.string().trim().min(2, 'Shop name must be at least 2 characters'),
    phone: z.string().trim().min(7, 'Enter a valid phone number'),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, 'Use uppercase, lowercase, and a number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

const TESTIMONIALS = [
  {
    quote:
      '"Inventory alerts and daily billing finally live in one calm place. Closing the shop takes two minutes now."',
    name: 'Arjun Mehta',
    role: 'Owner, Velvet Chair Studio',
    initials: 'AM',
    variant: 'kl-avatar--a',
  },
  {
    quote:
      '"Tracking every haircut, beard trim, and retail serum without messy paper slips saved us hours every week."',
    name: 'Rohan Kulkarni',
    role: 'Founder, Copperline Grooming',
    initials: 'RK',
    variant: 'kl-avatar--b',
  },
  {
    quote:
      '"The revenue heatmap and low-stock view make it effortless to spot peak days and reorder before we run out."',
    name: 'Kabir Nair',
    role: 'Director, Fernhill Barbers',
    initials: 'KN',
    variant: 'kl-avatar--c',
  },
] as const;

export function LoginPage() {
  const { login, registerOwner, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const stageInnerRef = useRef<HTMLDivElement>(null);
  const playedIntroRef = useRef(canRunLogoIntro());
  const [introActive, setIntroActive] = useState(() => playedIntroRef.current);
  const [contentReady, setContentReady] = useState(() => !playedIntroRef.current);
  const [logoVisible, setLogoVisible] = useState(() => !playedIntroRef.current);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [switchDirection, setSwitchDirection] = useState<1 | -1>(1);
  const [hasSwitched, setHasSwitched] = useState(false);
  const [hoveredMode, setHoveredMode] = useState<'login' | 'register' | null>(null);
  const [stageHeight, setStageHeight] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);

  // Measure active form height for fluid liquid height interpolation
  useEffect(() => {
    const el = stageInnerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const next = Math.ceil(el.getBoundingClientRect().height);
      if (next > 0) setStageHeight(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  // Hold page content behind pre-roll class while centered logo splash plays
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (introActive && !contentReady) {
      root.classList.add('kl-entering');
    }
  }, [introActive, contentReady]);

  // Keylight WAAPI master entrance timeline (runs once content is released after logo landing)
  useEffect(() => {
    if (!contentReady) return;
    const root = rootRef.current;
    if (!root) return;
    const canAnimate = canRunLogoIntro();
    if (!canAnimate) {
      root.classList.remove('kl-entering');
      return;
    }

    const skipLogoAnim = playedIntroRef.current;
    const offsetDelay = (ms: number) => (skipLogoAnim ? Math.max(0, ms - 140) : ms);

    root.classList.add('kl-entering');
    let cancelled = false;
    let started = false;
    const anims: Animation[] = [];
    const restores: Array<() => void> = [];

    const failsafe = window.setTimeout(() => {
      root.classList.remove('kl-entering');
    }, 3000);

    const EXPO = 'cubic-bezier(.16,1,.3,1)';
    const QUINT = 'cubic-bezier(.22,1,.36,1)';
    const DRAW = 'cubic-bezier(.65,0,.35,1)';
    const SOFT = 'cubic-bezier(.33,1,.68,1)';

    const run = () => {
      if (cancelled || started) return;
      started = true;
      window.clearTimeout(failsafe);

      try {
        const $ = <T extends Element = HTMLElement>(sel: string, ctx: ParentNode = root) =>
          ctx.querySelector<T>(sel);
        const $$ = <T extends Element = HTMLElement>(sel: string, ctx: ParentNode = root) =>
          Array.from(ctx.querySelectorAll<T>(sel));

        const W = window.innerWidth;
        const H = window.innerHeight;

        const probe = document.createElement('div');
        probe.style.cssText = 'position:absolute;visibility:hidden;width:calc(100 * var(--u))';
        root.appendChild(probe);
        const u = probe.getBoundingClientRect().width / 100 || 1;
        probe.remove();
        const k = window.matchMedia('(max-width:739.98px)').matches ? 0.75 : 1;
        const d = (px: number) => +(px * u * k).toFixed(2);

        const inView = (el: Element | null): el is HTMLElement => {
          if (!el) return false;
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
        };

        const play = (
          el: Element,
          frames: Keyframe[],
          delay: number,
          duration: number,
          easing: string,
          pseudoElement?: string,
        ) => {
          const opts: KeyframeAnimationOptions = { delay, duration, easing, fill: 'both' };
          if (pseudoElement) opts.pseudoElement = pseudoElement;
          anims.push(el.animate(frames, opts));
        };

        const splitLines = (el: HTMLElement) => {
          const original = el.innerHTML;
          const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
          const words = (el.textContent ?? '').trim().split(/\s+/);
          el.innerHTML = words.map((w) => `<span class="kl-e-w">${esc(w)}</span>`).join(' ');
          const lines: string[][] = [];
          let top: number | null = null;
          $$('.kl-e-w', el).forEach((s) => {
            if (s.offsetTop !== top) {
              top = s.offsetTop;
              lines.push([]);
            }
            lines[lines.length - 1].push(s.textContent ?? '');
          });
          el.innerHTML = lines
            .map((l) => `<span class="kl-e-line"><span class="kl-e-in">${l.map(esc).join(' ')}</span></span>`)
            .join('');
          restores.push(() => {
            el.innerHTML = original;
          });
          return $$('.kl-e-in', el);
        };

        const RISE = (el: HTMLElement | null, t: number, dur = 950, stagger = 90) => {
          if (!inView(el)) return;
          splitLines(el).forEach((line, i) =>
            play(line, [{ transform: 'translateY(125%)' }, { transform: 'none' }], t + i * stagger, dur, EXPO),
          );
        };

        const SETTLE = (el: HTMLElement | null, t: number, y = 10, dur = 640, scale?: number) => {
          if (!inView(el)) return;
          const from = `translate3d(0,${d(y)}px,0)` + (scale ? ` scale(${scale})` : '');
          play(el, [{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], t, dur, QUINT);
        };

        const LIFT = (el: HTMLElement, t: number) => {
          if (!inView(el)) return;
          play(
            el,
            [
              { opacity: 0, transform: `translate3d(0,${d(28)}px,0) scale(.985)` },
              { opacity: 1, transform: 'none' },
            ],
            t,
            1050,
            EXPO,
          );
        };

        const DRAWN = (el: HTMLElement | null, pseudo: string, t: number, origin: string) => {
          if (!inView(el)) return;
          const base = getComputedStyle(el, pseudo).transform;
          const b = base && base !== 'none' ? `${base} ` : '';
          play(
            el,
            [
              { opacity: 1, transformOrigin: origin, transform: `${b}scaleX(0)` },
              { opacity: 1, transformOrigin: origin, transform: `${b}scaleX(1)` },
            ],
            t,
            760,
            DRAW,
            pseudo,
          );
        };

        const PRESENCE = (el: HTMLElement | null, t: number, dur = 520) => {
          if (!inView(el)) return;
          play(el, [{ opacity: 0 }, { opacity: 1 }], t, dur, SOFT);
        };

        // 01 Brand signature (skipped when the centered logo splash flew directly into .kl-logo)
        if (!skipLogoAnim) {
          SETTLE($('.kl-logo__mark'), 0, 0, 760, 0.86);
          const wordmark = $('.kl-logo__word');
          if (inView(wordmark)) {
            play(
              wordmark,
              [
                { opacity: 1, clipPath: 'inset(-30% 100% -30% 0)', transform: `translate3d(${-d(8)}px,0,0)` },
                { opacity: 1, clipPath: 'inset(-30% -6% -30% 0)', transform: 'none' },
              ],
              90,
              860,
              EXPO,
            );
          }
        }

        // 02 Statement & greeting
        RISE($('.kl-hero__title'), offsetDelay(160));
        RISE($('.kl-panel__title'), offsetDelay(320), 860);
        SETTLE($('.kl-panel__sub'), offsetDelay(430), 8, 600);
        SETTLE($('.kl-passkey-slot'), offsetDelay(500), 10, 680, 0.985);

        const orTop = $('.kl-or--top');
        DRAWN(orTop, '::before', offsetDelay(560), 'right center');
        DRAWN(orTop, '::after', offsetDelay(560), 'left center');
        PRESENCE($('.kl-or--top span'), offsetDelay(600), 480);

        // 03 Hero copy & form rows
        SETTLE($('.kl-hero__copy'), offsetDelay(470), 12, 720);
        $$('.kl-form .kl-field, .kl-form .kl-row').forEach((el, i) =>
          SETTLE(el, offsetDelay(620 + i * 70), 10, 620),
        );
        SETTLE($('.kl-cta-slot'), offsetDelay(840), 10, 680, 0.985);

        // 04 Glass testimonials lift in left -> right
        $$('.kl-card')
          .filter(inView)
          .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
          .forEach((c, i) => LIFT(c, offsetDelay(620 + i * 90)));

        // 05 Quiet footer & trusted-by details
        const rule = $('.kl-trust__rule');
        DRAWN(rule, '::before', offsetDelay(940), 'right center');
        DRAWN(rule, '::after', offsetDelay(940), 'left center');
        PRESENCE($('.kl-trust__label'), offsetDelay(1000));
        PRESENCE($('.kl-switch'), offsetDelay(1020));
        PRESENCE($('.kl-mode-wrap'), offsetDelay(1040));
        $$('.kl-marks__row').forEach((el, i) => PRESENCE(el, offsetDelay(1080 + i * 80), 600));
        PRESENCE($('.kl-auth__foot'), offsetDelay(1140), 480);
        PRESENCE($('.kl-legal'), offsetDelay(1200), 520);

        root.classList.remove('kl-entering');

        Promise.all(anims.map((a) => a.finished)).then(
          () => {
            if (cancelled) return;
            anims.forEach((a) => a.cancel());
            restores.forEach((fn) => fn());
          },
          () => {
            restores.forEach((fn) => fn());
          },
        );
      } catch {
        root.classList.remove('kl-entering');
      }
    };

    const fontsReady =
      typeof document.fonts?.ready !== 'undefined' ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsReady, new Promise<void>((r) => window.setTimeout(r, 400))]).then(() => {
      if (!cancelled) window.requestAnimationFrame(run);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(failsafe);
      anims.forEach((a) => a.cancel());
      restores.forEach((fn) => fn());
      root.classList.remove('kl-entering');
    };
  }, [contentReady]);

  if (isAuthenticated && user?.role === Role.OWNER) {
    const dest =
      (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
      '/owner/dashboard';
    return <Navigate to={dest} replace />;
  }

  const onSubmit = async (values: LoginForm) => {
    setError('');
    setInfo('');
    try {
      const signedIn = await login(values.identifier, values.password);
      if (signedIn.role === Role.OWNER) {
        navigate('/owner/dashboard', { replace: true, state: { fromLogin: true } });
      } else {
        setError(
          'This portal is for Shop Owners. The Employee Billing POS interface is planned for Stage 2.',
        );
      }
    } catch (err) {
      setError((err as Error).message || 'Invalid credentials');
    }
  };

  const onRegisterSubmit = async (values: RegisterForm) => {
    setError('');
    setInfo('');
    try {
      await registerOwner({
        ownerName: values.ownerName,
        shopName: values.shopName,
        phone: values.phone,
        email: values.email,
        password: values.password,
      });
      navigate('/owner/dashboard', { replace: true, state: { fromLogin: true } });
    } catch (err) {
      setError((err as Error).message || 'Could not create owner account');
    }
  };

  const switchMode = (next: 'login' | 'register') => {
    if (next === authMode) return;
    setError('');
    setInfo('');
    setSwitchDirection(next === 'register' ? 1 : -1);
    setHasSwitched(true);
    setAuthMode(next);
  };

  const handlePillPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pill = pillRef.current;
    if (!pill) return;
    const rect = pill.getBoundingClientRect();
    pill.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    pill.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const fieldAnimProps = (index: number) =>
    hasSwitched && !reduceMotion
      ? {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { delay: 0.04 + index * 0.035, duration: 0.28, ease: EASE_OUT },
        }
      : {};

  return (
    <div ref={rootRef} className="kl-login">
      <div className="kl-shell">
        {/* ============================ BRAND PANEL ============================ */}
        <aside className="kl-brand" aria-label="About Tensil POS">
          <div className="kl-brand__inset kl-brand__top">
            <div
              className={`kl-logo${logoVisible ? '' : ' kl-logo--pending'}`}
              data-tensil-logo-target="login"
              aria-label="Tensil POS"
            >
              <span className="kl-logo__mark kl-logo__mark--tensil" aria-hidden="true">
                <TensilLogoSvg className="kl-logo__svg" />
              </span>
              <span className="kl-logo__word kl-logo__pos">
                pOs<span className="kl-logo__dot">.</span>
              </span>
            </div>
          </div>

          <div className="kl-brand__mid">
            <div className="kl-brand__inset kl-hero">
              <h2 className="kl-hero__title">Unlock calmly. Grow without worry.</h2>
              <p className="kl-hero__copy">
                Manage every chair, service, product, and invoice in one calm workspace built for
                modern barber shops.
              </p>
            </div>

            <div className="kl-reel" aria-label="What shop owners say">
              <div className="kl-reel__track">
                {[0, 1, 2].map((copyIdx) =>
                  TESTIMONIALS.map((item) => (
                    <figure
                      key={`${copyIdx}-${item.initials}`}
                      className="kl-card"
                      aria-hidden={copyIdx > 0 ? true : undefined}
                    >
                      <blockquote className="kl-card__quote">{item.quote}</blockquote>
                      <figcaption className="kl-card__who">
                        <span className="kl-card__id">
                          <span className="kl-card__name">{item.name}</span>
                          <span className="kl-card__role">{item.role}</span>
                        </span>
                        <span className={`kl-avatar ${item.variant}`} aria-hidden="true">
                          {item.initials}
                        </span>
                      </figcaption>
                    </figure>
                  )),
                )}
              </div>
            </div>

            <div className="kl-brand__inset kl-trust">
              <div className="kl-trust__rule">
                <span className="kl-trust__label">Relied on by modern studios</span>
              </div>
              <div className="kl-marks" aria-label="Partner studios">
                <div className="kl-marks__row">
                  <span className="kl-mark">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path
                        d="M12 1.5c.6 5.2 3.3 7.9 8.5 8.5v0c-5.2.6-7.9 3.3-8.5 8.5c-.6-5.2-3.3-7.9-8.5-8.5c5.2-.6 7.9-3.3 8.5-8.5Z"
                        transform="translate(0 2)"
                      />
                    </svg>
                    Brisko
                  </span>
                  <span className="kl-mark">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M4 13l8-7 8 7" />
                      <path d="M4 19l8-7 8 7" />
                    </svg>
                    Lantern
                  </span>
                  <span className="kl-mark">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
                      <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
                    </svg>
                    Velum
                  </span>
                  <span className="kl-mark kl-mark--word">orrick</span>
                </div>
                <div className="kl-marks__row">
                  <span className="kl-mark">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M2.5 9c2.4-2.4 4.8-2.4 7.2 0s4.8 2.4 7.2 0 3.4-1.6 4.6-1.2" />
                      <path d="M2.5 16c2.4-2.4 4.8-2.4 7.2 0s4.8 2.4 7.2 0 3.4-1.6 4.6-1.2" />
                    </svg>
                    Tessa
                  </span>
                  <span className="kl-mark">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
                      <circle cx="11" cy="13" r="7" />
                      <circle cx="19.5" cy="4.5" r="2.5" fill="currentColor" stroke="none" />
                    </svg>
                    Quarra
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="kl-brand__inset kl-brand__bottom">
            <p className="kl-legal">© 2026 Tensil POS. All rights reserved.</p>
          </div>
        </aside>

        {/* ============================ AUTH PANEL ============================ */}
        <main className="kl-auth">
          <div className="kl-auth__main">
            <section className="kl-panel" aria-labelledby="signin-title">
              {hasSwitched ? (
                <AnimatePresence mode="wait" custom={switchDirection} initial={false}>
                  <motion.div
                    key={authMode}
                    custom={switchDirection}
                    initial={
                      reduceMotion
                        ? false
                        : { opacity: 0, y: switchDirection * 6, filter: 'blur(4px)' }
                    }
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={
                      reduceMotion
                        ? undefined
                        : { opacity: 0, y: switchDirection * -5, filter: 'blur(4px)' }
                    }
                    transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT }}
                  >
                    <h1 className="kl-panel__title" id="signin-title">
                      {authMode === 'login' ? 'Hello again!' : 'Create your shop'}
                    </h1>
                    <p className="kl-panel__sub">
                      {authMode === 'login'
                        ? 'Sign in to manage your shop, staff, stock, and sales.'
                        : 'Register as the owner and launch your admin portal in seconds.'}
                    </p>
                  </motion.div>
                </AnimatePresence>
              ) : (
                <>
                  <h1 className="kl-panel__title" id="signin-title">
                    {authMode === 'login' ? 'Hello again!' : 'Create your shop'}
                  </h1>
                  <p className="kl-panel__sub">
                    {authMode === 'login'
                      ? 'Sign in to manage your shop, staff, stock, and sales.'
                      : 'Register as the owner and launch your admin portal in seconds.'}
                  </p>
                </>
              )}

              <motion.div
                className="kl-stage-wrap"
                animate={
                  stageHeight > 0 && hasSwitched && !reduceMotion
                    ? { height: stageHeight }
                    : undefined
                }
                transition={LIQUID_HEIGHT_SPRING}
              >
                <div ref={stageInnerRef} className="kl-stage-inner">
                  <AnimatePresence mode="wait" custom={switchDirection} initial={false}>
                    {authMode === 'login' ? (
                      <motion.div
                        key="login-view"
                        custom={switchDirection}
                        variants={reduceMotion ? undefined : LIQUID_CARD_VARIANTS}
                        initial={reduceMotion ? false : 'enter'}
                        animate="center"
                        exit={reduceMotion ? undefined : 'exit'}
                        className="will-change-transform"
                      >
                        <motion.div className="kl-passkey-slot" {...fieldAnimProps(0)}>
                      <button
                        className="kl-passkey"
                        type="button"
                        onClick={() => {
                          setError('');
                          setInfo(
                            'Passkey & Employee POS quick-login are planned for Stage 2. Please continue with your owner password below.',
                          );
                          setFocus('identifier');
                        }}
                      >
                        <svg
                          className="kl-passkey__icon"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
                          <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
                          <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
                          <path d="M2 12a10 10 0 0 1 18-6" />
                          <path d="M2 16h.01" />
                          <path d="M21.8 16c.2-2 .131-5.354 0-6" />
                          <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
                          <path d="M8.65 22c.21-.66.45-1.32.57-2" />
                          <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
                        </svg>
                        <span className="kl-passkey__label">Unlock using a passkey</span>
                        <span className="kl-pill">Stage 2</span>
                      </button>
                    </motion.div>

                    <div className="kl-or kl-or--top" role="separator">
                      <span>Or use your password</span>
                    </div>

                    <form className="kl-form" onSubmit={handleSubmit(onSubmit)} noValidate>
                      {error && (
                        <div className="kl-alert kl-alert--error" role="alert">
                          {error}
                        </div>
                      )}
                      {!error && info && (
                        <div className="kl-alert kl-alert--info" role="status">
                          {info}
                        </div>
                      )}

                      <motion.div className="kl-field" {...fieldAnimProps(1)}>
                        <label className="kl-label" htmlFor="identifier">
                          Email or Phone Number
                        </label>
                        <div className="kl-control">
                          <svg
                            className="kl-control__icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="2" y="4" width="20" height="16" rx="2" />
                            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                          </svg>
                          <input
                            id="identifier"
                            className="kl-input"
                            type="text"
                            autoComplete="username"
                            placeholder="owner@yourshop.com"
                            {...register('identifier')}
                          />
                        </div>
                        {errors.identifier?.message && (
                          <p className="kl-field-error">{errors.identifier.message}</p>
                        )}
                      </motion.div>

                      <motion.div className="kl-field" {...fieldAnimProps(2)}>
                        <label className="kl-label" htmlFor="password">
                          Password
                        </label>
                        <div className="kl-control">
                          <svg
                            className="kl-control__icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="3" y="11" width="18" height="11" rx="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </svg>
                          <input
                            id="password"
                            className="kl-input"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            placeholder="Enter your password"
                            {...register('password')}
                          />
                          <button
                            className="kl-reveal"
                            type="button"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            aria-pressed={showPassword}
                            aria-controls="password"
                            onClick={() => setShowPassword((prev) => !prev)}
                          >
                            {showPassword ? (
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                                <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                                <path d="m2 2 20 20" />
                              </svg>
                            ) : (
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            )}
                          </button>
                        </div>
                        {errors.password?.message && (
                          <p className="kl-field-error">{errors.password.message}</p>
                        )}
                      </motion.div>

                      <motion.div className="kl-row" {...fieldAnimProps(3)}>
                        <label className="kl-check">
                          <input type="checkbox" name="remember" defaultChecked />
                          <span className="kl-check__box" aria-hidden="true">
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                          </span>
                          <span className="kl-check__text">Remember me</span>
                        </label>
                        <button
                          type="button"
                          className="kl-link-strong"
                          onClick={() => {
                            setError('');
                            setInfo(
                              'To reset an owner password, update it inside Shop Settings or re-run the secure bootstrap script: npm run bootstrap:owner.',
                            );
                          }}
                        >
                          Forgot password?
                        </button>
                      </motion.div>

                      <motion.div className="kl-cta-slot" {...fieldAnimProps(4)}>
                        <button className="kl-cta" type="submit" disabled={isSubmitting}>
                          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                          {isSubmitting ? 'Signing in...' : 'Sign In'}
                        </button>
                      </motion.div>
                    </form>

                    <p className="kl-switch">
                      Need the initial owner account? Run{' '}
                      <code className="kl-bootstrap-code">npm run bootstrap:owner</code>
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="register-view"
                    custom={switchDirection}
                    variants={reduceMotion ? undefined : LIQUID_CARD_VARIANTS}
                    initial={reduceMotion ? false : 'enter'}
                    animate="center"
                    exit={reduceMotion ? undefined : 'exit'}
                    className="will-change-transform"
                  >
                    <form
                      className="kl-form"
                      onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
                      noValidate
                    >
                      {error && (
                        <div className="kl-alert kl-alert--error" role="alert">
                          {error}
                        </div>
                      )}

                      <motion.div className="kl-grid-2" {...fieldAnimProps(0)}>
                        <div className="kl-field">
                          <label className="kl-label" htmlFor="reg-owner-name">
                            Owner Name
                          </label>
                          <div className="kl-control">
                            <svg
                              className="kl-control__icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="8" r="4" />
                              <path d="M20 21a8 8 0 0 0-16 0" />
                            </svg>
                            <input
                              id="reg-owner-name"
                              className="kl-input"
                              type="text"
                              autoComplete="name"
                              placeholder="Soumik Biswas"
                              {...registerForm.register('ownerName')}
                            />
                          </div>
                          {registerForm.formState.errors.ownerName?.message && (
                            <p className="kl-field-error">
                              {registerForm.formState.errors.ownerName.message}
                            </p>
                          )}
                        </div>

                        <div className="kl-field">
                          <label className="kl-label" htmlFor="reg-shop-name">
                            Shop Name
                          </label>
                          <div className="kl-control">
                            <svg
                              className="kl-control__icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
                              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                              <path d="M2 7h20" />
                            </svg>
                            <input
                              id="reg-shop-name"
                              className="kl-input"
                              type="text"
                              autoComplete="organization"
                              placeholder="Hairmo Studio"
                              {...registerForm.register('shopName')}
                            />
                          </div>
                          {registerForm.formState.errors.shopName?.message && (
                            <p className="kl-field-error">
                              {registerForm.formState.errors.shopName.message}
                            </p>
                          )}
                        </div>
                      </motion.div>

                      <motion.div className="kl-grid-2" {...fieldAnimProps(1)}>
                        <div className="kl-field">
                          <label className="kl-label" htmlFor="reg-phone">
                            Phone Number
                          </label>
                          <div className="kl-control">
                            <svg
                              className="kl-control__icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                            </svg>
                            <input
                              id="reg-phone"
                              className="kl-input"
                              type="tel"
                              autoComplete="tel"
                              placeholder="+919876543210"
                              {...registerForm.register('phone')}
                            />
                          </div>
                          {registerForm.formState.errors.phone?.message && (
                            <p className="kl-field-error">
                              {registerForm.formState.errors.phone.message}
                            </p>
                          )}
                        </div>

                        <div className="kl-field">
                          <label className="kl-label" htmlFor="reg-email">
                            Email Address
                          </label>
                          <div className="kl-control">
                            <svg
                              className="kl-control__icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <rect x="2" y="4" width="20" height="16" rx="2" />
                              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                            </svg>
                            <input
                              id="reg-email"
                              className="kl-input"
                              type="email"
                              autoComplete="email"
                              placeholder="you@yourshop.com"
                              {...registerForm.register('email')}
                            />
                          </div>
                          {registerForm.formState.errors.email?.message && (
                            <p className="kl-field-error">
                              {registerForm.formState.errors.email.message}
                            </p>
                          )}
                        </div>
                      </motion.div>

                      <motion.div className="kl-grid-2" {...fieldAnimProps(2)}>
                        <div className="kl-field">
                          <label className="kl-label" htmlFor="reg-password">
                            Password
                          </label>
                          <div className="kl-control">
                            <svg
                              className="kl-control__icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <rect x="3" y="11" width="18" height="11" rx="2" />
                              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                            </svg>
                            <input
                              id="reg-password"
                              className="kl-input"
                              type={showRegisterPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              placeholder="Create password"
                              {...registerForm.register('password')}
                            />
                            <button
                              className="kl-reveal"
                              type="button"
                              aria-label={showRegisterPassword ? 'Hide password' : 'Show password'}
                              aria-pressed={showRegisterPassword}
                              aria-controls="reg-password"
                              onClick={() => setShowRegisterPassword((prev) => !prev)}
                            >
                              {showRegisterPassword ? (
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                                  <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                                  <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                                  <path d="m2 2 20 20" />
                                </svg>
                              ) : (
                                <svg
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                              )}
                            </button>
                          </div>
                          {registerForm.formState.errors.password?.message && (
                            <p className="kl-field-error">
                              {registerForm.formState.errors.password.message}
                            </p>
                          )}
                        </div>

                        <div className="kl-field">
                          <label className="kl-label" htmlFor="reg-confirm-password">
                            Confirm Password
                          </label>
                          <div className="kl-control">
                            <svg
                              className="kl-control__icon"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                              <path d="m9 12 2 2 4-4" />
                            </svg>
                            <input
                              id="reg-confirm-password"
                              className="kl-input"
                              type={showRegisterPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              placeholder="Confirm password"
                              {...registerForm.register('confirmPassword')}
                            />
                          </div>
                          {registerForm.formState.errors.confirmPassword?.message && (
                            <p className="kl-field-error">
                              {registerForm.formState.errors.confirmPassword.message}
                            </p>
                          )}
                        </div>
                      </motion.div>

                      <motion.p className="kl-hint" {...fieldAnimProps(3)}>
                        Min 8 characters with uppercase, lowercase, and a number.
                      </motion.p>

                      <motion.div className="kl-cta-slot" {...fieldAnimProps(4)}>
                        <button
                          className="kl-cta"
                          type="submit"
                          disabled={registerForm.formState.isSubmitting}
                        >
                          {registerForm.formState.isSubmitting && (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          )}
                          {registerForm.formState.isSubmitting
                            ? 'Creating account...'
                            : 'Create Shop Account'}
                        </button>
                      </motion.div>
                    </form>
                  </motion.div>
                )}
              </AnimatePresence>
                </div>
              </motion.div>

              {/* Frosted Liquid Glass Login / Register Pill Switcher */}
              <div className="kl-mode-wrap">
                <div
                  ref={pillRef}
                  className="kl-mode-pill"
                  role="tablist"
                  aria-label="Authentication mode"
                  onPointerMove={handlePillPointerMove}
                  onPointerLeave={() => setHoveredMode(null)}
                >
                  <span className="kl-mode-glow" aria-hidden="true" />
                  {(['login', 'register'] as const).map((mode) => {
                    const active = authMode === mode;
                    const hovered = hoveredMode === mode && !active;
                    return (
                      <motion.button
                        key={mode}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                        className={`kl-mode-btn${active ? ' is-active' : ''}`}
                        onPointerEnter={() => setHoveredMode(mode)}
                        onFocus={() => setHoveredMode(mode)}
                        onBlur={() => setHoveredMode(null)}
                        onClick={() => switchMode(mode)}
                      >
                        {hovered && !reduceMotion && (
                          <motion.span
                            layoutId="kl-auth-mode-hover"
                            className="kl-mode-hover-halo"
                            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.6 }}
                          />
                        )}
                        {active && (
                          <motion.span
                            layoutId="kl-auth-mode-thumb"
                            className="kl-mode-thumb"
                            transition={reduceMotion ? { duration: 0 } : LIQUID_THUMB_SPRING}
                          >
                            {!reduceMotion && (
                              <motion.span
                                key={authMode}
                                aria-hidden="true"
                                className="kl-mode-thumb__sheen"
                                initial={{ x: '-120%', opacity: 0.95 }}
                                animate={{ x: '120%', opacity: 0 }}
                                transition={{ duration: 0.58, ease: EASE_OUT }}
                              />
                            )}
                          </motion.span>
                        )}
                        <span className="kl-mode-label">
                          {mode === 'login' ? 'Login' : 'Register'}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          <footer className="kl-auth__foot" aria-label="Portal details">
            <span>Owner Admin Portal</span>
            <span className="kl-auth__foot-dot" aria-hidden="true">
              •
            </span>
            <span>IST (Asia/Kolkata)</span>
            <span className="kl-auth__foot-dot" aria-hidden="true">
              •
            </span>
            <span>Secure JWT Auth</span>
            <span className="kl-auth__foot-dot" aria-hidden="true">
              •
            </span>
            <button
              type="button"
              onClick={openCookiePreferences}
              className="cursor-pointer border-0 bg-transparent p-0 text-inherit transition-colors hover:text-[#030712] hover:underline"
            >
              Cookie Settings
            </button>
          </footer>
        </main>
      </div>

      {introActive && (
        <LogoIntroOverlay
          mode="login"
          targetSelector='[data-tensil-logo-target="login"]'
          subtitle="Owner Admin Portal"
          onLandingStart={() => setContentReady(true)}
          onLogoLanded={() => setLogoVisible(true)}
          onComplete={() => {
            setLogoVisible(true);
            setContentReady(true);
            setIntroActive(false);
          }}
        />
      )}
    </div>
  );
}
