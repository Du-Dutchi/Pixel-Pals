import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { buildScene, seasonOf, timeOfDay, weatherKind } from './scene.js'
import type { Season, Weather, WeatherKind } from './scene.js'
import { FESTIVAL_NAMES, FESTIVALS, festivalNote, festivalOn } from './festive.js'
import { BILLBOARD_H, BILLBOARD_W, buildBillboard } from './billboard.js'
import type { Festival } from './festive.js'

// Warm clay and cream by day, a plum night sky after dark.
const { theme, problems } = makeColors({
  label: 'Pixel Pals',
  roles: { accent: '#c96442', danger: '#c0392b', success: '#5b8a4a', warning: '#b8860b', pro: '#7b5ea7' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#f5ebe0',
        'surface-1': '#f9f1e8',
        'surface-2': '#fcf7f1',
        'text-primary': '#2b1d16',
        'text-secondary': '#55423a',
        'text-muted': '#6e5a50',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#1c1828',
        'surface-1': '#241f33',
        'surface-2': '#2b253c',
        'surface-3': '#322b44',
        'text-primary': '#f3eadf',
        'text-secondary': '#d3c8bc',
        'text-muted': '#aea296',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: 'pixel-pals', glass: { blur: 10, opacity: 0.55 } },
}

const REDRAW_MS = 10 * 60 * 1000 // the sun or moon moves and a fresh cast is rolled every 10 minutes
const WEATHER_MAX_AGE = 25 * 60 * 1000

// Where the sky, the weather and the seasons come from. Set with /pals-location.
type Place = { name: string; lat: number; lon: number; tz: string }
const DEFAULT_PLACE: Place = { name: 'Sydney, Australia', lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' }

type Stored = {
  code: number
  cloud: number
  wind: number
  temp: number
  sunrise: number
  sunset: number
  offset: number // the place's UTC offset in hours, for when Intl is missing
  at: number
  place: string
}

const KINDS: WeatherKind[] = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'storm', 'snow']

type Net = { http: { fetch: (url: string) => Promise<{ ok: boolean; status: number; text: string }> } }
type Store = { store: { get: (k: string) => Promise<unknown>; set: (k: string, v: unknown) => Promise<void> } }

function isPlace(v: unknown): v is Place {
  const p = v as Place | undefined
  return !!p && typeof p.name === 'string' && typeof p.lat === 'number' && typeof p.lon === 'number' && typeof p.tz === 'string'
}

async function placeOf($: Store): Promise<Place> {
  const p = await $.store.get('place')
  return isPlace(p) ? p : DEFAULT_PLACE
}

async function storedWeather($: Store, place: Place): Promise<Stored | undefined> {
  const w = (await $.store.get('weather')) as Stored | undefined
  return w && w.place === place.name ? w : undefined
}

type LocalTime = { hour: number; year: number; month: number; day: number }

/** The local hour (0 to 24, with fractions) and date (month 0 to 11) in a time zone. */
function localTime(ms: number, tz: string, fallbackOffset: number): LocalTime {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(new Date(ms))
    const get = (type: string) => Number(parts.find(p => p.type === type)?.value)
    const [h, m, y, mo, d] = [get('hour'), get('minute'), get('year'), get('month'), get('day')]
    if ([h, m, y, mo, d].every(Number.isFinite)) return { hour: (h % 24) + m / 60, year: y, month: mo - 1, day: d }
  } catch {
    // no Intl, or an unknown zone: use the offset the weather service gave
  }
  const local = new Date(ms + fallbackOffset * 3600e3)
  return {
    hour: local.getUTCHours() + local.getUTCMinutes() / 60,
    year: local.getUTCFullYear(),
    month: local.getUTCMonth(),
    day: local.getUTCDate(),
  }
}

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']

function clockHour(iso: unknown): number | undefined {
  if (typeof iso !== 'string') return undefined
  const m = /T(\d\d):(\d\d)/.exec(iso)
  return m ? Number(m[1]) + Number(m[2]) / 60 : undefined
}

