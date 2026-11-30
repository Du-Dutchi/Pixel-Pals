// The usage billboard: a little wooden sign with the usage limits as rows of
// hearts, drawn as its own small SVG so it can change without restarting the
// scene behind it.

export type Bar = { label: string; used: number; color: string; dark: string }

const PX = 3 // one art pixel, in CSS pixels

// a 3x5 pixel font, just the characters the sign needs
const FONT: Record<string, string[]> = {
  '0': ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
  '1': ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
  '2': ['XXX', '..X', 'XXX', 'X..', 'XXX'],
  '3': ['XXX', '..X', 'XXX', '..X', 'XXX'],
  '4': ['X.X', 'X.X', 'XXX', '..X', '..X'],
  '5': ['XXX', 'X..', 'XXX', '..X', 'XXX'],
  '6': ['XXX', 'X..', 'XXX', 'X.X', 'XXX'],
  '7': ['XXX', '..X', '..X', '.X.', '.X.'],
  '8': ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
  '9': ['XXX', 'X.X', 'XXX', '..X', 'XXX'],
  '%': ['XX..X', 'XX.X.', '..X..', '.X.XX', 'X..XX'],
  A: ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'],
  D: ['XX.', 'X.X', 'X.X', 'X.X', 'XX.'],
  E: ['XXX', 'X..', 'XX.', 'X..', 'XXX'],
  G: ['XXX', 'X..', 'X.X', 'X.X', 'XXX'],
  H: ['X.X', 'X.X', 'XXX', 'X.X', 'X.X'],
  I: ['XXX', '.X.', '.X.', '.X.', 'XXX'],
  K: ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'],
  L: ['X..', 'X..', 'X..', 'X..', 'XXX'],
  M: ['X...X', 'XX.XX', 'X.X.X', 'X...X', 'X...X'],
  P: ['XXX', 'X.X', 'XXX', 'X..', 'X..'],
  S: ['XXX', 'X..', 'XXX', '..X', 'XXX'],
  T: ['XXX', '.X.', '.X.', '.X.', '.X.'],
  U: ['X.X', 'X.X', 'X.X', 'X.X', 'XXX'],
  W: ['X...X', 'X...X', 'X.X.X', 'XX.XX', 'X...X'],
  ' ': ['...', '...', '...', '...', '...'],
}

const HEART = ['.XX.XX.', 'XWXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
const HEART_EMPTY = ['.XX.XX.', 'X..X..X', 'X.....X', '.X...X.', '..X.X..', '...X...']

// a small critter peeking over the sign
const PAL = [
  '..D......D..',
  '..OO....OO..',
  '.OHHOOOOOOO.',
  'OOHOOOOOOOOO',
  'OOOKOOOOKOOO',
  'OOOKOOOOKOOO',
  'OOOOOOOOOOOO',
  'OCCOOOOOOCCO',
]

function grid(rows: readonly string[], colors: Record<string, string>, ox: number, oy: number, px = PX): string {
  const by: Record<string, string[]> = {}
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x] as string
      if (c === '.' || !colors[c]) continue
      let x2 = x
      while (x2 + 1 < row.length && row[x2 + 1] === c) x2++
      ;(by[c] ??= []).push(`M${ox + x * px} ${oy + y * px}h${(x2 - x + 1) * px}v${px}h${-(x2 - x + 1) * px}z`)
      x = x2
    }
  })
  return Object.entries(by)
    .map(([c, d]) => `<path fill="${colors[c]}" d="${d.join('')}"/>`)
    .join('')
}

/** Text in the pixel font; returns the markup and its width. */
function text(s: string, color: string, ox: number, oy: number, px = PX): [string, number] {
  let out = ''
  let x = ox
  for (const ch of s.toUpperCase()) {
    const g = FONT[ch] ?? FONT[' '] ?? []
    out += grid(g, { X: color }, x, oy, px)
    x += ((g[0]?.length ?? 3) + 1) * px
  }
  return [out, x - ox - px]
}

/** Hearts left: each is 10% of the limit still unused; any health at all keeps one heart. */
export function heartsLeft(percentUsed: number): number {
  return Math.max(0, Math.min(10, Math.ceil((100 - percentUsed) / 10)))
}

export const BILLBOARD_W = 420
export const BILLBOARD_H = 340

