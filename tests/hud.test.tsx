import { expect, mock, test } from 'claude-code/testing'

const LIMITS = [
  { kind: 'five_hour', percentUsed: 28 },
  { kind: 'seven_day', percentUsed: 8 },
]

const BACKDROP = { scene: 'pixel-pals', plugin: 'pixel-pals', glass: { blur: 10, opacity: 0.55 } }
const BESIDE = { maxColumns: 60, floatRows: 0, floatColumns: 60, isWorking: false, view: {} }

/** All the text and SVG sources in a drawn tree, flattened. */
const flat = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(flat).join('')
  if (!node || typeof node !== 'object') return ''
  const n = node as { children?: unknown; props?: { children?: unknown; source?: unknown; alt?: unknown } }
  return [n.props?.alt, n.props?.source, n.children ?? n.props?.children].map(flat).join('')
}

const NOW = Date.UTC(2026, 10, 30, 3, 0) // 2pm in Sydney

test('desktop: the limits stand on a billboard over the scene', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on, { limits: LIMITS })
  const ui = await $.ui.mount({ plugin: 'pixel-pals', surface: 'desktop', component: 'Backdrop', props: BACKDROP })
  const tree = await ui.drawn()
  // one bare Svg, the only backdrop the desktop animates
  expect(tree).toMatchObject({ type: 'Svg' })
  const all = flat(tree)
  expect(all).toContain('5-hour limit 28% used, weekly limit 8% used')
  expect(all).toContain('A pixel-art platformer')
  expect(all).toContain('class="bb-sign"')
  expect(all).toContain('preserveAspectRatio="xMidYMid slice"')
  await ui.unmount()
})

test('desktop: with no reading yet, the scene stands alone', async ($, on) => {
  mock.clock(on, { now: NOW })
  mock.store(on, {})
  const ui = await $.ui.mount({ plugin: 'pixel-pals', surface: 'desktop', component: 'Backdrop', props: BACKDROP })
  expect(await ui.drawn()).toMatchObject({ type: 'Svg' })
  await ui.unmount()
})

test('desktop: nothing in the gutter beside the message box', async ($, on) => {
  mock.store(on, { limits: LIMITS })
  const ui = await $.ui.mount({ plugin: 'pixel-pals', surface: 'desktop', component: 'BesidePrompt', props: BESIDE })
  expect(await ui.keepsBeneath()).toBe(true)
  await ui.unmount()
})

test('terminal: hearts and percent used beside the prompt', async ($, on) => {
  mock.store(on, { limits: LIMITS })
  const ui = await $.ui.mount({ plugin: 'pixel-pals', surface: 'terminal', component: 'BesidePrompt', props: BESIDE })
  const text = flat(await ui.drawn())
  expect(text).toContain('5h ♥♥♥♥♥♥♥♥♡♡ 28% used')
  expect(text).toContain('Wk ♥♥♥♥♥♥♥♥♥♥  8% used')
  await ui.unmount()
})

test('mobile: the bars in a row above the message box', async ($, on) => {
  mock.store(on, { limits: LIMITS })
  const ui = await $.ui.mount({ plugin: 'pixel-pals', surface: 'mobile', component: 'AbovePrompt', props: { isSurveyActive: false } as never })
  expect(flat(await ui.drawn())).toContain('5h ♥♥♥♥♥♥♥♥♡♡ 28%')
  await ui.unmount()
})