/** Fetches the place's current weather from Open-Meteo (free, no key). Returns an error, or nothing. */
async function refreshWeather($: Net & Store, now: number, force = false): Promise<string | undefined> {
  const place = await placeOf($)
  const old = await storedWeather($, place)
  if (!force && old && now - old.at < WEATHER_MAX_AGE) return undefined
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset' +
    `&timezone=${encodeURIComponent(place.tz)}&forecast_days=1`
  try {
    const res = await $.http.fetch(url)
    if (!res.ok) return `the weather service answered ${res.status}`
    const data = JSON.parse(res.text) as {
      utc_offset_seconds?: number
      current?: { temperature_2m?: number; weather_code?: number; cloud_cover?: number; wind_speed_10m?: number }
      daily?: { sunrise?: string[]; sunset?: string[] }
    }
    const c = data.current ?? {}
    const fresh: Stored = {
      code: c.weather_code ?? 2,
      cloud: c.cloud_cover ?? 30,
      wind: c.wind_speed_10m ?? 10,
      temp: c.temperature_2m ?? 20,
      sunrise: clockHour(data.daily?.sunrise?.[0]) ?? 6,
      sunset: clockHour(data.daily?.sunset?.[0]) ?? 19.4,
      offset: (data.utc_offset_seconds ?? 0) / 3600,
      at: now,
      place: place.name,
    }
    await $.store.set('weather', fresh)
    return undefined
  } catch (error) {
    return String(error)
  }
}

/** Finds a city with Open-Meteo's geocoding service. */
async function findPlace($: Net, query: string): Promise<Place | string> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`
  try {
    const res = await $.http.fetch(url)
    if (!res.ok) return `the place lookup answered ${res.status}`
    const data = JSON.parse(res.text) as {
      results?: { name: string; latitude: number; longitude: number; timezone?: string; country?: string; admin1?: string }[]
    }
    const hit = data.results?.[0]
    if (!hit) return `couldn't find "${query}". Try a bigger nearby city, or "City, Country".`
    const name = [hit.name, hit.admin1 !== hit.name ? hit.admin1 : undefined, hit.country].filter(Boolean).join(', ')
    return { name, lat: hit.latitude, lon: hit.longitude, tz: hit.timezone ?? 'UTC' }
  } catch (error) {
    return String(error)
  }
}

/** Stretches the real day so sunrise and sunset land where the sky colors expect them. */
function skyHour(hour: number, sunrise: number, sunset: number): number {
  const SR = 6
  const SS = 19.4
  if (!(sunrise > 0 && sunset > sunrise && sunset < 24)) return hour
  if (hour < sunrise) return (hour / sunrise) * SR
  if (hour < sunset) return SR + ((hour - sunrise) / (sunset - sunrise)) * (SS - SR)
  return SS + ((hour - sunset) / (24 - sunset)) * (24 - SS)
}

// ---------- the health bars: usage limits as hearts

type Limit = { kind: string; percentUsed: number; resetsAt?: string | undefined }

const BARS = [
  { kind: 'five_hour', label: '5h', color: '#e0533d', dark: '#c9a48f' },
  { kind: 'seven_day', label: 'Wk', color: '#f08a24', dark: '#c9a48f' },
] as const

function barsFrom(limits: Limit[]) {
  return BARS.flatMap(b => {
    const l = limits.find(x => x.kind === b.kind)
    return l ? [{ ...b, used: l.percentUsed }] : []
  })
}

/** Hearts left: each is 10% of the limit still unused; any health at all keeps one heart. */
function hearts(percentUsed: number): number {
  return Math.max(0, Math.min(10, Math.ceil((100 - percentUsed) / 10)))
}

const pct = (n: number) => `${Math.round(n)}%`.padStart(4)

