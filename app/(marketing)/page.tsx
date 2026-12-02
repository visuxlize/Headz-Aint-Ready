import Link from 'next/link'
import Image from 'next/image'
import { getHomeMenu } from '@/lib/marketing/sheet-menu'
import { SITE } from '@/lib/site-config'
import { formatServicePriceDisplay } from '@/lib/services/format-service-price'
import { GOOGLE_READ_REVIEWS_URL, GOOGLE_WRITE_REVIEW_URL } from '@/lib/marketing/google-reviews'
import { formatServiceDurationLabel, marketingServiceDescription } from '@/lib/marketing/price-list-ui'
import { INSTAGRAM_PROFILE_URL, instagramGalleryPhotos } from '@/lib/marketing/instagram-gallery'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { DrawRule, Reveal } from '@/components/marketing/Reveal'
import { CityStrip } from '@/components/marketing/CityStrip'
import { CountUp, OpenNow, SeenClass, Spotlight, SplitHeading, Tilt } from '@/components/marketing/Motion'

/** Rebuilt at most once a minute so Sheet edits show up quickly without hitting Google on every visit. */
export const revalidate = 60

const REVIEWS = [
  {
    name: 'Carlos M.',
    role: 'Regular · Jackson Heights',
    text: "Been coming here since I was a kid. Real Queens institution. The barbers know their craft — fades are always clean and tight. Wouldn't go anywhere else.",
  },
  {
    name: 'David R.',
    role: 'Walk-in turned regular',
    text: 'Best shop in Jackson Heights, hands down. Walk in, get treated right, walk out looking fresh. Staff is professional and the vibe is always good.',
  },
  {
    name: 'Mike T.',
    role: 'Local · 5+ years',
    text: 'These guys have been cutting hair in this neighborhood for decades and it shows. Consistent, sharp, and always on point. Highly recommend.',
  },
  {
    name: 'Anthony L.',
    role: 'Parent · first cut',
    text: 'Brought my son here for his first cut. The barber was patient and did an amazing job. This is the kind of place you keep coming back to.',
  },
] as const

function RedCheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M13.5 4.5L6 12 2.5 8.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Public marketing homepage. The team and price list come from the Google Sheet
 * (see `lib/marketing/sheet-menu.ts`) and fall back to `lib/marketing/home-fallbacks.ts`.
 */
