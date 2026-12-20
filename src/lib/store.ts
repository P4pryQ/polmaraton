import { useSyncExternalStore } from 'react'
import seedJson from '../data/seed.json'
import type { Seed, UserState } from './types'
import { emptyState, isPristine, normalizeState } from './model'
import { createGist, findGist, readGist, writeGist } from './gist'

export const seed = seedJson as unknown as Seed

const K_STATE = 'hmp:state:v1'
const K_META = 'hmp:syncmeta:v1'
const K_GIST = 'hmp:gist:v1' // token + gistId – tylko lokalnie na urządzeniu, nigdy nie synchronizowane

export type SyncStatus = 'off' | 'pending' | 'syncing' | 'ok' | 'offline' | 'error' | 'conflict'

export interface SyncInfo {
  status: SyncStatus
  message: string
  lastSyncAt: string | null
  gistId: string | null
  hasToken: boolean
  dirty: boolean
}

interface Meta {
  dirty: boolean
  remoteSeen: string | null // updatedAt stanu ostatnio widzianego/wysłanego w chmurze
  lastSyncAt: string | null
}
interface GistSettings {
  token: string
  gistId: string
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* brak miejsca / tryb prywatny */
  }
}

export interface Snapshot {
  state: UserState
  sync: SyncInfo
}

class Store {
  private state: UserState = normalizeState(readJson(K_STATE, emptyState()))
  private meta: Meta = readJson<Meta>(K_META, { dirty: false, remoteSeen: null, lastSyncAt: null })
  private gist: GistSettings = readJson<GistSettings>(K_GIST, { token: '', gistId: '' })
  private status: SyncStatus = 'off'
  private message = ''
  private listeners = new Set<() => void>()
  private snap!: Snapshot
  private timer: ReturnType<typeof setTimeout> | null = null
  private running = false
  private rerun = false

  constructor() {
    this.status = this.gist.token ? 'pending' : 'off'
    this.makeSnap()
  }

  // ------------------------------------------------ React
  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snap
  private makeSnap() {
    this.snap = {
      state: this.state,
      sync: {
        status: this.status,
        message: this.message,
        lastSyncAt: this.meta.lastSyncAt,
        gistId: this.gist.gistId || null,
        hasToken: !!this.gist.token,
        dirty: this.meta.dirty,
      },
    }
  }
  private emit() {
    this.makeSnap()
    this.listeners.forEach((l) => l())
  }
  private setStatus(status: SyncStatus, message = '') {
    this.status = status
    this.message = message
    this.emit()
  }

  // ------------------------------------------------ dane
  get current() {
    return this.state
  }

  /** Każda zmiana: natychmiast do localStorage, potem wysyłka w tle (debounce 800 ms). */
  update = (fn: (s: UserState) => UserState) => {
    const next = fn(this.state)
    if (next === this.state) return
    this.state = { ...next, updatedAt: new Date().toISOString() }
    writeJson(K_STATE, this.state)
    this.meta.dirty = true
    writeJson(K_META, this.meta)
    if (this.gist.token && this.status !== 'conflict') {
      this.status = 'pending'
      this.schedule()
    }
    this.emit()
  }

  /** Import z pliku JSON (backup). */
  importState(raw: unknown) {
    const obj = raw && typeof raw === 'object' && 'state' in (raw as object) ? (raw as { state: unknown }).state : raw
    const s = normalizeState(obj)
    this.update(() => s)
  }

  exportPayload() {
    return { app: 'polmaraton-pwa', exportedAt: new Date().toISOString(), source: seed.source, state: this.state }
  }

  private applyRemote(s: UserState) {
    this.state = normalizeState(s)
    writeJson(K_STATE, this.state)
    this.meta = { dirty: false, remoteSeen: this.state.updatedAt, lastSyncAt: new Date().toISOString() }
    writeJson(K_META, this.meta)
  }
  private markPushed() {
    this.meta = { dirty: false, remoteSeen: this.state.updatedAt, lastSyncAt: new Date().toISOString() }
    writeJson(K_META, this.meta)
  }

  // ------------------------------------------------ ustawienia Gista
  get gistSettings() {
    return { ...this.gist }
  }
  setGist(token: string, gistId: string) {
    const changedTarget = token.trim() !== this.gist.token || gistId.trim() !== this.gist.gistId
    this.gist = { token: token.trim(), gistId: gistId.trim() }
    writeJson(K_GIST, this.gist)
    if (changedTarget) {
      // nowe konto/gist: nie zakładamy, że lokalne dane są już w chmurze
      this.meta.remoteSeen = null
      if (!isPristine(this.state)) this.meta.dirty = true
      writeJson(K_META, this.meta)
    }
    if (!this.gist.token) this.setStatus('off')
    else {
      this.status = 'pending'
      void this.autoSync()
    }
  }
  disconnect() {
    this.gist = { token: '', gistId: '' }
    localStorage.removeItem(K_GIST)
    this.setStatus('off')
  }

