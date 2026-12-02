/**
 * HEADZ AIN'T READY - Booking backend (Google Sheets + Apps Script + Google Calendar)
 *
 * SETUP (about 10 minutes)
 *   1. Create a NEW Google Sheet named "Headz Booking" (separate from the ticket log).
 *      Best if the SHOP OWNER's Google account owns it, so the calendars land in their account.
 *   2. Extensions > Apps Script. Delete the starter code, paste this whole file, Save.
 *   2b. Set "Reply-to email" on the Booking Settings tab to the shop inbox, so customer replies go there.
 *   3. Pick `setupBookingSheets` in the function dropdown and press Run.
 *      Approve the permissions prompt (it asks for Sheets, Mail and Calendar access).
 *   4. Deploy > New deployment > type: Web app.
 *        Execute as: Me
 *        Who has access: Anyone
 *      Copy the Web app URL and paste it into API_URL at the top of index.html.
 *   5. Back in the Sheet, fill the Email column on the Barber Hours tab, then use
 *      the new "Headz Booking" menu > "Turn on calendar sync".
 *   6. Any time you change this code: Deploy > Manage deployments > Edit > New version.
 *
 * HOW IT WORKS
 *   The Google Sheet is the database. The website talks to this script through a URL.
 *   - GET  ?action=config        shop info, services, barbers
 *   - GET  ?action=days          which days in a range still have openings
 *   - GET  ?action=slots         open start times for one day
 *   - GET  ?action=booking       look up one booking by its private token (manage page)
 *   - POST {action:'book'}       create a booking (re-checks availability under a lock)
 *   - POST {action:'reschedule'} move a booking to a new barber, day or time
 *   - POST {action:'cancel'}     cancel a booking
 *   Staff can also type a row straight into the Bookings tab (phone or walk-in).
 *   Those rows block the calendar exactly like online bookings do.
 *
 * CALENDAR SYNC
 *   Each barber gets their own Google Calendar called "Headz: <name>", created by this script.
 *   - A booking becomes an event on that barber's calendar. If the barber's email is on the
 *     Barber Hours tab they are added as a guest, so it arrives as a calendar invite and shows
 *     up on their own phone and calendar.
 *   - The owner sees every barber as a separate, color coded calendar in their Google Calendar
 *     sidebar. Tick the ones to show, untick to hide. Use "Share calendars with owner" if the
 *     owner is not the account that runs this script.
 *   - Cancel or reschedule on the website, or edit the row in the Bookings tab, and the
 *     calendar follows (instantly from the website, within 10 minutes for sheet edits).
 */

/* ---------------------------------------------------------------------------
 * Tab names and column layout
 * ------------------------------------------------------------------------- */
const TAB = {
  BOOKINGS: 'Bookings',
  HOURS: 'Barber Hours',
  OFF: 'Time Off',
  SERVICES: 'Booking Services',
  SETTINGS: 'Booking Settings',
  DAY: 'Day View'
}

const BOOKING_HEADERS = [
  'Booking ID', 'Created', 'Date', 'Start', 'End', 'Barber', 'Service',
  'Price', 'Minutes', 'Customer', 'Phone', 'Email', 'Notes', 'Status',
  'Source', 'Cancel Token', 'Calendar Event', 'Sync Signature'
]
const B = {
  ID: 0, CREATED: 1, DATE: 2, START: 3, END: 4, BARBER: 5, SERVICE: 6,
  PRICE: 7, MINUTES: 8, CUSTOMER: 9, PHONE: 10, EMAIL: 11, NOTES: 12,
  STATUS: 13, SOURCE: 14, TOKEN: 15, EVENT: 16, SIG: 17
}

// Barber Hours columns (0 based): 0 name, 1 online, 2..8 Mon..Sun, 9 title, 10 photo, 11 email, 12 calendar id
const H = { NAME: 0, ONLINE: 1, DAYS: 2, TITLE: 9, PHOTO: 10, EMAIL: 11, CAL: 12 }

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const BRAND = { black: '#141413', red: '#c8372d', cream: '#f1ebe0', line: '#2e2c29' }
const CAL_COLORS = ['RED', 'BLUE', 'GREEN', 'ORANGE', 'PURPLE', 'TEAL', 'YELLOW']
const MAX_SYNC_PER_RUN = 40

/* ---------------------------------------------------------------------------
 * PURE LOGIC (no Google services in here, so it can be unit tested in Node)
 * ------------------------------------------------------------------------- */

/**
 * '09:30' -> 570, '9:30 AM' -> 570, '3pm' -> 900, '12:00 AM' -> 0.
 * Reads 24 hour and 12 hour text. Returns NaN when it is neither.
 */
function toMinutes (text) {
  const t = String(text).trim()
  let m = /^(\d{1,2}):(\d{2})$/.exec(t)
  if (m) {
    const h24 = Number(m[1])
    const min24 = Number(m[2])
    if (h24 > 23 || min24 > 59) return NaN
    return h24 * 60 + min24
  }
  m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/i.exec(t)
  if (!m) return NaN
  let h = Number(m[1])
  const min = Number(m[2] || 0)
  if (h < 1 || h > 12 || min > 59) return NaN
  const pm = m[3].toLowerCase() === 'p'
  if (pm && h !== 12) h += 12
  if (!pm && h === 12) h = 0
  return h * 60 + min
}

/** 900 -> '3:00 PM'. This is how times are shown in the Sheet and in emails. */
function fromMinutes12 (mins) {
  if (mins >= 1440) return '12:00 AM'
  const h24 = Math.floor(mins / 60)
  const m = mins % 60
  return (h24 % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h24 >= 12 ? 'PM' : 'AM')
}

/** '15:00' -> '3:00 PM' (anything unreadable is returned as it came). */
function time12_ (text) {
  const m = toMinutes(text)
  return isNaN(m) ? String(text) : fromMinutes12(m)
}

/** 570 -> '09:30' */
function fromMinutes (mins) {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m
}

/**
 * Turns a sheet cell like '9:30 AM-1:00 PM, 2:00 PM-7:00 PM' (or 24 hour '09:30-13:00') into [[570,780],[840,1140]].
 * 'OFF', blank or anything unreadable becomes [] (closed). Two ranges let a barber
 * take a lunch break.
 */
function parseRanges (cell) {
  const text = String(cell || '').trim()
  if (!text || /^off$/i.test(text)) return []
  const out = []
  text.split(',').forEach(function (part) {
    const bits = part.split('-')
    if (bits.length !== 2) return
    const a = toMinutes(bits[0])
    const b = toMinutes(bits[1])
    if (!isNaN(a) && !isNaN(b) && b > a) out.push([a, b])
  })
  return out
}

/** Weekday (0=Sun) for 'YYYY-MM-DD' without any time zone surprises. */
function weekdayOf (dateStr) {
  const p = dateStr.split('-').map(Number)
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()
}

/** Adds n days to a 'YYYY-MM-DD' string. */
function addDays (dateStr, n) {
  const p = dateStr.split('-').map(Number)
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n))
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate())
}

function pad2 (n) { return (n < 10 ? '0' : '') + n }

