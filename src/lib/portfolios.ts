import type { Backtest, Composition, ParamValue } from './types'
import { get, post, put } from './api'

export type Position = { key: string; units: string }
export type Target = { key: string; weight_pct: string }
export type Binding = {
  strategy_id: string
  label: string
  params: Record<string, ParamValue>
  rules?: Composition | null
}
export type Basket = {
  strategy?: Binding | null
  name: string
  thesis: string
  weight_pct: string
  active: boolean
  targets: Target[]
}
export type Plan = { name: string; baskets: Basket[]; review_sessions?: number; cost_bps?: number }
export type Portfolio = {
  name: string
  as_of: string
  currency: 'EUR' | 'USD'
  capital: string
  plans: Plan[]
  positions: Position[]
}
export type Saved = { id: string; revision: number; portfolio: Portfolio }
type Library = { entries: { id: string; name: string; revision: number }[]; warnings: string[] }
export type Exposure = {
  key: string
  target_pct: string
  target_value: string
  actual_pct: string | null
  actual_value: string | null
  adjustment: string | null
  sources: [string, string][]
}
export type Overview = {
  actual_total: string | null
  capital_at_close: string | null
  priced_total: string
  warnings: string[]
  plans: {
    name: string
    reserve_pct: string
    instruments: Exposure[]
    components: Exposure[]
    classes: Exposure[]
  }[]
  coverage: {
    key: string
    name: string
    kind: string
    currency: string | null
    first: string | null
    last: string | null
    count: number
    unit_value: string | null
    holdings_date: string | null
    observed: string | null
    covered_pct: string | null
  }[]
}
type Scenario = {
  day: string | null
  dollar: string
  bonds_pct: number | null
  oil_pct: number | null
  joint: string
}
export type Study = {
  current: Scenario
  joint: Study['groups']
  names: string[]
  possible: number
  warnings: string[]
  groups: {
    state: string
    n: number
    reference_pct: string
    averages_pct: string[]
    excess_pct: string[]
    worst_pct: string[]
  }[]
  windows: { start: string; end: string; scenario: Scenario; reference_pct: string; returns_pct: string[] }[]
}

const path = '/portfolios'
export const portfolios = {
  list: () => get<Library>(path),
  read: (id: string, revision?: number) => get<Saved>(path + '/' + id + (revision ? '?revision=' + revision : '')),
  save: (doc: Portfolio, saved?: Saved) =>
    saved ? put<Saved>(path + '/' + saved.id + '?revision=' + saved.revision, doc) : post<Saved>(path, doc),
  preview: (doc: Portfolio) => post<Overview>(path + '/preview', doc),
  strategies: () => get<StrategyIndex>(path + '/strategies'),
  saveStrategy: (spec: Definition) => post<AllocationStrategy>(path + '/strategies', spec),
  latest: (spec: RunSpec) => post<Header | null>(path + '/runs/latest', spec),
  execute: (spec: RunSpec) => post<PortfolioRun>(path + '/runs', spec),
  report: (id: string) => get<PortfolioRun>(path + '/runs/' + encodeURIComponent(id)),
  parse: (content: string) => post<Position[]>(path + '/positions/preview', { content }),
}

export function newBook(example: boolean): Portfolio {
  return {
    name: example ? 'Cartera 2027' : 'Nueva cartera',
    currency: 'EUR',
    capital: example ? '100000' : '0',
    as_of: new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }),
    positions: [],
    plans: [
      {
        name: 'Principal',
        baskets: example
          ? [
              {
                name: 'Núcleo 60/20/20',
                thesis: 'Medir si sustituir la mitad de los bonos por oro reduce las pérdidas frente al 60/40.',
                weight_pct: '80',
                active: true,
                targets: [
                  { key: 'SPY@XASE', weight_pct: '60' },
                  { key: 'IEF@XNAS', weight_pct: '20' },
                  { key: 'GLD@ARCX', weight_pct: '20' },
                ],
              },
              {
                name: 'Satélite Nasdaq 100',
                thesis:
                  'Comparar el sesgo hacia grandes valores del Nasdaq con la referencia. QQQ es un ejemplo de peso fijo.',
                weight_pct: '20',
                active: true,
                targets: [{ key: 'QQQ@XNAS', weight_pct: '100' }],
              },
            ]
          : [],
      },
    ],
  }
}

export type Definition = { plan: Plan; currency: Portfolio['currency'] }
export type AllocationStrategy = Definition & { id: string }
type RunSpec = Definition & { as_of: string; start: string | null; horizon: number }
type Header = {
  requested_start: string | null
  as_of: string
  id: string
  strategy_id: string
  generated_at: string
  horizon: number
  start: string
  end: string
}
type PerformancePath = Backtest['strategy'] & {
  equity: number[]
  drawdown: number[]
  annual: [number, number, number][]
  peak: string | null
  trough: string | null
  recovery: string | null
}
export type StrategyIndex = { strategies: AllocationStrategy[]; runs: Header[]; warnings: string[] }
export type PortfolioRun = {
  header: Header
  strategy: AllocationStrategy
  engine_version: string
  methodology: string
  prices_sha256: string
  result: {
    dates: string[]
    reviews: string[]
    benchmark: PerformancePath
    paths: PerformancePath[]
    passive: ({ path: PerformancePath; years: Backtest['years'] } | null)[]
    years: Backtest['years'][]
    study: Study
  }
  instruments: { basket: string; report: Backtest; signals: [string, string][]; exit_signals: [string, string][] }[]
}
export const reportUrl = (id: string) => '/strategy-lab/carteras/' + id
