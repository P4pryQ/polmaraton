import { useMemo, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { WorkoutDesc, ZoneText } from '../components/Workout'
import {
  Button, Label, NumberField, Segmented, SelectField, StatusPill, TextArea, TextField, TimeField, TypeBadge, WeekTypeBadge, cx,
} from '../components/ui'
import { checkRun, isQuality, riegel, parseGoal, DEFAULT_TEST_GOAL, toEasyPatch, warningSignals, type Check } from '../lib/analysis'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtHms, fmtKm, fmtMs } from '../lib/format'
import {
  DAYS, NO_SHOE, WEEK_TYPES, addDays, addTraining, datePatch, dayFromDate, deleteTraining, duplicateTraining, mondayOf, moveTraining,
  restoreTraining, setLog, swapTrainings, todayIso, updateTraining,
} from '../lib/model'
import { seed, store } from '../lib/store'
import type { Status, Training } from '../lib/types'

export type SheetTarget = { mode: 'edit'; id: string; tab?: 'log' | 'plan' } | { mode: 'create'; preset: Preset; date?: string; week?: number | null }
export type Preset = 'Trening' | 'Mecz' | 'Regeneracja'

export const TYPES = ['Bieg spokojny', 'Bieg jakość', 'Bieg długi', 'Dom (bieg)', 'Siłownia', 'Test', 'Zawody', 'Regeneracja', 'Mecz']
const NO_TIME = new Set(['Siłownia', 'Regeneracja', 'Mecz'])

function template(preset: Preset): Omit<Training, 'id' | 'order' | 'week' | 'date' | 'day' | 'phase' | 'weekType'> {
  if (preset === 'Mecz') {
    const m = seed.trainings.find((t) => t.type === 'Mecz')
    return { type: 'Mecz', shoe: NO_SHOE, desc: m?.desc ?? 'Mecz', intensity: m?.intensity ?? '', kmPlan: m?.kmPlan ?? 8, minutes: m?.minutes ?? 90 }
  }
  if (preset === 'Regeneracja') {
    const r = seed.trainings.find((t) => t.type === 'Regeneracja')
    return { type: 'Regeneracja', shoe: NO_SHOE, desc: r?.desc ?? 'Regeneracja', intensity: r?.intensity ?? 'Bardzo lekko (Z1)', kmPlan: null, minutes: r?.minutes ?? 30 }
  }
  return { type: 'Bieg spokojny', shoe: seed.shoes.pairs[0]?.name ?? NO_SHOE, desc: '', intensity: '', kmPlan: 6, minutes: 35 }
}

export function TrainingSheet({ target, onClose, onCreated }: { target: SheetTarget | null; onClose: () => void; onCreated?: (id: string) => void }) {
  if (!target) return null
  return target.mode === 'create'
    ? <CreateSheet key={'c' + target.preset + target.date} target={target} onClose={onClose} onCreated={onCreated} />
    : <EditSheet key={target.id + (target.tab ?? '')} id={target.id} initialTab={target.tab ?? 'log'} onClose={onClose} onSwitch={onCreated} />
}

// ------------------------------------------------------------------ edycja istniejącego

