#!/usr/bin/env python3
"""Konwerter Plan_polmaraton_1-40.xlsx -> src/data/seed.json

Uruchomienie (z katalogu repo):
    pip install openpyxl
    python3 scripts/convert_xlsx.py [ścieżka.xlsx]

Zapisuje:
  * src/data/seed.json            – dane bazowe planu (8 arkuszy) dla aplikacji
  * scripts/excel_expected.json   – wartości policzone przez Excela (do testu formuł)
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sys
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "Plan_polmaraton_1-40.xlsx"
OUT = ROOT / "src" / "data" / "seed.json"
EXPECTED = ROOT / "scripts" / "excel_expected.json"


def s(v):
    """Tekst komórki lub None."""
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def num(v):
    if v is None or isinstance(v, str):
        return None
    if isinstance(v, bool):
        return None
    f = float(v)
    return int(f) if f.is_integer() else round(f, 4)


def iso(v):
    if isinstance(v, dt.datetime):
        return v.date().isoformat()
    if isinstance(v, dt.date):
        return v.isoformat()
    return None


def secs(v):
    """Czas Excela (time / timedelta / ułamek doby) -> sekundy."""
    if v is None:
        return None
    if isinstance(v, dt.time):
        return v.hour * 3600 + v.minute * 60 + v.second + v.microsecond / 1e6
    if isinstance(v, dt.timedelta):
        return v.total_seconds()
    if isinstance(v, dt.datetime):  # 1899-12-30 + ułamek
        base = dt.datetime(1899, 12, 30)
        return (v - base).total_seconds()
    if isinstance(v, (int, float)):
        return float(v) * 86400
    return None


def rows(ws, start=1, end=None, cols=None):
    end = end or ws.max_row
    cols = cols or ws.max_column
    for r in range(start, end + 1):
        yield r, [ws.cell(r, c).value for c in range(1, cols + 1)]


# ---------------------------------------------------------------- Start
def parse_start(ws):
    out = {"title": s(ws["A1"].value), "subtitle": s(ws["A2"].value), "sections": []}
    cur = None
    for r, v in rows(ws, 4, cols=3):
        a, b = s(v[0]), s(v[1])
        if a and not b:
            cur = {"title": a, "rows": []}
            out["sections"].append(cur)
        elif a and b and cur is not None:
            cur["rows"].append({"label": a, "text": b})
    return out


# ---------------------------------------------------------------- Treningi
TR_COLS = ["week", "date", "day", "phase", "weekType", "type", "shoe", "desc", "intensity",
           "kmPlan", "minutes", "status", "kmDone", "hr", "notes"]


def parse_trainings(ws):
    trainings, logs = [], {}
    for r, v in rows(ws, 5, cols=15):
        if v[0] is None and v[1] is None:
            continue
        rid = f"r{r:03d}"
        t = {
            "id": rid,
            "order": r,
            "week": num(v[0]),
            "date": iso(v[1]),
            "day": s(v[2]) or "",
            "phase": s(v[3]) or "",
            "weekType": s(v[4]) or "",
            "type": s(v[5]) or "",
            "shoe": s(v[6]) or "—",
            "desc": s(v[7]) or "",
            "intensity": s(v[8]) or "",
            "kmPlan": num(v[9]),
            "minutes": num(v[10]),
        }
        trainings.append(t)
        status, km_done, hr, notes = s(v[11]), num(v[12]), num(v[13]), s(v[14])
        if any(x is not None for x in (status, km_done, hr, notes)):
            log = {}
            if status:
                log["status"] = status
            if km_done is not None:
                log["km"] = km_done
            if hr is not None:
                log["hr"] = hr
            if notes:
                log["notes"] = str(notes)
            logs[rid] = log
    return {"title": s(ws["A1"].value), "intro": s(ws["A2"].value)}, trainings, logs


# ---------------------------------------------------------------- Tygodnie
def parse_weeks(ws):
    out = []
    for r, v in rows(ws, 5, cols=16):
        if v[0] is None:
            continue
        out.append({
            "week": num(v[0]),
            "monday": iso(v[1]),
            "phase": s(v[2]) or "",
            "weekType": s(v[3]) or "",
            "block": s(v[4]) or "",
            "focus": s(v[5]) or "",
            "notes": s(v[15]) or "",
        })
    return {"title": s(ws["A1"].value), "intro": s(ws["A2"].value)}, out


# ---------------------------------------------------------------- Podsumowanie
def parse_summary(ws):
    phases, types = [], []
    for r, v in rows(ws, 19, 23, cols=1):
        if s(v[0]):
            phases.append(s(v[0]))
    for r, v in rows(ws, 28, 35, cols=1):
        if s(v[0]):
            types.append(s(v[0]))
    return {
        "title": s(ws["A1"].value),
        "intro": s(ws["A2"].value),
        "phases": phases,
        "types": types,
        "deloadNote": s(ws["A39"].value),
    }


# ---------------------------------------------------------------- Siłownia
def parse_gym(ws):
    out = {"title": s(ws["A1"].value), "intro": s(ws["A2"].value), "rulesTitle": None, "rules": [], "blocks": []}
    block = session = None
    r = 3
    maxr = ws.max_row
    while r <= maxr:
        a = ws.cell(r, 1).value
        b = ws.cell(r, 2).value
        nxt = ws.cell(r + 1, 1).value if r < maxr else None
        if isinstance(a, str) and a.startswith("Zasady"):
            out["rulesTitle"] = a.strip()
        elif isinstance(a, str) and re.match(r"^\d+\.\s", a) and not out["blocks"]:
            out["rules"].append(a.strip())
        elif isinstance(a, (int, float)) and session is not None:
            vals = [ws.cell(r, c).value for c in range(1, 7)]
            session["exercises"].append({
                "lp": num(vals[0]), "name": s(vals[1]) or "", "sets": s(vals[2]) or "",
                "intensity": s(vals[3]) or "", "rest": s(vals[4]) or "", "tips": s(vals[5]) or "",
            })
        elif isinstance(a, str) and a.strip() == "Lp.":
            pass
        elif isinstance(a, str) and nxt == "Lp.":
            session = {"title": a.strip(), "exercises": []}
            if block is None:
                block = {"title": "", "desc": "", "sessions": []}
                out["blocks"].append(block)
            block["sessions"].append(session)
        elif isinstance(a, str) and b is None:
            # tytuł bloku + opis w kolejnym wierszu
            block = {"title": a.strip(), "desc": "", "sessions": []}
            out["blocks"].append(block)
            session = None
            if isinstance(nxt, str) and ws.cell(r + 2, 1).value is not None and ws.cell(r + 2, 2).value is None \
                    and ws.cell(r + 3, 1).value == "Lp.":
                block["desc"] = nxt.strip()
                r += 1
        r += 1
    return out


# ---------------------------------------------------------------- Strefy
def parse_zones(ws):
    zones = []
    for r, v in rows(ws, 5, 9, cols=8):
        zones.append({
            "zone": s(v[0]), "hrFrom": num(v[1]), "hrTo": num(v[2]), "pct": s(v[3]) or "",
            "purpose": s(v[4]) or "", "paceF1": s(v[5]) or "", "paceF2": s(v[6]) or "", "paceF34": s(v[7]) or "",
        })
    targets = []
    for r, v in rows(ws, 14, 17, cols=4):
        if not s(v[0]):
            continue
        targets.append({"id": f"strefy_B{r}", "label": s(v[0]), "timeSec": round(secs(v[1])), "notes": s(v[3]) or ""})
    tips = [s(ws.cell(r, 1).value) for r in range(20, ws.max_row + 1) if s(ws.cell(r, 1).value)]
    return {
        "title": s(ws["A1"].value), "intro": s(ws["A2"].value), "zones": zones,
        "note": s(ws["A10"].value), "targetsTitle": s(ws["A12"].value), "targets": targets,
        "tipsTitle": s(ws["A19"].value), "tips": tips,
    }


# ---------------------------------------------------------------- Buty
def parse_shoes(ws):
    pairs = []
    for r, v in rows(ws, 5, cols=9):
        if not s(v[0]):
            break
        pairs.append({"id": f"shoe{r}", "name": s(v[0]), "startKm": num(v[1]) or 0, "character": s(v[8]) or ""})
    rules = []
    for r, v in rows(ws, 10, cols=3):
        if not s(v[0]) or str(v[0]).startswith("•"):
            break
        rules.append({"training": s(v[0]), "shoe": s(v[1]) or "", "why": s(v[2]) or ""})
    notes = [s(ws.cell(r, 1).value) for r in range(1, ws.max_row + 1)
             if isinstance(ws.cell(r, 1).value, str) and ws.cell(r, 1).value.startswith("•")]
    return {"title": s(ws["A1"].value), "intro": s(ws["A2"].value), "pairs": pairs, "rules": rules, "notes": notes}


# ---------------------------------------------------------------- Zawody
def parse_races(ws):
    races, notes = [], []
    for r, v in rows(ws, 4, cols=8):
        a = s(v[0])
        if not a:
            continue
        if isinstance(v[1], dt.datetime):
            ref = v[2] if isinstance(v[2], str) else ""
            m = re.match(r"^=Strefy!\$?([A-Z]+)\$?(\d+)$", ref.strip())
            races.append({"id": f"race{r}", "name": a, "date": iso(v[1]),
                          "targetId": f"strefy_{m.group(1)}{m.group(2)}" if m else None})
        elif s(v[1]):
            notes.append({"label": a, "text": s(v[1])})
        elif r == 6:
            pass
    return {"title": s(ws["A1"].value), "races": races, "footnote": s(ws["A6"].value), "notes": notes}


# ---------------------------------------------------------------- wartości Excela (do testów)
def expected_values(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = {}
    ws = wb["Podsumowanie"]
    out["summary"] = {c: ws[c].value for c in
                      ["B5", "B6", "B7", "B8", "B9", "B10", "B13", "B14", "B15", "C15", "B38"]}
    out["summaryPhases"] = [[ws.cell(r, c).value for c in range(1, 9)] for r in range(19, 24)]
    out["summaryTypes"] = [[ws.cell(r, c).value for c in range(1, 9)] for r in range(28, 36)]
    ws = wb["Tygodnie"]
    out["weeks"] = [[ws.cell(r, c).value for c in [1] + list(range(7, 16))] for r in range(5, 52)]
    ws = wb["Buty"]
    out["shoes"] = [[ws.cell(r, c).value for c in range(1, 9)] for r in range(5, 7)]
    ws = wb["Zawody"]
    out["races"] = [[secs(ws.cell(r, c).value) for c in range(3, 9)] for r in range(4, 6)]
    ws = wb["Strefy"]
    out["targetPace"] = [secs(ws.cell(r, 3).value) for r in range(14, 18)]
    return out


def main():
    wb = openpyxl.load_workbook(SRC)
    names = [w.title for w in wb]
    expected_sheets = ["Start", "Podsumowanie", "Tygodnie", "Treningi", "Siłownia", "Strefy", "Buty", "Zawody"]
    missing = [n for n in expected_sheets if n not in names]
    if missing:
        raise SystemExit(f"Brak arkuszy: {missing}")

    tr_meta, trainings, logs = parse_trainings(wb["Treningi"])
    wk_meta, weeks = parse_weeks(wb["Tygodnie"])
    seed = {
        "source": SRC.name,
        "generatedAt": dt.datetime.now().isoformat(timespec="seconds"),
        "start": parse_start(wb["Start"]),
        "summary": parse_summary(wb["Podsumowanie"]),
        "weeksMeta": wk_meta,
        "weeks": weeks,
        "trainingsMeta": tr_meta,
        "trainings": trainings,
        "seedLogs": logs,
        "gym": parse_gym(wb["Siłownia"]),
        "zones": parse_zones(wb["Strefy"]),
        "shoes": parse_shoes(wb["Buty"]),
        "races": parse_races(wb["Zawody"]),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(seed, ensure_ascii=False, indent=1), encoding="utf-8")
    EXPECTED.write_text(json.dumps(expected_values(SRC), ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    print(f"OK: {len(trainings)} treningów, {len(weeks)} tygodni, {len(logs)} wpisów wykonania -> {OUT}")


if __name__ == "__main__":
    main()
