'use client'

import { useEffect, useId, useRef, useSyncExternalStore } from 'react'
import type { ReactNode, SVGProps } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Moon, Sun } from 'lucide-react'

export const SYNTRA_EASE = [0.22, 1, 0.36, 1] as const
export const SYNTRA_ORANGE = '#FF7A2F'

export const SYNTRA_THEME_CSS = `
.n3-root {
  --color-n3-page: #f8f7f3;
  --color-n3-ink: #171717;
  --color-n3-grey: #74716c;
  --color-n3-line: #d9d6d0;
  --color-n3-accent: #ff7a2f;
  --color-n3-nav-cta-bg: #171717;
  --color-n3-nav-cta-fg: #ffffff;
  --color-n3-secondary-bg: rgb(255 255 255 / 0.55);
  --color-n3-secondary-hover: rgb(255 255 255 / 0.9);
  --color-n3-tile: #ffffff;
  --color-n3-input-bg: rgb(255 255 255 / 0.72);
  --font-n3-sans: var(--font-onest), 'Onest', ui-sans-serif, system-ui, sans-serif;

  --n3-gutter: 16px;
  --n3-nav-space: 72px;
  transition: background-color 350ms ease, color 350ms ease;
}

.n3-root[data-theme='dark'] {
  --color-n3-page: #131210;
  --color-n3-ink: #f3f1ec;
  --color-n3-grey: #a09a90;
  --color-n3-line: #2e2a24;
  --color-n3-accent: #ff7a2f;
  --color-n3-nav-cta-bg: #f3f1ec;
  --color-n3-nav-cta-fg: #131210;
  --color-n3-secondary-bg: rgb(255 255 255 / 0.06);
  --color-n3-secondary-hover: rgb(255 255 255 / 0.12);
  --color-n3-tile: #24211d;
  --color-n3-input-bg: rgb(19 18 16 / 0.68);
}

@media (min-width: 480px) {
  .n3-root {
    --n3-gutter: 24px;
  }
}

@media (min-width: 640px) {
  .n3-root {
    --n3-gutter: 32px;
  }
}

@media (min-width: 1024px) {
  .n3-root {
    --n3-gutter: 56px;
  }
}

.n3-frame {
  padding-left: max(var(--n3-gutter), env(safe-area-inset-left));
  padding-right: max(var(--n3-gutter), env(safe-area-inset-right));
}

.n3-hero {
  min-height: calc(100dvh - var(--n3-nav-space));
}

@media (max-width: 1023px) {
  .n3-hero {
    min-height: 0;
  }
}

/* ---------- Type ---------- */
.n3-h1 {
  font-size: clamp(2.15rem, 1.05rem + 3.8vw, 4.35rem);
  line-height: 1.06;
  letter-spacing: -0.035em;
}

/* ---------- Background: warm paper in light mode, warm obsidian in dark mode ---------- */
.n3-bg {
  background:
    radial-gradient(ellipse 60% 70% at 74% 52%, rgb(255 255 255 / 0.95) 0%, rgb(255 255 255 / 0) 70%),
    radial-gradient(ellipse 40% 45% at 78% 58%, rgb(255 122 47 / 0.07) 0%, rgb(255 122 47 / 0) 70%),
    radial-gradient(ellipse 50% 40% at 100% 0%, rgb(233 230 223 / 0.7) 0%, rgb(233 230 223 / 0) 70%),
    var(--color-n3-page);
}

.n3-root[data-theme='dark'] .n3-bg,
.n3-root[data-theme='dark'].n3-bg {
  background:
    radial-gradient(ellipse 58% 68% at 74% 52%, rgb(255 255 255 / 0.035) 0%, rgb(255 255 255 / 0) 70%),
    radial-gradient(ellipse 42% 48% at 76% 56%, rgb(255 122 47 / 0.14) 0%, rgb(255 122 47 / 0) 72%),
    radial-gradient(ellipse 52% 42% at 100% 0%, rgb(46 41 35 / 0.55) 0%, rgb(46 41 35 / 0) 70%),
    var(--color-n3-page);
}

.n3-halo {
  border-radius: 9999px;
  background: radial-gradient(closest-side, rgb(255 255 255 / 0.9), rgb(255 255 255 / 0));
}

.n3-root[data-theme='dark'] .n3-halo {
  background: radial-gradient(closest-side, rgb(255 122 47 / 0.12), rgb(255 122 47 / 0));
}

.n3-floor,
.n3-floor-lit {
  --n3-floor-area: radial-gradient(ellipse 75% 80% at 72% 70%, #000 20%, transparent 100%);
  --n3-floor-edges:
    linear-gradient(to left, transparent 0%, #000 22%), linear-gradient(to top, transparent 0%, #000 28%);

  -webkit-mask-image: var(--n3-floor-area), var(--n3-floor-edges);
  mask-image: var(--n3-floor-area), var(--n3-floor-edges);
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}

.n3-floor-wide,
.n3-floor-wide-lit {
  --n3-floor-area: radial-gradient(ellipse 85% 85% at 50% 50%, #000 30%, transparent 100%);
  -webkit-mask-image: var(--n3-floor-area);
  mask-image: var(--n3-floor-area);
}

.n3-floor {
  opacity: 0.35;
}

.n3-root[data-theme='dark'] .n3-floor {
  opacity: 0.45;
}

.n3-floor-spot {
  position: absolute;
  top: 0;
  left: 0;
  opacity: 0;
  transition: opacity 400ms ease;
  will-change: transform, opacity;
  -webkit-mask-image: radial-gradient(closest-side, #000 0%, transparent 100%);
  mask-image: radial-gradient(closest-side, #000 0%, transparent 100%);
}

.n3-floor-lit,
.n3-floor-wide-lit {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
}

[data-spot='on'] > .n3-floor-spot {
  opacity: 0.72;
}

.n3-root[data-theme='dark'] [data-spot='on'] > .n3-floor-spot {
  opacity: 0.88;
}

@media (max-width: 1023px) {
  .n3-floor,
  .n3-floor-lit {
    --n3-floor-area: radial-gradient(ellipse 90% 60% at 50% 75%, #000 20%, transparent 100%);
  }
}

.n3-fade-edge {
  -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 14%);
  mask-image: linear-gradient(to right, transparent 0%, #000 14%);
}

@media (max-width: 1023px) {
  .n3-fade-edge {
    -webkit-mask-image: none;
    mask-image: none;
  }
}

/* ---------- Nav ---------- */
.n3-nav-bar {
  border-bottom: 1px solid transparent;
  transition:
    background-color 300ms ease,
    border-color 300ms ease;
}

.n3-nav-bar-scrolled {
  background-color: rgb(248 247 243 / 0.78);
  border-bottom-color: rgb(23 23 23 / 0.06);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}

.n3-root[data-theme='dark'] .n3-nav-bar-scrolled {
  background-color: rgb(19 18 16 / 0.8);
  border-bottom-color: rgb(243 241 236 / 0.08);
}

.n3-nav-link {
  position: relative;
}

.n3-nav-link::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 4px;
  height: 1.5px;
  background-color: var(--color-n3-accent);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.n3-nav-link:hover::after,
.n3-nav-link:focus-visible::after {
  transform: scaleX(1);
}

/* ---------- Label flip ---------- */
.n3-flip {
  perspective: 600px;
}

.n3-flip-box {
  --d: 0.75em;
  display: inline-grid;
  transform-style: preserve-3d;
  transform: translateZ(calc(var(--d) * -1)) rotateX(0deg);
  transition: transform 550ms cubic-bezier(0.22, 1, 0.36, 1);
}

.n3-flip-face {
  grid-area: 1 / 1;
  display: inline-flex;
  height: 1.5em;
  align-items: center;
  justify-content: center;
  line-height: 1.5em;
  backface-visibility: hidden;
  transform: translateZ(var(--d));
}

.n3-flip-back {
  transform: rotateX(-90deg) translateZ(var(--d));
}

.n3-flip:hover .n3-flip-box,
.n3-flip:focus-visible .n3-flip-box {
  transform: translateZ(calc(var(--d) * -1)) rotateX(90deg);
}

@media (prefers-reduced-motion: reduce) {
  .n3-flip-box {
    transition: none;
  }

  .n3-flip:hover .n3-flip-box,
  .n3-flip:focus-visible .n3-flip-box {
    transform: translateZ(calc(var(--d) * -1));
  }
}

/* ---------- Eyebrow dot ---------- */
.n3-dot {
  box-shadow: 0 0 0 4px rgb(255 122 47 / 0.14);
}

.n3-root[data-theme='dark'] .n3-dot {
  box-shadow: 0 0 0 4px rgb(255 122 47 / 0.24);
}

/* ---------- Intro ---------- */
.n3-rise {
  animation: n3-rise 700ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}

.n3-drop {
  animation: n3-drop 600ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
}

.n3-enter {
  animation: n3-enter 1100ms cubic-bezier(0.22, 1, 0.36, 1) 250ms backwards;
}

@keyframes n3-rise {
  from {
    opacity: 0;
    translate: 0 18px;
  }
}

@keyframes n3-drop {
  from {
    opacity: 0;
    translate: 0 -12px;
  }
}

@keyframes n3-enter {
  from {
    opacity: 0;
    scale: 0.97;
  }
}

@media (prefers-reduced-motion: reduce) {
  .n3-rise,
  .n3-drop,
  .n3-enter {
    animation: none;
  }
}

.n3-root[data-shatter-managed='true'] .n3-rise,
.n3-root[data-shatter-managed='true'] .n3-drop,
.n3-root[data-shatter-managed='true'] .n3-enter {
  animation: none !important;
}

/* ---------- Core motion ---------- */
@keyframes n3-float {
  from {
    transform: translateY(0);
  }
  to {
    transform: translateY(calc(var(--n3-float, 6) * -1px));
  }
}

.n3-float {
  animation: n3-float var(--n3-float-seconds, 6.5s) ease-in-out infinite alternate;
}

@keyframes n3-seam {
  from {
    opacity: 0.78;
  }
  to {
    opacity: 1;
  }
}

.n3-seam-pulse {
  animation: n3-seam 4.8s ease-in-out infinite alternate;
}

@media (prefers-reduced-motion: reduce) {
  .n3-float,
  .n3-seam-pulse {
    animation: none;
  }
}

/* ---------- Glass cards ---------- */
.n3-stage-card {
  border: 1px solid rgb(23 23 23 / 0.06);
  border-radius: 1.3em;
  background: rgb(255 255 255 / 0.82);
  box-shadow:
    0 1px 2px rgb(60 50 40 / 0.04),
    0 14px 34px -18px rgb(90 78 62 / 0.3),
    inset 0 1px 0 rgb(255 255 255 / 0.9);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  transition:
    border-color 300ms ease,
    box-shadow 300ms ease,
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 300ms ease;
}

.n3-stage-card:hover {
  transform: translateY(-2px);
}

.n3-stage-card-lit {
  border-color: rgb(255 122 47 / 0.38);
  box-shadow:
    0 1px 2px rgb(60 50 40 / 0.04),
    0 18px 38px -18px rgb(255 122 47 / 0.42),
    inset 0 1px 0 rgb(255 255 255 / 0.9);
}

.n3-root[data-theme='dark'] .n3-stage-card {
  border-color: rgb(243 241 236 / 0.09);
  background: rgb(28 26 23 / 0.84);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 0.35),
    0 16px 36px -18px rgb(0 0 0 / 0.75),
    inset 0 1px 0 rgb(255 255 255 / 0.06);
}

.n3-root[data-theme='dark'] .n3-stage-card-lit {
  border-color: rgb(255 122 47 / 0.55);
  box-shadow:
    0 1px 2px rgb(0 0 0 / 0.35),
    0 18px 40px -16px rgb(255 122 47 / 0.42),
    inset 0 1px 0 rgb(255 122 47 / 0.14);
}

@container (max-width: 640px) {
  .n3-stage-apps {
    display: none;
  }
}
`

