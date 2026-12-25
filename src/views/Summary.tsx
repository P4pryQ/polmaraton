import { useMemo } from 'react'
import { Bar, Card, SectionTitle, Stat, cx } from '../components/ui'
import { TimeLineChart, WeeklyKmChart, CHART_COLORS } from '../components/Charts'
import { baselines, isEasy, trainingLoad, HRV_DROP, LOAD_DANGER, LOAD_HIGH, LOAD_LOW, RHR_DELTA, type LoadLevel, type TrainingLoad } from '../lib/analysis'
import { weekRows } from '../lib/calc'
import { fmtMs } from '../lib/format'
import { mondayOf } from '../lib/model'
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
      load: trainingLoad(trainings, logs, today),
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
        <Stat label="Km wykonane" value={fmtKm(o.kmDone)} sub={`z ${fmtKm(o.kmPlan)} km planu`} accent="text-emerald-300" />
        <Stat label="Regeneracja" value={`${o.regenDone}/${o.regenPlanned}`} sub="zrobiona / zaplanowana" />
        <Stat label="Tygodnie odciążenia" value={d.deload} />
      </div>

      <SectionTitle>Obciążenie treningowe</SectionTitle>
      <LoadCard load={d.load} />

      <FormCharts />

      <SectionTitle>Według faz</SectionTitle>
      <div className="space-y-2">{d.ph.map((r) => <GroupCard key={r.key} r={r} />)}</div>

      <SectionTitle>Według rodzaju treningu</SectionTitle>
      <div className="space-y-2">{d.ty.map((r) => <GroupCard key={r.key} r={r} />)}</div>

      <p className="mt-4 px-1 text-xs text-slate-500">{seed.summary.deloadNote}</p>
    </div>
  )
}

const LEVEL: Record<LoadLevel, { label: string; cls: string }> = {
  none: { label: 'brak danych', cls: 'text-slate-400' },
  low: { label: 'niskie', cls: 'text-sky-300' },
  ok: { label: 'w normie', cls: 'text-emerald-300' },
  high: { label: 'wysokie', cls: 'text-amber-300' },
  danger: { label: 'za duży skok', cls: 'text-rose-300' },
}
const fmtRatio = (v: number | null) => (v == null ? '—' : v.toFixed(2).replace('.', ','))

