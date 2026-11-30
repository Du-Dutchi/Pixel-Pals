import { expect, mock, test } from 'claude-code/testing'

const LIMITS = [
  { kind: 'five_hour', percentUsed: 28 },
  { kind: 'seven_day', percentUsed: 8 },
]

const textOf = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (!node || typeof node !== 'object') return ''
  const n = node as { children?: unknown; props?: { children?: unknown } }
  const kids = n.children ?? n.props?.children
  return Array.isArray(kids) ? kids.map(textOf).join('') : textOf(kids)
}

for (const surface of ['desktop', 'terminal'] as const) {
  test(`${surface}: hearts and percent used beside the prompt`, async ($, on) => {
    mock.store(on, { limits: LIMITS })
    const ui = await $.ui.mount({
      plugin: 'pixel-pals',
      surface,
      component: 'BesidePrompt',
      props: { maxColumns: 60, floatRows: 0, floatColumns: 60, isWorking: false, view: {} },
    })
    const text = textOf(await ui.drawn())
    // 28% used leaves 72% health: 8 hearts (any health keeps a heart); 8% used leaves 10
    expect(text).toContain('5h ♥♥♥♥♥♥♥♥♡♡ 28% used')
    expect(text).toContain('Wk ♥♥♥♥♥♥♥♥♥♥  8% used')
    await ui.unmount()
  })
}

test('narrow gutter stacks the bars, very narrow keeps the percent alone', async ($, on) => {
  mock.store(on, { limits: LIMITS })
  const ui = await $.ui.mount({
    plugin: 'pixel-pals',
    surface: 'desktop',
    component: 'BesidePrompt',
    props: { maxColumns: 16, floatRows: 0, floatColumns: 16, isWorking: false, view: {} },
  })
  const text = textOf(await ui.drawn())
  expect(text).toContain('5h  28% used')
  expect(text).not.toContain('♥')
  await ui.unmount()
})

test('no reading yet draws nothing of ours', async ($, on) => {
  mock.store(on, {})
  const ui = await $.ui.mount({
    plugin: 'pixel-pals',
    surface: 'desktop',
    component: 'BesidePrompt',
    props: { maxColumns: 60, floatRows: 0, floatColumns: 60, isWorking: false, view: {} },
  })
  expect(await ui.keepsBeneath()).toBe(true)
  await ui.unmount()
})

test('mobile shows the bars in a row above the message box', async ($, on) => {
  mock.store(on, { limits: LIMITS })
  const ui = await $.ui.mount({ plugin: 'pixel-pals', surface: 'mobile', component: 'AbovePrompt', props: { isSurveyActive: false } as never })
  const text = textOf(await ui.drawn())
  expect(text).toContain('5h ♥♥♥♥♥♥♥♥♡♡ 28%')
  await ui.unmount()
})
