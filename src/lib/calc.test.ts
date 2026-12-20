import { describe, expect, it } from 'vitest'
import seedJson from '../data/seed.json'
import expected from '../../scripts/excel_expected.json'
import type { Seed } from './types'
import { byPhase, byType, deloadWeeks, overall, raceRows, shoeRows, weekRows } from './calc'
import { effectiveLogs, effectiveTrainings, effectiveWeeks, emptyState, updateTraining, setLog, deleteTraining, restorePlan } from './model'

const seed = seedJson as unknown as Seed
const state = emptyState()
const tr = effectiveTrainings(seed, state)
const logs = effectiveLogs(seed, state)
const weeks = effectiveWeeks(seed, tr)
const close = (a: number | null, b: unknown) => {
  if (b === null || b === '' || b === undefined) return expect(a).toBeNull()
  expect(a).not.toBeNull()
  expect(a as number).toBeCloseTo(Number(b), 6)
}

describe('formuły = wartości policzone przez Excela', () => {
  it('Podsumowanie – ogólnie', () => {
    const o = overall(tr, logs, '2026-12-20')
    const e = expected.summary as Record<string, number>
    expect(o.planned).toBe(e.B5)
    expect(o.tak).toBe(e.B6)
    expect(o.czesc).toBe(e.B7)
    expect(o.nie).toBe(e.B8)
    expect(o.noEntry).toBe(e.B9)
    close(o.pctTak, e.B10)
    close(o.kmPlan, e.B13)
    close(o.kmDone, e.B14)
    expect(o.regenPlanned).toBe(e.B15)
    expect(o.regenDone).toBe(e.C15)
    expect(deloadWeeks(weeks)).toBe(e.B38)
  })

  it('Podsumowanie – fazy i rodzaje', () => {
    const ph = byPhase(tr, logs, seed.summary.phases)
    expected.summaryPhases.forEach((row, i) => {
      expect(ph[i].key).toBe(row[0])
      expect([ph[i].planned, ph[i].tak, ph[i].czesc, ph[i].nie]).toEqual(row.slice(1, 5))
      close(ph[i].pctTak, row[5])
      close(ph[i].kmPlan, row[6])
      close(ph[i].kmDone, row[7])
    })
    const ty = byType(tr, logs, seed.summary.types)
    expected.summaryTypes.forEach((row, i) => {
      expect(ty[i].key).toBe(row[0])
      expect([ty[i].planned, ty[i].tak, ty[i].czesc, ty[i].nie]).toEqual(row.slice(1, 5))
      close(ty[i].pctTak, row[5])
      close(ty[i].kmPlan, row[6])
      close(ty[i].kmDone, row[7])
    })
  })

  it('Tygodnie – wszystkie 47 wierszy', () => {
    const rows = weekRows(weeks, tr, logs)
    expect(rows.length).toBe(expected.weeks.length)
    expected.weeks.forEach((e, i) => {
      const r = rows[i]
      expect(r.meta.week).toBe(e[0])
      close(r.kmPlan, e[1])
      close(r.kmDone, e[2])
      close(r.kmMatches, e[3])
      expect([r.planned, r.tak, r.czesc, r.nie]).toEqual([e[4], e[5], e[6], e[7]])
      close(r.pct, e[8])
      close(r.change, e[9])
    })
  })

  it('Buty', () => {
    const rows = shoeRows(seed.shoes.pairs, tr, logs)
    expected.shoes.forEach((e, i) => {
      expect(rows[i].shoe.name).toBe(e[0])
      close(rows[i].kmDoneInPlan, e[2])
      close(rows[i].current, e[3])
      close(rows[i].kmPlanned, e[4])
      close(rows[i].forecast, e[5])
      expect(rows[i].statusNow).toBe(e[6])
      expect(rows[i].statusAfter).toBe(e[7])
    })
  })

  it('Zawody – tempo i splity', () => {
    const rows = raceRows(seed.races.races, seed.zones.targets)
    expected.races.forEach((e, i) => {
      close(rows[i].goalSec, e[0])
      expect(rows[i].pace!).toBeCloseTo(e[1] as number, 3)
      rows[i].splits.forEach((sp, j) => expect(sp.sec).toBeCloseTo(e[2 + j] as number, 3))
    })
  })
})

describe('edycje przeliczają się na żywo', () => {
  it('zmiana km planu, log, usunięcie i przywrócenie', () => {
    let s = emptyState()
    const id = tr.find((t) => t.week === 10 && t.type === 'Bieg długi')!.id
    const before = weekRows(weeks, effectiveTrainings(seed, s), effectiveLogs(seed, s))[10].kmPlan
    s = updateTraining(seed, s, id, { kmPlan: 30 })
    s = setLog(seed, s, id, { status: 'Tak', km: 30 })
    const t2 = effectiveTrainings(seed, s)
    const w = weekRows(weeks, t2, effectiveLogs(seed, s))[10]
    expect(w.kmPlan).toBeGreaterThan(before)
    expect(w.kmDone).toBe(30)
    s = deleteTraining(s, id)
    expect(effectiveTrainings(seed, s).some((t) => t.id === id)).toBe(false)
    s = restorePlan(s)
    expect(effectiveTrainings(seed, s).find((t) => t.id === id)!.kmPlan).not.toBe(30)
  })
})
