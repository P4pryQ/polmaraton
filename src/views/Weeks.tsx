import { useEffect, useMemo, useState } from 'react'
import { Bar, Button, Card, SelectField, TextArea, TextField, WEEKTYPE_BORDER, WeekTypeBadge, cx } from '../components/ui'
import { weekRows, type WeekRow } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtKm, fmtPct } from '../lib/format'
import { seed, store } from '../lib/store'
import { applyWeekToTrainings, mondayOf, restoreWeek, setWeek, todayIso } from '../lib/model'
import type { WeekMeta } from '../lib/types'

const WEEK_TYPES = ['Budowa', 'ODCIĄŻENIE', 'TEST', 'TAPER', 'ZAWODY']

export function WeeksView({ onOpenWeek }: { onOpenWeek: (week: number) => void }) {
  const { weeks, trainings, logs } = useDerived()
  const rows = useMemo(() => weekRows(weeks, trainings, logs), [weeks, trainings, logs])
  const thisMonday = mondayOf(todayIso())
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    document.getElementById('week-current')?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <div className="pt-2">
      <p className="px-1 pb-2 text-xs leading-relaxed text-slate-400">{seed.weeksMeta.intro} Dotknij tygodnia, żeby zobaczyć szczegóły i edytować.</p>
      <Card className="divide-y divide-white/5 overflow-hidden">
        {rows.map((r) => (
          <WeekLine key={r.meta.week} r={r} current={r.meta.monday === thisMonday} open={open === r.meta.week}
            onToggle={() => setOpen(open === r.meta.week ? null : r.meta.week)} onOpenWeek={onOpenWeek} />
        ))}
      </Card>
    </div>
  )
}

function WeekLine({ r, current, open, onToggle, onOpenWeek }: { r: WeekRow; current: boolean; open: boolean; onToggle: () => void; onOpenWeek: (w: number) => void }) {
  const w = r.meta
  const rest = Math.max(r.planned - r.tak - r.czesc - r.nie, 0)
  return (
    <div id={current ? 'week-current' : undefined} className={cx('border-l-4', WEEKTYPE_BORDER[w.weekType] ?? 'border-l-transparent', current && 'bg-orange-500/[0.06]')}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <div className="w-9 shrink-0 text-center">
          <div className={cx('text-base font-extrabold leading-none tabular-nums', current ? 'text-orange-300' : 'text-slate-100')}>{w.week}</div>
          <div className="mt-0.5 text-[10px] tabular-nums text-slate-500">{fmtDate(w.monday)}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold text-slate-200">{w.focus || w.block || w.phase}</span>
            {w.weekType && w.weekType !== 'Budowa' && <WeekTypeBadge type={w.weekType} />}
          </div>
          <Bar className="mt-1.5" parts={[
            { value: r.tak, className: 'bg-emerald-500' },
            { value: r.czesc, className: 'bg-amber-400' },
            { value: r.nie, className: 'bg-rose-500' },
            { value: rest, className: 'bg-slate-700' },
          ]} />
        </div>
        <div className="w-[76px] shrink-0 text-right tabular-nums">
          <div className="text-[13px] font-bold text-slate-100">{fmtKm(r.kmDone)}<span className="text-slate-500">/{fmtKm(r.kmPlan)}</span></div>
          <div className="text-[10.5px] text-slate-400">{fmtPct(r.pct)} · <span className={cx((r.change ?? 0) > 0.1 ? 'text-orange-300' : (r.change ?? 0) < -0.1 ? 'text-sky-300' : '')}>{fmtPct(r.change, true)}</span></div>
        </div>
      </button>
      {open && <WeekDetails r={r} onOpenWeek={onOpenWeek} />}
    </div>
  )
}

function WeekDetails({ r, onOpenWeek }: { r: WeekRow; onOpenWeek: (w: number) => void }) {
  const { state } = useDerived()
  const [edit, setEdit] = useState(false)
  const [apply, setApply] = useState(true)
  const w = r.meta
  const edited = !!state.weekEdits[w.week]
  const phases = seed.summary.phases
  const patch = (p: Partial<WeekMeta>) =>
    store.update((s) => {
      let n = setWeek(seed, s, w.week, p)
      if (apply && (p.weekType !== undefined || p.phase !== undefined)) n = applyWeekToTrainings(seed, n, { ...w, ...p })
      return n
    })

  return (
    <div className="space-y-2 px-3 pb-3 text-[12.5px] text-slate-300">
      <div className="grid grid-cols-4 gap-1 text-center tabular-nums">
        {[['Plan', r.planned, ''], ['Tak', r.tak, 'text-emerald-300'], ['Częśc.', r.czesc, 'text-amber-300'], ['Nie', r.nie, 'text-rose-300']].map(([l, v, c]) => (
          <div key={l as string} className="rounded-lg bg-slate-800/60 py-1"><div className={cx('text-sm font-bold', (c as string) || 'text-slate-100')}>{v}</div><div className="text-[10px] text-slate-500">{l}</div></div>
        ))}
      </div>
      <Row k="Faza / blok" v={`${w.phase}${w.block ? ' · ' + w.block : ''}`} />
      <Row k="Km plan (bez meczów)" v={`${fmtKm(r.kmPlan)} km`} />
      <Row k="Km mecze (szac.)" v={`${fmtKm(r.kmMatches)} km`} />
      <Row k="Zmiana km (z meczami)" v={fmtPct(r.change, true)} />
      {w.notes && <p className="text-slate-400">{w.notes}</p>}
      <div className="flex gap-2 pt-1">
        <Button variant="primary" className="flex-1 py-2" onClick={() => onOpenWeek(w.week)}>Treningi tygodnia →</Button>
        <Button className="py-2" onClick={() => setEdit(!edit)}>{edit ? 'Zamknij' : 'Edytuj'}</Button>
      </div>
      {edit && (
        <div className="space-y-3 rounded-xl bg-slate-800/40 p-3 ring-1 ring-white/5">
          <div className="grid grid-cols-2 gap-2">
            <SelectField label="Typ tygodnia" value={w.weekType || 'Budowa'} onChange={(v) => patch({ weekType: v })} options={WEEK_TYPES} />
            <SelectField label="Faza" value={w.phase} onChange={(v) => patch({ phase: v })} options={phases} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input type="checkbox" className="accent-orange-500" checked={apply} onChange={(e) => setApply(e.target.checked)} />
            Ustaw też typ tygodnia i fazę w treningach tego tygodnia
          </label>
          <TextField label="Blok" value={w.block} onChange={(v) => patch({ block: v })} />
          <TextField label="Akcent tygodnia" value={w.focus} onChange={(v) => patch({ focus: v })} />
          <TextArea label="Uwagi" rows={2} value={w.notes} onChange={(v) => patch({ notes: v })} />
          <Button className="w-full" disabled={!edited} onClick={() => store.updateUndoable(`Tydzień ${w.week}: przywrócono z Excela`, (s) => restoreWeek(s, w.week))}>↺ Przywróć tydzień z Excela</Button>
        </div>
      )}
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{k}</span>
      <span className="text-right font-medium tabular-nums">{v || '–'}</span>
    </div>
  )
}
