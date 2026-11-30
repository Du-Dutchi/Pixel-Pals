import type { Festival } from './festive.js'

// Builds the Pixel Pals backdrop: a pixel platformer whose sky follows the
// local hour and whose cast is rolled fresh from a seed on every redraw.

const P = 5 // one art pixel, in scene units
const W = 2400
const H = 1400
const GROUND = 1330

// ---------- seeded randomness

export type Rng = () => number

export function makeRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick<T>(rng: Rng, list: readonly T[]): T {
  const one = list[Math.floor(rng() * list.length)]
  if (one === undefined) throw new Error('empty list')
  return one
}

function range(rng: Rng, lo: number, hi: number): number {
  return lo + rng() * (hi - lo)
}

function shuffle<T>(rng: Rng, list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const a = out[i] as T
    out[i] = out[j] as T
    out[j] = a
  }
  return out
}

const r1 = (n: number) => Math.round(n * 10) / 10

// ---------- color

type Rgb = [number, number, number]

function hex(c: string): Rgb {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function toHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
}

function mix(a: string, b: string, t: number): string {
  const x = hex(a)
  const y = hex(b)
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t])
}

// ---------- sky by hour

type Sky = {
  top: string
  bottom: string
  hill1: string
  hill2: string
  cloud: string
  light: number
  stars: number
}
type SkyKey = Sky & { h: number }

const SKY: SkyKey[] = [
  { h: 0, top: '#120f24', bottom: '#2a2140', hill1: '#2c243e', hill2: '#221b31', cloud: '#352d4c', light: 0.35, stars: 1 },
  { h: 4.8, top: '#1b1735', bottom: '#46395e', hill1: '#382e4a', hill2: '#2c243c', cloud: '#55476c', light: 0.45, stars: 0.75 },
  { h: 6.2, top: '#e59a86', bottom: '#ffd6a6', hill1: '#d4927b', hill2: '#bd7a69', cloud: '#ffe0cf', light: 0.8, stars: 0 },
  { h: 8, top: '#a9d3ec', bottom: '#fbe9d9', hill1: '#e8c2a5', hill2: '#dbab8c', cloud: '#fffaf2', light: 1, stars: 0 },
  { h: 16.5, top: '#9ccae8', bottom: '#fbe5cf', hill1: '#e6bd9f', hill2: '#d8a585', cloud: '#fffaf2', light: 1, stars: 0 },
  { h: 18.6, top: '#f0a77e', bottom: '#ffdcae', hill1: '#de9d7d', hill2: '#c88568', cloud: '#ffe3c8', light: 0.88, stars: 0 },
  { h: 19.8, top: '#4f3c6e', bottom: '#e0806b', hill1: '#694660', hill2: '#55384f', cloud: '#94698a', light: 0.6, stars: 0.35 },
  { h: 21.2, top: '#161229', bottom: '#2e2445', hill1: '#2e2641', hill2: '#241c34', cloud: '#3a3152', light: 0.38, stars: 1 },
  { h: 24, top: '#120f24', bottom: '#2a2140', hill1: '#2c243e', hill2: '#221b31', cloud: '#352d4c', light: 0.35, stars: 1 },
]

function skyAt(hour: number): Sky {
  for (let i = 0; i < SKY.length - 1; i++) {
    const a = SKY[i] as SkyKey
    const b = SKY[i + 1] as SkyKey
    if (hour >= a.h && hour <= b.h) {
      const t = (hour - a.h) / (b.h - a.h || 1)
      return {
        top: mix(a.top, b.top, t),
        bottom: mix(a.bottom, b.bottom, t),
        hill1: mix(a.hill1, b.hill1, t),
        hill2: mix(a.hill2, b.hill2, t),
        cloud: mix(a.cloud, b.cloud, t),
        light: a.light + (b.light - a.light) * t,
        stars: a.stars + (b.stars - a.stars) * t,
      }
    }
  }
  return SKY[0] as SkyKey
}

export type TimeOfDay = 'night' | 'dawn' | 'day' | 'dusk'

export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 21 || hour < 5) return 'night'
  if (hour < 8) return 'dawn'
  if (hour < 18) return 'day'
  return 'dusk'
}

// ---------- weather and season

export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'storm' | 'snow'
export type Weather = { kind: WeatherKind; cloud: number; wind: number; temp: number }
export type Season = 'summer' | 'autumn' | 'winter' | 'spring'

/** The season by month (0 = January) and latitude: the south's summer is the north's winter. */
export function seasonOf(month: number, latitude: number): Season {
  if (latitude >= 0) month = (month + 6) % 12
  if (month === 11 || month <= 1) return 'summer'
  if (month <= 4) return 'autumn'
  if (month <= 7) return 'winter'
  return 'spring'
}

/** WMO weather codes, as Open-Meteo reports them, to what the scene draws. */
export function weatherKind(code: number): WeatherKind {
  if (code <= 1) return 'clear'
  if (code === 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 51 && code <= 57) return 'drizzle'
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if (code >= 95) return 'storm'
  return 'partly'
}

const GLOOM: Record<WeatherKind, number> = { clear: 0, partly: 0.08, cloudy: 0.4, fog: 0.5, drizzle: 0.4, rain: 0.55, storm: 0.7, snow: 0.45 }

// ---------- pixel art

const INK: Record<string, string> = {
  K: '#2b1d16', W: '#fff7ec', C: '#f2a3a0', R: '#e0533d', Y: '#f6c445', B: '#4a6fa5',
  G: '#6f9b5a', S: '#8a8f99', T: '#6b4a3a', L: '#3b3f4a', E: '#7fd0ff', N: '#2e3550',
  F: '#ff8a3d', P: '#b48ce0', V: '#7ac27a', X: '#fff3c4',
}

type Skin = { o: string; d: string; h: string }

const SKINS: Skin[] = [
  { o: '#d97757', d: '#b25a3e', h: '#ef9a7c' },
  { o: '#eea47f', d: '#c97f5c', h: '#f7c4a8' },
  { o: '#b8553a', d: '#8e3f2a', h: '#d4785b' },
  { o: '#efe2c8', d: '#c9b693', h: '#fffaf0' },
  { o: '#e8826b', d: '#c0614c', h: '#f6a993' },
  { o: '#c9a27e', d: '#a07e5e', h: '#e3c4a4' },
  { o: '#e49a6a', d: '#bb7445', h: '#f3bd95' },
]

const BODY = [
  '..D......D..',
  '..OO....OO..',
  '.OHHOOOOOOO.',
  'OOHOOOOOOOOO',
  'OOOKOOOOKOOO',
  'OOOKOOOOKOOO',
  'OOOOOOOOOOOO',
  'OCCOOOOOOCCO',
  '.OOOOOOOOOO.',
  '.DD......DD.',
]

type Face = 'plain' | 'happy' | 'sleep' | 'wow' | 'wink'

const FACES: Record<Face, [string, string]> = {
  plain: ['OOOKOOOOKOOO', 'OOOKOOOOKOOO'],
  happy: ['OOKOKOOKOKOO', 'OOOOOOOOOOOO'],
  sleep: ['OOOOOOOOOOOO', 'OOKKOOOOKKOO'],
  wow: ['OOKKOOOOKKOO', 'OOKKOOOOKKOO'],
  wink: ['OOOKOOOOOOOO', 'OOOKOOOKKKOO'],
}

function body(face: Face): string[] {
  const rows = [...BODY]
  rows[4] = FACES[face][0]
  rows[5] = FACES[face][1]
  return rows
}

function paths(grid: readonly string[], colors: Record<string, string>, ox = 0, oy = 0, px = P): string {
  const by: Record<string, string[]> = {}
  grid.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const c = row[x] as string
      if (c === '.') {
        x++
        continue
      }
      let x2 = x
      while (x2 < row.length && row[x2] === c) x2++
      const w = (x2 - x) * px
      ;(by[c] ??= []).push(`M${r1(ox + x * px)} ${r1(oy + y * px)}h${w}v${px}h${-w}z`)
      x = x2
    }
  })
  return Object.entries(by)
    .map(([c, segs]) => `<path fill="${colors[c] ?? INK[c] ?? '#000'}" d="${segs.join('')}"/>`)
    .join('')
}

const art = (grid: readonly string[], ox = 0, oy = 0, colors: Record<string, string> = {}) =>
  paths(grid, colors, ox * P, oy * P)

const HATS: Record<string, string> = {
  none: '',
  party: art(['...Y..', '..RYR.', '.YRYRY', 'RYRYRY'], 3, -4),
  phones: art(['...LLLLLL...', '..L......L..', 'LL........LL', 'LL........LL'], 0, -2),
  bow: art(['R.R', 'RRR', 'R.R'], 8, -1),
  scarf: art(['BBBBBBBBBBBB', '.........BB.', '.........BB.'], 0, 7.6),
  glasses: art(['LLLL.LLLL', 'LEEL.LEEL', 'LLLLLLLLL'], 1.5, 3),
  shades: art(['KKKK.KKKK', 'KKKKKKKKK', '.KK...KK.'], 1.5, 3.4),
  crown: art(['Y.Y.Y', 'YYYYY', 'YRYEY'], 3.5, -2),
  sprout: art(['.VV.VV', '..VVV.', '...V..', '...V..'], 3, -4),
  nightcap: art(['.....PP', '...PPPX', '.PPPPP.', 'PPPPPPP', 'XXXXXXXX'], 2, -4),
  beanie: art(['..RRRRRRRR..', '.RRRRRRRRRR.', 'WWWWWWWWWWWW'], 0, -1),
  umbrella: art(['....BBBBBB....', '..BBBBBBBBBB..', '.BBBBBBBBBBBB.', 'BWBBWBBWBBWBBW', '......K.......', '......K.......', '......K.......', '......K.......', '......K.......'], -1, -9),
  santa: art(['.......RRWW.', '.....RRRRWW.', '...RRRRRRR..', 'WWWWWWWWWWWW'], 0, -3),
  bunny: art(['WW....WW', 'WC....CW', 'WC....CW', 'WC....CW', 'WW....WW'], 2, -5),
  witch: art(['......KK......', '.....KKK......', '....KKKKK.....', '....PPPPP.....', 'KKKKKKKKKKKKKK'], -1, -4),
  ghost: art(['....WWWW....', '..WWWWWWWW..', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'WWWKWWWWKWWW', 'WWWKWWWWKWWW', 'WWWWWWWWWWWW', 'WWWWWKKWWWWW', 'WWWWWWWWWWWW', 'W.WW.WW.WW.W'], 0, 0),
  lunar: art(['...RRRRRR...', '..RYRRRRYR..', 'RRRRRRRRRRRR'], 0, -2),
  heartband: art(['R.R', 'RRR', '.R.'], 4.5, -3),
  leafcrown: art(['F.Y.F.Y.F', 'FYFYFYFYF'], 1.5, -1),
  dragon: art(['..RR........', '.RRRRYY.....', 'RRWKRRRRR...', 'RRRRRRRRRRR.', 'YRRRRRRRRRRR', '.Y.Y.RRRRRR.'], -2, -3),
  umbrellaR: art(['....RRRRRR....', '..RRRRRRRRRR..', '.RRRRRRRRRRRR.', 'RYRRYRRYRRYRRY', '......K.......', '......K.......', '......K.......', '......K.......', '......K.......'], -1, -9),
}

