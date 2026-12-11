"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent, PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import {
  LazyMotion,
  domAnimation,
  m,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { loginRequest } from "@/lib/api/auth";
import GuestRoute from "@/components/auth/GuestRoute";
import { useAuthStore } from "@/store/useAuthStore";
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

export default function LoginPage() {
  const mounted = useIsMounted();
  const storeMode = useThemeStore((s) => s.mode);
  const toggleMode = useThemeStore((s) => s.toggleMode);
  const mode = mounted ? storeMode : "dark";
  const palette = CORE_PALETTE[mode];
  const reduce = useReducedMotion() ?? false;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cardHovered, setCardHovered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await loginRequest(email, password);
      setAuth(data.user, data.access_token);
      router.replace("/chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <GuestRoute>
      <style>{SYNTRA_THEME_CSS}</style>
      <LazyMotion features={domAnimation}>
        <div
          data-theme={mode}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="n3-root n3-bg font-(family-name:--font-n3-sans) text-(color:--color-n3-ink) relative isolate flex min-h-dvh w-full flex-col overflow-hidden antialiased"
        >
          {/* Interactive mouse-hover background: cursor spotlight grid + parallax depth layers */}
          <SyntraFloorSpotlight wide gridStroke={palette.floorGrid} spotSize={400} />

          <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
            <div className="n3-halo absolute top-1/2 left-1/2 size-[680px] -translate-x-1/2 -translate-y-1/2 opacity-75" />

            <m.div
              style={{ x: backX, y: backY }}
              className="absolute inset-0 flex items-center justify-center opacity-70"
            >
              <SyntraDepthBackdrop palette={palette} className="size-[980px] max-w-none overflow-visible" />
            </m.div>

            <m.div
              style={{ x: techX, y: techY }}
              className="absolute inset-0 flex items-center justify-center opacity-60"
            >
              <SyntraTechnicalBackdrop
                stroke={palette.techStroke}
                className="size-[980px] max-w-none overflow-visible"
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
              className="n3-frame mx-auto flex h-18 max-w-360 items-center justify-between lg:h-24"
            >
              <Link
                href="/"
                aria-label="MaDMinD home"
                className="text-(color:--color-n3-ink) group flex items-center gap-2.5"
              >
                <SyntraMark className="size-9 transition-transform duration-500 ease-out group-hover:rotate-45" />
                <span className="text-[26px] font-medium tracking-[-0.04em]">MaDMinD</span>
              </Link>

              <div className="flex items-center gap-2.5 sm:gap-3.5">
                <ThemeToggleButton mode={mode} onToggle={toggleMode} reduce={reduce} />
                <Link
                  href="/signup"
                  className="n3-flip bg-(color:--color-n3-nav-cta-bg) text-(color:--color-n3-nav-cta-fg) focus-visible:outline-(color:--color-n3-accent) inline-flex h-11 items-center rounded-full px-5 text-[15px] font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-12 sm:px-6"
                >
                  <FlipLabel className="gap-2">
                    Sign up
                    <ArrowRight className="size-4" strokeWidth={1.8} aria-hidden />
                  </FlipLabel>
                </Link>
              </div>
            </nav>
          </header>

          {/* Centered Login Card */}
          <main className="n3-frame flex flex-1 items-center justify-center py-10">
            <m.div
              initial={reduce ? false : { opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, ease: SYNTRA_EASE }}
              onPointerEnter={() => setCardHovered(true)}
              onPointerLeave={() => setCardHovered(false)}
              className={`n3-stage-card w-full max-w-[440px] p-7 sm:p-9 ${cardHovered ? "n3-stage-card-lit" : ""}`}
            >
              <p className="text-(color:--color-n3-grey) flex items-center gap-3 text-[11px] font-medium tracking-[0.22em] uppercase">
                <span aria-hidden className="n3-dot bg-(color:--color-n3-accent) size-2 rounded-full" />
                Welcome back
              </p>

              <h1 className="text-(color:--color-n3-ink) mt-4 text-[32px] leading-[1.12] font-normal tracking-[-0.03em] sm:text-[36px]">
                Sign in to your <span className="text-(color:--color-n3-accent)">workspace.</span>
              </h1>

              <p className="text-(color:--color-n3-grey) mt-2.5 text-[15px] leading-[1.55]">
                Access your conversations, history, and AI workflows.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-2xl border border-[#ff7a2f]/40 bg-[#ff7a2f]/10 px-4 py-3 text-[14px] text-(color:--color-n3-ink)"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="text-(color:--color-n3-ink) mb-1.5 block text-[13px] font-medium"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="text-(color:--color-n3-grey) pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                      strokeWidth={1.7}
                      aria-hidden
                    />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="border-(color:--color-n3-line) bg-(color:--color-n3-input-bg) text-(color:--color-n3-ink) placeholder:text-(color:--color-n3-grey)/70 hover:border-(color:--color-n3-grey) focus:border-(color:--color-n3-accent) h-12 w-full rounded-xl border pr-4 pl-10 text-[15px] transition-colors duration-200 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="text-(color:--color-n3-ink) mb-1.5 block text-[13px] font-medium"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="text-(color:--color-n3-grey) pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                      strokeWidth={1.7}
                      aria-hidden
                    />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="border-(color:--color-n3-line) bg-(color:--color-n3-input-bg) text-(color:--color-n3-ink) placeholder:text-(color:--color-n3-grey)/70 hover:border-(color:--color-n3-grey) focus:border-(color:--color-n3-accent) h-12 w-full rounded-xl border pr-11 pl-10 text-[15px] transition-colors duration-200 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="text-(color:--color-n3-grey) hover:text-(color:--color-n3-ink) absolute top-1/2 right-3 grid size-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" strokeWidth={1.7} />
                      ) : (
                        <Eye className="size-4" strokeWidth={1.7} />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="n3-flip bg-(color:--color-n3-accent) focus-visible:outline-(color:--color-n3-ink) mt-2 inline-flex h-12 w-full cursor-pointer items-center justify-center rounded-full px-6 text-[15px] font-medium text-white shadow-[0_8px_24px_-8px_rgb(255_122_47/0.55)] transition-all duration-300 hover:shadow-[0_14px_30px_-8px_rgb(255_122_47/0.75)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-65"
                >
                  <FlipLabel className="gap-2">
                    {loading ? "Logging in..." : "Log in"}
                    {!loading && <ArrowRight className="size-4" strokeWidth={1.8} aria-hidden />}
                  </FlipLabel>
                </button>
              </form>

              <p className="text-(color:--color-n3-grey) mt-6 text-center text-[14px]">
                Don&apos;t have an account?{" "}
                <Link
                  href="/signup"
                  className="n3-nav-link text-(color:--color-n3-ink) hover:text-(color:--color-n3-accent) inline-block py-1 font-medium transition-colors"
                >
                  Sign up
                </Link>
              </p>
            </m.div>
          </main>
        </div>
      </LazyMotion>
    </GuestRoute>
  );
}
