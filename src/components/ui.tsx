import { useEffect, useState, type ReactNode } from 'react'
import { fmtHms, numToInput, parseHms, parseNum } from '../lib/format'
import type { Status } from '../lib/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const TYPE_STYLE: Record<string, string> = {
  'Bieg jakość': 'bg-orange-500/15 text-orange-300 ring-orange-500/30',
  'Bieg spokojny': 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30',
  'Bieg długi': 'bg-sky-500/15 text-sky-300 ring-sky-500/30',
  'Dom (bieg)': 'bg-teal-500/15 text-teal-300 ring-teal-500/30',
  Siłownia: 'bg-violet-500/15 text-violet-300 ring-violet-500/30',
  Test: 'bg-yellow-400/15 text-yellow-200 ring-yellow-400/30',
  Zawody: 'bg-amber-400/20 text-amber-200 ring-amber-400/40',
  Regeneracja: 'bg-slate-500/15 text-slate-300 ring-slate-500/30',
  Mecz: 'bg-rose-500/15 text-rose-300 ring-rose-500/30',
}

export const WEEKTYPE_STYLE: Record<string, string> = {
  ODCIĄŻENIE: 'bg-orange-500/20 text-orange-200 ring-orange-500/40',
  TEST: 'bg-yellow-400/20 text-yellow-100 ring-yellow-400/40',
  ZAWODY: 'bg-amber-400/25 text-amber-100 ring-amber-400/50',
  TAPER: 'bg-sky-500/20 text-sky-100 ring-sky-500/40',
  Budowa: 'bg-slate-600/30 text-slate-300 ring-slate-500/30',
}

export const WEEKTYPE_BORDER: Record<string, string> = {
  ODCIĄŻENIE: 'border-l-orange-500',
  TEST: 'border-l-yellow-400',
  ZAWODY: 'border-l-amber-400',
  TAPER: 'border-l-sky-500',
}

export const STATUS_STYLE: Record<Status, string> = {
  Tak: 'bg-emerald-500 text-emerald-950',
  Częściowo: 'bg-amber-400 text-amber-950',
  Nie: 'bg-rose-500 text-rose-50',
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap', className)}>
      {children}
    </span>
  )
}

export function TypeBadge({ type }: { type: string }) {
  return <Badge className={TYPE_STYLE[type] ?? 'bg-slate-500/15 text-slate-300 ring-slate-500/30'}>{type || '—'}</Badge>
}

export function WeekTypeBadge({ type }: { type: string }) {
  if (!type) return null
  return <Badge className={WEEKTYPE_STYLE[type] ?? WEEKTYPE_STYLE.Budowa}>{type}</Badge>
}

export function StatusPill({ status }: { status?: Status | null }) {
  if (!status) return <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-400">brak</span>
  return <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-bold', STATUS_STYLE[status])}>{status}</span>
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={cx('rounded-2xl bg-slate-900/80 ring-1 ring-white/5', onClick && 'cursor-pointer active:bg-slate-800/80 transition-colors', className)}
    >
      {children}
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-end justify-between gap-2 px-1">
      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">{children}</h2>
      {right}
    </div>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">{children}</span>
}

export const inputCls =
  'w-full rounded-xl bg-slate-800/80 px-3 py-2.5 text-base text-slate-100 ring-1 ring-white/10 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-400/70'

export function TextField({ label, value, onChange, placeholder, type = 'text', list }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; list?: string
}) {
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <input className={inputCls} type={type} value={value} placeholder={placeholder} list={list} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export function TextArea({ label, value, onChange, rows = 4, placeholder }: {
  label?: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string
}) {
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <textarea className={cx(inputCls, 'leading-snug')} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

/** Pole liczbowe z przecinkiem dziesiętnym; zapisuje tylko poprawne liczby lub pustkę (null). */
export function NumberField({ label, value, onChange, placeholder, decimal = true, suffix }: {
  label?: string; value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; decimal?: boolean; suffix?: string
}) {
  const [text, setText] = useState(numToInput(value))
  useEffect(() => {
    if (parseNum(text) !== (value ?? null)) setText(numToInput(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <div className="relative">
        <input
          className={cx(inputCls, suffix && 'pr-12')}
          inputMode={decimal ? 'decimal' : 'numeric'}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d.,-]/g, '')
            setText(t)
            const v = parseNum(t)
            if (t.trim() === '' || v !== null) onChange(v)
          }}
        />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">{suffix}</span>}
      </div>
    </label>
  )
}

/** Pole czasu h:mm:ss albo mm:ss (puste = brak, gdy optional) */
export function TimeField({ label, value, onChange, optional, placeholder = 'h:mm:ss' }: {
  label?: string; value: number | null | undefined; onChange: (sec: number | null) => void; optional?: boolean; placeholder?: string
}) {
  const [text, setText] = useState(value != null ? fmtHms(value) : '')
  const [bad, setBad] = useState(false)
  useEffect(() => {
    if (parseHms(text) !== (value ?? null)) setText(value != null ? fmtHms(value) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <input
        className={cx(inputCls, 'tabular-nums', bad && 'ring-rose-500')}
        inputMode="numeric"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d:]/g, '')
          setText(t)
          if (optional && t.trim() === '') { setBad(false); return onChange(null) }
          const v = parseHms(t)
          setBad(v === null)
          if (v !== null) onChange(v)
        }}
      />
    </label>
  )
}