function EditSheet({ id, initialTab, onClose, onSwitch }: { id: string; initialTab: 'log' | 'plan'; onClose: () => void; onSwitch?: (id: string) => void }) {
  const { trainings, logs, state, weeks, zones } = useDerived()
  const [tab, setTab] = useState<'log' | 'plan'>(initialTab)
  const [picker, setPicker] = useState(false)
  const t = trainings.find((x) => x.id === id)
  if (!t) return null
  const log = logs[id] ?? {}
  const isMatch = t.type === 'Mecz'
  const edited = !t.custom && !!state.planEdits[id]
  const today = todayIso()
  const alerts = t.date === today && isQuality(t) ? warningSignals(state.daily, state.settings, today) : []
  const L = (patch: Parameters<typeof setLog>[3]) => store.update((s) => setLog(seed, s, id, patch))

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <TypeBadge type={t.type} />
            <WeekTypeBadge type={t.weekType} />
            {t.custom && <span className="text-[11px] font-semibold text-sky-300">dodany</span>}
            {edited && <span className="text-[11px] font-semibold text-amber-300">zmieniony</span>}
          </div>
          <div className="mt-1 text-lg font-bold text-slate-50">
            {t.day} {fmtDate(t.date, true)} <span className="font-medium text-slate-400">· tydz. {t.week ?? '–'}</span>
          </div>
          <div className="mt-2 flex gap-2">
            <button disabled={!t.date} className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-200 ring-1 ring-white/10 disabled:opacity-40"
              onClick={() => t.date && store.updateUndoable(`Przesunięto na ${fmtDate(addDays(t.date, 1))}`, (s) => moveTraining(seed, s, weeks, id, addDays(t.date!, 1)))}>
              Przesuń na jutro →
            </button>
            <button disabled={!t.date} className={cx('rounded-full px-3 py-1 text-xs font-semibold ring-1 disabled:opacity-40', picker ? 'bg-orange-500 text-slate-950 ring-orange-400' : 'bg-slate-800 text-slate-200 ring-white/10')}
              onClick={() => setPicker(!picker)}>
              Zamień dzień ⇄
            </button>
          </div>
        </div>
      }
    >
      {picker && t.date && <DayPicker t={t} onDone={() => setPicker(false)} />}
      <Segmented
        className="sticky top-0 z-10 mb-4"
        value={tab}
        onChange={setTab}
        options={[{ value: 'log', label: 'Wpisz wynik' }, { value: 'plan', label: 'Edytuj plan' }]}
      />
      {tab === 'log' ? (
        <div className="space-y-4">
          {alerts.length > 0 && (
            <div className="rounded-2xl bg-rose-500/10 p-3 ring-1 ring-rose-500/30">
              <div className="text-sm font-bold text-rose-200">⚠ Sygnały ostrzegawcze</div>
              <ul className="mt-1 list-disc pl-4 text-xs text-rose-100/90">{alerts.map((a) => <li key={a.kind}>{a.text}</li>)}</ul>
              <p className="mt-1 text-xs text-rose-100/70">Zasada z planu: zamień jakość na Z2 lub odpoczynek.</p>
              <Button className="mt-2 w-full" onClick={() => store.updateUndoable('Zamieniono na spokojny Z2', (s) => updateTraining(seed, s, id, toEasyPatch(t, zones)))}>Zamień na spokojny Z2</Button>
            </div>
          )}
          <div className="rounded-2xl bg-slate-800/50 p-3 ring-1 ring-white/5">
            <WorkoutDesc desc={t.desc} zones={zones} />
            {t.intensity && (
              <p className="mt-3 rounded-xl bg-slate-900/50 px-2.5 py-2 text-[13px] font-medium leading-relaxed text-orange-200/90">
                <span className="mr-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Intensywność</span>{' '}
                <ZoneText text={t.intensity} zones={zones} showBpm={false} />
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>Plan: <b className="text-slate-200">{t.kmPlan != null ? `${fmtKm(t.kmPlan)} km` : '—'}</b></span>
              <span>Czas: <b className="text-slate-200">{t.minutes != null ? `${t.minutes} min` : '—'}</b></span>
              <span>Buty: <b className="text-slate-200">{t.shoe}</b></span>
            </div>
          </div>

          {isMatch ? (
            <p className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-200 ring-1 ring-rose-500/20">
              Mecz nie ma statusu „Wykonano” (jak w Excelu) i nie liczy się do treningów. Km wykonane wchodzą do sum km.
            </p>
          ) : (
            <div>
              <Label>Wykonano</Label>
              <Segmented<Status | ''>
                value={(log.status ?? '') as Status | ''}
                onChange={(v) => L({ status: v || null })}
                options={[
                  { value: 'Tak', label: 'Tak', activeClass: 'bg-emerald-500 text-emerald-950' },
                  { value: 'Częściowo', label: 'Częściowo', activeClass: 'bg-amber-400 text-amber-950' },
                  { value: 'Nie', label: 'Nie', activeClass: 'bg-rose-500 text-white' },
                  { value: '', label: '—', activeClass: 'bg-slate-600 text-white' },
                ]}
              />
            </div>
          )}

          {(t.type === 'Test' || t.type === 'Zawody') && (
            <TimeField optional label={t.type === 'Test' ? 'Wynik testu 10 km' : 'Wynik zawodów (półmaraton)'} placeholder={t.type === 'Test' ? 'mm:ss, np. 44:31' : 'h:mm:ss'}
              value={log.resultSec} onChange={(v) => L({ resultSec: v })} />
          )}

          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Km wykonane" suffix="km" value={log.km} onChange={(v) => L({ km: v })} />
            <NumberField label="Śr. HR" suffix="bpm" decimal={false} value={log.hr} onChange={(v) => L({ hr: v })} />
          </div>
          {t.kmPlan != null && log.km == null && (
            <button className="-mt-2 text-xs font-semibold text-orange-300" onClick={() => L({ km: t.kmPlan })}>
              ↳ wpisz km z planu ({fmtKm(t.kmPlan)})
            </button>
          )}
          {!NO_TIME.has(t.type) && (
            <TimeField optional label="Czas całego treningu" placeholder="h:mm:ss lub mm:ss" value={log.timeSec} onChange={(v) => L({ timeSec: v })} />
          )}
          <EffortPicker rpe={log.rpe ?? null} feel={log.feel ?? null} onChange={L} />
          <RunCheckBox t={t} />
          <TextArea label="Notatki" rows={3} value={log.notes ?? ''} onChange={(v) => L({ notes: v })} placeholder="samopoczucie, splity…" />
          <Button variant="primary" className="w-full" onClick={onClose}>Gotowe</Button>
          <p className="text-center text-[11px] text-slate-500">Zapis automatyczny (lokalnie + chmura w tle).</p>
        </div>
      ) : (
        <div className="space-y-4">
          <PlanForm value={t} onChange={(p) => store.update((s) => updateTraining(seed, s, id, p))} />
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button onClick={() => {
              let newId = ''
              store.updateUndoable('Zduplikowano trening', (s) => { const r = duplicateTraining(seed, s, id); if (!r) return s; newId = r.id; return r.state })
              if (newId) onSwitch?.(newId)
            }}>Duplikuj</Button>
            <Button variant="danger" onClick={() => {
              store.updateUndoable('Usunięto trening', (s) => deleteTraining(s, id))
              onClose()
            }}>Usuń</Button>
            {!t.custom && (
              <Button className="col-span-2" disabled={!edited} onClick={() => store.updateUndoable('Przywrócono oryginał z Excela', (s) => restoreTraining(s, id))}>
                ↺ Przywróć oryginał z Excela
              </Button>
            )}
          </div>
          <OriginalHint t={t} />
        </div>
      )}
    </Sheet>
  )
}

