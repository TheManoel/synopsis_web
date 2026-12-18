import { get, post } from './api'
import type { Binding, Target } from './portfolios'

/** Mirror of `src/core/portfolio/strategy.py`. Decimals travel as strings, the core validates them. */

export const setups = {
  momentum: 'Momentum',
  pullback: 'Pullback a SMA21',
  breakout: 'Ruptura de resistencia',
}
export const overlays = {
  relative_strength: 'La acción supera a SPY en la ventana elegida',
  rotation: 'Ponderar el rendimiento del sector frente a SPY y su aceleración a 21 sesiones',
  breadth: 'Al menos el 35 % del NYSE sobre su SMA50',
  macro: 'Subida del tipo real a 10 años inferior a 30 pb en 21 sesiones',
}
type EquityRules = { setup: keyof typeof setups } & Record<keyof typeof overlays, boolean>

export type Strategy = {
  name: string
  targets: Target[]
  binding: Binding | null
  thesis: string
  evaluate_every: number
  ranking?: {
    candidates: string[]
    lookback: number
    size: number
    keep: number
    universe: string | null
    equity?: EquityRules | null
  } | null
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
export type Distribution = {
  allocated_pct: string
  reserve_pct: string
  allocations: {
    name: string
    key: string | null
    internal_pct: string
    portfolio_pct: string
    slots: number
  }[]
}
export type SharedLibrary = {
  example_id: string
  strategies: Version[]
  plans: SavedPlan[]
  warnings: string[]
}

const path = '/portfolios/shared'
export const sharedLibraryKey = ['portfolio-shared', 'library']
export const sharedPlans = {
  library: () => get<SharedLibrary>(path + '/library'),
  saveStrategy: (strategy: Strategy) => post<Version>(path + '/strategies', strategy),
  savePlan: (plan: SharedPlan) => post<SavedPlan>(path + '/plans', plan),
  distribution: (plan: SharedPlan) => post<Distribution>(path + '/distribution', plan),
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
  return { name: '', targets: [], binding: null, thesis: '', evaluate_every: 1 }
}

export function withStrategy(plan: SharedPlan, v: Version, reserve = '0'): SharedPlan {
  return {
    ...plan,
    assignments: [
      ...plan.assignments,
      {
        version: v.id,
        name: v.strategy.name,
        active: !plan.assignments.length || Number(reserve) > 0,
        budget_pct: plan.assignments.length ? reserve : '100',
        priority: Math.min(10000, Math.max(0, ...plan.assignments.map((a) => a.priority || 0)) + 1),
      },
    ],
  }
}

export function rulesLabel(s: Strategy) {
  if (s.ranking?.equity) return setups[s.ranking.equity.setup]
  if (s.ranking) return 'Ranking de precio'
  return s.binding ? s.binding.label || s.binding.strategy_id : 'Asignación fija'
}

export function targetsLabel(s: Strategy) {
  const r = s.ranking
  if (r?.equity) {
    const { size, lookback, candidates, equity } = r
    const factors = [
      equity.relative_strength && 'fuerza relativa',
      equity.rotation && 'rotación',
      equity.breadth && 'amplitud',
      equity.macro && 'macro',
    ].filter(Boolean)
    return [size + ' plazas', lookback + ' sesiones', candidates.length + ' candidatas', ...factors].join(
      ' · ',
    )
  }
  if (r) return 'Top ' + r.size + ' · ' + r.lookback + ' sesiones · ' + r.candidates.join(' · ')
  return s.targets.map((t) => t.key.split('@')[0] + ' ' + t.weight_pct + ' %').join(' · ')
}
