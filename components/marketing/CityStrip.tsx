import { cn } from '@/lib/utils/cn'

/** One subway style bullet. Monochrome, except the R which is yellow like the real one. */
function Bullet({ line }: { line: string }) {
  return (
    <span className={cn('city-bullet', line === 'R' && 'city-bullet-r')} aria-hidden>
      {line}
    </span>
  )
}

const ITEMS: ({ text: string } | { line: string })[] = [
  { text: 'Queens, NYC' },
  { line: '7' },
  { text: 'Est. 1995' },
  { line: 'E' },
  { text: '81-13 37th Ave' },
  { line: 'F' },
  { text: 'Jackson Heights' },
  { line: 'M' },
  { text: "Headz Ain't Ready" },
  { line: 'R' },
  { text: '30+ years on the block' },
  { line: '7' },
]

/**
 * Grimy divider with a slow ticker of Queens facts and subway bullets.
 * Torn edges, film grain and scuffed lettering. Pure CSS, no scripts.
 */
export function CityStrip({ className }: { className?: string }) {
  const run = ITEMS.map((item, i) =>
    'text' in item ? (
      <span key={i} className="city-text">
        {item.text}
      </span>
    ) : (
      <Bullet key={i} line={item.line} />
    )
  )
  return (
    <div className={cn('city-strip', className)} role="presentation">
      <div className="city-track" aria-hidden>
        <div className="city-run">{run}</div>
        <div className="city-run">{run}</div>
      </div>
    </div>
  )
}