  // ------------------------------------------------ synchronizacja
  private schedule() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.autoSync(), 800)
  }

  private async ensureGistId(): Promise<string> {
    if (this.gist.gistId) return this.gist.gistId
    let id = await findGist(this.gist.token)
    if (!id) {
      id = await createGist(this.gist.token, this.state)
      this.markPushed()
    }
    this.gist.gistId = id
    writeJson(K_GIST, this.gist)
    return id
  }

  private async guarded(job: () => Promise<void>) {
    if (!this.gist.token) return this.setStatus('off')
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return this.setStatus('offline', 'Brak sieci – zmiany zapisane lokalnie, wyślą się po powrocie online.')
    }
    if (this.running) {
      this.rerun = true
      return
    }
    this.running = true
    this.setStatus('syncing')
    try {
      await job()
    } catch (e) {
      this.setStatus('error', e instanceof Error ? e.message : String(e))
    } finally {
      this.running = false
      if (this.rerun) {
        this.rerun = false
        this.schedule()
      }
    }
  }

  /** Inteligentny sync: pobiera, jeśli w chmurze jest nowsza wersja; wysyła, jeśli lokalnie są zmiany; wykrywa konflikt. */
  autoSync = (): Promise<void> | void => {
    if (this.status === 'conflict') return
    return this.guarded(async () => {
      const id = await this.ensureGistId()
      const remote = await readGist(this.gist.token, id)
      const remoteU = remote?.state?.updatedAt ?? null
      if (!remote || remoteU === this.meta.remoteSeen) {
        if (this.meta.dirty || !remote) {
          await writeGist(this.gist.token, id, this.state)
          this.markPushed()
        } else {
          this.meta.lastSyncAt = new Date().toISOString()
          writeJson(K_META, this.meta)
        }
        return this.setStatus('ok')
      }
      // w chmurze jest coś nowego
      if (!this.meta.dirty || isPristine(this.state)) {
        this.applyRemote(remote.state)
        return this.setStatus('ok', 'Pobrano nowszą wersję z chmury.')
      }
      this.setStatus('conflict', 'Zmiany są i w chmurze, i na tym urządzeniu. Wybierz: „Pobierz z chmury” albo „Wyślij do chmury”.')
    })
  }

  /** „Pobierz z chmury” – nadpisuje lokalne dane. */
  pull = () =>
    this.guarded(async () => {
      const id = await this.ensureGistId()
      const remote = await readGist(this.gist.token, id)
      if (!remote) return this.setStatus('ok', 'W chmurze nie ma jeszcze danych.')
      this.applyRemote(remote.state)
      this.setStatus('ok', 'Pobrano dane z chmury.')
    })

  /** „Wyślij do chmury” – nadpisuje dane w Gist. */
  push = () =>
    this.guarded(async () => {
      const id = await this.ensureGistId()
      await writeGist(this.gist.token, id, this.state)
      this.markPushed()
      this.setStatus('ok', 'Wysłano dane do chmury.')
    })

  /** Nasłuch: powrót do aplikacji / do sieci => sync. */
  attachLifecycle() {
    const onWake = () => {
      if (document.visibilityState === 'visible' && this.gist.token && this.status !== 'conflict') void this.autoSync()
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('online', onWake)
    window.addEventListener('offline', () => this.gist.token && this.setStatus('offline', 'Brak sieci – zapis lokalny.'))
    window.addEventListener('storage', (e) => {
      // inna karta tej samej aplikacji zmieniła dane
      if (e.key === K_STATE && e.newValue) {
        this.state = normalizeState(JSON.parse(e.newValue))
        this.meta = readJson<Meta>(K_META, this.meta)
        this.emit()
      }
    })
    // co 60 s, gdy aplikacja jest na ekranie – złap zmiany z innego urządzenia
    setInterval(() => {
      if (document.visibilityState === 'visible' && this.gist.token && !this.running && (this.status === 'ok' || this.status === 'error')) void this.autoSync()
    }, 60_000)
    if (this.gist.token) void this.autoSync()
  }
}

export const store = new Store()

export function useStore(): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