export default async function HomePage() {
  const { team: barbersList, prices: priceRows } = await getHomeMenu()

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <MarketingHero playfairClassName="font-headz-display" />

      {/* Dream Team – YouTube Short with dark cityscape */}
      <section data-header-dark className="relative py-20 px-4 sm:px-6 overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-50"
          style={{
            backgroundImage: "url('https://images.unsplash.com/photo-1518391846015-55a9cc003b25?w=1920')",
            filter: 'grayscale(1) brightness(0.4) contrast(1.1)',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/50 to-black/80" />
        <Reveal variant="blur" className="relative max-w-4xl mx-auto text-center">
          <h2 className="text-white font-light tracking-wide text-xl sm:text-2xl mb-1">A compilation of the</h2>
          <div className="w-16 h-px bg-white/50 mx-auto my-3" aria-hidden />
          <h3 className="font-headz-display text-3xl text-white sm:text-4xl md:text-5xl tracking-wide">Dream Team</h3>
          <div className="mt-10 flex justify-center">
            <div className="w-full max-w-[280px] sm:max-w-[320px] mx-auto">
              <div className="aspect-[9/16] w-full rounded-xl overflow-hidden shadow-2xl ring-2 ring-white/20 bg-black/30">
                <iframe
                  src="https://www.youtube.com/embed/N2OLh0p9XjE?start=2"
                  title="Headz Ain't Ready – We Are Queens"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; web-share"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* History, stats and reviews */}
      <section className="relative overflow-hidden bg-headz-paper px-4 py-20 sm:px-6 sm:py-24">
        <div
          className="drift pointer-events-none absolute -right-40 -top-32 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle_at_center,rgba(242,183,5,0.22),transparent_68%)]"
          aria-hidden
        />
        <div
          className="drift pointer-events-none absolute -left-32 bottom-0 h-[24rem] w-[24rem] rounded-full bg-[radial-gradient(circle_at_center,rgba(196,30,58,0.12),transparent_70%)]"
          aria-hidden
        />

        <div className="relative mx-auto max-w-7xl">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-headz-ink/15 ring-1 ring-headz-ink/15 lg:grid-cols-4">
            {[
              { n: 30, s: '+', label: 'Years in the chair' },
              { n: 1995, s: '', label: 'Doors open since' },
              { n: 7, s: '', label: 'Days a week' },
              { n: barbersList.length, s: '', label: 'Master barbers' },
            ].map((stat, i) => (
              <Reveal
                key={stat.label}
                variant="up"
                delayMs={i * 90}
                className="bg-headz-paper px-5 py-8 text-center sm:py-10"
              >
                <p className="font-headz-street text-5xl leading-none text-headz-ink sm:text-6xl">
                  <CountUp to={stat.n} suffix={stat.s} />
                </p>
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-headz-red">{stat.label}</p>
              </Reveal>
            ))}
          </div>

          <div className="mt-16 grid grid-cols-1 items-start gap-16 lg:grid-cols-2">
            <Reveal variant="left">
              <div className="mx-auto w-full max-w-md text-left lg:mx-0">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-headz-red">
                  OVER 30 YEARS IN...
                </p>
                <SplitHeading
                  text="The Industry"
                  className="font-headz-display mb-5 text-5xl text-headz-ink sm:text-6xl"
                />
                <p className="mb-10 text-base leading-relaxed text-headz-ink/85">
                  <strong>30 years</strong> plus of experience. Since <strong>1995</strong>, we have been the only
                  barbershop in Queens still standing strong. We have set trends over the years. From classic to modern
                  precision haircuts.
                  <span className="mt-2 block text-xl font-bold text-headz-ink">It&apos;s what we do!!!</span>
                </p>
                <div className="flex w-full flex-col gap-4">
                  {[
                    {
                      t: 'Open 7 Days',
                      d: 'Mon – Sat: 9:30am – 7:00pm · Sun: 10:00am – 6:00pm',
                    },
                    { t: 'Master Barbers', d: '& State of the art chairs' },
                  ].map((c) => (
                    <Tilt
                      key={c.t}
                      className="flex w-full min-w-0 items-start gap-4 rounded-2xl border border-headz-ink/10 bg-white/70 px-5 py-5 shadow-[0_10px_30px_-20px_rgba(16,16,15,0.5)] backdrop-blur-sm"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-headz-gold text-headz-ink shadow-md shadow-headz-gold/30">
                        <RedCheckIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <p className="font-semibold text-headz-ink">{c.t}</p>
                        <p className="mt-1 text-sm leading-snug text-headz-ink/60">{c.d}</p>
                      </div>
                    </Tilt>
                  ))}
                </div>
                <div className="mt-10 w-full space-y-3 border-t border-headz-ink/10 pt-10">
                  <a
                    href={GOOGLE_WRITE_REVIEW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-shine flex w-full items-center justify-center rounded-xl bg-headz-red px-5 py-3.5 text-center text-[13px] font-semibold uppercase tracking-[0.2em] text-white shadow-[0_8px_24px_-8px_rgba(196,30,58,0.6)] transition hover:-translate-y-0.5 active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-headz-red"
                  >
                    Write a review
                  </a>
                  <a
                    href={GOOGLE_READ_REVIEWS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center rounded-xl border-2 border-headz-ink px-5 py-3.5 text-center text-[13px] font-semibold uppercase tracking-[0.2em] text-headz-ink transition hover:bg-headz-ink hover:text-headz-paper active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-headz-ink"
                  >
                    Read reviews
                  </a>
                </div>
              </div>
            </Reveal>

            <div className="lg:pt-1">
              <Reveal variant="right" delayMs={80}>
                <h3 className="font-headz-display text-3xl text-headz-ink sm:text-4xl">
                  Why Jackson Heights trusts the chair
                </h3>
                <DrawRule align="left" className="mt-4 !bg-headz-gold" />
              </Reveal>
              <ul className="mt-9 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {REVIEWS.map((r, index) => (
                  <Reveal key={r.name} as="li" variant="up" delayMs={120 + index * 90} className="list-none">
                    <Tilt className="flex h-full flex-col rounded-xl border border-headz-ink/10 bg-white p-5 shadow-[0_14px_36px_-22px_rgba(16,16,15,0.55)]">
                      <p
                        className="text-[15px] leading-none tracking-tight text-headz-gold"
                        aria-label="5 out of 5 stars"
                      >
                        ★★★★★
                      </p>
                      <p className="mt-3 flex-1 text-[15px] leading-relaxed text-headz-ink/85">{r.text}</p>
                      <div className="mt-5 flex items-center gap-3 border-t border-headz-ink/10 pt-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-headz-ink text-xs font-bold text-headz-gold">
                          {r.name
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0 text-left">
                          <p className="truncate font-semibold text-headz-ink">{r.name}</p>
                          <p className="truncate text-sm text-headz-ink/55">{r.role}</p>
                        </div>
                      </div>
                    </Tilt>
                  </Reveal>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Services: dark band with a cursor spotlight */}
      <Spotlight className="overflow-hidden">
        <section
          id="services"
          data-header-dark
          className="relative scroll-mt-6 bg-headz-ink px-4 py-20 sm:px-6 sm:py-24"
        >
          <div
            className="drift pointer-events-none absolute -left-24 top-0 h-[26rem] w-[26rem] rounded-full bg-[radial-gradient(circle_at_center,rgba(196,30,58,0.35),transparent_68%)]"
            aria-hidden
          />
          <div className="relative mx-auto max-w-6xl">
            <Reveal className="flex flex-wrap items-center gap-4">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-headz-gold">The chair is open</p>
              <OpenNow dark />
            </Reveal>
            <SplitHeading
              text="Every age. Every texture."
              className="font-headz-display mt-4 text-4xl leading-tight text-headz-paper sm:text-6xl"
            />
            <Reveal delayMs={150}>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-headz-paper/70">
                Kids, adults, seniors, same shop standard. Book your service and barber in one flow, or walk in when the
                door&apos;s spinning.
              </p>
            </Reveal>
            <ul className="mt-12 grid list-none gap-4 p-0 md:grid-cols-3">
              {[
                {
                  k: 'Kids',
                  line: 'Patient hands, clean lines, confidence on the walk to school.',
                },
                {
                  k: 'Adults',
                  line: 'Fades, tapers, beards. Queens-level consistency every visit.',
                },
                {
                  k: 'Seniors',
                  line: 'Respectful pace, sharp finish, the dignity a long-time regular deserves.',
                },
              ].map(({ k, line }, i) => (
                <Reveal key={k} as="li" variant="up" delayMs={i * 120} className="list-none">
                  <Tilt className="group h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur-sm transition-colors duration-300 hover:border-headz-gold/60 hover:bg-white/[0.07]">
                    <span className="font-headz-street text-5xl leading-none text-headz-gold/90 transition-transform duration-500 group-hover:-translate-y-1">
                      0{i + 1}
                    </span>
                    <p className="font-headz-display mt-5 text-2xl text-headz-paper">{k}</p>
                    <p className="mt-2 text-sm leading-relaxed text-headz-paper/65">{line}</p>
                  </Tilt>
                </Reveal>
              ))}
            </ul>
            <Reveal delayMs={200} className="mt-12 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <Link
                href="/book"
                className="btn-shine inline-flex min-h-[3.25rem] items-center justify-center rounded-sm bg-headz-red px-10 py-3.5 text-center text-sm font-semibold uppercase tracking-widest text-white shadow-[0_10px_30px_-10px_rgba(196,30,58,0.8)] transition hover:-translate-y-0.5 hover:bg-[var(--headz-red-dark)]"
              >
                Book your cut
              </Link>
              <Link href="#prices" className="link-grow text-sm font-medium text-headz-gold">
                Browse full price list
              </Link>
            </Reveal>
          </div>
        </section>
      </Spotlight>

      <CityStrip />

      {/* Team: centered row that stays centered whatever the headcount */}
      <section id="team" className="relative overflow-hidden bg-headz-concrete px-3 py-16 sm:px-5 sm:py-24 md:px-6">
        <div className="mx-auto max-w-7xl">
          <SplitHeading
            text="The Dream Team"
            className="font-headz-display mb-3 text-center text-4xl text-headz-ink sm:text-5xl"
          />
          <DrawRule className="mb-5 !bg-headz-red" />
          <Reveal delayMs={100}>
            <p className="mx-auto mb-12 max-w-xl text-center text-sm text-headz-ink/65 sm:mb-14 sm:text-base">
              Headz Ain&apos;t Ready Master Barbers. Pick your favorite when you book.
            </p>
          </Reveal>
          <div className="mx-auto flex w-full flex-wrap justify-center gap-x-3 gap-y-8 sm:gap-x-5 md:gap-x-7 lg:gap-x-9">
            {barbersList.map((barber, index) => (
              <Reveal
                key={barber.id}
                variant="scale"
                delayMs={index * 90}
                className="group w-[28%] min-w-0 sm:w-[21%] md:w-[15%] lg:w-[13.5%] lg:max-w-[168px]"
              >
                <div
                  className="float-slow flex flex-col items-center text-center"
                  style={{ animationDelay: `${(index % 5) * -1.1}s` }}
                >
                  <div className="relative mb-2 aspect-square w-full overflow-hidden rounded-full bg-headz-ink/10 ring-0 ring-headz-gold ring-offset-4 ring-offset-[var(--headz-concrete)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:shadow-[0_22px_34px_-14px_rgba(16,16,15,0.6)] group-hover:ring-[4px] group-focus-within:ring-[4px] sm:mb-3">
                    {barber.avatarUrl ? (
                      <Image
                        src={barber.avatarUrl}
                        alt={barber.name}
                        fill
                        sizes="(max-width: 640px) 28vw, (max-width: 1024px) 15vw, 170px"
                        unoptimized={barber.avatarUrl.startsWith('http')}
                        className="object-cover grayscale-[35%] transition duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:grayscale-0"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-headz-ink">
                        <span className="font-headz-street leading-none tracking-wide text-headz-gold [font-size:clamp(1.4rem,6vw,2.75rem)]">
                          {barber.name
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase() || '?'}
                        </span>
                      </div>
                    )}
                  </div>
                  <h3 className="w-full truncate px-0.5 text-sm font-semibold leading-tight text-headz-ink transition-colors duration-300 group-hover:text-headz-red md:text-base">
                    {barber.name}
                  </h3>
                  <span
                    aria-hidden
                    className="mt-1 block h-0.5 w-0 bg-headz-red transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:w-8"
                  />
                  <p className="mt-1 text-xs leading-tight text-headz-ink/60 md:text-[0.8rem]">
                    {barber.title || 'Master Barber'}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Price list + gallery */}
      <Spotlight className="overflow-hidden">
        <section id="prices" data-header-dark className="relative bg-headz-ink px-4 py-20 sm:px-6 sm:py-24">
          <div
            className="drift pointer-events-none absolute -right-32 top-20 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle_at_center,rgba(242,183,5,0.16),transparent_68%)]"
            aria-hidden
          />
          <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-start gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-x-12">
            <div className="min-w-0 w-full text-left">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-headz-gold">
                Rates &amp; timing
              </p>
              <SplitHeading
                text="Price list"
                className="font-headz-display mb-3 text-4xl leading-tight text-headz-paper sm:text-5xl"
              />
              <DrawRule align="left" className="mb-5 !bg-headz-gold" />
              <p className="mb-10 max-w-xl text-sm leading-relaxed text-headz-paper/65">
                Straight from the chair. Every service gets a line, a little context, and the time we lock in for you.
              </p>
              <div className="w-full max-w-none divide-y divide-white/10 border-t border-white/10">
                {priceRows.map((row, i) => (
                  <Reveal
                    key={row.id}
                    as="article"
                    delayMs={Math.min(i, 8) * 60}
                    className="group py-6 transition-[padding] duration-300 hover:pl-3"
                  >
                    <SeenClass seenClass="leader-seen">
                      <div className="flex items-baseline gap-3">
                        <h3 className="text-lg font-semibold tracking-tight text-headz-paper transition-colors duration-300 group-hover:text-headz-gold">
                          {row.name}
                        </h3>
                        <span className="leader" aria-hidden />
                        <span className="font-headz-street text-2xl tabular-nums tracking-wide text-headz-gold">
                          {formatServicePriceDisplay(row)}
                        </span>
                      </div>
                    </SeenClass>
                    <p className="mt-2 max-w-xl text-[15px] italic leading-relaxed text-headz-paper/55">
                      {marketingServiceDescription(row)}
                    </p>
                    <p className="mt-2 text-[13px] uppercase tracking-[0.14em] tabular-nums text-headz-paper/45">
                      {formatServiceDurationLabel(row.durationMinutes)}
                    </p>
                  </Reveal>
                ))}
              </div>
              <div className="mt-8 border-t border-white/10 pt-6 text-sm text-headz-paper/55">
                <p>{SITE.hoursShort}</p>
              </div>
            </div>

            <div className="flex min-w-0 w-full flex-col text-left">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-headz-gold">
                Fresh out the chair
              </p>
              <SplitHeading
                text="The Work"
                className="font-headz-display mb-3 text-4xl leading-tight text-headz-paper sm:text-5xl"
              />
              <DrawRule align="left" className="mb-5 !bg-headz-gold" />
              <p className="mb-10 max-w-xl text-sm leading-relaxed text-headz-paper/65">
                Stills from our{' '}
                <a
                  href={INSTAGRAM_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-grow font-medium text-headz-gold"
                >
                  Instagram @headzaintready.nyc
                </a>
                . Tap a photo to open the original post. Follow for lineups, reels, and shop drops.
              </p>
              <div className="grid w-full grid-cols-2 gap-2 sm:gap-2.5 md:gap-3">
                {instagramGalleryPhotos.map((item, i) => (
                  <SeenClass key={item.postUrl} className="min-w-0" seenClass="is-seen">
                    <div className="wipe" style={{ transitionDelay: `${(i % 4) * 110}ms` }}>
                      <a
                        href={item.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative block aspect-[4/5] w-full min-w-0 overflow-hidden rounded-sm bg-neutral-800 ring-1 ring-white/10 transition duration-300 hover:ring-headz-gold/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-headz-gold"
                      >
                        <Image
                          src={item.src}
                          alt={item.alt}
                          fill
                          className="object-cover object-center grayscale-[30%] transition duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.08] group-hover:grayscale-0"
                          sizes="(max-width: 1024px) 45vw, 360px"
                          unoptimized
                        />
                        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent px-1 py-2 text-center text-[8px] font-semibold uppercase tracking-wider text-headz-gold opacity-0 transition group-hover:opacity-100 sm:text-[9px] sm:py-2.5">
                          Open in Instagram
                        </span>
                      </a>
                    </div>
                  </SeenClass>
                ))}
              </div>
            </div>
          </div>
        </section>
      </Spotlight>

      <CityStrip />

      {/* Contact: loud red band */}
      <section
        id="contact"
        data-header-dark
        className="relative overflow-hidden bg-headz-red px-4 py-20 sm:px-6 sm:py-24"
      >
        <div
          className="drift pointer-events-none absolute -left-20 -top-20 h-[26rem] w-[26rem] rounded-full bg-[radial-gradient(circle_at_center,rgba(242,183,5,0.35),transparent_68%)]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-6xl text-center">
          <SplitHeading
            text="Come through."
            className="font-headz-street text-6xl leading-none tracking-wide text-white sm:text-8xl"
          />
          <Reveal delayMs={150} className="mt-5 flex justify-center">
            <OpenNow dark />
          </Reveal>
          <div className="mt-10 flex flex-col justify-center gap-6 text-center sm:flex-row sm:gap-12">
            <Reveal delayMs={0}>
              <a href={`tel:${SITE.phoneTel}`} className="link-grow text-lg font-semibold text-white">
                {SITE.phone}
              </a>
            </Reveal>
            <Reveal delayMs={90}>
              <a href={`mailto:${SITE.email}`} className="link-grow text-lg font-semibold text-white">
                {SITE.email}
              </a>
            </Reveal>
            <Reveal delayMs={180}>
              <a
                href={SITE.addressUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="link-grow text-lg font-semibold text-white"
              >
                {SITE.address}
              </a>
            </Reveal>
          </div>
          <Reveal delayMs={260}>
            <p className="mt-6 text-sm text-white/80">{SITE.hours}</p>
          </Reveal>
        </div>
      </section>
    </div>
  )
}
