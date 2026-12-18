import { useState } from 'react'
import { DASH, fmtDate, fmtFullDateTime } from '../../lib/format'
import type { Wealth } from '../../lib/wealth'
import { Card, Warnings } from '../ui'
import {
  changeProblem,
  goalName,
  hasAsset,
  isTrade,
  kindLabel,
  money,
  unitsText,
  useWealthChange,
} from './WealthShared'

type Entry = Wealth['movements'][number]

function describe(m: Entry, book: Wealth): string {
  const what = hasAsset(m.kind) ? unitsText(m.units) + ' ' + (m.key ?? '') : money(m.amount, book.settings.currency)
  return [kindLabel[m.kind], what, fmtDate(m.day), goalName(book.goals, m.goal)].join(' · ')
}

function Reversal({
  book,
  entry,
  onDone,
  onCancel,
}: {
  book: Wealth
  entry: Entry
  onDone: () => void
  onCancel: () => void
}) {
  const save = useWealthChange(book, onDone)
  return (
    <div
      role="group"
      aria-label="Confirmar anulación"
      className="mb-3 space-y-2 rounded-xl border border-line bg-surface-2 p-3 text-xs"
    >
      <p className="font-medium text-ink">¿Anular este movimiento?</p>
      <p className="text-ink-2">{describe(entry, book)}</p>
      <p className="text-ink-3">
        Dejará de contar en el patrimonio y se volverán a valorar las cifras. La revisión anterior queda guardada.
      </p>
      {entry.savings_day && (
        <p className="text-ink">
          Se anulará el reparto completo del ahorro del {fmtDate(entry.savings_day)} en todas las subcarteras.
        </p>
      )}
      {save.error && (
        <div role="alert">
          <Warnings items={[changeProblem(save.error)]} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="pf-button pf-primary"
          disabled={save.isPending}
          onClick={() => save.mutate({ reverse: entry.id })}
        >
          {save.isPending ? 'Anulando…' : 'Confirmar anulación'}
        </button>
        <button type="button" className="pf-button" autoFocus disabled={save.isPending} onClick={onCancel}>
          Conservar
        </button>
      </div>
    </div>
  )
}

export function Journal({
  book,
  goalId,
  locked,
  onReversed,
}: {
  book: Wealth
  goalId: string | null
  /** A form is open: reversing now would make its revision stale. */
  locked: boolean
  onReversed: () => void
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const { currency } = book.settings
  const rows = book.movements
    .filter((m) => !goalId || m.goal === goalId || m.destination === goalId)
    .sort((a, b) => b.day.localeCompare(a.day) || b.recorded_at.localeCompare(a.recorded_at))
  const entry = locked ? undefined : rows.find((m) => m.id === picked)

  return (
    <Card title="Diario de movimientos" subtitle="Movimientos vigentes, del más reciente al más antiguo.">
      {entry && (
        <Reversal
          key={entry.id}
          book={book}
          entry={entry}
          onCancel={() => setPicked(null)}
          onDone={() => {
            setPicked(null)
            onReversed()
          }}
        />
      )}
      {rows.length ? (
        <div className="scroll-thin max-h-[480px] overflow-auto">
          <table className="pf-table">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Tipo</th>
                <th scope="col">Subcartera</th>
                <th scope="col">Activo</th>
                <th scope="col">Unidades</th>
                <th scope="col">Precio</th>
                <th scope="col">Comisión</th>
                <th scope="col">Importe</th>
                <th scope="col">Registrado</th>
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id}>
                  <td>{fmtDate(m.day)}</td>
                  <td>{m.savings_day ? 'Ahorro mensual' : kindLabel[m.kind]}</td>
                  <td>
                    {goalName(book.goals, m.goal)}
                    {m.kind === 'transfer' && ' → ' + goalName(book.goals, m.destination)}
                  </td>
                  <td>{hasAsset(m.kind) ? m.key : DASH}</td>
                  <td>{hasAsset(m.kind) ? unitsText(m.units) : DASH}</td>
                  <td>{isTrade(m.kind) ? money(m.price, currency) : DASH}</td>
                  <td>{isTrade(m.kind) ? money(m.fee, currency) : DASH}</td>
                  <td>{hasAsset(m.kind) ? DASH : money(m.amount, currency)}</td>
                  <td>{fmtFullDateTime(m.recorded_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="text-ink-3 hover:text-down disabled:opacity-50"
                      disabled={locked}
                      aria-label={'Anular ' + describe(m, book)}
                      onClick={() => setPicked(m.id)}
                    >
                      Anular
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-ink-3">
          {goalId ? 'Esta subcartera no tiene movimientos.' : 'Todavía no hay movimientos.'}
        </p>
      )}
    </Card>
  )
}
