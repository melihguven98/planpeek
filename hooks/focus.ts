import type { Decision, Item, Status } from '../types'
import { briefOf, cut, dot, escape, laneOf, ROAD_WIDTH, wrap } from './plan'

export type FocusLabels = {
  asked: string
  next: string
  here: string
  before: string
  decides: string
  after: string
  later: string
  clear: string
  free: string
  blocked: string
  also: string
  advice: string
  decision: string
  brief: string
  /** On a card a press moves to. */
  go: string
  /** On the step itself: a press opens its text. */
  open: string
  more: (count: number) => string
  status: Record<Status, string>
}

/** One picture of the drawing; `press` is the step a press on it moves to, null where there is none. */
export type FocusPart = { key: string; press: string | null; label: string; source: string; height: number }

const W = ROAD_WIDTH
const INK = '#e8eaed'
const SOFT = '#9aa0a6'
const CARD = '#26282c'
const GREEN = '#4caf6a'
const AMBER = '#e0a030'
const BLUE = '#4c8dff'
const PINK = '#ff7eb6'
const PURPLE = '#b388ff'
const GREY = '#8a8f98'
const FILL: Record<Status, string> = { done: GREEN, doing: AMBER, todo: GREY }

type Line = { text: string; size: number; fill: string; isBold?: boolean; gap: number }

/** Lines of one size, wrapped to the card. */
const lines = (text: string, most: number, size: number, fill: string, isBold = false): Line[] =>
  wrap(text, most).map(one => ({ text: one, size, fill, isBold, gap: Math.round(size * 1.3) }))

type Card = {
  /** A heading above the card, for the first of its kind. */
  section?: string
  color: string
  fill?: string
  /** The small line on top: a mark, then who this is. */
  status?: Status
  head: string
  right?: string
  pill?: string
  body: Line[]
  foot?: { text: string; status?: Status }
  /** What a press on the card does, said small at its right. */
  cue?: string
  /** A stub of an arrow under the card, toward what comes next. */
  isLed?: boolean
  width?: number
}

const svg = (height: number, drawn: readonly string[], width = W): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="none" font-family="system-ui, sans-serif">${drawn.join('')}</svg>`

const draw = (card: Card): { source: string; height: number } => {
  const drawn: string[] = []
  let y = 0

  if (card.section) {
    drawn.push(
      `<text x="2" y="18" font-size="11" font-weight="700" letter-spacing="0.4" fill="${card.color}">${escape(card.section)}</text>`,
    )
    y = 26
  }

  const top = y
  const inner: string[] = []
  y += card.pill ? 30 : 22

  if (card.pill) {
    const width = card.pill.length * 6.6 + 18

    inner.push(
      `<rect x="12" y="${top + 10}" width="${width}" height="19" rx="9.5" fill="${card.color}"/>`,
      `<text x="${12 + width / 2}" y="${top + 23.5}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#0b1220">${escape(card.pill)}</text>`,
    )

    if (card.right) {
      inner.push(
        `<text x="${W - 14}" y="${top + 24}" font-size="11" text-anchor="end" fill="${SOFT}">${escape(card.right)}</text>`,
      )
    }

    y += 22
  }

  if (card.status) {
    inner.push(`<g transform="translate(21 ${y - 4}) scale(0.72)">${dot(card.status, 0, 0)}</g>`)
  }

  inner.push(
    `<text x="${card.status ? 34 : 14}" y="${y}" font-size="${card.pill ? 17 : 11.5}" font-weight="700" fill="${card.color}">${escape(card.head)}</text>`,
  )

  if (card.cue) {
    inner.push(
      `<text x="${W - 14}" y="${y}" font-size="10.5" text-anchor="end" fill="${card.color}" fill-opacity="0.85">${escape(card.cue)}</text>`,
    )
  }

  for (const line of card.body) {
    y += line.gap
    inner.push(
      `<text x="14" y="${y}" font-size="${line.size}"${line.isBold ? ' font-weight="700"' : ''} fill="${line.fill}">${escape(line.text)}</text>`,
    )
  }

  if (card.foot) {
    y += 12
    inner.push(`<path d="M14 ${y}H${W - 14}" stroke="#44474d" stroke-width="1"/>`)
    y += 18

    if (card.foot.status) {
      inner.push(`<g transform="translate(21 ${y - 4}) scale(0.72)">${dot(card.foot.status, 0, 0)}</g>`)
    }

    inner.push(
      `<text x="${card.foot.status ? 34 : 14}" y="${y}" font-size="11.5" fill="${card.foot.status ? INK : SOFT}">${escape(card.foot.text)}</text>`,
    )
  }

  y += 12
  drawn.push(
    `<rect x="1.5" y="${top + 1.5}" width="${W - 3}" height="${y - top - 3}" rx="9" fill="${card.fill ?? CARD}" stroke="${card.color}" stroke-width="${card.width ?? 1.5}"/>`,
    ...inner,
  )

  if (card.isLed) {
    drawn.push(
      `<path d="M${W / 2} ${y}v9" stroke="${card.color}" stroke-width="2"/>`,
      `<path d="M${W / 2 - 5} ${y + 8}h10l-5 7z" fill="${card.color}"/>`,
    )
    y += 18
  } else {
    y += 6
  }

  return {
    height: y,
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}" preserveAspectRatio="none" font-family="system-ui, sans-serif">${drawn.join('')}</svg>`,
  }
}

