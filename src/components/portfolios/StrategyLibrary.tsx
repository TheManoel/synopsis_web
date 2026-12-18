import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { sharedLibraryKey, sharedPlans, rulesLabel, targetsLabel, type Version } from '../../lib/sharedPlans'
import { Card, ErrorState, Skeleton, Warnings } from '../ui'
import '../../pages/portfolios.css'

export function StrategyLibrary({
  add,
  copy,
  assigned = [],
}: {
  add?: (v: Version) => void
  copy?: (v: Version) => void
  assigned?: string[]
}) {
  const library = useQuery({ queryKey: sharedLibraryKey, queryFn: sharedPlans.library, staleTime: 0 })
  return (
    <Card
      title="Biblioteca de estrategias"
      subtitle="Las mismas versiones están disponibles en Strategy Lab y en Portfolio."
    >
      {library.error && <ErrorState error={library.error} />}
      {library.isPending && <Skeleton className="h-20" />}
      {library.data && <Warnings items={library.data.warnings} />}
      <div className="scroll-thin max-h-80 overflow-y-auto">
        {library.data?.strategies.map((v) => {
          const s = v.strategy
          const used = assigned.includes(s.name.trim().toLowerCase())
          return (
            <div
              key={v.id}
              className="flex flex-wrap items-center gap-2 border-t border-line py-3 text-xs first:border-t-0"
            >
              <div className="min-w-40 flex-1">
                <p className="font-medium text-ink">
                  {s.name} <span className="text-ink-3 font-normal">· {v.id.slice(0, 8)}</span>
                </p>
                <p className="mt-1 break-words text-ink-2">
                  {rulesLabel(s)} · {targetsLabel(s)}
                </p>
                {s.thesis && <p className="mt-1 text-ink-3">{s.thesis}</p>}
              </div>
              {copy && (
                <button type="button" className="pf-button" onClick={() => copy(v)}>
                  Duplicar
                </button>
              )}
              {add ? (
                <button
                  type="button"
                  className="pf-button"
                  disabled={used}
                  title={
                    used
                      ? 'Ya hay una estrategia con ese nombre. Edítala o crea una copia con otro nombre.'
                      : undefined
                  }
                  onClick={() => add(v)}
                >
                  {used ? 'Nombre en uso' : 'Añadir'}
                </button>
              ) : (
                <Link className="pf-button" to="/portfolio" state={{ version: v }}>
                  Probar en Portfolio →
                </Link>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
