/**
 * Wysyła przypomnienia Web Push (8:00 plan dnia, 17:00 przypomnienie o wpisie, niedziela 19:00 podsumowanie tygodnia).
 * Uruchamiane przez .github/workflows/notify.yml. Dane bierze z prywatnego Gista (sekret GIST_TOKEN).
 *
 *   MODE=auto  – (harmonogram) wybiera porę wg czasu lokalnego, czeka do pełnej godziny, nie wysyła dwa razy
 *   MODE=test  – (ręcznie) od razu wysyła wybraną porę (SLOT=morning|evening|weekly) albo testowy komunikat
 */
import { readFileSync } from 'node:fs'
import * as webpush from 'web-push'
import { findGist, readGist, readJsonFile, writeJsonFile } from '../src/lib/gist'
import { normalizeState } from '../src/lib/model'
import { buildReminder, dateInTz, pickSlot, PUSH_FILE, SLOT_TIME, SLOTS, type PushFile, type Reminder, type Slot } from '../src/lib/reminders'
import type { Seed } from '../src/lib/types'

const token = process.env.GIST_TOKEN
const mode = process.env.MODE === 'test' ? 'test' : 'auto'
if (!token) {
  console.error('Brak sekretu GIST_TOKEN (Settings → Secrets and variables → Actions).')
  process.exit(1)
}

const seed = JSON.parse(readFileSync(new URL('../src/data/seed.json', import.meta.url), 'utf8')) as Seed
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Minuty od północy w danej strefie. */
function minutesInTz(d: Date, tz: string): number {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0)
  return n('hour') * 60 + n('minute')
}
const isSundayInTz = (d: Date, tz: string) => new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(d) === 'Sun'

async function main() {
  const gistId = await findGist(token!)
  if (!gistId) throw new Error('Nie znaleziono Gista z danymi – najpierw połącz sync w aplikacji (Więcej → Dane).')

  let file = await readJsonFile<PushFile>(token!, gistId, PUSH_FILE)
  if (!file?.vapid?.publicKey || !file.subscriptions?.length) {
    console.log('Brak włączonych urządzeń – w aplikacji: Więcej → Powiadomienia → Włącz powiadomienia.')
    return
  }
  const tz = file.prefs?.tz || 'Europe/Warsaw'

  const envSlot = process.env.SLOT as Slot | undefined
  let slot: Slot = envSlot && SLOTS.includes(envSlot) ? envSlot : 'morning'
  if (mode === 'auto') {
    const now = new Date()
    const pick = pickSlot(minutesInTz(now, tz), isSundayInTz(now, tz), file.prefs, file.sent, dateInTz(now, tz))
    if (!pick) return console.log('Nic do wysłania o tej porze (poza oknem, wyłączone albo już wysłane).')
    slot = pick.slot
    if (pick.waitMin > 0) {
      console.log(`Czekam ${pick.waitMin} min do ${SLOT_TIME[slot]}…`)
      await sleep(pick.waitMin * 60_000)
    }
  }

  const today = dateInTz(new Date(), tz)
  const remote = await readGist(token!, gistId)
  const state = normalizeState(remote?.state ?? {})
  let msg: Reminder | null = buildReminder(slot, seed, state, today)
  if (!msg && mode === 'test') {
    msg = { title: 'Plan półmaraton', body: 'Powiadomienia działają ✓ (dziś bez treningu).', tag: 'test', url: './#dzis' }
  }
  if (!msg) {
    console.log(`Nic do wysłania (${slot}, ${today}): dzień wolny albo trening już wpisany.`)
  } else {
    webpush.setVapidDetails(
      `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${process.env.GITHUB_REPOSITORY ?? ''}`,
      file.vapid.publicKey,
      file.vapid.privateKey,
    )
    const dead = new Set<string>()
    let ok = 0
    for (const s of file.subscriptions) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: 'high' })
        ok++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        console.warn(`${s.device}: błąd ${code ?? ''} ${(e as Error).message}`)
        if (code === 404 || code === 410) dead.add(s.endpoint) // subskrypcja wygasła
      }
    }
    console.log(`Wysłano „${msg.title}” na ${ok}/${file.subscriptions.length} urządzeń.`)
    if (!ok && !dead.size) process.exitCode = 1

    // świeży odczyt przed zapisem, żeby nie nadpisać zmian z aplikacji
    file = (await readJsonFile<PushFile>(token!, gistId, PUSH_FILE)) ?? file
    file.subscriptions = file.subscriptions.filter((s) => !dead.has(s.endpoint))
  }
  if (mode === 'auto') {
    file.sent = { ...(file.sent ?? {}), [slot]: today }
    await writeJsonFile(token!, gistId, PUSH_FILE, file)
  } else if (msg && file) {
    await writeJsonFile(token!, gistId, PUSH_FILE, file)
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
