/** Subskrypcja Web Push na urządzeniu + plik konfiguracji w prywatnym Giście. */
import { store } from './store'
import { PUSH_FILE, type PushFile } from './reminders'

const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64url = (s: string) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  return Uint8Array.from(b, (c) => c.charCodeAt(0))
}

// Chrome (Android) – systemowe okno instalacji, przechwycone, by pokazać własny przycisk „Zainstaluj”.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferredInstall: InstallEvent | null = null
const installListeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredInstall = e as InstallEvent
    installListeners.forEach((f) => f())
  })
  window.addEventListener('appinstalled', () => {
    deferredInstall = null
    installListeners.forEach((f) => f())
  })
}
export const canInstall = () => !!deferredInstall
export function onInstallChange(f: () => void) {
  installListeners.add(f)
  return () => void installListeners.delete(f)
}
export async function promptInstall(): Promise<boolean> {
  if (!deferredInstall) return false
  const e = deferredInstall
  deferredInstall = null
  await e.prompt()
  const { outcome } = await e.userChoice
  installListeners.forEach((f) => f())
  return outcome === 'accepted'
}

export function pushSupport() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const ios = /iPhone|iPad|iPod/.test(ua)
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true)
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  const permission = typeof Notification !== 'undefined' ? Notification.permission : 'default'
  return { ios, standalone, supported, permission }
}

/** Para kluczy VAPID wygenerowana w przeglądarce (P-256). Prywatny trafia tylko do prywatnego Gista. */
async function generateVapid(): Promise<PushFile['vapid']> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const pub = await crypto.subtle.exportKey('raw', kp.publicKey)
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey)
  return { publicKey: b64url(pub), privateKey: jwk.d! }
}

function defaultFile(vapid: PushFile['vapid']): PushFile {
  return { vapid, subscriptions: [], prefs: { morning: true, evening: true, weekly: true, tz: 'Europe/Warsaw' }, sent: {} }
}

export async function loadPushFile(): Promise<PushFile | null> {
  return store.readExtra<PushFile>(PUSH_FILE)
}

async function deviceName() {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Mac/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows'
  return 'Urządzenie'
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

export async function enablePush(): Promise<PushFile> {
  if (!pushSupport().standalone) throw new Error('Powiadomienia działają tylko w zainstalowanej aplikacji – otwórz ją z ikony na ekranie głównym.')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Brak zgody na powiadomienia w przeglądarce/systemie.')
  let file = await loadPushFile()
  if (!file?.vapid?.publicKey) file = defaultFile(await generateVapid())
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  const key = fromB64url(file.vapid.publicKey)
  if (sub) {
    // subskrypcja z innym kluczem (np. po resecie) – odnów
    const cur = sub.options.applicationServerKey
    if (cur && b64url(cur) !== file.vapid.publicKey) {
      await sub.unsubscribe()
      sub = null
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  file.subscriptions = [
    ...file.subscriptions.filter((s) => s.endpoint !== json.endpoint),
    { endpoint: json.endpoint, keys: json.keys, device: await deviceName(), createdAt: new Date().toISOString() },
  ]
  await store.writeExtra(PUSH_FILE, file)
  return file
}

export async function disablePush(): Promise<PushFile | null> {
  const sub = await currentSubscription()
  const file = await loadPushFile()
  if (sub) {
    if (file) file.subscriptions = file.subscriptions.filter((s) => s.endpoint !== sub.endpoint)
    await sub.unsubscribe()
  }
  if (file) await store.writeExtra(PUSH_FILE, file)
  return file
}

export async function setPrefs(p: Partial<PushFile['prefs']>): Promise<PushFile> {
  let file = await loadPushFile()
  if (!file) file = defaultFile(await generateVapid())
  file.prefs = { ...file.prefs, ...p }
  await store.writeExtra(PUSH_FILE, file)
  return file
}

/** Powiadomienie pokazane lokalnie – podgląd wyglądu, bez GitHuba. */
export async function showLocal(title: string, body: string) {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('Brak zgody na powiadomienia.')
  const reg = await navigator.serviceWorker.ready
  await reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'preview', data: { url: './#dzis' } })
}
