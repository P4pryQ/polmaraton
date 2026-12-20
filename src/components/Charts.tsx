import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { WeekRow } from '../lib/calc'
import { fmtDate, fmtKm } from '../lib/format'

/* Paleta (zwalidowana skryptem dataviz na tle #0f172a): seria 1 = niebieski, seria 2 = pomarańczowy, plan = neutralny. */
const C = {
  done: '#338ced',
  match: '#e76624',
  plan: '#475569',
  grid: 'rgba(148,163,184,0.14)',
  axis: '#94a3b8',
  surface: '#0f172a',
  ref: '#94a3b8',
  warn: '#f59e0b',
}

function niceMax(v: number) {
  if (v <= 0) return 10
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}

function Tip({ x, w, children }: { x: number; w: number; children: ReactNode }) {
  const left = Math.min(Math.max(x / w, 0.18), 0.82) * 100
  return (
    <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] leading-tight text-slate-200 shadow-lg ring-1 ring-white/10" style={{ left: `${left}%` }}>
      {children}
    </div>
  )
}

function Key({ color, label, line }: { color: string; label: string; line?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
      {line ? <span className="h-0.5 w-3 rounded" style={{ background: color }} /> : <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />}
      {label}
    </span>
  )
}

// ------------------------------------------------------------------ km tygodniowo

export function WeeklyKmChart({ rows, currentWeek }: { rows: WeekRow[]; currentWeek?: number }) {
  const W = 360, H = 180, L = 30, R = 6, T = 12, B = 22
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  const max = niceMax(Math.max(...rows.map((r) => Math.max(r.kmPlan + r.kmMatches, r.kmDone)), 10))
  const band = (W - L - R) / Math.max(rows.length, 1)
  const bw = Math.max(band - 2, 2) // 2px odstępu między słupkami
  const y = (v: number) => T + (H - T - B) * (1 - v / max)
  const ticks = [0, max / 2, max]

  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const x = ((clientX - r.left) / r.width) * W
    const i = Math.floor((x - L) / band)
    setHover(i >= 0 && i < rows.length ? i : null)
  }
  const h = hover != null ? rows[hover] : null

  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-x-3 gap-y-1">
        <Key color={C.plan} label="Plan (bez meczów)" />
        <Key color={C.match} label="Mecze (szac.)" />
        <Key color={C.done} label="Wykonane" />
      </div>
      <div className="relative">
        {h && (
          <Tip x={L + (hover! + 0.5) * band} w={W}>
            <div className="font-bold text-slate-50">Tydz. {h.meta.week} · {fmtDate(h.meta.monday)}</div>
            <div><b className="text-slate-50">{fmtKm(h.kmDone)}</b> km wykonane</div>
            <div><b className="text-slate-50">{fmtKm(h.kmPlan)}</b> km plan{h.kmMatches ? <> + <b className="text-slate-50">{fmtKm(h.kmMatches)}</b> mecze</> : null}</div>
          </Tip>
        )}
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y select-none" role="img" aria-label="Kilometry tygodniowo: plan, mecze i wykonanie"
          onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => e.buttons || e.pointerType === 'mouse' ? pick(e.clientX) : null} onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={C.grid} />
              <text x={L - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill={C.axis}>{Math.round(t)}</text>
            </g>
          ))}
          <text x={L - 4} y={T - 3} textAnchor="end" fontSize="8" fill={C.axis}>km</text>
          {rows.map((r, i) => {
            const x = L + i * band + 1
            const planTop = y(r.kmPlan)
            const matchTop = y(r.kmPlan + r.kmMatches)
            return (
              <g key={r.meta.week} opacity={hover == null || hover === i ? 1 : 0.55}>
                {r.kmPlan > 0 && <rect x={x} y={planTop} width={bw} height={y(0) - planTop} rx={Math.min(2, bw / 2)} fill={C.plan} />}
                {r.kmMatches > 0 && <rect x={x} y={matchTop} width={bw} height={Math.max(planTop - matchTop - 2, 1)} rx={Math.min(2, bw / 2)} fill={C.match} />}
                {r.kmDone > 0 && <rect x={x + bw * 0.2} y={y(r.kmDone)} width={bw * 0.6} height={y(0) - y(r.kmDone)} rx={Math.min(1.5, bw / 3)} fill={C.done} stroke={C.surface} strokeWidth={0.5} />}
              </g>
            )
          })}
          {currentWeek != null && (() => {
            const i = rows.findIndex((r) => r.meta.week === currentWeek)
            if (i < 0) return null
            const x = L + (i + 0.5) * band
            return (
              <g>
                <line x1={x} x2={x} y1={T} y2={H - B} stroke={C.ref} strokeDasharray="2 3" />
                <text x={x} y={H - 8} textAnchor="middle" fontSize="9" fill="#fdba74" fontWeight="700">teraz</text>
              </g>
            )
          })()}
          {rows.filter((_, i) => i % 5 === 0 && Math.abs(rows.findIndex((x) => x.meta.week === currentWeek) - i) > 1).map((r) => {
            const i = rows.indexOf(r)
            return <text key={r.meta.week} x={L + (i + 0.5) * band} y={H - 8} textAnchor="middle" fontSize="9" fill={C.axis}>{r.meta.week}</text>
          })}
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke={C.axis} strokeOpacity={0.4} />
        </svg>
      </div>
      <DataTable head={['Tydz.', 'Plan', 'Mecze', 'Wyk.']} rows={rows.map((r) => [String(r.meta.week), fmtKm(r.kmPlan), fmtKm(r.kmMatches), fmtKm(r.kmDone)])} />
    </div>
  )
}

