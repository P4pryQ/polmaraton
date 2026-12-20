import { useRef, useState, type ReactNode } from 'react'
import {
  Button, Card, NumberField, SectionTitle, TextField, TimeField, TypeBadge, confirmAction, cx, inputCls, Label,
} from '../components/ui'
import { HM_KM, paceSec, raceRows } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtHms, fmtMs } from '../lib/format'
import { newId, restorePlan, restoreTraining, setConfig, setSetting, todayIso } from '../lib/model'
import { mainTargetId, penaltyZones, testRows, TEST_PENALTY, HM } from '../lib/analysis'
import { buildReminder, type PushFile } from '../lib/reminders'
import { canInstall, disablePush, enablePush, currentSubscription, loadPushFile, onInstallChange, promptInstall, pushSupport, setPrefs, showLocal } from '../lib/push'
import { useEffect } from 'react'
import { ShoesView } from './Shoes'
import { GARMIN_FILE, type GarminMeta } from '../lib/garmin'
import { seed, store, type SyncInfo } from '../lib/store'
import type { Race, Target, Zone } from '../lib/types'

export type MorePage = 'menu' | 'strefy' | 'zawody' | 'silownia' | 'start' | 'buty' | 'garmin' | 'powiadomienia' | 'dane'

const ITEMS: { id: MorePage; title: string; sub: string; icon: string }[] = [
  { id: 'strefy', title: 'Strefy', sub: 'Strefy HR, tempa i tempa docelowe', icon: '❤️' },
  { id: 'zawody', title: 'Zawody', sub: 'Daty, cele, tempo i splity', icon: '🏁' },
  { id: 'silownia', title: 'Siłownia', sub: 'Ćwiczenia, serie, przerwy', icon: '🏋️' },
  { id: 'buty', title: 'Buty', sub: 'Przebieg par i kiedy wymienić', icon: '👟' },
  { id: 'start', title: 'Start', sub: 'Cele, struktura, zasady', icon: '🧭' },
  { id: 'garmin', title: 'Garmin', sub: 'Automatyczny import biegów, tętna spocz. i HRV', icon: '⌚' },
  { id: 'powiadomienia', title: 'Powiadomienia', sub: 'Plan o 8:00, wpis o 17:00, podsumowanie w niedzielę', icon: '🔔' },
  { id: 'dane', title: 'Dane', sub: 'Sync (Gist), backup JSON, zmiany względem Excela', icon: '☁️' },
]

export function MoreView({ page, setPage }: { page: MorePage; setPage: (p: MorePage) => void }) {
  if (page === 'menu') {
    return (
      <div className="space-y-2 pt-3">
        {ITEMS.map((it) => (
          <Card key={it.id} onClick={() => setPage(it.id)} className="flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-800 text-lg">{it.icon}</span>
            <div className="flex-1">
              <div className="font-semibold text-slate-100">{it.title}</div>
              <div className="text-xs text-slate-400">{it.sub}</div>
            </div>
            <span className="text-slate-500">›</span>
          </Card>
        ))}
        <p className="pt-4 text-center text-[11px] text-slate-600">Dane bazowe: {seed.source}</p>
      </div>
    )
  }
  return (
    <div className="pt-2">
      <button onClick={() => setPage('menu')} className="mb-2 text-sm font-semibold text-orange-300">‹ Więcej</button>
      {page === 'strefy' && <ZonesPage />}
      {page === 'zawody' && <RacesPage />}
      {page === 'silownia' && <GymPage />}
      {page === 'buty' && <><H1>Buty</H1><ShoesView /></>}
      {page === 'start' && <StartPage />}
      {page === 'garmin' && <GarminPage />}
      {page === 'powiadomienia' && <NotificationsPage />}
      {page === 'dane' && <><SyncPage /><ChangesPage /></>}
    </div>
  )
}

function H1({ children }: { children: ReactNode }) {
  return <h1 className="px-1 text-xl font-extrabold text-slate-50">{children}</h1>
}
function Intro({ children }: { children: ReactNode }) {
  return <p className="mt-1 px-1 text-xs leading-relaxed text-slate-400">{children}</p>
}

