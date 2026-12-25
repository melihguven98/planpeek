import type { Decision, Item, Status } from '../types'

// A word that names a numbered step: "Faz 0", "Phase 2", "Adım 3".
const WORDS = [
  'faz',
  'phase',
  'aşama',
  'asama',
  'adım',
  'adim',
  'step',
  'görev',
  'gorev',
  'task',
  'madde',
  'sprint',
  'milestone',
  'bölüm',
  'bolum',
]

const anyCase = (word: string): string =>
  [...word]
    .map(c => (c === 'i' ? '[iİI]' : c === 'ı' ? '[ıI]' : `[${c}${c.toUpperCase()}]`))
    .join('')

const WORD_ID = `(?:${WORDS.map(anyCase).join('|')})\\s*[-#]?\\s*\\d+(?:\\.\\d+)*[a-z]?`
// A short code: "A13", "T-12", "FR1.2".
const CODE_ID = '[A-ZÇĞİÖŞÜ]{1,5}[-_]?\\d+(?:\\.\\d+)*[a-z]?'
const ID = `(?:${WORD_ID}|${CODE_ID})`

const LEADING_ID = new RegExp(`^(${ID})(?=$|[\\s:.)\\]*\`—–\\-|,'’])`, 'u')
const ANY_ID = new RegExp(`(?<![\\p{L}\\p{N}])(${ID})(?![\\p{L}\\p{N}])`, 'gu')
const IS_WORD_ID = new RegExp(`^${WORD_ID}$`, 'u')

const DONE_MARK = /✅|✔|☑|🟢/u
const DOING_MARK = /🚧|🔄|⏳|🟡/u
const TODO_MARK = /⬜|🔲|🔴/u
const DONE_WORD =
  /(?<![\p{L}])(done|complete|completed|tamamlandı|tamamlandi|bitti|tamam|yapıldı|yapildi)(?![\p{L}])/iu
const DOING_WORD =
  /(?<![\p{L}])(wip|in progress|devam ediyor|devam|sürüyor|suruyor|yapılıyor|yapiliyor|başladı|basladi)(?![\p{L}])/iu
const TODO_WORD =
  /(?<![\p{L}])(todo|pending|bekliyor|başlanmadı|baslanmadi|yapılacak|yapilacak)(?![\p{L}])/iu
const STATUS_LINE = /^\s*(?:[-*+]\s*)?[*_]*(?:durum|status)[*_]*\s*[:：]\s*(.+)$/iu
const DEPENDS =
  /bağıml[ıi]|bağl[ıi]|depend|önkoşul|ön koşul|gerektirir|gereksinim|require|blocked by|bekler|bekliyor|needs/iu

