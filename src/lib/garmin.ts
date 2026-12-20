/**
 * Wpisuje dane z Garmin Connect (scripts/garmin_fetch.py) do stanu planu.
 * Zasada: Garmin tylko UZUPEŁNIA puste pola – nic, co wpisałeś ręcznie, nie jest nadpisywane.
 * Bez importów z przeglądarki – używane przez scripts/garmin_apply.mts (Node) i testy.
 */
import type { Seed, UserState } from './types'
import { effectiveLogs, effectiveTrainings, setDaily, setLog } from './model'

export const GARMIN_FILE = 'polmaraton-garmin.json'
/** Treningi, do których przypisujemy bieg z zegarka (max 1 dziennie w planie). */
export const RUN_TYPES = new Set(['Bieg spokojny', 'Bieg jakość', 'Bieg długi', 'Dom (bieg)', 'Test', 'Zawody'])

export interface GarminActivity {
  id: string
  date: string
  start?: string | null
  type: string
  name?: string | null
  km: number
  timeSec: number
  hr: number | null
}

export interface GarminData {
  skip?: boolean
  today: string
  daily: Record<string, { rhr: number | null; hrv: number | null }>
  activities: GarminActivity[]
}

/** Stan importu w Giście: które aktywności już wpisano (żeby nie wracały po ręcznym skasowaniu). */
export interface GarminMeta {
  imported: string[]
  lastRunAt?: string
  lastSummary?: string
}

export interface ApplyResult {
  state: UserState
  imported: string[]
  notes: string[]
}

export function applyGarmin(seed: Seed, state: UserState, data: GarminData, alreadyImported: string[]): ApplyResult {
  let s = state
  const notes: string[] = []
  const imported = new Set(alreadyImported)

  // poranny pomiar – tylko puste pola
  for (const [date, v] of Object.entries(data.daily ?? {})) {
    const cur = s.daily[date] ?? {}
    const patch: { rhr?: number; hrv?: number } = {}
    if (cur.rhr == null && v.rhr) patch.rhr = v.rhr
    if (cur.hrv == null && v.hrv) patch.hrv = v.hrv
    if (Object.keys(patch).length) {
      s = setDaily(s, date, patch)
      notes.push(`${date}: ${patch.rhr ? `tętno spocz. ${patch.rhr}` : ''}${patch.rhr && patch.hrv ? ', ' : ''}${patch.hrv ? `HRV ${patch.hrv}` : ''}`)
    }
  }

  // biegi – grupowane po dniu (np. rozgrzewka + test jako osobne aktywności)
  const byDate = new Map<string, GarminActivity[]>()
  for (const a of data.activities ?? []) {
    if (!a.date || imported.has(a.id) || a.km <= 0) continue
    byDate.set(a.date, [...(byDate.get(a.date) ?? []), a])
  }
  const trainings = effectiveTrainings(seed, s)
  for (const [date, acts] of byDate) {
    const t = trainings.find((x) => x.date === date && RUN_TYPES.has(x.type))
    if (!t) {
      notes.push(`${date}: bieg ${acts.map((a) => a.km).join(' + ')} km bez treningu w planie – pominięty`)
      continue
    }
    const km = Math.round(acts.reduce((a, x) => a + x.km, 0) * 100) / 100
    const time = acts.reduce((a, x) => a + x.timeSec, 0)
    const hrW = acts.filter((x) => x.hr && x.timeSec)
    const hr = hrW.length ? Math.round(hrW.reduce((a, x) => a + x.hr! * x.timeSec, 0) / hrW.reduce((a, x) => a + x.timeSec, 0)) : null

    const log = effectiveLogs(seed, s)[t.id] ?? {}
    const patch: { km?: number; timeSec?: number; hr?: number } = {}
    if (log.km == null) patch.km = km
    if (log.timeSec == null && time > 0) patch.timeSec = time
    if (log.hr == null && hr) patch.hr = hr
    if (Object.keys(patch).length) {
      s = setLog(seed, s, t.id, patch)
      notes.push(`${date}: ${t.type} ← ${km} km${hr ? `, ${hr} bpm` : ''}`)
    }
    acts.forEach((a) => imported.add(a.id))
  }

  return { state: s, imported: [...imported].slice(-300), notes }
}
