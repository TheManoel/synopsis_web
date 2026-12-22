import clsx from 'clsx'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function StudyDialog({ title, close, children, floating = false, eyebrow = 'Estudio rápido' }: { title: string; close: () => void; children: ReactNode; floating?: boolean; eyebrow?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  // Open before child charts measure the viewport in their passive effects.
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return <dialog ref={ref} aria-label={eyebrow} onCancel={close}
    onClick={e => {
      if (e.target !== e.currentTarget) return
      const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect()
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) close()
    }}
    className={clsx('fixed max-w-full overflow-y-auto overscroll-contain border-line-strong bg-surface text-xs text-ink backdrop:bg-canvas/60',
      floating ? 'inset-0 m-auto h-[95dvh] max-h-[95dvh] w-[96vw] rounded-2xl border shadow-2xl' :
        'inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-[690px] border-l')}>
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
      <div><div className="eyebrow">{eyebrow}</div><h2 className="mt-1 text-lg font-semibold">{title}</h2></div>
      <button className="rounded-lg p-2 hover:bg-surface-3" aria-label="Cerrar estudio" onClick={close}><X size={18}/></button>
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      {children}
    </div>
  </dialog>
}

/** Shared navigation. The study owns the order, labels and selected episode. */
export function EpisodePicker({ value, options, onChange }: {
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  const index = options.findIndex(item => item.value === value)
  const button = 'rounded-lg border border-line-strong p-2 hover:bg-surface-3 disabled:opacity-30'
  if (!options.length) return <span className="text-ink-2">Sin episodios</span>
  return <div className="flex min-w-0 max-w-full items-center gap-1">
    <button type="button" className={button} aria-label="Episodio anterior" disabled={index <= 0}
      onClick={() => onChange(options[index - 1].value)}><ChevronLeft size={14}/></button>
    <select aria-label="Episodio" className="h-8 min-w-0 max-w-full rounded-lg border border-line-strong bg-surface-2 px-2 text-xs text-ink"
      value={value} onChange={e => onChange(e.target.value)}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    <button type="button" className={button} aria-label="Episodio siguiente" disabled={index < 0 || index >= options.length - 1}
      onClick={() => onChange(options[index + 1].value)}><ChevronRight size={14}/></button>
  </div>
}