const DAY_HATS = ['none', 'none', 'party', 'phones', 'bow', 'scarf', 'glasses', 'shades', 'crown', 'sprout', 'beanie']
const NIGHT_HATS = ['none', 'none', 'phones', 'bow', 'scarf', 'glasses', 'nightcap', 'nightcap', 'beanie', 'crown']

const SEASON_HATS: Record<Season, string[]> = {
  summer: ['shades', 'shades', 'party', 'sprout'],
  autumn: ['scarf', 'beanie', 'phones'],
  winter: ['beanie', 'beanie', 'scarf', 'scarf'],
  spring: ['sprout', 'sprout', 'bow', 'party'],
}

const FEST_HATS: Record<Festival, string[]> = {
  christmas: ['santa'],
  newyear: ['party', 'party', 'crown'],
  lunar: ['lunar'],
  valentine: ['heartband'],
  easter: ['bunny'],
  halloween: ['witch', 'ghost'],
  thanksgiving: ['leafcrown'],
}

type Ctx = {
  rng: Rng
  tod: TimeOfDay
  light: number
  weather: Weather
  season: Season
  wet: boolean
  hot: boolean
  festival: Festival | undefined
}

function critter(ctx: Ctx, face: Face = 'plain', hat?: string): string {
  const skin = pick(ctx.rng, SKINS)
  let h = hat
  if (h === undefined && ctx.wet && face !== 'sleep' && ctx.rng() < 0.6) h = pick(ctx.rng, ['umbrella', 'umbrellaR'])
  if (h === undefined && ctx.festival && face !== 'sleep' && ctx.rng() < 0.45) h = pick(ctx.rng, FEST_HATS[ctx.festival])
  h ??= pick(ctx.rng, [...(ctx.tod === 'night' ? NIGHT_HATS : DAY_HATS), ...SEASON_HATS[ctx.season]])
  return paths(body(face), { O: skin.o, D: skin.d, H: skin.h }) + (HATS[h] ?? '')
}

const INKED = { I: 'var(--ink)' }
const BALL = art(['.RR.', 'RWRR', 'RRRR', '.RR.'])
const SPARK = art(['..Y..', '..Y..', 'YYWYY', '..Y..', '..Y..'])
const HEART = art(['.R.R.', 'RRRRR', 'RRRRR', '.RRR.', '..R..'])
const NOTE = art(['..II', '..I.', '..I.', 'III.', 'II..'], 0, 0, INKED)
const BANG = art(['II', 'II', 'II', '..', 'II'], 0, 0, INKED)
const QUERY = art(['III.', '...I', '.II.', '....', '.I..'], 0, 0, INKED)
const ZED = art(['III', '..I', '.I.', 'III'], 0, 0, INKED)
const CODE = art(['..I.....I.I..', '.I.....I...I.', 'I.....I.....I', '.I...I.....I.', '..I.I.....I..'], 0, 0, INKED)
const MUG = art(['WWWW.', 'WTTWW', 'WTTW.W', 'WWWW.'])
const LAPTOP = art(['..SSSSSSSS', '..SEEEEEES', '..SEEEEEES', '..SEEEEEES', '..SSSSSSSS', 'SSSSSSSSSSSS'])
const BALLOON = art(['.RRRR.', 'RWRRRR', 'RRRRRR', 'RRRRRR', '.RRRR.', '..RR..', '...K..', '...K..', '...K..', '...K..', '...K..'])
const FISH = art(['.EE..E', 'EEEEEE', '.EE..E'])
const LOG = art(['TTTTTTTTTTTTTT', 'KTTTTTTTTTTTTK'])
const FLAME = art(['..F...', '.FFF.F', '.FYF.F', 'FFYYFF', 'FYYYYF', '.FYYF.'])
const BLOCK = art(['KKKKKKKK', 'KYYYYYYK', 'KYWYYWYK', 'KYYWWYYK', 'KYYWWYYK', 'KYWYYWYK', 'KYYYYYYK', 'KKKKKKKK'])
const BIRD = art(['K...K', '.K.K.', '..K..'])
const FLOWER = art(['.Y.', 'YRY', '.Y.', '.G.', 'GG.', '.G.'])

// ---------- building blocks

function at(x: number, y: number, inner: string, cls = '', style = ''): string {
  const c = cls ? ` class="${cls}"` : ''
  const s = style ? ` style="${style}"` : ''
  return `<g transform="translate(${r1(x)} ${r1(y)})"><g${c}${s}>${inner}</g></g>`
}

function anim(dur: number, delay: number): string {
  return `animation-duration:${r1(dur)}s;animation-delay:${r1(delay)}s`
}

// top of the ground, then the earth under it
const GRASS: Record<Season, [string, string, string, string]> = {
  spring: ['#74b85a', '#62a44b', '#b97c5a', '#9d6446'],
  summer: ['#a6d97f', '#93c96b', '#c49067', '#ab7652'],
  autumn: ['#c9a24f', '#b08a3e', '#b97c5a', '#9d6446'],
  winter: ['#fbfcff', '#e4ebf4', '#efe0a6', '#e0cd8a'],
}

function groundColors(ctx: Ctx): Record<string, string> {
  const t = (1 - ctx.light) * 0.7
  const [g1, g2, d1, d2] = ctx.weather.kind === 'snow' ? GRASS.winter : GRASS[ctx.season]
  return {
    G: mix(g1, '#1a1630', t),
    g: mix(g2, '#1a1630', t),
    T: mix(d1, '#1a1630', t),
    t: mix(d2, '#1a1630', t),
  }
}

function platform(x: number, y: number, tiles: number, ctx: Ctx): string {
  const tile = ['GGGGGGGG', 'GgGGGgGG', 'TTTTTTTT', 'TtTTTTtT', 'TTTTtTTT', '.TTTTTT.']
  return at(x, y, paths(tile.map(r => r.repeat(tiles)), groundColors(ctx)))
}

/** A floating emote over a critter, at a random rhythm; about half get one. */
function emote(ctx: Ctx, x: number, y: number): string {
  if (ctx.rng() < 0.45) return ''
  const icon = pick(ctx.rng, [HEART, NOTE, BANG, QUERY, NOTE, SPARK])
  return at(x, y, icon, 'emote', anim(range(ctx.rng, 7, 16), range(ctx.rng, -10, 0)))
}

// ---------- activities: each draws from (x, floor y)

type Activity = (ctx: Ctx, x: number, y: number) => string

const catchGame: Activity = (ctx, x, y) => {
  const span = range(ctx.rng, 160, 240)
  const d = range(ctx.rng, 1.6, 2.6)
  let s = at(x + 10, y - 50, critter(ctx, 'happy') + emote(ctx, 20, -40), 'hop', anim(d * 2, 0))
  s += at(x + 20 + span, y - 50, critter(ctx), 'hop', anim(d * 2, d))
  s += `<g transform="translate(${r1(x + 65)} ${y - 45})"><g class="ballx" style="--span:${r1(span - 50)}px;${anim(d, 0)}"><g class="bally" style="${anim(d, 0)}">${BALL}</g></g></g>`
  return s
}

const sparkBlock: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 2.4, 4)
  const delay = range(ctx.rng, -3, 0)
  let s = at(x + 30, y - 150, BLOCK, 'bump', anim(d, delay))
  s += at(x + 38, y - 170, SPARK, 'sparkpop', anim(d, delay))
  s += at(x + 20, y - 50, critter(ctx), 'jump', anim(d, delay))
  if (ctx.rng() < 0.7) s += at(x + 150, y - 50, critter(ctx, 'happy') + emote(ctx, 20, -40), 'hop', anim(d, delay + 0.6))
  return s
}

const nap: Activity = (ctx, x, y) => {
  let s = ''
  const n = ctx.tod === 'night' ? 2 : 1
  for (let i = 0; i < n; i++) {
    const cx = x + 30 + i * 110
    s += at(cx, y - 50, critter(ctx, 'sleep', ctx.tod === 'night' ? 'nightcap' : undefined), 'breathe', anim(range(ctx.rng, 3, 4.5), range(ctx.rng, -3, 0)))
    for (let z = 0; z < 3; z++) s += at(cx + 60, y - 70, ZED, 'zz', anim(4, -z * 1.33 - i * 0.6))
  }
  return s
}

const coffeeRun: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 10, 15)
  let s = at(x + 20, y - 50, critter(ctx, 'plain', 'glasses'), 'type')
  s += at(x + 80, y - 30, LAPTOP)
  for (let i = 0; i < 2; i++) s += at(x + 72, y - 85, CODE, 'code', anim(4, -i * 2))
  s += at(x + 70, y - 60, MUG, 'mugdone', anim(d, 0))
  s += at(x + 32, y - 90, HEART, 'heart', anim(d, 0))
  s += `<g transform="translate(${x + 270} ${y - 50})"><g class="courier" style="${anim(d, 0)}"><g class="flipC" style="${anim(d, 0)}"><g class="walkbob">${critter(ctx)}<g class="mugcarry" style="${anim(d, 0)}" transform="translate(-14 25)">${MUG}</g></g></g></g></g>`
  return s
}

const seesaw: Activity = (ctx, x, y) => {
  const plank = paths(['T'.repeat(68)], { T: '#8a5a3c' }, -170, 0)
  let s = `<g transform="translate(${x + 190} ${y - 30})">${paths(['...SS...', '..SSSS..', '.SSSSSS.', 'SSSSSSSS'], {}, -20, 5)}`
  s += `<g class="seesaw" style="${anim(range(ctx.rng, 1.8, 3), 0)}">${plank}`
  s += at(-165, -50, critter(ctx, 'happy')) + at(105, -50, critter(ctx, 'wow')) + '</g></g>'
  return s
}

const highFive: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 6, 10)
  const delay = range(ctx.rng, -6, 0)
  let s = at(x, y - 50, critter(ctx), 'hfL', anim(d, delay))
  s += at(x + 240, y - 50, critter(ctx), 'hfR', anim(d, delay))
  s += at(x + 158, y - 80, SPARK, 'hfspark', anim(d, delay))
  return s
}

