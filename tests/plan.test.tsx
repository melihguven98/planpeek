import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { askedIn, idsIn, parsePlan, planRoad } from '../hooks/plan'

const PLAN = `# Proje Planı

S3 ve H264 madde değildir.

## FAZ 0: Hazırlık ✅

- [x] A1 — Depoyu kur
- [x] A2 — CI ekle

## Faz 1 - Çekirdek

- [x] **A11**: Veri modeli
- [~] **A12**: Ayrıştırıcı
  - Bağımlılık: A11
- [ ] **A13**: Panel arayüzü
  Bağımlı: A12, A11
  Panel, A2 ile kurulan CI üzerinde test edilir.
- [ ] A14 — Yayın (A13'e bağlı)

| ID | Görev | Durum | Bağımlılık |
|----|-------|-------|------------|
| C1 | Tablo işi | Tamamlandı | - |
| C2 | İkinci iş | Bekliyor | C1, A14 |
`

const PANE = {
  plugin: 'planpeek',
  component: 'Pane',
  requestId: 'plan',
  props: {
    title: 'Plan',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const QUESTIONS = [
  {
    question: 'A13 maddesini uygulayayım mı?',
    header: 'A13',
    multiSelect: false,
    options: [
      { label: 'Evet', description: 'Uygula' },
      { label: 'Hayır', description: 'Bekle' },
    ],
  },
]

test('a plan is read into items, their status and what they wait on', () => {
  const items = parsePlan(PLAN)
  const of = (key: string) => items.find(item => item.key === key)!

  expect(items.map(item => item.id)).toEqual([
    'FAZ 0', 'A1', 'A2', 'FAZ 1', 'A11', 'A12', 'A13', 'A14', 'C1', 'C2',
  ])
  expect(of('FAZ0').status).toBe('done')
  expect(of('FAZ1').status).toBe('doing')
  expect(of('A12').status).toBe('doing')
  expect(of('A13').deps).toEqual(['A12', 'A11'])
  expect(of('A13').refs).toEqual(['A2'])
  expect(of('A13').parent).toBe('FAZ1')
  expect(of('A14').deps).toEqual(['A13'])
  expect(of('C1').status).toBe('done')
  expect(of('C2').deps).toEqual(['C1', 'A14'])
})

test('a question names its items however it spells them', () => {
  const items = parsePlan(PLAN)

  expect(idsIn("faz 1'e geçelim, sonra A13'ü ve S3", items)).toEqual(['FAZ1', 'A13'])
  expect(askedIn('A12 bitti.\nŞimdi A13 maddesini uygulayayım mı?', items)).toEqual(['A13'])
  expect(askedIn('A12 bitti, A13 sırada.', items)).toEqual([])
})

const project = (on: On): void => {
  on('command.register', () => ({ value: { command: 'plan-peek' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', () => ({ value: '/home/someone' }))
  on('fs.list', (_, e) => ({
    value:
      String(e.path).endsWith('/docs/plans')
        ? [{ name: 'plan.md', kind: 'file', size: PLAN.length, mtimeMs: 5, isLink: false }]
        : [],
  }))
  on('fs.read', () => ({ value: PLAN }))
  on('ui.toast', () => ({ value: undefined }))
}

test('a table outside the phases is not read as steps', () => {
  const items = parsePlan(
    `## Kararlar\n\n| No | Karar |\n|----|-------|\n| K1 | İşlem sırası |\n| K2 | Yüzde |\n\n${PLAN}`,
  )

  expect(items.some(item => item.key === 'K1')).toBe(false)
  expect(items.some(item => item.key === 'C1')).toBe(true)
})

test('the command writes the plan into the chat, the asked step on top', async ($, on) => {
  project(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.run', () => ({}))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ran = await $.command.run({
    command: 'plan-peek',
    args: 'a13',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)

  expect(ran.text).toContain('> **A13 · Panel arayüzü** — ○ Not started')
  expect(ran.text).toContain('- ➤ ○ **A13** Panel arayüzü ← A12, A11')
  expect(ran.text).toContain('- ✓ **FAZ 0** Hazırlık (2/2)')
})

test('the whole plan is drawn a picture to an item, the asked step framed', () => {
  const items = parsePlan(PLAN)
  const road = planRoad(items, 'A13')!
  const all = road.parts.map(one => one.source).join('')

  expect(road.alt).toBe('FAZ 0: A1, A2. FAZ 1: A11, A12, A13, A14, C1, C2')
  expect(road.parts.map(one => one.key)).toEqual(items.map(one => one.key))
  expect(all.match(/stroke="#4c8dff"/g)?.length).toBe(1)
  // Around the framed step: A12 and A11 come first, A14 then, and the rest fades.
  const of = (key: string) => road.parts.find(one => one.key === key)!.source
  expect(of('A12')).toContain('>FIRST<')
  expect(of('A11')).toContain('>FIRST<')
  expect(of('A14')).toContain('>THEN<')
  expect(of('A1')).toContain('opacity="0.35"')
  expect(of('A13')).not.toContain('opacity="0.35"')
  // A12 is in progress and everything left waits on it: nothing can be started.
  expect(all).not.toContain('>NEXT<')
  // In a fresh plan only the first step can.
  const fresh = planRoad(parsePlan('## Faz 1\n- [ ] A1 ilk\n- [ ] A2 ikinci\n## Faz 2\n- [ ] A3 son'), null)!
  expect(fresh.parts.map(one => one.source).join('').match(/>NEXT</g)?.length).toBe(1)
  // A13 names A11 beside the step above it; A14 names only the step above it, so nothing.
  expect(all).toContain('↳ needs A11<')
  expect(all).not.toContain('needs A13')
})

test('the row of /plan-peek graph in the chat is the drawing, the list stays plain text', async ($, on) => {
  project(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.run', () => ({}))
  await $.session.start({ cwd: '/', surface: 'mobile', isInteractive: true })
  await $.command.run({
    command: 'plan-peek',
    args: '',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)

  const rowOf = (args: string) =>
    $.ui.mount({
      plugin: 'planpeek',
      component: 'CommandOutput',
      surface: 'mobile',
      props: { command: 'plan-peek', args, text: 'the plan', isErrored: false },
    } as never)

  const list = await rowOf('')
  expect((await list.findAll({})).some(one => one.type === 'Svg')).toBe(false)
  await list.unmount()

  const graph = await rowOf('grafik')
  expect((await graph.findAll({})).some(one => one.type === 'Svg')).toBe(true)
  // A press on a step marks its links in the drawing and names them in one line; no card opens.
  await graph.press({ key: 'road-A13' })
  expect((await graph.findAll({})).find(one => one.props.alt === 'A12 Ayrıştırıcı')?.props.source).toContain('>FIRST<')
  expect(await graph.find({ type: 'Markdown' })).toBeUndefined()
  await graph.unmount()
})

test('the pane lists the plan and frames a step in place, on every surface', async ($, on) => {
  project(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await ui.find({ type: 'Text', text: /A13/ })).toBeDefined()
    await ui.press({ key: 'go-A13' })
    expect(await ui.find({ type: 'Text', text: /A13 · Panel arayüzü/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /A12 should be finished first/ })).toBeDefined()
    // The whole plan stays listed around the frame, so it can still be scrolled and walked.
    expect(await ui.find({ key: 'go-A14' })).toBeDefined()
    expect(await ui.find({ key: 'go-FAZ0' })).toBeDefined()
    expect(await ui.find({ key: 'go-A1' })).toBeDefined()
    await ui.press({ key: 'close' })
    expect(await ui.find({ type: 'Text', text: /A13 · Panel arayüzü/ })).toBeUndefined()
    expect(await ui.find({ key: 'go-A1' })).toBeDefined()
    await ui.unmount()
  }
})

test('the graph is drawn where a surface can draw one', async ($, on) => {
  project(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const desktop = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await desktop.press({ key: 'view' })
  expect((await desktop.findAll({})).some(one => one.type === 'Svg')).toBe(true)
  // The drawing can be made smaller and larger.
  const widthNow = async () => (await desktop.findAll({})).find(one => one.type === 'Svg')?.props.width
  expect(await widthNow()).toBe(300)
  await desktop.press({ key: 'smaller' })
  expect(await widthNow()).toBe(240)
  await desktop.press({ key: 'larger' })
  await desktop.press({ key: 'larger' })
  expect(await widthNow()).toBe(360)
  // A pressed step is marked in the drawing with what it waits on.
  await desktop.press({ key: 'road-A13' })
  expect((await desktop.findAll({})).find(one => one.props.alt === 'A12 Ayrıştırıcı')?.props.source).toContain('>FIRST<')
  await desktop.unmount()

  // The file as written is a press away, and the drawing a press back.
  const raw = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await raw.press({ key: 'raw' })
  expect(await raw.find({ type: 'Code' })).toBeDefined()
  await raw.press({ key: 'view' })
  expect(await raw.find({ type: 'Code' })).toBeUndefined()
  await raw.unmount()

  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await terminal.find({ type: 'Text', text: /cannot draw the graph/ })).toBeDefined()
  expect(await terminal.find({ key: 'go-A14' })).toBeDefined()
  await terminal.unmount()
})

test('the panel speaks Turkish when set to', { options: { language: 'tr' } }, async ($, on) => {
  project(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'go-A13' })
  expect(await ui.find({ type: 'Text', text: /A12 henüz tamamlanmadı/ })).toBeDefined()
  await ui.unmount()
})

test('a phase is said short under the reply and in full in the pane', async ($, on) => {
  const opened: string[] = []
  project(on)
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ended = await $.turn.complete({
    answer: 'Hazırlık bitti.\n\nFAZ 1 için başlayayım mı?',
    durationMs: 10,
    isAborted: false,
    turnId: 't1',
    reason: 'answer',
  })

  expect(opened).toEqual(['plan'])
  // Short: where it stands, how far it is, whether it can start. Not its steps.
  expect(ended.text).toMatch(/\*\*FAZ 1 · /)
  expect(ended.text).toMatch(/Phase \d of \d · \d+\/\d+ steps/)
  expect(ended.text).toMatch(/Ready to start|Not ready yet/)
  expect(ended.text).not.toContain('Panel arayüzü')

  // Full: the pane's frame lists what the phase covers.
  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await pane.find({ type: 'Text', text: /^What it covers/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Phase \d of \d/ })).toBeDefined()
  expect(await pane.find({ key: 'go-A13' })).toBeDefined()
  await pane.unmount()
})

test('a plan with no numbered steps is read by its headings, and keeps its tabs', async ($, on) => {
  const LOOSE = [
    '# Site revision',
    '',
    '## Context',
    '',
    'Why this is being done.',
    '',
    '## Cards',
    '',
    '- [x] Replace the first image',
    '- [ ] Rename the second card',
    '',
    '## Footer',
    '',
    '### Logo',
    '',
    'Make it readable.',
    '',
    '### Links',
    '',
    'Check each one.',
  ].join('\n')

  expect(parsePlan(LOOSE).map(one => `${one.id} ${one.title} ${one.status} ${one.parent ?? '-'}`)).toEqual([
    '1 Context todo -',
    '2 Cards doing -',
    '2.1 Replace the first image done 2',
    '2.2 Rename the second card todo 2',
    '3 Footer todo -',
    '3.1 Logo todo 3',
    '3.2 Links todo 3',
  ])
  // Prose with no sections is still no plan of steps.
  expect(parsePlan('# Notes\n\nJust a paragraph.\n')).toEqual([])

  on('command.register', () => ({ value: { command: 'plan-peek' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('fs.list', (_, e) => ({
    value: String(e.path).endsWith('docs/plans')
      ? [{ name: 'plan.md', kind: 'file' as const, size: 10, mtimeMs: 5, isLink: false }]
      : [],
  }))
  on('fs.read', () => ({ value: LOOSE }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  for (const key of ['plans', 'list', 'view', 'raw']) {
    expect(await ui.find({ key })).toBeDefined()
  }
  expect(await ui.find({ key: 'go-2.1' })).toBeDefined()
  await ui.press({ key: 'view' })
  expect((await ui.findAll({})).some(one => one.type === 'Svg')).toBe(true)
  await ui.unmount()
})

test('the plans of the project are listed and a press opens one', async ($, on) => {
  const OTHER = '# Launch\n\n## PHASE 1 Prepare\n\n- [x] L1 Write the page\n- [ ] L2 Send it\n'
  on('command.register', () => ({ value: { command: 'plan-peek' } }))
  on('command.run', () => ({}))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('fs.list', (_, e) => {
    const path = String(e.path)
    const file = (name: string, mtimeMs: number) => ({ name, kind: 'file' as const, size: 10, mtimeMs, isLink: false })

    return {
      value: /(^|\/)shop\/plans$/.test(path)
        ? [file('launch.md', 9)]
        : path.endsWith('docs/plans') && !path.includes('shop/')
          ? [file('plan.md', 5)]
          : !/\/(docs|plans?|planlar|shop|node_modules)$/.test(path)
            ? [
                { name: 'shop', kind: 'dir' as const, size: 0, mtimeMs: 1, isLink: false },
                { name: 'node_modules', kind: 'dir' as const, size: 0, mtimeMs: 1, isLink: false },
              ]
            : [],
    }
  })
  on('fs.read', (_, e) => ({ value: String(e.path).includes('launch') ? OTHER : PLAN }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  // Written into the chat too, with a number to open each by.
  const listed = await $.command.run({
    command: 'plan-peek',
    args: 'plans',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)
  expect(listed.text).toContain('2 plan files found')
  // The project's own plan and the one in another project's folder are listed apart.
  expect(listed.text).toMatch(/\*\*This project\*\*\n1\. \*\*Proje Planı\*\* · `docs\/plans\/plan\.md`/)
  expect(listed.text).toMatch(/\*\*Elsewhere[^\n]*\*\*\n2\. \*\*Launch\*\* · `shop\/plans\/launch\.md` · 1\/2 steps/)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^This project/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Elsewhere/ })).toBeDefined()
  // The project's own plan is the one open, though the other is newer; a press opens the other.
  await ui.press({ key: 'list' })
  expect(await ui.find({ key: 'go-A13' })).toBeDefined()
  await ui.press({ key: 'plans' })
  await ui.press({ key: 'plan-2' })
  expect(await ui.find({ key: 'go-L1' })).toBeDefined()
  // A step the open plan does not have is found in the other plan, which is then opened.
  const found = await $.command.run({
    command: 'plan-peek',
    args: 'A13',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)
  expect(found.text).toContain('Found in another plan, now open: `docs/plans/plan.md`')
  expect(found.text).toContain('**A13 · Panel arayüzü**')
  expect(await ui.find({ key: 'go-A14' })).toBeDefined()
  const missing = await $.command.run({
    command: 'plan-peek',
    args: 'Z99',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)
  expect(missing.text).toContain('No plan here has a step “Z99”')
  await ui.press({ key: 'plans' })
  await ui.press({ key: 'plan-2' })

  // The views are tabs: all four stay drawn whichever is open.
  for (const key of ['list', 'view', 'raw', 'plans']) {
    expect(await ui.find({ key })).toBeDefined()
  }
  await ui.press({ key: 'plans' })
  await ui.press({ key: 'plan-1' })
  expect(await ui.find({ key: 'go-A13' })).toBeDefined()
  await ui.unmount()
})

test('the structured format is asked of Claude only when chosen', { options: { planFormat: 'structured' } }, async ($, on) => {
  on('prompt.compose', () => ({ sections: [] }))

  const { sections } = await $.prompt.compose({
    model: 'haiku',
    promptModel: 'claude-haiku-5-5',
    surfaces: ['desktop'],
    tools: [],
    outputStyle: null,
    traits: [],
  })

  expect(sections.map(section => section.id)).toEqual(['planpeek:format'])
})

test('a question about an item opens the plan at it and shows it above the dialog', async ($, on) => {
  const opened: string[] = []
  project(on)
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'AskUserQuestion', questions: QUESTIONS })

  expect(opened).toEqual(['plan'])

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const dialog = await $.ui.mount({
      plugin: 'planpeek',
      component: 'AskUserQuestion',
      requestId: 'ask-1',
      surface,
      props: { tool: 'AskUserQuestion', questions: QUESTIONS },
    })

    expect(await dialog.find({ type: 'Text', text: /A13 · Panel arayüzü/ })).toBeDefined()
    await dialog.unmount()
  }

  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await pane.find({ type: 'Text', text: /A13 · Panel arayüzü/ })).toBeDefined()
  await pane.unmount()
})

test('a reply that ends by asking about an item opens the plan at it', async ($, on) => {
  const opened: string[] = []
  project(on)
  on('ui.open', (_, e) => {
    opened.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('turn.complete', () => ({ text: '' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ended = await $.turn.complete({
    answer: 'A12 bitti.\n\nFAZ 1 içindeki A14 maddesine geçeyim mi?',
    durationMs: 10,
    isAborted: false,
    turnId: 't1',
    reason: 'answer',
  })

  expect(opened).toEqual(['plan'])
  // The step is written beneath the reply too, for a device that draws no pane.
  expect(ended.text).toContain('**A14 · Yayın')
  expect(ended.text).toContain('Finish these first: ○ A13 Panel arayüzü')

  const pane = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await pane.find({ type: 'Text', text: /A14 · Yayın/ })).toBeDefined()
  await pane.unmount()
})
