# Plan półmaraton < 1:40 — PWA

Statyczna aplikacja (React + Vite + TypeScript + Tailwind, PWA) zbudowana z `Plan_polmaraton_1-40.xlsx`.
Hostowana na GitHub Pages, bez backendu. Działa offline, da się dodać do ekranu głównego telefonu.

## Uruchomienie lokalne

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # formuły aplikacji vs wartości policzone przez Excela
npm run build      # wynik w dist/
```

## Deploy

Push do `main` → workflow `.github/workflows/deploy.yml` buduje i publikuje stronę na GitHub Pages
(Settings → Pages → Source: **GitHub Actions**). `base: './'` — działa pod dowolną nazwą repozytorium.

## Dane

| Warstwa | Gdzie | Co |
|---|---|---|
| Plan bazowy (seed) | `src/data/seed.json` | wszystkie 8 arkuszy Excela, tylko do odczytu |
| Twoje dane | `localStorage` + prywatny Gist | logi wykonania, edycje/dodane/usunięte treningi, buty, strefy, cele, starty |
| Token GitHub | tylko `localStorage` urządzenia | nigdy w repo ani w Giście |

Wpisy „Wykonano / Km / HR / Notatki”, które były już w Excelu, startują jako wpisy bazowe —
Twoje nowe wpisy je nadpisują.

### Ponowna konwersja Excela

```bash
pip install openpyxl
python3 scripts/convert_xlsx.py data/Plan_polmaraton_1-40.xlsx
```

Skrypt zapisuje `src/data/seed.json` i `scripts/excel_expected.json` (wartości formuł z Excela do testu `npm test`).
Id treningów = numer wiersza w arkuszu Treningi (`r005`…`r266`), więc logi i edycje zostają przypięte po ponownej konwersji,
o ile nie przestawiasz wierszy w Excelu.

## Sync przez GitHub Gist

Więcej → Sync / Backup → wklej token (classic z zakresem `gist` albo fine-grained „Gists: Read and write”).
Gist ID jest opcjonalny: aplikacja sama znajdzie prywatny Gist z plikiem `polmaraton-plan.json` albo go utworzy.
Zapis lokalny jest natychmiastowy, wysyłka w tle z opóźnieniem ~800 ms, pobieranie przy starcie, powrocie do aplikacji,
powrocie do sieci (bez cyklicznego odpytywania). Gdy zmiany są w obu miejscach — status „Konflikt” i wybór „Pobierz z chmury” / „Wyślij do chmury”.
Eksport/Import JSON zostaje jako backup awaryjny.
