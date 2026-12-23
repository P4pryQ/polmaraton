/** Wysyłka Web Push na zapisane telefony z Androidem (używane przez notify.mts). */
import * as webpush from 'web-push'
import { androidOnly, type PushFile, type Reminder } from '../src/lib/reminders'

/** Zwraca liczbę udanych wysyłek i endpointy wygasłych subskrypcji (do usunięcia z pliku). */
export async function sendToAll(file: PushFile, msg: Reminder): Promise<{ ok: number; dead: Set<string> }> {
  webpush.setVapidDetails(
    `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${process.env.GITHUB_REPOSITORY ?? ''}`,
    file.vapid.publicKey,
    file.vapid.privateKey,
  )
  const dead = new Set<string>()
  let ok = 0
  const phones = androidOnly(file.subscriptions)
  for (const s of phones) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: 'high' })
      ok++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      console.warn(`${s.device}: błąd ${code ?? ''} ${(e as Error).message}`)
      if (code === 404 || code === 410) dead.add(s.endpoint) // subskrypcja wygasła
    }
  }
  console.log(`Wysłano „${msg.title}” na ${ok}/${phones.length} telefonów.`)
  return { ok, dead }
}
