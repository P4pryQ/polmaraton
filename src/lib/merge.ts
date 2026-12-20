/**
 * Scalanie stanu między urządzeniami „po jednostkach”.
 * Jednostka = log jednego treningu, edycja jednego treningu, jeden dodany/usunięty trening,
 * jedna sekcja konfiguracji, jeden tydzień, jeden dzień pomiarów, jedno ustawienie.
 * Każda jednostka ma znacznik czasu ostatniej zmiany; przy scalaniu wygrywa nowsza.
 */
import type { UserState } from './types'
import { normalizeState } from './model'

type Units = Map<string, string> // klucz -> JSON wartości

export function units(s: UserState): Units {
  const m: Units = new Map()
  for (const [k, v] of Object.entries(s.logs)) m.set(`log:${k}`, JSON.stringify(v))
  for (const [k, v] of Object.entries(s.planEdits)) m.set(`edit:${k}`, JSON.stringify(v))
  for (const k of s.deleted) m.set(`del:${k}`, '1')
  for (const t of s.added) m.set(`add:${t.id}`, JSON.stringify(t))
  for (const [k, v] of Object.entries(s.config)) if (v !== undefined) m.set(`cfg:${k}`, JSON.stringify(v))
  for (const [k, v] of Object.entries(s.weekEdits)) m.set(`wk:${k}`, JSON.stringify(v))
  for (const [k, v] of Object.entries(s.daily)) m.set(`day:${k}`, JSON.stringify(v))
  for (const [k, v] of Object.entries(s.settings)) m.set(`set:${k}`, JSON.stringify(v))
  return m
}

function put(s: UserState, key: string, json: string) {
  const i = key.indexOf(':')
  const kind = key.slice(0, i), id = key.slice(i + 1)
  const v = JSON.parse(json)
  switch (kind) {
    case 'log': s.logs[id] = v; break
    case 'edit': s.planEdits[id] = v; break
    case 'del': s.deleted.push(id); break
    case 'add': s.added.push(v); break
    case 'cfg': (s.config as Record<string, unknown>)[id] = v; break
    case 'wk': s.weekEdits[id] = v; break
    case 'day': s.daily[id] = v; break
    case 'set': s.settings[id] = v; break
  }
}

/** Ustawia znaczniki czasu jednostkom, które zmieniły się między prev a next. */
export function stampChanges(prev: UserState, next: UserState, now = new Date().toISOString()): UserState {
  const a = units(prev), b = units(next)
  const stamps = { ...next.stamps }
  let changed = false
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(k) !== b.get(k)) {
      stamps[k] = now
      changed = true
    }
  }
  return changed ? { ...next, stamps } : next
}

export interface MergeResult {
  state: UserState
  conflicts: string[] // jednostki zmienione na obu urządzeniach od ostatniej synchronizacji
}

export function mergeStates(localRaw: UserState, remoteRaw: UserState, lastSyncAt: string | null): MergeResult {
  const local = normalizeState(localRaw), remote = normalizeState(remoteRaw)
  const ul = units(local), ur = units(remote)
  const out = normalizeState({})
  const stamps: Record<string, string> = {}
  const conflicts: string[] = []
  const keys = new Set([...ul.keys(), ...ur.keys(), ...Object.keys(local.stamps), ...Object.keys(remote.stamps)])
  for (const k of keys) {
    const tl = local.stamps[k] ?? '', tr = remote.stamps[k] ?? ''
    const vl = ul.get(k), vr = ur.get(k)
    let pickLocal: boolean
    if (tl !== tr) pickLocal = tl > tr
    else if (vl === vr) pickLocal = true
    else pickLocal = vr === undefined // remis bez znaczników: wygrywa ta strona, która ma wartość (domyślnie chmura)
    const v = pickLocal ? vl : vr
    if (v !== undefined) put(out, k, v)
    const t = tl > tr ? tl : tr
    if (t) stamps[k] = t
    if (lastSyncAt && vl !== vr && tl > lastSyncAt && tr > lastSyncAt) conflicts.push(k)
  }
  out.stamps = stamps
  out.updatedAt = local.updatedAt > remote.updatedAt ? local.updatedAt : remote.updatedAt
  return { state: out, conflicts }
}

/** Ten sam stan (dane + znaczniki), niezależnie od kolejności kluczy. */
export function sameState(a: UserState, b: UserState): boolean {
  const ua = units(a), ub = units(b)
  if (ua.size !== ub.size) return false
  for (const [k, v] of ua) if (ub.get(k) !== v) return false
  const sa = Object.keys(a.stamps), sb = Object.keys(b.stamps)
  if (sa.length !== sb.length) return false
  return sa.every((k) => a.stamps[k] === b.stamps[k])
}

export function describeUnit(key: string): string {
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
  return ({ log: 'wpis treningu', edit: 'edycja treningu', del: 'usunięcie treningu', add: 'dodany trening', cfg: 'konfiguracja', wk: 'tydzień', day: 'pomiar', set: 'ustawienie' } as Record<string, string>)[kind] + ` (${id})`
}
