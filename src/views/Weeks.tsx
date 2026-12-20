import { useEffect, useMemo, useState } from 'react'
import { Bar, Card, WEEKTYPE_BORDER, WeekTypeBadge, cx } from '../components/ui'
import { weekRows } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtKm, fmtPct } from '../lib/format'
import { seed } from '../lib/store'
import { mondayOf, todayIso } from '../lib/model'

export function WeeksView({ onOpenWeek }: { onOpenWeek: (week: number) => void }) {
  const { weeks, trainings, logs } = useDerived()
  const rows = useMemo(() => weekRows(weeks, trainings, logs), [weeks, trainings, logs])
  const thisMonday = mondayOf(todayIso())
  const [open, setOpen] = useState<number | null>(null)
  const maxKm = Math.max(...rows.map((r) => r.kmPlan + r.kmMatches), 1)

  useEffect(() => {
    document.getElementById('week-current')?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <div className="space-y-2 pt-2">
      <p className="px-1 pb-1 text-xs leading-relaxed text-slate-400">{seed.weeksMeta.intro}</p>
      {rows.map((r) => {
        const w = r.meta
        const cur = w.monday === thisMonday
        const total = r.kmPlan + r.kmMatches
        return (
          <Card key={w.week} className={cx('border-l-4 p-3', WEEKTYPE_BORDER[w.weekType] ?? 'border-l-slate-700', cur && 'ring-2 ring-orange-400/60')}>
            <div id={cur ? 'week-current' : undefined} className="flex items-center gap-2" onClick={() => setOpen(open === w.week ? null : w.week)}>
              <div className="w-12 shrink-0">
                <div className={cx('text-lg font-extrabold leading-none tabular-nums', cur ? 'text-orange-300' : 'text-slate-50')}>{w.week}</div>
                <div className="text-[10px] text-slate-500">{fmtDate(w.monday)}</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-slate-200">{w.focus || w.block || w.phase}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span>{w.phase}</span>
                  {w.weekType && w.weekType !== 'Budowa' && <WeekTypeBadge type={w.weekType} />}
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-sm font-bold text-slate-100">{fmtKm(r.kmDone)}<span className="text-slate-500">/{fmtKm(r.kmPlan)}</span></div>
                <div className="text-[11px] text-slate-400">km · {fmtPct(r.pct)}</div>
              </div>
            </div>
            {/* objętość tygodnia względem szczytu planu */}
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div className="bg-slate-500" style={{ width: `${(r.kmPlan / maxKm) * 100}%` }} />
              <div className="bg-rose-400/70" style={{ width: `${(r.kmMatches / maxKm) * 100}%` }} />
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px] tabular-nums">
              <Mini label="Plan" v={r.planned} />
              <Mini label="Tak" v={r.tak} c="text-emerald-300" />
              <Mini label="Częśc." v={r.czesc} c="text-amber-300" />
              <Mini label="Nie" v={r.nie} c="text-rose-300" />
            </div>
            <Bar className="mt-2" parts={[
              { value: r.tak, className: 'bg-emerald-500' },
              { value: r.czesc, className: 'bg-amber-400' },
              { value: r.nie, className: 'bg-rose-500' },
              { value: Math.max(r.planned - r.tak - r.czesc - r.nie, 0), className: 'bg-slate-700' },
            ]} />
            {open === w.week && (
              <div className="mt-3 space-y-1.5 border-t border-white/5 pt-3 text-[12.5px] text-slate-300">
                <Row k="Blok" v={w.block} />
                <Row k="Akcent" v={w.focus} />
                <Row k="Km plan (bez meczów)" v={`${fmtKm(r.kmPlan)} km`} />
                <Row k="Km mecze (szac.)" v={`${fmtKm(r.kmMatches)} km`} />
                <Row k="Razem z meczami" v={`${fmtKm(total)} km`} />
                <Row k="Zmiana km (z meczami)" v={fmtPct(r.change, true)} />
                {w.notes && <p className="pt-1 text-slate-400">{w.notes}</p>}
                <button onClick={() => onOpenWeek(w.week)} className="pt-1 text-sm font-semibold text-orange-300">Pokaż treningi tygodnia →</button>
              </div>
            )}
            {open !== w.week && (
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                <span>Zmiana km: <b className={cx('tabular-nums', (r.change ?? 0) > 0.1 ? 'text-orange-300' : (r.change ?? 0) < -0.1 ? 'text-sky-300' : 'text-slate-300')}>{fmtPct(r.change, true)}</b></span>
                <button onClick={() => onOpenWeek(w.week)} className="font-semibold text-orange-300/90">Treningi →</button>
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function Mini({ label, v, c }: { label: string; v: number; c?: string }) {
  return (
    <div className="rounded-lg bg-slate-800/60 py-1">
      <div className={cx('text-sm font-bold', c ?? 'text-slate-100')}>{v}</div>
      <div className="text-[10px] text-slate-500">{label}</div>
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
