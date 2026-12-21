import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, StatusPill, TypeBadge, WeekTypeBadge, cx } from '../components/ui'
import { weekRows } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { ZoneText } from '../components/Workout'
import { fmtDate, fmtKm } from '../lib/format'
import { mondayOf, todayIso } from '../lib/model'
import type { Training } from '../lib/types'
import { TYPES, TrainingSheet, type Preset, type SheetTarget } from './TrainingSheet'

export interface Filters {
  week: string
  phase: string
  type: string
  status: string
  shoe: string
}
export const EMPTY_FILTERS: Filters = { week: '', phase: '', type: '', status: '', shoe: '' }

function Chip({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const active = value !== ''
  const shown = active ? options.find((o) => o.value === value)?.label ?? value : label
  return (
    <label
      className={cx(
        'relative inline-flex shrink-0 items-center gap-1 rounded-full py-1.5 pl-3 pr-2.5 text-[13px] font-semibold ring-1',
        active ? 'bg-orange-500 text-slate-950 ring-orange-400' : 'bg-slate-800/80 text-slate-300 ring-white/10',
      )}
    >
      <span className="max-w-[11rem] truncate">{shown}</span>
      <svg width="10" height="10" viewBox="0 0 12 8" className="opacity-70"><path d="M1 1l5 5 5-5" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
      {/* natywny select (wygodny na telefonie), niewidoczny nad chipem */}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
        <option value="">{label}: wszystkie</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

export function TrainingsView({ filters, setFilters }: { filters: Filters; setFilters: (f: Filters) => void }) {
  const { trainings, logs, weeks, shoes } = useDerived()
  const [target, setTarget] = useState<SheetTarget | null>(null)
  const [addMenu, setAddMenu] = useState(false)
  const today = todayIso()
  const thisMonday = mondayOf(today)
  const scrolled = useRef(false)

  const weekStats = useMemo(() => new Map(weekRows(weeks, trainings, logs).map((r) => [r.meta.week, r])), [weeks, trainings, logs])

  const filtered = useMemo(() => trainings.filter((t) => {
    if (filters.week !== '' && String(t.week) !== filters.week) return false
    if (filters.phase && t.phase !== filters.phase) return false
    if (filters.type && t.type !== filters.type) return false
    if (filters.shoe && t.shoe !== filters.shoe) return false
    if (filters.status) {
      const s = logs[t.id]?.status ?? ''
      if (filters.status === 'brak' ? s !== '' : s !== filters.status) return false
    }
    return true
  }), [trainings, logs, filters])

  const groups = useMemo(() => {
    const m = new Map<string, Training[]>()
    for (const t of filtered) {
      const k = t.week == null ? '–' : String(t.week)
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(t)
    }
    return [...m.entries()]
  }, [filtered])

  const currentWeek = weeks.find((w) => w.monday === thisMonday)?.week
  const anyFilter = Object.values(filters).some((v) => v !== '')

  const scrollToToday = (smooth = true) => {
    const el = document.querySelector(`[data-date="${today}"]`) ?? (currentWeek != null ? document.getElementById(`wk-${currentWeek}`) : null)
      ?? [...document.querySelectorAll<HTMLElement>('[data-date]')].find((e) => (e.dataset.date ?? '') >= today)
    if (!el) return
    const y = el.getBoundingClientRect().top + window.scrollY - 130
    window.scrollTo({ top: Math.max(y, 0), behavior: smooth ? 'smooth' : 'auto' })
  }
  useEffect(() => {
    if (!scrolled.current && !anyFilter) {
      scrolled.current = true
      requestAnimationFrame(() => scrollToToday(false))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const set = (k: keyof Filters) => (v: string) => setFilters({ ...filters, [k]: v })
  const phases = Array.from(new Set(trainings.map((t) => t.phase))).filter(Boolean)
  const types = Array.from(new Set([...TYPES, ...trainings.map((t) => t.type)])).filter((t) => trainings.some((x) => x.type === t))
  const shoeNames = Array.from(new Set(['—', ...shoes.map((s) => s.name), ...trainings.map((t) => t.shoe)]))

  const openCreate = (preset: Preset) => {
    setAddMenu(false)
    const wk = filters.week !== '' ? weeks.find((w) => String(w.week) === filters.week) : undefined
    const date = wk?.monday && wk.monday > today ? wk.monday : today
    setTarget({ mode: 'create', preset, date })
  }

  return (
    <div>
      <div className="sticky top-[calc(env(safe-area-inset-top)+52px)] z-20 -mx-4 bg-slate-950 px-4 pb-2 pt-1">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip label="Tydzień" value={filters.week} onChange={set('week')}
            options={weeks.map((w) => ({ value: String(w.week), label: `Tydz. ${w.week} · ${fmtDate(w.monday)}${w.week === currentWeek ? ' (teraz)' : ''}` }))} />
          <Chip label="Faza" value={filters.phase} onChange={set('phase')} options={phases.map((p) => ({ value: p, label: p }))} />
          <Chip label="Typ" value={filters.type} onChange={set('type')} options={types.map((p) => ({ value: p, label: p }))} />
          <Chip label="Status" value={filters.status} onChange={set('status')}
            options={[{ value: 'Tak', label: 'Tak' }, { value: 'Częściowo', label: 'Częściowo' }, { value: 'Nie', label: 'Nie' }, { value: 'brak', label: 'Bez wpisu' }]} />
          <Chip label="Buty" value={filters.shoe} onChange={set('shoe')} options={shoeNames.map((p) => ({ value: p, label: p === '—' ? '— (bez butów)' : p }))} />
          {anyFilter && (
            <button onClick={() => setFilters(EMPTY_FILTERS)} className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold text-orange-300">Wyczyść</button>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
          <span>{filtered.length} pozycji</span>
          {!anyFilter && <button onClick={() => scrollToToday()} className="font-semibold text-orange-300">↓ Dziś</button>}
        </div>
      </div>

      {groups.length === 0 && <p className="mt-10 text-center text-sm text-slate-400">Brak treningów dla wybranych filtrów.</p>}

      {groups.map(([wk, list]) => {
        const ws = weekStats.get(Number(wk))
        const meta = ws?.meta
        return (
          <section key={wk} id={`wk-${wk}`} className="scroll-mt-32">
            <div className="mt-5 mb-2 flex items-center gap-2 px-1">
              <h3 className={cx('text-sm font-extrabold', Number(wk) === currentWeek ? 'text-orange-300' : 'text-slate-100')}>Tydz. {wk}</h3>
              {meta && <span className="text-xs text-slate-500">{fmtDate(meta.monday)} · {meta.phase}</span>}
              {meta && meta.weekType !== 'Budowa' && <WeekTypeBadge type={meta.weekType} />}
              {ws && (
                <span className="ml-auto text-[11px] tabular-nums text-slate-400">
                  {fmtKm(ws.kmDone)}/{fmtKm(ws.kmPlan)} km · {ws.tak}/{ws.planned} ✓
                </span>
              )}
            </div>
            <div className="space-y-2">
              {list.map((t) => <TrainingCard key={t.id} t={t} today={today} log={logs[t.id]} onOpen={() => setTarget({ mode: 'edit', id: t.id })} />)}
            </div>
          </section>
        )
      })}

      {/* + Dodaj */}
      <div className="fixed right-4 z-30 bottom-[calc(env(safe-area-inset-bottom)+76px)] flex flex-col items-end gap-2">
        {addMenu && (
          <Card className="flex flex-col p-1.5 shadow-xl">
            {(['Trening', 'Mecz', 'Regeneracja'] as Preset[]).map((p) => (
              <button key={p} onClick={() => openCreate(p)} className="rounded-xl px-4 py-2.5 text-left text-sm font-semibold text-slate-100 hover:bg-slate-800">+ {p}</button>
            ))}
          </Card>
        )}
        <Button variant="primary" className="rounded-full px-5 py-3 shadow-lg shadow-orange-500/20" onClick={() => setAddMenu((v) => !v)}>
          {addMenu ? '✕ Zamknij' : '+ Dodaj'}
        </Button>
      </div>

      <TrainingSheet target={target} onClose={() => setTarget(null)} onCreated={(id) => setTarget({ mode: 'edit', id, tab: 'plan' })} />
    </div>
  )
}

const NO_ZONES: never[] = []

function firstLine(s: string) {
  return s.split('\n')[0]
}

function TrainingCard({ t, log, today, onOpen }: { t: Training; log?: { status?: string | null; km?: number | null; hr?: number | null; notes?: string }; today: string; onOpen: () => void }) {
  const isToday = t.date === today
  const past = (t.date ?? '') < today
  return (
    <Card onClick={onOpen} className={cx('p-3', isToday && 'ring-2 ring-orange-400/70', t.type === 'Regeneracja' && 'opacity-80')}>
      <div data-date={t.date ?? ''} className="flex items-center gap-2">
        <span className={cx('text-sm font-bold tabular-nums', isToday ? 'text-orange-300' : 'text-slate-100')}>
          {t.day} {fmtDate(t.date)}
        </span>
        <TypeBadge type={t.type} />
        {t.custom && <span className="text-[10px] font-bold uppercase text-sky-300">nowy</span>}
        <span className="ml-auto">
          {t.type === 'Mecz' ? null : <StatusPill status={log?.status as never} />}
        </span>
      </div>
      <p className={cx('mt-1.5 line-clamp-2 text-[13.5px] leading-snug', past && !log?.status ? 'text-slate-400' : 'text-slate-300')}><ZoneText text={firstLine(t.desc)} zones={NO_ZONES} showBpm={false} /></p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums text-slate-400">
        {t.kmPlan != null && <span><b className="text-slate-200">{fmtKm(t.kmPlan)}</b> km</span>}
        {t.minutes != null && <span>{t.minutes} min</span>}
        {t.shoe && t.shoe !== '—' && <span className="truncate">👟 {t.shoe}</span>}
        {(log?.km != null || log?.hr != null) && (
          <span className="ml-auto font-semibold text-emerald-300">
            {log?.km != null && `${fmtKm(log.km, 2)} km`}{log?.km != null && log?.hr != null && ' · '}{log?.hr != null && `${log.hr} bpm`}
          </span>
        )}
      </div>
      {log?.notes && <p className="mt-1 truncate text-[12px] italic text-slate-500">„{log.notes}”</p>}
    </Card>
  )
}
