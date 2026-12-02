'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'
import { useInView } from '@/components/marketing/Reveal'

function reduced(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

type SplitHeadingProps = {
  text: string
  className?: string
  as?: 'h2' | 'h3'
  /** Wait this long after scrolling into view. */
  delayMs?: number
}

/**
 * A heading whose words slide up out of a mask one by one when it scrolls into view.
 * The full text sits in aria-label so screen readers read it as one sentence.
 */
export function SplitHeading({ text, className, as: Tag = 'h2', delayMs = 0 }: SplitHeadingProps) {
  const { ref, seen } = useInView<HTMLHeadingElement>()
  const words = text.split(' ')
  return (
    <Tag ref={ref} aria-label={text} className={cn(seen && 'split-seen', className)}>
      {words.map((w, i) => (
        <span key={`${w}-${i}`} className="split-word" aria-hidden>
          <span style={{ transitionDelay: `${delayMs + i * 70}ms` }}>{w}</span>
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  )
}

type CountUpProps = {
  to: number
  suffix?: string
  durationMs?: number
  className?: string
}

/** A number that counts up from zero the first time it scrolls into view. */
export function CountUp({ to, suffix = '', durationMs = 1600, className }: CountUpProps) {
  const { ref, seen } = useInView<HTMLSpanElement>()
  const [value, setValue] = useState(to)
  const armed = useRef(false)

  // Start at zero only once we know JS is running, so no-JS visitors still see the real number.
  useEffect(() => {
    if (reduced()) return
    armed.current = true
    setValue(0)
  }, [])

  useEffect(() => {
    if (!seen || !armed.current) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - t, 4)
      setValue(Math.round(to * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [seen, to, durationMs])

  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {value}
      {suffix}
    </span>
  )
}

/** Wraps a dark section so a warm glow follows the cursor. Touch devices simply never see it. */
export function Spotlight({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el || reduced()) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - r.left}px`)
    el.style.setProperty('--my', `${e.clientY - r.top}px`)
    el.style.setProperty('--spot', '1')
  }
  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={() => ref.current?.style.setProperty('--spot', '0')}
      className={cn('spotlight relative', className)}
    >
      {children}
    </div>
  )
}

/** Card that leans toward the cursor in 3D. Resets on leave. */
export function Tilt({ children, className, max = 7 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el || reduced() || e.pointerType === 'touch') return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    el.style.transform = `perspective(900px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg) translateY(-4px)`
  }
  const reset = () => {
    if (ref.current) ref.current.style.transform = ''
  }
  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={reset}
      className={cn('transition-transform duration-300 ease-out will-change-transform', className)}
    >
      {children}
    </div>
  )
}

/** Adds a class once the element scrolls into view. Used for the clip wipes and price leaders. */
export function SeenClass({
  children,
  className,
  seenClass,
  style,
}: {
  children: ReactNode
  className?: string
  seenClass: string
  style?: CSSProperties
}) {
  const { ref, seen } = useInView<HTMLDivElement>()
  return (
    <div ref={ref} className={cn(className, seen && seenClass)} style={style}>
      {children}
    </div>
  )
}

const HOURS: Record<number, [number, number]> = {
  0: [10 * 60, 18 * 60],
  1: [9.5 * 60, 19 * 60],
  2: [9.5 * 60, 19 * 60],
  3: [9.5 * 60, 19 * 60],
  4: [9.5 * 60, 19 * 60],
  5: [9.5 * 60, 19 * 60],
  6: [9.5 * 60, 19 * 60],
}

/** "Open now" or "Closed" pill, worked out from the shop hours in New York time. */
export function OpenNow({ className, dark = false }: { className?: string; dark?: boolean }) {
  const [open, setOpen] = useState<boolean | null>(null)

  useEffect(() => {
    const compute = () => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
      }).formatToParts(new Date())
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
      const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
      const mins = (parseInt(get('hour'), 10) % 24) * 60 + parseInt(get('minute'), 10)
      const [from, to] = HOURS[day] ?? HOURS[1]
      setOpen(mins >= from && mins < to)
    }
    compute()
    const id = setInterval(compute, 60_000)
    return () => clearInterval(id)
  }, [])

  if (open === null) return <span className={cn('inline-block h-7', className)} aria-hidden />
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em]',
        dark ? 'border-white/20 text-white' : 'border-black/15 text-headz-ink',
        className
      )}
    >
      <span
        className={cn('live-dot relative h-2 w-2 rounded-full', open ? 'bg-emerald-400' : 'bg-headz-red')}
        aria-hidden
      />
      {open ? 'Open now' : 'Closed right now'}
    </span>
  )
}