export const keyOf = (id: string): string =>
  id
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .toUpperCase()
    .replace(/[\s\-_#]+/g, '')

const shown = (id: string): string => {
  if (!IS_WORD_ID.test(id)) {
    return id
  }

  const word = id.match(/^[^\s\d#-]+/u)?.[0] ?? ''

  return `${word.toUpperCase()} ${id.slice(word.length).replace(/^[\s\-#]+/, '')}`
}

const plain = (text: string): string =>
  text
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/[✅✔☑🟢🚧🔄⏳🟡⬜🔲🔴]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Words such as "done" count only where a plan states a status. */
const statusIn = (text: string, isStatusText: boolean): Status | null => {
  const stated = isStatusText
    ? text
    : [...text.matchAll(/[([]([^)\]]{1,40})[)\]]/gu)].map(m => m[1]).join(' ')

  if (DONE_MARK.test(text) || DONE_WORD.test(stated)) {
    return 'done'
  }

  if (DOING_MARK.test(text) || DOING_WORD.test(stated)) {
    return 'doing'
  }

  if (TODO_MARK.test(text) || TODO_WORD.test(stated)) {
    return 'todo'
  }

  return null
}

type Draft = Item & {
  line: number
  end: number
  /** Heading level, or 100 + indent for a list line, 200 for a table row. */
  depth: number
  isStated: boolean
  depText: string
}

const BOX: Record<string, Status> = {
  ' ': 'todo',
  x: 'done',
  X: 'done',
  '~': 'doing',
  '-': 'doing',
  '/': 'doing',
}

const cellsOf = (line: string): string[] | null => {
  const row = line.match(/^\s*\|(.+)\|\s*$/u)

  return row ? row[1]!.split('|').map(cell => cell.trim()) : null
}

const LIST_LINE = /^(?:[-*+]|\d+[.)])\s+(?:\[([ xX~\-/])\]\s+)?(.*)$/u

/**
 * A plan with no numbered steps, read by its shape: its sections are the
 * phases and what each holds (smaller headings, else its list) the steps,
 * numbered here as "2" and "2.3".
 */
const outline = (lines: readonly string[]): Item[] => {
  type Head = { level: number; title: string; line: number }
  const heads: Head[] = []
  let isFenced = false
  const fenced = lines.map(line => {
    if (/^\s*(```|~~~)/.test(line)) {
      isFenced = !isFenced

      return true
    }

    return isFenced
  })

  lines.forEach((line, at) => {
    const heading = fenced[at] ? null : line.match(/^(#{1,6})\s+(.*)$/u)

    if (heading) {
      heads.push({ level: heading[1]!.length, title: heading[2]!, line: at })
    }
  })

  // A lone top heading is the plan's title, not a section of it.
  const levels = [...new Set(heads.map(head => head.level))].sort((a, b) => a - b)
  const top = levels.find(level => heads.filter(head => head.level === level).length > 1)

  if (top === undefined) {
    return []
  }

  // A heading's own number gives way to the one given here.
  const named = (text: string, isHeading = false): { title: string; rest: string } => {
    const whole = plain(isHeading ? text.replace(/^\d+[.)]\s+/u, '') : text)

    return whole.length > 90 ? { title: `${whole.slice(0, 89)}…`, rest: whole } : { title: whole, rest: '' }
  }
  const textOf = (from: number, to: number): string => lines.slice(from, to).join('\n').trim()
  const items: Item[] = []
  const sections = heads.filter(head => head.level === top)

  sections.forEach((section, at) => {
    const end = sections[at + 1]?.line ?? lines.length
    const id = String(at + 1)
    const inner = heads.filter(head => head.line > section.line && head.line < end && head.level > top)
    const sub = Math.min(...inner.map(head => head.level))
    const subs = inner.filter(head => head.level === sub)
    const steps: Item[] = []
    let bodyEnd = end

    if (subs.length > 0) {
      bodyEnd = subs[0]!.line
      subs.forEach((head, i) => {
        const body = textOf(head.line + 1, subs[i + 1]?.line ?? end)

        steps.push({
          id: `${id}.${i + 1}`,
          key: `${id}.${i + 1}`,
          title: named(head.title, true).title,
          status: statusIn(head.title, false) ?? statusIn(body.match(STATUS_LINE)?.[1] ?? '', true) ?? 'todo',
          parent: id,
          body,
          deps: [],
          refs: [],
        })
      })
    } else {
      for (let line = section.line + 1; line < end; line += 1) {
        const listed = fenced[line] ? null : lines[line]!.match(LIST_LINE)

        if (!listed) {
          continue
        }

        let last = line + 1

        // What is written under a list line, indented, belongs to it.
        while (last < end && (lines[last]!.trim() === '' || /^\s+\S/u.test(lines[last]!))) {
          last += 1
        }

        bodyEnd = Math.min(bodyEnd, line)

        const { title, rest } = named(listed[2]!)

        steps.push({
          id: `${id}.${steps.length + 1}`,
          key: `${id}.${steps.length + 1}`,
          title,
          status: (listed[1] ? BOX[listed[1]] : undefined) ?? statusIn(listed[2]!, false) ?? 'todo',
          parent: id,
          body: [rest, textOf(line + 1, last)].filter(Boolean).join('\n\n'),
          deps: [],
          refs: [],
        })
        line = last - 1
      }
    }

    items.push({
      id,
      key: id,
      title: named(section.title, true).title,
      status:
        steps.length === 0
          ? (statusIn(section.title, false) ?? 'todo')
          : steps.every(step => step.status === 'done')
            ? 'done'
            : steps.some(step => step.status !== 'todo')
              ? 'doing'
              : 'todo',
      parent: null,
      body: textOf(section.line + 1, bodyEnd),
      deps: [],
      refs: [],
    })
    items.push(...steps)
  })

  return items
}

export const parsePlan = (text: string): Item[] => {
  const lines = text.split(/\r?\n/)
  const drafts: Draft[] = []
  let isFenced = false
  let header: string[] = []

  lines.forEach((line, at) => {
    if (/^\s*(```|~~~)/.test(line)) {
      isFenced = !isFenced
    }

    if (isFenced) {
      return
    }

    const cells = cellsOf(line)

    if (cells) {
      if (cells.every(cell => /^[:\- ]*$/.test(cell))) {
        return
      }

      const id = plain(cells[0] ?? '').match(LEADING_ID)?.[1]

      if (!id) {
        header = cells
        return
      }

      const rest = cells.slice(1)
      const depAt = header.findIndex(name => DEPENDS.test(name))
      const stated = rest.map(cell => statusIn(cell, cell.length < 24)).find(Boolean)

      drafts.push({
        id: shown(id),
        key: keyOf(id),
        title: plain(rest[0] ?? ''),
        status: stated ?? 'todo',
        isStated: Boolean(stated),
        parent: null,
        body: rest
          .slice(1)
          .map((cell, i) => (cell ? `**${plain(header[i + 2] ?? '') || '·'}:** ${cell}` : ''))
          .filter(Boolean)
          .join('\n\n'),
        deps: [],
        refs: [],
        depText: depAt > 0 ? (cells[depAt] ?? '') : '',
        line: at,
        end: at + 1,
        depth: 200,
      })

      return
    }

    header = []
    const heading = line.match(/^(#{1,6})\s+(.*)$/u)
    const listed = heading
      ? null
      : (line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(?:\[([ xX~\-/])\]\s+)?(.*)$/u) ??
        line.match(/^(\s*)()((?:\*\*|__).*)$/u))
    const content = heading ? heading[2]! : listed ? listed[3]! : null

    if (content === null) {
      return
    }

    const bare = content.replace(/^(?:\*\*|__|`|\[|~~)+\s*/u, '')
    const id = bare.match(LEADING_ID)?.[1]

    if (!id) {
      return
    }

    const box = listed?.[2] ? BOX[listed[2]] : undefined
    const stated = box ?? statusIn(content, false)

    drafts.push({
      id: shown(id),
      key: keyOf(id),
      title: plain(bare.slice(id.length).replace(/^[\s:.)\]*`—–\-|,]+/u, '')),
      status: stated ?? (/^~~.*~~$/u.test(content.trim()) ? 'done' : 'todo'),
      isStated: Boolean(stated) || /^~~.*~~$/u.test(content.trim()),
      parent: null,
      body: '',
      deps: [],
      refs: [],
      depText: DEPENDS.test(content) ? content : '',
      line: at,
      end: lines.length,
      depth: heading ? heading[1]!.length : 100 + listed![1]!.length,
    })
  })

  // A lone "S3" or "H264" at the start of a line is a word, not an item:
  // a code counts once its letters number at least two items.
  const prefixes = new Map<string, number>()
  const prefixOf = (key: string): string => key.replace(/\d.*$/u, '')

  for (const draft of drafts) {
    prefixes.set(prefixOf(draft.key), (prefixes.get(prefixOf(draft.key)) ?? 0) + 1)
  }

  const seen = new Set<string>()
  const items = drafts.filter(draft => {
    const isKept =
      !seen.has(draft.key) &&
      (IS_WORD_ID.test(draft.id) || (prefixes.get(prefixOf(draft.key)) ?? 0) > 1)

    seen.add(draft.key)

    return isKept
  })

  // Where each item ends, and what it sits under.
  const headings = lines.map(line => line.match(/^(#{1,6})\s/u)?.[1]?.length ?? 0)

  items.forEach((item, at) => {
    if (item.depth === 200) {
      for (let i = at - 1; i >= 0; i -= 1) {
        if (items[i]!.depth < 100) {
          item.parent = items[i]!.key
          break
        }
      }

      return
    }

    for (let line = item.line + 1; line < lines.length; line += 1) {
      const level = headings[line]!
      const text = lines[line]!
      const indent = text.match(/^\s*/u)![0].length
      const isOut =
        item.depth < 100
          ? level > 0 && level <= item.depth
          : level > 0 ||
            (text.trim() !== '' &&
              indent <= item.depth - 100 &&
              (/^\s*(?:[-*+]|\d+[.)])\s/u.test(text) || lines[line - 1]!.trim() === ''))

      if (isOut) {
        item.end = line
        break
      }
    }

    for (let i = at - 1; i >= 0; i -= 1) {
      const above = items[i]!

      if (above.depth < item.depth && above.depth !== 200 && above.end > item.line) {
        item.parent = above.key
        break
      }
    }
  })

  // A plan whose steps carry no numbers is read by its headings instead.
  if (items.length === 0) {
    return outline(lines)
  }

  // In a plan that has phases, a table outside them lists something else
  // (open decisions, risks), not steps.
  if (items.some(item => item.parent !== null)) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i]!.depth === 200 && items[i]!.parent === null) {
        items.splice(i, 1)
      }
    }
  }

  const known = new Set(items.map(item => item.key))
  const keysIn = (part: string, self: string): string[] => [
    ...new Set(
      [...part.matchAll(ANY_ID)]
        .map(m => keyOf(m[1]!))
        .filter(key => known.has(key) && key !== self),
    ),
  ]

  for (const item of items) {
    if (item.depth !== 200) {
      const firstChild = items.find(other => other.parent === item.key)
      const body = lines.slice(item.line + 1, Math.min(item.end, firstChild?.line ?? item.end))
      const stated = body.map(line => line.match(STATUS_LINE)?.[1]).find(Boolean)

      if (stated && !item.isStated) {
        const status = statusIn(stated, true)
        item.status = status ?? item.status
        item.isStated = status !== null
      }

      // The head of a table whose rows are items of their own.
      while (body.length > 0 && (cellsOf(body.at(-1)!) || body.at(-1)!.trim() === '')) {
        body.pop()
      }

      const indent = Math.min(
        ...body.filter(line => line.trim() !== '').map(line => line.match(/^\s*/u)![0].length),
      )

      item.depText += `\n${body.filter(line => DEPENDS.test(line)).join('\n')}`
      item.body = body
        .map(line => line.slice(Number.isFinite(indent) ? indent : 0))
        .join('\n')
        .trim()
    }

    item.deps = keysIn(item.depText, item.key).filter(key => key !== item.parent)
    item.refs = keysIn(`${item.title}\n${item.body}`, item.key).filter(
      key => !item.deps.includes(key),
    )
  }

  // A phase with no status of its own takes its items'.
  for (const item of [...items].reverse()) {
    const children = items.filter(other => other.parent === item.key)

    if (!item.isStated && children.length > 0) {
      item.status = children.every(child => child.status === 'done')
        ? 'done'
        : children.some(child => child.status !== 'todo')
          ? 'doing'
          : 'todo'
    }
  }

  return items.map(({ id, key, title, status, parent, body, deps, refs }) => ({
    id,
    key,
    title,
    status,
    parent,
    body,
    deps,
    refs,
  }))
}

