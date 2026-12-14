/** Route of a symbol's analysis (keys carry `^`, `=` and `@`). */
export const symbolPath = (key: string) => `/simbolos/${encodeURIComponent(key)}`

/** Opens the ⌘K symbol palette from anywhere (a button, a link). */
export const openSymbolSearch = () => window.dispatchEvent(new Event('synopsis:search'))

/** Who the notes panel is about: the key, and the label the caller shows for it. */
export type NotesTarget = { key: string; label?: string }

/** Opens the notes of a symbol from anywhere it is shown. */
export const openNotes = (target: NotesTarget) => window.dispatchEvent(new CustomEvent<NotesTarget>('synopsis:notes', { detail: target }))

/** Opens the price alerts of a symbol (same target shape as the notes). */
export const openAlerts = (target: NotesTarget) => window.dispatchEvent(new CustomEvent<NotesTarget>('synopsis:alerts', { detail: target }))

/** Keys that have an analysis page (`ratio:`/`spread:` are studies of the catalogue). */
export const hasSymbolPage = (key: string) => !key.startsWith('ratio:') && !key.startsWith('spread:')