export const CORE_PALETTE = {
  light: {
    side: ['#F3F1EB', '#E9E6DF', '#DAD6CD', '#E3DFD7'],
    sideShade: '#7C7566',
    sideShadeOpacity: '0.16',
    sideStroke: '#CFCBC1',
    bevel: ['#FFFFFF', '#E6E2DA'],
    bevelStroke: '#D9D6D0',
    top: ['#FFFFFF', '#F2EFE9'],
    topStroke: '#FFFFFF',
    grooveStroke: '#DAD6CE',
    inlay: ['#EFEBE4', '#FFFFFF'],
    inlayStroke: '#DDD9D1',
    inlayHighlight: '#FFFFFF',
    slot: ['#5F5A52', '#8E897F'],
    hole: ['#D9D5CC', '#F3F1EB'],
    holeStroke: '#C9C5BB',
    panelLine: '#A7A298',
    logoShadow: '#6E6556',
    shadowBlur: '#8A8377',
    shadowCore: '#5D574D',
    plateShadow: '#FFFFFF',
    plateText: '#CBC6BC',
    plateTextMain: '#FF8C4D',
    orbitStroke: '#D9D6D0',
    backdropGlass: '0.7',
    backdropGlassEnd: '0.12',
    backdropStroke: '#E3E0D9',
    backdropNodeFill: '#FFFFFF',
    backdropNodeStroke: '#CFCBC1',
    techStroke: '#C9C5BC',
    floorGrid: '#D3CFC6',
    connectorLine: '#CFCAC1',
    connectorDot: '#A8A399'
  },
  dark: {
    side: ['#272420', '#201D1A', '#171512', '#1D1B18'],
    sideShade: '#000000',
    sideShadeOpacity: '0.38',
    sideStroke: '#38332C',
    bevel: ['#3E3932', '#23201C'],
    bevelStroke: '#38332D',
    top: ['#2C2924', '#1E1C19'],
    topStroke: '#4A443C',
    grooveStroke: '#3B3630',
    inlay: ['#191714', '#26231F'],
    inlayStroke: '#3A352E',
    inlayHighlight: '#474139',
    slot: ['#0E0D0B', '#282520'],
    hole: ['#141210', '#2D2A24'],
    holeStroke: '#423D36',
    panelLine: '#5B554B',
    logoShadow: '#000000',
    shadowBlur: '#000000',
    shadowCore: '#000000',
    plateShadow: '#0D0C0A',
    plateText: '#6F695E',
    plateTextMain: '#FF9A5F',
    orbitStroke: '#3A352F',
    backdropGlass: '0.09',
    backdropGlassEnd: '0.02',
    backdropStroke: '#332E28',
    backdropNodeFill: '#24211D',
    backdropNodeStroke: '#48423A',
    techStroke: '#423D36',
    floorGrid: '#2F2B25',
    connectorLine: '#453F38',
    connectorDot: '#6C655B'
  }
} as const

