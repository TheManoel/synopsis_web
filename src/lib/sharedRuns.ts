import type { AccountInput } from './accountInput'
import type { SharedPlan, Strategy, Distribution } from './sharedPlans'

/**
 * Mirror of `src/core/portfolio/shared.py` (one account shared by every strategy of a plan).
 * Money is in the account currency. Decisions are taken at the close of their session and
 * cross at the next open, so the orders and fills of a session answer to the previous one.
 */

export type Decision = {
  assignment: string
  key: string
  /** `entrar` · `salir` · `revisar` · `objetivo` */
  action: string
  /** Value held, asked for and granted at the close. */
  current: number
  requested: number
  approved: number
  /** `aprobada`, or the limit that cut it. */
  reason: string
}

/** Net external order of one instrument. `units` < 0 sells. */
export type Order = {
  signal_date: string | null
  key: string
  units: number
  price: number
  cost: number
}

/** What each participation got. An internal cross moves units without an external order. */
export type Fill = {
  requested_buy: number | null
  funded_buy: number | null
  assignment: string
  key: string
  units: number
  cost: number
  reason: string
}

export type Holding = { assignment: string; key: string; units: number; value: number }

export type Session = {
  day: string
  capital: number
  cash: number
  exposure_pct: number
  /** At the close. */
  positions: Holding[]
  /** At the close, for the next open. Those of the last session are pending. */
  decisions: Decision[]
  /** At the open. */
  orders: Order[]
  fills: Fill[]
  flow: number
  dividends: number
  interest: number
}

/** `PathPerformance` of the core's simulator. `equity` (base 100) and `drawdown` follow the sessions. */
export type PathPerformance = {
  total_return_pct: number
  cagr_pct: number | null
  max_drawdown_pct: number
  sharpe: number | null
  exposure_pct: number
  equity: number[]
  drawdown: number[]
  /** Year, return %, max drawdown %. */
  annual: [number, number, number][]
  peak: string | null
  trough: string | null
  recovery: string | null
}

export type Account = {
  sessions: Session[]
  path: PathPerformance
  costs: number
  net_flows: number
  proposals: {
    key: string
    current: number
    target: number
    adjustment: number
    pending_units: number
    status: string
  }[]
  dividends: number
  interest: number
  /** One-sided, accumulated over the whole period. */
  turnover_pct: number
  /** Result of each active participation, net of costs, by its name. */
  contributions: Record<string, number>
}

export type Comparison = {
  assignment: string
  /** On its own: full budget, without the plan's common limits. */
  standalone_pct: number
  standalone_cagr_pct: number | null
  contribution: number
  /** The plan repeated without it, its budget left in cash. */
  without_pct: number
  /** Plan minus `without_pct`. */
  difference_pp: number
}

export type Figures = {
  capital: number
  total_return_pct: number
  cagr_pct: number | null
  max_drawdown_pct: number
  sharpe: number | null
}

/** Mirror of `src/core/portfolio/benchmark.py`: buy and hold with the account's money, dates and costs. */
export type Benchmark = {
  key: string
  dates: string[]
  /** Sessions of the account without a price of the fund. */
  skipped: number
  plan: Figures
  hold: Figures
  /** Plan minus fund: money, and points for the percentages. */
  difference: Figures
  annual: { year: number; plan_pct: number; benchmark_pct: number; difference_pp: number }[]
  /** These three follow `dates`. */
  capital: number[]
  drawdown: number[]
  /** Plan over fund, 100 at the start. */
  relative: number[]
}

export type SharedRequest = {
  plan: SharedPlan
  snapshot: AccountInput | null
  capital: number
  currency: 'EUR' | 'USD'
  start: string
  as_of: string
  cash_rate_pct: number
  distributions: boolean
  calendar: 'strict' | 'common'
}

export type SharedRun = {
  id: string
  generated_at: string
  methodology: string
  inputs_sha256: string
  spec: SharedRequest
  /** By `Assignment.version`. */
  strategies: Record<string, Strategy>
  breakdown: {
    days: number
    weights: Distribution
    market: number
    net: number
    investments: {
      key: string
      start: string
      end: string
      open: boolean
      purchases: number
      sales: number
      value: number
      costs: number
      net: number
    }[]
  }
  account: Account
  comparisons: Comparison[]
  /** Null in reports archived before it existed, or without usable prices. */
  benchmark: Benchmark | null
  warnings: string[]
}