/**
 * The heart of the system. Returns every start time (in minutes) that fits.
 *   ranges    working windows for that barber on that day  [[open, close], ...]
 *   busy      blocked windows (bookings plus time off)     [[start, end], ...]
 *   duration  service length in minutes
 *   interval  how often a slot can start (for example 15 or 30)
 *   minStart  earliest allowed start (used for "no bookings within the next hour")
 * A slot is valid when the whole service fits inside a working window and does not
 * overlap anything in `busy`. Overlap test: aStart < bEnd AND bStart < aEnd.
 */
function buildSlots (ranges, busy, duration, interval, minStart) {
  const slots = []
  ranges.forEach(function (r) {
    for (let t = r[0]; t + duration <= r[1]; t += interval) {
      if (t < minStart) continue
      const end = t + duration
      const clash = busy.some(function (b) { return t < b[1] && b[0] < end })
      if (!clash) slots.push(t)
    }
  })
  return slots
}

/** Minutes from (dateA, minA) to (dateB, minB). Negative when B is earlier. */
function minutesBetween_ (dateA, minA, dateB, minB) {
  const a = dateA.split('-').map(Number)
  const b = dateB.split('-').map(Number)
  const dayDiff = (Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000
  return dayDiff * 1440 + (minB - minA)
}

/**
 * A booking can still be changed online while it is at least `hours` away and still Confirmed.
 * `now` is {date, minutes} in the shop's time zone.
 */
function canChange_ (status, date, startMin, now, hours) {
  if (status !== 'Confirmed') return false
  return minutesBetween_(now.date, now.minutes, date, startMin) >= hours * 60
}

/**
 * Fingerprint of everything a calendar event shows. If it changes, the event needs updating.
 */
function signature_ (barber, date, start, end, service, status, customer) {
  return [barber, date, start, end, service, status, customer].join('|')
}

/** Calendar Event cell holds "calendarId|eventId". Returns null when empty. */
function parseEventRef_ (cell) {
  const s = String(cell || '')
  const i = s.indexOf('|')
  if (i < 1) return null
  return { cal: s.slice(0, i), id: s.slice(i + 1) }
}

/* ---------------------------------------------------------------------------
 * Small helpers that touch Google services
 * ------------------------------------------------------------------------- */

function ss_ () { return SpreadsheetApp.getActiveSpreadsheet() }

/**
 * Shop time zone. A sheet uploaded from Excel has no time zone set, so getSpreadsheetTimeZone()
 * comes back empty. Fall back to the script zone, then to New York (the shop is in Queens).
 */
function tz_ () {
  return ss_().getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'America/New_York'
}

function sheet_ (name) {
  const sh = ss_().getSheetByName(name)
  if (!sh) throw new Error('Missing tab "' + name + '". Run setupBookingSheets first.')
  return sh
}

function nowInShop_ () {
  const s = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm')
  return { date: s.slice(0, 10), minutes: toMinutes(s.slice(11)) }
}

/** Sheets sometimes turns '2026-12-05' into a real Date. Always give back text. */
function normDate_ (v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd')
  return String(v || '').trim()
}

/** Same idea for times: Sheets stores a time as a fraction of a day (0.5 = 12:00). */
function normTime_ (v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm')
  if (typeof v === 'number') return fromMinutes(Math.round(v * 24 * 60))
  const m = toMinutes(v)
  return isNaN(m) ? '' : fromMinutes(m)
}

/**
 * Customer text goes into a spreadsheet, so a name like "=IMPORTXML(...)" could run as
 * a formula. We trim it, cap its length, and strip leading = + - @ characters.
 */
function clean_ (value, max) {
  return String(value || '').replace(/[\u0000-\u001f]/g, ' ').trim()
    .replace(/^[=+\-@\s]+/, '').slice(0, max)
}

function setting_ (map, key, fallback) {
  const v = map[key]
  return v === undefined || v === '' ? fallback : v
}

function yes_ (v) { return String(v).toUpperCase() === 'YES' }

/* ---------------------------------------------------------------------------
 * Loading data (read each tab once per request, then work in memory)
 * ------------------------------------------------------------------------- */

function loadContext_ () {
  const settings = {}
  sheet_(TAB.SETTINGS).getDataRange().getValues().forEach(function (r) {
    if (r[0]) settings[String(r[0]).trim()] = r[1]
  })

  const hoursRows = sheet_(TAB.HOURS).getDataRange().getValues()
  const barbers = []
  hoursRows.forEach(function (r, i) {
    if (i === 0 || !r[H.NAME] || /^hours format/i.test(String(r[H.NAME]))) return
    barbers.push({
      name: String(r[H.NAME]).trim(),
      online: String(r[H.ONLINE]).toUpperCase() !== 'NO',
      title: String(r[H.TITLE] || ''),
      photo: String(r[H.PHOTO] || ''),
      email: String(r[H.EMAIL] || '').trim(),
      calId: String(r[H.CAL] || '').trim(),
      row: i + 1,
      hours: [0, 1, 2, 3, 4, 5, 6].map(function (d) { return parseRanges(r[H.DAYS + d]) })
      // hours[0] is Monday ... hours[6] is Sunday, matching the sheet columns
    })
  })

  const services = sheet_(TAB.SERVICES).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[0] && String(r[4]).toUpperCase() !== 'NO' })
    .map(function (r, i) {
      return {
        id: 's' + (i + 1),
        name: String(r[0]).trim(),
        minutes: Number(r[1]) || 30,
        price: Number(r[2]) || 0,
        description: String(r[3] || '')
      }
    })

  const off = sheet_(TAB.OFF).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[1] })
    .map(function (r) {
      const s = normTime_(r[2])
      const e = normTime_(r[3])
      return {
        barber: String(r[0] || 'ALL').trim(),
        date: normDate_(r[1]),
        start: s ? toMinutes(s) : 0,
        end: e ? toMinutes(e) : 24 * 60
      }
    })

  const bookings = sheet_(TAB.BOOKINGS).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[B.ID] && String(r[B.STATUS]) !== 'Cancelled' })
    .map(function (r) {
      return {
        id: String(r[B.ID]),
        date: normDate_(r[B.DATE]),
        start: toMinutes(normTime_(r[B.START])),
        end: toMinutes(normTime_(r[B.END])),
        barber: String(r[B.BARBER]).trim()
      }
    })

  return { settings: settings, barbers: barbers, services: services, off: off, bookings: bookings }
}

/** Open start times (as minutes) for one barber on one date. `excludeId` ignores one booking (used when editing it). */
function slotsForBarber_ (ctx, barber, date, duration, excludeId) {
  const interval = Number(setting_(ctx.settings, 'Slot interval (minutes)', 30))
  const lead = Number(setting_(ctx.settings, 'Minimum notice (minutes)', 60))
  const buffer = Number(setting_(ctx.settings, 'Buffer after each cut (minutes)', 0))

  const wd = weekdayOf(date)
  const ranges = barber.hours[(wd + 6) % 7] // convert Sunday-first to Monday-first
  if (!ranges.length) return []

  const busy = []
  ctx.bookings.forEach(function (b) {
    if (b.barber === barber.name && b.date === date && b.id !== excludeId) busy.push([b.start, b.end + buffer])
  })
  ctx.off.forEach(function (o) {
    if (o.date === date && (o.barber.toUpperCase() === 'ALL' || o.barber === barber.name)) {
      busy.push([o.start, o.end])
    }
  })

  const now = nowInShop_()
  let minStart = 0
  if (date < now.date) return []
  if (date === now.date) minStart = now.minutes + lead

  return buildSlots(ranges, busy, duration, interval, minStart)
}