/** A step and the steps around it: what it waits on, what waits on it, and what follows those. */
export type Around = {
  steps: Item[]
  byKey: Map<string, Item>
  /** The key of the top-level item each item sits under. */
  lane: Map<string, string>
  focus: Item
  waitsOn: Map<string, string[]>
  before: Item[]
  after: Item[]
  later: Item[]
}

/**
 * The step a drawing is about and its neighbours. It is the named step, the
 * step a named phase has reached, or with none named the one the plan has
 * reached. A step that names nothing waits on the one above it in its phase.
 */
export const around = (items: readonly Item[], framed: string | null): Around | null => {
  const steps = items.filter(item => !items.some(other => other.parent === item.key))

  if (steps.length === 0) {
    return null
  }

  const byKey = new Map(items.map(item => [item.key, item]))
  const lane = new Map(items.map(item => [item.key, laneOf(item, items).key]))
  const reached = (list: readonly Item[]): Item | undefined =>
    list.find(one => one.status === 'doing') ?? list.find(one => one.status === 'todo') ?? list[0]
  const named = framed === null ? undefined : byKey.get(framed)
  // A phase is shown by the step it has reached.
  const focus =
    named === undefined
      ? reached(steps)!
      : steps.includes(named)
        ? named
        : (reached(steps.filter(one => lane.get(one.key) === lane.get(named.key) && one.key !== named.key)) ??
          reached(steps)!)
  // What each step waits on: the steps it names, or the one above it when it names none.
  const waitsOn = new Map<string, string[]>()

  steps.forEach((one, i) => {
    const deps = one.deps.filter(dep => byKey.has(dep))
    const above = steps[i - 1]

    waitsOn.set(
      one.key,
      deps.length > 0 ? deps : above && lane.get(above.key) === lane.get(one.key) ? [above.key] : [],
    )
  })

  const before = waitsOn.get(focus.key)!.map(key => byKey.get(key)!)
  const after = steps.filter(one => waitsOn.get(one.key)!.includes(focus.key))
  const later: Item[] = []
  const seen = new Set([focus.key, ...after.map(one => one.key)])

  for (let from = after; from.length > 0; ) {
    const next = steps.filter(one => !seen.has(one.key) && waitsOn.get(one.key)!.some(key => from.some(f => f.key === key)))

    next.forEach(one => seen.add(one.key))
    later.push(...next)
    from = next
  }

  return { steps, byKey, lane, focus, waitsOn, before, after, later }
}

/**
 * One step and what stands around it, read top to bottom: how far the plan
 * is, what the step waits on, the decision it hangs on, the step itself in
 * the plan's own short words, then what cannot start without it and what
 * follows those. It is the asked step where one is asked about, else the one
 * the plan has reached. However long the plan, only this neighbourhood is
 * drawn; a press on a neighbour moves there, and says so on its card.
 */
