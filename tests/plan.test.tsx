import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { planFocus, planMetro, planSteps, planWall } from '../hooks/focus'
import { askedIn, briefOf, idsIn, parseDecisions, parsePlan, planRoad } from '../hooks/plan'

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

const project = (on: On, read: (path: string) => string = () => PLAN): void => {
  on('command.register', () => ({ value: { command: 'plan-peek' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', () => ({ value: '/home/someone' }))
  on('fs.list', (_, e) => ({
    value:
      String(e.path).endsWith('/docs/plans')
        ? [{ name: 'plan.md', kind: 'file', size: PLAN.length, mtimeMs: 5, isLink: false }]
        : [],
  }))
  on('fs.read', (_, e) => ({ value: read(String(e.path)) }))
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
  expect(ran.text).toContain('- ➤ ○ **A13** · Panel arayüzü ← A12, A11')
  expect(ran.text).toContain('- ✓ **FAZ 0** · Hazırlık (2/2)')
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
  const widthNow = async () =>
    Math.max(...(await desktop.findAll({})).filter(one => one.type === 'Svg').map(one => Number(one.props.width)))
  expect(await widthNow()).toBe(300)
  await desktop.press({ key: 'smaller' })
  expect(await widthNow()).toBe(240)
  await desktop.press({ key: 'larger' })
  await desktop.press({ key: 'larger' })
  expect(await widthNow()).toBe(360)
  // The graph opens on one step and what stands around it: the step the plan has reached.
  expect(await desktop.find({ key: 'near-focus-A12' })).toBeDefined()
  expect(await desktop.find({ key: 'near-before-A11' })).toBeDefined()
  // A press on a neighbour moves there.
  await desktop.press({ key: 'near-after-A13' })
  expect(await desktop.find({ key: 'near-focus-A13' })).toBeDefined()
  expect((await desktop.findAll({})).find(one => one.props.alt === 'A13 Panel arayüzü')?.props.source).toContain('>NOW ASKED<')
  // The way back is a press, as far as the moves went.
  expect((await desktop.find({ key: 'near-back' }))?.props.label).toBe('‹ Back to A12')
  await desktop.press({ key: 'near-back' })
  expect(await desktop.find({ key: 'near-focus-A12' })).toBeDefined()
  expect(await desktop.find({ key: 'near-back' })).toBeUndefined()
  // A phase in the strip opens its steps to pick from: a step far off is two presses away, and there is a way back.
  expect(await desktop.find({ key: 'near-pick-A1' })).toBeUndefined()
  const phases = (await desktop.findAll({})).filter(one => String(one.key).startsWith('near-phase-'))
  expect(phases.length).toBeGreaterThan(1)
  await desktop.press({ key: String(phases[0]!.key) })
  await desktop.press({ key: 'near-pick-A1' })
  expect(await desktop.find({ key: 'near-focus-A1' })).toBeDefined()
  expect(await desktop.find({ key: 'near-pick-A1' })).toBeUndefined()
  expect((await desktop.find({ key: 'near-back' }))?.props.label).toBe('‹ Back to A12')
  await desktop.press({ key: 'near-back' })
  await desktop.press({ key: 'near-after-A13' })
  // A press on the step itself opens its whole text in the list.
  await desktop.press({ key: 'near-focus-A13' })
  expect(await desktop.find({ type: 'Text', text: /A13 · Panel arayüzü/ })).toBeDefined()
  expect(await desktop.find({ key: 'ask' })).toBeDefined()
  await desktop.press({ key: 'view' })
  // The wall is a brick to a step; a pressed brick is the one in question.
  // Three drawings are offered up front; the rest stand behind a press.
  expect(await desktop.find({ key: 'mode-metro' })).toBeDefined()
  expect(await desktop.find({ key: 'mode-road' })).toBeDefined()
  expect(await desktop.find({ key: 'mode-wall' })).toBeUndefined()
  await desktop.press({ key: 'mode-more' })
  await desktop.press({ key: 'mode-wall' })
  expect(await desktop.find({ key: 'wall-brick-A13' })).toBeDefined()
  expect((await desktop.findAll({})).find(one => String(one.props.alt).startsWith('A14 '))?.props.source).toContain('#b388ff')
  // The chart of turns is a picture to a step, the framed one's column marked.
  await desktop.press({ key: 'mode-steps' })
  expect(await desktop.find({ key: 'steps-step-A13' })).toBeDefined()
  expect((await desktop.findAll({})).find(one => String(one.props.alt).startsWith('A14 '))?.props.source).toContain('#b388ff')
  // The map of lines is a picture to a stop, the stops past the framed one ringed.
  await desktop.press({ key: 'mode-metro' })
  expect(await desktop.find({ key: 'metro-stop-A13' })).toBeDefined()
  expect(await desktop.find({ key: 'metro-name-A13' })).toBeDefined()
  expect((await desktop.findAll({})).some(one => String(one.props.alt).startsWith('A14 ') && String(one.props.source).includes('#b388ff'))).toBe(true)
  // The whole road is a press away.
  await desktop.press({ key: 'mode-road' })
  expect(await desktop.find({ key: 'near-focus-A13' })).toBeUndefined()
  await desktop.press({ key: 'road-A13' })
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

const DECIDED = `# Plan

## Kararlar

| No | Karar | Seçenekler | Öneri | Etkilediği maddeler |
| --- | --- | --- | --- | --- |
| K1 | Sıra | (a) girildiği gibi, (b) öncelikli | (a) | A1 |
| K2 | Yüzde | (a) yüze böl, (b) işleme göre al (\`200 + 10 %\` → 220) | (b) | A2, B1 |

## FAZ 0: Hazırlık

- [x] A1 — Kuralları yaz
- [ ] A2 — Yüzde tuşu
  Bağımlı: A1
  Kısaca: % tuşu çalışır hale gelir.

## FAZ 1: Arayüz

- [ ] B1 — Tuşları bağla
  Bağımlı: A2
- [ ] B2 — Klavye
  Bağımlı: B1
`

test('the decisions a plan leaves to the user are read with the steps they bear on', () => {
  const items = parsePlan(DECIDED)
  const decisions = parseDecisions(DECIDED, items)

  expect(items.map(item => item.key)).toEqual(['FAZ0', 'A1', 'A2', 'FAZ1', 'B1', 'B2'])
  expect(decisions.map(one => one.key)).toEqual(['K1', 'K2'])
  // Advice that only names an option is said with what the option is.
  expect(decisions[1]).toEqual({
    id: 'K2',
    key: 'K2',
    title: 'Yüzde',
    advice: '(b) işleme göre al (200 + 10 % → 220)',
    affects: ['A2', 'B1'],
  })
  expect(briefOf(items[2]!)).toBe('% tuşu çalışır hale gelir.')
  expect(briefOf(items[1]!)).toBe('')
  // A plan with no such table has none.
  expect(parseDecisions(PLAN, parsePlan(PLAN))).toEqual([])
})

test('one step is drawn with what it waits on, its decision and what it opens', () => {
  const items = parsePlan(DECIDED)
  const words = {
    asked: 'ASKED', next: 'NEXT UP', here: 'here', before: 'BEFORE', decides: 'DECIDES', after: 'AFTER', later: 'LATER',
    clear: 'clear', free: 'free', blocked: 'blocked:', also: 'also:', advice: 'Advice', decision: 'decision', brief: 'In short:', go: 'go >', open: 'open >',
    more: (count: number) => `+${count}`,
    status: { done: 'Done', doing: 'Doing', todo: 'Todo' },
  }
  const asked = planFocus(items, parseDecisions(DECIDED, items), 'A2', words)!

  expect(asked.parts.map(one => one.key)).toEqual(['before-A1', 'decision-K2', 'focus-A2', 'after-B1', 'later-B2'])
  // A neighbour is a press away; the decision and the step itself lead nowhere.
  expect(asked.parts.map(one => one.press)).toEqual(['A1', null, null, 'B1', 'B2'])
  // The strip is a picture to a phase, each a press; an opened phase lists its steps to pick from.
  expect(asked.strip.map(one => one.press)).toEqual(items.filter(one => one.parent === null).map(one => one.key))
  expect(Math.round(asked.strip.reduce((sum, one) => sum + one.width, 0))).toBe(380)
  expect(asked.picks).toEqual([])
  const far = planFocus(items, parseDecisions(DECIDED, items), 'A2', words, asked.strip.at(-1)!.press)!
  expect(far.picks.length).toBeGreaterThan(0)
  expect(far.picks.every(one => one.parent === asked.strip.at(-1)!.press)).toBe(true)
  const self = asked.parts[2]!.source
  expect(self).toContain('>ASKED<')
  // Each card says what a press on it does.
  expect(self).toContain('>open &gt;<')
  expect(asked.parts[3]!.source).toContain('>go &gt;<')
  expect(asked.parts[1]!.source).not.toContain('go &gt;')
  expect(self).toContain('In short: % tuşu çalışır hale gelir.')
  expect(self).toContain('>clear<')
  expect(asked.parts[1]!.source).toContain('Advice: (b) işleme göre al')

  // With nothing asked it is the step the plan has reached; a phase is shown by its own.
  expect(planFocus(items, [], null, words)!.key).toBe('A2')
  expect(planFocus(items, [], 'FAZ1', words)!.key).toBe('B1')
  expect(planFocus(items, [], 'B1', words)!.parts.find(one => one.key === 'focus-B1')!.source).toContain('blocked: A2')
  // Every picture is well-formed on its own.
  for (const one of asked.parts) {
    expect(one.source.startsWith('<svg ')).toBe(true)
    expect(one.source.endsWith('</svg>')).toBe(true)
    expect(one.height).toBeGreaterThan(20)
  }
})

test('the plan is drawn as a wall, the bricks that wait on the framed one marked', () => {
  const items = parsePlan(DECIDED)
  const words = {
    top: 'Finish',
    laid: (done: number, all: number) => `${done}/${all} laid`,
    without: (id: string, count: number) => `without ${id}: ${count}`,
    none: (id: string) => `none on ${id}`,
    soon: 'soon:', then: 'then:', under: 'under:', decision: 'decision:',
  }
  const plain = planWall(items, [], null, words)!

  // The last phase is the top course, the first the bottom; a brick to a step.
  expect(plain.rows.map(row => row.map(one => one.key).join(' '))).toEqual([
    'top', 'course-FAZ1', 'brick-B1 brick-B2', 'course-FAZ0', 'brick-A1 brick-A2', 'said',
  ])
  // The bricks of a row fill the wall between them.
  expect(plain.rows[2]!.map(one => one.width)).toEqual([190, 190])
  expect(plain.rows.at(-1)![0]!.source).toContain('1/4 laid')
  expect(plain.rows.flat().some(one => one.source.includes('#b388ff'))).toBe(false)

  const asked = planWall(items, parseDecisions(DECIDED, items), 'A2', words)!
  const brick = (key: string) => asked.rows.flat().find(one => one.key === `brick-${key}`)!.source

  expect(brick('A2')).toContain('#4c8dff')
  expect(brick('B1')).toContain('#b388ff')
  expect(brick('B1')).not.toContain('stroke-dasharray')
  expect(brick('B2')).toContain('stroke-dasharray')
  const said = asked.rows.at(-1)![0]!.source
  expect(said).toContain('without A2: 2')
  expect(said).toContain('soon: B1')
  expect(said).toContain('then: B2')
  expect(said).toContain('under: A1 ✓')
  expect(said).toContain('decision: K2 Yüzde')

  // A phase of many steps takes rows of at most four.
  const long = parsePlan(`## FAZ 0\n${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `- [ ] A${n} — İş ${n}`).join('\n')}\n## FAZ 1\n- [ ] B1 — Son\n- [ ] B2 — Son`)
  expect(planWall(long, [], null, words)!.rows.filter(row => row[0]!.key.startsWith('brick-A')).map(row => row.length)).toEqual([3, 3, 3])
})

test('the plan is drawn as a chart of turns, each step in the earliest it can take', () => {
  const items = parsePlan(DECIDED)
  const words = {
    path: (done: number, all: number, longest: number) => `${done}/${all} done, ${longest} turns`,
    before: 'first:', decision: 'decision:', opens: 'opens:',
    chain: (id: string, count: number) => `after ${id}: ${count}`,
    last: (id: string) => `none after ${id}`,
  }
  const plain = planSteps(items, [], null, words)!

  // A row to a phase; a step sits one turn past what it waits on, the rest of the row is gap.
  expect(plain.rows.map(row => row.map(one => one.key).join(' '))).toEqual([
    'turns', 'lane-FAZ0', 'step-A1 step-A2 gap-FAZ0-0-2', 'lane-FAZ1', 'gap-FAZ1-0-0 step-B1 step-B2 gap-FAZ1-0-4', 'said',
  ])
  // Every row is as wide as the chart.
  for (const row of plain.rows) {
    expect(Math.round(row.reduce((sum, one) => sum + one.width, 0))).toBe(380)
  }
  expect(plain.rows.at(-1)![0]!.source).toContain('1/4 done, 4 turns')
  expect(plain.rows.flat().some(one => one.source.includes('#b388ff'))).toBe(false)

  const asked = planSteps(items, parseDecisions(DECIDED, items), 'A2', words)!
  const step = (key: string) => asked.rows.flat().find(one => one.key === `step-${key}`)!.source

  expect(step('A2')).toContain('#4c8dff')
  expect(step('B1')).toContain('#b388ff')
  expect(step('B1')).not.toContain('stroke-dasharray')
  expect(step('B2')).toContain('stroke-dasharray')
  const said = asked.rows.at(-1)![0]!.source
  expect(said).toContain('first: A1 ✓')
  expect(said).toContain('decision: K2 Yüzde')
  expect(said).toContain('opens: B1')
  expect(said).toContain('after A2: 2')

  // Steps that can go on side by side share a column, on lines of their own.
  const wide = parsePlan('## FAZ 0\n- [ ] A1 — Baş\n- [ ] A2 — Bir (Bağımlı: A1)\n- [ ] A3 — İki (Bağımlı: A1)')
  expect(planSteps(wide, [], null, words)!.rows.map(row => row[0]!.key)).toEqual(['turns', 'lane-FAZ0', 'step-A1', 'gap-FAZ0-1-0', 'said'])
  // A long plan shows the twelve turns around the step in question.
  const long = parsePlan(`## FAZ 0\n${Array.from({ length: 30 }, (_, n) => `- [ ] A${n + 1} — İş`).join('\n')}`)
  const window = planSteps(long, [], 'A20', words)!.rows.flat().filter(one => one.key.startsWith('step-')).map(one => one.key)
  expect(window.length).toBe(12)
  expect(window[0]).toBe('step-A16')
})

test('the plan is drawn as a map of lines, a route from the framed stop to those it opens', () => {
  const items = parsePlan(DECIDED)
  const words = {
    path: (done: number, all: number) => `${done}/${all} passed`,
    from: 'from:', then: 'then:', decision: 'decision:',
    without: (id: string, ids: string) => `without ${id}: ${ids}`,
    none: (id: string) => `none after ${id}`,
  }
  const plain = planMetro(items, [], null, words)!

  // A line to a phase, a stop to a step, named over and under the line by turns; each row is filled out to the side of the map.
  expect(plain.rows.map(row => row.map(one => one.key).join(' '))).toEqual([
    'line-FAZ0',
    'pad-over-A1-0 name-A2 pad-over-A1-2 rail-over-A1', 'stop-A1 stop-A2 rest-A1 rail-A1', 'name-A1 pad-under-A1-1 rail-under-A1',
    'line-FAZ1',
    'pad-over-B1-0 name-B2 pad-over-B1-2 rail-over-B1', 'stop-B1 stop-B2 rest-B1 rail-B1', 'name-B1 pad-under-B1-1 rail-under-B1',
    'said',
  ])
  // A name has the room of two stops and is not cut short.
  expect(Math.round(plain.rows[1]![1]!.width)).toBe(143)
  expect(plain.rows[1]![1]!.source).toContain('>Yüzde tuşu<')
  for (const row of plain.rows) {
    expect(Math.round(row.reduce((sum, one) => sum + one.width, 0))).toBe(380)
  }
  expect(plain.rows.at(-1)![0]!.source).toContain('1/4 passed')
  expect(plain.rows.flat().some(one => one.source.includes('#b388ff'))).toBe(false)

  // The route leaves under the framed stop's row and comes in over the row it reaches.
  const asked = planMetro(items, parseDecisions(DECIDED, items), 'A2', words)!
  const stop = (key: string) => asked.rows.flat().find(one => one.key === `stop-${key}`)!.source

  expect(asked.rows.map(row => row[0]!.key)).toEqual([
    'line-FAZ0', 'pad-over-A1-0', 'stop-A1', 'out', 'name-A1', 'line-FAZ1', 'pad-over-B1-0', 'in-B1', 'stop-B1', 'name-B1', 'said',
  ])
  // The route runs down the side of every picture between the two.
  expect(asked.rows[4]!.at(-1)!.source).toContain('#b388ff')
  expect(asked.rows[5]![0]!.source).toContain('#b388ff')
  expect(asked.rows[6]!.at(-1)!.source).toContain('#b388ff')
  expect(asked.rows[9]!.at(-1)!.source).not.toContain('#b388ff')
  expect(stop('A2')).toContain('#4c8dff')
  expect(stop('B1')).toContain('#b388ff')
  expect(stop('B1')).not.toContain('stroke-dasharray')
  expect(stop('B2')).toContain('stroke-dasharray')
  const said = asked.rows.at(-1)![0]!.source
  expect(said).toContain('A2 Yüzde tuşu')
  expect(said).toContain('from: A1 ✓')
  expect(said).toContain('without A2: B1')
  expect(said).toContain('then: B2')
  expect(said).toContain('decision: K2 Yüzde')

  // A stop that opens only its own line needs no route; a long line takes rows of five.
  expect(planMetro(items, [], 'B1', words)!.rows.some(row => row[0]!.key === 'out')).toBe(false)
  const long = parsePlan(`## FAZ 0\n${Array.from({ length: 12 }, (_, n) => `- [ ] A${n + 1} — İş`).join('\n')}`)
  expect(planMetro(long, [], null, words)!.rows.filter(row => row[0]!.key.startsWith('stop-')).map(row => row.filter(one => one.key.startsWith('stop-')).length)).toEqual([5, 5, 2])
})

test('a question about a step is answered in the pane alone, and not asked twice', async ($, on) => {
  project(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const sent: { model: string; prompt: string }[] = []
  on('model.complete', (_, e) => {
    sent.push({ model: e.model, prompt: e.prompt })

    return { value: { isAnswered: true, text: `answer ${sent.length}`, usage: { input_tokens: 1, output_tokens: 1 } } } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'go-A13' })
  // A ready question goes to the small model with the step and its neighbours, nothing else.
  await ui.press({ key: 'ask-why' })
  expect(sent.length).toBe(1)
  expect(sent[0]!.model).toBe('haiku')
  expect(sent[0]!.prompt).toContain('A13 — Panel arayüzü')
  expect(sent[0]!.prompt).toContain('Waits on: A11 Veri modeli (Done); A12 Ayrıştırıcı (In progress)')
  expect(sent[0]!.prompt).toContain('Question: Why is it needed?')
  expect(await ui.find({ type: 'Text', text: /^answer 1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Not added to the conversation/ })).toBeDefined()
  // The same question is not asked again; a typed one is.
  await ui.press({ key: 'ask-why' })
  expect(sent.length).toBe(1)
  await ui.input({ key: 'ask', text: '  What is a panel?  ' })
  expect(sent.length).toBe(2)
  expect(sent[1]!.prompt).toContain('Question: What is a panel?')
  expect(await ui.find({ type: 'Text', text: /^What is a panel\?$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^answer 2$/ })).toBeDefined()
  // An empty line asks nothing, and another step has no answers of this one.
  await ui.input({ key: 'ask', text: '   ' })
  expect(sent.length).toBe(2)
  await ui.press({ key: 'go-A1' })
  expect(await ui.find({ type: 'Text', text: /^answer 1$/ })).toBeUndefined()
  await ui.unmount()
})

test('the guide the plugin ships opens in the pane, in the language of the panel', async ($, on) => {
  const read: string[] = []
  project(on, path => {
    read.push(path)

    return path.includes('/docs/guide') ? '# How to use\n\n**English** | [Türkçe](guide.tr.md)\n\nPress a step.' : PLAN
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'guide' })
  expect(read.some(path => path.endsWith('/docs/guide.md'))).toBe(true)
  const shown = (await ui.findAll({})).find(one => one.type === 'Markdown')
  expect(shown?.props.text).toContain('Press a step.')
  // The tabs stay, so the plan is a press away again.
  expect(await ui.find({ key: 'list' })).toBeDefined()
  await ui.unmount()

  // The command opens it too, and writes one line in the chat, not the guide.
  const said = await $.command.run({
    command: 'plan-peek',
    args: 'help',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)
  expect(JSON.stringify(said)).toContain('The guide is open in the panel')
  expect(JSON.stringify(said)).not.toContain('Press a step.')
})

const BAND = {
  plugin: 'planpeek',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 5, bodyColumns: 80, scroll: { offset: 0, bodyRows: 5 }, view: {} },
} as const

test('a row above the prompt says how far the plan is and opens the pane', async ($, on) => {
  const opened: string[] = []
  project(on)
  on('ui.open', (_, e) => {
    opened.push(String(e.id))

    return { value: { isPlaced: true } }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  expect(await ui.find({ type: 'Text', text: /^Plan · \d+\/\d+ done · next A12$/ })).toBeDefined()
  await ui.press({ key: 'band-open' })
  expect(opened).toEqual(['plan'])
  await ui.unmount()
})

test('the row above the prompt can be turned off', { options: { band: 'off' } }, async ($, on) => {
  project(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  expect(await ui.find({ key: 'band-open' })).toBeUndefined()
  await ui.unmount()
})

test('the plain tab writes itself once, a line to a step, and asks again only for what is missing', async ($, on) => {
  let text = PLAN
  project(on, () => text)
  const clock = mock.clock(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const sent: { model: string; prompt: string }[] = []
  on('model.complete', (_, e) => {
    sent.push({ model: e.model, prompt: e.prompt })
    // The first answer leaves one step out, as a model may.
    const keys = [...e.prompt.matchAll(/^### (.+)$/gmu)].map(one => one[1]!).filter(key => sent.length > 1 || key !== 'A14')
    const text = [e.prompt.includes('No PLAN line') ? '' : 'PLAN: Builds the panel, core first.', ...keys.map(key => `- \`${key}\`: short ${key}${key.startsWith('FAZ') ? '' : ` || more ${key}`}`)].join('\n')

    return { value: { isAnswered: true, text, usage: { input_tokens: 1, output_tokens: 1 } } } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Opening the tab is what asks: one call for the whole plan, to the small model.
  await ui.press({ key: 'plain' })
  await clock.advance(0)
  expect(sent.length).toBe(1)
  expect(sent[0]!.model).toBe('haiku')
  expect(sent[0]!.prompt).toContain('### A13\nA13 — Panel arayüzü')
  expect(await ui.find({ type: 'Text', text: /^Builds the panel, core first\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /short A13/ })).toBeDefined()
  // A phase keeps its title, with its line under it. Only the phase the plan has reached is unfolded.
  expect(await ui.find({ type: 'Text', text: /^short FAZ1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^short FAZ0$/ })).toBeDefined()
  expect(await ui.find({ key: 'plain-A1' })).toBeUndefined()
  await ui.press({ key: 'plain-FAZ0' })
  expect(await ui.find({ key: 'plain-A1' })).toBeDefined()
  expect(await ui.find({ key: 'plain-A13' })).toBeDefined()
  await ui.press({ key: 'plain-FAZ0' })
  expect(await ui.find({ key: 'plain-A1' })).toBeUndefined()
  // The step left out shows its own title, and only it is asked for again.
  expect(await ui.find({ type: 'Text', text: /1 step is not summarized yet/ })).toBeDefined()
  await ui.press({ key: 'plain-again' })
  await clock.advance(0)
  expect(sent.length).toBe(2)
  expect(sent[1]!.prompt).toContain('### A14')
  expect(sent[1]!.prompt).not.toContain('### A13')
  expect(sent[1]!.prompt).toContain('No PLAN line')
  expect(await ui.find({ type: 'Text', text: /short A14/ })).toBeDefined()
  // Written, the button stays and says so; pressed, it asks for nothing.
  expect((await ui.find({ key: 'plain-again' }))?.props.label).toBe('✓ Summarized')
  expect((await ui.find({ key: 'plain-again' }))?.props.dimColor).toBe(true)
  await ui.press({ key: 'plain-again' })
  await clock.advance(0)
  expect(sent.length).toBe(2)
  // Opened again, nothing is asked; a line is a press from the step's own text in the list.
  await ui.press({ key: 'list' })
  await ui.press({ key: 'plain' })
  await clock.advance(0)
  expect(sent.length).toBe(2)
  // A line opens the step's own words under it and closes them again; the list is a press from there.
  await ui.press({ key: 'plain-A13' })
  expect(await ui.find({ key: 'plain' })).toBeDefined()
  expect(await ui.find({ key: 'ask' })).toBeUndefined()
  // What opens is the model's few sentences on the step, not the plan's own text.
  expect(await ui.find({ type: 'Text', text: /^more A13$/ })).toBeDefined()
  expect((await ui.findAll({})).some(one => one.type === 'Markdown')).toBe(false)
  // The selected step is marked and framed.
  expect(await ui.find({ type: 'Text', text: /^➤ A13 · short A13$/ })).toBeDefined()
  expect((await ui.find({ key: 'plain-own' }))?.props.borderStyle).toBe('round')
  await ui.press({ key: 'plain-A13' })
  expect(await ui.find({ key: 'plain-list' })).toBeUndefined()
  await ui.press({ key: 'plain-A13' })
  await ui.press({ key: 'plain-list' })
  expect(await ui.find({ key: 'ask' })).toBeDefined()
  // A step selected elsewhere is in sight here, its phase unfolded for it.
  await ui.press({ key: 'go-A1' })
  await ui.press({ key: 'plain' })
  await clock.advance(0)
  expect(await ui.find({ type: 'Text', text: /^➤ A1 · short A1$/ })).toBeDefined()
  // Its phase folds at a press all the same, the selection with it, and unfolds with nothing selected.
  await ui.press({ key: 'plain-FAZ0' })
  expect(await ui.find({ key: 'plain-A1' })).toBeUndefined()
  expect(await ui.find({ key: 'plain-own' })).toBeUndefined()
  await ui.press({ key: 'plain-FAZ0' })
  expect(await ui.find({ key: 'plain-A1' })).toBeDefined()
  expect(await ui.find({ key: 'plain-own' })).toBeUndefined()
  // A step ticked off and given a note keeps its line: nothing falls back to its title, nothing is asked again.
  text = PLAN.replace('- [ ] **A13**: Panel arayüzü', '- [x] **A13**: Panel arayüzü ✅\n  Bitti: panel kuruldu.')
  expect(text).not.toBe(PLAN)
  await $.command.run({
    command: 'plan-peek',
    args: '',
    origin: { kind: 'human' },
    presentation: { isFullscreen: false, columns: 80, isColorless: false },
  } as never)
  await ui.press({ key: 'list' })
  await ui.press({ key: 'plain' })
  await clock.advance(0)
  expect(sent.length).toBe(2)
  expect(await ui.find({ type: 'Text', text: /short A13/ })).toBeDefined()
  expect((await ui.find({ key: 'plain-again' }))?.props.label).toBe('✓ Summarized')
  await ui.unmount()
})

test('a writing that fails or was cut short does not leave the plain tab saying it goes on', async ($, on) => {
  project(on)
  const clock = mock.clock(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.complete', () => {
    throw new Error('no model')
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'plain' })
  await clock.advance(0)
  // The button is there to press again, and says why.
  expect((await ui.find({ key: 'plain-again' }))?.props.label).toBe('Summarize')
  expect(await ui.find({ type: 'Text', text: /could not be written/ })).toBeDefined()
  await ui.unmount()
})

test('the decisions a plan names are listed under the list and the plain tab, their steps a press away', async ($, on) => {
  project(on, () => DECIDED)
  mock.clock(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('model.complete', () => ({ value: { isAnswered: false, text: '', usage: { input_tokens: 0, output_tokens: 0 } } }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // They come folded away under their heading, and open at a press.
  expect(await ui.find({ type: 'Text', text: /Decisions \(2\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^K2 · Yüzde$/ })).toBeUndefined()
  await ui.press({ key: 'decisions-fold' })
  expect(await ui.find({ type: 'Text', text: /^K2 · Yüzde$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Advised: \(b\) işleme göre al/ })).toBeDefined()
  // A step it bears on is a press away, framed where it stands.
  await ui.press({ key: 'decision-K2-B1' })
  expect(await ui.find({ key: 'frame' })).toBeDefined()
  await ui.press({ key: 'plain' })
  expect(await ui.find({ type: 'Text', text: /^K1 · Sıra$/ })).toBeDefined()
  // The heading folds them away and back, in both tabs at once.
  await ui.press({ key: 'decisions-fold' })
  expect(await ui.find({ type: 'Text', text: /^K1 · Sıra$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Decisions \(2\)$/ })).toBeDefined()
  await ui.press({ key: 'list' })
  expect(await ui.find({ type: 'Text', text: /^K1 · Sıra$/ })).toBeUndefined()
  await ui.press({ key: 'decisions-fold' })
  expect(await ui.find({ type: 'Text', text: /^K1 · Sıra$/ })).toBeDefined()
  await ui.unmount()
})
