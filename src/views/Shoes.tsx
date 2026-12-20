import { useMemo } from 'react'
import { Badge, Button, Card, CommitTextField, NumberField, SectionTitle, TextArea, confirmAction, cx } from '../components/ui'
import { shoeRows, type ShoeStatus } from '../lib/calc'
import { useDerived } from '../lib/derived'
import { fmtKm } from '../lib/format'
import { newId, renameShoeInTrainings, setConfig } from '../lib/model'
import { seed, store } from '../lib/store'
import type { Shoe } from '../lib/types'

const STATUS_CLS: Record<ShoeStatus, string> = {
  OK: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  'Planuj wymianę': 'bg-amber-400/15 text-amber-200 ring-amber-400/30',
  Wymień: 'bg-rose-500/20 text-rose-200 ring-rose-500/40',
}

export function ShoesView() {
  const { shoes, trainings, logs, state } = useDerived()
  const rows = useMemo(() => shoeRows(shoes, trainings, logs), [shoes, trainings, logs])

  const save = (next: Shoe[]) => store.update((s) => setConfig(s, 'shoes', next))
  const patch = (id: string, p: Partial<Shoe>) => {
    const old = shoes.find((x) => x.id === id)
    store.update((s) => {
      let n = setConfig(s, 'shoes', shoes.map((x) => (x.id === id ? { ...x, ...p } : x)))
      if (old && p.name !== undefined && p.name !== old.name) n = renameShoeInTrainings(seed, n, old.name, p.name)
      return n
    })
  }

  return (
    <div className="pt-2">
      <p className="px-1 text-xs leading-relaxed text-slate-400">Przebieg początkowy i nazwę zmieniasz w „Edytuj parę”. Reszta liczy się z „Km wykonane” w Treningach. Status: ≥ 600 km „Planuj wymianę”, ≥ 800 km „Wymień”.</p>
      <div className="mt-3 space-y-3">
        {rows.map((r) => {
          const pctNow = Math.min(r.current / 800, 1) * 100
          const pctAfter = Math.min(r.forecast / 800, 1) * 100
          return (
            <Card key={r.shoe.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-lg font-extrabold text-slate-50">{r.shoe.name || 'Bez nazwy'}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1.5">
                    <Badge className={STATUS_CLS[r.statusNow]}>Teraz: {r.statusNow}</Badge>
                    <Badge className={STATUS_CLS[r.statusAfter]}>Po planie: {r.statusAfter}</Badge>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold tabular-nums text-slate-50">{fmtKm(r.current)}</div>
                  <div className="text-[11px] text-slate-400">km teraz</div>
                </div>
              </div>
              {/* licznik do 800 km z progiem 600 */}
              <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-slate-800">
                <div className="absolute inset-y-0 left-0 bg-slate-600/60" style={{ width: `${pctAfter}%` }} />
                <div className={cx('absolute inset-y-0 left-0', r.statusNow === 'OK' ? 'bg-emerald-500' : r.statusNow === 'Wymień' ? 'bg-rose-500' : 'bg-amber-400')} style={{ width: `${pctNow}%` }} />
                <div className="absolute inset-y-0 w-0.5 bg-amber-300/80" style={{ left: '75%' }} />
              </div>
              <div className="relative mt-1 h-3 text-[10px] text-slate-500 tabular-nums"><span className="absolute left-0">0</span><span className="absolute -translate-x-1/2" style={{ left: '75%' }}>600</span><span className="absolute right-0">800 km</span></div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[12px] tabular-nums">
                <KV k="Przebieg początkowy" v={`${fmtKm(r.shoe.startKm)} km`} />
                <KV k="Km wykonane w planie" v={`${fmtKm(r.kmDoneInPlan)} km`} />
                <KV k="Km zaplanowane w planie" v={`${fmtKm(r.kmPlanned)} km`} />
                <KV k="Prognoza po planie" v={`${fmtKm(r.forecast)} km`} />
              </div>

              <details className="mt-3 group">
                <summary className="cursor-pointer list-none text-sm font-semibold text-orange-300">Edytuj parę ▾</summary>
                <div className="mt-3 space-y-3">
                  <CommitTextField label="Nazwa (zmiana przepisze ją w treningach)" value={r.shoe.name} onCommit={(v) => patch(r.shoe.id, { name: v })} />
                  <NumberField label="Przebieg początkowy" suffix="km" value={r.shoe.startKm} onChange={(v) => patch(r.shoe.id, { startKm: v ?? 0 })} />
                  <TextArea label="Charakter" rows={3} value={r.shoe.character} onChange={(v) => patch(r.shoe.id, { character: v })} />
                  <Button variant="danger" className="w-full" onClick={() => {
                    if (confirmAction(`Usunąć parę „${r.shoe.name}”? Treningi zachowają nazwę butów.`)) save(shoes.filter((x) => x.id !== r.shoe.id))
                  }}>Usuń parę</Button>
                </div>
              </details>
              {r.shoe.character && <p className="mt-2 text-[12px] leading-snug text-slate-400">{r.shoe.character}</p>}
            </Card>
          )
        })}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button onClick={() => save([...shoes, { id: newId(), name: `Nowa para ${shoes.length + 1}`, startKm: 0, character: '' }])}>+ Dodaj parę</Button>
        <Button disabled={!state.config.shoes} onClick={() => {
          if (confirmAction('Przywrócić buty z Excela? (nazwy w treningach nie zostaną zmienione)')) store.update((s) => setConfig(s, 'shoes', undefined))
        }}>↺ Buty z Excela</Button>
      </div>

      <SectionTitle>Reguła doboru</SectionTitle>
      <div className="space-y-2">
        {seed.shoes.rules.map((r, i) => (
          <Card key={i} className="p-3">
            <div className="text-[13px] font-semibold text-slate-100">{r.training}</div>
            <div className="mt-0.5 text-[12px] font-bold text-orange-300">👟 {r.shoe}</div>
            <div className="mt-1 text-[12px] leading-snug text-slate-400">{r.why}</div>
          </Card>
        ))}
      </div>
      <div className="mt-4 space-y-2 px-1">
        {seed.shoes.notes.map((n, i) => <p key={i} className="text-[12px] leading-relaxed text-slate-400">{n}</p>)}
      </div>
    </div>
  )
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-slate-800/50 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{k}</div>
      <div className="font-bold text-slate-100">{v}</div>
    </div>
  )
}