const dance: Activity = (ctx, x, y) => {
  let s = ''
  const n = 2 + Math.floor(ctx.rng() * 2)
  const beat = range(ctx.rng, 0.45, 0.7)
  for (let i = 0; i < n; i++) {
    s += at(x + 20 + i * 95, y - 50, critter(ctx, i % 2 ? 'happy' : 'wink'), i % 2 ? 'dance' : 'dance2', anim(beat * 2, -i * beat * 0.5))
    s += at(x + 50 + i * 95, y - 75, NOTE, 'note', anim(range(ctx.rng, 2.5, 4), range(ctx.rng, -4, 0)))
  }
  return s
}

const campfire: Activity = (ctx, x, y) => {
  let s = at(x + 117, y - 10, LOG)
  s += at(x + 137, y - 40, FLAME, 'flame', anim(range(ctx.rng, 0.9, 1.4), 0))
  s += at(x + 20, y - 50, critter(ctx, 'happy') + emote(ctx, 20, -40), 'sway', anim(range(ctx.rng, 3, 4), 0))
  s += at(x + 225, y - 50, critter(ctx, ctx.rng() < 0.4 ? 'sleep' : 'plain'), 'sway', anim(range(ctx.rng, 3, 4), -1.5))
  return s
}

const fishing: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 6, 11)
  let s = at(x + 280, y - 50, critter(ctx))
  s += `<path d="M${x + 330} ${y - 25}L${x + 380} ${y - 85}" stroke="#6b4a3a" stroke-width="4"/>`
  s += `<g class="bobber" style="${anim(2.5, 0)}"><path d="M${x + 380} ${y - 85}V${y + 80}" stroke="var(--ink)" stroke-width="1.5" opacity="0.7" fill="none"/>${at(x + 376, y + 75, art(['RR', 'WW']))}</g>`
  s += at(x + 380, y + 60, FISH, 'fishjump', anim(d, range(ctx.rng, -d, 0)))
  s += at(x + 305, y - 90, BANG, 'bangpop', anim(d, 0))
  return s
}

const tower: Activity = (ctx, x, y) => {
  const n = 2 + Math.floor(ctx.rng() * 2)
  let inner = ''
  for (let i = 0; i < n; i++) inner += at(0, -50 * (i + 1), critter(ctx, i === n - 1 ? 'happy' : 'wow'))
  return at(x + 130, y, inner, 'wobble', anim(range(ctx.rng, 2.5, 4), 0))
}

const chase: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 7, 12)
  const delay = range(ctx.rng, -d, 0)
  const runner = (dx: number, lag: number, face: Face) =>
    `<g transform="translate(${x + dx} ${y - 50})"><g class="chase" style="${anim(d, delay - lag)}"><g class="flipX" style="${anim(d, delay - lag)}"><g class="walkbob">${critter(ctx, face)}</g></g></g></g>`
  return runner(80, 0, 'happy') + runner(0, 0.6, 'wow')
}

const stargaze: Activity = (ctx, x, y) => {
  let s = ''
  for (let i = 0; i < 2; i++) s += at(x + 30 + i * 100, y - 50, critter(ctx, 'happy') + emote(ctx, 20, -40), 'lookup', anim(range(ctx.rng, 5, 8), -i))
  s += at(x + 240, y - 30, FLOWER)
  return s
}

const garden: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 8, 12)
  let s = at(x + 20, y - 50, critter(ctx, 'happy'), 'hop', anim(3, 0))
  for (let i = 0; i < 4; i++) s += at(x + 120 + i * 45, y - 30, FLOWER, 'grow', anim(d, -i * (d / 4)))
  return s
}

const PUDDLE = art(['..EEEEEEEE..', 'EEEEWEEEEEEE', '..EEEEEEEE..'])
const DROP = art(['.E.', 'EEE', '.E.'])

const puddles: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 2, 3)
  let s = at(x + 60, y - 10, PUDDLE)
  s += at(x + 70, y - 50, critter(ctx, 'happy', 'none'), 'jump', anim(d, 0))
  for (let i = 0; i < 3; i++) s += at(x + 70 + i * 22, y - 20, DROP, 'splash', anim(d, 0))
  s += at(x + 190, y - 50, critter(ctx, 'wow'), 'hop', anim(d * 2, d / 2))
  return s
}

const TOWEL = art(['RRWWRRWWRRWWRRWWRRWW'])
const PARASOL_GRID = ['....RRRRWWWW....', '..RRRRWWWWRRRR..', 'RRRRWWWWRRRRWWWW', '.......K........', '.......K........', '.......K........', '.......K........', '.......K........', '.......K........', '.......K........', '.......K........']
const ICECREAM = art(['.WP.', 'WWPP', '.YY.', '.YY.', '..Y.'])

const beach: Activity = (ctx, x, y) => {
  let s = `<g transform="translate(${x + 15} ${y - 88})">${paths(PARASOL_GRID, {}, 0, 0, 8)}</g>`
  s += at(x + 60, y - 5, TOWEL)
  s += at(x + 70, y - 50, critter(ctx, 'happy', 'shades'), 'breathe', anim(4, 0))
  s += at(x + 190, y - 50, critter(ctx, 'wink') + at(-10, 20, ICECREAM), 'sway', anim(3, 0))
  return s
}

const SNOWMAN = art(['..KKKK..', '..KKKK..', '.KKKKKK.', '.WWWWWW.', 'WWKWWKWW', 'WWWWFWWW', 'WWWWWWWW', '.WWWWWW.', 'WWWWWWWWW', 'WWWWKWWWWW', 'WWWWWWWWWW', 'WWWWKWWWWW', '.WWWWWWWW.'])

const snowman: Activity = (ctx, x, y) => {
  let s = at(x + 120, y - 65, SNOWMAN)
  s += at(x + 20, y - 50, critter(ctx, 'happy', 'beanie'), 'hop', anim(3, 0))
  s += at(x + 210, y - 50, critter(ctx, 'wow', 'scarf'), 'hop', anim(3, 1.5))
  return s
}

// ---------- seasonal play

const KITE = art(['...R...', '..RYR..', '.RYYYR.', 'RYYYYYR', '.RYYYR.', '..RYR..', '...R...', '...K...', '..K....', '...K...', '....K..'])
const SNOWBALL = art(['.MM.', 'MMMM', 'MMMM', '.MM.'], 0, 0, { M: '#ffffff' })
const SLED = art(['R...........', 'RRRRRRRRRRRR', '.K.......K..'])
const PILE = ['....FYF....', '..FYFFYFF..', '.FFYFFFYFF.', 'FYFFYFFFYFF']

/** Two critters tossing something back and forth. */
function tossGame(ball: string, hats: [string?, string?] = []): Activity {
  return (ctx, x, y) => {
    const span = range(ctx.rng, 160, 240)
    const d = range(ctx.rng, 1.6, 2.6)
    let s = at(x + 10, y - 50, critter(ctx, 'happy', hats[0]) + emote(ctx, 20, -40), 'hop', anim(d * 2, 0))
    s += at(x + 20 + span, y - 50, critter(ctx, 'wink', hats[1]), 'hop', anim(d * 2, d))
    s += `<g transform="translate(${r1(x + 65)} ${y - 45})"><g class="ballx" style="--span:${r1(span - 50)}px;${anim(d, 0)}"><g class="bally" style="${anim(d, 0)}">${ball}</g></g></g>`
    return s
  }
}

const kite: Activity = (ctx, x, y) => {
  const kx = x + 170
  const ky = y - 230
  let s = at(x + 30, y - 50, critter(ctx, 'happy') + emote(ctx, 20, -40), 'hop', anim(4, 0))
  s += `<path d="M${x + 80} ${y - 25}Q${x + 150} ${y - 90} ${kx + 17} ${ky + 35}" stroke="var(--ink)" stroke-width="1.5" fill="none" opacity="0.6"/>`
  s += at(kx, ky, KITE, 'kite', anim(range(ctx.rng, 3, 5), 0))
  return s
}

const leafPile: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 2.6, 3.6)
  const leafColors = ['#e8892b', '#f6cd4c', '#d9732a', '#f0b429']
  let s = at(x + 105, y - 50, critter(ctx, 'happy'), 'dive', anim(d, 0))
  s += `<g transform="translate(${x + 85} ${y - 24})">${paths(PILE, { F: '#e8892b', Y: '#f6cd4c' }, 0, 0, 6)}</g>`
  for (let i = 0; i < 4; i++) s += at(x + 98 + i * 18, y - 32, art(['XX', '.X'], 0, 0, { X: pick(ctx.rng, leafColors) }), 'splash', anim(d, 0))
  s += at(x + 255, y - 50, critter(ctx, 'wow'), 'hop', anim(d * 2, d / 2))
  return s
}

const sledding: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 6, 9)
  let s = `<g transform="translate(${x} ${y - 63})"><g class="sled" style="${anim(d, range(ctx.rng, -d, 0))}">${critter(ctx, 'happy', 'beanie')}${at(-2, 48, SLED)}</g></g>`
  s += at(x + 320, y - 50, critter(ctx, 'wow', 'scarf') + emote(ctx, 20, -40), 'hop', anim(3, 0))
  return s
}

const skating: Activity = (ctx, x, y) => {
  let s = `<rect x="${x + 10}" y="${y - 8}" width="330" height="12" fill="#cfe8f5"/><rect x="${x + 50}" y="${y - 6}" width="70" height="4" fill="#ffffff" opacity="0.7"/>`
  s += at(x + 30, y - 55, critter(ctx, 'happy', 'scarf'), 'skate', anim(range(ctx.rng, 3, 5), 0))
  s += at(x + 260, y - 55, critter(ctx, 'wink', 'beanie'), 'skate2', anim(range(ctx.rng, 3, 5), -1))
  return s
}

// ---------- festive play