// ------------------------------------------------------------------ Strefy
function ZonesPage() {
  const { zones, targets, state } = useDerived()
  const setZone = (i: number, p: Partial<Zone>) => store.update((s) => setConfig(s, 'zones', zones.map((z, j) => (j === i ? { ...z, ...p } : z))))
  const setTarget = (id: string, p: Partial<Target>) => store.update((s) => setConfig(s, 'targets', targets.map((t) => (t.id === id ? { ...t, ...p } : t))))
  const [edit, setEdit] = useState(false)
  return (
    <div>
      <H1>{seed.zones.title}</H1>
      <Intro>{seed.zones.intro}</Intro>
      <SectionTitle right={<button className="text-xs font-semibold text-orange-300" onClick={() => setEdit(!edit)}>{edit ? 'Gotowe' : 'Edytuj'}</button>}>Strefy tętna</SectionTitle>
      <div className="space-y-2">
        {zones.map((z, i) => (
          <Card key={i} className="p-3">
            {!edit ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-extrabold text-orange-300">{z.zone}</span>
                  <span className="font-bold tabular-nums text-slate-100">{z.hrFrom ?? 0}–{z.hrTo ?? '–'} bpm</span>
                  <span className="ml-auto text-xs text-slate-400">{z.pct}</span>
                </div>
                <div className="mt-0.5 text-[12.5px] text-slate-300">{z.purpose}</div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px] tabular-nums">
                  {[['F1', z.paceF1], ['F2', z.paceF2], ['F3–F4', z.paceF34]].map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-slate-800/60 py-1"><div className="text-[10px] text-slate-500">Tempo {k}</div><div className="font-semibold text-slate-200">{v}</div></div>
                  ))}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <TextField label="Strefa" value={z.zone} onChange={(v) => setZone(i, { zone: v })} />
                  <NumberField label="HR od" decimal={false} value={z.hrFrom} onChange={(v) => setZone(i, { hrFrom: v })} />
                  <NumberField label="HR do" decimal={false} value={z.hrTo} onChange={(v) => setZone(i, { hrTo: v })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <TextField label="% HRmax" value={z.pct} onChange={(v) => setZone(i, { pct: v })} />
                  <TextField label="Do czego" value={z.purpose} onChange={(v) => setZone(i, { purpose: v })} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <TextField label="Tempo F1" value={z.paceF1} onChange={(v) => setZone(i, { paceF1: v })} />
                  <TextField label="Tempo F2" value={z.paceF2} onChange={(v) => setZone(i, { paceF2: v })} />
                  <TextField label="F3–F4" value={z.paceF34} onChange={(v) => setZone(i, { paceF34: v })} />
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
      <Intro>{seed.zones.note}</Intro>

      <SectionTitle>{seed.zones.targetsTitle}</SectionTitle>
      <div className="space-y-2">
        {targets.map((t) => (
          <Card key={t.id} className="p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-slate-100">{t.label}</div>
                {t.notes && <div className="text-xs text-slate-400">{t.notes}</div>}
              </div>
              <div className="text-right">
                <div className="text-xl font-extrabold tabular-nums text-orange-300">{fmtMs(paceSec(t.timeSec))}<span className="text-xs font-semibold text-slate-400">/km</span></div>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <TimeField label="Czas" value={t.timeSec} onChange={(v) => v != null && setTarget(t.id, { timeSec: v })} />
              {edit && <TextField label="Nazwa" value={t.label} onChange={(v) => setTarget(t.id, { label: v })} />}
            </div>
            {edit && <div className="mt-2"><TextField label="Uwagi" value={t.notes} onChange={(v) => setTarget(t.id, { notes: v })} /></div>}
          </Card>
        ))}
      </div>
      <Intro>Tempo = czas / {String(HM_KM).replace('.', ',')} km. Czasy celów są powiązane z zakładką Zawody (jak =Strefy!B14 w Excelu).</Intro>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button disabled={!state.config.zones} onClick={() => store.updateUndoable('Przywrócono strefy z Excela', (s) => setConfig(s, 'zones', undefined))}>↺ Strefy z Excela</Button>
        <Button disabled={!state.config.targets} onClick={() => store.updateUndoable('Przywrócono cele z Excela', (s) => setConfig(s, 'targets', undefined))}>↺ Cele z Excela</Button>
      </div>

      <SectionTitle>{seed.zones.tipsTitle}</SectionTitle>
      <Card className="space-y-2 p-3">
        {seed.zones.tips.map((t, i) => <p key={i} className="text-[12.5px] leading-snug text-slate-300">{t}</p>)}
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ Zawody
function RacesPage() {
  const { races, targets, state } = useDerived()
  const rows = raceRows(races, targets)
  const setRace = (id: string, p: Partial<Race>) => store.update((s) => setConfig(s, 'races', races.map((r) => (r.id === id ? { ...r, ...p } : r))))
  const setGoal = (r: Race, sec: number) => {
    if (r.targetId && targets.some((t) => t.id === r.targetId)) {
      store.update((s) => setConfig(s, 'targets', targets.map((t) => (t.id === r.targetId ? { ...t, timeSec: sec } : t))))
    } else setRace(r.id, { goalSec: sec })
  }
  return (
    <div>
      <H1>{seed.races.title}</H1>
      <div className="mt-3 space-y-3">
        {rows.map((r) => (
          <Card key={r.race.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-lg font-extrabold text-slate-50">{r.race.name}</div>
                <div className="text-sm text-slate-400">{fmtDate(r.race.date, true)}</div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-extrabold tabular-nums text-orange-300">{fmtHms(r.goalSec)}</div>
                <div className="text-xs tabular-nums text-slate-400">{fmtMs(r.pace)}/km</div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1 text-center tabular-nums">
              {r.splits.map((sp) => (
                <div key={sp.km} className="rounded-lg bg-slate-800/60 py-1.5">
                  <div className="text-[10px] text-slate-500">{String(sp.km).replace('.', ',')} km</div>
                  <div className="text-[13px] font-bold text-slate-100">{fmtHms(sp.sec)}</div>
                </div>
              ))}
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer list-none text-sm font-semibold text-orange-300">Edytuj start ▾</summary>
              <div className="mt-3 space-y-2">
                <TextField label="Nazwa" value={r.race.name} onChange={(v) => setRace(r.race.id, { name: v })} />
                <div className="grid grid-cols-2 gap-2">
                  <TextField label="Data" type="date" value={r.race.date ?? ''} onChange={(v) => setRace(r.race.id, { date: v || null })} />
                  <TimeField label="Cel (czas)" value={r.goalSec} onChange={(v) => v != null && setGoal(r.race, v)} />
                </div>
                {r.race.targetId && <p className="text-[11px] text-slate-500">Cel jest powiązany z tabelą „Tempa docelowe” w Strefach.</p>}
                <Button variant="danger" className="w-full" onClick={() => store.updateUndoable('Usunięto start', (s) => setConfig(s, 'races', races.filter((x) => x.id !== r.race.id)))}>Usuń start</Button>
              </div>
            </details>
          </Card>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={() => store.update((s) => setConfig(s, 'races', [...races, { id: newId(), name: 'Nowy start', date: null, targetId: null, goalSec: 6000 }]))}>+ Dodaj start</Button>
        <Button disabled={!state.config.races} onClick={() => store.updateUndoable('Przywrócono starty z Excela', (s) => setConfig(s, 'races', undefined))}>↺ Starty z Excela</Button>
      </div>
      <Intro>{seed.races.footnote}</Intro>
      <RaceResults />
      <TestsSection />
      <SectionTitle>Plan startowy</SectionTitle>
      <div className="space-y-2">
        {seed.races.notes.map((n) => (
          <Card key={n.label} className="p-3">
            <div className="text-[13px] font-bold text-orange-200">{n.label}</div>
            <div className="mt-0.5 text-[12.5px] leading-snug text-slate-300">{n.text}</div>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Siłownia / Start (tylko odczyt)
function GymPage() {
  const g = seed.gym
  return (
    <div>
      <H1>{g.title}</H1>
      <Intro>{g.intro}</Intro>
      <SectionTitle>{g.rulesTitle}</SectionTitle>
      <Card className="space-y-1.5 p-3">{g.rules.map((r, i) => <p key={i} className="text-[12.5px] leading-snug text-slate-300">{r}</p>)}</Card>
      {g.blocks.map((b) => (
        <div key={b.title}>
          <SectionTitle>{b.title}</SectionTitle>
          {b.desc && <p className="-mt-1 mb-2 px-1 text-xs text-slate-400">{b.desc}</p>}
          <div className="space-y-2">
            {b.sessions.map((s) => (
              <Card key={s.title} className="p-3">
                <div className="mb-2 font-bold text-violet-200">{s.title}</div>
                <ol className="space-y-2">
                  {s.exercises.map((e) => (
                    <li key={e.lp} className="flex gap-2.5">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-800 text-[11px] font-bold text-slate-300">{e.lp}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-slate-100">{e.name}</div>
                        <div className="text-[12px] tabular-nums text-slate-400">{e.sets} · {e.intensity} · przerwa {e.rest}</div>
                        {e.tips && <div className="text-[11.5px] italic text-slate-500">{e.tips}</div>}
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function StartPage() {
  const st = seed.start
  return (
    <div>
      <H1>{st.title}</H1>
      <Intro>{st.subtitle}</Intro>
      {st.sections.map((sec) => (
        <div key={sec.title}>
          <SectionTitle>{sec.title}</SectionTitle>
          <Card className="divide-y divide-white/5">
            {sec.rows.map((r) => (
              <div key={r.label} className="p-3">
                <div className="text-[12px] font-bold text-orange-200">{r.label}</div>
                <div className="mt-0.5 text-[13px] leading-snug text-slate-300">{r.text}</div>
              </div>
            ))}
          </Card>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ Zmiany w planie
function ChangesPage() {
  const { state } = useDerived()
  const deleted = seed.trainings.filter((t) => state.deleted.includes(t.id))
  const edited = seed.trainings.filter((t) => state.planEdits[t.id])
  return (
    <div>
      <SectionTitle>Zmiany w planie względem Excela</SectionTitle>
      <Intro>Dane z Excela są nienaruszone – Twoje zmiany leżą osobno i można je w każdej chwili cofnąć. Wpisy wykonania (Wykonano, km, HR, notatki) zostają przy przywracaniu planu.</Intro>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Card className="p-3"><div className="text-2xl font-extrabold text-amber-300">{edited.length}</div><div className="text-[11px] text-slate-400">zmienionych</div></Card>
        <Card className="p-3"><div className="text-2xl font-extrabold text-sky-300">{state.added.length}</div><div className="text-[11px] text-slate-400">dodanych</div></Card>
        <Card className="p-3"><div className="text-2xl font-extrabold text-rose-300">{deleted.length}</div><div className="text-[11px] text-slate-400">usuniętych</div></Card>
      </div>
      <Button variant="danger" className="mt-3 w-full" disabled={!edited.length && !state.added.length && !deleted.length}
        onClick={() => store.updateUndoable('Przywrócono cały plan z Excela', restorePlan)}>
        ↺ Przywróć cały plan z Excela
      </Button>

      {deleted.length > 0 && <SectionTitle>Usunięte treningi</SectionTitle>}
      <div className="space-y-2">
        {deleted.map((t) => (
          <Card key={t.id} className="flex items-center gap-2 p-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">{t.day} {fmtDate(t.date)} <TypeBadge type={t.type} /></div>
              <div className="truncate text-xs text-slate-400">{t.desc}</div>
            </div>
            <Button className="px-3 py-1.5" onClick={() => store.updateUndoable('Przywrócono trening', (s) => restoreTraining(s, t.id))}>Przywróć</Button>
          </Card>
        ))}
      </div>
      {edited.length > 0 && <SectionTitle>Zmienione treningi</SectionTitle>}
      <div className="space-y-2">
        {edited.map((t) => (
          <Card key={t.id} className="flex items-center gap-2 p-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">{t.day} {fmtDate(t.date)} <TypeBadge type={t.type} /></div>
              <div className="truncate text-xs text-amber-200/70">zmiany: {Object.keys(state.planEdits[t.id]).filter((k) => k !== 'order').join(', ')}</div>
            </div>
            <Button className="px-3 py-1.5" onClick={() => store.updateUndoable('Przywrócono oryginał', (s) => restoreTraining(s, t.id))}>Oryginał</Button>
          </Card>
        ))}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Sync / Backup
export const SYNC_LABEL: Record<SyncInfo['status'], string> = {
  off: 'Tylko lokalnie',
  pending: 'Czeka na wysyłkę',
  syncing: 'Synchronizacja…',
  ok: 'Zsynchronizowano',
  offline: 'Offline',
  error: 'Błąd synchronizacji',
}
export const SYNC_DOT: Record<SyncInfo['status'], string> = {
  off: 'bg-slate-500',
  pending: 'bg-amber-400',
  syncing: 'bg-sky-400 animate-pulse',
  ok: 'bg-emerald-400',
  offline: 'bg-slate-400',
  error: 'bg-rose-500',
}

function SyncPage() {
  const { sync } = useDerived()
  const cur = store.gistSettings
  const [token, setToken] = useState(cur.token)
  const [gistId, setGistId] = useState(cur.gistId)
  const [show, setShow] = useState(false)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(store.exportPayload(), null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `polmaraton-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const importJson = async (f: File) => {
    try {
      const data = JSON.parse(await f.text())
      store.importState(data)
      setMsg('Zaimportowano backup.')
    } catch (e) {
      setMsg('Nie udało się wczytać pliku: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  return (
    <div>
      <H1>Dane</H1>
      <Card className="mt-3 p-4">
        <div className="flex items-center gap-2">
          <span className={cx('h-2.5 w-2.5 rounded-full', SYNC_DOT[sync.status])} />
          <span className="font-semibold text-slate-100">{SYNC_LABEL[sync.status]}</span>
          {sync.dirty && sync.status !== 'off' && <span className="text-xs text-amber-300">· niewysłane zmiany</span>}
        </div>
        {sync.message && <p className={cx('mt-1 text-xs', sync.status === 'error' ? 'text-rose-300' : 'text-slate-400')}>{sync.message}</p>}
        {sync.lastSyncAt && <p className="mt-1 text-xs text-slate-500">Ostatni sync: {new Date(sync.lastSyncAt).toLocaleString('pl-PL')}</p>}
        {sync.gistId && (
          <p className="mt-1 text-xs text-slate-500">Gist: <a className="text-orange-300 underline" href={`https://gist.github.com/${sync.gistId}`} target="_blank" rel="noreferrer">{sync.gistId.slice(0, 10)}…</a></p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button disabled={!sync.hasToken} onClick={() => confirmAction('Pobrać dane z chmury? Nadpiszą dane na tym urządzeniu.') && store.pull()}>⬇ Pobierz z chmury</Button>
          <Button disabled={!sync.hasToken} onClick={() => confirmAction('Wysłać dane do chmury? Nadpiszą dane w Gist.') && store.push()}>⬆ Wyślij do chmury</Button>
        </div>
      </Card>

      <SectionTitle>Połączenie z GitHub Gist</SectionTitle>
      <Card className="space-y-3 p-4">
        <p className="text-xs leading-relaxed text-slate-400">
          Utwórz token z zakresem <b>gist</b>:{' '}
          <a className="text-orange-300 underline" target="_blank" rel="noreferrer"
            href="https://github.com/settings/tokens/new?scopes=gist&description=Polmaraton%20PWA%20sync">github.com/settings/tokens/new?scopes=gist</a>
          {' '}(lub fine-grained z uprawnieniem „Gists: Read and write”). Token zostaje tylko w pamięci tej przeglądarki. Na kolejnym urządzeniu wystarczy wkleić ten sam token — prywatny Gist zostanie znaleziony automatycznie.
        </p>
        <label className="block">
          <Label>Personal Access Token</Label>
          <div className="flex gap-2">
            <input className={inputCls} type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={token}
              placeholder="ghp_… / github_pat_…" onChange={(e) => setToken(e.target.value)} />
            <Button className="px-3" onClick={() => setShow(!show)}>{show ? '🙈' : '👁'}</Button>
          </div>
        </label>
        <TextField label="Gist ID (opcjonalnie)" value={gistId} onChange={setGistId} placeholder="puste = znajdź / utwórz automatycznie" />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="primary" disabled={!token.trim()} onClick={() => { store.setGist(token, gistId); setMsg('Zapisano – łączę…') }}>Zapisz i połącz</Button>
          <Button variant="danger" disabled={!sync.hasToken} onClick={() => {
            if (confirmAction('Usunąć token z tego urządzenia? Dane lokalne zostają.')) { store.disconnect(); setToken(''); setGistId('') }
          }}>Rozłącz</Button>
        </div>
      </Card>

      <SectionTitle>Backup awaryjny</SectionTitle>
      <Card className="space-y-2 p-4">
        <p className="text-xs text-slate-400">Plik JSON zawiera wszystkie Twoje wpisy wykonania, zmiany planu i konfiguracji (bez tokenu).</p>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={exportJson}>Eksport JSON</Button>
          <Button onClick={() => fileRef.current?.click()}>Import JSON</Button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = '' }} />
        {msg && <p className="text-xs text-emerald-300">{msg}</p>}
      </Card>

      <SectionTitle>Jak działa sync</SectionTitle>
      <Card className="p-4"><p className="text-xs leading-relaxed text-slate-400">{'Dane zapisują się od razu na urządzeniu (działa offline). Po każdej zmianie, z opóźnieniem ~0,8 s, wysyłają się w tle do prywatnego Gista; pobieranie przy starcie, po powrocie do aplikacji lub sieci i co 60 s. Zmiany z dwóch telefonów są scalane osobno dla każdego treningu, pomiaru i ustawienia – gdy ta sama rzecz zmieni się w obu miejscach, zostaje nowsza wersja (aplikacja o tym informuje). „Pobierz” i „Wyślij” nadpisują całość w jedną stronę.'}</p></Card>
    </div>
  )
}

// ------------------------------------------------------------------ wyniki zawodów i testy 10 km
function RaceResults() {
  const { trainings, logs, races, targets } = useDerived()
  const rows = raceRows(races, targets)
  const done = trainings.filter((t) => t.type === 'Zawody' && logs[t.id]?.resultSec)
  if (!done.length) return null
  return (
    <>
      <SectionTitle>Wyniki zawodów</SectionTitle>
      <div className="space-y-2">
        {done.map((t) => {
          const res = logs[t.id].resultSec!
          const race = rows.find((r) => r.race.date === t.date)
          const diff = race?.goalSec != null ? res - race.goalSec : null
          return (
            <Card key={t.id} className="flex items-center justify-between p-3">
              <div>
                <div className="font-semibold text-slate-100">{race?.race.name ?? 'Zawody'} · {fmtDate(t.date, true)}</div>
                <div className="text-xs tabular-nums text-slate-400">{fmtMs(res / HM)}/km{race?.goalSec != null && ` · cel ${fmtHms(race.goalSec)}`}</div>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xl font-extrabold text-orange-300">{fmtHms(res)}</div>
                {diff != null && <div className={cx('text-xs font-semibold', diff <= 0 ? 'text-emerald-300' : 'text-amber-300')}>{diff <= 0 ? `${fmtHms(-diff)} szybciej` : `${fmtHms(diff)} wolniej`}</div>}
              </div>
            </Card>
          )
        })}
      </div>
    </>
  )
}

function TestsSection() {
  const { trainings, logs, state, zones, targets, races } = useDerived()
  const rows = testRows(trainings, logs, state.settings)
  const mainId = mainTargetId(targets, races)
  const main = targets.find((t) => t.id === mainId)
  const penalty = Math.round(TEST_PENALTY * HM)
  return (
    <>
      <SectionTitle>Testy 10 km</SectionTitle>
      <p className="-mt-1 mb-2 px-1 text-xs leading-relaxed text-slate-400">
        Wynik wpisujesz w treningu testowym („Wynik testu 10 km”). Prognoza półmaratonu: wzór Riegla t × (21,0975/10)^1,06.
        Zasada z planu: wynik gorszy niż cel → tempa Z4/Z5/HM wolniej o {TEST_PENALTY} s/km.
      </p>
      <div className="space-y-2">
        {rows.map((r) => (
          <Card key={r.t.id} className="p-3">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold text-slate-100">{fmtDate(r.t.date, true)} · tydz. {r.t.week}</span>
              <span className="text-xs tabular-nums text-slate-400">cel {fmtMs(r.goal)}</span>
            </div>
            {r.result == null ? (
              <p className="mt-1 text-xs text-slate-500">Brak wyniku.</p>
            ) : (
              <>
                <div className="mt-2 grid grid-cols-3 gap-1 text-center tabular-nums">
                  <div className="rounded-lg bg-slate-800/60 py-1.5"><div className="text-[10px] text-slate-500">Wynik</div><div className={cx('text-sm font-bold', r.met ? 'text-emerald-300' : 'text-amber-300')}>{fmtMs(r.result)}</div></div>
                  <div className="rounded-lg bg-slate-800/60 py-1.5"><div className="text-[10px] text-slate-500">Tempo</div><div className="text-sm font-bold text-slate-100">{fmtMs(r.pace)}/km</div></div>
                  <div className="rounded-lg bg-slate-800/60 py-1.5"><div className="text-[10px] text-slate-500">Prognoza HM</div><div className="text-sm font-bold text-orange-300">{fmtHms(r.hmPrediction)}</div></div>
                </div>
                {r.met ? (
                  <div className="mt-2 text-xs text-emerald-200/90">
                    Cel osiągnięty – tempo HM z planu jest zachowawcze.
                    {main && r.hmPrediction != null && r.hmPrediction < main.timeSec && (
                      <Button className="mt-2 w-full" onClick={() => store.updateUndoable('Cel główny ustawiony na prognozę', (s) =>
                        setConfig(s, 'targets', targets.map((t) => (t.id === main.id ? { ...t, timeSec: Math.round(r.hmPrediction!) } : t))))}>
                        Ustaw cel „{main.label}” na prognozę {fmtHms(r.hmPrediction)}
                      </Button>
                    )}
                  </div>
                ) : r.applied ? (
                  <p className="mt-2 text-xs text-slate-400">Korekta +{TEST_PENALTY} s/km zastosowana ✓</p>
                ) : (
                  <div className="mt-2 text-xs text-amber-200/90">
                    Wynik gorszy niż cel o {Math.round(r.result - r.goal)} s.
                    <Button className="mt-2 w-full" onClick={() => store.updateUndoable(`Zastosowano +${TEST_PENALTY} s/km`, (s) => {
                      let n = setConfig(s, 'zones', penaltyZones(zones))
                      if (main) n = setConfig(n, 'targets', targets.map((t) => (t.id === main.id ? { ...t, timeSec: t.timeSec + penalty } : t)))
                      return setSetting(n, `test+5:${r.t.id}`, true)
                    })}>
                      Zastosuj +{TEST_PENALTY} s/km (Z4, Z5{main ? `, cel HM +${fmtMs(penalty)}` : ''})
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        ))}
      </div>
    </>
  )
}

// ------------------------------------------------------------------ Garmin
function GarminPage() {
  const { sync } = useDerived()
  const [meta, setMeta] = useState<GarminMeta | null | undefined>(undefined)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!sync.hasToken) return
    store.readExtra<GarminMeta>(GARMIN_FILE).then(setMeta).catch((e) => setErr(String(e?.message ?? e)))
  }, [sync.hasToken])
  const code = (t: string) => <code className="rounded bg-slate-800 px-1 text-orange-200">{t}</code>
  return (
    <div>
      <H1>Garmin Connect</H1>
      <Intro>
        Trzy razy dziennie (ok. 10:00, 15:00 i 22:00) GitHub pobiera z Garmin Connect tętno spoczynkowe, HRV z nocy i biegi z ostatnich 3 dni.
        Wpisuje je do „Porannego pomiaru” i do treningu z planu z tego dnia – tylko w puste pola, nic wpisanego ręcznie nie jest nadpisywane.
        Status „Tak / Częściowo / Nie” i RPE zostają dla Ciebie. Jeśli pomiar o 10:00 da sygnał ostrzegawczy, a dziś jest jakość – dostaniesz powiadomienie.
      </Intro>

      <SectionTitle>Stan</SectionTitle>
      <Card className="p-4 text-sm">
        {!sync.hasToken ? <p className="text-slate-400">Najpierw połącz sync: Więcej → Dane.</p>
          : err ? <p className="text-rose-300">{err}</p>
          : meta === undefined ? <p className="text-slate-400">Sprawdzam…</p>
          : !meta?.lastRunAt ? <p className="text-slate-400">Jeszcze nie było importu – skonfiguruj poniżej.</p>
          : (
            <>
              <p className="text-slate-100">Ostatni import: <b>{new Date(meta.lastRunAt).toLocaleString('pl-PL')}</b></p>
              <p className="mt-1 text-xs text-slate-400">{meta.lastSummary}</p>
              <p className="mt-1 text-xs text-slate-500">Zaimportowane biegi: {meta.imported?.length ?? 0}</p>
            </>
          )}
      </Card>

      <SectionTitle>Jednorazowa konfiguracja (na komputerze)</SectionTitle>
      <Card className="space-y-2 p-4 text-[13px] leading-snug text-slate-300">
        <p>1. W folderze projektu: {code('pip install -r scripts/requirements-garmin.txt')}, potem {code('python scripts/garmin_login.py')} – podaj e-mail, hasło i kod MFA.</p>
        <p>2. Skopiuj wypisany token. Repozytorium → <b>Settings → Secrets and variables → Actions → New repository secret</b>: nazwa {code('GARMIN_TOKENS')}, wartość: token.</p>
        <p>3. Zakładka <b>Actions → „Import z Garmin Connect” → Run workflow</b> – po minucie odśwież tę stronę.</p>
        <p className="text-xs text-slate-500">Hasło nie trafia na GitHuba. Token odświeża się sam i jest przechowywany zaszyfrowany w Twoim prywatnym Giście. Gdy Garmin go unieważni (np. po zmianie hasła), powtórz kroki 1–2.</p>
        <p className="text-xs text-slate-500">To nieoficjalne połączenie (Garmin nie udostępnia API osobom prywatnym) – po zmianach u Garmina import może na kilka dni przestać działać.</p>
      </Card>
    </div>
  )
}

// ------------------------------------------------------------------ powiadomienia
function NotificationsPage() {
  const { sync, state } = useDerived()
  const sup = pushSupport()
  const [installable, setInstallable] = useState(canInstall)
  useEffect(() => onInstallChange(() => setInstallable(canInstall())), [])
  const [file, setFile] = useState<PushFile | null>(null)
  const [endpoint, setEndpoint] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const today = todayIso()
  const morning = buildReminder('morning', seed, state, today)
  const evening = buildReminder('evening', seed, state, today)
  const weekly = buildReminder('weekly', seed, state, today)

  useEffect(() => {
    if (!sync.hasToken) return
    loadPushFile().then(setFile).catch((e) => setMsg(String(e.message ?? e)))
    currentSubscription().then((s) => setEndpoint(s?.endpoint ?? null)).catch(() => {})
  }, [sync.hasToken])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMsg('')
    try { await fn() } catch (e) { setMsg(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const subscribed = !!endpoint && !!file?.subscriptions.some((s) => s.endpoint === endpoint)

  if (!sup.standalone) {
    return (
      <div>
        <H1>Powiadomienia</H1>
        <Card className="mt-3 space-y-3 p-4">
          <div className="text-2xl">📲</div>
          <p className="text-sm font-semibold text-slate-100">Powiadomienia są dostępne tylko w zainstalowanej aplikacji.</p>
          <p className="text-xs leading-relaxed text-slate-400">
            Zainstaluj „Półmaraton” na telefonie i otwieraj go z ikony na ekranie głównym – wtedy włączysz tu przypomnienia o 8:00 i 17:00.
          </p>
          {installable ? (
            <Button variant="primary" className="w-full" onClick={() => run(async () => { if (await promptInstall()) setMsg('Zainstalowano ✓ Otwórz aplikację z ikony na ekranie głównym.') })}>
              Zainstaluj aplikację
            </Button>
          ) : (
            <p className="text-xs text-slate-400">Chrome → menu <b>⋮</b> → <b>„Zainstaluj aplikację”</b> (lub „Dodaj do ekranu głównego”).</p>
          )}
          {msg && <p className="text-xs text-slate-300">{msg}</p>}
        </Card>
      </div>
    )
  }

  return (
    <div>
      <H1>Powiadomienia</H1>
      <Intro>
        O 8:00 dostaniesz plan dnia (z ostrzeżeniem, jeśli są sygnały z porannego pomiaru), o 17:00 przypomnienie – tylko gdy dzisiejszy trening
        nie ma jeszcze wpisu, a w niedzielę o 19:00 podsumowanie tygodnia. Wysyła je GitHub Actions z Twojego repozytorium, na podstawie danych z prywatnego Gista; w dni wolne nic nie przychodzi.
      </Intro>

      <SectionTitle>Na tym urządzeniu</SectionTitle>
      <Card className="space-y-3 p-4">
        <Step ok={sync.hasToken} text="Sync z GitHub Gist połączony" hint={!sync.hasToken ? 'Więcej → Dane → wklej token.' : undefined} />
        <Step ok text="Aplikacja zainstalowana" />
        <Step ok={sup.supported} text="Przeglądarka obsługuje powiadomienia push" />
        <Step ok={subscribed} text="Powiadomienia włączone na tym urządzeniu" />
        <div className="grid grid-cols-2 gap-2">
          {!subscribed ? (
            <Button variant="primary" className="col-span-2" disabled={busy || !sync.hasToken || !sup.supported}
              onClick={() => run(async () => { const f = await enablePush(); setFile(f); setEndpoint((await currentSubscription())?.endpoint ?? null); setMsg('Włączone ✓') })}>
              {busy ? 'Chwila…' : '🔔 Włącz powiadomienia'}
            </Button>
          ) : (
            <Button variant="danger" className="col-span-2" disabled={busy}
              onClick={() => run(async () => { setFile(await disablePush()); setEndpoint(null); setMsg('Wyłączone na tym urządzeniu.') })}>
              Wyłącz na tym urządzeniu
            </Button>
          )}
        </div>
        {msg && <p className="text-xs text-slate-300">{msg}</p>}
      </Card>

      {file && (
        <>
          <SectionTitle>Godziny</SectionTitle>
          <Card className="divide-y divide-white/5">
            {([['morning', '8:00', 'Plan dnia'], ['evening', '17:00', 'Przypomnienie o wpisie'], ['weekly', 'Nd 19:00', 'Podsumowanie tygodnia']] as const).map(([k, h, l]) => (
              <label key={k} className="flex items-center justify-between gap-3 p-4">
                <span><b className="text-slate-100">{h}</b> <span className="text-sm text-slate-400">· {l}</span></span>
                <input type="checkbox" className="h-5 w-5 accent-orange-500" checked={file.prefs[k] !== false} disabled={busy}
                  onChange={(e) => run(async () => setFile(await setPrefs({ [k]: e.target.checked })))} />
              </label>
            ))}
          </Card>
          <p className="mt-1 px-1 text-[11px] text-slate-500">Urządzenia: {file.subscriptions.map((s) => s.device).join(', ') || 'brak'}.</p>
        </>
      )}

      <SectionTitle>Dzisiejsze treści</SectionTitle>
      <div className="space-y-2">
        {[['8:00', morning], ['17:00', evening], ['Niedziela 19:00 (stan na dziś)', weekly]].map(([h, m]) => {
          const r = m as ReturnType<typeof buildReminder>
          return (
            <Card key={h as string} className="p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{h as string}</div>
              {r ? <><div className="mt-0.5 text-sm font-bold text-slate-100">{r.title}</div><div className="whitespace-pre-line text-xs text-slate-400">{r.body}</div></>
                : <div className="mt-0.5 text-xs text-slate-500">Nic nie zostanie wysłane (dzień wolny albo wszystko wpisane).</div>}
            </Card>
          )
        })}
        <Button className="w-full" disabled={!sup.supported} onClick={() => run(async () => {
          const r = morning ?? { title: 'Plan półmaraton', body: 'Dziś bez treningu – tak wygląda przypomnienie.' }
          await showLocal(r.title, r.body)
        })}>Pokaż podgląd na tym telefonie</Button>
      </div>

      <SectionTitle>Jednorazowo na GitHubie</SectionTitle>
      <Card className="space-y-2 p-4 text-[13px] leading-snug text-slate-300">
        <p>1. Repozytorium → <b>Settings → Secrets and variables → Actions → New repository secret</b>: nazwa <code className="rounded bg-slate-800 px-1 text-orange-200">GIST_TOKEN</code>, wartość: ten sam token co w Dane.</p>
        <p>2. Zakładka <b>Actions → „Przypomnienia o treningu” → Run workflow</b> – przyjdzie testowe powiadomienie.</p>
        <p className="text-xs text-slate-500">Jeśli powiadomienia nie przychodzą: Ustawienia Androida → Aplikacje → Półmaraton (lub Chrome) → Powiadomienia włączone, a w Bateria → „Bez ograniczeń”.</p>
        <p className="text-xs text-slate-500">Harmonogram GitHuba bywa opóźniony o kilka–kilkanaście minut; skrypt startuje wcześniej i czeka do pełnej godziny.</p>
      </Card>
    </div>
  )
}

function Step({ ok, text, hint }: { ok: boolean; text: string; hint?: string }) {
  return (
    <div className="flex gap-2.5">
      <span className={cx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold', ok ? 'bg-emerald-500 text-emerald-950' : 'bg-slate-700 text-slate-300')}>{ok ? '✓' : '·'}</span>
      <div>
        <div className={cx('text-sm', ok ? 'text-slate-100' : 'text-slate-300')}>{text}</div>
        {hint && <div className="text-xs text-slate-500">{hint}</div>}
      </div>
    </div>
  )
}
