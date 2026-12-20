/**
 * Analizy dodane ponad formuły Excela:
 *  - tempo z logu vs tempo/tętno z kolumny „Intensywność”,
 *  - sygnały ostrzegawcze (tętno spoczynkowe, HRV, ból) z arkusza Start,
 *  - testy 10 km: prognoza półmaratonu i korekta +5 s/km,
 *  - obciążenie treningowe: ostatnie 7 dni względem średniej z 28 dni (ACWR).
 * Tylko importy typów – plik działa też w skrypcie powiadomień (Node).
 */
import type { Daily, Log, Settings, Target, Training, Zone } from './types'

export const HM = 21.0975
const EASY = new Set(['Bieg spokojny', 'Bieg długi', 'Dom (bieg)'])
const QUALITY = new Set(['Bieg jakość', 'Test'])

// ------------------------------------------------------------------ tempo i tętno

const mmss = (s: string) => {
  const [m, x] = s.split(':').map(Number)
  return m * 60 + x
}

export interface Range {
  min: number // s/km (szybsza granica) albo bpm od
  max: number // s/km (wolniejsza granica) albo bpm do
}

/** „ok. 5:45–6:30/km”, „6:30+/km”, „4:44/km” -> zakres tempa w s/km */
export function parsePace(intensity: string): Range | null {
  const m = intensity.match(/(\d{1,2}:\d{2})(?:\s*[–-]\s*(\d{1,2}:\d{2}))?(\+)?\s*\/\s*km/)
  if (!m) return null
  const a = mmss(m[1])
  if (m[3]) return { min: a, max: Infinity }
  if (m[2]) return { min: a, max: mmss(m[2]) }
  return { min: a - 5, max: a + 5 }
}

/** „138–155 bpm”, „<137 bpm”, „Z1 < 137 bpm” -> zakres tętna */
export function parseHr(intensity: string): Range | null {
  const r = intensity.match(/(\d{2,3})\s*[–-]\s*(\d{2,3})\s*bpm/)
  if (r) return { min: +r[1], max: +r[2] }
  const lt = intensity.match(/<\s*(\d{2,3})\s*bpm/)
  if (lt) return { min: 0, max: +lt[1] }
  return null
}

export type Verdict = 'ok' | 'fast' | 'slow' | 'high' | 'low'
export interface Check {
  value: number
  range: Range | null
  verdict: Verdict | null
  diff: number // o ile poza zakresem (s/km albo bpm), 0 gdy w zakresie
}

export interface RunCheck {
  pace: Check | null // s/km
  hr: Check | null
  note: string | null
}

export function checkRun(t: Training, log: Log | undefined): RunCheck {
  const out: RunCheck = { pace: null, hr: null, note: null }
  if (!log) return out
  const time = t.type === 'Test' || t.type === 'Zawody' ? log.resultSec : log.timeSec
  const dist = t.type === 'Test' ? 10 : t.type === 'Zawody' ? HM : log.km
  if (time && dist) {
    const v = time / dist
    const range = EASY.has(t.type) || t.type === 'Zawody' || t.type === 'Test' ? parsePace(t.intensity) : null
    let verdict: Verdict | null = null, diff = 0
    if (range) {
      if (v < range.min) { verdict = 'fast'; diff = range.min - v }
      else if (v > range.max) { verdict = 'slow'; diff = v - range.max }
      else verdict = 'ok'
    }
    out.pace = { value: v, range, verdict, diff }
    if (QUALITY.has(t.type) && t.type !== 'Test') out.note = 'Trening jakościowy: średnie tempo obejmuje rozgrzewkę i przerwy – porównuj odcinki z notatek.'
  }
  if (log.hr) {
    const range = parseHr(t.intensity)
    let verdict: Verdict | null = null, diff = 0
    if (range) {
      if (log.hr > range.max) { verdict = 'high'; diff = log.hr - range.max }
      else if (log.hr < range.min) { verdict = 'low'; diff = range.min - log.hr }
      else verdict = 'ok'
    }
    out.hr = { value: log.hr, range, verdict, diff }
  }
  return out
}

export const isEasy = (t: Training) => EASY.has(t.type)
export const isQuality = (t: Training) => QUALITY.has(t.type)

// ------------------------------------------------------------------ sygnały ostrzegawcze

