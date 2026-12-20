import { useMemo } from 'react'
import { Bar, Card, SectionTitle, Stat } from '../components/ui'
import { byPhase, byType, deloadWeeks, mergeKeys, overall, type GroupRow } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtKm, fmtPct } from '../lib/format'
import { todayIso } from '../lib/model'
import { seed } from '../lib/store'

export function SummaryView() {
  const { trainings, logs, weeks } = useDerived()
  const today = todayIso()
  const d = useMemo(() => {
    const phases = mergeKeys(seed.summary.phases, trainings.map((t) => t.phase))
    const types = mergeKeys(seed.summary.types, trainings.map((t) => t.type), ['Mecz'])
    return {
      o: overall(trainings, logs, today),
      ph: byPhase(trainings, logs, phases),
      ty: byType(trainings, logs, types),
      deload: deloadWeeks(weeks),
    }
  }, [trainings, logs, weeks, today])
  const o = d.o

  return (
    <div className="pt-2">
      <p className="px-1 text-xs leading-relaxed text-slate-400">{seed.summary.intro}</p>

      <Card className="mt-3 p-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">% ukończonych z planu do dziś</div>
            <div className="text-4xl font-extrabold tabular-nums text-orange-300">{fmtPct(o.pctToDate)}</div>
          </div>
          <div className="text-right text-xs text-slate-400 tabular-nums">
            {o.tak} z {o.plannedToDate} do dziś<br />{fmtPct(o.pctTak)} całego planu
          </div>
        </div>
        <Bar className="mt-3 h-2" parts={[
          { value: o.tak, className: 'bg-emerald-500' },
          { value: o.czesc, className: 'bg-amber-400' },
          { value: o.nie, className: 'bg-rose-500' },
          { value: o.noEntry, className: 'bg-slate-700' },
        ]} />
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <Legend c="bg-emerald-500" l={`Tak ${o.tak}`} />
          <Legend c="bg-amber-400" l={`Częściowo ${o.czesc}`} />
          <Legend c="bg-rose-500" l={`Nie ${o.nie}`} />
          <Legend c="bg-slate-700" l={`Bez wpisu ${o.noEntry}`} />
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Zaplanowane treningi" value={o.planned} sub="biegi + siłownia" />
        <Stat label="Zaplanowane do dziś" value={o.plannedToDate} />
        <Stat label="Km wykonane" value={fmtKm(o.kmDone)} sub={`z ${fmtKm(o.kmPlan)} km planu`} accent="text-emerald-300" />
        <Stat label="Regeneracja" value={`${o.regenDone}/${o.regenPlanned}`} sub="zrobiona / zaplanowana" />
        <Stat label="% Tak / zaplanowane" value={fmtPct(o.pctTak)} />
        <Stat label="Tygodnie odciążenia" value={d.deload} />
      </div>

      <SectionTitle>Według faz</SectionTitle>
      <div className="space-y-2">{d.ph.map((r) => <GroupCard key={r.key} r={r} />)}</div>

      <SectionTitle>Według rodzaju treningu</SectionTitle>
      <div className="space-y-2">{d.ty.map((r) => <GroupCard key={r.key} r={r} />)}</div>

      <p className="mt-4 px-1 text-xs text-slate-500">{seed.summary.deloadNote}</p>
    </div>
  )
}

function Legend({ c, l }: { c: string; l: string }) {
  return <span className="inline-flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${c}`} />{l}</span>
}

function GroupCard({ r }: { r: GroupRow }) {
  return (
    <Card className="p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold text-slate-100">{r.key}</span>
        <span className="text-sm font-bold tabular-nums text-orange-300">{fmtPct(r.pctTak)}</span>
      </div>
      <Bar className="mt-2" parts={[
        { value: r.tak, className: 'bg-emerald-500' },
        { value: r.czesc, className: 'bg-amber-400' },
        { value: r.nie, className: 'bg-rose-500' },
        { value: Math.max(r.planned - r.tak - r.czesc - r.nie, 0), className: 'bg-slate-700' },
      ]} />
      <div className="mt-2 grid grid-cols-6 gap-1 text-center text-[11px] tabular-nums">
        <Cell l="Plan" v={r.planned} />
        <Cell l="Tak" v={r.tak} c="text-emerald-300" />
        <Cell l="Częśc." v={r.czesc} c="text-amber-300" />
        <Cell l="Nie" v={r.nie} c="text-rose-300" />
        <Cell l="Km plan" v={fmtKm(r.kmPlan)} />
        <Cell l="Km wyk." v={fmtKm(r.kmDone)} c="text-emerald-300" />
      </div>
    </Card>
  )
}

function Cell({ l, v, c }: { l: string; v: string | number; c?: string }) {
  return (
    <div>
      <div className={`text-[13px] font-bold ${c ?? 'text-slate-100'}`}>{v}</div>
      <div className="text-[10px] text-slate-500">{l}</div>
    </div>
  )
}
