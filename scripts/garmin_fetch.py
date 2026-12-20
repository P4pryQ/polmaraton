"""
Pobiera z Garmin Connect (ostatnie 3 dni): tętno spoczynkowe, HRV z nocy i biegi. Zapisuje je do pliku JSON,
który potem wpisuje do planu scripts/garmin_apply.mts. Uruchamiane przez .github/workflows/garmin.yml.

Sekrety: GARMIN_TOKENS (z scripts/garmin_login.py), GIST_TOKEN.
Odświeżone tokeny trafiają do prywatnego Gista zaszyfrowane kluczem wyprowadzonym z GARMIN_TOKENS.
"""
import base64
import datetime as dt
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from zoneinfo import ZoneInfo

from cryptography.fernet import Fernet, InvalidToken
from garminconnect import Garmin

API = "https://api.github.com"
PLAN_FILE = "polmaraton-plan.json"
AUTH_FILE = "polmaraton-garmin-auth.json"
TZ = os.environ.get("TZ_NAME", "Europe/Warsaw")
DAYS_BACK = 2


def gh(method: str, path: str, body: dict | None = None) -> dict | list:
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {os.environ['GIST_TOKEN']}",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        if e.code == 401:
            sys.exit("GitHub odrzucił token (401): sekret GIST_TOKEN nie istnieje albo jest nieprawidłowy/wygasły. "
                     "Settings → Secrets and variables → Actions → GIST_TOKEN = ten sam token co w aplikacji (Więcej → Dane), zakres „gist”.")
        if e.code == 403:
            sys.exit("GitHub odmówił dostępu (403): token GIST_TOKEN musi mieć zakres „gist”.")
        raise


def find_gist() -> str:
    for page in range(1, 6):
        lst = gh("GET", f"/gists?per_page=100&page={page}")
        for g in lst:
            if PLAN_FILE in (g.get("files") or {}):
                return g["id"]
        if len(lst) < 100:
            break
    sys.exit("Nie znaleziono Gista z danymi – najpierw połącz sync w aplikacji (Więcej → Dane).")


def read_file(gist_id: str, name: str) -> str | None:
    g = gh("GET", f"/gists/{gist_id}")
    f = (g.get("files") or {}).get(name)
    if not f:
        return None
    if f.get("truncated") and f.get("raw_url"):
        with urllib.request.urlopen(f["raw_url"], timeout=30) as r:
            return r.read().decode()
    return f.get("content")


def write_file(gist_id: str, name: str, content: str) -> None:
    gh("PATCH", f"/gists/{gist_id}", {"files": {name: {"content": content}}})


def login(secret: str, saved: str | None, fernet: Fernet) -> Garmin:
    """Najpierw najnowsze (odświeżone) tokeny z Gista, a gdy nie działają – te z sekretu."""
    candidates = []
    if saved:
        try:
            candidates.append(fernet.decrypt(json.loads(saved)["enc"].encode()).decode())
        except (InvalidToken, KeyError, ValueError):
            print("Zapisane tokeny nie pasują do sekretu – używam GARMIN_TOKENS.")
    candidates.append(secret)
    last: Exception | None = None
    for tokens in candidates:
        try:
            g = Garmin()
            g.login(tokens)
            return g
        except Exception as e:  # noqa: BLE001 – próbujemy kolejnego źródła
            last = e
    sys.exit(f"Logowanie do Garmin nie powiodło się ({type(last).__name__}). "
             "Wygeneruj nowy token: python scripts/garmin_login.py i podmień sekret GARMIN_TOKENS.")


def safe(fn, *args):
    try:
        return fn(*args)
    except Exception as e:  # noqa: BLE001 – brak danych z jednego dnia nie przerywa całości
        print(f"  {fn.__name__}{args}: {type(e).__name__}")
        return None


def main() -> None:
    out_path = sys.argv[1] if len(sys.argv) > 1 else "garmin.json"
    secret = (os.environ.get("GARMIN_TOKENS") or "").strip()
    if not secret:
        print("Brak sekretu GARMIN_TOKENS – import z Garmina wyłączony.")
        json.dump({"skip": True}, open(out_path, "w", encoding="utf-8"))
        return

    fernet = Fernet(base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest()))
    gist_id = find_gist()
    g = login(secret, read_file(gist_id, AUTH_FILE), fernet)

    today = dt.datetime.now(ZoneInfo(TZ)).date()
    days = [today - dt.timedelta(days=i) for i in range(DAYS_BACK, -1, -1)]

    daily: dict[str, dict] = {}
    for d in days:
        ds = d.isoformat()
        summary = safe(g.get_user_summary, ds) or {}
        hrv = ((safe(g.get_hrv_data, ds) or {}).get("hrvSummary") or {}).get("lastNightAvg")
        rhr = summary.get("restingHeartRate")
        if rhr or hrv:
            daily[ds] = {"rhr": int(rhr) if rhr else None, "hrv": round(hrv) if hrv else None}

    activities = []
    for a in safe(g.get_activities_by_date, days[0].isoformat(), today.isoformat()) or []:
        type_key = ((a.get("activityType") or {}).get("typeKey") or "").lower()
        if "running" not in type_key:
            continue
        activities.append({
            "id": str(a.get("activityId")),
            "date": (a.get("startTimeLocal") or "")[:10],
            "start": a.get("startTimeLocal"),
            "type": type_key,
            "name": a.get("activityName"),
            "km": round((a.get("distance") or 0) / 1000, 2),
            "timeSec": round(a.get("duration") or 0),
            "hr": round(a["averageHR"]) if a.get("averageHR") else None,
        })

    json.dump({"today": today.isoformat(), "daily": daily, "activities": activities},
              open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"Garmin: pomiary z {len(daily)} dni, biegi: {len(activities)}.")

    # odświeżone tokeny – zaszyfrowane – do Gista, żeby następne uruchomienie nie potrzebowało logowania
    enc = fernet.encrypt(g.client.dumps().encode()).decode()
    write_file(gist_id, AUTH_FILE, json.dumps({"enc": enc, "savedAt": dt.datetime.now(dt.timezone.utc).isoformat()}))


if __name__ == "__main__":
    main()
