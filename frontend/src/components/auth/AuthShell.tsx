"use client";

import Link from "next/link";
import { useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import {
  LazyMotion,
  domAnimation,
  m,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowRight, Eye, EyeOff, Lock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import GuestRoute from "@/components/auth/GuestRoute";
import { useThemeStore } from "@/store/useThemeStore";
import {
  CORE_PALETTE,
  FlipLabel,
  SYNTRA_EASE,
  SYNTRA_THEME_CSS,
  SyntraDepthBackdrop,
  SyntraFloorSpotlight,
  SyntraMark,
  SyntraTechnicalBackdrop,
  ThemeToggleButton,
  useIsMounted,
} from "@/components/ui/syntra-primitives";

const AMBIENT_ORBS = [
  { top: "18%", left: "14%", size: 12, delay: 0, reach: 18 },
  { top: "72%", left: "18%", size: 9, delay: 1.2, reach: -14 },
  { top: "24%", right: "15%", size: 10, delay: 0.6, reach: -20 },
  { top: "76%", right: "14%", size: 14, delay: 1.8, reach: 16 },
] as const;

const INPUT_BASE_CLASS =
  "border-(color:--color-n3-line) bg-(color:--color-n3-input-bg) text-(color:--color-n3-ink) placeholder:text-(color:--color-n3-grey)/70 hover:border-(color:--color-n3-grey) focus:border-(color:--color-n3-accent) h-12 w-full rounded-xl border pl-10 text-[16px] transition-colors duration-200 focus:outline-none sm:text-[15px]";

type AuthShellProps = {
  eyebrow: string;
  heading: ReactNode;
  subtitle: string;
  navAction: {
    href: string;
    label: string;
  };
  error?: string | null;
  footer: ReactNode;
  children: ReactNode;
};

/**
 * Shared MaDMinD auth shell providing the guest guard, interactive spotlight
 * backdrop, theme toggle header, and animated glass card container.
 */
export function AuthShell({
  eyebrow,
  heading,
  subtitle,
  navAction,
  error,
  footer,
  children,
}: AuthShellProps) {
  const mounted = useIsMounted();
  const storeMode = useThemeStore((s) => s.mode);
  const toggleMode = useThemeStore((s) => s.toggleMode);
  const mode = mounted ? storeMode : "dark";
  const palette = CORE_PALETTE[mode];
  const reduce = useReducedMotion() ?? false;

  const [cardHovered, setCardHovered] = useState(false);

  // Mouse-driven parallax for background depth layers
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 55, damping: 18, mass: 0.9 });
  const sy = useSpring(py, { stiffness: 55, damping: 18, mass: 0.9 });

  const backX = useTransform(sx, (v) => v * -14);
  const backY = useTransform(sy, (v) => v * -14);
  const techX = useTransform(sx, (v) => v * 16);
  const techY = useTransform(sy, (v) => v * 16);
  const orbXPos = useTransform(sx, (v) => v * 22);
  const orbYPos = useTransform(sy, (v) => v * 22);
  const orbXNeg = useTransform(sx, (v) => v * -18);
  const orbYNeg = useTransform(sy, (v) => v * -18);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    px.set(((e.clientX - rect.left) / rect.width - 0.5) * 2);
    py.set(((e.clientY - rect.top) / rect.height - 0.5) * 2);
  };

  const handlePointerLeave = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <GuestRoute>
      <style>{SYNTRA_THEME_CSS}</style>
      <LazyMotion features={domAnimation}>
        <div
          data-theme={mode}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="n3-root n3-bg font-(family-name:--font-n3-sans) text-(color:--color-n3-ink) relative isolate flex min-h-dvh w-full flex-col overflow-x-hidden antialiased"
        >
          {/* Interactive mouse-hover background: cursor spotlight grid + parallax depth layers */}
          <SyntraFloorSpotlight wide gridStroke={palette.floorGrid} spotSize={400} />

          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="n3-halo absolute top-1/2 left-1/2 size-[min(680px,130vw)] -translate-x-1/2 -translate-y-1/2 opacity-75" />

            <m.div
              style={{ x: backX, y: backY }}
              className="absolute inset-0 flex items-center justify-center opacity-70"
            >
              <SyntraDepthBackdrop palette={palette} className="size-[min(980px,175vw)] max-w-none overflow-visible" />
            </m.div>

            <m.div
              style={{ x: techX, y: techY }}
              className="absolute inset-0 flex items-center justify-center opacity-60"
            >
              <SyntraTechnicalBackdrop
                stroke={palette.techStroke}
                className="size-[min(980px,175vw)] max-w-none overflow-visible"
              />
            </m.div>

            {AMBIENT_ORBS.map((orb, idx) => (
              <m.div
                key={idx}
                style={{
                  top: orb.top,
                  left: "left" in orb ? orb.left : undefined,
                  right: "right" in orb ? orb.right : undefined,
                  x: orb.reach > 0 ? orbXPos : orbXNeg,
                  y: orb.reach > 0 ? orbYPos : orbYNeg,
                }}
                animate={
                  reduce
                    ? undefined
                    : {
                        y: [0, -10, 0],
                        opacity: [0.55, 0.9, 0.55],
                      }
                }
                transition={{
                  duration: 5 + idx * 0.9,
                  delay: orb.delay,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute"
              >
                <span
                  style={{
                    width: orb.size,
                    height: orb.size,
                    background:
                      "radial-gradient(circle at 30% 30%, #FFE7D8 0%, #FFA56E 45%, #F2661F 100%)",
                    boxShadow: "0 0 18px rgb(255 122 47 / 0.45)",
                  }}
                  className="block rounded-full"
                />
              </m.div>
            ))}
          </div>

          {/* Top Navigation */}
          <header className="n3-drop sticky top-0 z-20">
            <nav
              aria-label="Auth navigation"
              className="n3-frame mx-auto flex h-16 max-w-360 items-center justify-between gap-2 sm:h-18 lg:h-24"
            >
              <Link
                href="/"
                aria-label="MaDMinD home"
                className="text-(color:--color-n3-ink) focus-visible:outline-(color:--color-n3-accent) group flex shrink-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 sm:gap-2.5"
              >
                <SyntraMark className="size-8 transition-transform duration-500 ease-out group-hover:rotate-45 sm:size-9" />
                <span className="text-[20px] font-medium tracking-[-0.04em] min-[380px]:text-[22px] sm:text-[26px]">MaDMinD</span>
              </Link>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3.5">
                <ThemeToggleButton mode={mode} onToggle={toggleMode} reduce={reduce} />
                <Link
                  href={navAction.href}
                  className="n3-flip bg-(color:--color-n3-nav-cta-bg) text-(color:--color-n3-nav-cta-fg) focus-visible:outline-(color:--color-n3-accent) inline-flex h-10 items-center rounded-full px-4 text-[14px] font-medium whitespace-nowrap transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-12 sm:px-6 sm:text-[15px]"
                >
                  <FlipLabel className="gap-2">
                    {navAction.label}
                    <ArrowRight className="size-4" strokeWidth={1.8} aria-hidden />
                  </FlipLabel>
                </Link>
              </div>
            </nav>
          </header>

          {/* Centered Auth Card */}
          <main className="n3-frame flex flex-1 items-center justify-center py-6 pb-[max(2rem,env(safe-area-inset-bottom))] sm:py-10">
            <m.div
              initial={reduce ? false : { opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: SYNTRA_EASE }}
              onPointerEnter={() => setCardHovered(true)}
              onPointerLeave={() => setCardHovered(false)}
              className={`n3-stage-card w-full max-w-[440px] p-5 sm:p-8 ${cardHovered ? "n3-stage-card-lit" : ""}`}
            >
              <p className="text-(color:--color-n3-grey) flex items-center gap-3 text-[11px] font-medium tracking-[0.2em] uppercase sm:tracking-[0.22em]">
                <span aria-hidden className="n3-dot bg-(color:--color-n3-accent) size-2 shrink-0 rounded-full" />
                {eyebrow}
              </p>

              <h1 className="text-(color:--color-n3-ink) mt-4 text-[28px] leading-[1.12] font-normal tracking-[-0.03em] sm:text-[36px]">
                {heading}
              </h1>

              <p className="text-(color:--color-n3-grey) mt-2.5 text-[15px] leading-[1.55]">
                {subtitle}
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-2xl border border-[#ff7a2f]/40 bg-[#ff7a2f]/10 px-4 py-3 text-[14px] text-(color:--color-n3-ink)"
                >
                  {error}
                </div>
              )}

              {children}

              <p className="text-(color:--color-n3-grey) mt-6 text-center text-[14px]">{footer}</p>
            </m.div>
          </main>
        </div>
      </LazyMotion>
    </GuestRoute>
  );
}

