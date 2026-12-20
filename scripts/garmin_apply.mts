/**
 * Wpisuje dane z Garmina (plik z scripts/garmin_fetch.py) do planu w prywatnym Giście, scalając tak jak aplikacja.
 * Jeśli nowy pomiar (tętno spoczynkowe / HRV) daje sygnał ostrzegawczy, a dziś jest trening jakościowy –
 * wysyła powiadomienie (zamiast porannego o 8:00, kiedy danych z zegarka jeszcze nie ma).
 */
import { readFileSync } from 'node:fs'
import { findGist, readGist, readJsonFile, writeGist, writeJsonFile } from '../src/lib/gist'
import { applyGarmin, GARMIN_FILE, type GarminData, type GarminMeta } from '../src/lib/garmin'
import { effectiveTrainings, normalizeState } from '../src/lib/model'
import { isQuality, warningSignals } from '../src/lib/analysis'
import { stampChanges, sameState } from '../src/lib/merge'
import { PUSH_FILE, type PushFile } from '../src/lib/reminders'
import type { Seed } from '../src/lib/types'
import { sendToAll } from './push-send.mts'

const token = process.env.GIST_TOKEN
const input = process.argv[2] ?? 'garmin.json'
const seed = JSON.parse(readFileSync(new URL('../src/data/seed.json', import.meta.url), 'utf8')) as Seed

async function main() {
  const data = JSON.parse(readFileSync(input, 'utf8')) as GarminData
  if (data.skip) return
  if (!token) throw new Error('Brak sekretu GIST_TOKEN.')
  const gistId = await findGist(token)
  if (!gistId) throw new Error('Nie znaleziono Gista z danymi.')

  const meta = (await readJsonFile<GarminMeta>(token, gistId, GARMIN_FILE)) ?? { imported: [] }
  const remote = await readGist(token, gistId)
  const before = normalizeState(remote?.state ?? {})
  const { state: applied, imported, notes } = applyGarmin(seed, before, data, meta.imported ?? [])

  if (!sameState(applied, before)) {
    const next = { ...stampChanges(before, applied), updatedAt: new Date().toISOString() }
    await writeGist(token, gistId, next)
  }
  console.log(notes.length ? notes.join('\n') : 'Brak nowych danych do wpisania.')

  await writeJsonFile(token, gistId, GARMIN_FILE, {
    imported,
    lastRunAt: new Date().toISOString(),
    lastSummary: notes.length ? notes.slice(-6).join(' · ') : 'bez zmian',
  } satisfies GarminMeta)

  // ostrzeżenie po porannym pomiarze – tylko nowe sygnały i tylko gdy dziś jest trening jakościowy
  const today = data.today
  const was = new Set(warningSignals(before.daily, before.settings, today).map((a) => a.kind))
  const alerts = warningSignals(applied.daily, applied.settings, today).filter((a) => !was.has(a.kind))
  const quality = effectiveTrainings(seed, applied).filter((t) => t.date === today && isQuality(t))
  if (!alerts.length || !quality.length) return

  const file = await readJsonFile<PushFile>(token, gistId, PUSH_FILE)
  if (!file?.subscriptions?.length || file.prefs?.morning === false) return
  const { dead } = await sendToAll(file, {
    title: `⚠ ${quality.map((t) => t.type).join(' + ')} – rozważ Z2`,
    body: `${alerts.map((a) => a.text).join(' ')}\nZasada z planu: zamień jakość na spokojny Z2 lub odpoczynek.`,
    tag: `g-${today}`,
    url: './#dzis',
  })
  if (dead.size) {
    file.subscriptions = file.subscriptions.filter((s) => !dead.has(s.endpoint))
    await writeJsonFile(token, gistId, PUSH_FILE, file)
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