const DECIDES = /karar|decision|soru|question/iu
const ADVICE = /öneri|oneri|tavsiye|recommend|suggest|advice/iu
const OPTIONS = /seçenek|secenek|option|alternat/iu

/**
 * What the plan leaves to the user: the rows of a table of decisions, which
 * is a table outside the steps whose heading or section says so. Each is tied
 * to the steps its row names.
 */
export const parseDecisions = (text: string, items: readonly Item[]): Decision[] => {
  const known = new Set(items.map(item => item.key))
  const found: Decision[] = []
  let header: string[] = []
  let section = ''
  let isFenced = false

  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      isFenced = !isFenced
    }

    if (isFenced) {
      continue
    }

    const heading = line.match(/^#{1,6}\s+(.*)$/u)
    const cells = heading ? null : cellsOf(line)

    if (!cells) {
      header = []
      section = heading ? heading[1]! : section
      continue
    }

    if (cells.every(cell => /^[:\- ]*$/.test(cell))) {
      continue
    }

    const id = plain(cells[0] ?? '').match(LEADING_ID)?.[1]

    if (!id) {
      header = cells
      continue
    }

    if (known.has(keyOf(id)) || !(DECIDES.test(section) || header.some(name => DECIDES.test(name)))) {
      continue
    }

    const cellAt = (named: RegExp): string => {
      const at = header.findIndex(name => named.test(name))

      return at > 0 ? plain(cells[at] ?? '') : ''
    }
    let advice = cellAt(ADVICE)
    // Advice that only names an option, "(b)", is said with what that option is.
    const letter = advice.match(/^\(?([a-z])\)?$/u)?.[1]
    const option = letter
      ? cellAt(OPTIONS).match(new RegExp(`\\(${letter}\\)\\s*(.*?)(?=,?\\s*\\([a-z]\\)\\s|$)`, 'u'))?.[1]
      : undefined

    if (letter && option) {
      advice = `(${letter}) ${option.trim()}`
    }

    found.push({
      id: shown(id),
      key: keyOf(id),
      title: plain(cells[1] ?? ''),
      advice,
      affects: [
        ...new Set(
          [...cells.slice(1).join(' ').matchAll(ANY_ID)].map(m => keyOf(m[1]!)).filter(key => known.has(key)),
        ),
      ],
    })
  }

  return found
}