const VERDICT_TXT: Record<string, string> = { ok: 'w zakresie', fast: 'szybciej', slow: 'wolniej', high: 'za wysoko', low: 'niżej' }

function CheckLine({ label, c, fmt, unit }: { label: string; c: Check; fmt: (v: number) => string; unit: string }) {
  const r = c.range
  const rangeTxt = r ? (r.max === Infinity ? `${fmt(r.min)}+` : r.min === 0 ? `< ${fmt(r.max)}` : `${fmt(r.min)}–${fmt(r.max)}`) : null
  const color = c.verdict === 'ok' ? 'text-emerald-300' : c.verdict ? 'text-amber-300' : 'text-slate-300'
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-slate-400">{label}</span>
      <span className="text-right tabular-nums">
        <b className="text-slate-50">{fmt(c.value)}</b> {unit}
        {rangeTxt && <span className="text-slate-500"> · plan {rangeTxt}</span>}
        {c.verdict && <span className={cx('ml-1 font-semibold', color)}>{c.verdict === 'ok' ? '✓ ' + VERDICT_TXT.ok : `${VERDICT_TXT[c.verdict]} o ${Math.round(c.diff)}${unit === 'bpm' ? '' : ' s'}`}</span>}
      </span>
    </div>
  )
}

// ------------------------------------------------------------------ odczucia
const RPE_HINT: Record<number, string> = {
  1: 'bardzo lekko', 2: 'lekko', 3: 'swobodnie', 4: 'komfortowo', 5: 'umiarkowanie',
  6: 'wyraźny wysiłek', 7: 'ciężko', 8: 'bardzo ciężko', 9: 'prawie max', 10: 'maksymalnie',
}
const rpeColor = (v: number) =>
  v <= 3 ? 'bg-emerald-500 text-emerald-950' : v <= 5 ? 'bg-lime-400 text-lime-950' : v <= 7 ? 'bg-amber-400 text-amber-950' : v <= 8 ? 'bg-orange-500 text-orange-950' : 'bg-rose-500 text-white'
