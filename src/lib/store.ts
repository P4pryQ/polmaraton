import { useSyncExternalStore } from 'react'
import seedJson from '../data/seed.json'
import type { Seed, UserState } from './types'
import { emptyState, isPristine, normalizeState } from './model'
import { createGist, findGist, readGist, readJsonFile, writeGist, writeJsonFile } from './gist'
import { describeUnit, mergeStates, sameState, stampChanges } from './merge'

export const seed = seedJson as unknown as Seed

const K_STATE = 'hmp:state:v1'
const K_META = 'hmp:syncmeta:v1'
const K_GIST = 'hmp:gist:v1' // token + gistId – tylko lokalnie na urządzeniu, nigdy nie synchronizowane

export type SyncStatus = 'off' | 'pending' | 'syncing' | 'ok' | 'offline' | 'error'

export interface SyncInfo {
  status: SyncStatus
  message: string
  lastSyncAt: string | null
  gistId: string | null
  hasToken: boolean
  dirty: boolean
}

export interface Toast {
  id: number
  text: string
  undo?: () => void
}

interface Meta {
  dirty: boolean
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
  toast: Toast | null
}

class Store {
  private state: UserState = normalizeState(readJson(K_STATE, emptyState()))
  private meta: Meta = readJson<Meta>(K_META, { dirty: false, lastSyncAt: null })
  private gist: GistSettings = readJson<GistSettings>(K_GIST, { token: '', gistId: '' })
  private status: SyncStatus = 'off'
  private message = ''
  private toast: Toast | null = null
  private toastTimer: ReturnType<typeof setTimeout> | null = null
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
      toast: this.toast,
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

  /** Każda zmiana: natychmiast do localStorage (ze znacznikami czasu jednostek), potem wysyłka w tle (debounce 800 ms). */
  update = (fn: (s: UserState) => UserState) => {
    const next = fn(this.state)
    if (next === this.state) return
    const stamped = stampChanges(this.state, next)
    this.state = { ...stamped, updatedAt: new Date().toISOString() }
    writeJson(K_STATE, this.state)
    this.meta.dirty = true
    writeJson(K_META, this.meta)
    if (this.gist.token) {
      this.status = 'pending'
      this.schedule()
    }
    this.emit()
  }

  /** Zmiana z możliwością cofnięcia przez kilka sekund (zamiast okienek „Czy na pewno?”). */
  updateUndoable = (text: string, fn: (s: UserState) => UserState) => {
    const before = this.state
    this.update(fn)
    if (this.state === before) return
    this.showToast(text, () => this.update(() => ({ ...before, stamps: this.state.stamps })))
  }

  showToast(text: string, undo?: () => void) {
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.toast = { id: Date.now(), text, undo }
    this.toastTimer = setTimeout(() => this.hideToast(), 6000)
    this.emit()
  }
  hideToast = () => {
    this.toast = null
    this.emit()
  }

  /** Import z pliku JSON (backup). */
  importState(raw: unknown) {
    const obj = raw && typeof raw === 'object' && 'state' in (raw as object) ? (raw as { state: unknown }).state : raw
    const s = normalizeState(obj)
    this.updateUndoable('Zaimportowano backup', () => ({ ...s, stamps: this.state.stamps }))
  }

  exportPayload() {
    return { app: 'polmaraton-pwa', exportedAt: new Date().toISOString(), source: seed.source, state: this.state }
  }

  private applyLocal(s: UserState) {
    this.state = normalizeState(s)
    writeJson(K_STATE, this.state)
  }
  private markSynced() {
    this.meta = { dirty: false, lastSyncAt: new Date().toISOString() }
    writeJson(K_META, this.meta)
  }

