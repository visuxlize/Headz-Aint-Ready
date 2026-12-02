import { SheetsBookingFrame } from '@/components/booking/SheetsBookingFrame'

export const metadata = {
  title: "Book | Headz Ain't Ready",
  description: "Pick a service and a barber, then choose a time. Headz Ain't Ready, Jackson Heights, Queens.",
}

type SearchParams = Promise<{ manage?: string | string[]; cancel?: string | string[] }>

/**
 * Booking page. The booking app itself lives in public/booking/index.html and
 * talks to a Google Apps Script web app (the Google Sheet is the database).
 *
 * Set BOOKING_API_URL (or NEXT_PUBLIC_BOOKING_API_URL) in Vercel for Production AND Preview, then redeploy, to the Apps Script web app URL (ends in /exec).
 * With no value the page runs in demo mode with sample data and saves nothing,
 * which keeps preview deployments safe.
 *
 * The link in the customer email is  /book?manage=TOKEN  and opens their booking.
 */
export default async function BookPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams
  const pick = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) || ''
  const token = pick(sp.manage) || pick(sp.cancel)

  const query = new URLSearchParams({ embed: '1' })
  const api = (process.env.BOOKING_API_URL || process.env.NEXT_PUBLIC_BOOKING_API_URL || '').trim()
  if (api) query.set('api', api)
  // Tokens are 32 hex characters. Anything else is ignored.
  if (/^[A-Za-z0-9_-]{8,64}$/.test(token)) query.set('manage', token)

  return (
    <main className="min-h-[70vh] bg-headz-cream">
      <div className="mx-auto max-w-6xl px-0 sm:px-4">
        <SheetsBookingFrame src={`/booking/index.html?${query.toString()}`} />
      </div>
    </main>
  )
}
