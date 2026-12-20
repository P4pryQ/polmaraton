export type Status = 'Tak' | 'Częściowo' | 'Nie'
export const STATUSES: Status[] = ['Tak', 'Częściowo', 'Nie']

export interface Training {
  id: string
  /** kolejność z Excela (wiersz) – do stabilnego sortowania w obrębie dnia */
  order: number
  week: number | null
  date: string | null // YYYY-MM-DD
  day: string
  phase: string
  weekType: string
  type: string
  shoe: string
  desc: string
  intensity: string
  kmPlan: number | null
  minutes: number | null
  /** true = trening dodany przez użytkownika (nie istnieje w Excelu) */
  custom?: boolean
}

export interface Log {
  status?: Status | null
  km?: number | null
  hr?: number | null
  notes?: string
  /** czas całego treningu (s) – do liczenia tempa */
  timeSec?: number | null
  /** wynik testu 10 km / zawodów (s) */
  resultSec?: number | null
  /** odczuwany wysiłek 1–10 (RPE) */
  rpe?: number | null
  /** samopoczucie po treningu 1–5 */
  feel?: number | null
}

/** Poranny pomiar (sygnały ostrzegawcze z arkusza Start) */
export interface Daily {
  rhr?: number | null
  hrv?: number | null
  pain?: boolean
}

export type Settings = Record<string, number | boolean | string | null>

export interface Shoe {
  id: string
  name: string
  startKm: number
  character: string
}

export interface Zone {
  zone: string
  hrFrom: number | null
  hrTo: number | null
  pct: string
  purpose: string
  paceF1: string
  paceF2: string
  paceF34: string
}

export interface Target {
  id: string
  label: string
  timeSec: number
  notes: string
}

export interface Race {
  id: string
  name: string
  date: string | null
  /** cel brany z tabeli „Tempa docelowe” (Strefy) – jak =Strefy!B14 w Excelu */
  targetId: string | null
  /** własny cel, gdy start nie jest powiązany ze Strefami */
  goalSec?: number | null
}

export interface WeekMeta {
  week: number
  monday: string | null
  phase: string
  weekType: string
  block: string
  focus: string
  notes: string
}

export interface ConfigOverrides {
  shoes?: Shoe[]
  zones?: Zone[]
  targets?: Target[]
  races?: Race[]
}

/** Wszystko, co zmienia użytkownik (synchronizowane z Gistem). Dane z Excela nigdy tu nie trafiają. */
export interface UserState {
  schema: 1
  updatedAt: string
  logs: Record<string, Log>
  planEdits: Record<string, Partial<Training>>
  deleted: string[]
  added: Training[]
  config: ConfigOverrides
  /** edycje arkusza Tygodnie (typ tygodnia, faza, blok, akcent, uwagi) */
  weekEdits: Record<string, Partial<WeekMeta>>
  /** pomiary dzienne: YYYY-MM-DD -> tętno spoczynkowe / HRV / ból */
  daily: Record<string, Daily>
  /** drobne ustawienia synchronizowane (bazowe HR/HRV, zastosowane korekty po testach) */
  settings: Settings
  /** znacznik czasu ostatniej zmiany każdej jednostki danych – do scalania między urządzeniami */
  stamps: Record<string, string>
}

export interface Seed {
  source: string
  start: { title: string; subtitle: string; sections: { title: string; rows: { label: string; text: string }[] }[] }
  summary: { title: string; intro: string; phases: string[]; types: string[]; deloadNote: string }
  weeksMeta: { title: string; intro: string }
  weeks: WeekMeta[]
  trainingsMeta: { title: string; intro: string }
  trainings: Training[]
  seedLogs: Record<string, Log>
  gym: {
    title: string
    intro: string
    rulesTitle: string
    rules: string[]
    blocks: {
      title: string
      desc: string
      sessions: { title: string; exercises: { lp: number; name: string; sets: string; intensity: string; rest: string; tips: string }[] }[]
    }[]
  }
  zones: {
    title: string
    intro: string
    zones: Zone[]
    note: string
    targetsTitle: string
    targets: Target[]
    tipsTitle: string
    tips: string[]
  }
  shoes: { title: string; intro: string; pairs: Shoe[]; rules: { training: string; shoe: string; why: string }[]; notes: string[] }
  races: { title: string; races: Race[]; footnote: string; notes: { label: string; text: string }[] }
}
