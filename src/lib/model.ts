import type { ConfigOverrides, Log, Race, Seed, Shoe, Target, Training, UserState, WeekMeta, Zone } from './types'

export const NO_SHOE = '—'
export const DAYS = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd']
export const WEEK_TYPES = ['', 'TEST', 'ODCIĄŻENIE', 'TAPER', 'ZAWODY']

export function emptyState(): UserState {
  return { schema: 1, updatedAt: new Date(0).toISOString(), logs: {}, planEdits: {}, deleted: [], added: [], config: {} }
}

/** Uzupełnia brakujące pola (np. po imporcie starszego pliku). */
export function normalizeState(raw: unknown): UserState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserState>
  const base = emptyState()
  return {
    schema: 1,
    updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : base.updatedAt,
    logs: s.logs && typeof s.logs === 'object' ? s.logs : {},
    planEdits: s.planEdits && typeof s.planEdits === 'object' ? s.planEdits : {},
    deleted: Array.isArray(s.deleted) ? s.deleted : [],
    added: Array.isArray(s.added) ? s.added : [],
    config: s.config && typeof s.config === 'object' ? s.config : {},
  }
}

export function isPristine(s: UserState): boolean {
  return (
    Object.keys(s.logs).length === 0 &&
    Object.keys(s.planEdits).length === 0 &&
    s.deleted.length === 0 &&
    s.added.length === 0 &&
    Object.keys(s.config).length === 0
  )
}

// ------------------------------------------------------------------ odczyt

export function dayFromDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso + 'T12:00:00')
  return DAYS[(d.getDay() + 6) % 7]
}

export function sortTrainings(list: Training[]): Training[] {
  return [...list].sort((a, b) => {
    const da = a.date ?? '9999', db = b.date ?? '9999'
    if (da !== db) return da < db ? -1 : 1
    return a.order - b.order
  })
}

export function effectiveTrainings(seed: Seed, s: UserState): Training[] {
  const del = new Set(s.deleted)
  const base = seed.trainings.filter((t) => !del.has(t.id)).map((t) => {
    const e = s.planEdits[t.id]
    return e ? { ...t, ...e, id: t.id } : t
  })
  return sortTrainings([...base, ...s.added.map((t) => ({ ...t, custom: true }))])
}

export function effectiveLogs(seed: Seed, s: UserState): Record<string, Log> {
  // wpis użytkownika (nawet pusty {}) zastępuje wpis zaimportowany z Excela
  return { ...seed.seedLogs, ...s.logs }
}

export function effectiveShoes(seed: Seed, s: UserState): Shoe[] {
  return s.config.shoes ?? seed.shoes.pairs
}
export function effectiveZones(seed: Seed, s: UserState): Zone[] {
  return s.config.zones ?? seed.zones.zones
}
export function effectiveTargets(seed: Seed, s: UserState): Target[] {
  return s.config.targets ?? seed.zones.targets
}
export function effectiveRaces(seed: Seed, s: UserState): Race[] {
  return s.config.races ?? seed.races.races
}

/** Tygodnie z Excela + tygodnie, które pojawiły się tylko w edytowanych/dodanych treningach. */
export function effectiveWeeks(seed: Seed, trainings: Training[]): WeekMeta[] {
  const known = new Map(seed.weeks.map((w) => [w.week, w]))
  const extra: WeekMeta[] = []
  for (const t of trainings) {
    if (t.week == null || known.has(t.week) || extra.some((w) => w.week === t.week)) continue
    extra.push({ week: t.week, monday: mondayOf(t.date), phase: t.phase, weekType: t.weekType, block: '', focus: '', notes: '' })
  }
  if (!extra.length) return seed.weeks
  return [...seed.weeks, ...extra].sort((a, b) => a.week - b.week)
}

export function mondayOf(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return toIso(d)
}

export function toIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function todayIso(): string {
  return toIso(new Date())
}

/** Tydzień planu (wg poniedziałków z arkusza Tygodnie), do którego należy data. */
export function weekForDate(weeks: WeekMeta[], iso: string | null): WeekMeta | null {
  if (!iso) return null
  const mon = mondayOf(iso)
  return weeks.find((w) => w.monday === mon) ?? null
}