export type CorePalette = (typeof CORE_PALETTE)['light'] | (typeof CORE_PALETTE)['dark']

const subscribeNoop = () => () => {}
export const useIsMounted = () => useSyncExternalStore(subscribeNoop, () => true, () => false)

// Four-leaf Syntra pinwheel mark
const LEAF = 'M11 0H19A3 3 0 0 1 22 3V11A11 11 0 0 1 11 22H3A3 3 0 0 1 0 19V11A11 11 0 0 1 11 0Z'
const TURNS = [0, 90, 180, 270]
const OPACITY = [1, 0.9, 0.8, 0.9]

type SyntraLeavesProps = { fill: string; fades?: boolean; stroke?: string }

export const SyntraLeaves = ({ fill, fades = false, stroke }: SyntraLeavesProps) => (
  <>
    {TURNS.map((turn, i) => (
      <path
        key={turn}
        d={LEAF}
        transform={`rotate(${turn}) translate(-25 -25)`}
        fill={fill}
        stroke={stroke}
        strokeWidth={stroke ? 0.6 : undefined}
        opacity={fades ? OPACITY[i] : 1}
      />
    ))}
  </>
)

export const SyntraMark = (props: SVGProps<SVGSVGElement>) => {
  const gradId = `n3-mark-${useId().replace(/[^\w-]/g, '')}`

  return (
    <svg viewBox='-27 -27 54 54' aria-hidden {...props}>
      <defs>
        <linearGradient id={gradId} x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stopColor='#FF9A5C' />
          <stop offset='1' stopColor='#FF7A2F' />
        </linearGradient>
      </defs>
      <SyntraLeaves fill={`url(#${gradId})`} fades />
    </svg>
  )
}

