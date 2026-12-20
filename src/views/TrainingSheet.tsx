import { useMemo, useState } from 'react'
import { Sheet } from '../components/Sheet'
import {
  Button, Label, NumberField, Segmented, SelectField, StatusPill, TextArea, TextField, TypeBadge, WeekTypeBadge, confirmAction, cx,
} from '../components/ui'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtKm } from '../lib/format'
import {
  DAYS, NO_SHOE, WEEK_TYPES, addTraining, dayFromDate, deleteTraining, duplicateTraining, restoreTraining, setLog, todayIso, updateTraining, weekForDate,
} from '../lib/model'
import { seed, store } from '../lib/store'
import type { Status, Training, WeekMeta } from '../lib/types'

export type SheetTarget = { mode: 'edit'; id: string; tab?: 'log' | 'plan' } | { mode: 'create'; preset: Preset; date?: string; week?: number | null }
export type Preset = 'Trening' | 'Mecz' | 'Regeneracja'

export const TYPES = ['Bieg spokojny', 'Bieg jakość', 'Bieg długi', 'Dom (bieg)', 'Siłownia', 'Test', 'Zawody', 'Regeneracja', 'Mecz']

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

function fromDate(weeks: WeekMeta[], date: string | null): Partial<Training> {
  const w = weekForDate(weeks, date)
  const p: Partial<Training> = { day: dayFromDate(date) }
  if (w) Object.assign(p, { week: w.week, phase: w.phase, weekType: w.weekType === 'Budowa' ? '' : w.weekType })
  return p
}

export function TrainingSheet({ target, onClose, onCreated }: { target: SheetTarget | null; onClose: () => void; onCreated?: (id: string) => void }) {
  if (!target) return null
  return target.mode === 'create'
    ? <CreateSheet key={'c' + target.preset + target.date} target={target} onClose={onClose} onCreated={onCreated} />
    : <EditSheet key={target.id} id={target.id} initialTab={target.tab ?? 'log'} onClose={onClose} onSwitch={onCreated} />
}

// ------------------------------------------------------------------ edycja istniejącego

