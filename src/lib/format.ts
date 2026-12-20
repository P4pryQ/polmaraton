export function fmtKm(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '–'
  const r = Math.round(v * 10 ** digits) / 10 ** digits
  return r.toLocaleString('pl-PL', { maximumFractionDigits: digits })
}

export function fmtPct(v: number | null | undefined, signed = false): string {
  if (v == null || !Number.isFinite(v)) return '–'
  const p = Math.round(v * 100)
  return `${signed && p > 0 ? '+' : ''}${p}%`
}

/** h:mm:ss (Excel: format h:mm:ss, zaokrąglenie do sekundy) */
export function fmtHms(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '–'
  const t = Math.round(sec)
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** m:ss (tempo /km) */
export function fmtMs(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '–'
  const t = Math.round(sec)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** "1:39:50" / "99:50" / "5990" -> sekundy */
export function parseHms(s: string): number | null {
  const parts = s.trim().split(':').map((x) => x.trim())
  if (!parts.length || parts.some((p) => p === '' || !/^\d+$/.test(p))) return null
  return parts.map(Number).reduce((a, p) => a * 60 + p, 0)
}

export function fmtDate(iso: string | null | undefined, withYear = false): string {
  if (!iso) return '–'
  const [y, m, d] = iso.split('-')
  return withYear ? `${d}.${m}.${y}` : `${Number(d)}.${m}`
}

export function parseNum(s: string): number | null {
  const t = s.replace(',', '.').trim()
  if (t === '') return null
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}

export function numToInput(v: number | null | undefined): string {
  return v == null ? '' : String(v).replace('.', ',')
}