export const FlipLabel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className='n3-flip-box'>
    <span className={`n3-flip-face ${className ?? ''}`}>{children}</span>
    <span aria-hidden className={`n3-flip-face n3-flip-back ${className ?? ''}`}>
      {children}
    </span>
  </span>
)

type ThemeToggleButtonProps = {
  mode: 'light' | 'dark'
  onToggle: () => void
  reduce: boolean
}

export const ThemeToggleButton = ({ mode, onToggle, reduce }: ThemeToggleButtonProps) => (
  <m.button
    type='button'
    onClick={onToggle}
    whileHover={reduce ? undefined : { scale: 1.06 }}
    whileTap={reduce ? undefined : { scale: 0.92 }}
    aria-label={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
    title={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
    className='border-(color:--color-n3-line) bg-(color:--color-n3-secondary-bg) hover:bg-(color:--color-n3-secondary-hover) hover:border-(color:--color-n3-accent) text-(color:--color-n3-ink) focus-visible:outline-(color:--color-n3-accent) grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 sm:size-11'
  >
    <AnimatePresence mode='wait' initial={false}>
      {mode === 'dark' ? (
        <m.span
          key='sun'
          initial={reduce ? false : { opacity: 0, rotate: -45, scale: 0.8 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, rotate: 45, scale: 0.8 }}
          transition={{ duration: 0.18, ease: SYNTRA_EASE }}
          className='grid place-items-center'
        >
          <Sun className='text-(color:--color-n3-accent) size-[18px]' strokeWidth={1.8} />
        </m.span>
      ) : (
        <m.span
          key='moon'
          initial={reduce ? false : { opacity: 0, rotate: 45, scale: 0.8 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, rotate: -45, scale: 0.8 }}
          transition={{ duration: 0.18, ease: SYNTRA_EASE }}
          className='grid place-items-center'
        >
          <Moon className='size-[18px]' strokeWidth={1.8} />
        </m.span>
      )}
    </AnimatePresence>
  </m.button>
)

// Isometric floor grid with cursor-tracked orange spotlight
const CELL = { w: 84, h: 48 }
const DEFAULT_SPOT = 340

type SyntraFloorGridProps = SVGProps<SVGSVGElement> & { id: string; stroke?: string; strokeWidth?: number }

export const SyntraFloorGrid = ({ id, stroke = '#D3CFC6', strokeWidth = 0.8, ...props }: SyntraFloorGridProps) => (
  <svg aria-hidden width='100%' height='100%' {...props}>
    <defs>
      <pattern id={id} width={CELL.w} height={CELL.h} patternUnits='userSpaceOnUse'>
        <path
          d={`M0 ${CELL.h / 2}L${CELL.w / 2} 0L${CELL.w} ${CELL.h / 2}M0 ${CELL.h / 2}L${CELL.w / 2} ${CELL.h}L${CELL.w} ${CELL.h / 2}`}
          fill='none'
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </pattern>
    </defs>
    <rect width='100%' height='100%' fill={`url(#${id})`} />
  </svg>
)

export const SyntraFloorSpotlight = ({
  gridStroke,
  wide = false,
  spotSize = DEFAULT_SPOT
}: {
  gridStroke: string
  wide?: boolean
  spotSize?: number
}) => {
  const ref = useRef<HTMLDivElement>(null)
  const spotRef = useRef<HTMLDivElement>(null)
  const litRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    const spot = spotRef.current
    const lit = litRef.current
    const section = el?.parentElement

    if (!el || !spot || !lit || !section) return

    const resize = new ResizeObserver(([entry]) => {
      lit.style.width = `${entry.contentRect.width}px`
      lit.style.height = `${entry.contentRect.height}px`
    })

    resize.observe(section)

    let frame = 0

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return

      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = section.getBoundingClientRect()
        const x = e.clientX - box.left - spotSize / 2
        const y = e.clientY - box.top - spotSize / 2

        spot.style.transform = `translate3d(${x}px, ${y}px, 0)`
        lit.style.transform = `translate3d(${-x}px, ${-y}px, 0)`
        el.dataset.spot = 'on'
      })
    }

    const handlePointerLeave = () => {
      cancelAnimationFrame(frame)
      el.dataset.spot = 'off'
    }

    section.addEventListener('pointermove', handlePointerMove)
    section.addEventListener('pointerleave', handlePointerLeave)

    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      section.removeEventListener('pointermove', handlePointerMove)
      section.removeEventListener('pointerleave', handlePointerLeave)
    }
  }, [spotSize])

  return (
    <div ref={ref} aria-hidden data-spot='off' className='pointer-events-none absolute inset-0 -z-10 overflow-hidden'>
      <SyntraFloorGrid
        id='n3-floor-cell'
        stroke={gridStroke}
        className={wide ? 'n3-floor n3-floor-wide absolute inset-0' : 'n3-floor absolute inset-0'}
      />
      <div ref={spotRef} style={{ width: spotSize, height: spotSize }} className='n3-floor-spot'>
        <div ref={litRef} className={wide ? 'n3-floor-wide-lit' : 'n3-floor-lit'}>
          <SyntraFloorGrid id='n3-floor-cell-lit' stroke={SYNTRA_ORANGE} strokeWidth={1} className='block size-full' />
        </div>
      </div>
    </div>
  )
}