const XMAS_TREE = [
  '.......Y......', '......YYY.....', '.......G......', '......GGG.....', '.....GGRGG....', '....GGGGGGG...',
  '.....GGGGG....', '....GGBGGGGG..', '...GGGGGGGYGG.', '....GGGGGGG...', '...GGRGGGGGGG.', '..GGGGGGGGBGGG',
  '.GGGGYGGGGGGGGG', '.......TT......', '.......TT......',
]
const GIFT = ['..X.X..', '...X...', 'BBBXBBB', 'BBBXBBB', 'XXXXXXX', 'BBBXBBB', 'BBBXBBB']
const giftArt = (rng: Rng) => {
  const [b, x] = pick(rng, [['#3f7d4a', '#e0533d'], ['#4a6fa5', '#f6c445'], ['#e0533d', '#fff7ec'], ['#b48ce0', '#f6c445']] as const)
  return art(GIFT, 0, 0, { B: b, X: x })
}
const ENVELOPE = art(['RRRRRR', 'RYYYYR', 'RRYYRR', 'RRRRRR'])
const EGG = ['.XX.', 'XXXX', 'XYXX', 'XXXX', '.XX.']
const BASKET = art(['T....T', '.T..T.', 'TTTTTT', 'TYTFTT', '.TTTT.'])
const PUMPKIN = ['....G....', '..FFGFF..', '.FFFFFFF.', 'FFEFFFEFF', 'FFFFFFFFF', 'FFEEEEEFF', '.FFFFFFF.', '..FFFFF..']
const BAT = art(['K.......K', 'KK.KKK.KK', '.KKKKKKK.', '...K.K...'])
const PIE = art(['..YYYY..', '.YFFFFY.', 'YYYYYYYY'])
const CANDY = art(['.FFFF.', 'FKFFKF', 'FFFFFF', '.FFFF.'])
const LANTERN = art(['..K..', '.RRR.', 'RRYRR', 'RRYRR', 'RRYRR', '.RRR.', '..Y..', '..Y..'])

/** A critter walks over, hands something over, and walks back; the friend is delighted. */
function handOver(item: (rng: Rng) => string, giverHat: string, takerHat: string, reaction = HEART): Activity {
  return (ctx, x, y) => {
    const d = range(ctx.rng, 10, 14)
    const thing = item(ctx.rng)
    let s = at(x + 20, y - 50, critter(ctx, 'happy', takerHat), 'hop', anim(4, 0))
    s += at(x + 80, y - 40, thing, 'mugdone', anim(d, 0))
    s += at(x + 32, y - 90, reaction, 'heart', anim(d, 0))
    s += `<g transform="translate(${x + 270} ${y - 50})"><g class="courier" style="${anim(d, 0)}"><g class="flipC" style="${anim(d, 0)}"><g class="walkbob">${critter(ctx, 'plain', giverHat)}<g class="mugcarry" style="${anim(d, 0)}" transform="translate(-22 18)">${thing}</g></g></g></g></g>`
    return s
  }
}

/** A dance party in costume. */
function danceWith(hat: string, extra: (ctx: Ctx, x: number, y: number) => string = () => ''): Activity {
  return (ctx, x, y) => {
    let s = ''
    const beat = range(ctx.rng, 0.45, 0.7)
    for (let i = 0; i < 3; i++) {
      s += at(x + 20 + i * 95, y - 50, critter(ctx, i % 2 ? 'happy' : 'wink', hat), i % 2 ? 'dance' : 'dance2', anim(beat * 2, -i * beat * 0.5))
    }
    return s + extra(ctx, x, y)
  }
}

const confettiAround = (ctx: Ctx, x: number, y: number) => {
  let s = ''
  for (let i = 0; i < 12; i++) {
    const c = pick(ctx.rng, ['#e0533d', '#f6c445', '#7fd0ff', '#b48ce0', '#7ac27a', '#f2a7c3'])
    s += at(x + range(ctx.rng, 0, 320), y - range(ctx.rng, 140, 220), `<rect width="5" height="5" fill="${c}"/>`, 'confetti', anim(range(ctx.rng, 3, 5), range(ctx.rng, -5, 0)))
  }
  return s
}

const heartsAround = (ctx: Ctx, x: number, y: number) => {
  let s = ''
  for (let i = 0; i < 5; i++) s += at(x + 40 + i * 60, y - 80, HEART, 'note', anim(range(ctx.rng, 3, 5), range(ctx.rng, -5, 0)))
  return s
}

const christmasTree: Activity = (ctx, x, y) => {
  const tx = x + 120
  const ty = y - 90
  let s = `<g transform="translate(${tx} ${ty})">${paths(XMAS_TREE, { G: mix('#3f7d4a', '#1a1630', (1 - ctx.light) * 0.4) }, 0, 0, 6)}</g>`
  for (let i = 0; i < 9; i++) {
    const r = 4 + Math.floor(ctx.rng() * 8)
    const off = range(ctx.rng, -r * 0.45, r * 0.45)
    const c = pick(ctx.rng, ['#e0533d', '#f6c445', '#7fd0ff', '#f2a7c3'])
    s += `<rect class="twinkle" style="${anim(range(ctx.rng, 2.5, 4.5), range(ctx.rng, -4, 0))}" x="${Math.round(tx + (7 + off) * 6)}" y="${ty + r * 6}" width="6" height="6" fill="${c}"/>`
  }
  s += at(tx - 10, y - 35, giftArt(ctx.rng)) + at(tx + 60, y - 35, giftArt(ctx.rng))
  s += at(x + 15, y - 50, critter(ctx, 'happy', 'santa') + emote(ctx, 20, -40), 'hop', anim(3.5, 0))
  s += at(x + 250, y - 50, critter(ctx, 'wow', 'santa'), 'hop', anim(3.5, 1.7))
  return s
}

const dragonDance: Activity = (ctx, x, y) => {
  const d = range(ctx.rng, 8, 12)
  const delay = range(ctx.rng, -d, 0)
  const runner = (dx: number, lag: number, hat: string) =>
    `<g transform="translate(${x + dx} ${y - 50})"><g class="chase" style="${anim(d, delay - lag)}"><g class="flipX" style="${anim(d, delay - lag)}"><g class="walkbob">${critter(ctx, 'happy', hat)}</g></g></g></g>`
  return runner(120, 0, 'dragon') + runner(60, 0.35, 'lunar') + runner(0, 0.7, 'lunar')
}

const eggHunt: Activity = (ctx, x, y) => {
  let s = ''
  for (let i = 0; i < 5; i++) {
    const c = pick(ctx.rng, ['#f2a7c3', '#7fd0ff', '#f6c445', '#b48ce0', '#7ac27a'])
    s += at(x + 60 + i * 55, y - 25, art(EGG, 0, 0, { X: c, Y: '#fff7ec' }), 'eggfound', anim(9, -i * 1.8))
  }
  s += at(x + 20, y - 50, critter(ctx, 'happy', 'bunny') + at(42, 28, BASKET), 'skate', anim(range(ctx.rng, 4, 6), 0))
  s += at(x + 290, y - 50, critter(ctx, 'wow', 'bunny'), 'hop', anim(3, 0))
  return s
}

const pumpkinPatch: Activity = (ctx, x, y) => {
  const eyes = ctx.light < 0.7 ? '#f6c445' : '#6b3a1a'
  let s = ''
  for (const px of [90, 170, 260]) s += at(x + px, y - 40, art(PUMPKIN, 0, 0, { E: eyes }))
  s += at(x + 20, y - 50, critter(ctx, 'plain', 'ghost'), 'sway', anim(3, 0))
  s += at(x + 200, y - 50, critter(ctx, 'wow', 'witch') + at(15, -40, BANG, 'bangpop', anim(6, 0)), 'hop', anim(6, 0))
  return s
}

const ROAST = [
  '....DDDD.....',
  '..DDBBBBDD...',
  '.DBBLLBBBBD..',
  'DBBLBBBBBBBDW',
  'DBBBBBBBBBBDW',
  '.DDBBBBBBDD..',
  'PPPPPPPPPPPPP',
]
const SMALL_TABLE = ['TTTTTTTTTTTTTTTT', '.T............T.', '.T............T.', '.T............T.']

const feast: Activity = (ctx, x, y) => {
  const dim = (c: string) => mix(c, '#1a1630', (1 - ctx.light) * 0.35)
  let s = `<g transform="translate(${x + 115} ${y - 20})">${paths(SMALL_TABLE, { T: dim('#8a5a3c') })}</g>`
  s += `<g transform="translate(${x + 122} ${y - 55})">${paths(ROAST, { D: dim('#8a4a24'), B: dim('#c77a3a'), L: dim('#e0a05a'), W: '#fff7ec', P: '#fff7ec' })}</g>`
  s += at(x + 40, y - 50, critter(ctx, 'happy', 'leafcrown') + emote(ctx, 20, -40), 'hop', anim(range(ctx.rng, 3, 4.5), 0))
  s += at(x + 210, y - 50, critter(ctx, 'happy', 'leafcrown'), 'hop', anim(range(ctx.rng, 3, 4.5), -1.6))
  s += at(x + 147, y - 95, HEART, 'note', anim(4, 0))
  return s
}

type Kind = 'platform' | 'ground'
type Entry = {
  fn: Activity
  where: Kind[]
  when: TimeOfDay[]
  ok?: (ctx: Ctx) => boolean
  season?: Season[]
  festival?: Festival
}
const dry = (ctx: Ctx) => !ctx.wet && ctx.weather.kind !== 'snow'