function eligibleBarbers_ (ctx, barberName) {
  return ctx.barbers.filter(function (b) {
    return b.online && (!barberName || barberName === 'any' || b.name === barberName)
  })
}

/**
 * Chooses who gets a booking. With a specific name that barber must be free.
 * With 'any' we prefer `preferName` (the current barber when editing), then whoever
 * has the fewest bookings that day. Returns null when nobody is free.
 */
function pickBarber_ (ctx, barberReq, date, start, duration, excludeId, preferName) {
  const free = eligibleBarbers_(ctx, barberReq).filter(function (b) {
    return slotsForBarber_(ctx, b, date, duration, excludeId).indexOf(start) !== -1
  })
  if (!free.length) return null
  const load = function (b) {
    return ctx.bookings.filter(function (x) { return x.barber === b.name && x.date === date && x.id !== excludeId }).length
  }
  free.sort(function (a, b) {
    const pa = preferName && a.name === preferName ? 0 : 1
    const pb = preferName && b.name === preferName ? 0 : 1
    return pa - pb || load(a) - load(b)
  })
  return free[0]
}

function validDate_ (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s)) }

/* ---------------------------------------------------------------------------
 * Web app entry points
 * ------------------------------------------------------------------------- */

function json_ (obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON)
}

function doGet (e) {
  try {
    const p = (e && e.parameter) || {}
    if (p.action === 'config') return json_({ ok: true, data: getConfig_() })
    if (p.action === 'days') return json_({ ok: true, data: getDays_(p) })
    if (p.action === 'slots') return json_({ ok: true, data: getSlots_(p) })
    if (p.action === 'booking') return json_(getBooking_(p))
    return json_({ ok: true, data: { service: 'Headz booking API', time: new Date().toISOString() } })
  } catch (err) {
    console.error(err)
    return json_({ ok: false, error: 'Something went wrong. Please try again.' })
  }
}

function doPost (e) {
  try {
    // The site sends text/plain so the browser skips the CORS preflight request.
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}')
    if (body.action === 'book') return json_(createBooking_(body))
    if (body.action === 'reschedule') return json_(rescheduleBooking_(body))
    if (body.action === 'cancel') return json_(cancelBooking_(body))
    return json_({ ok: false, error: 'Unknown action.' })
  } catch (err) {
    console.error(err)
    return json_({ ok: false, error: 'Something went wrong. Please try again.' })
  }
}

/** All rows of the Booking Services tab, for the website price list. Price 0 means "Price varies". */
function menu_ () {
  return sheet_(TAB.SERVICES).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[0] })
    .map(function (r) {
      return {
        name: String(r[0]).trim(),
        minutes: Number(r[1]) || 30,
        price: Number(r[2]) || 0,
        description: String(r[3] || ''),
        online: String(r[4]).toUpperCase() !== 'NO'
      }
    })
}

function getConfig_ () {
  const ctx = loadContext_()
  const s = ctx.settings
  return {
    shop: {
      name: setting_(s, 'Shop name', "Headz Ain't Ready"),
      address: setting_(s, 'Address', ''),
      phone: setting_(s, 'Shop phone', ''),
      timezone: tz_(),
      maxDaysAhead: Number(setting_(s, 'Max days ahead', 30)),
      cancelHours: Number(setting_(s, 'Cancel up to (hours before)', 3))
    },
    services: ctx.services,
    // Every service row (including ones not bookable online) for the website price list.
    menu: menu_(),
    barbers: ctx.barbers.filter(function (b) { return b.online }).map(function (b) {
      return { name: b.name, title: b.title, photo: b.photo }
    })
  }
}

/** For the date strip: how many open slots each day has for this service and barber. */
function getDays_ (p) {
  if (!validDate_(p.from)) throw new Error('Bad date')
  const ctx = loadContext_()
  const svc = ctx.services.filter(function (x) { return x.id === p.service })[0]
  if (!svc) throw new Error('Unknown service')
  const barbers = eligibleBarbers_(ctx, p.barber)
  const maxDays = Number(setting_(ctx.settings, 'Max days ahead', 30))
  const today = nowInShop_().date
  const count = Math.min(Number(p.count) || 14, 31)
  const out = []
  for (let i = 0; i < count; i++) {
    const d = addDays(p.from, i)
    let open = 0
    if (d >= today && d <= addDays(today, maxDays)) {
      barbers.forEach(function (b) { open += slotsForBarber_(ctx, b, d, svc.minutes, p.exclude).length })
    }
    out.push({ date: d, open: open })
  }
  return out
}

/** Start times for one day. With barber 'any' each time lists who is free. */
function getSlots_ (p) {
  if (!validDate_(p.date)) throw new Error('Bad date')
  const ctx = loadContext_()
  const svc = ctx.services.filter(function (x) { return x.id === p.service })[0]
  if (!svc) throw new Error('Unknown service')
  const byTime = {}
  eligibleBarbers_(ctx, p.barber).forEach(function (b) {
    slotsForBarber_(ctx, b, p.date, svc.minutes, p.exclude).forEach(function (t) {
      const key = fromMinutes(t)
      if (!byTime[key]) byTime[key] = []
      byTime[key].push(b.name)
    })
  })
  const slots = Object.keys(byTime).sort().map(function (t) {
    return { time: t, barbers: byTime[t] }
  })
  return { date: p.date, slots: slots }
}

/* ---------------------------------------------------------------------------
 * Bookings: create, look up, reschedule, cancel
 * ------------------------------------------------------------------------- */

/** Finds the row for a private token. Returns { rowNum, row } or null. */
function findByToken_ (sh, token) {
  const t = String(token || '')
  if (t.length < 20) return null
  const rows = sh.getDataRange().getValues()
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][B.TOKEN]) === t) return { rowNum: i + 1, row: rows[i] }
  }
  return null
}

/** The shape the website receives. Never includes phone or email. */
function bookingFromRow_ (ctx, r) {
  const date = normDate_(r[B.DATE])
  const start = normTime_(r[B.START])
  const hours = Number(setting_(ctx.settings, 'Cancel up to (hours before)', 3))
  return {
    id: String(r[B.ID]),
    token: String(r[B.TOKEN]),
    date: date,
    start: start,
    end: normTime_(r[B.END]),
    barber: String(r[B.BARBER]),
    service: String(r[B.SERVICE]),
    price: Number(r[B.PRICE]) || 0,
    minutes: Number(r[B.MINUTES]) || 30,
    name: String(r[B.CUSTOMER]),
    status: String(r[B.STATUS]),
    canChange: canChange_(String(r[B.STATUS]), date, toMinutes(start), nowInShop_(), hours)
  }
}

function getBooking_ (p) {
  const found = findByToken_(sheet_(TAB.BOOKINGS), p.token)
  if (!found) return { ok: false, error: 'We could not find that booking.' }
  return { ok: true, data: { booking: bookingFromRow_(loadContext_(), found.row) } }
}