export function buildBillboard(bars: Bar[]): string {
  const W = BILLBOARD_W
  const H = BILLBOARD_H
  const top = 62 // the board's top edge, leaving room for the pal
  const boardH = 70 + bars.length * 62
  const wood = '#b97c5a'
  const woodDark = '#8e5a3c'
  const ink = '#5a3a2a'
  let s = ''

  // posts, the board and its frame
  s += `<rect x="92" y="${top + boardH - 6}" width="18" height="${H - top - boardH + 6}" fill="${woodDark}"/>`
  s += `<rect x="${W - 110}" y="${top + boardH - 6}" width="18" height="${H - top - boardH + 6}" fill="${woodDark}"/>`
  s += `<rect x="6" y="${top}" width="${W - 12}" height="${boardH}" fill="${woodDark}"/>`
  s += `<rect x="12" y="${top + 6}" width="${W - 24}" height="${boardH - 12}" fill="${wood}"/>`
  s += `<rect x="24" y="${top + 18}" width="${W - 48}" height="${boardH - 36}" fill="#fbf1e2"/>`
  // nail heads in the corners
  for (const [nx, ny] of [[15, top + 9], [W - 21, top + 9], [15, top + boardH - 15], [W - 21, top + boardH - 15]]) {
    s += `<rect x="${nx}" y="${ny}" width="6" height="6" fill="${ink}"/>`
  }

  // title
  const [, tw] = text('LIMITS', ink, 0, 0)
  s += text('LIMITS', ink, Math.round((W - tw) / 2), top + 28)[0]

  // a row of hearts for each limit, with the percent used beside it
  bars.forEach((b, i) => {
    const y = top + 58 + i * 62
    const full = heartsLeft(b.used)
    s += text(b.label, ink, 36, y + 2)[0]
    let hearts = ''
    for (let h = 0; h < 10; h++) {
      const hx = 78 + h * 24
      hearts += h < full
        ? grid(HEART, { X: b.color, W: '#ffffff' }, hx, y)
        : grid(HEART_EMPTY, { X: b.dark }, hx, y)
    }
    s += full <= 2 && full > 0 ? `<g class="low">${hearts}</g>` : hearts
    const label = `${Math.round(b.used)}%`
    const [, lw] = text(label, ink, 0, 0)
    s += text(label, ink, W - 36 - lw, y + 2)[0]
    const [, uw] = text('USED', ink, 0, 0, 2)
    s += text('USED', ink, W - 36 - uw, y + 22, 2)[0]
  })

  // the pal on top, blinking now and then
  const pal = grid(PAL, { O: '#d97757', D: '#b25a3e', H: '#ef9a7c', K: '#2b1d16', C: '#f2a3a0' }, 0, 0, 4)
  s += `<g transform="translate(${W - 96} ${top - 32})"><g class="peek">${pal}</g></g>`

  const css =
    '.bb-low { animation: bb-low 1.4s ease-in-out infinite; } ' +
    '@keyframes bb-low { 0%,100% { opacity: 1; } 50% { opacity: 0.45; } } ' +
    '.bb-peek { animation: bb-peek 6s ease-in-out infinite; } ' +
    '@keyframes bb-peek { 0%,70%,100% { transform: translateY(0); } 80%,90% { transform: translateY(-6px); } }'

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" shape-rendering="crispEdges"><style>${css}</style>${s.replaceAll('class="low"', 'class="bb-low"').replaceAll('class="peek"', 'class="bb-peek"')}</svg>`
}

// The frame the sign is pinned in: the same proportions as the scene, fitted whole into the
// window and pushed to its bottom right corner, so the sign is always on screen.
const FRAME_W = 2400
const FRAME_H = 1400

/**
 * One drawing holding the scene and the billboard pinned to its bottom right corner. The desktop
 * only animates a backdrop that is a single Svg, so the sign lives inside the scene's own markup
 * rather than in a layout around it. Sizes are in frame units (a 1920 wide window is about 0.8 px
 * each). Only viewBox and preserveAspectRatio place it: the desktop drops a sign hung outside a
 * zero-size anchor with overflow, leaving the corner bare.
 */
export function withBillboard(scene: string, sign: string, width: number, right: number, bottom: number): string {
  const height = Math.round((width * BILLBOARD_H) / BILLBOARD_W)
  const sign2 = sign.replace(
    `width="${BILLBOARD_W}" height="${BILLBOARD_H}"`,
    `class="bb-sign" x="${FRAME_W - width - right}" y="${FRAME_H - height - bottom}" width="${width}" height="${height}"`,
  )
  const pinned = `<svg width="100%" height="100%" viewBox="0 0 ${FRAME_W} ${FRAME_H}" preserveAspectRatio="xMaxYMax meet">${sign2}</svg>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${scene}${pinned}</svg>`
}
