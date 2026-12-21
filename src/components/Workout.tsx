import { Fragment, useMemo } from 'react'
import { parseWorkout, zoneTokens } from '../lib/workout'
import type { Zone } from '../lib/types'
import { cx } from './ui'

const ZONE_STYLE = [
  'bg-slate-400/15 text-slate-200 ring-slate-400/30', // Z1
  'bg-emerald-500/15 text-emerald-200 ring-emerald-500/30', // Z2
  'bg-yellow-400/15 text-yellow-100 ring-yellow-400/30', // Z3
  'bg-orange-500/15 text-orange-200 ring-orange-500/35', // Z4
  'bg-rose-500/15 text-rose-200 ring-rose-500/35', // Z5
]

function bpmRange(zones: Zone[], a: number, b: number): string | null {
  const lo = zones.find((z) => z.zone === `Z${a}`)
  const hi = zones.find((z) => z.zone === `Z${b}`)
  if (!lo || !hi || hi.hrTo == null) return null
  return !lo.hrFrom ? `<${hi.hrTo}` : `${lo.hrFrom}–${hi.hrTo}`
}

/** „Z2” → znacznik „Strefa 2 · 138–155”. */
export function ZoneChip({ zone: [a, b], zones, showBpm = true }: { zone: [number, number]; zones: Zone[]; showBpm?: boolean }) {
  const bpm = showBpm ? bpmRange(zones, a, b) : null
  return (
    <span
      title={`Strefa tętna ${a === b ? a : `${a}–${b}`}${bpmRange(zones, a, b) ? ` (${bpmRange(zones, a, b)} bpm)` : ''}`}
      className={cx('mx-px inline-flex items-baseline gap-1 whitespace-nowrap rounded-md px-1.5 py-px text-[0.85em] font-semibold ring-1', ZONE_STYLE[b - 1])}
    >
      Strefa {a === b ? a : `${a}–${b}`}
      {bpm && <span className="text-[0.85em] font-medium tabular-nums opacity-75">{bpm} bpm</span>}
    </span>
  )
}

/** Tekst z podmienionymi oznaczeniami stref tętna. */
export function ZoneText({ text, zones, showBpm = true }: { text: string; zones: Zone[]; showBpm?: boolean }) {
  return (
    <>
      {zoneTokens(text).map((tk, i) =>
        'text' in tk ? <Fragment key={i}>{tk.text}</Fragment> : <ZoneChip key={i} zone={tk.zone} zones={zones} showBpm={showBpm || tk.bpm} />,
      )}
    </>
  )
}

const SECTIONS = [
  { key: 'warmup', label: 'Rozgrzewka', bar: 'border-amber-400/70', text: 'text-amber-300' },
  { key: 'main', label: 'Część główna', bar: 'border-orange-500', text: 'text-orange-400' },
  { key: 'cooldown', label: 'Schłodzenie', bar: 'border-sky-400/70', text: 'text-sky-300' },
] as const

/** Element listy; „Przysiad — 3 × 10 · RPE 7 · przerwa 90 s” → nazwa + parametry. */
function Item({ text, zones }: { text: string; zones: Zone[] }) {
  const m = /^(.+?)\s+—\s+(.+·.+)$/.exec(text)
  if (!m) return <ZoneText text={text} zones={zones} />
  return (
    <>
      <span className="font-semibold text-slate-100">{m[1]}</span>
      <span className="mt-0.5 flex flex-wrap gap-1">
        {m[2].split(/\s+·\s+/).map((p, i) => (
          <span key={i} className="rounded bg-slate-700/60 px-1.5 py-px text-[12px] tabular-nums text-slate-300">{p}</span>
        ))}
      </span>
    </>
  )
}

function Items({ items, zones }: { items: string[]; zones: Zone[] }) {
  if (items.length === 1) return <div className="flex flex-col"><Item text={items[0]} zones={zones} /></div>
  return (
    <ul className="space-y-1.5">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
          <span className="flex min-w-0 flex-col">
            <span><Item text={it} zones={zones} /></span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Opis treningu podzielony na rozgrzewkę / część główną / schłodzenie + uwagi. */
export function WorkoutDesc({ desc, zones, className }: { desc: string; zones: Zone[]; className?: string }) {
  const w = useMemo(() => parseWorkout(desc), [desc])
  if (!desc.trim()) return <p className={cx('text-[14px] text-slate-400', className)}>—</p>

  return (
    <div className={cx('space-y-3 text-[14px] leading-snug text-slate-200', className)}>
      {w.title && <div className="text-[14.5px] font-bold text-slate-50"><ZoneText text={w.title} zones={zones} /></div>}

      {w.structured ? (
        <div className="space-y-2.5">
          {SECTIONS.map((s) =>
            w[s.key].length ? (
              <section key={s.key} className={cx('border-l-2 pl-3', s.bar)}>
                <div className={cx('mb-1 text-[10.5px] font-bold uppercase tracking-wider', s.text)}>{s.label}</div>
                <Items items={w[s.key]} zones={zones} />
              </section>
            ) : null,
          )}
        </div>
      ) : (
        w.main.length > 0 && <Items items={w.main} zones={zones} />
      )}

      {w.notes.length > 0 && (
        <ul className="space-y-1 border-t border-white/5 pt-2 text-[12.5px] text-slate-400">
          {w.notes.map((n, i) => (
            <li key={i} className="flex gap-1.5">
              <span className="shrink-0 text-slate-500">ⓘ</span>
              <span><ZoneText text={n} zones={zones} /></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