const FEELS = [
  { v: 1, e: '😫', l: 'fatalnie' }, { v: 2, e: '😕', l: 'słabo' }, { v: 3, e: '😐', l: 'ok' }, { v: 4, e: '🙂', l: 'dobrze' }, { v: 5, e: '😄', l: 'świetnie' },
]

/** Odczuwany wysiłek 1–10 i samopoczucie 1–5. Ponowne dotknięcie czyści wybór. */
function EffortPicker({ rpe, feel, onChange }: { rpe: number | null; feel: number | null; onChange: (p: { rpe?: number | null; feel?: number | null }) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <Label>Wysiłek (RPE){rpe != null && <span className="ml-1 normal-case tracking-normal text-slate-300">· {rpe} – {RPE_HINT[rpe]}</span>}</Label>
        <div className="grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
            <button key={v} type="button" aria-label={`RPE ${v}: ${RPE_HINT[v]}`} aria-pressed={rpe === v}
              onClick={() => onChange({ rpe: rpe === v ? null : v })}
              className={cx('h-10 rounded-lg text-sm font-bold tabular-nums', rpe === v ? rpeColor(v) : 'bg-slate-800 text-slate-300 ring-1 ring-white/5')}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div>
        <Label>Samopoczucie po treningu</Label>
        <div className="grid grid-cols-5 gap-1.5">
          {FEELS.map((f) => (
            <button key={f.v} type="button" aria-pressed={feel === f.v} onClick={() => onChange({ feel: feel === f.v ? null : f.v })}
              className={cx('flex flex-col items-center rounded-xl py-1.5 text-[10px] font-semibold', feel === f.v ? 'bg-orange-500/20 text-orange-200 ring-2 ring-orange-400' : 'bg-slate-800 text-slate-400 ring-1 ring-white/5')}>
              <span className="text-xl leading-none">{f.e}</span>
              <span className="mt-0.5">{f.l}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function RunCheckBox({ t }: { t: Training }) {
  const { logs } = useDerived()
  const log = logs[t.id]
  const c = checkRun(t, log)
  const isTest = t.type === 'Test' && log?.resultSec
  if (!c.pace && !c.hr && !isTest) return null
  const goal = parseGoal(t.desc) ?? DEFAULT_TEST_GOAL
  return (
    <div className="space-y-1.5 rounded-2xl bg-slate-800/40 p-3 text-[13px] ring-1 ring-white/5">
      {c.pace && <CheckLine label={t.type === 'Test' ? 'Tempo testu' : t.type === 'Zawody' ? 'Tempo zawodów' : 'Śr. tempo'} c={c.pace} fmt={fmtMs} unit="/km" />}
      {c.hr && <CheckLine label="Śr. HR" c={c.hr} fmt={(v) => String(Math.round(v))} unit="bpm" />}
      {c.note && <p className="text-[11px] text-slate-500">{c.note}</p>}
      {isTest && (
        <div className="border-t border-white/5 pt-1.5">
          <div className="flex justify-between"><span className="text-slate-400">Cel testu</span><span className="tabular-nums"><b className="text-slate-50">{fmtHms(goal).replace(/^0:/, '')}</b> · {log!.resultSec! <= goal ? <b className="text-emerald-300">osiągnięty ✓</b> : <b className="text-amber-300">wolniej o {Math.round(log!.resultSec! - goal)} s</b>}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Prognoza półmaratonu (Riegel)</span><b className="tabular-nums text-orange-300">{fmtHms(riegel(log!.resultSec!))}</b></div>
          <p className="mt-1 text-[11px] text-slate-500">Szczegóły i korekta stref: Więcej → Zawody → Testy 10 km.</p>
        </div>
      )}
    </div>
  )
}

/** Zamiana z innym dniem tego samego tygodnia (pusty dzień = przeniesienie). */
function DayPicker({ t, onDone }: { t: Training; onDone: () => void }) {
  const { trainings, weeks } = useDerived()
  const mon = mondayOf(t.date)!
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
  return (
    <div className="mb-4 rounded-2xl bg-slate-800/50 p-2 ring-1 ring-orange-400/30">
      <p className="px-1 pb-1 text-[11px] text-slate-400">Wybierz trening do zamiany albo pusty dzień, żeby przenieść.</p>
      {days.map((d) => {
        const list = trainings.filter((x) => x.date === d && x.id !== t.id)
        const self = d === t.date
        return (
          <div key={d} className="flex items-center gap-2 border-t border-white/5 px-1 py-1.5 first:border-t-0">
            <span className={cx('w-16 shrink-0 text-xs font-bold tabular-nums', self ? 'text-orange-300' : 'text-slate-300')}>{dayFromDate(d)} {fmtDate(d)}</span>
            <div className="flex flex-1 flex-wrap gap-1">
              {list.map((x) => (
                <button key={x.id} onClick={() => { store.updateUndoable(`Zamieniono z: ${x.type}`, (s) => swapTrainings(seed, s, t.id, x.id)); onDone() }}
                  className="rounded-lg bg-slate-700/70 px-2 py-1 text-[11px] font-semibold text-slate-100 hover:bg-slate-600">⇄ {x.type}</button>
              ))}
              {!list.length && !self && (
                <button onClick={() => { store.updateUndoable(`Przeniesiono na ${fmtDate(d)}`, (s) => moveTraining(seed, s, weeks, t.id, d)); onDone() }}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-orange-300 ring-1 ring-orange-400/40">→ przenieś tutaj</button>
              )}
              {self && !list.length && <span className="text-[11px] text-slate-500">(ten trening)</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function OriginalHint({ t }: { t: Training }) {
  const { state } = useDerived()
  const orig = seed.trainings.find((x) => x.id === t.id)
  const e = state.planEdits[t.id]
  if (!orig || !e) return null
  const labels: Record<string, string> = { week: 'Tydzień', date: 'Data', day: 'Dzień', phase: 'Faza', weekType: 'Typ tygodnia', type: 'Typ', shoe: 'Buty', desc: 'Opis', intensity: 'Intensywność', kmPlan: 'Km plan', minutes: 'Czas', order: 'Kolejność' }
  return (
    <div className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-100/90 ring-1 ring-amber-500/20">
      <b>Zmienione względem Excela (w Excelu było):</b>
      <ul className="mt-1 space-y-0.5">
        {Object.keys(e).filter((k) => k !== 'order').map((k) => (
          <li key={k}>{labels[k] ?? k}: <span className="text-amber-200/70">{String((orig as unknown as Record<string, unknown>)[k] ?? '—').slice(0, 60)}</span></li>
        ))}
      </ul>
    </div>
  )
}

// ------------------------------------------------------------------ formularz planu

function PlanForm({ value, onChange }: { value: Partial<Training>; onChange: (p: Partial<Training>) => void }) {
  const { weeks, shoes, trainings } = useDerived()
  const [auto, setAuto] = useState(true)
  const phases = useMemo(() => Array.from(new Set([...seed.summary.phases, ...trainings.map((t) => t.phase)])).filter(Boolean), [trainings])
  const shoeOpts = [NO_SHOE, ...shoes.map((s) => s.name)]

  return (
    <div className="space-y-3">
      <TextField label="Data" type="date" value={value.date ?? ''} onChange={(d) => onChange({ date: d || null, ...(auto ? datePatch(weeks, d || null) : {}) })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Tydzień" decimal={false} value={value.week} onChange={(v) => onChange({ week: v })} />
        <SelectField label="Faza" value={value.phase ?? ''} onChange={(v) => onChange({ phase: v })} options={phases} />
      </div>
      <SelectField label="Typ treningu" value={value.type ?? ''} onChange={(v) => onChange({ type: v })} options={TYPES} />
      <TextArea label="Opis treningu" rows={5} value={value.desc ?? ''} onChange={(v) => onChange({ desc: v })} />
      <TextField label="Intensywność" value={value.intensity ?? ''} onChange={(v) => onChange({ intensity: v })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Km plan" suffix="km" value={value.kmPlan} onChange={(v) => onChange({ kmPlan: v })} />
        <NumberField label="Czas" suffix="min" decimal={false} value={value.minutes} onChange={(v) => onChange({ minutes: v })} />
      </div>
      <SelectField label="Buty" value={value.shoe ?? NO_SHOE} onChange={(v) => onChange({ shoe: v })} options={shoeOpts} />
      <details className="rounded-xl bg-slate-800/30 px-3 py-2 ring-1 ring-white/5">
        <summary className="cursor-pointer list-none text-xs font-semibold text-slate-400">Zaawansowane (dzień, typ tygodnia) ▾</summary>
        <div className="mt-3 space-y-3 pb-1">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-orange-500" />
            Po zmianie daty ustaw automatycznie dzień, tydzień, fazę i typ tygodnia
          </label>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Dzień" value={value.day ?? ''} onChange={(v) => onChange({ day: v })} options={DAYS} />
            <SelectField label="Typ tygodnia" value={value.weekType ?? ''} onChange={(v) => onChange({ weekType: v })} options={WEEK_TYPES.map((w) => ({ value: w, label: w || '(budowa)' }))} />
          </div>
        </div>
      </details>
    </div>
  )
}

// ------------------------------------------------------------------ nowy trening

function CreateSheet({ target, onClose, onCreated }: { target: Extract<SheetTarget, { mode: 'create' }>; onClose: () => void; onCreated?: (id: string) => void }) {
  const { weeks } = useDerived()
  const [preset, setPreset] = useState<Preset>(target.preset)
  const initDate = target.date ?? todayIso()
  const [draft, setDraft] = useState<Partial<Training>>(() => ({
    date: initDate, week: target.week ?? null, phase: '', weekType: '', ...datePatch(weeks, initDate), ...template(target.preset), order: 10000,
  }))

  const switchPreset = (p: Preset) => {
    setPreset(p)
    setDraft((d) => ({ ...d, ...template(p) }))
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={<div className="text-lg font-bold text-slate-50">Dodaj do planu</div>}
      footer={
        <Button variant="primary" className="w-full" onClick={() => {
          let id = ''
          store.updateUndoable('Dodano do planu', (s) => {
            const r = addTraining(s, {
              order: 10000, week: draft.week ?? null, date: draft.date ?? null, day: draft.day ?? dayFromDate(draft.date ?? null),
              phase: draft.phase ?? '', weekType: draft.weekType ?? '', type: draft.type ?? 'Bieg spokojny', shoe: draft.shoe ?? NO_SHOE,
              desc: draft.desc ?? '', intensity: draft.intensity ?? '', kmPlan: draft.kmPlan ?? null, minutes: draft.minutes ?? null,
            })
            id = r.id
            return r.state
          })
          onCreated?.(id)
        }}>Dodaj</Button>
      }
    >
      <Segmented className="mb-4" value={preset} onChange={switchPreset}
        options={[{ value: 'Trening', label: 'Trening' }, { value: 'Mecz', label: 'Mecz' }, { value: 'Regeneracja', label: 'Regeneracja' }]} />
      <PlanForm value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} />
    </Sheet>
  )
}

export { StatusPill }