export const planFocus = (
  items: readonly Item[],
  decisions: readonly Decision[],
  framed: string | null,
  t: FocusLabels,
  /** The phase whose steps are listed to pick from, if one is. */
  opened: string | null = null,
): { strip: WallPart[]; picks: Item[]; parts: FocusPart[]; alt: string; key: string } | null => {
  const near = around(items, framed)

  if (near === null) {
    return null
  }

  const { steps, byKey, lane, focus, waitsOn, before, after, later } = near
  const parts: FocusPart[] = []
  const add = (key: string, press: string | null, label: string, card: Card): void => {
    parts.push({ key, press, label, ...draw(card) })
  }
  const phases = items.filter(item => item.parent === null && items.some(other => other.parent === item.key))
  const phase = byKey.get(lane.get(focus.key)!)!

  // How far the plan is: a bar to a phase, a tick to a step. A phase is a picture of its own, to be pressed.
  const strip: WallPart[] = []

  if (phases.length > 1) {
    const each = W / phases.length

    phases.forEach(one => {
      const drawn: string[] = []
      const own = steps.filter(step => lane.get(step.key) === one.key)
      const x = 2
      const tick = (each - 8 - (own.length - 1) * 2) / Math.max(1, own.length)
      const isHere = one.key === phase.key

      own.forEach((step, i) => {
        drawn.push(
          `<rect x="${(x + i * (tick + 2)).toFixed(1)}" y="4" width="${Math.max(1, tick).toFixed(1)}" height="7" rx="2" fill="${step.key === focus.key ? BLUE : step.status === 'todo' ? '#4a4d53' : FILL[step.status]}"/>`,
        )
      })
      drawn.push(
        `<text x="${x.toFixed(1)}" y="27" font-size="10.5"${isHere ? ' font-weight="700"' : ''} fill="${isHere ? BLUE : SOFT}">${escape(cut(`${one.id} · ${own.filter(step => step.status === 'done').length}/${own.length}`, Math.max(4, Math.floor(each / 6.2))))}</text>`,
      )

      if (isHere) {
        drawn.push(`<text x="${x.toFixed(1)}" y="41" font-size="10.5" fill="${BLUE}">${escape(cut(t.here, Math.max(4, Math.floor(each / 5.6))))}</text>`)
      }

      // The phase whose steps are listed is underlined.
      if (one.key === opened) {
        drawn.push(`<rect x="${x}" y="46" width="${(each - 8).toFixed(1)}" height="2" rx="1" fill="${INK}"/>`)
      }

      strip.push({
        key: `phase-${one.key}`,
        press: one.key,
        label: `${one.id} ${one.title}`,
        height: 50,
        width: each,
        source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${each.toFixed(1)} 50" width="${each.toFixed(1)}" height="50" preserveAspectRatio="none" font-family="system-ui, sans-serif">${drawn.join('')}</svg>`,
      })
    })
  }

  const said = (one: Item): Line[] => {
    const brief = briefOf(one)

    return brief ? lines(`${t.brief} ${brief}`, 60, 12, SOFT) : []
  }

  before.forEach((one, at) => {
    const color = one.status === 'done' ? GREEN : AMBER

    add(`before-${one.key}`, one.key, `${one.id} ${one.title}`, {
      section: at === 0 ? t.before : undefined,
      color,
      status: one.status,
      head: `${one.id} · ${t.status[one.status]}`,
      cue: t.go,
      body: [...lines(one.title, 46, 13.5, INK), ...said(one)],
      isLed: at === before.length - 1,
    })
  })

  const hanging = decisions.filter(one => one.affects.includes(focus.key))

  hanging.forEach((one, at) => {
    add(`decision-${one.key}`, null, `${one.id} ${one.title}`, {
      section: at === 0 ? t.decides : undefined,
      color: PINK,
      head: `◆ ${one.id} · ${t.decision}`,
      body: [
        ...lines(one.title, 46, 13.5, INK),
        ...(one.advice ? lines(`${t.advice}: ${one.advice}`, 60, 12, SOFT) : []),
      ],
      isLed: at === hanging.length - 1,
    })
  })

  const waiting = before.filter(one => one.status !== 'done')

  add(`focus-${focus.key}`, null, `${focus.id} ${focus.title}`, {
    color: BLUE,
    fill: '#1d2b45',
    width: 2.5,
    pill: focus.key === framed ? t.asked : t.next,
    right: phase.key === focus.key ? undefined : cut(`${phase.id} · ${phase.title}`, 30),
    head: focus.id,
    cue: t.open,
    body: [...lines(focus.title, 42, 14.5, INK, true), ...said(focus).map(line => ({ ...line, fill: INK }))],
    foot:
      before.length === 0
        ? { text: t.free, status: 'done' }
        : waiting.length === 0
          ? { text: t.clear, status: 'done' }
          : { text: cut(`${t.blocked} ${waiting.map(one => one.id).join(', ')}`, 52), status: 'doing' },
    isLed: after.length > 0,
  })

  after.forEach((one, at) => {
    const also = waitsOn.get(one.key)!.filter(key => key !== focus.key).map(key => byKey.get(key)!.id)
    const own = byKey.get(lane.get(one.key)!)!

    add(`after-${one.key}`, one.key, `${one.id} ${one.title}`, {
      section: at === 0 ? t.after : undefined,
      color: PURPLE,
      status: one.status,
      head: own.key === one.key || own.key === phase.key ? one.id : `${one.id} · ${own.id}`,
      cue: t.go,
      body: [...lines(one.title, 46, 13.5, INK), ...said(one)],
      foot: also.length > 0 ? { text: cut(`${t.also} ${also.join(', ')}`, 54) } : undefined,
    })
  })

  later.slice(0, 8).forEach((one, at) => {
    add(`later-${one.key}`, one.key, `${one.id} ${one.title}`, {
      section: at === 0 ? `${t.later} (${later.length})` : undefined,
      color: GREY,
      status: one.status,
      head: cut(`${one.id}  ${one.title}`, 34),
      cue: t.go,
      body: [],
    })
  })

  if (later.length > 8) {
    add('later-more', null, t.more(later.length - 8), {
      color: GREY,
      head: t.more(later.length - 8),
      body: [],
    })
  }

  return {
    strip,
    picks: opened === null ? [] : steps.filter(step => lane.get(step.key) === opened),
    parts,
    key: focus.key,
    alt: `${focus.id}: ${[...before, ...after].map(one => one.id).join(', ')}`,
  }
}

export type WallLabels = {
  top: string
  laid: (done: number, all: number) => string
  without: (id: string, count: number) => string
  none: (id: string) => string
  soon: string
  then: string
  under: string
  decision: string
}

/** One picture of the wall, `width` of the wall's `ROAD_WIDTH` wide. */
export type WallPart = FocusPart & { width: number }

/** The words under a drawing of the whole plan, as a card of their own. */
const note = (said: readonly Line[], color: string): WallPart => {
  let y = 14
  const drawn = said.map(line => {
    y += line.gap

    return `<text x="14" y="${y}" font-size="${line.size}"${line.isBold ? ' font-weight="700"' : ''} fill="${line.fill}">${escape(line.text)}</text>`
  })

  return {
    key: 'said',
    press: null,
    label: said.map(line => line.text).join(' '),
    height: y + 20,
    width: W,
    source: svg(y + 20, [
      `<rect x="1.5" y="9.5" width="${W - 3}" height="${y + 2}" rx="9" fill="${CARD}" stroke="${color}" stroke-width="1.5"/>`,
      ...drawn,
    ]),
  }
}

