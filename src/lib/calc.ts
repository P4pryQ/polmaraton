/**
 * Odtworzenie formuł z Plan_polmaraton_1-40.xlsx (Podsumowanie, Tygodnie, Buty, Strefy, Zawody).
 * Komentarze przy funkcjach podają oryginalną formułę Excela.
 */
import type { Log, Race, Shoe, Target, Training, WeekMeta } from './types'

export const HM_KM = 21.0975
export const MECZ = 'Mecz'
export const REGEN = 'Regeneracja'

type Logs = Record<string, Log>

const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const st = (logs: Logs, t: Training) => logs[t.id]?.status ?? null
const kmDone = (logs: Logs, t: Training) => n(logs[t.id]?.km)
/** Treningi!A >= 0 (COUNTIFS pomija puste / tekst) */
const weekOk = (t: Training) => typeof t.week === 'number' && t.week >= 0
/** typ <> "Mecz" i <> "Regeneracja" */
const counts = (t: Training) => t.type !== MECZ && t.type !== REGEN

const ratio = (a: number, b: number): number | null => (b === 0 ? null : a / b)

export interface Tally {
  planned: number
  tak: number
  czesc: number
  nie: number
}

function tally(list: Training[], logs: Logs): Tally {
  const out = { planned: list.length, tak: 0, czesc: 0, nie: 0 }
  for (const t of list) {
    const s = st(logs, t)
    if (s === 'Tak') out.tak++
    else if (s === 'Częściowo') out.czesc++
    else if (s === 'Nie') out.nie++
  }
  return out
}

// ------------------------------------------------------------------ Podsumowanie

export interface Overall extends Tally {
  noEntry: number // B9 = B5-B6-B7-B8
  pctTak: number | null // B10
  plannedToDate: number // B11
  pctToDate: number | null // B12
  kmPlan: number // B13
  kmDone: number // B14
  regenPlanned: number // B15
  regenDone: number // C15
}

export function overall(trainings: Training[], logs: Logs, today: string): Overall {
  // B5: COUNTIFS(F,"<>Mecz",F,"<>Regeneracja",A,">=0")
  const base = trainings.filter((t) => counts(t) && weekOk(t))
  const t = tally(base, logs)
  // B11: ... ,B,"<="&TODAY()
  const plannedToDate = base.filter((x) => x.date != null && x.date <= today).length
  const regen = trainings.filter((x) => x.type === REGEN)
  return {
    ...t,
    noEntry: t.planned - t.tak - t.czesc - t.nie,
    pctTak: ratio(t.tak, t.planned),
    plannedToDate,
    pctToDate: ratio(t.tak, plannedToDate),
    // B13: SUMIFS(J,F,"<>Mecz")
    kmPlan: trainings.filter((x) => x.type !== MECZ).reduce((a, x) => a + n(x.kmPlan), 0),
    // B14: SUM(M)
    kmDone: trainings.reduce((a, x) => a + kmDone(logs, x), 0),
    // B15 / C15
    regenPlanned: regen.length,
    regenDone: regen.filter((x) => st(logs, x) === 'Tak').length,
  }
}

export interface GroupRow extends Tally {
  key: string
  pctTak: number | null
  kmPlan: number
  kmDone: number
}

/** Podsumowanie wg faz (wiersze 19–23). */
export function byPhase(trainings: Training[], logs: Logs, phases: string[]): GroupRow[] {
  return phases.map((p) => {
    const inPhase = trainings.filter((t) => t.phase === p)
    // B: COUNTIFS(D,faza,F,"<>Mecz",F,"<>Regeneracja",A,">=0")
    const tl = tally(inPhase.filter((t) => counts(t) && weekOk(t)), logs)
    return {
      key: p,
      ...tl,
      pctTak: ratio(tl.tak, tl.planned),
      // G: SUMIFS(J,D,faza,F,"<>Mecz")
      kmPlan: inPhase.filter((t) => t.type !== MECZ).reduce((a, t) => a + n(t.kmPlan), 0),
      // H: SUMIFS(M,D,faza)
      kmDone: inPhase.reduce((a, t) => a + kmDone(logs, t), 0),
    }
  })
}

/** Podsumowanie wg rodzaju treningu (wiersze 28–35). */
export function byType(trainings: Training[], logs: Logs, types: string[]): GroupRow[] {
  return types.map((ty) => {
    const ofType = trainings.filter((t) => t.type === ty)
    // B: COUNTIFS(F,rodzaj,A,">=0")
    const tl = tally(ofType.filter(weekOk), logs)
    return {
      key: ty,
      ...tl,
      pctTak: ratio(tl.tak, tl.planned),
      // G: SUMIFS(J,F,rodzaj) ; H: SUMIFS(M,F,rodzaj)
      kmPlan: ofType.reduce((a, t) => a + n(t.kmPlan), 0),
      kmDone: ofType.reduce((a, t) => a + kmDone(logs, t), 0),
    }
  })
}