// ------------------------------------------------------------------ wykres liniowy w czasie

export interface Pt {
  date: string
  y: number
  sub?: string
}
export interface RefLine {
  y: number
  label: string
  color?: string
}

export function TimeLineChart({ points, unit, fmt = (v) => String(Math.round(v)), refs = [], invertNote, emptyText }: {
  points: Pt[]; unit: string; fmt?: (v: number) => string; refs?: RefLine[]; invertNote?: string; emptyText: string
}) {
  const W = 360, H = 160, L = 34, R = 8, T = 12, B = 22
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  const pts = useMemo(() => [...points].sort((a, b) => (a.date < b.date ? -1 : 1)), [points])
  if (pts.length === 0) return <p className="rounded-xl bg-slate-800/40 p-4 text-center text-xs text-slate-500">{emptyText}</p>

  const ts = pts.map((p) => new Date(p.date + 'T12:00:00').getTime())
  const t0 = Math.min(...ts), t1 = Math.max(...ts, t0 + 86400000 * 7)
  const ys = [...pts.map((p) => p.y), ...refs.map((r) => r.y)]
  let lo = Math.min(...ys), hi = Math.max(...ys)
  const pad = Math.max((hi - lo) * 0.15, 2)
  lo -= pad
  hi += pad
  const x = (t: number) => L + ((t - t0) / (t1 - t0)) * (W - L - R)
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo))
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(ts[i]).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ')
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad]

  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const px = ((clientX - r.left) / r.width) * W
    let best = 0, bd = Infinity
    ts.forEach((t, i) => {
      const d = Math.abs(x(t) - px)
      if (d < bd) { bd = d; best = i }
    })
    setHover(best)
  }
  const h = hover != null ? pts[hover] : null

  return (
    <div>
      {(refs.length > 0 || invertNote) && (
        <div className="mb-1 flex flex-wrap gap-x-3 gap-y-1">
          {refs.map((r) => <Key key={r.label} color={r.color ?? C.ref} label={r.label} line />)}
          {invertNote && <span className="text-[11px] text-slate-500">{invertNote}</span>}
        </div>
      )}
      <div className="relative">
        {h && (
          <Tip x={x(ts[hover!])} w={W}>
            <div><b className="text-slate-50">{fmt(h.y)}</b> {unit}</div>
            <div className="text-slate-400">{fmtDate(h.date, true)}{h.sub ? ` · ${h.sub}` : ''}</div>
          </Tip>
        )}
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y select-none" role="img" aria-label={`Wykres: ${unit}`}
          onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => e.buttons || e.pointerType === 'mouse' ? pick(e.clientX) : null} onPointerLeave={() => setHover(null)}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={C.grid} />
              <text x={L - 4} y={y(t) + 3} textAnchor="end" fontSize="9" fill={C.axis}>{fmt(t)}</text>
            </g>
          ))}
          {refs.map((r) => (
            <line key={r.label} x1={L} x2={W - R} y1={y(r.y)} y2={y(r.y)} stroke={r.color ?? C.ref} strokeDasharray="4 3" strokeWidth={1.25} />
          ))}
          {hover != null && <line x1={x(ts[hover])} x2={x(ts[hover])} y1={T} y2={H - B} stroke={C.axis} strokeOpacity={0.5} />}
          <path d={path} fill="none" stroke={C.done} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) => (
            <circle key={i} cx={x(ts[i])} cy={y(p.y)} r={hover === i ? 5 : 4} fill={C.done} stroke={C.surface} strokeWidth={2} />
          ))}
          <text x={L} y={H - 6} fontSize="9" fill={C.axis}>{fmtDate(pts[0].date)}</text>
          <text x={W - R} y={H - 6} textAnchor="end" fontSize="9" fill={C.axis}>{fmtDate(pts[pts.length - 1].date)}</text>
        </svg>
      </div>
      <DataTable head={['Data', unit]} rows={pts.map((p) => [fmtDate(p.date, true), fmt(p.y) + (p.sub ? ` (${p.sub})` : '')])} />
    </div>
  )
}

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <details className="mt-1">
      <summary className="cursor-pointer list-none text-[11px] font-semibold text-slate-500">Pokaż dane w tabeli ▾</summary>
      <div className="mt-2 max-h-56 overflow-auto rounded-lg ring-1 ring-white/5">
        <table className="w-full text-[11px] tabular-nums">
          <thead className="sticky top-0 bg-slate-800 text-slate-400">
            <tr>{head.map((h) => <th key={h} className="px-2 py-1 text-left font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="odd:bg-slate-900 even:bg-slate-800/40 text-slate-300">{r.map((c, j) => <td key={j} className="px-2 py-1">{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export const CHART_COLORS = C
