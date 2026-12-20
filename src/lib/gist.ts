/** Minimalny klient GitHub Gist API (tylko fetch, bez zależności). */
import type { UserState } from './types'

export const GIST_FILE = 'polmaraton-plan.json'
const API = 'https://api.github.com'

export class GistError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function call<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (!res.ok) {
    let msg = `${res.status}`
    try {
      const j = await res.json()
      msg = j.message ?? msg
    } catch {
      /* ignore */
    }
    if (res.status === 401) msg = 'Nieprawidłowy lub wygasły token (401).'
    if (res.status === 403) msg = `Brak uprawnień – token musi mieć zakres „gist” (${msg}).`
    if (res.status === 404) msg = 'Nie znaleziono Gista (404) – sprawdź Gist ID.'
    throw new GistError(msg, res.status)
  }
  return res.json() as Promise<T>
}

interface GistFile {
  filename: string
  content?: string
  truncated?: boolean
  raw_url?: string
}
interface Gist {
  id: string
  html_url: string
  updated_at: string
  files: Record<string, GistFile>
}

export interface RemotePayload {
  app: 'polmaraton-pwa'
  savedAt: string
  state: UserState
}

/** Szuka istniejącego Gista z plikiem polmaraton-plan.json (żeby na 2. urządzeniu wystarczył sam token). */
export async function findGist(token: string): Promise<string | null> {
  for (let page = 1; page <= 5; page++) {
    const list = await call<Gist[]>(token, `/gists?per_page=100&page=${page}`)
    const hit = list.find((g) => g.files && g.files[GIST_FILE])
    if (hit) return hit.id
    if (list.length < 100) break
  }
  return null
}

export async function readGist(token: string, id: string): Promise<RemotePayload | null> {
  const g = await call<Gist>(token, `/gists/${id}`)
  const f = g.files[GIST_FILE]
  if (!f) return null
  let content = f.content ?? ''
  if (f.truncated && f.raw_url) content = await (await fetch(f.raw_url, { cache: 'no-store' })).text()
  if (!content.trim()) return null
  const parsed = JSON.parse(content)
  if (parsed && parsed.state) return parsed as RemotePayload
  return { app: 'polmaraton-pwa', savedAt: parsed.updatedAt ?? '', state: parsed }
}

function body(state: UserState): string {
  const payload: RemotePayload = { app: 'polmaraton-pwa', savedAt: new Date().toISOString(), state }
  return JSON.stringify(payload)
}

export async function createGist(token: string, state: UserState): Promise<string> {
  const g = await call<Gist>(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'Plan półmaraton – synchronizacja (prywatny)',
      public: false,
      files: { [GIST_FILE]: { content: body(state) } },
    }),
  })
  return g.id
}

export async function writeGist(token: string, id: string, state: UserState): Promise<void> {
  await call<Gist>(token, `/gists/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [GIST_FILE]: { content: body(state) } } }),
  })
}

/** Dowolny plik JSON w tym samym Giście (np. polmaraton-push.json dla powiadomień). */
export async function readJsonFile<T>(token: string, id: string, name: string): Promise<T | null> {
  const g = await call<Gist>(token, `/gists/${id}`)
  const f = g.files[name]
  if (!f) return null
  let content = f.content ?? ''
  if (f.truncated && f.raw_url) content = await (await fetch(f.raw_url, { cache: 'no-store' })).text()
  return content.trim() ? (JSON.parse(content) as T) : null
}

export async function writeJsonFile(token: string, id: string, name: string, data: unknown): Promise<void> {
  await call<Gist>(token, `/gists/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ files: { [name]: { content: JSON.stringify(data, null, 1) } } }),
  })
}
