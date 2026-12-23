/**
 * Treść przypomnień (8:00 plan dnia, 17:00 przypomnienie o wpisie, niedziela 19:00 podsumowanie tygodnia).
 * Używane w aplikacji (podgląd) i w skrypcie GitHub Actions (scripts/notify.mts), dlatego nie ma tu nic z przeglądarki.
 */
import type { Seed, UserState } from './types'
import { addDays, effectiveTrainings, effectiveLogs, mondayOf } from './model'
import { isQuality, trainingLoad, warningSignals } from './analysis'

export type Slot = 'morning' | 'evening' | 'weekly'
export const SLOTS: Slot[] = ['morning', 'evening', 'weekly']
export const SLOT_TIME: Record<Slot, string> = { morning: '08:00', evening: '17:00', weekly: '19:00' }
export const PUSH_FILE = 'polmaraton-push.json'

export interface Reminder {
  title: string
  body: string
  tag: string
  url: string
}

export interface PushSubscriptionRecord {
  endpoint: string
  keys: { p256dh: string; auth: string }
  device: string
  createdAt: string
}

export interface PushFile {
  vapid: { publicKey: string; privateKey: string }
  subscriptions: PushSubscriptionRecord[]
  prefs: { morning: boolean; evening: boolean; weekly?: boolean; tz: string }
  sent?: Record<string, string>
}

const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)
const km = (v: number | null) => (v != null ? ` · ${String(v).replace('.', ',')} km` : '')

/** Data YYYY-MM-DD w danej strefie czasowej. */
export function dateInTz(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Powiadomienia idą tylko na telefon z Androidem; starsze wpisy innych urządzeń są pomijane. */
export const androidOnly = (subs: PushSubscriptionRecord[] | undefined) => (subs ?? []).filter((s) => s.device === 'Android')

/** Ile najdłużej skrypt czeka na swoją porę (limit joba na GitHubie to 6 h). */
export const MAX_WAIT_MIN = 300

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const fmtKm1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')
/** 1 trening, 2–4 treningi, 5+ treningów (z wyjątkiem 12–14) */
const treningi = (n: number) =>
  `${n} ${n === 1 ? 'trening' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'treningi' : 'treningów'}`

/**
 * Którą porę obsłużyć przy tym uruchomieniu harmonogramu: do 5 h przed (skrypt poczeka)
 * albo do 3 h po (GitHub potrafi opóźnić harmonogram o wiele godzin). Pomija wyłączone i już wysłane dziś; wybiera najbliższą.
 */
export function pickSlot(
  nowMin: number,
  isSunday: boolean,
  prefs: Partial<PushFile['prefs']> | undefined,
  sent: Record<string, string> | undefined,
  today: string,
): { slot: Slot; waitMin: number } | null {
  const c = SLOTS.filter((slot) => (slot !== 'weekly' || isSunday) && prefs?.[slot] !== false && sent?.[slot] !== today)
    .map((slot) => ({ slot, diff: toMin(SLOT_TIME[slot]) - nowMin }))
    .filter(({ diff }) => diff <= MAX_WAIT_MIN && diff >= -180)
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0]
  return c ? { slot: c.slot, waitMin: Math.max(c.diff, 0) } : null
}

/** Niedziela wieczór: bilans bieżącego tygodnia (pon–nd), obciążenie i co czeka w następnym. */
export function buildWeekly(seed: Seed, state: UserState, today: string): Reminder | null {
  const all = effectiveTrainings(seed, state)
  const logs = effectiveLogs(seed, state)
  const mon = mondayOf(today)!
  const inRange = (from: string, to: string) => all.filter((t) => t.date && t.date >= from && t.date <= to)
  const week = inRange(mon, addDays(mon, 6))
  const next = inRange(addDays(mon, 7), addDays(mon, 13))
  if (!week.length && !next.length) return null

  const runs = week.filter((t) => t.type !== 'Mecz')
  const done = runs.filter((t) => logs[t.id]?.status === 'Tak').length
  const part = runs.filter((t) => logs[t.id]?.status === 'Częściowo').length
  const kmDone = week.reduce((a, t) => a + (logs[t.id]?.km ?? 0), 0)
  const kmPlan = week.reduce((a, t) => a + (t.kmPlan ?? 0), 0)
  const load = trainingLoad(all, logs, today)

  const lines: string[] = []
  lines.push(`Zrobione ${done}/${runs.length}${part ? ` (+${part} częściowo)` : ''} · ${fmtKm1(kmDone)} z ${fmtKm1(kmPlan)} km`)
  if (load.level !== 'none') lines.push(`Obciążenie ${String(load.ratioRpe ?? load.ratio).replace('.', ',')} – ${load.text}`)
  if (next.length) {
    const nKm = next.reduce((a, t) => a + (t.kmPlan ?? 0), 0)
    const key = next.filter((t) => isQuality(t) || t.type === 'Bieg długi' || t.type === 'Zawody').map((t) => `${t.type} (${t.day})`)
    lines.push(`Następny tydzień: ${treningi(next.filter((t) => t.type !== 'Mecz').length)}, ${fmtKm1(nKm)} km${key.length ? ` – kluczowe: ${key.join(', ')}` : ''}`)
  }
  return { title: `Tydzień: ${fmtKm1(kmDone)} km · ${done}/${runs.length} ✓`, body: lines.join('\n'), tag: `w-${today}`, url: './#podsumowanie' }
}

export function buildReminder(slot: Slot, seed: Seed, state: UserState, today: string): Reminder | null {
  if (slot === 'weekly') return buildWeekly(seed, state, today)
  const trainings = effectiveTrainings(seed, state).filter((t) => t.date === today)
  const logs = effectiveLogs(seed, state)
  if (!trainings.length) return null
  const alerts = warningSignals(state.daily, state.settings, today)
  const names = trainings.map((t) => `${t.type}${km(t.kmPlan)}`).join(' + ')

  if (slot === 'morning') {
    const main = trainings.find((t) => t.type !== 'Regeneracja') ?? trainings[0]
    const lines = [short(main.desc.split('\n')[0], 120)]
    if (main.intensity) lines.push(short(main.intensity, 70))
    if (alerts.length) lines.unshift('⚠ ' + alerts.map((a) => a.text).join(' ') + ' Zamień jakość na Z2 lub odpoczynek.')
    else if (trainingLoad(effectiveTrainings(seed, state), logs, today).level === 'danger') lines.unshift('⚠ Duży skok obciążenia w tym tygodniu – rozważ lżejszy trening.')
    return { title: `Dziś: ${names}`, body: lines.join('\n'), tag: `m-${today}`, url: './#dzis' }
  }

  const open = trainings.filter((t) => t.type !== 'Mecz' && !logs[t.id]?.status)
  if (!open.length) return null
  return {
    title: `Przypomnienie: ${open.map((t) => `${t.type}${km(t.kmPlan)}`).join(' + ')}`,
    body: 'Po treningu wpisz wynik: Tak / Częściowo / Nie, km i średnie tętno.',
    tag: `e-${today}`,
    url: './#dzis',
  }
}
