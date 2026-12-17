import { StrategySettings } from '../components/portfolios/Strategies'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, Save } from 'lucide-react'
import { Card, ErrorState, Pill, Skeleton, Warnings } from '../components/ui'
import { Baskets, Positions } from '../components/portfolios/Editors'
import { Results } from '../components/portfolios/Results'
import { newBook, portfolios, type Portfolio, type Saved } from '../lib/portfolios'
import { fmtNum } from '../lib/format'
import './portfolios.css'

function Workspace({
  initial,
  library,
  onLoad,
}: {
  initial?: Saved
  library: Awaited<ReturnType<typeof portfolios.list>>
  onLoad: (saved: Saved) => void
}) {
  const client = useQueryClient()
  const [book, setBook] = useState<Portfolio>(() => initial?.portfolio ?? newBook(true))
  const [saved, setSaved] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [index, setIndex] = useState(0)
  const [ready, setReady] = useState(book)
  const [mode, setMode] = useState<'plans' | 'positions'>('plans')
  const [example, setExample] = useState(!initial)
  const plan = book.plans[index]
  const read = useMutation({
    mutationFn: ({ id, revision }: { id: string; revision?: number }) => portfolios.read(id, revision),
    onSuccess: (data) => onLoad(data),
  })
  const save = useMutation({
    mutationFn: () => portfolios.save(book, saved),
    onSuccess: (data) => {
      setSaved(data)
      setBook(data.portfolio)
      setDirty(false)
      setExample(false)
      void client.invalidateQueries({ queryKey: ['portfolios'] })
    },
  })
  useEffect(() => {
    const timer = setTimeout(() => setReady(book), 250)
    return () => clearTimeout(timer)
  }, [book])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const preview = useQuery({
    queryKey: ['portfolio-preview', ready],
    queryFn: () => portfolios.preview(ready),
    enabled: ready === book,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const data = ready === book ? preview.data : undefined
  const classes = [...new Set(data?.plans.flatMap((p) => p.classes.map((c) => c.key)))]
  const canLeave = () => !dirty || window.confirm('Se perderán los cambios sin guardar. ¿Continuar?')
  const edit = (patch: Partial<Portfolio>) => {
    setBook({ ...book, ...patch })
    setDirty(true)
    save.reset()
  }
  const fresh = (sample: boolean) => {
    if (!canLeave()) return
    setSaved(undefined)
    setBook(newBook(sample))
    setDirty(false)
    setIndex(0)
    setExample(sample)
    setMode('plans')
    save.reset()
    read.reset()
  }
  const metric = (label: string, value: string) => (
    <div className="min-w-0 px-3 py-2">
      <div className="eyebrow">{label}</div>
      <div className="num mt-1 text-lg font-semibold">{value}</div>
    </div>
  )
  const busy = read.isPending || save.isPending
  const latest = library.entries.find((e) => e.id === saved?.id)?.revision
  const historical = saved && latest && saved.revision < latest
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">Carteras</h1>
            <Pill tone={dirty ? 'warn' : 'neutral'}>
              {dirty
                ? 'Cambios sin guardar'
                : saved
                  ? 'Revisión ' + saved.revision
                  : example
                    ? 'Ejemplo editable'
                    : 'Borrador'}
            </Pill>
          </div>
          <p className="mt-1 text-xs text-ink-3">Posiciones reales y asignación por cestas · Cierres guardados</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {library.entries.length > 0 && (
            <select
              className="pf-input max-w-48"
              aria-label="Abrir cartera"
              value={saved?.id ?? ''}
              onChange={(e) => {
                if (canLeave()) read.mutate({ id: e.target.value })
              }}
            >
              <option value="" disabled>
                Abrir cartera
              </option>
              {library.entries.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          )}
          {saved && (
            <select
              className="pf-input"
              value={saved.revision}
              aria-label="Revisión"
              onChange={(e) => {
                if (canLeave()) read.mutate({ id: saved.id, revision: Number(e.target.value) })
              }}
            >
              {Array.from({ length: Math.max(latest ?? 0, saved.revision) }, (_, i) => (
                <option key={i} value={i + 1}>
                  v{i + 1}
                </option>
              ))}
            </select>
          )}
          <button className="pf-button" onClick={() => fresh(false)}>
            <Plus size={14} />
            Nueva
          </button>
          <button className="pf-button" onClick={() => fresh(true)}>
            Ejemplo 80/20
          </button>
          <button
            className="pf-button pf-primary"
            disabled={!!historical || preview.isPending || !!preview.error || (!dirty && !!saved) || ready !== book}
            onClick={() => save.mutate()}
          >
            <Save size={15} />
            {save.isPending ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </header>
      {historical && <Warnings items={['Revisión histórica. Vuelve a la última revisión para guardar cambios.']} />}
      {save.error && <ErrorState error={save.error} />}
      {read.error && <ErrorState error={read.error} />}
      <Card bodyClassName="p-4">
        <div className="grid gap-3 text-xs text-ink-2 sm:grid-cols-2 lg:grid-cols-[2fr_1.2fr_0.7fr_1fr]">
          <label>
            Cartera
            <input
              className="pf-input mt-1 w-full"
              value={book.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
          </label>
          <label>
            Capital objetivo
            <input
              className="pf-input mt-1 w-full"
              type="number"
              step="any"
              min="0"
              value={book.capital}
              onChange={(e) => edit({ capital: e.target.value })}
            />
          </label>
          <label>
            Moneda base
            <select
              className="pf-input mt-1 w-full"
              value={book.currency}
              onChange={(e) => edit({ currency: e.target.value as Portfolio['currency'] })}
            >
              <option>EUR</option>
              <option>USD</option>
            </select>
          </label>
          <label>
            Fecha de valoración
            <input
              className="pf-input mt-1 w-full"
              type="date"
              value={book.as_of}
              onChange={(e) => edit({ as_of: e.target.value })}
            />
          </label>
        </div>
      </Card>
      <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="flex gap-2">
            <button className="pf-button flex-1" aria-pressed={mode === 'plans'} onClick={() => setMode('plans')}>
              Cestas
            </button>
            <button
              className="pf-button flex-1"
              aria-pressed={mode === 'positions'}
              onClick={() => setMode('positions')}
            >
              Posiciones ({book.positions.length})
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Plan seleccionado"
              className="pf-input min-w-0 flex-1"
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
            >
              {book.plans.map((p, j) => (
                <option key={j} value={j}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              className="pf-button"
              disabled={book.plans.length >= 8}
              onClick={() => {
                edit({ plans: [...book.plans, { ...plan, name: 'Variante ' + book.plans.length }] })
                setIndex(book.plans.length)
                setMode('plans')
              }}
            >
              <Copy size={14} />
              Clonar plan
            </button>
          </div>
          {mode === 'plans' ? (
            <>
              <label className="block text-xs text-ink-3">
                Nombre del plan
                <input
                  className="pf-input mt-1 w-full"
                  value={plan.name}
                  onChange={(e) =>
                    edit({ plans: book.plans.map((p, j) => (j === index ? { ...p, name: e.target.value } : p)) })
                  }
                />
              </label>
              <StrategySettings
                plan={plan}
                currency={book.currency}
                change={(next) => edit({ plans: book.plans.map((p, j) => (j === index ? next : p)) })}
                add={(next) => {
                  if (book.plans.length >= 8) {
                    window.alert('Máximo de ocho planes por cartera')
                    return
                  }
                  const copy = book.plans.some((p) => p.name === next.name)
                    ? { ...next, name: 'Importada ' + (book.plans.length + 1) }
                    : next
                  edit({ plans: [...book.plans, copy] })
                  setIndex(book.plans.length)
                }}
              />
              <Baskets
                key={index}
                plan={plan}
                onChange={(next) => edit({ plans: book.plans.map((p, j) => (j === index ? next : p)) })}
              />
              {book.plans.length > 1 && (
                <button
                  className="text-xs text-ink-3 hover:text-down"
                  onClick={() => {
                    if (window.confirm('¿Quitar este plan del borrador?')) {
                      edit({ plans: book.plans.filter((_, j) => j !== index) })
                      setIndex(0)
                    }
                  }}
                >
                  Quitar plan
                </button>
              )}
            </>
          ) : (
            <Positions positions={book.positions} update={(positions) => edit({ positions })} />
          )}
        </div>
        <div className="min-w-0 space-y-3">
          {ready === book && preview.error ? (
            <ErrorState error={preview.error} />
          ) : !data ? (
            <Skeleton className="h-72" />
          ) : (
            <>
              <section className="card grid gap-2 px-1 py-2 sm:grid-cols-3">
                {metric(
                  'Valor actual',
                  data.actual_total
                    ? fmtNum(Number(data.actual_total)) + ' ' + book.currency
                    : book.positions.length
                      ? 'Parcial'
                      : 'Sin foto',
                )}
                {metric('Objetivo', fmtNum(Number(book.capital)) + ' ' + book.currency)}
                {metric('Sin asignar', fmtNum(Number(data.plans[index].reserve_pct)) + ' %')}
              </section>
              {!!book.positions.length && !data.actual_total && (
                <p className="text-xs text-warn">
                  Subtotal valorado {fmtNum(Number(data.priced_total))} {book.currency}
                </p>
              )}
              {data.actual_total && (
                <button className="text-xs text-accent" onClick={() => edit({ capital: data.capital_at_close! })}>
                  Usar el valor actual como capital objetivo
                </button>
              )}
              <Warnings items={data.warnings} />
              {data.plans.length > 1 && (
                <Card title="Comparar planes" subtitle="Pesos objetivo por clase de activo">
                  <div className="overflow-auto">
                    <table className="pf-table">
                      <thead>
                        <tr>
                          <th>Plan</th>
                          {classes.map((name) => (
                            <th key={name}>{name}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {data.plans.map((p, j) => (
                          <tr key={j}>
                            <td>
                              <button className={j === index ? 'text-accent' : ''} onClick={() => setIndex(j)}>
                                {p.name}
                              </button>
                            </td>
                            {classes.map((name) => (
                              <td key={name}>
                                {fmtNum(Number(p.classes.find((c) => c.key === name)?.target_pct ?? 0))} %
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
              <Results book={book} data={data} index={index} />
            </>
          )}
        </div>
      </div>
    </fieldset>
  )
}

export function PortfoliosPage() {
  const library = useQuery({ queryKey: ['portfolios'], queryFn: portfolios.list, staleTime: 0 })
  const [active, setActive] = useState<Saved>()
  const [generation, setGeneration] = useState(0)
  const first = library.data?.entries[0]?.id
  const initial = useQuery({
    queryKey: ['portfolio-first'],
    queryFn: () => (first ? portfolios.read(first) : null),
    enabled: !!library.data,
    staleTime: Infinity,
    gcTime: 0,
  })
  if (library.error) return <ErrorState error={library.error} />
  if (!library.data || initial.isPending) return <Skeleton className="h-96" />
  return (
    <div className="space-y-3">
      <Warnings items={library.data.warnings} />
      {initial.error && <ErrorState error={initial.error} />}
      <Workspace
        key={generation}
        initial={active ?? initial.data ?? undefined}
        library={library.data}
        onLoad={(saved) => {
          setActive(saved)
          setGeneration((n) => n + 1)
        }}
      />
    </div>
  )
}