const ALL: TimeOfDay[] = ['night', 'dawn', 'day', 'dusk']
const ACTIVITIES: Entry[] = [
  { fn: catchGame, where: ['platform', 'ground'], when: ['dawn', 'day', 'dusk'], ok: dry },
  { fn: puddles, where: ['platform', 'ground'], when: ['dawn', 'day', 'dusk'], ok: ctx => ctx.wet },
  { fn: beach, where: ['ground', 'platform'], when: ['day'], ok: ctx => ctx.hot && !ctx.wet },
  { fn: snowman, where: ['ground', 'platform'], when: ALL, ok: ctx => ctx.weather.kind === 'snow' },

  // the seasons
  { fn: kite, where: ['ground', 'platform'], when: ['dawn', 'day', 'dusk'], ok: dry, season: ['spring', 'autumn'] },
  { fn: garden, where: ['platform', 'ground'], when: ['dawn', 'day'], season: ['spring'] },
  { fn: beach, where: ['ground', 'platform'], when: ['day', 'dusk'], ok: dry, season: ['summer'] },
  { fn: tossGame(DROP, ['shades', 'shades']), where: ['ground', 'platform'], when: ['day', 'dusk'], ok: dry, season: ['summer'] },
  { fn: leafPile, where: ['ground', 'platform'], when: ['dawn', 'day', 'dusk'], ok: dry, season: ['autumn'] },
  { fn: snowman, where: ['ground', 'platform'], when: ALL, season: ['winter'] },
  { fn: tossGame(SNOWBALL, ['beanie', 'scarf']), where: ['ground', 'platform'], when: ['dawn', 'day', 'dusk'], season: ['winter'] },
  { fn: sledding, where: ['ground'], when: ['dawn', 'day', 'dusk'], season: ['winter'] },
  { fn: skating, where: ['ground', 'platform'], when: ALL, season: ['winter'] },

  // the festivals
  { fn: christmasTree, where: ['ground', 'platform'], when: ALL, festival: 'christmas' },
  { fn: handOver(giftArt, 'santa', 'santa'), where: ['ground', 'platform'], when: ALL, festival: 'christmas' },
  { fn: danceWith('party', confettiAround), where: ['ground', 'platform'], when: ALL, festival: 'newyear' },
  { fn: handOver(() => SPARK, 'party', 'crown', NOTE), where: ['ground', 'platform'], when: ALL, festival: 'newyear' },
  { fn: dragonDance, where: ['ground'], when: ALL, festival: 'lunar' },
  { fn: handOver(() => ENVELOPE, 'lunar', 'lunar'), where: ['ground', 'platform'], when: ALL, festival: 'lunar' },
  { fn: danceWith('lunar'), where: ['platform'], when: ALL, festival: 'lunar' },
  { fn: danceWith('heartband', heartsAround), where: ['ground', 'platform'], when: ALL, festival: 'valentine' },
  { fn: handOver(() => FLOWER, 'heartband', 'bow'), where: ['ground', 'platform'], when: ALL, festival: 'valentine' },
  { fn: eggHunt, where: ['ground', 'platform'], when: ALL, festival: 'easter' },
  { fn: danceWith('bunny'), where: ['ground', 'platform'], when: ALL, festival: 'easter' },
  { fn: pumpkinPatch, where: ['ground', 'platform'], when: ALL, festival: 'halloween' },
  { fn: handOver(() => CANDY, 'witch', 'ghost', SPARK), where: ['ground', 'platform'], when: ALL, festival: 'halloween' },
  { fn: feast, where: ['ground', 'platform'], when: ALL, festival: 'thanksgiving' },
  { fn: handOver(() => PIE, 'leafcrown', 'leafcrown'), where: ['ground', 'platform'], when: ALL, festival: 'thanksgiving' },
  { fn: sparkBlock, where: ['platform', 'ground'], when: ALL },
  { fn: nap, where: ['platform', 'ground'], when: ALL },
  { fn: coffeeRun, where: ['platform'], when: ALL },
  { fn: seesaw, where: ['ground'], when: ['dawn', 'day', 'dusk'], ok: dry },
  { fn: highFive, where: ['ground', 'platform'], when: ALL },
  { fn: dance, where: ['platform', 'ground'], when: ALL },
  { fn: campfire, where: ['ground', 'platform'], when: ['dusk', 'night'], ok: dry },
  { fn: fishing, where: ['platform'], when: ALL },
  { fn: tower, where: ['ground', 'platform'], when: ['dawn', 'day', 'dusk'] },
  { fn: chase, where: ['ground'], when: ['dawn', 'day', 'dusk'] },
  { fn: stargaze, where: ['platform', 'ground'], when: ['night', 'dusk'], ok: ctx => ctx.weather.cloud < 60 && !ctx.wet },
  { fn: garden, where: ['platform', 'ground'], when: ['dawn', 'day'], ok: ctx => ctx.season !== 'winter' },
]

// Where a scene can sit; the ids drive the narrow-screen rules in the CSS.
type Slot = { id: string; x: number; y: number; kind: Kind }

function slots(rng: Rng): Slot[] {
  const j = (n: number) => Math.round(range(rng, -n, n) / 5) * 5
  return [
    { id: 'a', x: 150 + j(30), y: 360 + j(40), kind: 'platform' },
    { id: 'b', x: 1870 + j(30), y: 340 + j(40), kind: 'platform' },
    { id: 'c', x: 130 + j(30), y: 790 + j(50), kind: 'platform' },
    { id: 'd', x: 1870 + j(30), y: 760 + j(50), kind: 'platform' },
    { id: 'e', x: 140 + j(20), y: GROUND, kind: 'ground' },
    { id: 'f', x: 1860 + j(20), y: GROUND, kind: 'ground' },
  ]
}

// ---------- the whole scene

type Terrain = 'rolling' | 'peaks' | 'mesas' | 'dunes' | 'cliffs'
const TERRAINS: Terrain[] = ['rolling', 'rolling', 'peaks', 'mesas', 'dunes', 'cliffs']

// far, middle and near hills for each season
const HILLS: Record<Season, [string, string, string]> = {
  spring: ['#9fd08a', '#82c06a', '#6aad55'],
  summer: ['#d4eeb4', '#c0e49c', '#aad886'],
  autumn: ['#e3c07a', '#d4a85c', '#c49046'],
  winter: ['#f8efc6', '#f3e5ae', '#ecd995'],
}

function heightFn(rng: Rng, base: number, style: Terrain, amp: number): (x: number) => number {
  const a = range(rng, 0, 6)
  const b = range(rng, 0, 6)
  const f1 = range(rng, 150, 280)
  const f2 = range(rng, 55, 110)
  return x => {
    let h: number
    if (style === 'peaks') h = 110 * Math.abs(Math.sin(x / (f1 * 0.8) + a)) + 25 * Math.sin(x / f2 + b)
    else if (style === 'mesas') h = Math.round((60 * Math.sin(x / f1 + a) + 30 * Math.sin(x / f2 + b)) / 45) * 45 + 40
    else if (style === 'cliffs') h = Math.round((80 * Math.sin(x / f1 + a) + 40 * Math.sin(x / f2 + b)) / 70) * 70 + 30
    else if (style === 'dunes') h = 70 * Math.sin(x / (f1 * 1.8) + a) + 15 * Math.sin(x / f2 + b)
    else h = 50 * Math.sin(x / f1 + a) + 30 * Math.sin(x / f2 + b)
    const y = base - Math.round(h * amp)
    return y - (y % 10)
  }
}

function hills(fn: (x: number) => number, color: string, step: number): string {
  let d = `M0 ${H}`
  for (let x = 0; x <= W + step; x += step) d += `V${fn(x)}H${x + step}`
  return `<path fill="${color}" d="${d}V${H}H0Z"/>`
}

const TREE_ROUND = ['..LLLL..', '.LLLLLL.', 'LLLHLLLL', 'LLLLLLLL', 'LLLLLLHL', '.LLLLLL.', '...TT...', '...TT...', '...TT...']
const TREE_PINE = ['...L...', '..LLL..', '..LLL..', '.LLLLL.', '.LLHLL.', 'LLLLLLL', '...T...', '...T...']
const TREE_BARE = ['T..T..T', '.T.T.T.', '..TTT..', '...T...', '...T...', '...T...', '...T...']

const FOLIAGE: Record<Season, string[]> = {
  summer: ['#7fbf5e', '#8cc96a', '#6aa851'],
  autumn: ['#f0b429', '#e8892b', '#f6cd4c', '#d9732a'],
  winter: ['#55705a', '#4c6652'],
  spring: ['#f2a7c3', '#f7c6d6', '#7ab06a', '#e9a0bc'],
}

/** A tree whose trunk stands on the ground: `ground(x)` is the drawn (stepped) surface height at x. */
function tree(ctx: Ctx, x: number, ground: (x: number) => number, dim: number): string {
  const pine = ctx.rng() < (ctx.season === 'autumn' ? 0.15 : 0.4)
  const leaf = mix(pine ? '#4f7f44' : pick(ctx.rng, FOLIAGE[ctx.season]), '#1a1630', dim)
  const trunk = mix('#6b4a3a', '#1a1630', dim)
  const hi = mix(leaf, '#ffffff', 0.18)
  const snowy = ctx.weather.kind === 'snow' || ctx.season === 'winter'
  let grid = pine ? TREE_PINE : TREE_ROUND
  if (ctx.season === 'winter' && grid === TREE_ROUND && ctx.rng() < 0.6) grid = TREE_BARE
  const scale = range(ctx.rng, 1.6, 2.6)
  const px = Math.round(P * scale)
  const colors = { L: snowy ? '#eef2f6' : leaf, H: snowy ? '#ffffff' : hi, T: trunk }
  // the trunk's columns, and the lowest ground under them, so no part of the trunk hangs in the air
  const cols = grid.map(row => [...row].flatMap((c, i) => (c === 'T' ? [i] : [])))
  const stem = cols[cols.length - 1] ?? [Math.floor((grid[0]?.length ?? 1) / 2)]
  const left = x + Math.min(...stem) * px
  const right = x + (Math.max(...stem) + 1) * px - 1
  let y = 0
  for (let tx = left; tx <= right; tx += 2) y = Math.max(y, ground(tx))
  y = Math.max(y, ground(right)) + 4 // sink the base a little into the grass
  return paths(grid, colors, Math.round(x), Math.round(y - grid.length * px), px)
}

/** Lanterns, bats, fireworks, confetti and hearts: the festival's touches in the sky. */
function festiveSky(ctx: Ctx, festival: Festival): string {
  const { rng, tod } = ctx
  const dark = tod === 'night' || tod === 'dusk'
  const side = () => (rng() < 0.5 ? range(rng, 60, 720) : range(rng, 1680, 2340))
  let s = ''
  if ((festival === 'newyear' || festival === 'lunar') && dark) {
    for (let i = 0; i < 5; i++) {
      const c = pick(rng, ['#f6c445', '#e0533d', '#7fd0ff', '#f2a7c3', '#7ac27a'])
      let ring = ''
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2
        ring += `<rect x="${Math.round(Math.cos(a) * 60)}" y="${Math.round(Math.sin(a) * 60)}" width="6" height="6" fill="${c}"/>`
      }
      s += at(side(), range(rng, 120, 520), ring, 'burst', anim(range(rng, 4.5, 7), range(rng, -7, 0)))
    }
  }
  if (festival === 'newyear' && !dark) {
    for (let i = 0; i < 30; i++) {
      const c = pick(rng, ['#e0533d', '#f6c445', '#7fd0ff', '#b48ce0', '#7ac27a'])
      const d = range(rng, 10, 18)
      s += `<g transform="translate(${Math.round(range(rng, 0, W + 200))} 0)"><g class="leaf" style="--dx:-200px;${anim(d, -range(rng, 0, d))}"><g class="flutter" style="${anim(range(rng, 1.5, 3), 0)}"><rect width="5" height="8" fill="${c}"/></g></g></g>`
    }
  }
  if (festival === 'lunar') {
    for (let i = 0; i < 8; i++) {
      const lx = side()
      const len = Math.round(range(rng, 60, 260))
      s += `<path d="M${Math.round(lx + 12)} 0V${len}" stroke="var(--ink)" stroke-width="2" opacity="0.6"/>`
      s += at(lx, len, LANTERN, 'sway', anim(range(rng, 3, 5), range(rng, -4, 0)))
    }
  }
  if (festival === 'halloween') {
    for (let i = 0; i < (dark ? 6 : 3); i++) {
      const d = range(rng, 30, 55)
      s += at(0, range(rng, 80, 520), `<g class="flap">${BAT}</g>`, 'float', anim(d, -range(rng, 0, d)))
    }
  }
  if (festival === 'valentine') {
    for (let i = 0; i < 10; i++) s += at(side(), range(rng, 600, 1250), HEART, 'rise', anim(range(rng, 8, 14), range(rng, -14, 0)))
  }
  if (festival === 'christmas' && dark) {
    for (let i = 0; i < 12; i++) {
      const c = pick(rng, ['#e0533d', '#f6c445', '#7fd0ff', '#7ac27a'])
      s += `<rect class="twinkle" style="${anim(range(rng, 2.5, 4.5), range(rng, -4, 0))}" x="${Math.round(side())}" y="${Math.round(range(rng, 40, 300))}" width="6" height="6" fill="${c}"/>`
    }
  }
  if (festival === 'thanksgiving' && !ctx.wet) {
    for (let i = 0; i < 8; i++) {
      const d = range(rng, 14, 22)
      s += `<g transform="translate(${Math.round(range(rng, 0, W + 300))} 0)"><g class="leaf" style="--dx:-300px;${anim(d, -range(rng, 0, d))}"><g class="flutter" style="${anim(range(rng, 1.5, 3), 0)}">${art(['XX', '.X'], 0, 0, { X: pick(rng, FOLIAGE.autumn) })}</g></g></g>`
    }
  }
  return s
}

