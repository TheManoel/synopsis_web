import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../lib/api'
import { DASH, fmtNum, fmtSigned } from '../../lib/format'
import type { SavedPlan } from '../../lib/sharedPlans'
import { wealth, wealthKey, type Goal, type Movement, type Wealth } from '../../lib/wealth'

export type Change = Parameters<typeof wealth.apply>[1]
type Figure = string | number | null | undefined

export const kindLabel: Record<Movement['kind'], string> = {
  deposit: 'Depósito',
  withdraw: 'Retirada',
  income: 'Ingreso',
  transfer: 'Transferencia',
  buy: 'Compra',
  sell: 'Venta',
  opening: 'Posición existente',
}
export const isTrade = (kind: Movement['kind']) => kind === 'buy' || kind === 'sell'
export const hasAsset = (kind: Movement['kind']) => isTrade(kind) || kind === 'opening'

/** Decimals arrive as strings. They are only read to be shown, never to be operated on. */
export const num = (v: Figure): number | null => {
  const n = v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) ? n : null
}
const suffixed = (v: Figure, unit: string) => (num(v) == null ? DASH : fmtNum(num(v)) + ' ' + unit)
export const money = (v: Figure, currency: string) => suffixed(v, currency)
export const signedMoney = (v: Figure, currency: string) => fmtSigned(num(v), 2, ' ' + currency)
export const pct = (v: Figure) => suffixed(v, '%')
export const signedPct = (v: Figure) => fmtSigned(num(v), 2, ' %')
export const points = (v: Figure) => fmtSigned(num(v), 2, ' pp')
export const unitsText = (v: Figure) => num(v)?.toLocaleString('es-ES', { maximumFractionDigits: 8 }) ?? DASH

export const madridToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
export const goalName = (goals: Goal[], id: string | null | undefined) =>
  goals.find((g) => g.id === id)?.name ?? id ?? DASH

export const uniquePlans = (plans: SavedPlan[]) => [...new Map(plans.map((p) => [p.id, p])).values()]
/** Saved plans can share a name, so the start of the id tells them apart. `undefined` while they load. */
export function planLabel(plans: SavedPlan[] | undefined, id: string): string {
  const name = plans ? (plans.find((p) => p.id === id)?.plan.name ?? 'Plan no disponible') : 'Cargando plan'
  return name + ' · ' + id.slice(0, 8)
}

export function changeProblem(error: Error): string {
  if (error instanceof ApiError && error.status === 409)
    return 'El patrimonio cambió mientras editabas. Revisa los datos recargados y vuelve a confirmar para guardar los cambios.'
  return 'No se ha guardado. ' + error.message
}

/**
 * Saves against the revision seen when the form was opened, so a change made in another window is
 * never overwritten unnoticed. After a conflict it reloads and the next attempt uses the new revision.
 */
export function useWealthChange(book: Wealth, onDone: (next: Wealth) => void) {
  const cache = useQueryClient()
  const [revision, setRevision] = useState(book.revision)
  return useMutation({
    mutationFn: (change: Change) => wealth.apply(revision, change),
    onSuccess: async (next) => {
      await cache.cancelQueries({ queryKey: wealthKey })
      cache.setQueryData(wealthKey, next)
      setRevision(next.revision)
      onDone(next)
    },
    onError: async (error) => {
      if (!(error instanceof ApiError) || error.status !== 409) return
      const fresh = await cache
        .fetchQuery({ queryKey: wealthKey, queryFn: wealth.read, staleTime: 0 })
        .catch(() => null) // the dashboard shows the failed read
      if (fresh) setRevision(fresh.revision)
    },
  })
}
