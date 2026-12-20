import { describe, expect, it } from 'vitest'
import seedJson from '../data/seed.json'
import type { Seed, Training, UserState } from './types'
import { effectiveTrainings, effectiveWeeks, emptyState, moveTraining, setDaily, setLog, setWeek, swapTrainings, updateTraining, deleteTraining } from './model'
import { mergeStates, sameState, stampChanges } from './merge'
import { checkRun, parseGoal, parseHr, parsePace, penaltyZones, riegel, shiftPaceText, testRows, warningSignals } from './analysis'

const seed = seedJson as unknown as Seed
const at = (iso: string) => `2026-12-20T${iso}Z`
const edit = (s: UserState, fn: (s: UserState) => UserState, t: string) => stampChanges(s, fn(s), at(t))

describe('scalanie między urządzeniami', () => {
  it('różne treningi zmienione na dwóch telefonach – oba wpisy zostają', () => {
    const base = emptyState()
    const a = edit(base, (s) => setLog(seed, s, 'r040', { status: 'Tak', km: 8 }), '10:00:00')
    const b = edit(base, (s) => setLog(seed, s, 'r041', { status: 'Nie' }), '10:05:00')
    const { state, conflicts } = mergeStates(a, b, at('09:00:00'))
    expect(state.logs.r040.km).toBe(8)
    expect(state.logs.r041.status).toBe('Nie')
    expect(conflicts).toEqual([])
  })
  it('ten sam trening – wygrywa nowsza zmiana i jest zgłoszony konflikt', () => {
    const base = emptyState()
    const a = edit(base, (s) => setLog(seed, s, 'r040', { km: 8 }), '10:00:00')
    const b = edit(base, (s) => setLog(seed, s, 'r040', { km: 9 }), '10:05:00')
    const r = mergeStates(a, b, at('09:00:00'))
    expect(r.state.logs.r040.km).toBe(9)
    expect(r.conflicts).toEqual(['log:r040'])
    expect(mergeStates(b, a, at('09:00:00')).state.logs.r040.km).toBe(9)
  })
  it('usunięcie na jednym, edycja innego na drugim + pomiary i tygodnie', () => {
    const base = emptyState()
    const a = edit(edit(base, (s) => deleteTraining(s, 'r050'), '10:00:00'), (s) => setDaily(s, '2026-12-20', { rhr: 52 }), '10:01:00')
    const b = edit(edit(base, (s) => updateTraining(seed, s, 'r051', { kmPlan: 12 }), '10:02:00'), (s) => setWeek(seed, s, 6, { weekType: 'ODCIĄŻENIE' }), '10:03:00')
    const { state } = mergeStates(a, b, null)
    expect(state.deleted).toContain('r050')
    expect(state.planEdits.r051.kmPlan).toBe(12)
    expect(state.daily['2026-12-20'].rhr).toBe(52)
    expect(state.weekEdits['6'].weekType).toBe('ODCIĄŻENIE')
    expect(sameState(state, mergeStates(state, a, null).state)).toBe(true)
  })
  it('przywrócenie (usunięcie edycji) propaguje się jako nowsza zmiana', () => {
    const base = edit(emptyState(), (s) => updateTraining(seed, s, 'r051', { kmPlan: 12 }), '10:00:00')
    const restored = edit(base, (s) => ({ ...s, planEdits: {} }), '11:00:00')
    expect(mergeStates(base, restored, null).state.planEdits.r051).toBeUndefined()
  })
})

describe('przesuwanie i zamiana dni', () => {
  const tr = effectiveTrainings(seed, emptyState())
  const weeks = effectiveWeeks(seed, tr)
  it('przesuń na jutro ustawia dzień i tydzień', () => {
    const t = tr.find((x) => x.date === '2026-12-27')! // Nd tydz. 6
    const s = moveTraining(seed, emptyState(), weeks, t.id, '2026-12-28')
    const m = effectiveTrainings(seed, s).find((x) => x.id === t.id)!
    expect([m.day, m.week]).toEqual(['Pon', 7])
  })
  it('zamiana dni', () => {
    const a = tr.find((x) => x.date === '2026-12-22')!, b = tr.find((x) => x.date === '2026-12-24')!
    const s = swapTrainings(seed, emptyState(), a.id, b.id)
    const e = effectiveTrainings(seed, s)
    expect(e.find((x) => x.id === a.id)!.date).toBe('2026-12-24')
    expect(e.find((x) => x.id === b.id)!.day).toBe('Wt')
  })
})

