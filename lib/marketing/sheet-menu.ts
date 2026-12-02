import {
  getPublishedFallbackPrices,
  getPublishedFallbackTeam,
  type MarketingBarberCard,
  type MarketingPriceRow,
} from '@/lib/marketing/home-fallbacks'

/**
 * Homepage team and price list, read from the Google Sheet through the booking API
 * (Booking Services tab and Barber Hours tab). Edit the Sheet and the site follows
 * within a minute. If the API is not set up or is down, the last published copy in
 * home-fallbacks.ts is shown instead, so the homepage never comes up empty.
 */

type SheetConfig = {
  menu?: { name: string; minutes: number; price: number; description: string }[]
  barbers?: { name: string; title: string; photo: string }[]
}

export type HomeMenu = {
  team: MarketingBarberCard[]
  prices: MarketingPriceRow[]
  /** True when the data came from the Sheet, false when the built-in copy was used. */
  live: boolean
}

function bookingApiUrl(): string {
  return (process.env.BOOKING_API_URL || process.env.NEXT_PUBLIC_BOOKING_API_URL || '').trim()
}

async function fetchSheetConfig(): Promise<SheetConfig | null> {
  const api = bookingApiUrl()
  if (!api) return null
  try {
    const res = await fetch(`${api}?action=config`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { ok?: boolean; data?: SheetConfig }
    return body.ok && body.data ? body.data : null
  } catch (error) {
    console.error('Home menu: could not read the booking Sheet', error)
    return null
  }
}

export async function getHomeMenu(): Promise<HomeMenu> {
  const config = await fetchSheetConfig()

  const prices: MarketingPriceRow[] =
    config?.menu && config.menu.length > 0
      ? config.menu.map((m, i) => ({
          id: `sheet-svc-${i}`,
          name: m.name,
          description: m.description || null,
          price: String(m.price),
          // A price of 0 in the Sheet means "ask the barber".
          priceDisplayOverride: m.price > 0 ? null : 'Price varies',
          durationMinutes: m.minutes,
        }))
      : getPublishedFallbackPrices()

  const team: MarketingBarberCard[] =
    config?.barbers && config.barbers.length > 0
      ? config.barbers.map((b, i) => ({
          id: `sheet-barber-${i}`,
          name: b.name,
          title: b.title || 'Master Barber',
          avatarUrl: b.photo || null,
        }))
      : getPublishedFallbackTeam()

  return { team, prices, live: Boolean(config) }
}