const BACKDROP_NODES: [number, number][] = [
  [118, 132],
  [318, 82],
  [690, 96],
  [884, 188],
  [936, 470],
  [70, 512],
  [150, 858],
  [850, 846]
]

export const SyntraDepthBackdrop = ({ palette, ...props }: SVGProps<SVGSVGElement> & { palette: CorePalette }) => (
  <svg viewBox='0 0 1000 1000' aria-hidden {...props}>
    <defs>
      <linearGradient id='n3-glass' x1='0' y1='0' x2='1' y2='1'>
        <stop offset='0' stopColor='#fff' stopOpacity={palette.backdropGlass} />
        <stop offset='1' stopColor='#fff' stopOpacity={palette.backdropGlassEnd} />
      </linearGradient>
    </defs>

    <g fill='url(#n3-glass)' stroke={palette.backdropStroke} strokeWidth='1' opacity='0.45'>
      <rect width='290' height='250' rx='22' transform='matrix(0.866 -0.5 0 1 232 300)' />
      <rect width='290' height='250' rx='22' transform='matrix(0.866 0.5 0 1 520 150)' />
    </g>

    <g fill={palette.backdropNodeFill} stroke={palette.backdropNodeStroke} strokeWidth='1'>
      {BACKDROP_NODES.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 4 : 3} opacity='0.85' />
      ))}
    </g>
  </svg>
)