const BRIEF =
  /^\s*(?:[-*+]\s*)?[*_]*(?:kısaca|kisaca|yani|in short|in brief|tl;dr)[*_]*\s*[:：]\s*(.+)$/imu

/** A step's own one-line say of what it is, where the plan gives one ("In short: …"). */
export const briefOf = (item: Item): string => plain(item.body.match(BRIEF)?.[1] ?? '')

/** The keys of the plan's items a text names, in the order it names them. */
export const idsIn = (text: string, items: readonly Item[]): string[] => {
  const known = new Set(items.map(item => item.key))

  return [
    ...new Set([...text.matchAll(ANY_ID)].map(m => keyOf(m[1]!)).filter(key => known.has(key))),
  ]
}

/** Of the items a question names, the single steps before the phases that hold them. */
export const stepsFirst = (keys: readonly string[], items: readonly Item[]): string[] => {
  const isPhase = (key: string): boolean => items.some(item => item.parent === key)

  return [...keys.filter(key => !isPhase(key)), ...keys.filter(isPhase)]
}

/** The items a question at the end of a reply is about. */
export const askedIn = (answer: string, items: readonly Item[]): string[] => {
  const asking = answer
    .split(/\n+/u)
    .filter(line => line.includes('?'))
    .slice(-3)
    .join('\n')

  return stepsFirst(idsIn(asking, items), items)
}

