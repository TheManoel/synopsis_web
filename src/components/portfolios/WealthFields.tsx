import { useEffect, useRef, type ReactNode } from 'react'
import { SymbolSearch } from '../symbols/SymbolSearch'
import { Card, Warnings } from '../ui'

export function Field({
  label,
  hint,
  className = '',
  children,
}: {
  label: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={'block min-w-0 ' + className}>
      {label}
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-ink-3">{hint}</span>}
    </label>
  )
}

/** The text of the box is kept as typed: the decimal travels as a string. */
export function DecimalField({
  label,
  value,
  onChange,
  hint,
  required,
  max,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  required?: boolean
  max?: number
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        className="pf-input mt-1 w-full text-right"
        type="number"
        inputMode="decimal"
        min="0"
        max={max}
        step="any"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  )
}

export function InstrumentField({
  label,
  value,
  onChange,
  required,
}: {
  label: string
  value: string
  onChange: (key: string) => void
  required?: boolean
}) {
  return (
    <div className="grid min-w-0 items-end gap-2 sm:col-span-2 sm:grid-cols-2">
      <Field label={label}>
        <input
          className="pf-input mt-1 w-full"
          placeholder="TICKER@MIC"
          autoCapitalize="characters"
          spellCheck={false}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      <SymbolSearch placeholder="Buscar y rellenar…" onPick={(hit) => onChange(hit.key)} />
    </div>
  )
}

export function FormCard({
  title,
  subtitle,
  submit,
  pending,
  problem,
  onSubmit,
  onCancel,
  children,
}: {
  title: string
  subtitle?: string
  submit: string
  pending: boolean
  problem: string | null
  onSubmit: () => void
  onCancel: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div ref={box} tabIndex={-1} role="region" aria-label={title} className="outline-none">
      <Card title={title} subtitle={subtitle}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSubmit()
          }}
        >
          <fieldset disabled={pending} className="min-w-0 space-y-4 text-xs text-ink-2">
            <div className="grid min-w-0 items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
            {problem && (
              <div role="alert">
                <Warnings items={[problem]} />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="pf-button pf-primary">
                {pending ? 'Guardando…' : submit}
              </button>
              <button type="button" className="pf-button" onClick={onCancel}>
                Cancelar
              </button>
            </div>
          </fieldset>
        </form>
      </Card>
    </div>
  )
}
