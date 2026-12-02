'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useEffect, useCallback } from 'react'

const LOGO_URL = '/headz-logo.png'

const nav = [
  { href: '/', label: 'Home' },
  { href: '/#services', label: 'Services' },
  { href: '/#team', label: 'Team' },
  { href: '/#prices', label: 'Prices' },
  { href: '/book', label: 'Book' },
  { href: '/#contact', label: 'Contact' },
]

const AT_TOP_THRESHOLD = 8

export function Header() {
  const pathname = usePathname()
  const [atTop, setAtTop] = useState(true)

  const update = useCallback(() => {
    const scrollY = typeof window !== 'undefined' ? window.scrollY : 0
    setAtTop(scrollY < AT_TOP_THRESHOLD)
  }, [])

  useEffect(() => {
    update()
    const raf = requestAnimationFrame(() => update())
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [update, pathname])

  useEffect(() => {
    const t = setTimeout(update, 50)
    return () => clearTimeout(t)
  }, [pathname, update])

  // The header always uses the logo's navy so the logo sits on its own color with no visible box.
  const linkClass =
    'link-grow text-sm font-headz-display tracking-wide text-headz-paper/85 transition-colors duration-200 hover:text-white'

  return (
    <header
      className={`sticky top-0 z-50 border-b bg-headz-ink transition-[border-color] duration-300 ${
        atTop ? 'border-transparent' : 'border-white/10'
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex justify-between items-center h-[4.5rem]">
        <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="Headz Ain't Ready home">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static logo, no optimizer needed */}
          <img src={LOGO_URL} alt="" className="logo-blend h-16 w-auto max-w-[170px] object-contain transition-transform duration-300 hover:scale-105" />
        </Link>
        <nav className="hidden md:flex items-center gap-8">
          {nav.map(({ href, label }) =>
            label === 'Book' ? (
              <Link
                key={href}
                href="/book"
                className={linkClass}
              >
                {label}
              </Link>
            ) : (
              <Link key={href} href={href} className={linkClass}>
                {label}
              </Link>
            )
          )}
          <Link
            href="/book"
            className="btn-shine bg-headz-red hover:bg-headz-redDark font-headz-display text-sm tracking-wide text-white px-4 py-2 rounded transition"
          >
            Book Now
          </Link>
        </nav>
        <div className="md:hidden flex items-center gap-4">
          <Link
            href="/book"
            className="bg-headz-red font-headz-display text-sm tracking-wide text-white px-3 py-1.5 rounded"
          >
            Book
          </Link>
        </div>
      </div>
    </header>
  )
}