function EditSheet({ id, initialTab, onClose, onSwitch }: { id: string; initialTab: 'log' | 'plan'; onClose: () => void; onSwitch?: (id: string) => void }) {
  const { trainings, logs, state } = useDerived()
  const [tab, setTab] = useState<'log' | 'plan'>(initialTab)
  const t = trainings.find((x) => x.id === id)
  if (!t) return null
  const log = logs[id] ?? {}
  const isMatch = t.type === 'Mecz'
  const edited = !t.custom && !!state.planEdits[id]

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
        </div>
      }
    >
      <Segmented
        className="sticky top-0 z-10 mb-4"
        value={tab}
        onChange={setTab}
        options={[{ value: 'log', label: 'Wpisz wynik' }, { value: 'plan', label: 'Edytuj plan' }]}
      />
      {tab === 'log' ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-800/50 p-3 ring-1 ring-white/5">
            <p className="whitespace-pre-line text-[14px] leading-snug text-slate-200">{t.desc || '—'}</p>
            {t.intensity && <p className="mt-2 text-[13px] font-medium text-orange-200/90">{t.intensity}</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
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
                onChange={(v) => store.update((s) => setLog(seed, s, id, { status: v || null }))}
                options={[
                  { value: 'Tak', label: 'Tak', activeClass: 'bg-emerald-500 text-emerald-950' },
                  { value: 'Częściowo', label: 'Częściowo', activeClass: 'bg-amber-400 text-amber-950' },
                  { value: 'Nie', label: 'Nie', activeClass: 'bg-rose-500 text-white' },
                  { value: '', label: '—', activeClass: 'bg-slate-600 text-white' },
                ]}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Km wykonane" suffix="km" value={log.km} onChange={(v) => store.update((s) => setLog(seed, s, id, { km: v }))} />
            <NumberField label="Śr. HR" suffix="bpm" decimal={false} value={log.hr} onChange={(v) => store.update((s) => setLog(seed, s, id, { hr: v }))} />
          </div>
          {t.kmPlan != null && log.km == null && (
            <button className="-mt-2 text-xs font-semibold text-orange-300" onClick={() => store.update((s) => setLog(seed, s, id, { km: t.kmPlan }))}>
              ↳ wpisz km z planu ({fmtKm(t.kmPlan)})
            </button>
          )}
          <TextArea label="Notatki" rows={3} value={log.notes ?? ''} onChange={(v) => store.update((s) => setLog(seed, s, id, { notes: v }))} placeholder="tempo, samopoczucie, splity…" />
          <Button variant="primary" className="w-full" onClick={onClose}>Gotowe</Button>
          <p className="text-center text-[11px] text-slate-500">Zapis automatyczny (lokalnie + chmura w tle).</p>
        </div>
      ) : (
        <div className="space-y-4">
          <PlanForm value={t} onChange={(p) => store.update((s) => updateTraining(seed, s, id, p))} />
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button onClick={() => {
              let newId = ''
              store.update((s) => { const r = duplicateTraining(seed, s, id); if (!r) return s; newId = r.id; return r.state })
              if (newId) onSwitch?.(newId)
            }}>Duplikuj</Button>
            <Button variant="danger" onClick={() => {
              if (!confirmAction('Usunąć ten trening z planu?' + (t.custom ? '' : ' (Można go przywrócić w Więcej → Zmiany w planie)'))) return
              store.update((s) => deleteTraining(s, id))
              onClose()
            }}>Usuń</Button>
            {!t.custom && (
              <Button className="col-span-2" disabled={!edited} onClick={() => {
                if (confirmAction('Przywrócić ten trening do wersji z Excela? (Twój wpis wykonania zostaje)')) store.update((s) => restoreTraining(s, id))
              }}>↺ Przywróć oryginał z Excela</Button>
            )}
          </div>
          <OriginalHint t={t} />
        </div>
      )}
    </Sheet>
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
      <b>Zmienione względem Excela:</b>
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
      <div className="grid grid-cols-2 gap-3">
        <TextField label="Data" type="date" value={value.date ?? ''} onChange={(d) => onChange({ date: d || null, ...(auto ? fromDate(weeks, d || null) : {}) })} />
        <SelectField label="Dzień" value={value.day ?? ''} onChange={(v) => onChange({ day: v })} options={DAYS} />
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-400">
        <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-orange-500" />
        Po zmianie daty ustaw automatycznie dzień, tydzień, fazę i typ tygodnia
      </label>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Tydzień" decimal={false} value={value.week} onChange={(v) => onChange({ week: v })} />
        <SelectField label="Faza" value={value.phase ?? ''} onChange={(v) => onChange({ phase: v })} options={phases} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SelectField label="Typ treningu" value={value.type ?? ''} onChange={(v) => onChange({ type: v })} options={TYPES} />
        <SelectField label="Typ tygodnia" value={value.weekType ?? ''} onChange={(v) => onChange({ weekType: v })} options={WEEK_TYPES.map((w) => ({ value: w, label: w || '(budowa)' }))} />
      </div>
      <TextArea label="Opis treningu" rows={5} value={value.desc ?? ''} onChange={(v) => onChange({ desc: v })} />
      <TextField label="Intensywność" value={value.intensity ?? ''} onChange={(v) => onChange({ intensity: v })} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Km plan" suffix="km" value={value.kmPlan} onChange={(v) => onChange({ kmPlan: v })} />
        <NumberField label="Czas" suffix="min" decimal={false} value={value.minutes} onChange={(v) => onChange({ minutes: v })} />
      </div>
      <SelectField label="Buty" value={value.shoe ?? NO_SHOE} onChange={(v) => onChange({ shoe: v })} options={shoeOpts} />
    </div>
  )
}

// ------------------------------------------------------------------ nowy trening

function CreateSheet({ target, onClose, onCreated }: { target: Extract<SheetTarget, { mode: 'create' }>; onClose: () => void; onCreated?: (id: string) => void }) {
  const { weeks } = useDerived()
  const [preset, setPreset] = useState<Preset>(target.preset)
  const initDate = target.date ?? todayIso()
  const [draft, setDraft] = useState<Partial<Training>>(() => ({
    date: initDate, week: target.week ?? null, phase: '', weekType: '', ...fromDate(weeks, initDate), ...template(target.preset), order: 10000,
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
          store.update((s) => {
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

export function StatusDot({ status }: { status?: Status | null }) {
  return <span className={cx('inline-block h-2 w-2 rounded-full', status === 'Tak' ? 'bg-emerald-400' : status === 'Częściowo' ? 'bg-amber-400' : status === 'Nie' ? 'bg-rose-500' : 'bg-slate-600')} />
}

export { StatusPill }