/**
 * The whole plan as a wall laid from the ground up: a course to a phase, the
 * first at the bottom, a brick to a step. With a step framed it is the brick
 * in question, and the bricks that cannot be laid without it are marked:
 * solid for those that rest on it, dashed for those that follow. Drawn a
 * picture to a brick so that each can be pressed; a phase of many steps takes
 * several rows.
 */
export const planWall = (
  items: readonly Item[],
  decisions: readonly Decision[],
  framed: string | null,
  t: WallLabels,
): { rows: WallPart[][]; alt: string } | null => {
  const near = around(items, framed)

  if (near === null) {
    return null
  }

  const { steps, byKey, lane } = near
  // With nothing framed the wall only says how far it is laid.
  const focus = framed !== null && byKey.has(framed) ? near.focus : null
  const soon = new Set(focus ? near.after.map(one => one.key) : [])
  const then = new Set(focus ? near.later.map(one => one.key) : [])
  const phases = items.filter(item => item.parent === null && items.some(other => other.parent === item.key))
  const groups: { top: Item | null; own: Item[] }[] =
    phases.length > 0
      ? phases.map(top => ({ top, own: steps.filter(one => lane.get(one.key) === top.key) }))
      : [{ top: null, own: steps }]
  const rows: WallPart[][] = []
  const whole = (key: string, label: string, height: number, drawn: readonly string[]): void => {
    rows.push([{ key, press: null, label, height, width: W, source: svg(height, drawn) }])
  }

  whole('top', t.top, 34, [
    `<path d="M26 4H${W - 26}L${W - 2} 30H2Z" fill="${CARD}" stroke="#55595f" stroke-width="1.5"/>`,
    `<text x="${W / 2}" y="22" font-size="11.5" font-weight="700" text-anchor="middle" fill="${INK}">${escape(t.top)}</text>`,
  ])

  for (const { top, own } of [...groups].reverse()) {
    if (top !== null) {
      const done = own.filter(one => one.status === 'done').length
      const isHere = focus !== null && lane.get(focus.key) === top.key

      whole(`course-${top.key}`, `${top.id} ${top.title}`, 26, [
        `<text x="2" y="18" font-size="11.5" font-weight="700" fill="${isHere ? BLUE : INK}">${escape(cut(`${top.id} · ${top.title}`, 44))}</text>`,
        `<text x="${W - 2}" y="18" font-size="11" text-anchor="end" fill="${isHere ? BLUE : SOFT}">${done}/${own.length}</text>`,
      ])
    }

    // At most four bricks to a row, the rows of a phase as even as they come, its first at the bottom.
    const count = Math.ceil(own.length / 4)
    const per = Math.ceil(own.length / Math.max(1, count))
    const courses: Item[][] = []

    for (let at = 0; at < own.length; at += per) {
      courses.unshift(own.slice(at, at + per))
    }

    for (const course of courses) {
      const width = W / course.length
      const most = Math.max(6, Math.floor((width - 18) / 6.1))
      const texts = course.map(one => wrap(one.title, most))
      const height = 34 + Math.max(...texts.map(lines => lines.length)) * 14

      rows.push(
        course.map((one, at) => {
          const isFocus = one.key === focus?.key
          const isSoon = soon.has(one.key)
          const isThen = then.has(one.key)
          const color = isFocus ? BLUE : isSoon || isThen ? PURPLE : one.status === 'todo' ? '#55595f' : FILL[one.status]
          const fill = isFocus
            ? '#1d2b45'
            : isSoon
              ? '#2c2540'
              : one.status === 'done'
                ? '#1e3a26'
                : one.status === 'doing'
                  ? '#3d2f10'
                  : CARD

          return {
            key: `brick-${one.key}`,
            press: one.key,
            label: `${one.id} ${one.title}`,
            height,
            width,
            source: svg(
              height,
              [
                `<rect x="1.5" y="1.5" width="${(width - 3).toFixed(1)}" height="${height - 3}" rx="5" fill="${fill}" stroke="${color}" stroke-width="${isFocus ? 2.5 : 1.5}"${isThen ? ' stroke-dasharray="5 3"' : ''}/>`,
                `<text x="9" y="19" font-size="12" font-weight="700" fill="${isFocus || isSoon || isThen ? color : one.status === 'todo' ? SOFT : color}">${escape(one.id)}</text>`,
                `<g transform="translate(${(width - 15).toFixed(1)} 15) scale(0.66)">${dot(one.status, 0, 0)}</g>`,
                ...texts[at]!.map(
                  (line, n) =>
                    `<text x="9" y="${36 + n * 14}" font-size="11.5" fill="${INK}"${one.status === 'done' && !isFocus ? ' fill-opacity="0.75"' : ''}>${escape(line)}</text>`,
                ),
              ],
              width,
            ),
          }
        }),
      )
    }
  }

  const done = steps.filter(one => one.status === 'done').length
  const said: Line[] = []

  if (focus === null) {
    said.push(...lines(t.laid(done, steps.length), 50, 13.5, INK, true))
  } else {
    const ids = (list: readonly Item[]): string => list.map(one => one.id).join(', ')
    const hanging = decisions.filter(one => one.affects.includes(focus.key))

    said.push(
      ...lines(
        soon.size + then.size > 0 ? t.without(focus.id, soon.size + then.size) : t.none(focus.id),
        46,
        13.5,
        BLUE,
        true,
      ),
      ...(near.after.length > 0 ? lines(`${t.soon} ${ids(near.after)}`, 58, 12, INK) : []),
      ...(near.later.length > 0 ? lines(`${t.then} ${ids(near.later)}`, 58, 12, INK) : []),
      ...(near.before.length > 0
        ? lines(
            `${t.under} ${near.before.map(one => `${one.id} ${one.status === 'done' ? '✓' : '○'}`).join(', ')}`,
            58,
            12,
            SOFT,
          )
        : []),
      ...(hanging.length > 0
        ? lines(`${t.decision} ${hanging.map(one => `${one.id} ${one.title}`).join(', ')}`, 58, 12, PINK)
        : []),
    )
  }

  rows.push([note(said, focus ? BLUE : '#55595f')])

  return {
    rows,
    alt: groups.map(({ top, own }) => `${top ? `${top.id}: ` : ''}${own.map(one => one.id).join(', ')}`).join('. '),
  }
}

