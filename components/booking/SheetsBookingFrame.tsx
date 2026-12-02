'use client'

import { useEffect, useRef, useState } from 'react'

type Props = {
  /** Full src for the static booking app, built on the server. */
  src: string
}

/**
 * Shows the Google Sheets booking app (public/booking/index.html) inside the site.
 *
 * The booking app runs in its own iframe so its styles and scripts cannot clash
 * with the rest of the site. It tells us how tall it is, so the frame grows with
 * the content and the visitor only ever sees one scrollbar. Only messages from
 * our own origin are trusted.
 */
export function SheetsBookingFrame({ src }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(760)

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      if (event.source !== frameRef.current?.contentWindow) return
      const data = event.data as { headz?: string; value?: number } | null
      if (!data || typeof data !== 'object') return
      if (data.headz === 'height' && typeof data.value === 'number' && data.value > 200) {
        setHeight(Math.min(data.value, 4000))
      }
      if (data.headz === 'top') {
        frameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return (
    <iframe
      ref={frameRef}
      src={src}
      title="Book an appointment at Headz Ain't Ready"
      className="block w-full border-0"
      style={{ height }}
      loading="eager"
    />
  )
}