  // ------------------------------------------------ ustawienia Gista
  get gistSettings() {
    return { ...this.gist }
  }
  get gistReady() {
    return !!this.gist.token
  }
  setGist(token: string, gistId: string) {
    this.gist = { token: token.trim(), gistId: gistId.trim() }
    writeJson(K_GIST, this.gist)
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

  async ensureGistId(): Promise<string> {
    if (this.gist.gistId) return this.gist.gistId
    let id = await findGist(this.gist.token)
    if (!id) {
      id = await createGist(this.gist.token, this.state)
      this.markSynced()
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

  /**
   * Sync ze scalaniem: pobiera chmurę, łączy z lokalnymi danymi jednostka po jednostce (nowsza zmiana wygrywa),
   * zapisuje wynik lokalnie i – jeśli trzeba – w chmurze. Zmiana różnych treningów na dwóch telefonach nie daje konfliktu.
   */
  autoSync = () =>
    this.guarded(async () => {
      const id = await this.ensureGistId()
      const remote = await readGist(this.gist.token, id)
      if (!remote) {
        await writeGist(this.gist.token, id, this.state)
        this.markSynced()
        return this.setStatus('ok')
      }
      // scalanie na aktualnym stanie (mógł się zmienić w trakcie pobierania)
      const local = this.state
      const { state: merged, conflicts } = mergeStates(local, remote.state, isPristine(local) ? null : this.meta.lastSyncAt)
      if (!sameState(merged, local)) this.applyLocal(merged)
      if (!sameState(merged, remote.state)) await writeGist(this.gist.token, id, this.state)
      this.markSynced()
      this.setStatus(
        'ok',
        conflicts.length
          ? `Scalono. ${conflicts.length} ${conflicts.length === 1 ? 'pozycja zmieniona' : 'pozycje zmienione'} na obu urządzeniach – zostawiono nowszą wersję: ${conflicts.slice(0, 3).map(describeUnit).join(', ')}${conflicts.length > 3 ? '…' : ''}.`
          : '',
      )
    })

  /** „Pobierz z chmury” – nadpisuje lokalne dane. */
  pull = () =>
    this.guarded(async () => {
      const id = await this.ensureGistId()
      const remote = await readGist(this.gist.token, id)
      if (!remote) return this.setStatus('ok', 'W chmurze nie ma jeszcze danych.')
      this.applyLocal(remote.state)
      this.markSynced()
      this.setStatus('ok', 'Pobrano dane z chmury.')
    })

  /** „Wyślij do chmury” – nadpisuje dane w Gist. */
  push = () =>
    this.guarded(async () => {
      const id = await this.ensureGistId()
      await writeGist(this.gist.token, id, this.state)
      this.markSynced()
      this.setStatus('ok', 'Wysłano dane do chmury.')
    })

  // ------------------------------------------------ dodatkowe pliki w Giście (powiadomienia)
  async readExtra<T>(name: string): Promise<T | null> {
    const id = await this.ensureGistId()
    return readJsonFile<T>(this.gist.token, id, name)
  }
  async writeExtra(name: string, data: unknown): Promise<void> {
    const id = await this.ensureGistId()
    await writeJsonFile(this.gist.token, id, name, data)
  }

  /**
   * Nasłuch oszczędny dla baterii: sync przy powrocie do aplikacji / do sieci (najwyżej raz na 30 s, gdy nic nie czeka)
   * i co 5 min tylko, gdy aplikacja jest na ekranie. W tle nie działa żaden zegar.
   */
  attachLifecycle() {
    let tick: ReturnType<typeof setInterval> | null = null
    let lastWake = 0
    const periodic = () => {
      if (this.gist.token && !this.running && navigator.onLine !== false) void this.autoSync()
    }
    const onWake = () => {
      const visible = document.visibilityState === 'visible'
      if (!visible) {
        if (tick) clearInterval(tick)
        tick = null
        return
      }
      if (!tick) tick = setInterval(periodic, 5 * 60_000)
      if (!this.gist.token) return
      if (!this.meta.dirty && Date.now() - lastWake < 30_000) return
      lastWake = Date.now()
      void this.autoSync()
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('online', onWake)
    window.addEventListener('offline', () => this.gist.token && this.setStatus('offline', 'Brak sieci – zapis lokalny.'))
    window.addEventListener('storage', (e) => {
      if (e.key === K_STATE && e.newValue) {
        this.state = normalizeState(JSON.parse(e.newValue))
        this.meta = readJson<Meta>(K_META, this.meta)
        this.emit()
      }
    })
    onWake()
    // Poproś przeglądarkę, by nie czyściła danych lokalnych przy braku miejsca.
    void navigator.storage?.persist?.().catch(() => {})
  }
}

export const store = new Store()

export function useStore(): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
