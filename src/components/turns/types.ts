import type { Quadrant, TrailPoint } from '../../lib/types'

export const metrics = {
  jump: 'Salto semanal', distance: 'Distancia al centro', tail: 'Longitud de cola',
  ratio: 'RS-Ratio', momentum: 'RS-Momentum', delta_ratio: 'Δ Ratio semanal', delta_momentum: 'Δ Momentum semanal',
}
export type Filter = {
  metric: keyof typeof metrics
  minimum: number | null
  maximum: number | null
  offset: number
  leg: number
}
export type Definition = {
  universe: string
  symbol: string | null
  since: string
  path: Quadrant[]
  tail_weeks: number
  filters: Filter[]
  sessions: number | null
  focus_day: string | null
  focus_symbol: string | null
}

type Point = {
  day: string
  open: number | null
  close: number | null
  quadrant: Quadrant | null
  week: string | null
}
type Move = {
  day: string
  quadrant: Quadrant
  ratio: number
  momentum: number
  delta_ratio: number | null
  delta_momentum: number | null
  jump: number | null
  distance: number
  tail: number | null
}
export type Detail = {
  symbol: string
  benchmark: {
    label: string
    base: string | null
    series: { close: number | null; reference: number | null; etf_close: number | null; etf_open: number | null }[]
  }
  rotation: { day: string; adjacent: boolean; members: Record<string, TrailPoint> }[]
  offset: number
  points: Point[]
  episode: {
    event: number
    decision: number
    entry: number
    finish: number | null
    value: number | null
    unavailable: boolean
    circuit: string[]
    moves: Move[]
  }
}
export type Views = { benchmark: boolean; rotation: boolean }
export type Result = {
  end: string | null
  warnings: string[]
  rows: { symbol: string; day: string; movement: Move; value: number | null; unavailable: boolean }[]
  selected: number
  complete: number
  mean: number | null
  median: number | null
  positive: number | null
  movement_medians: Record<keyof typeof metrics, number | null>
  counts: Record<string, number>
  detail: Detail | null
}

export const point = (d: Detail, i: number | null): Point | undefined =>
  i == null ? undefined : d.points[i - d.offset]
export const quadrant = { Leading: 'Liderazgo', Improving: 'Mejorando', Weakening: 'Debilitando', Lagging: 'Rezagado' }
export const field = 'min-w-0 max-w-full rounded-lg border border-line-strong bg-surface-2 px-2 py-1.5 text-xs text-ink'