export type StepsLabels = {
  path: (done: number, all: number, longest: number) => string
  before: string
  decision: string
  opens: string
  chain: (id: string, count: number) => string
  last: (id: string) => string
}

/**
 * The whole plan as a chart of turns, read left to right: a row to a phase, a
 * column to a turn, each step in the earliest turn it can take, one past the
 * last of those it waits on. Steps in one column can go on side by side. With
 * a step framed its column is marked, and the steps that cannot start without
 * it: solid for those that wait on it, dashed for those that follow. Drawn a
 * picture to a step so that each can be pressed. A plan of more than twelve
 * turns shows the twelve around the step in question.
 */
export const planSteps = (
  items: readonly Item[],
  decisions: readonly Decision[],
  framed: string | null,
  t: StepsLabels,
): { rows: WallPart[][]; alt: string } | null => {
  const near = around(items, framed)

  if (near === null) {
    return null
  }

  const { steps, byKey, lane, waitsOn } = near
  const focus = framed !== null && byKey.has(framed) ? near.focus : null
  const soon = new Set(focus ? near.after.map(one => one.key) : [])
  const then = new Set(focus ? near.later.map(one => one.key) : [])
  const turns = new Map<string, number>()
  // A step that waits on itself by way of others counts from where the circle is met.
  const turnOf = (key: string, seen: readonly string[] = []): number => {
    const known = turns.get(key)

    if (known !== undefined || seen.includes(key)) {
      return known ?? 0
    }

    const at = Math.max(-1, ...(waitsOn.get(key) ?? []).map(dep => turnOf(dep, [...seen, key]))) + 1

    turns.set(key, at)

    return at
  }
  const longest = Math.max(...steps.map(one => turnOf(one.key))) + 1
  const shown = Math.min(12, Math.max(8, longest))
  const start = Math.max(0, Math.min(turnOf(near.focus.key) - 4, longest - shown))
  const each = W / shown
  const marked = focus ? turnOf(focus.key) - start : -1
  // The framed step's column runs down the whole chart, through every picture it crosses.
  const band = (left: number, width: number, height: number): string[] =>
    marked * each >= left - 0.01 && marked * each < left + width - 0.01
      ? [`<rect x="${(marked * each - left).toFixed(1)}" y="0" width="${each.toFixed(1)}" height="${height}" fill="${BLUE}" fill-opacity="0.13"/>`]
      : []
  const rows: WallPart[][] = []
  const whole = (key: string, label: string, height: number, drawn: readonly string[]): void => {
    rows.push([{ key, press: null, label, height, width: W, source: svg(height, [...band(0, W, height), ...drawn]) }])
  }

  whole(
    'turns',
    `${start + 1}–${start + shown}`,
    24,
    Array.from({ length: shown }, (_, at) => {
      const isHere = at === marked
      const isCut = (at === 0 && start > 0) || (at === shown - 1 && start + shown < longest)

      return `<text x="${((at + 0.5) * each).toFixed(1)}" y="16" font-size="11"${isHere ? ' font-weight="700"' : ''} text-anchor="middle" fill="${isHere ? BLUE : SOFT}">${isCut ? '…' : start + at + 1}</text>`
    }),
  )

  const phases = items.filter(item => item.parent === null && items.some(other => other.parent === item.key))
  const groups: { top: Item | null; own: Item[] }[] =
    phases.length > 0
      ? phases.map(top => ({ top, own: steps.filter(one => lane.get(one.key) === top.key) }))
      : [{ top: null, own: steps }]

  for (const { top, own } of groups) {
    if (top !== null) {
      const done = own.filter(one => one.status === 'done').length
      const isHere = focus !== null && lane.get(focus.key) === top.key

      whole(`lane-${top.key}`, `${top.id} ${top.title}`, 26, [
        `<path d="M0 3.5H${W}" stroke="#3a3d42" stroke-width="1"/>`,
        `<text x="2" y="20" font-size="11.5" font-weight="700" fill="${isHere ? BLUE : INK}">${escape(cut(`${top.id} · ${top.title}`, 44))}</text>`,
        `<text x="${W - 2}" y="20" font-size="11" text-anchor="end" fill="${isHere ? BLUE : SOFT}">${done}/${own.length}</text>`,
      ])
    }

    // Steps of one turn in one phase go on lines of their own.
    const tracks: (Item | undefined)[][] = []

    for (const one of own) {
      const at = turnOf(one.key) - start

      if (at < 0 || at >= shown) {
        continue
      }

      let track = tracks.find(line => line[at] === undefined)

      if (track === undefined) {
        track = Array.from<Item | undefined>({ length: shown })
        tracks.push(track)
      }

      track[at] = one
    }

    tracks.forEach((track, line) => {
      const row: WallPart[] = []
      const height = 36

      for (let at = 0; at < shown; at++) {
        const one = track[at]

        if (one === undefined) {
          let end = at

          while (end + 1 < shown && track[end + 1] === undefined) {
            end++
          }

          const width = (end - at + 1) * each

          row.push({
            key: `gap-${top?.key ?? 'all'}-${line}-${at}`,
            press: null,
            label: '',
            height,
            width,
            source: svg(height, band(at * each, width, height), width),
          })
          at = end
          continue
        }

        const isFocus = one.key === focus?.key
        const isSoon = soon.has(one.key)
        const isThen = then.has(one.key)
        const color = isFocus ? BLUE : isSoon || isThen ? PURPLE : one.status === 'todo' ? '#6a6e75' : FILL[one.status]
        const fill = isFocus
          ? '#1d2b45'
          : isSoon
            ? '#2c2540'
            : one.status === 'done'
              ? '#1e3a26'
              : one.status === 'doing'
                ? '#3d2f10'
                : CARD

        row.push({
          key: `step-${one.key}`,
          press: one.key,
          label: `${one.id} ${one.title}`,
          height,
          width: each,
          source: svg(
            height,
            [
              ...band(at * each, each, height),
              `<rect x="2.5" y="4.5" width="${(each - 5).toFixed(1)}" height="${height - 9}" rx="6" fill="${fill}" stroke="${color}" stroke-width="${isFocus ? 2.5 : 1.5}"${isThen ? ' stroke-dasharray="4 3"' : ''}/>`,
              `<text x="${(each / 2).toFixed(1)}" y="${height / 2 + 4}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${one.status === 'todo' && !isFocus && !isSoon && !isThen ? INK : color}">${escape(cut(one.id, Math.max(2, Math.floor((each - 8) / 7))))}</text>`,
              `<g transform="translate(${(each - 6).toFixed(1)} 7) scale(0.42)">${dot(one.status, 0, 0)}</g>`,
            ],
            each,
          ),
        })
      }

      rows.push(row)
    })
  }

  const said: Line[] = []

  if (focus === null) {
    said.push(...lines(t.path(steps.filter(one => one.status === 'done').length, steps.length, longest), 50, 13.5, INK, true))
  } else {
    const tails = new Map<string, number>()
    // How many steps follow one after another once this one is done.
    const tail = (key: string, seen: readonly string[] = []): number => {
      const known = tails.get(key)

      if (known !== undefined || seen.includes(key)) {
        return known ?? 0
      }

      const most = Math.max(
        0,
        ...steps.filter(one => waitsOn.get(one.key)!.includes(key)).map(one => 1 + tail(one.key, [...seen, key])),
      )

      tails.set(key, most)

      return most
    }
    const hanging = decisions.filter(one => one.affects.includes(focus.key))

    said.push(
      ...lines(`${focus.id} ${focus.title}`, 46, 13.5, BLUE, true),
      ...(near.before.length > 0
        ? lines(
            `${t.before} ${near.before.map(one => `${one.id} ${one.status === 'done' ? '✓' : '○'}`).join(', ')}`,
            58,
            12,
            SOFT,
          )
        : []),
      ...(hanging.length > 0
        ? lines(`${t.decision} ${hanging.map(one => `${one.id} ${one.title}`).join(', ')}`, 58, 12, PINK)
        : []),
      ...(near.after.length > 0 ? lines(`${t.opens} ${near.after.map(one => one.id).join(', ')}`, 58, 12, INK) : []),
      ...lines(tail(focus.key) > 0 ? t.chain(focus.id, tail(focus.key)) : t.last(focus.id), 58, 12, INK),
    )
  }

  rows.push([note(said, focus ? BLUE : '#55595f')])

  return {
    rows,
    alt: groups
      .map(
        ({ top, own }) =>
          `${top ? `${top.id}: ` : ''}${own.map(one => `${one.id} (${turnOf(one.key) + 1})`).join(', ')}`,
      )
      .join('. '),
  }
}