function createBooking_ (req) {
  // Honeypot: real people never see this field, bots fill it in.
  if (req.website) return { ok: true, booking: { id: 'HZ-OK' } }

  const name = clean_(req.name, 80)
  const phone = String(req.phone || '').replace(/\D/g, '')
  const email = clean_(req.email, 120)
  const notes = clean_(req.notes, 300)
  if (name.length < 2) return { ok: false, error: 'Please enter your name.' }
  if (phone.length < 10 || phone.length > 15) return { ok: false, error: 'Please enter a valid phone number.' }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'That email address does not look right.' }
  if (!validDate_(req.date) || isNaN(toMinutes(req.time))) return { ok: false, error: 'Please pick a date and time.' }

  // LockService makes sure two people cannot grab the same slot at the same moment.
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(15000)) return { ok: false, error: 'We are busy right now. Please try again in a moment.' }

  try {
    const ctx = loadContext_()
    const svc = ctx.services.filter(function (x) { return x.id === req.service })[0]
    if (!svc) return { ok: false, error: 'That service is no longer available.' }

    const maxDays = Number(setting_(ctx.settings, 'Max days ahead', 30))
    if (req.date > addDays(nowInShop_().date, maxDays)) return { ok: false, error: 'That date is too far ahead.' }

    const start = toMinutes(req.time)
    const barber = pickBarber_(ctx, req.barber, req.date, start, svc.minutes, null, null)
    if (!barber) {
      return { ok: false, error: 'Sorry, that time was just taken. Please pick another.', code: 'TAKEN' }
    }

    const id = 'HZ-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase()
    const token = Utilities.getUuid().replace(/-/g, '')
    const end = start + svc.minutes

    const sh = sheet_(TAB.BOOKINGS)
    sh.appendRow([
      id, Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd h:mm a'), req.date,
      fromMinutes12(start), fromMinutes12(end), barber.name, svc.name, svc.price,
      svc.minutes, name, phone, email, notes, 'Confirmed', 'Website', token, '', ''
    ])
    SpreadsheetApp.flush()
    const rowNum = sh.getLastRow()

    syncRowSafe_(ctx, sh, rowNum)
    const booking = bookingFromRow_(ctx, sh.getRange(rowNum, 1, 1, BOOKING_HEADERS.length).getValues()[0])
    notify_(ctx, 'new', booking, phone, email, notes, req.siteUrl)
    return { ok: true, booking: booking }
  } catch (err) {
    console.error(err)
    return { ok: false, error: 'We could not save your booking. Please call the shop.' }
  } finally {
    lock.releaseLock()
  }
}

function rescheduleBooking_ (req) {
  if (!validDate_(req.date) || isNaN(toMinutes(req.time))) return { ok: false, error: 'Please pick a date and time.' }
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(15000)) return { ok: false, error: 'We are busy right now. Please try again in a moment.' }
  try {
    const sh = sheet_(TAB.BOOKINGS)
    const found = findByToken_(sh, req.token)
    if (!found) return { ok: false, error: 'We could not find that booking.' }
    const ctx = loadContext_()
    const r = found.row
    const hours = Number(setting_(ctx.settings, 'Cancel up to (hours before)', 3))

    if (!bookingFromRow_(ctx, r).canChange) {
      return { ok: false, error: 'Changes close ' + hours + ' hours before the appointment. Please call the shop.' }
    }
    const maxDays = Number(setting_(ctx.settings, 'Max days ahead', 30))
    if (req.date > addDays(nowInShop_().date, maxDays)) return { ok: false, error: 'That date is too far ahead.' }

    const id = String(r[B.ID])
    const duration = Number(r[B.MINUTES]) || 30
    const start = toMinutes(req.time)
    const barber = pickBarber_(ctx, req.barber || 'any', req.date, start, duration, id, String(r[B.BARBER]))
    if (!barber) return { ok: false, error: 'Sorry, that time was just taken. Please pick another.', code: 'TAKEN' }

    const before = bookingFromRow_(ctx, r)
    sh.getRange(found.rowNum, B.DATE + 1, 1, 3).setValues([[req.date, fromMinutes12(start), fromMinutes12(start + duration)]])
    sh.getRange(found.rowNum, B.BARBER + 1).setValue(barber.name)
    SpreadsheetApp.flush()

    syncRowSafe_(ctx, sh, found.rowNum)
    const after = bookingFromRow_(ctx, sh.getRange(found.rowNum, 1, 1, BOOKING_HEADERS.length).getValues()[0])
    notify_(ctx, 'changed', after, String(r[B.PHONE]), String(r[B.EMAIL]), String(r[B.NOTES]), req.siteUrl, before)
    return { ok: true, booking: after }
  } catch (err) {
    console.error(err)
    return { ok: false, error: 'We could not change your booking. Please call the shop.' }
  } finally {
    lock.releaseLock()
  }
}

function cancelBooking_ (req) {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(15000)) return { ok: false, error: 'Please try again in a moment.' }
  try {
    const sh = sheet_(TAB.BOOKINGS)
    const found = findByToken_(sh, req.token)
    if (!found) return { ok: false, error: 'We could not find that booking.' }
    const ctx = loadContext_()
    const r = found.row
    if (r[B.STATUS] === 'Cancelled') {
      return { ok: true, message: 'This booking was already cancelled.', booking: bookingFromRow_(ctx, r) }
    }
    const hours = Number(setting_(ctx.settings, 'Cancel up to (hours before)', 3))
    if (!bookingFromRow_(ctx, r).canChange) {
      return { ok: false, error: 'Cancellations close ' + hours + ' hours before the appointment. Please call the shop.' }
    }
    sh.getRange(found.rowNum, B.STATUS + 1).setValue('Cancelled')
    SpreadsheetApp.flush()
    syncRowSafe_(ctx, sh, found.rowNum)
    const after = bookingFromRow_(ctx, sh.getRange(found.rowNum, 1, 1, BOOKING_HEADERS.length).getValues()[0])
    notify_(ctx, 'cancelled', after, String(r[B.PHONE]), String(r[B.EMAIL]), String(r[B.NOTES]), req.siteUrl)
    return { ok: true, message: 'Your appointment is cancelled.', booking: after }
  } catch (err) {
    console.error(err)
    return { ok: false, error: 'We could not cancel. Please call the shop.' }
  } finally {
    lock.releaseLock()
  }
}

/* ---------------------------------------------------------------------------
 * Email. Never blocks a booking: if mail fails we log it and move on.
 * ------------------------------------------------------------------------- */