const addDaysIso = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const median = (a: number[]) => {
  if (!a.length) return null
  const s = [...a].sort((x, y) => x - y)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export interface Baselines {
  rhr: number | null
  hrv: number | null
  rhrAuto: boolean
  hrvAuto: boolean
}

/** Bazowe tętno spoczynkowe / HRV: ustawione ręcznie albo mediana z 14 dni przed ostatnimi 3 dniami (min. 5 pomiarów). */
export function baselines(daily: Record<string, Daily>, settings: Settings, today: string): Baselines {
  const from = addDaysIso(today, -17), to = addDaysIso(today, -3)
  const window = Object.entries(daily).filter(([d]) => d >= from && d <= to).map(([, v]) => v)
  const rhrs = window.map((v) => v.rhr).filter((x): x is number => typeof x === 'number')
  const hrvs = window.map((v) => v.hrv).filter((x): x is number => typeof x === 'number')
  const rhrSet = typeof settings.rhrBase === 'number' ? settings.rhrBase : null
  const hrvSet = typeof settings.hrvBase === 'number' ? settings.hrvBase : null
  return {
    rhr: rhrSet ?? (rhrs.length >= 5 ? median(rhrs) : null),
    hrv: hrvSet ?? (hrvs.length >= 5 ? median(hrvs) : null),
    rhrAuto: rhrSet == null,
    hrvAuto: hrvSet == null,
  }
}

export interface Alert {
  kind: 'rhr' | 'hrv' | 'pain'
  text: string
}

export const RHR_DELTA = 7
export const HRV_DROP = 0.85 // niski HRV = poniżej 85% bazowego

/** Reguła z arkusza Start: tętno spoczynkowe +7 przez 3 dni z rzędu, niski HRV lub ból → zamień jakość na Z2 lub odpoczynek. */
export function warningSignals(daily: Record<string, Daily>, settings: Settings, today: string): Alert[] {
  const out: Alert[] = []
  const b = baselines(daily, settings, today)
  // ostatnie 3 dni kończące się dziś (albo wczoraj, jeśli dziś jeszcze bez pomiaru)
  const end = daily[today]?.rhr != null ? today : addDaysIso(today, -1)
  const last3 = [0, 1, 2].map((i) => daily[addDaysIso(end, -i)]?.rhr)
  if (b.rhr != null && last3.every((v) => typeof v === 'number' && v >= (b.rhr as number) + RHR_DELTA)) {
    out.push({ kind: 'rhr', text: `Tętno spoczynkowe ≥ ${Math.round(b.rhr + RHR_DELTA)} bpm (baza ${Math.round(b.rhr)} +${RHR_DELTA}) od 3 dni z rzędu.` })
  }
  const recent = [today, addDaysIso(today, -1)].map((d) => daily[d]).find((v) => v?.hrv != null)
  if (b.hrv != null && recent?.hrv != null && recent.hrv < b.hrv * HRV_DROP) {
    out.push({ kind: 'hrv', text: `Niski HRV: ${recent.hrv} ms (baza ${Math.round(b.hrv)} ms, próg ${Math.round(b.hrv * HRV_DROP)}).` })
  }
  if (daily[today]?.pain) out.push({ kind: 'pain', text: 'Zgłoszony ból, który zmienia sposób biegu.' })
  return out
}

/** Zamiana treningu jakościowego na spokojny Z2 (zgodnie z zasadą „zamień jakość na Z2”). */
export function toEasyPatch(t: Training, zones: Zone[]): Partial<Training> {
  const z2 = zones.find((z) => z.zone === 'Z2')
  const hr = z2 ? `${z2.hrFrom}–${z2.hrTo} bpm` : '138–155 bpm'
  const km = t.kmPlan != null ? Math.min(t.kmPlan, 8) : 6
  return {
    type: 'Bieg spokojny',
    intensity: `Z2 · ${hr} (tętno ważniejsze niż tempo)`,
    kmPlan: km,
    minutes: Math.round(km * 6),
    desc: `Spokojny bieg ${km} km Z2 (zamiast jakości – sygnały ostrzegawcze). Oryginał: ${t.desc.split('\n')[0]}`,
  }
}

// ------------------------------------------------------------------ testy 10 km

export const DEFAULT_TEST_GOAL = 45 * 60
export const RIEGEL = 1.06
export const TEST_PENALTY = 5 // s/km

export function parseGoal(desc: string): number | null {
  const m = desc.match(/cel\s*(?:poniżej|≤|<=|<)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/i)
  if (!m) return null
  return m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2]
}

/** Prognoza Riegla: t2 = t1 · (d2/d1)^1.06 */
export function riegel(timeSec: number, d1 = 10, d2 = HM): number {
  return timeSec * Math.pow(d2 / d1, RIEGEL)
}

export interface TestRow {
  t: Training
  goal: number
  result: number | null
  pace: number | null
  hmPrediction: number | null
  met: boolean | null
  applied: boolean
}

export function testRows(trainings: Training[], logs: Record<string, Log>, settings: Settings): TestRow[] {
  return trainings.filter((t) => t.type === 'Test').map((t) => {
    const goal = parseGoal(t.desc) ?? DEFAULT_TEST_GOAL
    const result = logs[t.id]?.resultSec ?? null
    return {
      t,
      goal,
      result,
      pace: result ? result / 10 : null,
      hmPrediction: result ? riegel(result) : null,
      met: result ? result <= goal : null,
      applied: !!settings[`test+5:${t.id}`],
    }
  })
}

/** Dodaje sekundy do każdego tempa m:ss w tekście („4:40–4:50/km” -> „4:45–4:55/km”). */
export function shiftPaceText(text: string, sec: number): string {
  return text.replace(/(\d{1,2}):(\d{2})/g, (_, m, s) => {
    const t = +m * 60 + +s + sec
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
  })
}

