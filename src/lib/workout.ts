// Rozbiór opisu treningu (tekst z Excela lub wpisany ręcznie) na części:
// rozgrzewka / część główna / schłodzenie + uwagi. Opis bez wyraźnej struktury
// (np. spokojny bieg) zwraca tylko `main` i `notes` – wtedy UI nie pokazuje sekcji.

export interface Workout {
  /** nagłówek, np. „Siłownia A — nogi + plecy” albo „ZAWODY GŁÓWNE (…)” */
  title: string | null
  warmup: string[]
  main: string[]
  cooldown: string[]
  notes: string[]
  /** true = rozpoznano rozgrzewkę lub schłodzenie (pokazujemy 3 sekcje) */
  structured: boolean
}

/** Dzieli tekst po separatorze, ale tylko poza nawiasami. `sep` dopasowywany od pozycji i (lookbehind widzi tekst przed). */
function splitTop(text: string, sep: RegExp): string[] {
  const re = new RegExp(sep.source, sep.flags.replace('g', '') + 'y')
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '(') depth++
    else if (c === ')') depth = Math.max(0, depth - 1)
    else if (depth === 0) {
      re.lastIndex = i
      const m = re.exec(text)
      if (m) {
        out.push(text.slice(start, i))
        i += m[0].length - 1
        start = i + 1
      }
    }
  }
  out.push(text.slice(start))
  return out.map((s) => s.trim()).filter(Boolean)
}

/** Zdania: kropka + spacja + (wielka litera, „+”, „km 3”, liczba). „ok. 90 s” czy „11.11.2026” zostają. */
function sentences(text: string): string[] {
  return splitTop(text, /(?<!\b(?:ok|np|ca|tj|min|godz|ew))\.\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ+]|km\s+\d|\d)/i).map((s) => s.replace(/\.$/, '').trim())
}

/** Pierwszy „: ” poza nawiasami, o ile prefiks jest krótki – to tytuł. */
function splitTitle(s: string): [string, string] | null {
  const parts = splitTop(s, /:\s+/)
  if (parts.length < 2 || parts[0].length > 90) return null
  return [parts[0], s.slice(s.indexOf(parts[1], parts[0].length))]
}

const cap = (s: string) => (s && !/^km\s/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const plus = (s: string) => splitTop(s, /\s\+\s/)

const RE_WARM = /^rozgrzewka\b[\s:]*/i
const RE_COOL = /^schłodzenie\b[\s:]*/i
const RE_MAIN = /^(część\s+)?główna\s*:\s*/i
const RE_KM = /^km\s+\d/i
const RE_ITEM = /^\d+\.\s+/

export function parseWorkout(desc: string): Workout {
  const w: Workout = { title: null, warmup: [], main: [], cooldown: [], notes: [], structured: false }
  const text = (desc ?? '').trim()
  if (!text) return w

  // Zdania (z linii – siłownia ma każdy element w osobnej linii)
  const raw: string[] = []
  for (const line of text.split(/\n+/)) {
    const l = line.trim()
    if (RE_ITEM.test(l)) raw.push(l.replace(/\.$/, ''))
    else raw.push(...sentences(l))
  }

  // tytuł przed dwukropkiem w pierwszym zdaniu („ZAWODY …: km 0–5…”, „Aktywacja tempa: rozgrzewka…”)
  const head = raw.length ? splitTitle(raw[0]) : null
  let phase: 'pre' | 'warm' | 'main' | 'cool' = 'pre'
  const pre: string[] = []
  if (head && !RE_WARM.test(head[0]) && !RE_MAIN.test(raw[0]) && !RE_KM.test(head[0])) {
    w.title = head[0]
    if (RE_WARM.test(head[1]) || RE_KM.test(head[1])) raw[0] = head[1]
    else {
      // „Długi bieg 17 km: 11 km Z2 + 6 km w Z3” → lista odcinków
      pre.push(...plus(head[1]))
      raw.shift()
    }
  }

  raw.forEach((s, idx) => {
    if (RE_WARM.test(s)) {
      const parts = plus(s.replace(RE_WARM, ''))
      const coolIdx = parts.findIndex((p) => RE_COOL.test(p))
      if (parts.length > 1 && coolIdx > 0) {
        // „Rozgrzewka 2 km Z2 + 15 min Z3 + 6 przebieżek + schłodzenie 1,5 km”
        w.warmup.push(parts[0])
        w.main.push(...parts.slice(1, coolIdx))
        w.cooldown.push(...parts.slice(coolIdx).map((p) => p.replace(RE_COOL, '')))
        phase = 'cool'
      } else {
        w.warmup.push(parts.join(' + '))
        if (phase === 'pre') phase = 'warm'
      }
    } else if (RE_MAIN.test(s)) {
      w.main.push(s.replace(RE_MAIN, ''))
      phase = 'main'
    } else if (RE_COOL.test(s)) {
      w.cooldown.push(s.replace(RE_COOL, ''))
      phase = 'cool'
    } else if (RE_KM.test(s)) {
      w.main.push(...splitTop(s, /,\s+(?=km\s+\d)/i))
      phase = 'main'
    } else if (RE_ITEM.test(s)) {
      w.main.push(s.replace(RE_ITEM, ''))
      phase = 'main'
    } else if (phase === 'warm' || (phase === 'main' && /^po\s/i.test(s))) {
      // zaraz po rozgrzewce: „10 km na czas: …”; po głównej: „Po podbiegach 10 min Z3”
      w.main.push(s)
      phase = 'main'
    } else if (s.startsWith('+')) {
      ;(phase === 'pre' ? pre : w.main).push(s.replace(/^\+\s*/, ''))
    } else if (phase === 'pre' && idx === 0 && !pre.length) {
      pre.push(s)
    } else {
      w.notes.push(s)
    }
  })

  w.structured = w.warmup.length > 0 || w.cooldown.length > 0
  if (w.structured) {
    // nieprzypisany początek przy treningu z sekcjami = tytuł (np. „Siłownia A — nogi + plecy”)
    if (pre.length && !w.title) w.title = pre.shift()!
    w.main.unshift(...pre)
  } else {
    // „Spokojny bieg 6 km Z2 + 6 przebieżek” → dwa punkty
    w.main.unshift(...pre.flatMap(plus))
    if (!w.main.length && w.title) {
      w.main.push(w.title)
      w.title = null
    }
  }
  w.warmup = w.warmup.map(cap)
  w.main = w.main.map(cap)
  w.cooldown = w.cooldown.map(cap)
  return w
}

// ------------------------------------------------------------------ strefy tętna w tekście

export type Token = { text: string } | { zone: [number, number]; bpm: boolean }

/**
 * Tnie tekst na kawałki i oznaczenia stref: „Z2”, „Z1–Z2”, „Z4–Z5”.
 * `bpm: true`, gdy zaraz po strefie stoi już zakres tętna („Z4 (166–176 bpm)”) –
 * taki nawias jest usuwany, bo UI pokazuje tętno w samym znaczniku.
 */
export function zoneTokens(text: string): Token[] {
  const out: Token[] = []
  const re = /\bZ([1-5])(?:\s*[–-]\s*Z([1-5]))?\b(\s*\(\s*[<≤]?\s*\d{2,3}\s*[–-]\s*\d{2,3}\s*bpm\s*\))?/g
  let last = 0
  for (let m; (m = re.exec(text)); ) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    out.push({ zone: [Math.min(a, b), Math.max(a, b)], bpm: !!m[3] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