export type SceneArgs = { hour: number; seed: number; weather: Weather; season: Season; festival?: Festival | undefined }

export function buildScene({ hour, seed, weather, season, festival }: SceneArgs): string {
  const rng = makeRng(seed)
  const base = skyAt(hour)
  const tod = timeOfDay(hour)
  const gloom = GLOOM[weather.kind]
  const grey = base.light > 0.6 ? '#9a98a6' : '#2a2836'
  const sky: Sky = {
    ...base,
    top: mix(base.top, grey, gloom),
    bottom: mix(base.bottom, grey, gloom * 0.8),
    hill1: weather.kind === 'snow' ? mix(base.hill1, '#eef0f6', 0.7 * base.light) : mix(base.hill1, grey, gloom * 0.4),
    hill2: weather.kind === 'snow' ? mix(base.hill2, '#dfe4ee', 0.7 * base.light) : mix(base.hill2, grey, gloom * 0.4),
    cloud: mix(base.cloud, base.light > 0.6 ? '#b7b5c0' : '#3a3846', Math.min(1, gloom * 1.4)),
    light: base.light * (1 - gloom * 0.3),
    stars: base.stars * Math.max(0, 1 - weather.cloud / 70),
  }
  const wet = weather.kind === 'drizzle' || weather.kind === 'rain' || weather.kind === 'storm'
  const hot = weather.temp >= 27 && (weather.kind === 'clear' || weather.kind === 'partly')
  const ctx: Ctx = { rng, tod, light: sky.light, weather, season, wet, hot, festival }
  const windy = weather.wind >= 25
  const windPace = 1 + weather.wind / 20
  const ink = sky.light > 0.7 ? '#7a5442' : '#e8dccb'
  const parts: string[] = []

  parts.push(`<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset="1" stop-color="${sky.bottom}"/></linearGradient></defs>`)
  parts.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`)

  // stars, and now and then a shooting star
  if (sky.stars > 0.02) {
    for (let i = 0; i < 46; i++) {
      const sx = Math.round(range(rng, 0, W) / 5) * 5
      const sy = Math.round(range(rng, 0, 760) / 5) * 5
      parts.push(`<g opacity="${r1(sky.stars)}"><rect class="star" style="${anim(range(rng, 3, 6), range(rng, -6, 0))}" x="${sx}" y="${sy}" width="5" height="5" fill="#fff8e6"/></g>`)
    }
    if (tod === 'night' && sky.stars > 0.5) {
      parts.push(at(range(rng, 300, 1700), range(rng, 60, 260), '<path d="M0 0h60v5h-60z" fill="#fff8e6"/><path d="M-30 -5h30v5h-30z" fill="#fff8e6" opacity="0.5"/>', 'shoot', anim(range(rng, 9, 17), range(rng, -8, 0))))
    }
  }

  // sun by day and moon by night, each riding an arc; heavy cloud hides them
  if (gloom < 0.45) {
    const isSun = hour >= 5.8 && hour < 19.6
    const t = isSun ? (hour - 5.8) / 13.8 : ((hour + 24 - 19.6) % 24) / 10.2
    const ox = 260 + t * (W - 520)
    const oy = 520 - Math.sin(t * Math.PI) * 420
    const orbGrid = ['..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..']
    const orbColor = isSun ? mix('#ffb36b', '#fff1b8', Math.sin(t * Math.PI)) : '#f3e6c4'
    parts.push(`<g opacity="${r1(1 - gloom)}">${paths(orbGrid, { X: orbColor }, ox - 40, oy - 40, 10)}</g>`)
    if (!isSun) parts.push(paths(['..XX', '.XXX', 'XXXX', 'XXX.'], { X: mix(sky.top, sky.bottom, Math.max(0, (oy - 20) / H)) }, ox - 5, oy - 35, 10))
  }

  // terrain, rerolled each time: two or three ranges of hills in the season's colors
  const layers = rng() < 0.45 ? 2 : 3
  const bases = layers === 2 ? [1000, 1130] : [950, 1055, 1160]
  const shades = HILLS[weather.kind === 'snow' ? 'winter' : season]
  const snowy = season === 'winter' || weather.kind === 'snow'
  const night = (1 - sky.light) * 0.8
  const treeTops: [number, number][] = []
  bases.forEach((b, i) => {
    const fn = heightFn(rng, b + Math.round(range(rng, -50, 40) / 10) * 10, pick(rng, TERRAINS), range(rng, 0.6, 1.5))
    const depth = 1 - i / (layers - 1) // 1 for the farthest
    const shade = shades[layers === 2 && i === 1 ? 2 : i] as string
    const tint = (c: string) => mix(mix(mix(c, sky.bottom, 0.1 + depth * 0.25), grey, gloom * 0.4), '#1a1630', night)
    const step = pick(rng, [30, 40, 50])
    if (snowy) {
      const cap = Math.round(range(rng, 12, 22))
      parts.push(hills(fn, mix(mix('#fbfcff', grey, gloom * 0.2), '#1a1630', night), step))
      parts.push(hills(x => fn(x) + cap, tint(shade), step))
    } else {
      parts.push(hills(fn, tint(shade), step))
    }
    // trees grow on the nearer ranges
    if (i >= layers - 2) {
      const n = 2 + Math.floor(rng() * 5)
      for (let t = 0; t < n; t++) {
        const tx = Math.round(range(rng, 20, W - 80) / 5) * 5
        const ground = (gx: number) => fn(Math.floor(gx / step) * step)
        parts.push(tree(ctx, tx, ground, Math.min(0.9, night + 0.08 + depth * 0.1)))
        treeTops.push([tx + 20, fn(tx) - 50])
      }
    }
    // spring and summer hills are dotted with flowers
    if (i === layers - 1 && (season === 'spring' || season === 'summer') && !snowy) {
      const n = season === 'spring' ? 22 : 10
      for (let f = 0; f < n; f++) {
        const fx = Math.round(range(rng, 0, W) / 4) * 4
        const c = pick(rng, ['#f2a7c3', '#f6c445', '#b48ce0', '#fff7ec', '#e0533d'])
        parts.push(paths(['.X.', 'XYX', '.X.'], { X: mix(c, '#1a1630', night), Y: '#f6c445' }, fx, fn(fx) + 8, 4))
      }
    }
  })

  // clouds: more and greyer with cover, faster with wind
  const cloudGrids = [
    ['...XXXX.....', '.XXXXXXXX...', 'XXXXXXXXXXX.', 'XXXXXXXXXXXX', '.XXXXXXXXXX.'],
    ['.....XXX......', '..XXXXXXXX....', '.XXXXXXXXXXXX.', 'XXXXXXXXXXXXXX', '.XXXXXXXXXXXX.'],
    ['..XXX...', 'XXXXXXX.', 'XXXXXXXX', '.XXXXXX.'],
  ]
  const clouds = 2 + Math.round((weather.cloud / 100) * 9)
  const cloudSpots: [number, number][] = []
  for (let i = 0; i < clouds; i++) {
    const d = range(rng, 150, 260) / windPace
    const cy = range(rng, weather.cloud > 70 ? 20 : 90, weather.cloud > 70 ? 380 : 560)
    const shade = weather.kind === 'storm' ? mix(sky.cloud, '#1a1826', range(rng, 0.2, 0.5)) : sky.cloud
    const size = weather.cloud > 70 ? 14 : 10
    parts.push(at(0, cy, paths(pick(rng, cloudGrids), { X: shade }, 0, 0, size), 'cloud', anim(d, -range(rng, 0, d))))
    cloudSpots.push([range(rng, 300, 2100), cy])
  }

  // the ground
  const gc = groundColors(ctx)
  const tile = ['GGGGGGGG', 'GgGGGgGG', 'TTTTTTTT', 'TtTTTTtT', 'TTTTtTTT', 'TTTTTTTT']
  parts.push(paths(tile.map(r => r.repeat(61)), gc, 0, GROUND))
  parts.push(`<rect y="${GROUND + 30}" width="${W}" height="${H - GROUND - 30}" fill="${gc.T}"/>`)
  // ground decor: flowers in spring and summer, fallen leaves in autumn, rocks any time
  for (let i = 0; i < 14; i++) {
    const dx = rng() < 0.5 ? range(rng, 20, 760) : range(rng, 1640, 2380)
    const roll = rng()
    if ((season === 'spring' || season === 'summer') && roll < 0.6) parts.push(at(dx, GROUND - 30, FLOWER))
    else if (season === 'autumn' && roll < 0.7) parts.push(at(dx, GROUND - 5, art(['FF.', '.FY'], 0, 0, { F: pick(rng, FOLIAGE.autumn), Y: '#e0b040' })))
    else if (roll < 0.8) parts.push(at(dx, GROUND - 10, art(['.SS.', 'SSSS'])))
  }

  // flyers: a balloon pal and birds on calm days, fireflies on dry nights
  if (tod !== 'night' && !wet && !windy) {
    const d = range(rng, 70, 110)
    parts.push(at(0, range(rng, 40, 200), `<g class="bob">${BALLOON}${at(-10, 55, critter(ctx, 'happy', 'none'))}</g>`, 'float', anim(d, -range(rng, 0, d))))
  }
  if (tod !== 'night' && !wet) {
    for (let i = 0; i < 3; i++) {
      const bd = range(rng, 40, 70) / windPace
      parts.push(at(0, range(rng, 120, 500), `<g class="flap">${BIRD}</g>`, 'float', anim(bd, -range(rng, 0, bd))))
    }
  }
  if ((tod === 'night' || tod === 'dusk') && !wet && season !== 'winter') {
    for (let i = 0; i < 14; i++) {
      const fx = rng() < 0.5 ? range(rng, 60, 700) : range(rng, 1700, 2340)
      parts.push(at(fx, range(rng, 700, 1300), '<rect width="5" height="5" fill="#f6f08a"/>', 'firefly', anim(range(rng, 6, 11), range(rng, -10, 0))))
    }
  }
  // butterflies on warm dry days
  if (tod === 'day' && !wet && (season === 'summer' || season === 'spring')) {
    for (let i = 0; i < 3; i++) {
      const bx = rng() < 0.5 ? range(rng, 80, 700) : range(rng, 1700, 2300)
      const wing = pick(rng, ['#f6c445', '#b48ce0', '#7fd0ff', '#f2a7c3'])
      parts.push(at(bx, range(rng, 600, 1250), `<g class="flap">${art(['W.W', '.K.', 'W.W'], 0, 0, { W: wing })}</g>`, 'firefly', anim(range(rng, 7, 12), range(rng, -10, 0))))
    }
  }

  // leaves letting go of the autumn trees
  if (season === 'autumn' && !wet && weather.kind !== 'snow') {
    for (const [tx, ty] of treeTops) {
      for (let k = 0; k < 2; k++) {
        const c = pick(rng, FOLIAGE.autumn)
        parts.push(at(tx + range(rng, -20, 20), ty + range(rng, -10, 30), art(['XX', '.X'], 0, 0, { X: c }), 'treeleaf', anim(range(rng, 5, 9), range(rng, -9, 0))))
      }
    }
  }

  // festive touches in the sky
  if (festival) parts.push(festiveSky(ctx, festival))

  // the cast: festive activities first, then the season's, then anything that suits the hour and weather
  const fits = (a: Entry, kind: Kind) =>
    a.where.includes(kind) &&
    a.when.includes(tod) &&
    (a.ok?.(ctx) ?? true) &&
    (!a.season || a.season.includes(season)) &&
    (!a.festival || a.festival === festival)
  const used = new Set<Activity>()
  const fresh = (list: Entry[]) => shuffle(rng, list.filter(a => !used.has(a.fn)))[0]
  let festive = 0
  let seasonal = 0
  for (const slot of shuffle(rng, slots(rng))) {
    const all = ACTIVITIES.filter(a => fits(a, slot.kind))
    const fest = all.filter(a => a.festival)
    const seas = all.filter(a => a.season && !a.festival)
    let chosen: Entry | undefined
    if (festival && festive < 3 && fest.length) {
      chosen = fresh(fest) ?? pick(rng, fest)
      festive++
    } else if (seasonal < 2 && seas.length && rng() < 0.85) {
      chosen = fresh(seas)
      if (chosen) seasonal++
    }
    chosen ??= fresh(all.filter(a => !a.festival)) ?? pick(rng, all)
    used.add(chosen.fn)
    let g = ''
    if (slot.kind === 'platform') {
      g += platform(slot.x, slot.y, 9, ctx)
      if (festival === 'christmas') {
        for (let lx = 10; lx < 360; lx += 30) {
          const c = pick(rng, ['#e0533d', '#f6c445', '#7fd0ff', '#7ac27a'])
          g += `<rect class="twinkle" style="${anim(range(rng, 2.5, 4.5), range(rng, -4, 0))}" x="${slot.x + lx}" y="${slot.y - 4}" width="6" height="6" fill="${c}"/>`
        }
      }
    }
    g += chosen.fn(ctx, slot.x + 10, slot.y)
    parts.push(`<g id="${slot.id}">${g}</g>`)
  }

  // a wanderer strolls the ground
  const wd = range(rng, 25, 45)
  parts.push(`<g transform="translate(0 ${GROUND - 50})"><g class="wander" style="${anim(wd, -range(rng, 0, wd))}"><g class="walkbob">${critter(ctx)}${emote(ctx, 20, -40)}</g></g></g>`)

  // falling things, in front of everything: rain, snow, petals or leaves
  const slant = Math.round(Math.min(300, weather.wind * 6))
  if (wet) {
    const drops = weather.kind === 'drizzle' ? 45 : weather.kind === 'rain' ? 85 : 110
    const len = weather.kind === 'drizzle' ? 10 : 18
    for (let i = 0; i < drops; i++) {
      const d = range(rng, 1.3, 2.1)
      parts.push(`<g transform="translate(${Math.round(range(rng, -100, W + 200))} 0)"><rect class="rain" style="--dx:-${slant}px;${anim(d, -range(rng, 0, d))}" width="3" height="${len}" fill="#d6e6f5" opacity="0.5"/></g>`)
    }
  }
  if (weather.kind === 'storm') {
    for (let i = 0; i < 2; i++) {
      const [bx, by] = pick(rng, cloudSpots.length ? cloudSpots : [[1200, 200]])
      parts.push(at(bx, by + 50, art(['..YY', '.YY.', 'YYYY', '..Y.', '.Y..', 'Y...'], 0, 0), 'bolt', anim(range(rng, 9, 15), range(rng, -12, 0))))
    }
  }
  if (weather.kind === 'snow') {
    for (let i = 0; i < 70; i++) {
      const d = range(rng, 9, 15)
      parts.push(`<g transform="translate(${Math.round(range(rng, 0, W + 200))} 0)"><rect class="snow" style="--dx:-${Math.round(slant / 2) + 40}px;${anim(d, -range(rng, 0, d))}" width="5" height="5" fill="#ffffff" opacity="0.85"/></g>`)
    }
  }
  if (season === 'winter' && !wet && weather.kind !== 'snow') {
    for (let i = 0; i < 40; i++) {
      const d = range(rng, 10, 16)
      parts.push(`<g transform="translate(${Math.round(range(rng, 0, W + 200))} 0)"><rect class="snow" style="--dx:-${Math.round(slant / 2) + 40}px;${anim(d, -range(rng, 0, d))}" width="4" height="4" fill="#ffffff" opacity="0.8"/></g>`)
    }
  }
  if (weather.kind === 'fog') {
    for (let i = 0; i < 6; i++) {
      const d = range(rng, 90, 160)
      const band = ['....XXXXXXXXXXXX........', '..XXXXXXXXXXXXXXXXXXX....', 'XXXXXXXXXXXXXXXXXXXXXXXXX', '.XXXXXXXXXXXXXXXXXXXXXX..', '....XXXXXXXXXXXXXXX......']
      parts.push(at(-400, range(rng, 600, 1250), `<g opacity="0.22">${paths(band, { X: '#f4f2f0' }, 0, 0, Math.round(range(rng, 30, 50)))}</g>`, 'fogband', anim(d, -range(rng, 0, d))))
    }
  }
  if (!wet && weather.kind !== 'snow' && (season === 'autumn' || season === 'spring' || windy)) {
    const colors = season === 'spring' ? ['#f2a7c3', '#f7c6d6', '#fff0f5'] : season === 'autumn' ? FOLIAGE.autumn : ['#7ab06a', '#a9c48a']
    const n = windy ? 14 : 9
    for (let i = 0; i < n; i++) {
      const d = range(rng, 14, 24) / (windy ? 2 : 1)
      const leaf = art(season === 'spring' ? ['X'] : ['XX', '.X'], 0, 0, { X: pick(rng, colors) })
      parts.push(`<g transform="translate(${Math.round(range(rng, 0, W + 300))} 0)"><g class="leaf" style="--dx:-${300 + slant}px;${anim(d, -range(rng, 0, d))}"><g class="flutter" style="${anim(range(rng, 1.5, 3), 0)}">${leaf}</g></g></g>`)
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" style="--ink:${ink}"><style>${CSS}</style>${parts.join('')}</svg>`
}