function esc_ (s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function notify_ (ctx, kind, b, phone, email, notes, siteUrl, before) {
  const shop = setting_(ctx.settings, 'Shop name', "Headz Ain't Ready")
  const owner = setting_(ctx.settings, 'Owner notification email', '')
  const address = setting_(ctx.settings, 'Address', '')
  const nice = b.date + ' at ' + time12_(b.start)
  const headline = { new: 'You are booked', changed: 'Your booking was changed', cancelled: 'Your booking is cancelled' }[kind]
  const ownerTag = { new: 'New booking', changed: 'Booking changed', cancelled: 'Booking cancelled' }[kind]
  try {
    if (email) {
      // The link base comes from the Settings tab, never from the browser, so nobody
      // can make the shop send emails that point to some other site.
      const base = String(setting_(ctx.settings, 'Website booking page', '')).trim()
      const link = base ? base + '?manage=' + b.token : ''
      const replyTo = String(setting_(ctx.settings, 'Reply-to email', '')).trim()
      const mail = {
        to: email,
        subject: headline + ': ' + b.service + ' with ' + b.barber + ' on ' + nice,
        name: shop,
        htmlBody: '<p><b>' + headline + ', ' + esc_(b.name) + '.</b></p>' +
          '<p><b>' + esc_(b.service) + '</b> with <b>' + esc_(b.barber) + '</b><br>' + nice +
          ' (' + b.minutes + ' min)<br>$' + b.price + ' due at the shop<br>Booking ' + b.id + '</p>' +
          '<p>' + esc_(address) + '</p>' +
          (link && kind !== 'cancelled' ? '<p><a href="' + link + '">Change or cancel your booking</a></p>' : '')
      }
      // Replies go to the shop inbox instead of the account that owns this script.
      if (replyTo) mail.replyTo = replyTo
      MailApp.sendEmail(mail)
    }
    if (owner) {
      MailApp.sendEmail({
        to: owner,
        subject: ownerTag + ': ' + b.barber + ' ' + nice,
        body: b.name + ' (' + phone + ')\n' + b.service + ' with ' + b.barber + '\n' + nice +
          (before ? '\nWas: ' + before.barber + ' ' + before.date + ' at ' + time12_(before.start) : '') +
          (notes ? '\nNotes: ' + notes : '') + '\nBooking ' + b.id
      })
    }
  } catch (err) {
    console.error('Email failed: ' + err)
  }
}

/* ---------------------------------------------------------------------------
 * GOOGLE CALENDAR SYNC
 * One calendar per barber. The sheet is the source of truth: whatever a Bookings
 * row says is what the calendar shows.
 * ------------------------------------------------------------------------- */

function calendarOn_ (ctx) { return yes_(setting_(ctx.settings, 'Calendar sync', 'NO')) }

/** Date + 'HH:mm' in the shop's time zone as a real Date. */
function when_ (dateStr, timeStr) {
  return Utilities.parseDate(dateStr + ' ' + timeStr, tz_(), 'yyyy-MM-dd HH:mm')
}

/** Returns the barber's calendar, creating "Headz: <name>" the first time. */
function barberCalendar_ (ctx, barber) {
  if (barber.calId) {
    const existing = CalendarApp.getCalendarById(barber.calId)
    if (existing) return existing
  }
  const idx = ctx.barbers.indexOf(barber)
  const cal = CalendarApp.createCalendar('Headz: ' + barber.name, {
    timeZone: tz_(),
    summary: 'Appointments for ' + barber.name,
    color: CalendarApp.Color[CAL_COLORS[idx % CAL_COLORS.length]]
  })
  barber.calId = cal.getId()
  sheet_(TAB.HOURS).getRange(barber.row, H.CAL + 1).setValue(barber.calId)
  return cal
}

function removeEvent_ (ref) {
  if (!ref) return
  try {
    const cal = CalendarApp.getCalendarById(ref.cal)
    const ev = cal && cal.getEventById(ref.id)
    if (ev) ev.deleteEvent() // guests receive a cancellation
  } catch (err) {
    console.error('Could not remove event: ' + err)
  }
}

/**
 * Makes the calendar match one Bookings row: create, move, or delete the event.
 * Skips quietly when calendar sync is off.
 */
function syncRow_ (ctx, sh, rowNum) {
  if (!calendarOn_(ctx)) return
  const r = sh.getRange(rowNum, 1, 1, BOOKING_HEADERS.length).getValues()[0]
  if (!r[B.ID]) return

  const status = String(r[B.STATUS])
  const date = normDate_(r[B.DATE])
  const start = normTime_(r[B.START])
  const end = normTime_(r[B.END])
  const barberName = String(r[B.BARBER]).trim()
  const sig = signature_(barberName, date, start, end, r[B.SERVICE], status, r[B.CUSTOMER])
  const ref = parseEventRef_(r[B.EVENT])

  if (r[B.SIG] === sig && (ref || status === 'Cancelled')) return

  const save = function (eventCell) { sh.getRange(rowNum, B.EVENT + 1, 1, 2).setValues([[eventCell, sig]]) }

  if (status === 'Cancelled') {
    removeEvent_(ref)
    save('')
    return
  }
  if (!date || !start || !end) return
  const barber = ctx.barbers.filter(function (b) { return b.name === barberName })[0]
  if (!barber) return
  const cal = barberCalendar_(ctx, barber)
  const startAt = when_(date, start)
  const endAt = when_(date, end)
  const title = r[B.SERVICE] + ' - ' + r[B.CUSTOMER]
  const description = [
    'Customer: ' + r[B.CUSTOMER],
    'Phone: ' + r[B.PHONE],
    r[B.NOTES] ? 'Notes: ' + r[B.NOTES] : '',
    'Price: $' + r[B.PRICE] + ' (pay at the shop)',
    'Booking: ' + r[B.ID] + ' (' + (r[B.SOURCE] || 'Website') + ')'
  ].filter(String).join('\n')

  // Same calendar as before: just update the event in place.
  if (ref && ref.cal === cal.getId()) {
    const ev = cal.getEventById(ref.id)
    if (ev) {
      ev.setTime(startAt, endAt)
      ev.setTitle(title)
      ev.setDescription(description)
      save(cal.getId() + '|' + ev.getId())
      return
    }
  }
  // Barber changed (or the event was deleted by hand): remove the old one, create a fresh one.
  removeEvent_(ref)

  const options = { description: description, location: String(setting_(ctx.settings, 'Address', '')) }
  let ev
  if (barber.email) {
    try {
      options.guests = barber.email
      options.sendInvites = true
      ev = cal.createEvent(title, startAt, endAt, options)
    } catch (err) {
      console.error('Invite failed, creating without guest: ' + err)
      delete options.guests
      delete options.sendInvites
    }
  }
  if (!ev) ev = cal.createEvent(title, startAt, endAt, options)
  save(cal.getId() + '|' + ev.getId())
}

/** Calendar trouble must never break a booking. */
function syncRowSafe_ (ctx, sh, rowNum) {
  try { syncRow_(ctx, sh, rowNum) } catch (err) { console.error('Calendar sync failed: ' + err) }
}

/**
 * Catches rows staff typed or edited by hand. Runs every 10 minutes once sync is on.
 * Only looks at today and later, plus cancellations that still own an event.
 */
function syncCalendars () {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(20000)) return 0
  let done = 0
  try {
    const ctx = loadContext_()
    if (!calendarOn_(ctx)) return 0
    const sh = sheet_(TAB.BOOKINGS)
    const rows = sh.getDataRange().getValues()
    const today = nowInShop_().date
    for (let i = 1; i < rows.length && done < MAX_SYNC_PER_RUN; i++) {
      const r = rows[i]
      if (!r[B.ID]) continue
      const status = String(r[B.STATUS])
      const date = normDate_(r[B.DATE])
      const ref = parseEventRef_(r[B.EVENT])
      if (date < today && !(status === 'Cancelled' && ref)) continue
      const sig = signature_(String(r[B.BARBER]).trim(), date, normTime_(r[B.START]), normTime_(r[B.END]), r[B.SERVICE], status, r[B.CUSTOMER])
      if (r[B.SIG] === sig && (ref || status === 'Cancelled')) continue
      try { syncRow_(ctx, sh, i + 1); done++ } catch (err) { console.error('Row ' + (i + 1) + ': ' + err) }
    }
  } finally {
    lock.releaseLock()
  }
  return done
}