const TECH_DOTS = Array.from({ length: 26 }, (_, i) => {
  const a = (i * 137.5 * Math.PI) / 180
  const r = 160 + ((i * 53) % 340)

  return [
    Math.round((500 + r * Math.cos(a) * 1.02) * 100) / 100,
    Math.round((500 + r * Math.sin(a) * 0.57 * 1.6) * 100) / 100,
    0.8 + (i % 3) * 0.5
  ] as const
})

export const SyntraTechnicalBackdrop = ({ stroke, ...props }: SVGProps<SVGSVGElement> & { stroke: string }) => (
  <svg viewBox='0 0 1000 1000' aria-hidden {...props}>
    <defs>
      <linearGradient id='n3-axis-v' x1='0' y1='0' x2='0' y2='1'>
        <stop offset='0' stopColor={stroke} stopOpacity='0' />
        <stop offset='0.5' stopColor={stroke} stopOpacity='0.45' />
        <stop offset='1' stopColor={stroke} stopOpacity='0' />
      </linearGradient>
      <linearGradient id='n3-axis-h' x1='0' y1='0' x2='1' y2='0'>
        <stop offset='0' stopColor={stroke} stopOpacity='0' />
        <stop offset='0.5' stopColor={stroke} stopOpacity='0.7' />
        <stop offset='1' stopColor={stroke} stopOpacity='0' />
      </linearGradient>
    </defs>

    <rect x={499.5} y='110' width='1' height='780' fill='url(#n3-axis-v)' />
    <rect x='70' y={499.5} width='860' height='1' fill='url(#n3-axis-h)' />

    <g fill={stroke}>
      {TECH_DOTS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} opacity={0.35 + (i % 4) * 0.12} />
      ))}
    </g>

    <g stroke={stroke} strokeWidth='1' opacity='0.5'>
      {(
        [
          [212, 292],
          [790, 690],
          [860, 430],
          [150, 560]
        ] as const
      ).map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x - 5} ${y}h10M${x} ${y - 5}v10`} />
      ))}
    </g>
  </svg>
)