const FILL: Record<Status, string> = { done: '#4caf6a', doing: '#e0a030', todo: '#8a8f98' }
export const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const cut = (text: string, most: number): string =>
  text.length > most ? `${text.slice(0, most - 1)}…` : text

/** The top-level item an item sits under, itself when it sits under none. */
export type PhaseFacts = {
  /** Which of the plan's phases this is, from 1, and of how many. */
  at: number
  of: number
  /** The steps it holds, at any depth. */
  steps: Item[]
  /** Steps outside it that its own wait on. */
  needs: Item[]
  /** What waits on its steps, outside it: each by its own phase where it has one. */
  opens: Item[]
}

/** What there is to know of a phase before starting it; null for a step. */
export const phaseFacts = (item: Item, items: readonly Item[]): PhaseFacts | null => {
  const within = (key: string): Item[] =>
    items.filter(one => one.parent === key).flatMap(one => [one, ...within(one.key)])
  const inside = within(item.key)

  if (inside.length === 0) {
    return null
  }

  const keys = new Set([item.key, ...inside.map(one => one.key)])
  const phases = items.filter(one => one.parent === null && items.some(other => other.parent === one.key))
  const needed = new Set([item, ...inside].flatMap(one => one.deps).filter(key => !keys.has(key)))
  const opened = items
    .filter(one => !keys.has(one.key) && one.deps.some(dep => keys.has(dep)))
    .map(one => laneOf(one, items))

  return {
    at: phases.findIndex(one => one.key === item.key) + 1,
    of: phases.length,
    steps: inside.filter(one => !items.some(other => other.parent === one.key)),
    needs: items.filter(one => needed.has(one.key)),
    opens: [...new Set(opened)],
  }
}

