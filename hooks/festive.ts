// Festive seasons: which celebration, if any, the critters are dressed up for.
//
// Each event shows from 7 days before its date to 7 days after. Where two
// events' windows would overlap, the earlier one ends the day after its date
// and the later one starts the day after that (Christmas ends 26 December and
// New Year starts 27 December).

export type Festival = 'newyear' | 'lunar' | 'valentine' | 'easter' | 'halloween' | 'thanksgiving' | 'christmas'

export const FESTIVALS: Festival[] = ['newyear', 'lunar', 'valentine', 'easter', 'halloween', 'thanksgiving', 'christmas']

export const FESTIVAL_NAMES: Record<Festival, string> = {
  newyear: "New Year's",
  lunar: 'Lunar New Year',
  valentine: "Valentine's Day",
  easter: 'Easter',
  halloween: 'Halloween',
  thanksgiving: 'Thanksgiving',
  christmas: 'Christmas',
}

const DAY = 86400000
const dayNum = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / DAY)

/** Easter Sunday (Gregorian, the anonymous algorithm), as [month, day]. */
function easter(y: number): [number, number] {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return [month - 1, day]
}

/** US Thanksgiving: the fourth Thursday of November. */
function thanksgiving(y: number): number {
  const first = new Date(Date.UTC(y, 10, 1)).getUTCDay()
  return 1 + ((4 - first + 7) % 7) + 21
}

// Lunar New Year moves with the moon; these are its dates (month is 1-12).
const LUNAR: Record<number, [number, number]> = {
  2024: [2, 10], 2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13],
  2030: [2, 3], 2031: [1, 23], 2032: [2, 11], 2033: [1, 31], 2034: [2, 19], 2035: [2, 8],
  2036: [1, 28], 2037: [2, 15], 2038: [2, 4], 2039: [1, 24], 2040: [2, 12],
}

type Ev = { id: Festival; date: number; start: number; end: number }

function eventsOf(y: number): Ev[] {
  const list: [Festival, number][] = [
    ['newyear', dayNum(y, 0, 1)],
    ['valentine', dayNum(y, 1, 14)],
    ['easter', dayNum(y, ...easter(y))],
    ['halloween', dayNum(y, 9, 31)],
    ['thanksgiving', dayNum(y, 10, thanksgiving(y))],
    ['christmas', dayNum(y, 11, 25)],
  ]
  const lunar = LUNAR[y]
  if (lunar) list.push(['lunar', dayNum(y, lunar[0] - 1, lunar[1])])
  return list.map(([id, date]) => ({ id, date, start: date - 7, end: date + 7 }))
}

function calendar(y: number): Ev[] {
  const evs = [...eventsOf(y - 1), ...eventsOf(y), ...eventsOf(y + 1)].sort((a, b) => a.date - b.date)
  for (let i = 1; i < evs.length; i++) {
    const prev = evs[i - 1] as Ev
    const cur = evs[i] as Ev
    if (prev.end >= cur.start) {
      prev.end = Math.min(prev.date + 1, cur.date - 1)
      cur.start = Math.min(prev.end + 1, cur.date)
    }
  }
  return evs
}

/** The festival on a local date (month 0-11), if any. */
export function festivalOn(y: number, m: number, d: number): Festival | undefined {
  const today = dayNum(y, m, d)
  return calendar(y).find(e => e.start <= today && today <= e.end)?.id
}

const fmt = (n: number) => {
  const dt = new Date(n * DAY)
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** The festival showing now, or the next one, with its dates, for the command. */
export function festivalNote(y: number, m: number, d: number): string {
  const today = dayNum(y, m, d)
  const evs = calendar(y)
  const now = evs.find(e => e.start <= today && today <= e.end)
  if (now) return `${FESTIVAL_NAMES[now.id]} is on now (${fmt(now.start)} to ${fmt(now.end)}).`
  const next = evs.find(e => e.start > today)
  return next ? `No festival right now. Next up: ${FESTIVAL_NAMES[next.id]}, from ${fmt(next.start)} to ${fmt(next.end)}.` : 'No festival right now.'
}
