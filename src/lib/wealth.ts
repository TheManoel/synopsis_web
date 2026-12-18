import { get, post } from './api'

export type Goal = {
  id: string
  name: string
  horizon: string | null
  target: string | null
  risk: string
  target_pct: string | null
  active_plan: string | null
  alternatives: string[]
}

export type Movement = {
  day: string
  kind: 'deposit' | 'withdraw' | 'transfer' | 'buy' | 'sell' | 'income' | 'opening'
  goal: string
  destination?: string | null
  amount?: string
  key?: string | null
  units?: string
  price?: string
  fee?: string
}

export type Settings = {
  currency: 'USD' | 'EUR'
  benchmark: string | null
  max_asset_pct: string | null
  max_invested_pct: string | null
}

type Row = { key: string; value: string | null; weight_pct: string | null }
export type Balance = {
  cash: string
  total: string | null
  net_flow: string | null
  profit: string | null
  contribution_pp: number | null
  weight_pct: string | null
  deviation_pp: string | null
  progress_pct: string | null
  return_pct: number | null
  drawdown_pct: number | null
  volatility_pct: number | null
  positions: (Row & { units: string; currency: string | null; sources: Record<string, string> })[]
  classes: Row[]
  currencies: Row[]
  sectors: Row[]
  countries: Row[]
  components: Row[]
  history: { day: string; total: string | null; return_pct: number | null }[]
}

export type Savings = {
  start: string
  weights: Record<string, string>
  fixed: string | null
  salary: string | null
  rate_pct: string | null
  active: boolean
}

export type Wealth = {
  savings: Savings | null
  schedule: {
    monthly: string
    annual: string
    split: Record<string, string>
    next_day: string | null
    pending: number
    confirmed: string
  } | null
  revision: number
  as_of: string
  settings: Settings
  goals: Goal[]
  movements: (Movement & { id: string; recorded_at: string; savings_day: string | null })[]
  global_balance: Balance
  balances: Record<string, Balance>
  benchmark_return_pct: number | null
  correlations: { left: string; right: string; coefficient: number; observations: number }[]
  warnings: string[]
  alerts: string[]
}

type Change =
  | { savings: Savings }
  | { confirm_savings: string }
  | { skip_savings: string }
  | { settings: Settings }
  | { goal: Omit<Goal, 'id'> & { id: string | null } }
  | { movement: Movement }
  | { reverse: string }

export const wealthKey = ['portfolio-wealth']
const path = '/portfolios/wealth'
export const wealth = {
  read: () => get<Wealth>(path),
  apply: (revision: number, change: Change) => post<Wealth>(path, { revision, ...change }),
}
