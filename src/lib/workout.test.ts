import { describe, expect, it } from 'vitest'
import { parseWorkout, zoneTokens } from './workout'

describe('parseWorkout', () => {
  it('jakość: Rozgrzewka. Główna: … Schłodzenie …', () => {
    const w = parseWorkout('Rozgrzewka 2 km Z2 + 4 przebieżki po 80 m. Główna: 3×8 min w Z4 (166–176 bpm), przerwa 2 min truchtu (Z1). Schłodzenie 2 km Z1–Z2.')
    expect(w.structured).toBe(true)
    expect(w.warmup).toEqual(['2 km Z2 + 4 przebieżki po 80 m'])
    expect(w.main).toEqual(['3×8 min w Z4 (166–176 bpm), przerwa 2 min truchtu (Z1)'])
    expect(w.cooldown).toEqual(['2 km Z1–Z2'])
  })

  it('jakość w jednym zdaniu z „+”', () => {
    const w = parseWorkout('Aktywacja tempa: rozgrzewka 2,5 km Z2 + 2×8 min @ 4:44/km (przerwa 2 min) + 4 przebieżki po 100 m + schłodzenie 1,5 km.')
    expect(w.title).toBe('Aktywacja tempa')
    expect(w.warmup).toEqual(['2,5 km Z2'])
    expect(w.main).toEqual(['2×8 min @ 4:44/km (przerwa 2 min)', '4 przebieżki po 100 m'])
    expect(w.cooldown).toEqual(['1,5 km'])
  })

  it('test 10 km: tytuł z dwukropkiem w nawiasie, odcinki km, uwagi', () => {
    const w = parseWorkout('ZAWODY/TEST 10 km (11.11.2026, cel poniżej 45:00 = 4:29/km): rozgrzewka 2 km Z2 + 4 przebieżki. km 1–2: 4:32, km 3–8: 4:28–4:29 równo, km 9–10: wszystko, co masz. Schłodzenie 2 km. Zapisz wynik i maksymalne tętno.')
    expect(w.title).toBe('ZAWODY/TEST 10 km (11.11.2026, cel poniżej 45:00 = 4:29/km)')
    expect(w.main).toEqual(['km 1–2: 4:32', 'km 3–8: 4:28–4:29 równo', 'km 9–10: wszystko, co masz'])
    expect(w.cooldown).toEqual(['2 km'])
    expect(w.notes).toEqual(['Zapisz wynik i maksymalne tętno'])
  })

  it('siłownia: tytuł, rozgrzewka, ponumerowane ćwiczenia', () => {
    const w = parseWorkout('Siłownia A — nogi + plecy\nRozgrzewka 8 min: rower.\n1. Przysiad — 3 × 10 · RPE 7 · przerwa 90 s\n2. Plank — 3 × 30 s · stabilnie\nRPE 8 = 2 powtórzenia w zapasie.')
    expect(w.title).toBe('Siłownia A — nogi + plecy')
    expect(w.warmup).toEqual(['8 min: rower'])
    expect(w.main).toEqual(['Przysiad — 3 × 10 · RPE 7 · przerwa 90 s', 'Plank — 3 × 30 s · stabilnie'])
    expect(w.notes).toEqual(['RPE 8 = 2 powtórzenia w zapasie'])
  })

  it('spokojny bieg bez sekcji, „ok. 90 s” nie tnie zdania', () => {
    const w = parseWorkout('Spokojny bieg 6 km Z2 + 6 przebieżek po 100 m. Odpoczynek ok. 90 s między nimi.')
    expect(w.structured).toBe(false)
    expect(w.main).toEqual(['Spokojny bieg 6 km Z2', '6 przebieżek po 100 m'])
    expect(w.notes).toEqual(['Odpoczynek ok. 90 s między nimi'])
  })

  it('pusty opis', () => {
    expect(parseWorkout('').main).toEqual([])
  })
})

describe('zoneTokens', () => {
  it('rozpoznaje strefy i zakresy, zjada nawias z tętnem', () => {
    expect(zoneTokens('3×8 min w Z4 (166–176 bpm), potem Z1–Z2')).toEqual([
      { text: '3×8 min w ' },
      { zone: [4, 4], bpm: true },
      { text: ', potem ' },
      { zone: [1, 2], bpm: false },
    ])
  })
})
