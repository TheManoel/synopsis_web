import { Power } from 'lucide-react'
import { useAdminStartup, useStartAll } from '../../lib/api'
import { fmtAgo, fmtDuration } from '../../lib/format'
import type { AdminLevel, AdminStartup, StartupStepState } from '../../lib/types'
import { Card, ErrorState } from '../ui'
import { ActionButton, LevelDot } from './common'

const STEP: Record<StartupStepState, { level: AdminLevel; label: string }> = {
  pending: { level: 'idle', label: 'Pendiente' },
  running: { level: 'running', label: 'En curso' },
  done: { level: 'ok', label: 'Hecho' },
  skipped: { level: 'idle', label: 'No hacía falta' },
  warn: { level: 'warn', label: 'Hecho, con avisos' },
  failed: { level: 'down', label: 'Falló' },
}
const RUN: Record<AdminStartup['state'], { level: AdminLevel; text: string }> = {
  running: { level: 'running', text: 'Arrancando…' },
  done: { level: 'ok', text: 'Todo en marcha' },
  warn: { level: 'warn', text: 'En marcha, con avisos' },
  failed: { level: 'down', text: 'El arranque no se completó' },
}

/** «Arrancar todo»: BD → Airflow → capturas de GitHub → carga diaria. Lo decide el core
 * (cada paso comprueba antes de actuar); aquí solo se lanza y se sigue el progreso. */
export function StartupCard({ onPipeline }: { onPipeline: (dag: string) => void }) {
  const q = useAdminStartup()
  const start = useStartAll()
  const run = q.data
  const running = run?.state === 'running'

  return (
    <Card
      title="Arrancar todo"
      subtitle="Base de datos, Airflow, las capturas de la madrugada de GitHub y la carga diaria si falta. Lo que ya está en marcha se deja como está: se puede pulsar sin miedo."
      actions={
        <ActionButton tone="accent" busy={start.isPending || running} onClick={() => start.mutate()}>
          {!(start.isPending || running) && <Power size={12} aria-hidden />}
          {running ? 'Arrancando…' : 'Arrancar todo'}
        </ActionButton>
      }
    >
      {(start.error || q.error) && <ErrorState error={(start.error ?? q.error)!} />}
      {run && (
        <div className="space-y-2">
          <div className="text-[11px] text-ink-3">
            <LevelDot level={RUN[run.state].level} text={RUN[run.state].text} /> · empezó {fmtAgo(run.started_at)}
            {run.ended_at && ` · ${fmtDuration((Date.parse(run.ended_at) - Date.parse(run.started_at)) / 1000)}`}
          </div>
          <ol className="divide-y divide-line rounded-lg border border-line">
            {run.steps.map((s) => (
              <li key={s.code} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-3 py-2">
                <div className="w-[170px] text-[13px] font-medium text-ink">{s.label}</div>
                <div className="w-[150px]">
                  <LevelDot level={STEP[s.state].level} text={STEP[s.state].label} />
                  {s.duration_s != null && <span className="num text-[11px] text-ink-3"> · {fmtDuration(s.duration_s)}</span>}
                </div>
                <div className="min-w-[260px] flex-1 space-y-0.5 text-xs text-ink-2">
                  {s.detail.split(' | ').map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                  {s.code === 'pipeline' && (s.state === 'done' || s.state === 'warn') && (
                    <button type="button" className="text-[11px] text-accent hover:underline" onClick={() => onPipeline('eod_daily')}>
                      Seguir la carga en Cargas
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  )
}