/** Korekta po słabszym teście: Z4 i Z5 wolniej o 5 s/km, cel HM wolniej o 5 s/km (= +105 s). */
export function penaltyZones(zones: Zone[]): Zone[] {
  return zones.map((z) =>
    z.zone === 'Z4' || z.zone === 'Z5'
      ? { ...z, paceF1: shiftPaceText(z.paceF1, TEST_PENALTY), paceF2: shiftPaceText(z.paceF2, TEST_PENALTY), paceF34: shiftPaceText(z.paceF34, TEST_PENALTY) }
      : z,
  )
}

export function mainTargetId(targets: Target[], races: { targetId: string | null; name: string }[]): string | null {
  const main = races.find((r) => /główn/i.test(r.name) && r.targetId) ?? [...races].reverse().find((r) => r.targetId)
  return main?.targetId ?? targets[1]?.id ?? targets[0]?.id ?? null
}

// ------------------------------------------------------------------ obciążenie treningowe

export type LoadLevel = 'none' | 'low' | 'ok' | 'high' | 'danger'

export interface TrainingLoad {
  /** km z ostatnich 7 dni (z dziś) */
  acuteKm: number
  /** średnia km na tydzień z ostatnich 28 dni */
  chronicKm: number
  /** acuteKm / chronicKm */
  ratio: number | null
  /** obciążenie sesji = RPE × minuty (Foster), 7 dni i średnia tygodniowa z 28 dni */
  acuteRpe: number | null
  chronicRpe: number | null
  ratioRpe: number | null
  level: LoadLevel
  text: string
}

export const LOAD_LOW = 0.8
export const LOAD_HIGH = 1.3
export const LOAD_DANGER = 1.5

export function loadLevel(ratio: number | null): LoadLevel {
  if (ratio == null) return 'none'
  if (ratio > LOAD_DANGER) return 'danger'
  if (ratio > LOAD_HIGH) return 'high'
  if (ratio < LOAD_LOW) return 'low'
  return 'ok'
}

const LOAD_TEXT: Record<LoadLevel, string> = {
  none: 'Za mało danych – potrzeba wpisów km z ok. 2 tygodni.',
  low: 'Obciążenie niższe niż zwykle – w tygodniu odciążenia lub taperze to normalne.',
  ok: 'Obciążenie w bezpiecznym zakresie.',
  high: 'Obciążenie rośnie szybko – pilnuj spokojnych biegów naprawdę spokojnie.',
  danger: 'Duży skok obciążenia – ryzyko kontuzji. Rozważ lżejszy dzień lub odpoczynek.',
}

/**
 * ACWR: km z ostatnich 7 dni ÷ średnia tygodniowa z 28 dni. Bezpiecznie 0,8–1,3; powyżej 1,5 rośnie ryzyko kontuzji.
 * Jeśli są wpisy RPE, liczy też obciążenie sesji (RPE × minuty) – wtedy ono decyduje o poziomie, bo uwzględnia intensywność.
 */
export function trainingLoad(trainings: Training[], logs: Record<string, Log>, today: string): TrainingLoad {
  const a0 = addDaysIso(today, -6), c0 = addDaysIso(today, -27)
  let acuteKm = 0, chronicKm = 0, acuteRpe = 0, chronicRpe = 0, rpeCount = 0
  let firstDate = ''
  for (const t of trainings) {
    if (!t.date || t.date > today || t.date < c0) continue
    const l = logs[t.id]
    if (!l) continue
    const km = typeof l.km === 'number' ? l.km : 0
    const min = typeof l.timeSec === 'number' ? l.timeSec / 60 : t.minutes ?? 0
    const sess = typeof l.rpe === 'number' && min > 0 ? l.rpe * min : 0
    if ((km > 0 || sess > 0) && (!firstDate || t.date < firstDate)) firstDate = t.date
    chronicKm += km
    if (sess) { chronicRpe += sess; rpeCount++ }
    if (t.date >= a0) { acuteKm += km; acuteRpe += sess }
  }
  // historia krótsza niż 14 dni albo prawie zero km – nie ma z czym porównać
  const enough = firstDate !== '' && firstDate <= addDaysIso(today, -13) && chronicKm >= 10
  const ratio = enough ? acuteKm / (chronicKm / 4) : null
  const rpeOk = enough && rpeCount >= 4 && chronicRpe > 0
  const ratioRpe = rpeOk ? acuteRpe / (chronicRpe / 4) : null
  const level = loadLevel(ratioRpe ?? ratio)
  return {
    acuteKm: Math.round(acuteKm * 10) / 10,
    chronicKm: Math.round((chronicKm / 4) * 10) / 10,
    ratio: ratio != null ? Math.round(ratio * 100) / 100 : null,
    acuteRpe: rpeOk ? Math.round(acuteRpe) : null,
    chronicRpe: rpeOk ? Math.round(chronicRpe / 4) : null,
    ratioRpe: ratioRpe != null ? Math.round(ratioRpe * 100) / 100 : null,
    level,
    text: LOAD_TEXT[level],
  }
}