/** ACWR: 7 dni względem średniej z 28 dni, ze skalą 0,5–2,0 i strefą bezpieczną 0,8–1,3. */
export function LoadCard({ load, compact }: { load: TrainingLoad; compact?: boolean }) {
  const main = load.ratioRpe ?? load.ratio
  const pos = (v: number) => `${Math.min(Math.max((v - 0.5) / 1.5, 0), 1) * 100}%`
  const lv = LEVEL[load.level]
  return (
    <Card className={cx('p-4', load.level === 'danger' && 'ring-rose-500/40', load.level === 'high' && 'ring-amber-400/40')}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">7 dni ÷ średnia z 28 dni</div>
          <div className={cx('text-3xl font-extrabold tabular-nums', lv.cls)}>{fmtRatio(main)}</div>
        </div>
        <div className={cx('text-right text-sm font-bold', lv.cls)}>{lv.label}</div>
      </div>
      {main != null && (
        <div className="relative mt-3 h-2 rounded-full bg-slate-800">
          <div className="absolute inset-y-0 rounded-full bg-emerald-500/30" style={{ left: pos(LOAD_LOW), right: `calc(100% - ${pos(LOAD_HIGH)})` }} />
          <div className="absolute inset-y-0 rounded-full bg-amber-400/25" style={{ left: pos(LOAD_HIGH), right: `calc(100% - ${pos(LOAD_DANGER)})` }} />
          <div className="absolute -top-1 h-4 w-1.5 -translate-x-1/2 rounded-full bg-slate-100" style={{ left: pos(main) }} />
        </div>
      )}
      <p className="mt-2 text-xs text-slate-300">{load.text}</p>
      {!compact && (
        <div className="mt-2 space-y-0.5 text-[11px] tabular-nums text-slate-500">
          <div>Km: {String(load.acuteKm).replace('.', ',')} w 7 dni · średnio {String(load.chronicKm).replace('.', ',')}/tydz. (ACWR {fmtRatio(load.ratio)})</div>
          {load.ratioRpe != null && <div>Wysiłek (RPE × min): {load.acuteRpe} w 7 dni · średnio {load.chronicRpe}/tydz. (ACWR {fmtRatio(load.ratioRpe)}) – decyduje o ocenie</div>}
          {load.ratioRpe == null && <div>Wpisuj RPE przy treningach, a ocena uwzględni też intensywność, nie tylko km.</div>}
          <div>Bezpiecznie 0,8–1,3. Powyżej 1,5 wyraźnie rośnie ryzyko przeciążenia.</div>
        </div>
      )}
      <details className="mt-2">
        <summary className="cursor-pointer list-none text-[11px] font-semibold text-slate-400">Z czego to jest liczone? ▾</summary>
        <div className="mt-1 space-y-1 text-[11px] text-slate-400">
          <p>Suma z ostatnich 7 dni (z dzisiejszym) ÷ średnia tygodniowa, czyli suma z 28 dni podzielona przez 4. Wynik 1,00 = trenujesz tyle co zwykle.</p>
          <p>{load.ratioRpe != null
            ? 'Teraz liczone z wysiłku: RPE × minuty każdego treningu. Treningi bez wpisanego RPE są pomijane.'
            : 'Liczone z km w Twoich wpisach. Od 4 treningów z RPE w ciągu 28 dni decyduje wysiłek: RPE × minuty.'}</p>
          <p>Przy historii krótszej niż 4 tygodnie wynik bywa zawyżony.</p>
        </div>
      </details>
    </Card>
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

function FormCharts() {
  const { trainings, logs, weeks, state } = useDerived()
  const today = todayIso()
  const rows = useMemo(() => weekRows(weeks, trainings, logs), [weeks, trainings, logs])
  const cur = weeks.find((w) => w.monday === mondayOf(today))?.week
  const easy = trainings.filter((t) => isEasy(t) && t.date && t.date <= today && logs[t.id])
  const hrPts = easy.filter((t) => logs[t.id].hr).map((t) => {
    const l = logs[t.id]
    return { date: t.date!, y: l.hr!, sub: l.timeSec && l.km ? `${fmtMs(l.timeSec / l.km)}/km` : t.type }
  })
  const pacePts = easy.filter((t) => logs[t.id].timeSec && logs[t.id].km).map((t) => {
    const l = logs[t.id]
    return { date: t.date!, y: l.timeSec! / l.km!, sub: l.hr ? `${l.hr} bpm` : undefined }
  })
  const b = baselines(state.daily, state.settings, today)
  const rhrPts = Object.entries(state.daily).filter(([, v]) => v.rhr != null).map(([d, v]) => ({ date: d, y: v.rhr! }))
  const hrvPts = Object.entries(state.daily).filter(([, v]) => v.hrv != null).map(([d, v]) => ({ date: d, y: v.hrv! }))

  return (
    <>
      <SectionTitle>Kilometry tygodniowo</SectionTitle>
      <Card className="p-3"><WeeklyKmChart rows={rows} currentWeek={cur} /></Card>

      <SectionTitle>Tętno na spokojnych biegach</SectionTitle>
      <Card className="p-3">
        <TimeLineChart points={hrPts} unit="bpm" emptyText="Wpisz średnie tętno po spokojnych biegach – spadek tętna przy podobnym tempie oznacza rosnącą formę."
          refs={[{ y: 155, label: 'Górna granica Z2 (155)', color: CHART_COLORS.warn }]} />
      </Card>

      <SectionTitle>Tempo spokojnych biegów</SectionTitle>
      <Card className="p-3">
        <TimeLineChart points={pacePts} unit="/km" fmt={fmtMs} invertNote="Niżej = szybciej" emptyText="Wpisuj czas treningu i km – tempo policzy się samo." />
      </Card>

      <SectionTitle>Tętno spoczynkowe</SectionTitle>
      <Card className="p-3">
        <TimeLineChart points={rhrPts} unit="bpm" emptyText="Wpisuj poranne tętno na ekranie Dziś."
          refs={b.rhr != null ? [{ y: b.rhr, label: `Baza ${Math.round(b.rhr)}` }, { y: b.rhr + RHR_DELTA, label: `Alarm +${RHR_DELTA}`, color: CHART_COLORS.warn }] : []} />
      </Card>

      <SectionTitle>HRV</SectionTitle>
      <Card className="p-3">
        <TimeLineChart points={hrvPts} unit="ms" emptyText="Wpisuj poranne HRV na ekranie Dziś."
          refs={b.hrv != null ? [{ y: b.hrv, label: `Baza ${Math.round(b.hrv)}` }, { y: b.hrv * HRV_DROP, label: `Próg ${Math.round(HRV_DROP * 100)}%`, color: CHART_COLORS.warn }] : []} />
      </Card>
    </>
  )
}