const CSS = `
g, rect, ellipse { transform-box: fill-box; }
.star { animation: twinkle 4s ease-in-out infinite; }
@keyframes twinkle { 0%,100% { opacity: 0.25; } 50% { opacity: 0.9; } }
.shoot { opacity: 0; animation: shoot 12s linear infinite; }
@keyframes shoot { 0%,90% { opacity: 0; transform: translate(0,0); } 92% { opacity: 0.9; } 100% { opacity: 0; transform: translate(260px,110px); } }
.cloud { animation: drift 200s linear infinite; }
@keyframes drift { from { transform: translateX(-200px); } to { transform: translateX(2600px); } }
.float { animation: float 90s linear infinite; }
@keyframes float { from { transform: translateX(-150px); } to { transform: translateX(2550px); } }
.bob { animation: bob 4s ease-in-out infinite; }
@keyframes bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(14px); } }
.flap { animation: flap 0.9s steps(2) infinite; }
@keyframes flap { 0% { transform: scaleY(1); } 100% { transform: scaleY(-0.6); } }
.firefly { animation: firefly 8s ease-in-out infinite; }
@keyframes firefly { 0%,100% { opacity: 0.1; transform: translate(0,0); } 30% { opacity: 0.9; transform: translate(20px,-25px); } 60% { opacity: 0.4; transform: translate(-15px,-40px); } }
.emote { opacity: 0; animation: emote 10s ease-out infinite; }
@keyframes emote { 0%,80% { opacity: 0; transform: translateY(0); } 84% { opacity: 1; } 97% { opacity: 1; transform: translateY(-18px); } 100% { opacity: 0; transform: translateY(-20px); } }

.ballx { animation: ballx 2s linear infinite alternate; }
@keyframes ballx { from { transform: translateX(0); } to { transform: translateX(var(--span)); } }
.bally { animation: bally 2s infinite; }
@keyframes bally { 0% { transform: translateY(0); animation-timing-function: ease-out; } 50% { transform: translateY(-120px); animation-timing-function: ease-in; } 100% { transform: translateY(0); } }
.hop { animation: hop 4s infinite; }
@keyframes hop { 0%,8%,100% { transform: translateY(0); } 4% { transform: translateY(-14px); } }

.jump { animation: jump 3s infinite; }
@keyframes jump { 0%,40%,100% { transform: translateY(0); } 8% { transform: translateY(-40px); animation-timing-function: ease-in; } 20% { transform: translateY(-50px); animation-timing-function: ease-in; } }
.bump { animation: bumpk 3s infinite; }
@keyframes bumpk { 0%,18%,28%,100% { transform: translateY(0); } 22% { transform: translateY(-8px); } }
.sparkpop { opacity: 0; animation: pop 3s infinite; }
@keyframes pop { 0%,20% { opacity: 0; transform: translateY(0); } 24% { opacity: 1; } 50% { opacity: 0; transform: translateY(-55px); } 100% { opacity: 0; } }

.breathe { transform-origin: 50% 100%; animation: breathe 3.5s ease-in-out infinite; }
@keyframes breathe { 0%,100% { transform: scaleY(1); } 50% { transform: scaleY(1.06); } }
.zz { opacity: 0; animation: zz 4s ease-out infinite; }
@keyframes zz { 0% { opacity: 0; transform: translate(0,0); } 20% { opacity: 0.9; } 100% { opacity: 0; transform: translate(30px,-70px); } }

.type { animation: type 0.8s steps(2) infinite; }
@keyframes type { 0% { transform: translateY(0); } 100% { transform: translateY(-3px); } }
.code { opacity: 0; animation: code 4s ease-out infinite; }
@keyframes code { 0% { opacity: 0; transform: translateY(0); } 15% { opacity: 0.8; } 100% { opacity: 0; transform: translateY(-60px); } }
.courier { animation: courier 12s linear infinite; }
@keyframes courier { 0%,8% { transform: translateX(0); } 32%,46% { transform: translateX(-140px); } 70%,100% { transform: translateX(0); } }
.flipC { animation: flipC 12s steps(1) infinite; }
@keyframes flipC { 0% { transform: scaleX(1); } 46% { transform: scaleX(-1); } 70% { transform: scaleX(1); } }
.walkbob { animation: walkbob 0.5s steps(2) infinite; }
@keyframes walkbob { 0% { transform: translateY(0); } 100% { transform: translateY(-4px); } }
.mugcarry { animation: mugc 12s steps(1) infinite; }
@keyframes mugc { 0% { opacity: 1; } 38% { opacity: 0; } 96% { opacity: 1; } }
.mugdone { opacity: 0; animation: mugd 12s steps(1) infinite; }
@keyframes mugd { 0% { opacity: 0; } 38% { opacity: 1; } 92% { opacity: 0; } }
.heart { opacity: 0; animation: heart 12s ease-out infinite; }
@keyframes heart { 0%,38% { opacity: 0; transform: translateY(0); } 42% { opacity: 1; } 60% { opacity: 0; transform: translateY(-40px); } 100% { opacity: 0; } }

.seesaw { transform-origin: 50% 100%; animation: seesaw 2.4s ease-in-out infinite alternate; }
@keyframes seesaw { from { transform: rotate(-11deg); } to { transform: rotate(11deg); } }

.hfL { animation: hfL 8s infinite; }
.hfR { animation: hfR 8s infinite; }
@keyframes hfL { 0%,10% { transform: translate(0,0); } 35% { transform: translate(90px,0); } 40% { transform: translate(98px,-35px); } 45% { transform: translate(90px,0); } 75%,100% { transform: translate(0,0); } }
@keyframes hfR { 0%,10% { transform: translate(0,0); } 35% { transform: translate(-90px,0); } 40% { transform: translate(-98px,-35px); } 45% { transform: translate(-90px,0); } 75%,100% { transform: translate(0,0); } }
.hfspark { opacity: 0; animation: hfs 8s ease-out infinite; }
@keyframes hfs { 0%,38% { opacity: 0; transform: translateY(0); } 41% { opacity: 1; transform: translateY(-30px); } 55% { opacity: 0; transform: translateY(-70px); } 100% { opacity: 0; } }

.dance { animation: dance 1s steps(2) infinite; }
@keyframes dance { 0% { transform: translateY(0) rotate(-6deg); } 100% { transform: translateY(-10px) rotate(6deg); } }
.dance2 { animation: dance2 1s ease-in-out infinite; }
@keyframes dance2 { 0%,100% { transform: translateY(0) scaleX(1); } 50% { transform: translateY(-16px) scaleX(-1); } }
.note { opacity: 0; animation: note 3s ease-out infinite; }
@keyframes note { 0% { opacity: 0; transform: translate(0,0); } 20% { opacity: 1; } 100% { opacity: 0; transform: translate(-20px,-60px); } }

.flame { transform-origin: 50% 100%; animation: flame 1.2s ease-in-out infinite alternate; }
@keyframes flame { from { transform: scale(1,1); } to { transform: scale(0.9,1.15); } }
.sway { transform-origin: 50% 100%; animation: sway 3.5s ease-in-out infinite; }
@keyframes sway { 0%,100% { transform: rotate(-3deg); } 50% { transform: rotate(3deg); } }

.bobber { animation: bobber 2.5s ease-in-out infinite; }
@keyframes bobber { 0%,100% { transform: translateY(0); } 50% { transform: translateY(5px); } }
.fishjump { opacity: 0; animation: fishjump 8s infinite; }
@keyframes fishjump { 0%,70% { opacity: 0; transform: translate(0,0) rotate(0deg); } 72% { opacity: 1; } 80% { transform: translate(-30px,-90px) rotate(-30deg); animation-timing-function: ease-in; } 90% { opacity: 1; transform: translate(-60px,0) rotate(-120deg); } 92%,100% { opacity: 0; } }
.bangpop { opacity: 0; animation: bangpop 8s infinite; }
@keyframes bangpop { 0%,70% { opacity: 0; } 72%,85% { opacity: 1; } 88%,100% { opacity: 0; } }

.wobble { transform-origin: 50% 100%; animation: wobble 3s ease-in-out infinite; }
@keyframes wobble { 0%,100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }

.chase { animation: chase 10s linear infinite; }
@keyframes chase { 0% { transform: translateX(0); } 50% { transform: translateX(360px); } 100% { transform: translateX(0); } }
.flipX { animation: flipX 10s steps(1) infinite; }
@keyframes flipX { 0% { transform: scaleX(1); } 50% { transform: scaleX(-1); } }

.lookup { transform-origin: 50% 100%; animation: lookup 6s ease-in-out infinite; }
@keyframes lookup { 0%,100% { transform: rotate(0); } 30%,60% { transform: rotate(-8deg) translateY(-3px); } }
.grow { transform-origin: 50% 100%; animation: grow 10s ease-out infinite; }
@keyframes grow { 0% { transform: scaleY(0.1); } 40%,90% { transform: scaleY(1); } 100% { transform: scaleY(0.1); } }

.wander { animation: wander 35s linear infinite; }
@keyframes wander { from { transform: translateX(-100px); } to { transform: translateX(2500px); } }

.rain { animation: rain 1.6s linear infinite; }
@keyframes rain { from { transform: translate(0,-60px); } to { transform: translate(var(--dx),1460px); } }
.snow { animation: snow 12s linear infinite; }
@keyframes snow { from { transform: translate(0,-20px); } to { transform: translate(var(--dx),1420px); } }
.leaf { animation: leaf 18s linear infinite; }
@keyframes leaf { from { transform: translate(0,-20px); } to { transform: translate(var(--dx),1420px); } }
.flutter { animation: flutter 2s ease-in-out infinite alternate; }
@keyframes flutter { from { transform: translateX(-12px) rotate(-30deg); } to { transform: translateX(12px) rotate(30deg); } }
.bolt { opacity: 0; animation: bolt 12s steps(1) infinite; }
@keyframes bolt { 0%,95% { opacity: 0; } 96%,98% { opacity: 1; } 99%,100% { opacity: 0; } }
.fogband { animation: fogband 120s linear infinite; }
@keyframes fogband { from { transform: translateX(-600px); } to { transform: translateX(2800px); } }
.splash { opacity: 0; animation: splash 2.5s ease-out infinite; }
@keyframes splash { 0%,38% { opacity: 0; transform: translate(0,0); } 42% { opacity: 1; } 60% { opacity: 0; transform: translate(0,-30px); } 100% { opacity: 0; } }

.kite { transform-origin: 50% 100%; animation: kite 4s ease-in-out infinite; }
@keyframes kite { 0%,100% { transform: translate(0,0) rotate(-8deg); } 50% { transform: translate(14px,-12px) rotate(8deg); } }
.dive { animation: dive 3s infinite; }
@keyframes dive { 0%,10% { transform: translateY(0); } 28% { transform: translateY(-70px); animation-timing-function: ease-in; } 40%,75% { transform: translateY(30px); } 100% { transform: translateY(0); } }
.sled { opacity: 0; animation: sled 8s ease-in infinite; }
@keyframes sled { 0% { opacity: 0; transform: translateX(0); } 6% { opacity: 1; } 75% { opacity: 1; transform: translateX(270px); } 85%,100% { opacity: 0; transform: translateX(290px); } }
.skate { animation: skate 4s ease-in-out infinite alternate; }
@keyframes skate { from { transform: translateX(0) rotate(-4deg); } to { transform: translateX(200px) rotate(4deg); } }
.skate2 { animation: skate2 4s ease-in-out infinite alternate; }
@keyframes skate2 { from { transform: translateX(0) rotate(4deg); } to { transform: translateX(-200px) rotate(-4deg); } }
.twinkle { animation: twinkle 3.5s ease-in-out infinite; }
.confetti { opacity: 0; animation: confetti 4s linear infinite; }
@keyframes confetti { 0% { opacity: 0; transform: translate(0,0) rotate(0); } 10% { opacity: 1; } 100% { opacity: 0; transform: translate(20px,170px) rotate(300deg); } }
.burst { opacity: 0; transform-origin: 50% 50%; animation: burst 6s ease-out infinite; }
@keyframes burst { 0%,8% { opacity: 0; transform: scale(0.1); } 12% { opacity: 1; } 35% { opacity: 0.9; transform: scale(1); } 50%,100% { opacity: 0; transform: scale(1.15); } }
.rise { opacity: 0; animation: rise 10s ease-out infinite; }
@keyframes rise { 0% { opacity: 0; transform: translateY(0); } 15% { opacity: 0.85; } 100% { opacity: 0; transform: translate(30px,-300px); } }
.eggfound { animation: eggfound 9s steps(1) infinite; }
@keyframes eggfound { 0%,55% { opacity: 1; } 56%,95% { opacity: 0; } 96%,100% { opacity: 1; } }
.treeleaf { opacity: 0; animation: treeleaf 7s ease-in infinite; }
@keyframes treeleaf { 0% { opacity: 0; transform: translate(0,0) rotate(0); } 10% { opacity: 1; } 100% { opacity: 0; transform: translate(-70px,160px) rotate(220deg); } }

@media (max-aspect-ratio: 4/5) {
  #a { transform: translate(780px, 0); }
  #d { transform: translate(-830px, 0); }
  #e { transform: translate(800px, 0); }
  #b, #c, #f { display: none; }
}
@media (min-aspect-ratio: 4/5) and (max-aspect-ratio: 5/4) {
  #a, #c, #e { transform: translate(380px, 0); }
  #b, #d, #f { transform: translate(-380px, 0); }
}
`
