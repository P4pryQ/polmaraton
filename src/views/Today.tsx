import { useMemo, useState } from 'react'
import { Button, Card, NumberField, SectionTitle, TypeBadge, WeekTypeBadge, cx } from '../components/ui'
import { baselines, isQuality, toEasyPatch, trainingLoad, warningSignals, HRV_DROP, RHR_DELTA } from '../lib/analysis'
import { LoadCard } from './Summary'
import { raceRows, weekRows } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtHms, fmtKm } from '../lib/format'
import { addDays, setDaily, setLog, setSetting, todayIso, updateTraining } from '../lib/model'
import { seed, store } from '../lib/store'
import type { Log, Status, Training } from '../lib/types'
import { TrainingSheet, type SheetTarget } from './TrainingSheet'
import { WorkoutDesc, ZoneText } from '../components/Workout'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const LONG = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })

export function TodayView() {
  const { trainings, logs, weeks, state, zones, races, targets } = useDerived()
  const [target, setTarget] = useState<SheetTarget | null>(null)
  const today = todayIso()
  const tomorrow = addDays(today, 1)
  const week = weeks.find((w) => w.monday && w.monday <= today && addDays(w.monday, 6) >= today)
  const wrow = useMemo(() => (week ? weekRows([week], trainings, logs)[0] : null), [week, trainings, logs])
  const todays = trainings.filter((t) => t.date === today)
  const tomorrows = trainings.filter((t) => t.date === tomorrow)
  const overdue = trainings.filter((t) => t.date && t.date < today && t.date >= addDays(today, -7) && t.type !== 'Mecz' && !logs[t.id]?.status)
  const alerts = warningSignals(state.daily, state.settings, today)
  const load = useMemo(() => trainingLoad(trainings, logs, today), [trainings, logs, today])
  const qualityToday = todays.filter(isQuality)
  const nextRace = raceRows(races, targets).filter((r) => r.race.date && r.race.date >= today).sort((a, b) => (a.race.date! < b.race.date! ? -1 : 1))[0]
  const nextTest = trainings.find((t) => t.type === 'Test' && t.date && t.date >= today)
  const days = (d: string) => Math.round((new Date(d + 'T12:00:00').getTime() - new Date(today + 'T12:00:00').getTime()) / 86400000)

  return (
    <div className="pt-3">
      <div className="px-1">
        <div className="text-2xl font-extrabold tracking-tight text-slate-50">{cap(LONG.format(new Date(today + 'T12:00:00')))}</div>
        {week && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span>Tydzień {week.week} · {week.phase}</span>
            {week.weekType !== 'Budowa' && <WeekTypeBadge type={week.weekType} />}
            {week.focus && <span className="text-slate-500">· {week.focus}</span>}
          </div>
        )}
        {wrow && (
          <div className="mt-3">
            <div className="flex justify-between text-[11px] tabular-nums text-slate-400">
              <span>Tydzień: <b className="text-slate-100">{fmtKm(wrow.kmDone)}</b> / {fmtKm(wrow.kmPlan)} km</span>
              <span><b className="text-slate-100">{wrow.tak}</b> / {wrow.planned} treningów</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full bg-orange-400" style={{ width: `${Math.min(wrow.kmPlan ? wrow.kmDone / wrow.kmPlan : 0, 1) * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      {alerts.length > 0 && (
        <Card className="mt-4 p-4 ring-rose-500/40">
          <div className="font-bold text-rose-200">⚠ Sygnały ostrzegawcze</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[13px] text-rose-100/90">{alerts.map((a) => <li key={a.kind}>{a.text}</li>)}</ul>
          <p className="mt-2 text-xs text-slate-400">Zasada z planu: zamień jakość na Z2 lub odpoczynek.</p>
          {qualityToday.map((t) => (
            <Button key={t.id} className="mt-2 w-full" onClick={() => store.updateUndoable('Zamieniono na spokojny Z2', (s) => updateTraining(seed, s, t.id, toEasyPatch(t, zones)))}>
              Zamień dzisiejszy „{t.type}” na spokojny Z2
            </Button>
          ))}
        </Card>
      )}

      {(load.level === 'high' || load.level === 'danger') && (
        <div className="mt-4"><LoadCard load={load} compact /></div>
      )}

      <SectionTitle>Dziś</SectionTitle>
      {todays.length === 0 ? (
        <Card className="p-4 text-center text-sm text-slate-400">Dzień wolny 🙂 Sen i regeneracja to połowa treningu.</Card>
      ) : (
        <div className="space-y-2">{todays.map((t) => <QuickCard key={t.id} t={t} log={logs[t.id]} onOpen={(tab) => setTarget({ mode: 'edit', id: t.id, tab })} big />)}</div>
      )}

      <MorningCheck today={today} />

      {overdue.length > 0 && (
        <>
          <SectionTitle>Bez wpisu (ostatnie 7 dni)</SectionTitle>
          <div className="space-y-2">{overdue.map((t) => <QuickCard key={t.id} t={t} log={logs[t.id]} onOpen={(tab) => setTarget({ mode: 'edit', id: t.id, tab })} />)}</div>
        </>
      )}

      <SectionTitle>Jutro</SectionTitle>
      {tomorrows.length === 0 ? (
        <Card className="p-3 text-center text-sm text-slate-500">Wolne</Card>
      ) : (
        <div className="space-y-2">{tomorrows.map((t) => <QuickCard key={t.id} t={t} log={logs[t.id]} onOpen={(tab) => setTarget({ mode: 'edit', id: t.id, tab })} compact />)}</div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2">
        {nextTest?.date && (
          <Card className="p-3" onClick={() => setTarget({ mode: 'edit', id: nextTest.id })}>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Test 10 km</div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-yellow-200">{days(nextTest.date)} dni</div>
            <div className="text-xs text-slate-400">{fmtDate(nextTest.date, true)}</div>
          </Card>
        )}
        {nextRace?.race.date && (
          <Card className="p-3">
            <div className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-400">{nextRace.race.name}</div>
            <div className="mt-1 text-2xl font-extrabold tabular-nums text-amber-200">{days(nextRace.race.date)} dni</div>
            <div className="text-xs tabular-nums text-slate-400">{fmtDate(nextRace.race.date, true)} · cel {fmtHms(nextRace.goalSec)}</div>
          </Card>
        )}
      </div>

      <TrainingSheet target={target} onClose={() => setTarget(null)} onCreated={(id) => setTarget({ mode: 'edit', id, tab: 'plan' })} />
    </div>
  )
}

function QuickCard({ t, log, onOpen, big, compact }: { t: Training; log?: Log; onOpen: (tab?: 'log' | 'plan') => void; big?: boolean; compact?: boolean }) {
  const { zones } = useDerived()
  const set = (st: Status | null) => store.update((s) => setLog(seed, s, t.id, { status: st }))
  return (
    <Card className={cx('p-3', big && 'ring-orange-400/40')}>
      <div className="flex items-center gap-2" onClick={() => onOpen('log')}>
        {!big && <span className="text-sm font-bold tabular-nums text-slate-200">{t.day} {fmtDate(t.date)}</span>}
        <TypeBadge type={t.type} />
        <span className="ml-auto text-xs tabular-nums text-slate-400">
          {t.kmPlan != null && <b className="text-slate-100">{fmtKm(t.kmPlan)} km</b>}{t.minutes != null && ` · ${t.minutes} min`}
        </span>
      </div>
      {big ? (
        <div onClick={() => onOpen('log')} className="mt-2.5">
          <WorkoutDesc desc={t.desc} zones={zones} />
        </div>
      ) : (
        <p onClick={() => onOpen('log')} className={cx('mt-1.5 text-[13.5px] leading-snug text-slate-300', compact ? 'line-clamp-1' : 'line-clamp-2')}><ZoneText text={t.desc} zones={zones} showBpm={false} /></p>
      )}
      {big && t.intensity && <p className="mt-2 text-[12.5px] font-medium leading-relaxed text-orange-200/90"><ZoneText text={t.intensity} zones={zones} showBpm={false} /></p>}
      {big && t.shoe !== '—' && <p className="mt-1 text-xs text-slate-400">👟 {t.shoe}</p>}
      {!compact && t.type !== 'Mecz' && (
        <div className="mt-2.5 flex items-center gap-1.5">
          {(['Tak', 'Częściowo', 'Nie'] as Status[]).map((st) => (
            <button key={st} onClick={() => set(log?.status === st ? null : st)}
              className={cx('flex-1 rounded-lg py-2 text-[13px] font-bold ring-1 transition',
                log?.status === st
                  ? st === 'Tak' ? 'bg-emerald-500 text-emerald-950 ring-emerald-400' : st === 'Częściowo' ? 'bg-amber-400 text-amber-950 ring-amber-300' : 'bg-rose-500 text-white ring-rose-400'
                  : 'bg-slate-800/70 text-slate-300 ring-white/10')}>
              {st}
            </button>
          ))}
          <button onClick={() => onOpen('log')} className="rounded-lg bg-slate-800/70 px-3 py-2 text-[13px] font-semibold text-orange-300 ring-1 ring-white/10">Wynik ›</button>
        </div>
      )}
      {(log?.km != null || log?.hr != null || log?.timeSec != null) && (
        <p className="mt-1.5 text-xs tabular-nums text-emerald-300">
          {[log?.km != null && `${fmtKm(log.km, 2)} km`, log?.timeSec != null && fmtHms(log.timeSec), log?.hr != null && `${log.hr} bpm`].filter(Boolean).join(' · ')}
        </p>
      )}
    </Card>
  )
}

function MorningCheck({ today }: { today: string }) {
  const { state } = useDerived()
  const d = state.daily[today] ?? {}
  const b = baselines(state.daily, state.settings, today)
  const set = (p: Parameters<typeof setDaily>[2]) => store.update((s) => setDaily(s, today, p))
  return (
    <>
      <SectionTitle>Poranny pomiar</SectionTitle>
      <Card className="space-y-3 p-3">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Tętno spoczynkowe" suffix="bpm" decimal={false} value={d.rhr} onChange={(v) => set({ rhr: v })} />
          <NumberField label="HRV" suffix="ms" decimal={false} value={d.hrv} onChange={(v) => set({ hrv: v })} />
        </div>
        <label className="flex items-center gap-2 text-[13px] text-slate-300">
          <input type="checkbox" className="h-4 w-4 accent-rose-500" checked={!!d.pain} onChange={(e) => set({ pain: e.target.checked })} />
          Ból, który zmienia sposób biegu
        </label>
        <p className="text-[11px] leading-snug text-slate-500">
          Baza: tętno {b.rhr != null ? `${Math.round(b.rhr)} bpm` : '— (min. 5 pomiarów z 2 tygodni)'}{b.rhr != null && !b.rhrAuto ? ' (ręcznie)' : ''} · HRV {b.hrv != null ? `${Math.round(b.hrv)} ms` : '—'}{b.hrv != null && !b.hrvAuto ? ' (ręcznie)' : ''}.
          Alarm: tętno ≥ baza +{RHR_DELTA} przez 3 dni, HRV &lt; {Math.round(HRV_DROP * 100)}% bazy, ból.
        </p>
        <details>
          <summary className="cursor-pointer list-none text-xs font-semibold text-orange-300">Ustaw bazę ręcznie ▾</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <NumberField label="Baza tętna" suffix="bpm" decimal={false} value={typeof state.settings.rhrBase === 'number' ? state.settings.rhrBase : null}
              onChange={(v) => store.update((s) => setSetting(s, 'rhrBase', v))} placeholder="auto" />
            <NumberField label="Baza HRV" suffix="ms" decimal={false} value={typeof state.settings.hrvBase === 'number' ? state.settings.hrvBase : null}
              onChange={(v) => store.update((s) => setSetting(s, 'hrvBase', v))} placeholder="auto" />
          </div>
        </details>
      </Card>
    </>
  )
}
