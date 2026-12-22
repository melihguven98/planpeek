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
}

declare module 'claude-code' {
  interface PluginState {
    planpeek: {
      plan: Shaped<PlanData>
      selected: string | null
      view: 'list' | 'graph' | 'raw' | 'plans'
      pinned: string | null
      notes: Record<string, string>
      busy: string | null
      zoom: number
    }
  }
}