const fmtHour = (h: number) => {
  const mins = Math.round(h * 60)
  return `${Math.floor(mins / 60) % 24}:${String(mins % 60).padStart(2, '0')}`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    await $.command.register({
      name: 'pals-location',
      description: 'Set where the Pixel Pals sky, weather and seasons come from, e.g. /pals-location London',
    })
    await $.command.register({
      name: 'pals-weather',
      description: 'Show the weather Pixel Pals is drawing, or preview one: /pals-weather rain (clear, partly, cloudy, fog, drizzle, storm, snow, live)',
    })
    await $.command.register({
      name: 'pals-festival',
      description: `Show the festival Pixel Pals is celebrating, or preview one: /pals-festival halloween (${FESTIVALS.join(', ')}, none, auto)`,
    })
    await $.command.register({
      name: 'pals-season',
      description: 'Preview a season: /pals-season winter (spring, summer, autumn, winter, auto)',
    })
    await $.command.register({
      name: 'pals-shuffle',
      description: 'Roll a fresh cast and landscape of Pixel Pals right now',
    })

    // Each tick moves the sun or moon, refreshes the weather now and then, and rolls a new cast.
    const now = await $.clock.now()
    const failed = await refreshWeather($, now)
    if (failed) $.ui.log(`pixel-pals: no live weather (${failed})`)
    await $.store.set('tick', Math.floor(now / REDRAW_MS))
    $.clock.every(REDRAW_MS, async () => {
      const t = await $.clock.now()
      await refreshWeather($, t)
      await $.store.set('tick', Math.floor(t / REDRAW_MS))
    })

    // the usage limits as they stand now; session.measure keeps them current
    try {
      const usage = await $.session.usage()
      await $.store.set('limits', usage.rateLimits.map(r => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt })))
    } catch {
      // no reading yet
    }

    const set = await $.theme.set(LOOK)
    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }

    return next(e)
  })

  on('command.run', { command: 'pals-location' }, async ($, e) => {
    const want = e.args.trim()
    if (!want) {
      const place = await placeOf($)
      const w = await storedWeather($, place)
      const { hour } = localTime(await $.clock.now(), place.tz, w?.offset ?? 0)
      return { text: `Pixel Pals follows ${place.name} (${place.tz}, ${fmtHour(hour)} there). Change it with /pals-location <city>.` }
    }
    const found = await findPlace($, want)
    if (typeof found === 'string') return { text: `Couldn't set the location: ${found}` }
    await $.store.set('place', found)
    const failed = await refreshWeather($, await $.clock.now(), true)
    return {
      text:
        `Pixel Pals now follows ${found.name} (${found.tz}).` +
        (failed ? ` The weather didn't load yet (${failed}); it'll retry within 10 minutes.` : ''),
    }
  })

  on('command.run', { command: 'pals-weather' }, async ($, e) => {
    const want = e.args.trim().toLowerCase()
    if (want === 'live') {
      await $.store.set('weatherOverride', '')
      const failed = await refreshWeather($, await $.clock.now(), true)
      return { text: failed ? `Back to live weather, but the fetch failed: ${failed}` : 'Back to the live sky.' }
    }
    if (want) {
      if (!KINDS.includes(want as WeatherKind)) return { text: `Try one of: ${KINDS.join(', ')}, or live.` }
      await $.store.set('weatherOverride', want)
      return { text: `Previewing ${want}. Type /pals-weather live to go back to the real sky.` }
    }
    const place = await placeOf($)
    const w = await storedWeather($, place)
    const override = await $.store.get('weatherOverride')
    if (!w) return { text: `No live weather for ${place.name} yet.` }
    const mins = Math.round(((await $.clock.now()) - w.at) / 60000)
    return {
      text:
        `${place.name}: ${weatherKind(w.code)}, ${Math.round(w.temp)}°C, ${w.cloud}% cloud, wind ${Math.round(w.wind)} km/h ` +
        `(checked ${mins} min ago). Sunrise ${fmtHour(w.sunrise)}, sunset ${fmtHour(w.sunset)}.` +
        (override ? ` Previewing ${String(override)} instead; /pals-weather live to go back.` : ''),
    }
  })

  on('command.run', { command: 'pals-festival' }, async ($, e) => {
    const want = e.args.trim().toLowerCase()
    if (want === 'auto') {
      await $.store.set('festivalOverride', '')
      return { text: 'Festivals follow the calendar again.' }
    }
    if (want === 'none' || FESTIVALS.includes(want as Festival)) {
      await $.store.set('festivalOverride', want)
      return {
        text: want === 'none' ? 'Festivals are off. /pals-festival auto turns them back on.' : `Previewing ${FESTIVAL_NAMES[want as Festival]}. /pals-festival auto goes back to the calendar.`,
      }
    }
    if (want) return { text: `Try one of: ${FESTIVALS.join(', ')}, none or auto.` }
    const place = await placeOf($)
    const w = await storedWeather($, place)
    const t = localTime(await $.clock.now(), place.tz, w?.offset ?? 0)
    const override = await $.store.get('festivalOverride')
    return {
      text:
        festivalNote(t.year, t.month, t.day) +
        (override ? ` (You're previewing ${override === 'none' ? 'no festival' : FESTIVAL_NAMES[override as Festival]}; /pals-festival auto goes back.)` : ''),
    }
  })

  on('command.run', { command: 'pals-season' }, async ($, e) => {
    const want = e.args.trim().toLowerCase()
    if (want === 'auto' || !want) {
      await $.store.set('seasonOverride', '')
      return { text: 'Seasons follow the calendar again.' }
    }
    if (!SEASONS.includes(want as Season)) return { text: `Try one of: ${SEASONS.join(', ')}, or auto.` }
    await $.store.set('seasonOverride', want)
    return { text: `Previewing ${want}. /pals-season auto goes back to the calendar.` }
  })

  on('command.run', { command: 'pals-shuffle' }, async $ => {
    await $.store.set('shuffle', Math.floor(Math.random() * 1e9))
    return { text: 'Rolled a fresh cast of Pixel Pals.' }
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await $.store.set('limits', e.rateLimits.map(r => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt })))
    }
    return next(e)
  })

  // The terminal draws no backdrop, so there the bars sit in the gutter at the right of the prompt.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    const bars = barsFrom(((await $.store.get('limits')) as Limit[] | undefined) ?? [])
    if (bars.length === 0 || e.props.maxColumns < 12) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const wide = 22 // "5h ♥♥♥♥♥♥♥♥♥♥  28% used"
    const showHearts = e.props.maxColumns >= wide
    const row = (b: (typeof bars)[number]) => {
      const full = hearts(b.used)
      return (
        <Text>
          <Text dimColor>{b.label} </Text>
          {showHearts && <Text color={b.color}>{'♥'.repeat(full)}</Text>}
          {showHearts && <Text dimColor>{'♡'.repeat(10 - full)}</Text>}
          <Text>{pct(b.used)}</Text>
          <Text dimColor> used</Text>
        </Text>
      )
    }
    const sideBySide = e.props.maxColumns >= wide * bars.length + 3
    return (
      <Box flexDirection={sideBySide ? 'row' : 'column'} gap={sideBySide ? 3 : 0}>
        {bars.map(row)}
      </Box>
    )
  })

  // Mobile has no gutter beside the message box, so the bars go in a row just above it.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'mobile') return next(e)
    const bars = barsFrom(((await $.store.get('limits')) as Limit[] | undefined) ?? [])
    if (bars.length === 0) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="row" justifyContent="flex-end" gap={2}>
        {bars.map(b => {
          const full = hearts(b.used)
          return (
            <Text>
              <Text dimColor>{b.label} </Text>
              <Text color={b.color}>{'♥'.repeat(full)}</Text>
              <Text dimColor>{'♡'.repeat(10 - full)}</Text>
              <Text>{pct(b.used)}</Text>
            </Text>
          )
        })}
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Box, Svg } = $.ui.resolve(e)
    const place = await placeOf($)
    const w = await storedWeather($, place)
    const tick = Number((await $.store.get('tick')) ?? 0)
    const shuffle = Number((await $.store.get('shuffle')) ?? 0)
    const override = await $.store.get('weatherOverride')
    const now = await $.clock.now()

    const local = localTime(now, place.tz, w?.offset ?? 0)
    const hour = w ? skyHour(local.hour, w.sunrise, w.sunset) : local.hour
    const seasonOverride = await $.store.get('seasonOverride')
    const season: Season = SEASONS.includes(seasonOverride as Season) ? (seasonOverride as Season) : seasonOf(local.month, place.lat)
    const festivalOverride = await $.store.get('festivalOverride')
    const festival: Festival | undefined =
      festivalOverride === 'none'
        ? undefined
        : FESTIVALS.includes(festivalOverride as Festival)
          ? (festivalOverride as Festival)
          : festivalOn(local.year, local.month, local.day)
    const previewing = typeof override === 'string' && KINDS.includes(override as WeatherKind)
    const kind: WeatherKind = previewing ? (override as WeatherKind) : w ? weatherKind(w.code) : 'partly'
    const coverFor: Record<WeatherKind, number> = { clear: 5, partly: 40, cloudy: 90, fog: 80, drizzle: 85, rain: 95, storm: 100, snow: 90 }
    const weather: Weather = {
      kind,
      cloud: previewing || !w ? coverFor[kind] : w.cloud,
      wind: w?.wind ?? 10,
      temp: kind === 'snow' ? 0 : (w?.temp ?? 20),
    }
    const seed = (tick * 2654435761 + shuffle) >>> 0

    const scene = (
      <Svg
        source={buildScene({ hour, seed, weather, season, festival })}
        alt={`A pixel-art platformer on a ${kind} ${season} ${timeOfDay(hour)}${festival ? `, dressed up for ${FESTIVAL_NAMES[festival]},` : ''} where little clay-colored critters play, nap, dance and help each other`}
        isInteractive
      />
    )

    // On the desktop, the usage limits stand on a billboard at the bottom right, its own small
    // drawing, so a new reading redraws the sign and leaves the scene running.
    const bars = e.surface === 'desktop' ? barsFrom(((await $.store.get('limits')) as Limit[] | undefined) ?? []) : []
    if (bars.length === 0) return scene
    const width = 340
    const height = Math.round((width * BILLBOARD_H) / BILLBOARD_W)
    const used = bars.map(b => `${b.label === '5h' ? '5-hour' : 'weekly'} limit ${Math.round(b.used)}% used`).join(', ')
    return (
      <Box position="relative" width="100%" height="100%">
        <Box position="absolute" top={0} left={0} right={0} bottom={0}>
          {scene}
        </Box>
        <Box position="absolute" right={3} bottom={9}>
          <Svg
            source={buildBillboard(bars.map(b => ({ label: b.label, used: b.used, color: b.color, dark: b.dark })))}
            alt={`A billboard of hearts: ${used}`}
            width={width}
            height={height}
          />
        </Box>
      </Box>
    )
  })
}
