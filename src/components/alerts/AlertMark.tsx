import clsx from 'clsx'
import { Bell, BellRing } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useSymbolAlerts } from '../../lib/api'
import { openAlerts } from '../../lib/symbolNav'

/** Compact bell for a row: always visible when the symbol has alerts (ringing when
 *  one has triggered); otherwise it appears when the row (a `group`) is hovered. */
export function AlertMark({ symbolKey, label, className }: { symbolKey: string; label: string; className?: string }) {
  const { alerts } = useSymbolAlerts(symbolKey)
  const fired = alerts.filter((a) => a.status === 'triggered').length
  const n = alerts.length
  const open = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    openAlerts({ key: symbolKey, label })
  }
  const title = fired
    ? `${fired} ${fired === 1 ? 'alerta alcanzada' : 'alertas alcanzadas'} en ${label}`
    : n
      ? `${n} ${n === 1 ? 'alerta pendiente' : 'alertas pendientes'} en ${label}: ver o añadir`
      : `Añadir una alerta de precio sobre ${label}`
  return (
    <button
      type="button"
      onClick={open}
      title={title}
      className={clsx(
        'inline-flex shrink-0 items-center gap-0.5 rounded px-0.5 text-[10px] font-semibold leading-none',
        fired
          ? 'text-warn hover:bg-warn/10'
          : n
            ? 'text-accent hover:bg-accent-soft'
            : 'text-ink-3 opacity-0 hover:text-ink-2 focus-visible:opacity-100 group-hover:opacity-100',
        className,
      )}
    >
      {fired ? <BellRing size={12} aria-hidden /> : <Bell size={12} aria-hidden />}
      {n > 0 ? <span className="num">{fired || n}</span> : <span className="sr-only">Añadir alerta</span>}
    </button>
  )
}
