import { get, post } from './api'
import type { Binding, Plan, Target } from './portfolios'

/** Mirror of `src/core/portfolio/strategy.py`. Decimals travel as strings, the core validates them. */

export type Strategy = {
  name: string
  targets: Target[]
  binding: Binding | null
  thesis: string
  evaluate_every: number
  ranking?: { candidates: string[]; lookback: number; size: number; keep: number; universe: string | null } | null
}
/** Immutable: editing a strategy publishes another version. */
export type Version = { id: string; strategy: Strategy }
export type Assignment = {
  /** Identifies the participation inside its plan. */
  name: string
  /** `Version.id` */
  version: string
  budget_pct: string
  /** 1 is served first. */
  priority: number
  active: boolean
}
export type SharedPlan = {
  name: string
  assignments: Assignment[]
  max_asset_pct: string
  max_positions: number
  review_sessions: number
  cost_bps: number
}
export type SavedPlan = { id: string; plan: SharedPlan }
export type SharedLibrary = { strategies: Version[]; plans: SavedPlan[]; warnings: string[] }

const path = '/portfolios/shared'
export const sharedLibraryKey = ['portfolio-shared', 'library']
export const sharedPlans = {
  library: () => get<SharedLibrary>(path + '/library'),
  saveStrategy: (strategy: Strategy) => post<Version>(path + '/strategies', strategy),
  savePlan: (plan: SharedPlan) => post<SavedPlan>(path + '/plans', plan),
  importPlan: (plan: Plan) => post<SavedPlan>(path + '/import', plan),
}

export function emptyPlan(): SharedPlan {
  return {
    name: 'Nuevo plan',
    assignments: [],
    max_asset_pct: '100',
    max_positions: 100,
    review_sessions: 0,
    cost_bps: 5,
  }
}

export function emptyStrategy(): Strategy {
  return { name: 'Nueva estrategia', targets: [], binding: null, thesis: '', evaluate_every: 1 }
}

/** Participation names are identifiers: the core compares them trimmed and without case. */
export function freeName(name: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()))
  let candidate = name
  for (let n = 2; used.has(candidate.trim().toLowerCase()); n++) candidate = `${name.slice(0, 74)} ${n}`
  return candidate
}
