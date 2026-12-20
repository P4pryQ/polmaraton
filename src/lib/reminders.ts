/**
 * Treść przypomnień 8:00 i 17:00. Używane w aplikacji (podgląd) i w skrypcie GitHub Actions (scripts/notify.mts),
 * dlatego importy mają jawne rozszerzenia .ts i nie ma tu nic z przeglądarki.
 */
import type { Seed, UserState } from './types'
import { effectiveLogs, effectiveTrainings } from './model.ts'
import { warningSignals } from './analysis.ts'

export type Slot = 'morning' | 'evening'
export const SLOT_TIME: Record<Slot, string> = { morning: '08:00', evening: '17:00' }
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
  prefs: { morning: boolean; evening: boolean; tz: string }
  sent?: Record<string, string>
}

const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)
const km = (v: number | null) => (v != null ? ` · ${String(v).replace('.', ',')} km` : '')

/** Data YYYY-MM-DD w danej strefie czasowej. */
export function dateInTz(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

export function buildReminder(slot: Slot, seed: Seed, state: UserState, today: string): Reminder | null {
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