// ------------------------------------------------------------------ zapis (czyste funkcje -> nowy stan)

const TRAINING_FIELDS: (keyof Training)[] = ['week', 'date', 'day', 'phase', 'weekType', 'type', 'shoe', 'desc', 'intensity', 'kmPlan', 'minutes', 'order']

function diff(orig: Training, next: Training): Partial<Training> {
  const out: Partial<Training> = {}
  for (const k of TRAINING_FIELDS) {
    if (orig[k] !== next[k]) (out as Record<string, unknown>)[k] = next[k]
  }
  return out
}

export function setLog(seed: Seed, s: UserState, id: string, patch: Partial<Log>): UserState {
  const cur = effectiveLogs(seed, s)[id] ?? {}
  const next: Log = { ...cur, ...patch }
  for (const k of Object.keys(next) as (keyof Log)[]) {
    if (next[k] === undefined || next[k] === null || next[k] === '') delete next[k]
  }
  return { ...s, logs: { ...s.logs, [id]: next } }
}

export function updateTraining(seed: Seed, s: UserState, id: string, patch: Partial<Training>): UserState {
  const added = s.added.find((t) => t.id === id)
  if (added) {
    return { ...s, added: s.added.map((t) => (t.id === id ? { ...t, ...patch, id } : t)) }
  }
  const orig = seed.trainings.find((t) => t.id === id)
  if (!orig) return s
  const cur = { ...orig, ...(s.planEdits[id] ?? {}) }
  const d = diff(orig, { ...cur, ...patch, id })
  const planEdits = { ...s.planEdits }
  if (Object.keys(d).length) planEdits[id] = d
  else delete planEdits[id]
  return { ...s, planEdits }
}

let counter = 0
export function newId(): string {
  counter += 1
  return `u${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function addTraining(s: UserState, t: Omit<Training, 'id' | 'custom'>): { state: UserState; id: string } {
  const id = newId()
  return { state: { ...s, added: [...s.added, { ...t, id, custom: true }] }, id }
}

export function duplicateTraining(seed: Seed, s: UserState, id: string): { state: UserState; id: string } | null {
  const t = effectiveTrainings(seed, s).find((x) => x.id === id)
  if (!t) return null
  const { id: _old, custom: _c, ...rest } = t
  void _old
  void _c
  return addTraining(s, { ...rest, order: t.order + 0.5 })
}

export function deleteTraining(s: UserState, id: string): UserState {
  if (s.added.some((t) => t.id === id)) {
    const logs = { ...s.logs }
    delete logs[id]
    return { ...s, added: s.added.filter((t) => t.id !== id), logs }
  }
  if (s.deleted.includes(id)) return s
  return { ...s, deleted: [...s.deleted, id] }
}

export function restoreTraining(s: UserState, id: string): UserState {
  const planEdits = { ...s.planEdits }
  delete planEdits[id]
  return { ...s, planEdits, deleted: s.deleted.filter((x) => x !== id) }
}

export function restorePlan(s: UserState): UserState {
  // usuwa edycje, dodane i usunięte treningi; logi wykonania zostają
  const addedIds = new Set(s.added.map((t) => t.id))
  const logs = Object.fromEntries(Object.entries(s.logs).filter(([k]) => !addedIds.has(k)))
  return { ...s, planEdits: {}, deleted: [], added: [], logs }
}

export function setConfig<K extends keyof ConfigOverrides>(s: UserState, key: K, value: ConfigOverrides[K] | undefined): UserState {
  const config = { ...s.config }
  if (value === undefined) delete config[key]
  else config[key] = value
  return { ...s, config }
}

/** Zmiana nazwy pary butów przepisuje ją we wszystkich treningach (jak w Excelu nazwa to klucz SUMIFS). */
export function renameShoeInTrainings(seed: Seed, s: UserState, oldName: string, newName: string): UserState {
  if (!oldName || oldName === newName) return s
  let next = s
  for (const t of effectiveTrainings(seed, s)) {
    if (t.shoe === oldName) next = updateTraining(seed, next, t.id, { shoe: newName })
  }
  return next
}