export type MetroLabels = {
  path: (done: number, all: number) => string
  from: string
  without: (id: string, ids: string) => string
  none: (id: string) => string
  then: string
  decision: string
}

/**
 * The whole plan as a map of lines: a line to a phase, a stop to a step, in
 * the order the phase names them, five stops to a row, their names under and
 * over the line by turns. With a step framed,
 * the stops that cannot be reached without it are ringed, solid for those
 * that wait on it and dashed for those that follow, and a route runs from it
 * down the side of the map to those of later phases. Drawn a picture to a
 * stop so that each can be pressed; a line or the route crosses from one
 * picture to the next where they meet.
 */
export const planMetro = (
  items: readonly Item[],
  decisions: readonly Decision[],
  framed: string | null,
  t: MetroLabels,
): { rows: WallPart[][]; alt: string } | null => {
  const near = around(items, framed)

  if (near === null) {
    return null
  }

  const { steps, byKey, lane } = near
  const focus = framed !== null && byKey.has(framed) ? near.focus : null
  const soon = new Set(focus ? near.after.map(one => one.key) : [])
  const then = new Set(focus ? near.later.map(one => one.key) : [])
  // The side of the map is kept for the route; the stops share the rest.
  const SIDE = 22
  const STOP = (W - SIDE) / 5
  const RAIL = W - SIDE / 2
  const TRACK = '#4a4d53'
  const CY = 24
  const phases = items.filter(item => item.parent === null && items.some(other => other.parent === item.key))
  const groups: { top: Item | null; own: Item[] }[] =
    phases.length > 0
      ? phases.map(top => ({ top, own: steps.filter(one => lane.get(one.key) === top.key) }))
      : [{ top: null, own: steps }]
  type Spec = { top: Item; own: Item[] } | { own: Item[]; stops: Item[] }
  const specs: Spec[] = []

  for (const { top, own } of groups) {
    if (top !== null) {
      specs.push({ top, own })
    }

    for (let at = 0; at < own.length; at += 5) {
      specs.push({ own, stops: own.slice(at, at + 5) })
    }
  }

  const rowOf = (key: string): number => specs.findIndex(spec => 'stops' in spec && spec.stops.some(one => one.key === key))
  const from = focus ? rowOf(focus.key) : -1
  // The route goes down to the stops of later phases; the others are only ringed.
  const routed = focus ? near.after.filter(one => lane.get(one.key) !== lane.get(focus.key) && rowOf(one.key) > from) : []
  const reached = [...new Set(routed.map(one => rowOf(one.key)))]
  const end = Math.max(-1, ...reached)
  const route = (d: string): string =>
    `<path d="${d}" stroke="${PURPLE}" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`
  const rows: WallPart[][] = []
  const whole = (key: string, label: string, height: number, drawn: readonly string[]): void => {
    rows.push([{ key, press: null, label, height, width: W, source: svg(height, drawn) }])
  }

  specs.forEach((spec, at) => {
    const isThrough = at > from && at < end

    if ('top' in spec) {
      const done = spec.own.filter(one => one.status === 'done').length
      const isHere = focus !== null && lane.get(focus.key) === spec.top.key

      whole(`line-${spec.top.key}`, `${spec.top.id} ${spec.top.title}`, 28, [
        `<text x="2" y="20" font-size="11.5" font-weight="700" fill="${isHere ? BLUE : INK}">${escape(cut(`${spec.top.id} · ${spec.top.title}`, 40))}</text>`,
        `<text x="${W - SIDE - 2}" y="20" font-size="11" text-anchor="end" fill="${isHere ? BLUE : done === spec.own.length ? GREEN : SOFT}">${done}/${spec.own.length}</text>`,
        ...(isThrough ? [route(`M${RAIL} 0V28`)] : []),
      ])

      return
    }

    const { own, stops } = spec

    // A stop is named under it or over it by turns, so that each name has the room of two stops.
    const named = (isOver: boolean): void => {
      const mine = stops.map((one, n) => ({ one, n })).filter(({ n }) => (n % 2 === 1) === isOver)

      if (mine.length === 0) {
        return
      }

      const texts = mine.map(({ one, n }) => {
        const left = Math.max(0, n - 0.5) * STOP
        const width = Math.min(5, n + 1.5) * STOP - left
        const title = wrap(one.title, Math.floor((width - 8) / 5.6))

        return { one, n, left, width, said: title.length > 3 ? [title[0]!, title[1]!, `${cut(title[2]!, 20)}…`] : title }
      })
      const height = 8 + Math.max(...texts.map(text => text.said.length)) * 13
      const isRailed = end > -1 && (isOver ? at > from && at <= end : at >= from && at < end)
      const row: WallPart[] = []
      const pad = (to: number): void => {
        const left = row.reduce((sum, one) => sum + one.width, 0)

        if (to - left > 0.01) {
          row.push({
            key: `pad-${isOver ? 'over' : 'under'}-${stops[0]!.key}-${row.length}`,
            press: null,
            label: '',
            height,
            width: to - left,
            source: svg(height, [], to - left),
          })
        }
      }

      for (const { one, n, left, width, said } of texts) {
        const isFocus = one.key === focus?.key
        // The name stands by its stop: in the middle of its room, or at the edge of the map.
        const [x, anchor] = n === 0 ? [4, 'start'] : n === 4 ? [width - 4, 'end'] : [(n + 0.5) * STOP - left, 'middle']

        pad(left)
        row.push({
          key: `name-${one.key}`,
          press: one.key,
          label: `${one.id} ${one.title}`,
          height,
          width,
          source: svg(
            height,
            said.map(
              (line, m) =>
                `<text x="${x.toFixed(1)}" y="${(isOver ? height - 5 - (said.length - 1 - m) * 13 : 11 + m * 13).toFixed(0)}" font-size="10.5"${isFocus ? ' font-weight="700"' : ''} text-anchor="${anchor}" fill="${isFocus ? BLUE : soon.has(one.key) ? INK : SOFT}">${escape(line)}</text>`,
            ),
            width,
          ),
        })
      }

      pad(W - SIDE)
      row.push({
        key: `rail-${isOver ? 'over' : 'under'}-${stops[0]!.key}`,
        press: null,
        label: '',
        height,
        width: SIDE,
        source: svg(height, isRailed ? [route(`M${SIDE / 2} 0V${height}`)] : [], SIDE),
      })
      rows.push(row)
    }

    named(true)

    // The route comes in over the row it stops at, and drops onto each stop it reaches.
    if (reached.includes(at)) {
      const drops = stops.flatMap((one, n) => (routed.includes(one) ? [(n + 0.5) * STOP] : []))

      whole(`in-${stops[0]!.key}`, '', 18, [
        route(`M${RAIL} 0V${at < end ? 18 : 6}`),
        route(`M${RAIL} 6H${drops[0]!.toFixed(1)}`),
        ...drops.flatMap(x => [
          route(`M${x.toFixed(1)} 6V12`),
          `<path d="M${(x - 5).toFixed(1)} 11h10l-5 7z" fill="${PURPLE}"/>`,
        ]),
      ])
    }

    const height = 46
    const row: WallPart[] = stops.map(one => {
      const index = own.indexOf(one)
      const cx = STOP / 2
      const isFocus = one.key === focus?.key
      const isSoon = soon.has(one.key)
      const isThen = then.has(one.key)
      const track = (other: Item | undefined, d: string): string[] =>
        other === undefined
          ? []
          : [
              `<path d="${d}" stroke="${one.status === 'done' && other.status === 'done' ? GREEN : TRACK}" stroke-width="5"/>`,
            ]

      return {
        key: `stop-${one.key}`,
        press: one.key,
        label: `${one.id} ${one.title}`,
        height,
        width: STOP,
        source: svg(
          height,
          [
            ...track(own[index - 1], `M0 ${CY}H${cx}`),
            ...track(own[index + 1], `M${cx} ${CY}H${STOP.toFixed(1)}`),
            ...(isFocus && end > -1 ? [route(`M${cx + 15} ${CY + 6}L${(STOP - 4).toFixed(1)} ${CY + 18}V${height}`)] : []),
            ...(routed.includes(one) ? [route(`M${cx} 0V6`)] : []),
            ...(isFocus || isSoon || isThen
              ? [
                  `<circle cx="${cx}" cy="${CY}" r="16.5" fill="#1e1e1e" stroke="${isFocus ? BLUE : PURPLE}" stroke-width="${isFocus ? 3 : 2.5}"${isThen ? ' stroke-dasharray="4 3"' : ''}/>`,
                ]
              : []),
            `<circle cx="${cx}" cy="${CY}" r="11.5" fill="${one.status === 'done' ? GREEN : CARD}" stroke="${one.status === 'todo' ? '#8a8f98' : FILL[one.status]}" stroke-width="2.5"/>`,
            `<text x="${cx}" y="${CY + 3.5}" font-size="9.5" font-weight="700" text-anchor="middle" fill="${one.status === 'done' ? '#0b1220' : one.status === 'doing' ? AMBER : INK}">${escape(cut(one.id, 3))}</text>`,
          ],
          STOP,
        ),
      }
    })
    const rest = (5 - stops.length) * STOP

    if (rest > 0) {
      row.push({ key: `rest-${stops[0]!.key}`, press: null, label: '', height, width: rest, source: svg(height, [], rest) })
    }

    row.push({
      key: `rail-${stops[0]!.key}`,
      press: null,
      label: '',
      height,
      width: SIDE,
      source: svg(height, isThrough ? [route(`M${SIDE / 2} 0V${height}`)] : [], SIDE),
    })
    rows.push(row)

    // The route leaves under the framed stop's row, for the side of the map.
    if (at === from && end > -1) {
      const x = ((stops.findIndex(one => one.key === focus!.key) + 1) * STOP - 4).toFixed(1)

      whole('out', '', 14, [route(`M${x} 0V7H${RAIL}V14`)])
    }

    named(false)
  })

  const said: Line[] = []

  if (focus === null) {
    said.push(...lines(t.path(steps.filter(one => one.status === 'done').length, steps.length), 50, 13.5, INK, true))
  } else {
    const ids = (list: readonly Item[]): string => list.map(one => one.id).join(', ')
    const hanging = decisions.filter(one => one.affects.includes(focus.key))

    said.push(
      ...lines(`${focus.id} ${focus.title}`, 46, 13.5, BLUE, true),
      ...(near.before.length > 0
        ? lines(
            `${t.from} ${near.before.map(one => `${one.id} ${one.status === 'done' ? '✓' : '○'}`).join(', ')}`,
            58,
            12,
            SOFT,
          )
        : []),
      ...lines(near.after.length > 0 ? t.without(focus.id, ids(near.after)) : t.none(focus.id), 58, 12, INK),
      ...(near.later.length > 0 ? lines(`${t.then} ${ids(near.later)}`, 58, 12, INK) : []),
      ...(hanging.length > 0
        ? lines(`${t.decision} ${hanging.map(one => `${one.id} ${one.title}`).join(', ')}`, 58, 12, PINK)
        : []),
    )
  }

  rows.push([note(said, focus ? BLUE : '#55595f')])

  return {
    rows,
    alt: groups.map(({ top, own }) => `${top ? `${top.id}: ` : ''}${own.map(one => one.id).join(' – ')}`).join('. '),
  }
}
