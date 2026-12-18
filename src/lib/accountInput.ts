import type { Portfolio } from './portfolios'
import { iso } from './strategyForm'

/**
 * Observed starting point of a shared account and what happened after it. Every amount is in the
 * base currency of the request. An emptied box holds NaN, which travels as null and is refused by
 * the core.
 */

export type InitialLot = {
  key: string
  units: number
  /** `Assignment.name` of an active participation, or null when no strategy claims it. */
  assignment: string | null
}

export type AccountEvent = {
  /** Generated once and kept through every edit, so recording it again never duplicates it. */
  id: string
  /** Flow or execution date. For a pending order, the day it was sent. */
  day: string
  kind: 'flow' | 'fill' | 'pending'
  assignment: string | null
  key: string | null
  /** < 0 sells. 0 in a flow. */
  units: number
  /** Only in a fill. */
  price: number
  /** Total of the fill. */
  cost: number
  /** Only in a flow: > 0 pays in, < 0 withdraws. */
  amount: number
}

export type AccountInput = {
  /** Photo taken at the close of the first day of the study. It replaces the form's capital. */
  as_of: string
  cash: number
  positions: InitialLot[]
  /** `simulation` trades the plan's decisions. `observed` only books the declared events. */
  mode: 'simulation' | 'observed'
  events: AccountEvent[]
}

export const eventLabel: Record<AccountEvent['kind'], string> = {
  flow: 'Flujo de caja',
  fill: 'Ejecución',
  pending: 'Orden pendiente',
}

export const emptyAccount = (as_of: string): AccountInput => ({
  as_of,
  cash: NaN,
  positions: [],
  mode: 'simulation',
  events: [],
})

/** `crypto.randomUUID` needs a secure context and the front may be opened by LAN address. */
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export const newEvent = (kind: AccountEvent['kind'], day: string): AccountEvent => ({
  id: newId(),
  day,
  kind,
  assignment: null,
  key: null,
  units: kind === 'flow' ? 0 : NaN,
  price: kind === 'fill' ? NaN : 0,
  cost: 0,
  amount: kind === 'flow' ? NaN : 0,
})

/** The order keeps its id. Execution date and price are unknown until the user types them. */
export const asFill = (order: AccountEvent): AccountEvent => ({ ...order, kind: 'fill', day: '', price: NaN, cost: 0 })

export function dayAfter(day: string): string {
  const d = new Date(day + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return ''
  d.setUTCDate(d.getUTCDate() + 1)
  return iso(d)
}

/** TICKER@MIC of a security, or null. Cash has its own box. */
export function readKey(text: string): string | null {
  const key = text.trim().toUpperCase()
  return /^[^@\s]+@[^@\s]+$/.test(key) && !key.startsWith('CASH@') ? key : null
}

/** Copies a saved photo as it is: nothing is converted or added up, and what does not fit is refused. */
export function fromPortfolio(
  book: Pick<Portfolio, 'as_of'|'positions'|'currency'>,
  start: string,
  currency: Portfolio['currency'],
): { problem: string } | { problem: null; cash: number; positions: InitialLot[] } {
  if (book.as_of !== start) return { problem: `La foto es del ${book.as_of} y el estudio empieza el ${start || '—'}.` }
  if (book.currency !== currency)
    return { problem: `La cartera está en ${book.currency} y la moneda base es ${currency}.` }
  const cash = book.positions.filter((p) => p.key.startsWith('CASH@'))
  if (cash.length > 1)
    return {
      problem: `Hay efectivo en varias partidas (${cash.map((p) => p.key).join(', ')}). No se suman ni se convierten.`,
    }
  if (cash[0] && cash[0].key !== 'CASH@' + currency)
    return { problem: `El efectivo está en ${cash[0].key.slice(5)} y la moneda base es ${currency}. No se convierte.` }
  return {
    problem: null,
    cash: cash[0] ? Number(cash[0].units) : 0,
    positions: book.positions
      .filter((p) => !p.key.startsWith('CASH@'))
      .map((p) => ({ key: p.key, units: Number(p.units), assignment: null })),
  }
}

/** What is still missing or does not match the form. The core has the last word. */
export function accountIssues(account: AccountInput, start: string, active: string[]): string[] {
  const issues: string[] = []
  const claimed = (label: string, name: string | null) => {
    if (name !== null && !active.includes(name))
      issues.push(`${label}: la estrategia «${name}» no está activa en el plan.`)
  }

  if (account.as_of !== start)
    issues.push(`La foto es del ${account.as_of || '—'} y el estudio empieza el ${start || '—'}.`)
  if (!(account.cash >= 0)) issues.push('Indica el efectivo de la foto. Puede ser 0.')
  if (account.cash === 0 && !account.positions.length) issues.push('La foto no tiene efectivo ni posiciones.')

  const seen = new Set<string>()
  for (const lot of account.positions) {
    if (!(lot.units > 0)) issues.push(`${lot.key}: indica unidades positivas.`)
    claimed(lot.key, lot.assignment)
    const id = JSON.stringify([lot.key, lot.assignment])
    if (seen.has(id)) issues.push(`${lot.key}: aparece dos veces con la misma atribución.`)
    seen.add(id)
  }

  for (const e of account.events) {
    const label = [eventLabel[e.kind], e.key, e.day].filter(Boolean).join(' · ')
    if (!e.day) issues.push(`${label}: falta la fecha.`)
    else if (e.kind === 'pending' ? e.day < account.as_of : e.day <= account.as_of)
      issues.push(`${label}: la fecha debe ser posterior a la foto.`)
    if (e.kind === 'flow') {
      if (!e.amount) issues.push(`${label}: indica el importe.`)
      continue
    }
    if (!e.key) issues.push(`${label}: elige el activo.`)
    if (!e.units) issues.push(`${label}: indica las unidades.`)
    if (e.kind === 'fill' && !(e.price > 0)) issues.push(`${label}: indica un precio positivo.`)
    if (e.kind === 'fill' && !(e.cost >= 0)) issues.push(`${label}: indica el coste. Puede ser 0.`)
    claimed(label, e.assignment)
  }
  return [...new Set(issues)]
}