/** Menu: turns sync on, creates every barber calendar, starts the 10 minute timer, runs a first sync. */
function enableCalendarSync () {
  const ui = SpreadsheetApp.getUi()
  setSettingValue_('Calendar sync', 'YES')
  const ctx = loadContext_()
  const names = ctx.barbers.map(function (b) { return barberCalendar_(ctx, b).getName() })
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncCalendars') ScriptApp.deleteTrigger(t)
  })
  ScriptApp.newTrigger('syncCalendars').timeBased().everyMinutes(10).create()
  const count = syncCalendars()
  const missing = ctx.barbers.filter(function (b) { return !b.email }).map(function (b) { return b.name })
  ui.alert('Calendar sync is on',
    'Calendars: ' + names.join(', ') + '.\nSynced ' + count + ' booking(s) just now.\n\n' +
    (missing.length ? 'No email on file for: ' + missing.join(', ') + '. They will not get invites until you add their email on the Barber Hours tab.\n\n' : 'Every barber has an email, so they get a calendar invite for each booking.\n\n') +
    'Owner: open Google Calendar and look under "My calendars" for the "Headz:" calendars, one per barber. ' +
    'If you do not see them, run Headz Booking > Share calendars with owner.',
    ui.ButtonSet.OK)
}

function syncCalendarsNow () {
  const n = syncCalendars()
  SpreadsheetApp.getActive().toast('Updated ' + n + ' calendar event(s).', 'Headz Booking', 5)
}

/**
 * Gives the shop owner access to every barber calendar. Needs the Google Calendar API
 * advanced service: Apps Script editor > Services (+) > Google Calendar API > Add.
 * Set "Owner calendar email" in Booking Settings first.
 */
function shareCalendarsWithOwner () {
  const ui = SpreadsheetApp.getUi()
  const ctx = loadContext_()
  const owner = String(setting_(ctx.settings, 'Owner calendar email', '')).trim()
  if (!owner) { ui.alert('Add the owner\'s Google email to "Owner calendar email" in Booking Settings first.'); return }
  if (typeof Calendar === 'undefined') {
    ui.alert('One quick step first',
      'In the Apps Script editor, click Services (+) on the left, choose "Google Calendar API", and press Add. Then run this again.',
      ui.ButtonSet.OK)
    return
  }
  let ok = 0
  ctx.barbers.forEach(function (b) {
    const cal = barberCalendar_(ctx, b)
    try {
      Calendar.Acl.insert({ role: 'owner', scope: { type: 'user', value: owner } }, cal.getId(), { sendNotifications: false })
      ok++
    } catch (err) {
      try {
        Calendar.Acl.insert({ role: 'writer', scope: { type: 'user', value: owner } }, cal.getId(), { sendNotifications: false })
        ok++
      } catch (err2) { console.error('Share failed for ' + b.name + ': ' + err2) }
    }
  })
  ui.alert('Shared ' + ok + ' of ' + ctx.barbers.length + ' barber calendars with ' + owner + '. They will appear under "Other calendars" in Google Calendar.')
}

function setSettingValue_ (key, value) {
  const sh = sheet_(TAB.SETTINGS)
  const rows = sh.getDataRange().getValues()
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) { sh.getRange(i + 1, 2).setValue(value); return }
  }
  sh.appendRow([key, value, ''])
}

/* ---------------------------------------------------------------------------
 * Menu, setup and the Day View grid
 * ------------------------------------------------------------------------- */

function onOpen () {
  SpreadsheetApp.getUi().createMenu('Headz Booking')
    .addItem('Refresh Day View', 'renderDayView')
    .addSeparator()
    .addItem('Turn on calendar sync', 'enableCalendarSync')
    .addItem('Sync calendars now', 'syncCalendarsNow')
    .addItem('Share calendars with owner', 'shareCalendarsWithOwner')
    .addSeparator()
    .addItem('Set up / repair tabs', 'setupBookingSheets')
    .addToUi()
}

/** Editing the date in Day View (cell B2) redraws the grid. Simple triggers need no setup. */
function onEdit (e) {
  if (e && e.range && e.range.getSheet().getName() === TAB.DAY && e.range.getA1Notation() === 'B2') {
    renderDayView()
  }
}

function style_ (range) {
  range.setBackground(BRAND.black).setFontColor(BRAND.red).setFontWeight('bold')
    .setFontFamily('Arial').setHorizontalAlignment('center').setVerticalAlignment('middle')
}

function ensureTab_ (name) {
  return ss_().getSheetByName(name) || ss_().insertSheet(name)
}

/**
 * Builds every tab. Safe to run again: it only fills tabs that are empty and adds any
 * new columns or settings an older version of this script did not have.
 */