describe('analizy', () => {
  it('parsowanie tempa i tętna z intensywności', () => {
    expect(parsePace('Z2 · 138–155 bpm · ok. 5:45–6:30/km (tętno ważniejsze niż tempo)')).toEqual({ min: 345, max: 390 })
    expect(parsePace('Z1 · <137 bpm · ok. 6:30+/km')).toEqual({ min: 390, max: Infinity })
    expect(parsePace('Tempo HM 4:44/km · ok. 166–174 bpm')).toEqual({ min: 279, max: 289 })
    expect(parseHr('Bardzo lekko (Z1 < 137 bpm)')).toEqual({ min: 0, max: 137 })
    expect(parseHr('Z4–Z5 (166–195 bpm), ok. 4:29/km')).toEqual({ min: 166, max: 195 })
  })
  it('ocena biegu spokojnego', () => {
    const t = { type: 'Bieg spokojny', intensity: 'Z2 · 138–155 bpm · ok. 5:45–6:30/km' } as Training
    const c = checkRun(t, { km: 10, timeSec: 3300, hr: 160 }) // 5:30/km
    expect(c.pace!.verdict).toBe('fast')
    expect(Math.round(c.pace!.diff)).toBe(15)
    expect(c.hr!.verdict).toBe('high')
  })
  it('sygnały: +7 przez 3 dni, niski HRV, ból', () => {
    let s = emptyState()
    for (let i = 4; i <= 12; i++) s = setDaily(s, `2026-12-${String(i).padStart(2, '0')}`, { rhr: 50, hrv: 80 })
    s = setDaily(s, '2026-12-18', { rhr: 58 })
    s = setDaily(s, '2026-12-19', { rhr: 57 })
    expect(warningSignals(s.daily, s.settings, '2026-12-20')).toEqual([])
    s = setDaily(s, '2026-12-20', { rhr: 59, hrv: 60, pain: true })
    expect(warningSignals(s.daily, s.settings, '2026-12-20').map((a) => a.kind)).toEqual(['rhr', 'hrv', 'pain'])
  })
  it('testy 10 km: cele z opisu, wynik z Excela, Riegel, korekta +5 s/km', () => {
    const tr = effectiveTrainings(seed, emptyState())
    expect(parseGoal('TEST 10 km (cel ≤ 44:00)')).toBe(2640)
    const rows = testRows(tr, seed.seedLogs, {})
    expect(rows.map((r) => r.goal)).toEqual([2700, 2700, 2640])
    expect(rows[0].result).toBe(2671)
    expect(rows[0].met).toBe(true)
    expect(Math.round(riegel(2700))).toBe(5957) // 45:00 na 10 km ≈ 1:39:17
    expect(shiftPaceText('4:40–4:50/km', 5)).toBe('4:45–4:55/km')
    const z = penaltyZones(seed.zones.zones)
    expect(z.find((x) => x.zone === 'Z4')!.paceF34).toBe('4:45–4:55/km')
    expect(z.find((x) => x.zone === 'Z2')!.paceF34).toBe(seed.zones.zones[1].paceF34)
  })
})

// ------------------------------------------------------------------ obciążenie, podsumowanie tygodnia, wybór pory
import { loadLevel, trainingLoad } from './analysis'
import { buildReminder, pickSlot } from './reminders'
import { addDays } from './model'

const run = (id: string, date: string, minutes = 50): Training =>
  ({ id, order: 0, week: 1, date, day: '', phase: '', weekType: '', type: 'Bieg spokojny', shoe: '', desc: '', intensity: '', kmPlan: null, minutes } as unknown as Training)

describe('obciążenie treningowe (ACWR)', () => {
  const today = '2026-12-20'
  // 4 tygodnie po 30 km (co 2 dni po 10 km z kawałkiem) – równe obciążenie
  const days = Array.from({ length: 28 }, (_, i) => addDays(today, -27 + i))
  const even = days.filter((_, i) => i % 7 < 3).map((d, i) => run(`e${i}`, d))
  const evenLogs = Object.fromEntries(even.map((t) => [t.id, { km: 10 }]))

  it('równe tygodnie → ok. 1,0 i „w normie”', () => {
    const l = trainingLoad(even, evenLogs, today)
    expect(l.ratio).toBeCloseTo(1, 1)
    expect(l.level).toBe('ok')
  })
  it('podwojone km w ostatnim tygodniu → za duży skok', () => {
    const logs = { ...evenLogs }
    for (const t of even) if (t.date! >= addDays(today, -6)) logs[t.id] = { km: 25 }
    expect(trainingLoad(even, logs, today).level).toBe('danger')
  })
  it('za krótka historia → brak oceny', () => {
    const recent = even.filter((t) => t.date! >= addDays(today, -6))
    expect(trainingLoad(recent, evenLogs, today).level).toBe('none')
  })
  it('RPE × minuty decyduje, gdy jest wpisywane', () => {
    const logs = Object.fromEntries(even.map((t) => [t.id, { km: 10, rpe: t.date! >= addDays(today, -6) ? 9 : 4 }]))
    const l = trainingLoad(even, logs, today)
    expect(l.ratio).toBeCloseTo(1, 1) // km równe…
    expect(l.level).toBe('danger') // …ale wysiłek skoczył
    expect(l.ratioRpe! > 1.5).toBe(true)
  })
  it('progi poziomów', () => {
    expect(loadLevel(0.7)).toBe('low')
    expect(loadLevel(1.2)).toBe('ok')
    expect(loadLevel(1.4)).toBe('high')
    expect(loadLevel(1.6)).toBe('danger')
  })
})