export const laneOf = (item: Item, items: readonly Item[]): Item => {
  let at = item

  for (let i = 0; i < 20 && at.parent !== null; i += 1) {
    const above = items.find(other => other.key === at.parent)

    if (!above) {
      break
    }

    at = above
  }

  return at
}

export type RoadLabels = { next: string; needs: string; before: string; after: string }

// Dark cards with light text: they read on a dark app and on a light one,
// and a hook is not told which it draws on.
const INK = '#e8eaed'
const SOFT = '#9aa0a6'
const CARD = '#26282c'
const TINT: Record<Status, string> = { done: '#1e3a26', doing: '#3d2f10', todo: '#3a3d42' }

/** A title broken into lines of at most `most` characters, three lines at most. */
export const wrap = (text: string, most: number): string[] => {
  const lines: string[] = []

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1]

    if (last !== undefined && `${last} ${word}`.length <= most) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(cut(word, most))
    }
  }

  return lines.length > 3 ? [...lines.slice(0, 2), cut(`${lines[2]} …`, most)] : lines
}

/** The round mark of a step on the line: a tick when done, half full while in progress, empty before. */
export const dot = (status: Status, x: number, y: number): string => {
  if (status === 'done') {
    return `<circle cx="${x}" cy="${y}" r="10" fill="${FILL.done}"/><path d="M${x - 5} ${y}l3.5 3.5l6.5 -7" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
  }

  if (status === 'doing') {
    return `<circle cx="${x}" cy="${y}" r="9" fill="${CARD}" stroke="${FILL.doing}" stroke-width="2.5"/><path d="M${x} ${y - 9}a9 9 0 0 1 0 18z" fill="${FILL.doing}"/>`
  }

  return `<circle cx="${x}" cy="${y}" r="9" fill="${CARD}" stroke="#8a8f98" stroke-width="2.5"/>`
}

/** One picture of the road map, `ROAD_WIDTH` wide at its own size. */
export type RoadPart = { key: string; label: string; source: string; height: number }
export const ROAD_WIDTH = 380

/**
 * The whole plan as a road map, read top to bottom: a band to a phase, its
 * steps beneath on one line in the order they are done. A step names what it
 * waits on only when that is not simply the step above it, and the steps that
 * can be started now carry a badge. With a step framed, the drawing answers
 * what a list cannot at a glance: the steps it waits on and the steps that
 * wait on it are marked, and the rest fades. Past 60 items only the phase of the framed
 * item is opened.
 *
 * Drawn as one small picture to an item, so that each can be pressed on its
 * own: every picture is a card whole in itself, since a surface may leave a
 * gap between two of them.
 */
export const planRoad = (
  items: readonly Item[],
  framed: string | null,
  labels: RoadLabels = { next: 'NEXT', needs: 'needs', before: 'FIRST', after: 'THEN' },
): { parts: RoadPart[]; alt: string } | null => {
  if (items.length === 0) {
    return null
  }

  const W = ROAD_WIDTH
  const PAD = 14
  const RAIL = PAD + 22
  const TEXT = RAIL + 22
  const tops = items.filter(item => item.parent === null || !items.some(o => o.key === item.parent))
  const lane = new Map(items.map(item => [item.key, laneOf(item, items).key]))
  const insideOf = (top: Item): Item[] =>
    items.filter(item => lane.get(item.key) === top.key && item.key !== top.key)
  const framedLane = framed === null ? null : (lane.get(framed) ?? null)
  const isLarge = items.length > 60
  // A plan with no phases is one line of steps.
  const isFlat = tops.every(top => insideOf(top).length === 0)
  const groups: { top: Item | null; steps: Item[] }[] = isFlat
    ? [{ top: null, steps: tops }]
    : tops.map(top => ({ top, steps: insideOf(top) }))
  const byKey = new Map(items.map(item => [item.key, item]))
  const parts: RoadPart[] = []
  const part = (one: Item, height: number, drawn: readonly string[]): void => {
    parts.push({
      key: one.key,
      label: `${one.id} ${one.title}`,
      height,
      source: [
        // Stretched to the box it is given: a height rounded to whole pixels
        // would otherwise draw the picture a pixel narrower than its neighbours.
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" preserveAspectRatio="none" font-family="system-ui, sans-serif">`,
        ...drawn,
        '</svg>',
      ].join(''),
    })
  }
  // What each step waits on: the steps it names, or the one above it when it names none.
  const waitsOn = new Map<string, string[]>()

  for (const { steps } of groups) {
    steps.forEach((one, i) => {
      const named = one.deps.filter(dep => byKey.has(dep))

      waitsOn.set(one.key, named.length > 0 ? named : steps[i - 1] ? [steps[i - 1]!.key] : [])
    })
  }

  const picked = framed !== null && waitsOn.has(framed) ? framed : null
  const roleOf = (key: string): 'self' | 'before' | 'after' | 'other' | null =>
    picked === null
      ? null
      : key === picked
        ? 'self'
        : waitsOn.get(picked)!.includes(key)
          ? 'before'
          : waitsOn.get(key)?.includes(picked)
            ? 'after'
            : 'other'
  const MARK = { before: '#e0a030', after: '#b388ff' } as const
  let isOpenBefore = true

  for (const { top, steps } of groups) {
    const done = steps.filter(one => one.status === 'done').length

    if (top !== null) {
      const isFramed = top.key === framed || (isLarge && steps.length > 0 && top.key === framedLane)
      const drawn = [
        `<rect x="1.5" y="10" width="${W - 3}" height="36" rx="9" fill="${TINT[top.status]}"${isFramed ? ' stroke="#4c8dff" stroke-width="3"' : ''}/>`,
        `<rect x="1.5" y="10" width="6" height="36" rx="3" fill="${FILL[top.status]}"/>`,
        `<text x="18" y="33" font-size="13.5" font-weight="700" fill="${INK}">${escape(cut(`${top.id} · ${top.title}`, steps.length > 0 ? 36 : 42))}</text>`,
      ]

      if (steps.length > 0) {
        drawn.push(
          `<text x="${W - 14}" y="33" font-size="12.5" font-weight="700" text-anchor="end" fill="${FILL[top.status]}">${done}/${steps.length}</text>`,
        )
      }

      part(top, 54, drawn)
    }

    if (isLarge && top !== null && top.key !== framedLane) {
      isOpenBefore = top.status === 'done'
      continue
    }

    steps.forEach((one, i) => {
      const above = steps[i - 1]
      const waits = one.deps.map(dep => byKey.get(dep)).filter((dep): dep is Item => dep !== undefined)
      // A step that names nothing waits on the one above it, the first on the phase before.
      const isReady =
        one.status === 'todo' &&
        (waits.length > 0
          ? waits.every(dep => dep.status === 'done')
          : above
            ? above.status === 'done'
            : isOpenBefore)
      const named = waits.filter(dep => dep.key !== above?.key)
      const role = roleOf(one.key)
      // With a step framed the badge says how this one stands to it, else whether it can start.
      const badge =
        role === 'before' || role === 'after'
          ? { text: labels[role], fill: MARK[role] }
          : role === null && isReady
            ? { text: labels.next, fill: '#4c8dff' }
            : null
      const lines = wrap(one.title, badge ? 34 : 44)
      const height = Math.max(36, 26 + lines.length * 16 + (named.length > 0 ? 16 : 0))
      const drawn: string[] = [
        one.key === framed
          ? `<rect x="1.5" y="2.5" width="${W - 3}" height="${height - 5}" rx="8" fill="#1d2b45" stroke="#4c8dff" stroke-width="2.5"/>`
          : role === 'before' || role === 'after'
            ? `<rect x="1" y="2" width="${W - 2}" height="${height - 4}" rx="8" fill="${CARD}" stroke="${MARK[role]}" stroke-width="2"/>`
            : `<rect x="0" y="1" width="${W}" height="${height - 2}" rx="8" fill="${CARD}"/>`,
      ]

      // The line runs through every step but stops at the first and the last.
      const from = above ? 1 : 20
      const to = i < steps.length - 1 ? height - 1 : 20

      if (to > from) {
        drawn.push(`<path d="M${RAIL} ${from}V${to}" stroke="#55595f" stroke-width="3"/>`)
      }

      drawn.push(
        dot(one.status, RAIL, 20),
        `<text x="${TEXT}" y="17" font-size="11" font-weight="700" fill="${SOFT}">${escape(one.id)}</text>`,
        ...lines.map(
          (line, n) =>
            `<text x="${TEXT}" y="${33 + n * 16}" font-size="13" fill="${INK}"${one.status === 'done' ? ' fill-opacity="0.6"' : ''}>${escape(line)}</text>`,
        ),
      )

      if (named.length > 0) {
        drawn.push(
          `<text x="${TEXT}" y="${33 + lines.length * 16}" font-size="11" fill="${SOFT}">↳ ${escape(labels.needs)} ${escape(cut(named.map(dep => dep.id).join(', '), 40))}</text>`,
        )
      }

      if (badge) {
        const width = badge.text.length * 6.4 + 16

        drawn.push(
          `<rect x="${W - PAD - 10 - width}" y="6" width="${width}" height="18" rx="9" fill="${badge.fill}"/>`,
          `<text x="${W - PAD - 10 - width / 2}" y="19" font-size="10" font-weight="700" text-anchor="middle" fill="#0b1220">${escape(badge.text)}</text>`,
        )
      }

      // The steps that have nothing to do with the framed one fade.
      part(one, height, role === 'other' ? [`<g opacity="0.35">${drawn.join('')}</g>`] : drawn)
    })

    isOpenBefore = top === null ? true : steps.length > 0 ? done === steps.length : top.status === 'done'
  }

  return {
    parts,
    alt: groups
      .map(({ top, steps }) =>
        top === null
          ? steps.map(one => one.id).join(', ')
          : steps.length > 0
            ? `${top.id}: ${steps.map(one => one.id).join(', ')}`
            : top.id,
      )
      .join('. '),
  }
}
