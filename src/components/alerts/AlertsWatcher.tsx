import { BellRing, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAlerts } from '../../lib/api'
import { fmtDate } from '../../lib/format'
import { openAlerts, symbolPath } from '../../lib/symbolNav'
import type { PriceAlert } from '../../lib/types'

const NOTIFIED_KEY = 'synopsis.alerts.notified'
const DISMISSED_KEY = 'synopsis.alerts.dismissed'

/** One trigger of an alert: rearmed and reached again, it is a new one. */
const stamp = (a: PriceAlert) => `${a.id}@${a.triggered_on}`

function loadSet(key: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function saveSet(key: string, ids: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...ids]))
  } catch {
    /* no storage */
  }
}

const text = (a: PriceAlert) =>
  `${a.ticker} ${a.direction === 'up' ? 'ha subido a' : 'ha bajado a'} ${a.level_label} (${fmtDate(a.triggered_on)})`

/** Watches the alerts (polled from the core, also with the tab in the background) and
 *  tells when one is reached: a browser notification once per trigger when allowed,
 *  and a notice in the app that stays until dismissed. Mounted once, in the shell. */
export function AlertsWatcher() {
  const { data } = useAlerts()
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadSet(DISMISSED_KEY))
  const fired = (data?.alerts ?? []).filter((a) => a.status === 'triggered')
  const toasts = fired.filter((a) => !dismissed.has(stamp(a)))

  // Browser notifications: a side effect only (no React state).
  useEffect(() => {
    if (!data) return
    const notified = loadSet(NOTIFIED_KEY)
    const reached = data.alerts.filter((a) => a.status === 'triggered')
    const fresh = reached.filter((a) => !notified.has(stamp(a)))
    saveSet(NOTIFIED_KEY, new Set(reached.map(stamp))) // forget alerts deleted or rearmed
    if (!fresh.length || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    for (const a of fresh) {
      const n = new Notification(`Alerta de precio · ${a.ticker}`, { body: text(a), tag: stamp(a) })
      n.onclick = () => {
        window.focus()
        openAlerts({ key: a.key, label: a.ticker })
      }
    }
  }, [data])

  if (!toasts.length) return null
  const dismiss = (a: PriceAlert) => {
    // Keep only stamps of alerts still reached: the set does not grow forever.
    const next = new Set([...dismissed, stamp(a)].filter((s) => fired.some((f) => stamp(f) === s)))
    setDismissed(next)
    saveSet(DISMISSED_KEY, next)
  }
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[320px] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((a) => (
        <div key={a.id} className="flex items-start gap-2.5 rounded-xl border border-warn/50 bg-surface px-3.5 py-3 shadow-[var(--shadow)]">
          <BellRing size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden />
          <div className="min-w-0 flex-1 text-[12px] leading-snug text-ink">
            <div className="font-semibold">Alerta de precio</div>
            <div className="text-ink-2">{text(a)}</div>
            <div className="mt-1 flex gap-3 text-[11px]">
              <Link to={symbolPath(a.key)} onClick={() => dismiss(a)} className="font-medium text-accent hover:underline">
                Ver análisis
              </Link>
              <button
                onClick={() => {
                  dismiss(a)
                  openAlerts({ key: a.key, label: a.ticker })
                }}
                className="font-medium text-accent hover:underline"
              >
                Ver alertas
              </button>
            </div>
          </div>
          <button onClick={() => dismiss(a)} className="rounded p-0.5 text-ink-3 hover:text-ink" aria-label="Cerrar aviso">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