describe('wybór pory powiadomienia', () => {
  const T = '2026-12-20'
  const prefs = { morning: true, evening: true, weekly: true, tz: 'Europe/Warsaw' }
  it('7:45 → rano, czekaj 15 min', () => expect(pickSlot(7 * 60 + 45, false, prefs, {}, T)).toEqual({ slot: 'morning', waitMin: 15 }))
  it('6:45 → za wcześnie', () => expect(pickSlot(6 * 60 + 45, false, prefs, {}, T)).toBeNull())
  it('8:30 po wysłaniu → nic', () => expect(pickSlot(8 * 60 + 30, false, prefs, { morning: T }, T)).toBeNull())
  it('niedziela 18:45 → podsumowanie, nie spóźnione 17:00', () =>
    expect(pickSlot(18 * 60 + 45, true, prefs, {}, T)).toEqual({ slot: 'weekly', waitMin: 15 }))
  it('w tygodniu 18:45 → spóźnione 17:00, bez podsumowania', () =>
    expect(pickSlot(18 * 60 + 45, false, prefs, { morning: T }, T)?.slot).toBe('evening'))
  it('wyłączone podsumowanie', () => expect(pickSlot(18 * 60 + 45, true, { ...prefs, weekly: false }, { evening: T }, T)).toBeNull())
})

describe('podsumowanie tygodnia', () => {
  it('liczy wykonane km i pokazuje następny tydzień', () => {
    const t = seed.trainings.find((x) => x.date && x.kmPlan)!
    const state = setLog(seed, emptyState(), t.id, { status: 'Tak', km: 7.5 })
    const r = buildReminder('weekly', seed, state, t.date!)!
    expect(r.title).toMatch(/7,5 km/)
    expect(r.body).toMatch(/Następny tydzień/)
    expect(r.url).toBe('./#podsumowanie')
  })
})

// ------------------------------------------------------------------ Garmin
import { applyGarmin, RUN_TYPES } from './garmin'

describe('import z Garmina', () => {
  const t = seed.trainings.find((x) => x.date && RUN_TYPES.has(x.type) && !seed.seedLogs[x.id])!
  const data = (over = {}) => ({
    today: t.date!,
    daily: { [t.date!]: { rhr: 48, hrv: 62 } },
    activities: [
      { id: 'a1', date: t.date!, type: 'running', km: 2, timeSec: 720, hr: 130 },
      { id: 'a2', date: t.date!, type: 'running', km: 8, timeSec: 2400, hr: 160 },
    ],
    ...over,
  })

  it('uzupełnia pomiar i trening (suma km, tętno ważone czasem)', () => {
    const r = applyGarmin(seed, emptyState(), data(), [])
    expect(r.state.daily[t.date!]).toEqual({ rhr: 48, hrv: 62 })
    const log = r.state.logs[t.id]
    expect(log.km).toBe(10)
    expect(log.timeSec).toBe(3120)
    expect(log.hr).toBe(Math.round((130 * 720 + 160 * 2400) / 3120))
    expect(log.status).toBeUndefined() // status zostaje dla użytkownika
    expect(r.imported).toEqual(['a1', 'a2'])
  })
  it('nie nadpisuje ręcznych wpisów', () => {
    let s = setLog(seed, emptyState(), t.id, { km: 9.5 })
    s = setDaily(s, t.date!, { rhr: 50 })
    const r = applyGarmin(seed, s, data(), [])
    expect(r.state.logs[t.id].km).toBe(9.5)
    expect(r.state.logs[t.id].hr).toBeDefined()
    expect(r.state.daily[t.date!]).toEqual({ rhr: 50, hrv: 62 })
  })
  it('nie importuje drugi raz tej samej aktywności', () => {
    const r = applyGarmin(seed, emptyState(), data({ daily: {} }), ['a1', 'a2'])
    expect(r.state.logs[t.id]).toBeUndefined()
  })
  it('bieg w dniu bez treningu w planie jest pomijany', () => {
    const r = applyGarmin(seed, emptyState(), data({ daily: {}, activities: [{ id: 'x', date: '2000-01-01', type: 'running', km: 5, timeSec: 1500, hr: 140 }] }), [])
    expect(r.imported).toEqual([])
    expect(r.notes[0]).toMatch(/pominięty/)
  })
})