/** Liczy się tylko część przed separatorem: "52,5" -> 52 min */
const minToSec = (t: string) => parseInt(t, 10) * 60 || null

/** Czas podawany w pełnych minutach; zapis w sekundach, w polu podgląd h:mm:ss (puste = brak). */
export function MinutesField({ label, value, onChange, placeholder }: {
  label?: string; value: number | null | undefined; onChange: (sec: number | null) => void; placeholder?: string
}) {
  const toText = (sec: number | null | undefined) => (sec != null ? String(Math.round(sec / 60)) : '')
  const [text, setText] = useState(toText(value))
  useEffect(() => {
    if (minToSec(text) !== (value ?? null)) setText(toText(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <div className="relative">
        <input
          className={cx(inputCls, 'min-h-12 pr-32 tabular-nums')}
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={3}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          onBlur={() => setText(toText(value))}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            // separator zostaje w polu do wyjścia, inaczej "52,5" wpisywane po znaku dałoby 525
            const t = e.target.value.replace(/[^\d.,:]/g, '')
            setText(t)
            onChange(minToSec(t))
          }}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm tabular-nums text-slate-400">
          min{value != null && <> = <b className="text-slate-200">{fmtHms(value)}</b></>}
        </span>
      </div>
    </label>
  )
}

export function SelectField({ label, value, onChange, options }: {
  label?: string; value: string; onChange: (v: string) => void; options: (string | { value: string; label: string })[]
}) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o || '—' } : o))
  if (!opts.some((o) => o.value === value)) opts.unshift({ value, label: value || '—' })
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <select className={cx(inputCls, 'appearance-none bg-[length:12px] pr-8')} value={value} onChange={(e) => onChange(e.target.value)} style={chevron}>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}

export const chevron = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2394a3b8' stroke-width='2' fill='none'/%3E%3C/svg%3E\")",
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 12px center',
  backgroundSize: '12px',
} as const

export function Button({ children, onClick, variant = 'secondary', className, disabled, type = 'button' }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; className?: string; disabled?: boolean; type?: 'button' | 'submit'
}) {
  const v = {
    primary: 'bg-orange-500 text-slate-950 hover:bg-orange-400 font-bold',
    secondary: 'bg-slate-800 text-slate-100 ring-1 ring-white/10 hover:bg-slate-700',
    danger: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/25',
    ghost: 'text-slate-300 hover:bg-slate-800',
  }[variant]
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={cx('inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-40', v, className)}>
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ value, options, onChange, className }: {
  value: T; options: { value: T; label: ReactNode; activeClass?: string }[]; onChange: (v: T) => void; className?: string
}) {
  return (
    <div className={cx('grid gap-1 rounded-xl bg-slate-800/70 p-1 ring-1 ring-white/5', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('rounded-lg px-2 py-2 text-sm font-semibold transition', value === o.value ? o.activeClass ?? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-200')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Bar({ parts, className }: { parts: { value: number; className: string }[]; className?: string }) {
  const total = Math.max(parts.reduce((a, p) => a + p.value, 0), 1)
  return (
    <div className={cx('flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-slate-800', className)}>
      {parts.map((p, i) => p.value > 0 && <div key={i} className={p.className} style={{ width: `${(p.value / total) * 100}%` }} />)}
    </div>
  )
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: string }) {
  return (
    <Card className="p-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
      <div className={cx('mt-1 text-2xl font-extrabold tabular-nums tracking-tight', accent ?? 'text-slate-50')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400 tabular-nums">{sub}</div>}
    </Card>
  )
}

export function confirmAction(msg: string): boolean {
  return typeof window === 'undefined' ? true : window.confirm(msg)
}

/** Pole tekstowe zatwierdzane dopiero po opuszczeniu (blur/Enter) – np. nazwa butów będąca kluczem. */
export function CommitTextField({ label, value, onCommit }: { label?: string; value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = () => {
    const v = text.trim()
    if (v && v !== value) onCommit(v)
    else setText(value)
  }
  return (
    <label className="block">
      {label && <Label>{label}</Label>}
      <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </label>
  )
}
