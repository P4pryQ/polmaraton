import { useRef, useState, type ReactNode } from 'react'
import {
  Button, Card, NumberField, SectionTitle, TextField, TimeField, TypeBadge, confirmAction, cx, inputCls, Label,
} from '../components/ui'
import { HM_KM, paceSec, raceRows } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtDate, fmtHms, fmtMs } from '../lib/format'
import { newId, restorePlan, restoreTraining, setConfig } from '../lib/model'
import { seed, store, type SyncInfo } from '../lib/store'
import type { Race, Target, Zone } from '../lib/types'

export type MorePage = 'menu' | 'strefy' | 'zawody' | 'silownia' | 'start' | 'zmiany' | 'sync'

const ITEMS: { id: MorePage; title: string; sub: string; icon: string }[] = [
  { id: 'strefy', title: 'Strefy', sub: 'Strefy HR, tempa i tempa docelowe', icon: '❤️' },
  { id: 'zawody', title: 'Zawody', sub: 'Daty, cele, tempo i splity', icon: '🏁' },
  { id: 'silownia', title: 'Siłownia', sub: 'Ćwiczenia, serie, przerwy', icon: '🏋️' },
  { id: 'start', title: 'Start', sub: 'Cele, struktura, zasady', icon: '🧭' },
  { id: 'zmiany', title: 'Zmiany w planie', sub: 'Przywracanie oryginału z Excela', icon: '↺' },
  { id: 'sync', title: 'Sync / Backup', sub: 'GitHub Gist, eksport i import JSON', icon: '☁️' },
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
      {page === 'start' && <StartPage />}
      {page === 'zmiany' && <ChangesPage />}
      {page === 'sync' && <SyncPage />}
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
              <TimeField label="Czas" value={t.timeSec} onChange={(v) => setTarget(t.id, { timeSec: v })} />
              {edit && <TextField label="Nazwa" value={t.label} onChange={(v) => setTarget(t.id, { label: v })} />}
            </div>
            {edit && <div className="mt-2"><TextField label="Uwagi" value={t.notes} onChange={(v) => setTarget(t.id, { notes: v })} /></div>}
          </Card>
        ))}
      </div>
      <Intro>Tempo = czas / {String(HM_KM).replace('.', ',')} km. Czasy celów są powiązane z zakładką Zawody (jak =Strefy!B14 w Excelu).</Intro>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button disabled={!state.config.zones} onClick={() => confirmAction('Przywrócić strefy HR z Excela?') && store.update((s) => setConfig(s, 'zones', undefined))}>↺ Strefy z Excela</Button>
        <Button disabled={!state.config.targets} onClick={() => confirmAction('Przywrócić tempa docelowe z Excela?') && store.update((s) => setConfig(s, 'targets', undefined))}>↺ Cele z Excela</Button>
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
                  <TimeField label="Cel (czas)" value={r.goalSec} onChange={(v) => setGoal(r.race, v)} />
                </div>
                {r.race.targetId && <p className="text-[11px] text-slate-500">Cel jest powiązany z tabelą „Tempa docelowe” w Strefach.</p>}
                <Button variant="danger" className="w-full" onClick={() => confirmAction('Usunąć ten start?') && store.update((s) => setConfig(s, 'races', races.filter((x) => x.id !== r.race.id)))}>Usuń start</Button>
              </div>
            </details>
          </Card>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={() => store.update((s) => setConfig(s, 'races', [...races, { id: newId(), name: 'Nowy start', date: null, targetId: null, goalSec: 6000 }]))}>+ Dodaj start</Button>
        <Button disabled={!state.config.races} onClick={() => confirmAction('Przywrócić starty z Excela?') && store.update((s) => setConfig(s, 'races', undefined))}>↺ Starty z Excela</Button>
      </div>
      <Intro>{seed.races.footnote}</Intro>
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
      <H1>Zmiany w planie</H1>
      <Intro>Dane z Excela są nienaruszone – Twoje zmiany leżą osobno i można je w każdej chwili cofnąć. Wpisy wykonania (Wykonano, km, HR, notatki) zostają przy przywracaniu planu.</Intro>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Card className="p-3"><div className="text-2xl font-extrabold text-amber-300">{edited.length}</div><div className="text-[11px] text-slate-400">zmienionych</div></Card>
        <Card className="p-3"><div className="text-2xl font-extrabold text-sky-300">{state.added.length}</div><div className="text-[11px] text-slate-400">dodanych</div></Card>
        <Card className="p-3"><div className="text-2xl font-extrabold text-rose-300">{deleted.length}</div><div className="text-[11px] text-slate-400">usuniętych</div></Card>
      </div>
      <Button variant="danger" className="mt-3 w-full" disabled={!edited.length && !state.added.length && !deleted.length}
        onClick={() => confirmAction('Przywrócić CAŁY plan z Excela? Zmiany, dodane i usunięte treningi zostaną cofnięte (wpisy wykonania zostają).') && store.update(restorePlan)}>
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
            <Button className="px-3 py-1.5" onClick={() => store.update((s) => restoreTraining(s, t.id))}>Przywróć</Button>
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
            <Button className="px-3 py-1.5" onClick={() => store.update((s) => restoreTraining(s, t.id))}>Oryginał</Button>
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
  conflict: 'Konflikt',
}
export const SYNC_DOT: Record<SyncInfo['status'], string> = {
  off: 'bg-slate-500',
  pending: 'bg-amber-400',
  syncing: 'bg-sky-400 animate-pulse',
  ok: 'bg-emerald-400',
  offline: 'bg-slate-400',
  error: 'bg-rose-500',
  conflict: 'bg-rose-500 animate-pulse',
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
      if (!confirmAction('Zastąpić obecne wpisy i zmiany danymi z pliku?')) return
      store.importState(data)
      setMsg('Zaimportowano backup.')
    } catch (e) {
      setMsg('Nie udało się wczytać pliku: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  return (
    <div>
      <H1>Sync / Backup</H1>
      <Card className="mt-3 p-4">
        <div className="flex items-center gap-2">
          <span className={cx('h-2.5 w-2.5 rounded-full', SYNC_DOT[sync.status])} />
          <span className="font-semibold text-slate-100">{SYNC_LABEL[sync.status]}</span>
          {sync.dirty && sync.status !== 'off' && <span className="text-xs text-amber-300">· niewysłane zmiany</span>}
        </div>
        {sync.message && <p className={cx('mt-1 text-xs', sync.status === 'error' || sync.status === 'conflict' ? 'text-rose-300' : 'text-slate-400')}>{sync.message}</p>}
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
      <Card className="p-4"><p className="text-xs leading-relaxed text-slate-400">{'Dane zapisują się od razu na urządzeniu (działa offline). Po każdej zmianie, z opóźnieniem ~0,8 s, wysyłają się w tle do prywatnego Gista. Po otwarciu aplikacji / powrocie do sieci pobiera się nowsza wersja z chmury. Jeśli zmiany są w obu miejscach naraz, aplikacja pokaże „Konflikt” i poprosi o wybór.'}</p></Card>
    </div>
  )
}
