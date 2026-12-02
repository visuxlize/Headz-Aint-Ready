'use client'

import { createElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

export type RevealVariant = 'up' | 'left' | 'right' | 'scale' | 'blur'

/** Where an element sits before it appears. Each variant moves a different way. */
const HIDDEN: Record<RevealVariant, string> = {
  up: 'translate-y-8',
  left: '-translate-x-10',
  right: 'translate-x-10',
  scale: 'scale-90',
  blur: 'translate-y-4 blur-md',
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * True once the element has scrolled into view (and stays true).
 * With reduced motion turned on in the visitor's system, it is true straight away.
 */
function useInView<T extends Element>(rootMargin = '0px 0px -8% 0px') {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)

  useLayoutEffect(() => {
    if (prefersReducedMotion()) setSeen(true)
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true)
          io.disconnect()
        }
      },
      { threshold: 0.12, rootMargin }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [seen, rootMargin])

  return { ref, seen }
}

type RevealProps = {
  children: ReactNode
  className?: string
  /** Wait this long after scrolling into view. Use index * 70 to stagger a list. */
  delayMs?: number
  variant?: RevealVariant
  as?: 'div' | 'li' | 'article' | 'section'
}

/**
 * Fades an element in as it scrolls into view. Pick a variant for how it arrives and use
 * delayMs to stagger neighbours, for example a row of barbers or a grid of photos.
 */
export function Reveal({ children, className, delayMs = 0, variant = 'up', as = 'div' }: RevealProps) {
  const { ref, seen } = useInView<HTMLElement>()
  return createElement(
    as,
    {
      ref,
      className: cn(
        'transition-[opacity,transform,filter] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform',
        seen ? 'translate-x-0 translate-y-0 scale-100 opacity-100 blur-0' : cn('opacity-0', HIDDEN[variant]),
        'motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:blur-0 motion-reduce:transition-none',
        className
      ),
      style: { transitionDelay: seen ? `${delayMs}ms` : '0ms' },
    },
    children
  )
}

type DrawRuleProps = {
  className?: string
  /** 'center' for centered headings, 'left' for left aligned ones. */
  align?: 'center' | 'left'
}

/** A short red rule that draws itself under a heading when it scrolls into view. */
export function DrawRule({ className, align = 'center' }: DrawRuleProps) {
  const { ref, seen } = useInView<HTMLSpanElement>('0px 0px -4% 0px')
  return (
    <span
      ref={ref}
      aria-hidden
      className={cn(
        'block h-[3px] w-16 rounded-full bg-headz-red transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]',
        align === 'center' ? 'mx-auto origin-center' : 'origin-left',
        seen ? 'scale-x-100' : 'scale-x-0',
        'motion-reduce:scale-x-100 motion-reduce:transition-none',
        className
      )}
    />
  )
}

/** A slim red bar at the very top of the page that fills as you scroll down. */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (prefersReducedMotion()) return
    let frame = 0
    const update = () => {
      frame = 0
      const doc = document.documentElement
      const max = doc.scrollHeight - doc.clientHeight
      const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      if (barRef.current) barRef.current.style.transform = `scaleX(${pct})`
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] motion-reduce:hidden" aria-hidden>
      <div
        ref={barRef}
        className="h-full origin-left bg-headz-red shadow-[0_0_10px_rgba(196,30,58,0.6)]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  )
}

/** Thin barber pole stripe that slowly slides. Used as a divider between sections. */
export function PoleDivider({ className }: { className?: string }) {
  return <div className={cn('headz-pole', className)} aria-hidden />
}