function setupBookingSheets () {
  const wb = ss_()
  if (!wb.getSpreadsheetTimeZone()) wb.setSpreadsheetTimeZone('America/New_York')

  // Bookings
  const bk = ensureTab_(TAB.BOOKINGS)
  if (bk.getLastRow() === 0) {
    bk.getRange(1, 1, 1, BOOKING_HEADERS.length).setValues([BOOKING_HEADERS])
    style_(bk.getRange(1, 1, 1, BOOKING_HEADERS.length))
    bk.setFrozenRows(1)
    // Plain-text columns keep Sheets from converting dates and times or running formulas.
    ;[B.ID, B.DATE, B.START, B.END, B.CUSTOMER, B.PHONE, B.EMAIL, B.NOTES, B.TOKEN, B.EVENT, B.SIG].forEach(function (c) {
      bk.getRange(2, c + 1, 2000, 1).setNumberFormat('@')
    })
    bk.getRange(2, B.PRICE + 1, 2000, 1).setNumberFormat('$#,##0.00')
    bk.getRange(2, B.STATUS + 1, 2000, 1).setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(['Confirmed', 'Completed', 'No-show', 'Cancelled'], true).build())
    const rules = [
      ['Cancelled', '#f4cccc'], ['Completed', '#d9ead3'], ['No-show', '#fce5cd'], ['Confirmed', '#fff2cc']
    ].map(function (p) {
      return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(p[0])
        .setBackground(p[1]).setRanges([bk.getRange(2, B.STATUS + 1, 2000, 1)]).build()
    })
    bk.setConditionalFormatRules(rules)
    bk.setColumnWidths(1, BOOKING_HEADERS.length, 110)
    bk.setColumnWidth(B.NOTES + 1, 220)
    bk.setColumnWidth(B.TOKEN + 1, 80)
  }

  // Barber Hours
  const hr = ensureTab_(TAB.HOURS)
  if (hr.getLastRow() === 0) {
    const head = ['Barber', 'Online booking', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Title', 'Photo URL', 'Email (for calendar invites)', 'Calendar ID (automatic)']
    hr.getRange(1, 1, 1, head.length).setValues([head])
    style_(hr.getRange(1, 1, 1, head.length))
    hr.setFrozenRows(1)
    const weekday = '9:30 AM-7:00 PM'
    const sun = '10:00 AM-6:00 PM'
    // Photos come from the website's own image files. Swap in any image URL you like.
    const photo = function (file) {
      return 'https://headzaintready.com/_next/image?url=%2Fmarketing-team%2F' + file + '.png&w=640&q=75'
    }
    const rows = [
      ['Louie Live', 'YES', weekday, weekday, weekday, weekday, weekday, weekday, sun, 'Master Barber', photo('Luis'), '', ''],
      ['King Rome', 'YES', weekday, weekday, weekday, weekday, weekday, weekday, sun, 'Master Barber', photo('Rome'), '', ''],
      ['Jesus', 'YES', weekday, weekday, weekday, weekday, weekday, weekday, sun, 'Master Barber', photo('Jesus'), '', ''],
      ['Liseth', 'YES', weekday, weekday, weekday, weekday, weekday, weekday, sun, 'Master Barber', photo('Liseth'), '', ''],
      ['Carlos', 'YES', weekday, weekday, weekday, weekday, weekday, weekday, sun, 'Master Barber', photo('Carlos-2026'), '', ''],
      ['Victor', 'YES', weekday, weekday, weekday, weekday, weekday, weekday, sun, 'Master Barber', photo('Victor'), '', '']
    ]
    hr.getRange(2, 1, 40, head.length).setNumberFormat('@')
    hr.getRange(2, 1, rows.length, head.length).setValues(rows)
    hr.getRange(2, 2, 40, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['YES', 'NO'], true).build())
    hr.setColumnWidths(1, head.length, 105)
    hr.setColumnWidth(11, 260)
    hr.setColumnWidth(12, 230)
    hr.setColumnWidth(13, 160)
    hr.getRange(13, 1).setValue('Hours format: 9:30 AM-7:00 PM. Use OFF for a day off. Two windows allow a lunch break: 9:30 AM-1:00 PM, 2:00 PM-7:00 PM')
      .setFontStyle('italic').setNumberFormat('@')
  }

  // Time Off
  const off = ensureTab_(TAB.OFF)
  if (off.getLastRow() === 0) {
    const head = ['Barber (or ALL)', 'Date', 'From (blank = all day)', 'To', 'Reason']
    off.getRange(1, 1, 1, head.length).setValues([head])
    style_(off.getRange(1, 1, 1, head.length))
    off.setFrozenRows(1)
    off.getRange(2, 1, 500, head.length).setNumberFormat('@')
    off.getRange(2, 1, 1, 5).setValues([['ALL', '2026-12-25', '', '', 'Christmas Day (example row, edit or delete)']])
    off.setColumnWidths(1, head.length, 150)
  }

  // Services
  const sv = ensureTab_(TAB.SERVICES)
  if (sv.getLastRow() === 0) {
    const head = ['Service', 'Minutes', 'Price', 'Description', 'Online']
    sv.getRange(1, 1, 1, head.length).setValues([head])
    style_(sv.getRange(1, 1, 1, head.length))
    sv.setFrozenRows(1)
    const rows = [
      ["Adult cut", 30, 40, "The chair-worthy standard: consultation first, clipper-and-shear precision after. We balance your growth pattern, line, and texture so the fade melts and the silhouette stays sharp — the cut people notice on the street before you say a word.", "YES"],
      ["Kids Haircut", 30, 30, "Patience, coaching, and a finish they’re proud to wear to school. We keep little ones at ease, move efficiently, and deliver clean lines without the drama — the shop parents recommend when “just a trim” has to look legendary.", "YES"],
      ["Shape Up", 30, 20, "Hairline rehab in minutes: crisp edges, sharp corners, and symmetry that frames your face. Perfect between full cuts when you need that fresh-from-the-shop look without sitting for a full service.", "YES"],
      ["Shape Up & Beard", 30, 30, "Top and bottom tuned together — hairline, cheek lines, mustache weight, and beard bulk balanced so the whole head reads as one design. It’s the “everything looks intentional” refresh.", "YES"],
      ["Senior Citizens", 30, 25, "Respectful pacing, steady hands, and classic barber attention — tailored for comfort without skimping on detail. Leave looking dignified, sharp, and ready for whatever the day holds.", "YES"],
      ["Haircut & Beard", 45, 50, "Full grooming in one session: haircut architecture plus beard sculpting so cheek lines, neckline, and length work with your face shape. Built for clients who want coordinated polish, not two half-finished looks.", "YES"],
      ["Haircut / Beard / Hot Towel", 60, 55, "The deluxe route — cut, beard, and a steamed towel finish that softens skin and elevates the whole appointment. It’s barbershop ritual meets modern precision; leave feeling reset, not just trimmed.", "YES"],
      ["Enhancement beard color black/brown", 30, 0, "Targeted color to blend patches, even tone, and sharpen the beard’s presence — applied with a light hand so it reads natural under daylight. We’ll match depth to your hair and skin so the enhancement whispers instead of shouts.", "NO"],
      ["Braids", 60, 50, "Neat sections, consistent tension, and a clean parting pattern built to last — whether you’re maintaining length or locking in a new style. Book the time your pattern deserves; walk out camera-ready.", "YES"]
    ]
    sv.getRange(2, 1, rows.length, 5).setValues(rows)
    sv.getRange(2, 3, 40, 1).setNumberFormat('$#,##0.00')
    sv.getRange(2, 5, 40, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['YES', 'NO'], true).build())
    sv.setColumnWidths(1, 5, 120)
    sv.setColumnWidth(1, 220)
    sv.setColumnWidth(4, 280)
  }

  // Settings
  const st = ensureTab_(TAB.SETTINGS)
  if (st.getLastRow() === 0) {
    const rows = [
      ['Setting', 'Value', 'What it does'],
      ['Shop name', "Headz Ain't Ready", 'Shown on the booking page and in emails'],
      ['Address', '81-13 37th Ave, Jackson Heights, NY', 'Shown on the confirmation page and on calendar events'],
      ['Shop phone', '', 'Shown if a booking fails or can no longer be changed online'],
      ['Owner notification email', '', 'Gets an email for every new, changed or cancelled booking (leave blank to turn off)'],
      ['Slot interval (minutes)', 30, 'How often a start time is offered (15 or 30)'],
      ['Minimum notice (minutes)', 60, 'No online bookings closer than this to now'],
      ['Buffer after each cut (minutes)', 0, 'Cleanup time added after every booking'],
      ['Max days ahead', 30, 'How far into the future people can book'],
      ['Cancel up to (hours before)', 3, 'Customers can change or cancel online until this close to the time']
    ]
    st.getRange(1, 1, rows.length, 3).setValues(rows)
    style_(st.getRange(1, 1, 1, 3))
    st.setColumnWidths(1, 3, 220)
    st.setColumnWidth(3, 460)
    st.getRange(2, 2, rows.length - 1, 1).setBackground('#fff2cc')
  }

  upgradeSheets_()

  // Day View + tidy up the default blank sheet
  ensureTab_(TAB.DAY)
  const blank = wb.getSheetByName('Sheet1')
  if (blank && blank.getLastRow() === 0 && wb.getSheets().length > 1) wb.deleteSheet(blank)
  renderDayView()
  wb.setActiveSheet(wb.getSheetByName(TAB.DAY))
  SpreadsheetApp.getActive().toast('Booking tabs are ready.', 'Headz Booking', 5)
}

