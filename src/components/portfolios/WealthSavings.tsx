import { useState } from 'react'
import { fmtDate } from '../../lib/format'
import type { Wealth } from '../../lib/wealth'
import { Card, Warnings } from '../ui'
import { Field, DecimalField, FormCard } from './WealthFields'
import { changeProblem, madridToday, money, goalName, pct, useWealthChange } from './WealthShared'

export function SavingsForm({
  book,
  initialGoal,
  onDone,
  onCancel,
}: {
  book: Wealth
  initialGoal: string
  onDone: () => void
  onCancel: () => void
}) {
  const rule = book.savings
  const [start, setStart] = useState(rule?.start ?? madridToday())
  const [mode, setMode] = useState(rule?.fixed ? 'fixed' : 'salary')
  const [fixed, setFixed] = useState(rule?.fixed ?? '')
  const [salary, setSalary] = useState(rule?.salary ?? '')
  const [rate, setRate] = useState(rule?.rate_pct ?? '')
  const [weights, setWeights] = useState<Record<string, string>>(rule?.weights ?? { [initialGoal]: '100' })
  const [active, setActive] = useState(rule?.active ?? true)
  const save = useWealthChange(book, onDone)
  const unit = book.settings.currency
  function submit() {
    save.mutate({
      savings: {
        start,
        active,
        weights: Object.fromEntries(Object.entries(weights).filter(([, v]) => v !== '')),
        fixed: mode === 'fixed' ? fixed : null,
        salary: mode === 'salary' ? salary : null,
        rate_pct: mode === 'salary' ? rate : null,
      },
    })
  }
  return (
    <FormCard
      title="Ahorro mensual"
      subtitle="Cada mes confirmarás la entrada de dinero antes de sumarla al patrimonio. El ahorro queda en efectivo hasta que registres una compra."
      submit="Guardar ahorro"
      pending={save.isPending}
      problem={save.error && changeProblem(save.error)}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <Field label="Modalidad">
        <select className="pf-input mt-1 w-full" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="salary">Porcentaje de la nómina</option>
          <option value="fixed">Importe fijo</option>
        </select>
      </Field>
      {mode === 'salary' ? (
        <>
          <DecimalField label={'Salario neto mensual (' + unit + ')'} value={salary} onChange={setSalary} required />
          <DecimalField label="Ahorro del salario (%)" value={rate} onChange={setRate} max={100} required />
        </>
      ) : (
        <DecimalField label={'Ahorro mensual (' + unit + ')'} value={fixed} onChange={setFixed} required />
      )}
      <Field label="Primera aportación" hint="Si falta ese día en un mes, se usa el último.">
        <input
          type="date"
          className="pf-input mt-1 w-full"
          required
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </Field>
      <p className="col-span-full">
        Distribuye el 100 % del ahorro entre los objetivos. Deja en blanco los que no reciben dinero.
      </p>
      {book.goals.map((g) => (
        <DecimalField
          key={g.id}
          label={g.name + ' (%)'}
          value={weights[g.id] ?? ''}
          onChange={(v) => setWeights((w) => ({ ...w, [g.id]: v }))}
          max={100}
        />
      ))}
      <label className="col-span-full flex items-center gap-2">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Calendario activo
      </label>
      <p className="col-span-full text-ink-3">
        La configuración se guarda en el directorio local del patrimonio, sin cifrar. Puedes elegir un importe fijo para
        evitar guardar tu salario.
        {rule &&
          ' Los cambios afectan a las mensualidades pendientes y futuras. Al reactivar, revisa la fecha de inicio. Las ya registradas se conservan.'}
      </p>
    </FormCard>
  )
}

export function SavingsSummary({
  book,
  locked,
  onEdit,
  onDone,
}: {
  book: Wealth
  locked: boolean
  onEdit: () => void
  onDone: () => void
}) {
  const save = useWealthChange(book, onDone)
  const [skip, setSkip] = useState(false)
  const { savings: rule, schedule: s } = book
  if (!s || !rule) return null
  const unit = book.settings.currency
  const day = s.next_day
  return (
    <Card
      title="Ahorro mensual"
      subtitle={rule.fixed ? 'Importe fijo' : pct(rule.rate_pct) + ' del salario neto'}
      actions={
        <button className="pf-button" type="button" disabled={locked || save.isPending} onClick={onEdit}>
          Editar ahorro
        </button>
      }
    >
      <fieldset disabled={locked || save.isPending} className="min-w-0 space-y-3 text-xs">
        <div className="flex flex-wrap gap-4 text-ink-2">
          <b className="text-ink">{money(s.monthly, unit)} al mes</b>
          <span>{money(s.annual, unit)} en 12 aportaciones</span>
          <span>Confirmado hasta hoy · {money(s.confirmed, unit)}</span>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {Object.entries(s.split).map(([id, v]) => (
            <span key={id}>
              {goalName(book.goals, id)} · {money(v, unit)}
            </span>
          ))}
        </div>
        {!day ? (
          <p>Calendario en pausa</p>
        ) : !s.pending ? (
          <p>Próxima aportación el {fmtDate(day)}</p>
        ) : (
          <>
            <p>
              Mensualidades pendientes · {s.pending}. Confirma la del {fmtDate(day)} solo si ya recibiste el dinero. Si
              lo anotaste como depósito, omite ese mes.
            </p>
            <div className="flex flex-wrap gap-2">
              {skip ? (
                <>
                  <button type="button" className="pf-button" onClick={() => save.mutate({ skip_savings: day })}>
                    Confirmar omisión del {fmtDate(day)}
                  </button>
                  <button type="button" className="pf-button" onClick={() => setSkip(false)}>
                    Cancelar
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="pf-button pf-primary"
                    onClick={() => save.mutate({ confirm_savings: day })}
                  >
                    Confirmar aportación de {money(s.monthly, unit)}
                  </button>
                  <button type="button" className="pf-button" onClick={() => setSkip(true)}>
                    Omitir este mes
                  </button>
                </>
              )}
            </div>
          </>
        )}
        {save.error && <Warnings items={[changeProblem(save.error)]} />}
      </fieldset>
    </Card>
  )
}
