import { StrategyPicker } from './Strategies'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Copy, Plus, Trash2 } from 'lucide-react'
import { portfolios, type Basket, type Plan, type Position } from '../../lib/portfolios'
import { Card, Warnings } from '../ui'
import { SymbolSearch } from '../symbols/SymbolSearch'

function Remove({ label, remove }: { label: string; remove: () => void }) {
  return (
    <button className="p-1 text-ink-3 hover:text-down" title={label} aria-label={label} onClick={remove}>
      <Trash2 size={15} />
    </button>
  )
}

function AddInstrument({ add }: { add: (key: string) => void }) {
  return (
    <div className="mt-2 space-y-2">
      <SymbolSearch placeholder="Añadir instrumento…" onPick={(hit) => add(hit.key)} />
      <div className="flex flex-wrap gap-3 text-xs text-accent">
        {['EUR', 'USD'].map((c) => (
          <button key={c} onClick={() => add('CASH@' + c)}>
            + Efectivo {c}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Baskets({ plan, onChange }: { plan: Plan; onChange: (p: Plan) => void }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const change = (i: number, patch: Partial<Basket>) =>
    onChange({ ...plan, baskets: plan.baskets.map((b, j) => (i === j ? { ...b, ...patch } : b)) })
  const append = (basket: Basket) => {
    setExpanded(plan.baskets.length)
    onChange({ ...plan, baskets: [...plan.baskets, basket] })
  }
  return (
    <div className="space-y-3">
      {plan.baskets.map((basket, i) => (
        <Card key={i} bodyClassName="p-3.5">
          <div className="flex items-center gap-2">
            <input
              aria-label={'Activar ' + basket.name}
              type="checkbox"
              className="size-4 accent-accent"
              checked={basket.active}
              onChange={(e) => change(i, { active: e.target.checked })}
            />
            <input
              className="pf-input min-w-0 flex-1 font-medium"
              aria-label="Nombre de cesta"
              value={basket.name}
              onChange={(e) => change(i, { name: e.target.value })}
            />
            <label className="flex items-center gap-1 text-xs text-ink-2">
              <input
                className="pf-input w-17 text-right"
                type="number"
                min="0"
                max="100"
                step="any"
                aria-label={'Peso de ' + basket.name}
                value={basket.weight_pct}
                onChange={(e) => change(i, { weight_pct: e.target.value })}
              />{' '}
              %
            </label>
            <button
              title="Duplicar cesta"
              aria-label="Duplicar cesta"
              className="text-ink-3 hover:text-accent"
              onClick={() => append({ ...basket, name: basket.name + ' copia', active: false })}
            >
              <Copy size={14} />
            </button>
            <Remove
              label={'Quitar ' + basket.name}
              remove={() => onChange({ ...plan, baskets: plan.baskets.filter((_, j) => i !== j) })}
            />
          </div>
          <details
            className="mt-3"
            open={expanded === i}
            onToggle={(e) => {
              if (e.currentTarget.open) setExpanded(i)
              else setExpanded((id) => (id === i ? null : id))
            }}
          >
            <summary className="cursor-pointer text-xs text-ink-2">
              {basket.active ? 'Activa' : 'Inactiva'} · {basket.strategy?.label ?? 'Fija'} ·{' '}
              {basket.targets.map((t) => t.key.split('@')[0]).join(' · ') || 'Añade instrumentos'} · Editar
            </summary>
            <label className="mt-3 block text-xs text-ink-2">
              Tesis que se quiere contrastar
              <textarea
                maxLength={500}
                className="pf-input mt-1 w-full"
                rows={3}
                value={basket.thesis}
                onChange={(e) => change(i, { thesis: e.target.value })}
              />
            </label>
            <StrategyPicker value={basket.strategy} change={(strategy) => change(i, { strategy })} />
            <div className="my-2 text-xs text-ink-3">Pesos dentro de la cesta · total requerido 100 %</div>
            {basket.targets.map((t, j) => (
              <div key={j} className="my-1 flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate">{t.key}</span>
                <input
                  className="pf-input w-22 text-right"
                  aria-label={'Peso interno ' + t.key}
                  type="number"
                  step="any"
                  value={t.weight_pct}
                  onChange={(e) =>
                    change(i, {
                      targets: basket.targets.map((item, k) =>
                        k === j ? { ...item, weight_pct: e.target.value } : item,
                      ),
                    })
                  }
                />{' '}
                %
                <Remove
                  label={'Quitar ' + t.key}
                  remove={() => change(i, { targets: basket.targets.filter((_, k) => k !== j) })}
                />
              </div>
            ))}
            <AddInstrument
              add={(key) =>
                change(i, {
                  targets: [...basket.targets, { key, weight_pct: basket.targets.length ? '0' : '100' }],
                })
              }
            />
          </details>
        </Card>
      ))}
      <button
        className="pf-button w-full"
        onClick={() =>
          append({
            name: 'Cesta ' + (plan.baskets.length + 1),
            weight_pct: '10',
            active: false,
            thesis: '',
            targets: [],
          })
        }
      >
        <Plus size={15} /> Añadir cesta
      </button>
      <p className="text-xs leading-relaxed text-ink-3">
        Las cestas inactivas conservan sus pesos. El presupuesto libre queda en efectivo en la moneda base.
      </p>
    </div>
  )
}

export function Positions({ positions, update }: { positions: Position[]; update: (p: Position[]) => void }) {
  const [csv, setCsv] = useState('')
  const parse = useMutation({ mutationFn: portfolios.parse })
  return (
    <Card title="Posiciones al corte" subtitle="Unidades y saldos reales. Cambiar el plan no modifica esta foto.">
      {positions.map((p, i) => (
        <div key={i} className="mb-2 flex items-center gap-2 text-xs">
          <span className="min-w-0 flex-1 truncate">{p.key}</span>
          <input
            className="pf-input w-32 text-right"
            aria-label={'Unidades ' + p.key}
            type="number"
            min="0"
            step="any"
            value={p.units}
            onChange={(e) => update(positions.map((v, j) => (j === i ? { ...p, units: e.target.value } : v)))}
          />
          <Remove label={'Quitar ' + p.key} remove={() => update(positions.filter((_, j) => j !== i))} />
        </div>
      ))}
      <AddInstrument add={(key) => update([...positions, { key, units: '1' }])} />
      <details className="mt-4 border-t border-line pt-3 text-xs">
        <summary className="cursor-pointer text-ink-2">Importar CSV</summary>
        <p className="my-2 text-ink-3">
          Una línea por símbolo, con punto decimal. Revisa antes de reemplazar la foto.
        </p>
        <input
          className="w-full"
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file) {
              setCsv(await file.text())
              parse.reset()
            }
          }}
        />
        <textarea
          className="pf-input my-2 w-full"
          rows={4}
          value={csv}
          placeholder={'key,units\nSPY@XASE,12.5\nCASH@EUR,3000'}
          onChange={(e) => {
            setCsv(e.target.value)
            parse.reset()
          }}
        />
        <button className="pf-button" disabled={!csv || parse.isPending} onClick={() => parse.mutate(csv)}>
          Revisar CSV
        </button>
        {parse.error && <Warnings items={[parse.error.message]} />}
        {parse.data && parse.variables === csv && (
          <div className="mt-3 space-y-2">
            <div className="max-h-44 overflow-y-auto">
              {parse.data.map((p) => (
                <div key={p.key}>
                  {p.key} · {p.units}
                </div>
              ))}
            </div>
            <button
              className="pf-button"
              onClick={() => {
                update(parse.data)
                parse.reset()
                setCsv('')
              }}
            >
              Reemplazar foto con {parse.data.length} posiciones
            </button>
          </div>
        )}
      </details>
    </Card>
  )
}