/** Adds columns and settings that older copies of this script did not have. Never overwrites data. */
function upgradeSheets_ () {
  // Bookings: Calendar Event and Sync Signature (hidden helper columns)
  const bk = sheet_(TAB.BOOKINGS)
  const bkHead = bk.getRange(1, 1, 1, BOOKING_HEADERS.length).getValues()[0]
  if (!bkHead[B.EVENT]) {
    bk.getRange(1, B.EVENT + 1, 1, 2).setValues([[BOOKING_HEADERS[B.EVENT], BOOKING_HEADERS[B.SIG]]])
    style_(bk.getRange(1, B.EVENT + 1, 1, 2))
    bk.getRange(2, B.EVENT + 1, 2000, 2).setNumberFormat('@')
  }
  bk.hideColumns(B.EVENT + 1, 2)

  // Barber Hours: Email and Calendar ID
  const hr = sheet_(TAB.HOURS)
  const hrHead = hr.getRange(1, 1, 1, H.CAL + 1).getValues()[0]
  if (!hrHead[H.EMAIL]) {
    hr.getRange(1, H.EMAIL + 1, 1, 2).setValues([['Email (for calendar invites)', 'Calendar ID (automatic)']])
    style_(hr.getRange(1, H.EMAIL + 1, 1, 2))
    hr.getRange(2, H.EMAIL + 1, 40, 2).setNumberFormat('@')
    hr.setColumnWidth(H.EMAIL + 1, 230)
    hr.setColumnWidth(H.CAL + 1, 160)
  }

  // Settings
  const st = sheet_(TAB.SETTINGS)
  const have = {}
  st.getDataRange().getValues().forEach(function (r) { have[String(r[0]).trim()] = true })
  const wanted = [
    ['Calendar sync', 'NO', 'YES puts every booking on a Google Calendar per barber. Use the Headz Booking menu > Turn on calendar sync.'],
    ['Owner calendar email', '', 'Owner\'s Google email. Used by Headz Booking menu > Share calendars with owner.'],
    ['Reply-to email', '', 'Customer replies go here (the shop inbox). Leave blank and replies go to the account that owns this script.'],
    ['Website booking page', 'https://headzaintready.com/book', 'Address of the booking page on the website. Emails link to it for change and cancel.']
  ]
  wanted.forEach(function (w) {
    if (have[w[0]]) return
    st.appendRow(w)
    st.getRange(st.getLastRow(), 2).setBackground('#fff2cc')
  })
}

/**
 * Draws the day as a grid: one column per barber, one row per 30 minutes.
 * Change the date in B2 and it redraws.
 */
function renderDayView () {
  const sh = ensureTab_(TAB.DAY)
  const today = nowInShop_().date
  let date = normDate_(sh.getRange('B2').getValue())
  if (!validDate_(date)) date = today

  sh.getRange('A1:Z200').breakApart().clear().setNumberFormat('@')
  sh.getRange('A1').setValue('DAY VIEW').setFontWeight('bold').setFontColor(BRAND.red)
  sh.getRange('A2').setValue('Date (YYYY-MM-DD)')
  sh.getRange('B2').setValue(date).setBackground('#fff2cc').setFontWeight('bold')
  sh.getRange('C2').setValue(DAY_NAMES[weekdayOf(date)]).setFontWeight('bold')

  const ctx = loadContext_()
  const barbers = ctx.barbers
  const first = 8 * 60
  const last = 21 * 60
  const step = 30
  const rows = (last - first) / step

  const headRow = 4
  sh.getRange(headRow, 1).setValue('Time')
  barbers.forEach(function (b, i) { sh.getRange(headRow, i + 2).setValue(b.name) })
  style_(sh.getRange(headRow, 1, 1, barbers.length + 1))

  const wd = (weekdayOf(date) + 6) % 7
  const grid = []
  for (let r = 0; r < rows; r++) {
    const t = first + r * step
    const line = [fromMinutes12(t)]
    barbers.forEach(function (b) {
      const open = b.hours[wd].some(function (rg) { return t >= rg[0] && t < rg[1] })
      line.push(open ? '' : '-')
    })
    grid.push(line)
  }
  const body = sh.getRange(headRow + 1, 1, rows, barbers.length + 1)
  body.setValues(grid).setFontFamily('Arial').setFontSize(9).setVerticalAlignment('top')
  sh.getRange(headRow + 1, 1, rows, 1).setBackground('#eeeeee').setFontWeight('bold')
  barbers.forEach(function (b, i) {
    for (let r = 0; r < rows; r++) {
      if (grid[r][i + 1] === '-') {
        sh.getRange(headRow + 1 + r, i + 2).setBackground('#d9d9d9').setValue('')
      }
    }
  })

  // Paint each booking as one merged block across the rows it covers.
  sheet_(TAB.BOOKINGS).getDataRange().getValues().slice(1).forEach(function (r) {
    if (!r[B.ID] || r[B.STATUS] === 'Cancelled' || normDate_(r[B.DATE]) !== date) return
    const col = barbers.map(function (b) { return b.name }).indexOf(String(r[B.BARBER]).trim())
    if (col < 0) return
    const s = toMinutes(normTime_(r[B.START]))
    const e = toMinutes(normTime_(r[B.END]))
    if (isNaN(s) || isNaN(e) || s < first || e > last) return
    const top = headRow + 1 + Math.floor((s - first) / step)
    const span = Math.max(1, Math.ceil((e - s) / step))
    const cell = sh.getRange(top, col + 2, span, 1)
    if (span > 1) cell.merge()
    cell.setValue(r[B.CUSTOMER] + '\n' + r[B.SERVICE] + ' (' + r[B.MINUTES] + 'm)')
      .setBackground(r[B.STATUS] === 'Completed' ? '#d9ead3' : '#fce4d6')
      .setFontColor('#111111').setWrap(true).setFontWeight('bold')
      .setBorder(true, true, true, true, null, null, BRAND.red, SpreadsheetApp.BorderStyle.SOLID)
  })

  sh.setColumnWidth(1, 70)
  sh.setColumnWidths(2, Math.max(barbers.length, 1), 130)
  sh.setRowHeights(headRow + 1, rows, 24)
  sh.setFrozenRows(headRow)
  sh.setFrozenColumns(1)
}

/* Lets Node load this file for tests. Apps Script has no `module`, so this is skipped there. */
if (typeof module !== 'undefined') {
  module.exports = {
    toMinutes, fromMinutes, parseRanges, weekdayOf, addDays, buildSlots, clean_,
    minutesBetween_, canChange_, signature_, parseEventRef_
  }
}