type AuthFieldProps = {
  id: string;
  label: string;
  labelSuffix?: string;
  icon: LucideIcon;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  endAdornment?: ReactNode;
};

/**
 * Labeled icon-prefixed input styled for MaDMinD auth forms.
 */
export function AuthField({
  id,
  label,
  labelSuffix,
  icon: Icon,
  type = "text",
  autoComplete,
  required,
  minLength,
  maxLength,
  value,
  onChange,
  placeholder,
  helperText,
  endAdornment,
}: AuthFieldProps) {
  const hintId = helperText ? `${id}-hint` : undefined;

  return (
    <div>
      <label
        htmlFor={id}
        className="text-(color:--color-n3-ink) mb-1.5 block text-[13px] font-medium"
      >
        {label}
        {labelSuffix && (
          <span className="text-(color:--color-n3-grey) ml-1 font-normal">{labelSuffix}</span>
        )}
      </label>
      <div className="relative">
        <Icon
          className="text-(color:--color-n3-grey) pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          strokeWidth={1.7}
          aria-hidden
        />
        <input
          id={id}
          type={type}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          aria-describedby={hintId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${INPUT_BASE_CLASS} ${endAdornment ? "pr-12" : "pr-4"}`}
        />
        {endAdornment}
      </div>
      {helperText && (
        <p id={hintId} className="text-(color:--color-n3-grey) mt-1.5 text-[12.5px]">
          {helperText}
        </p>
      )}
    </div>
  );
}

type AuthPasswordFieldProps = {
  id: string;
  label?: string;
  autoComplete: "current-password" | "new-password";
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  minLength?: number;
  maxLength?: number;
  helperText?: string;
};

/**
 * Password field with visibility toggle matching MaDMinD auth styling.
 */
export function AuthPasswordField({
  id,
  label = "Password",
  autoComplete,
  value,
  onChange,
  placeholder,
  minLength,
  maxLength,
  helperText,
}: AuthPasswordFieldProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <AuthField
      id={id}
      label={label}
      icon={Lock}
      type={showPassword ? "text" : "password"}
      autoComplete={autoComplete}
      required
      minLength={minLength}
      maxLength={maxLength}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      helperText={helperText}
      endAdornment={
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-pressed={showPassword}
          className="text-(color:--color-n3-grey) hover:text-(color:--color-n3-ink) focus-visible:outline-(color:--color-n3-accent) absolute top-1/2 right-1.5 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:right-2 sm:size-8"
        >
          {showPassword ? (
            <EyeOff className="size-4" strokeWidth={1.7} aria-hidden />
          ) : (
            <Eye className="size-4" strokeWidth={1.7} aria-hidden />
          )}
        </button>
      }
    />
  );
}

type AuthSubmitButtonProps = {
  loading: boolean;
  idleLabel: string;
  loadingLabel: string;
};

/**
 * Primary orange pill CTA with 3D flip label for auth form submission.
 */
export function AuthSubmitButton({
  loading,
  idleLabel,
  loadingLabel,
}: AuthSubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="n3-flip bg-(color:--color-n3-accent) focus-visible:outline-(color:--color-n3-ink) mt-2 inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-full px-6 text-[15px] font-medium text-white shadow-[0_8px_24px_-8px_rgb(255_122_47/0.55)] transition-all duration-300 hover:shadow-[0_14px_30px_-8px_rgb(255_122_47/0.75)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
    >
      <FlipLabel className="gap-2">
        {loading ? loadingLabel : idleLabel}
        {!loading && <ArrowRight className="size-4" strokeWidth={1.8} aria-hidden />}
      </FlipLabel>
    </button>
  );
}

/**
 * Underlined footer navigation link inside the auth card.
 */
export function AuthInlineLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="n3-nav-link text-(color:--color-n3-ink) hover:text-(color:--color-n3-accent) focus-visible:outline-(color:--color-n3-accent) inline-flex min-h-10 items-center rounded-sm px-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-0 sm:py-1"
    >
      {children}
    </Link>
  );
}