/** B38: COUNTIF(Tygodnie!D,"ODCIĄŻENIE") */
export function deloadWeeks(weeks: WeekMeta[]): number {
  return weeks.filter((w) => w.weekType === 'ODCIĄŻENIE').length
}

/** Kolejność faz/typów: lista z Excela + ewentualne nowe wartości z edycji. */
export function mergeKeys(fixed: string[], values: string[], exclude: string[] = []): string[] {
  const out = [...fixed]
  for (const v of values) if (v && !out.includes(v) && !exclude.includes(v)) out.push(v)
  return out
}

// ------------------------------------------------------------------ Tygodnie

export interface WeekRow {
  meta: WeekMeta
  kmPlan: number // G
  kmDone: number // H
  kmMatches: number // I
  planned: number // J
  tak: number // K
  czesc: number // L
  nie: number // M
  pct: number | null // N
  change: number | null // O
}

export function weekRows(weeks: WeekMeta[], trainings: Training[], logs: Logs): WeekRow[] {
  const rows: WeekRow[] = weeks.map((w) => {
    const inWeek = trainings.filter((t) => t.week === w.week)
    const notRegen = inWeek.filter((t) => t.type !== REGEN)
    const planned = inWeek.filter(counts).length // J
    const tak = notRegen.filter((t) => st(logs, t) === 'Tak').length // K (Mecz NIE jest wykluczony – jak w Excelu)
    return {
      meta: w,
      kmPlan: inWeek.filter((t) => t.type !== MECZ).reduce((a, t) => a + n(t.kmPlan), 0), // G
      kmDone: inWeek.reduce((a, t) => a + kmDone(logs, t), 0), // H
      kmMatches: inWeek.filter((t) => t.type === MECZ).reduce((a, t) => a + n(t.kmPlan), 0), // I
      planned,
      tak,
      czesc: notRegen.filter((t) => st(logs, t) === 'Częściowo').length, // L
      nie: notRegen.filter((t) => st(logs, t) === 'Nie').length, // M
      pct: ratio(tak, planned), // N: IF(J=0,"",K/J)
      change: null,
    }
  })
  // O: IF((Gprev+Iprev)=0,"",(G+I)/(Gprev+Iprev)-1) – pierwszy wiersz pusty
  for (let i = 1; i < rows.length; i++) {
    const prev = rows[i - 1].kmPlan + rows[i - 1].kmMatches
    rows[i].change = prev === 0 ? null : (rows[i].kmPlan + rows[i].kmMatches) / prev - 1
  }
  return rows
}

// ------------------------------------------------------------------ Buty

export type ShoeStatus = 'OK' | 'Planuj wymianę' | 'Wymień'

/** IF(x>=800,"Wymień",IF(x>=600,"Planuj wymianę","OK")) */
export function shoeStatus(km: number): ShoeStatus {
  return km >= 800 ? 'Wymień' : km >= 600 ? 'Planuj wymianę' : 'OK'
}

export interface ShoeRow {
  shoe: Shoe
  kmDoneInPlan: number // C
  current: number // D
  kmPlanned: number // E
  forecast: number // F
  statusNow: ShoeStatus // G
  statusAfter: ShoeStatus // H
}

export function shoeRows(shoes: Shoe[], trainings: Training[], logs: Logs): ShoeRow[] {
  return shoes.map((shoe) => {
    const mine = trainings.filter((t) => t.shoe === shoe.name)
    const kmDoneInPlan = mine.reduce((a, t) => a + kmDone(logs, t), 0) // SUMIFS(M,G,para)
    const kmPlanned = mine.reduce((a, t) => a + n(t.kmPlan), 0) // SUMIFS(J,G,para)
    const start = n(shoe.startKm)
    return {
      shoe,
      kmDoneInPlan,
      current: start + kmDoneInPlan,
      kmPlanned,
      forecast: start + kmPlanned,
      statusNow: shoeStatus(start + kmDoneInPlan),
      statusAfter: shoeStatus(start + kmPlanned),
    }
  })
}

// ------------------------------------------------------------------ Strefy / Zawody

/** Strefy!C14 = B14/21.0975 (sekundy na km) */
export function paceSec(timeSec: number, km = HM_KM): number {
  return timeSec / km
}

export interface RaceRow {
  race: Race
  goalSec: number | null // C = Strefy!B14
  pace: number | null // D = C/21.0975
  splits: { km: number; sec: number }[] // E..H = D*5, D*10, D*15, D*21.0975
}

export const SPLITS = [5, 10, 15, HM_KM]

export function raceRows(races: Race[], targets: Target[]): RaceRow[] {
  return races.map((race) => {
    const t = race.targetId ? targets.find((x) => x.id === race.targetId) : undefined
    const goalSec = t ? t.timeSec : race.goalSec ?? null
    const pace = goalSec != null ? goalSec / HM_KM : null
    return { race, goalSec, pace, splits: pace == null ? [] : SPLITS.map((km) => ({ km, sec: pace * km })) }
  })
}
