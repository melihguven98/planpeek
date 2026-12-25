export type Status = 'done' | 'doing' | 'todo'

export type Item = {
  /** As shown: "A13", "FAZ 0". */
  id: string
  /** Normalized for matching: "A13", "FAZ0". */
  key: string
  title: string
  status: Status
  /** Key of the phase or item this one sits under. */
  parent: string | null
  body: string
  /** Keys of the items that must be finished first. */
  deps: string[]
  /** Keys of other items its text mentions. */
  refs: string[]
}

/** Something the user has to decide, from a plan's table of decisions. */
export type Decision = {
  id: string
  key: string
  title: string
  /** What the plan advises, in its own words; empty when it advises nothing. */
  advice: string
  /** Keys of the items the decision bears on. */
  affects: string[]
}

export type PlanData = {
  path: string | null
  mtimeMs: number
  /** Every plan file found: the project's own first, then the shared ones, each newest first. */
  files: string[]
  /** Those of `files` that are not the project's own: another project's folder, Claude's own plan folder. */
  shared: string[]
  /** Plan files Claude wrote outside the usual folders. */
  extra: string[]
  items: Item[]
  decisions: Decision[]
}

declare module 'claude-code' {
  interface PluginState {
    planpeek: {
      plan: Shaped<PlanData>
      selected: string | null
      view: 'plain' | 'list' | 'graph' | 'raw' | 'plans' | 'guide'
      pinned: string | null
      notes: Record<string, string>
      busy: string | null
      /** What was asked about each step and what was answered, by the step's key. */
      answers: Record<string, { question: string; answer: string }[]>
      zoom: number
      /** Which drawing the graph tab shows. */
      graph: 'focus' | 'wall' | 'steps' | 'metro' | 'road'
      /** Whether the drawings kept behind the first three are offered. */
      more: boolean
      /** The steps the focus drawing was moved away from, the last one last. */
      trail: string[]
      /** The phase whose steps the focus drawing lists to pick from. */
      opened: string | null
      /** The plan and its steps said short, by a mark of the text each was written from. */
      plain: Record<string, string>
      /** The phases unfolded in the plain tab; null until one is pressed. */
      folds: string[] | null
      /** Counts up while the short lines are being written, to turn the mark on their button. */
      beat: number
      /** Whether the decisions under the list and the plain tab are folded away: they are, until their heading is pressed. */
      shut: boolean
    }
  }
}
