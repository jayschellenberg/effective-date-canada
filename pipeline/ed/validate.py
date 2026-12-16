"""Checks run on a built payload before any version file is written.

A refresh that fails here writes nothing under site/data (fetches may still
have filled the HTTP cache). Each problem names the file and series.
"""

from __future__ import annotations

from datetime import date

from ed.config import SWITCHES
from ed.version import SERIES_FILES, last_date

# Fewest non-null values a series may have.
MIN_VALUES = {"daily": 500, "weekly": 100, "monthly": 36, "quarterly": 12, "annual": 8, "auction": 20}

# Most days the last value may be older than the build date, by source.
MAX_AGE_DAYS = {"boc": 10, "fin": 60, "slos": 250, "bcpi": 200, "permits": 120, "cmhc": 500,
                "auction": 120}

# Tighter limits for single series. Treasury bills are auctioned every two
# weeks; 2-, 5- and 10-year bonds every few weeks to months.
MAX_AGE_DAYS_BY_SERIES = {"rates.auc_tbill_3m": 30, "rates.auc_2y": 60, "rates.auc_5y": 90,
                          "rates.auc_10y": 120}

# Sources whose release can fall a few days before the stored date (the Bank
# released some quarterly surveys just before the quarter ended).
EARLY_RELEASE_OK = {"slos"}


def series_problems(stem: str, key: str, s: dict, generated: date) -> list[str]:
    where = f"{stem}.{key}"
    dates, values, avail = s.get("dates"), s.get("values"), s.get("available")
    if not dates or values is None or avail is None:
        return [f"{where}: missing dates, values or available"]
    out = []
    if not (len(dates) == len(values) == len(avail)):
        out.append(f"{where}: {len(dates)} dates, {len(values)} values, {len(avail)} available dates")
        return out
    if any(a >= b for a, b in zip(dates, dates[1:])):
        out.append(f"{where}: dates are not strictly increasing")
    count = sum(v is not None for v in values)
    need = MIN_VALUES.get(s.get("frequency"), 1)
    if count < need:
        out.append(f"{where}: {count} values, expected at least {need}")
    if s.get("source") not in EARLY_RELEASE_OK:
        early = [d for d, a in zip(dates, avail) if a < d]
        if early:
            out.append(f"{where}: available before its own date at {early[0]}")
    last = last_date(s)
    limit = MAX_AGE_DAYS_BY_SERIES.get(where, MAX_AGE_DAYS.get(s.get("source")))
    if last and limit is not None:
        age = (generated - date.fromisoformat(last)).days
        if age > limit:
            out.append(f"{where}: last value {last} is {age} days old (limit {limit})")
    return out


def problems(payloads: dict[str, dict], generated: date) -> list[str]:
    out = []
    for stem in SERIES_FILES:
        series = payloads.get(stem)
        if not series:
            out.append(f"{stem}: no series")
            continue
        for key, s in series.items():
            out += series_problems(stem, key, s, generated)
    changes = (payloads.get("target") or {}).get("changes") or []
    if not changes:
        out.append("target: no policy rate changes")
    elif any(c.get("available") is None for c in changes):
        out.append("target: a change has no available date")
    return out


def withheld_problems(payloads: dict[str, dict], withheld: set[str]) -> list[str]:
    """Series from a withheld source (decisions 0009, 0010) that reached a payload."""
    return [f"{stem}.{key}: source {s.get('source')} is withheld "
            f"(config.{SWITCHES[s.get('source')]} is False)"
            for stem in SERIES_FILES for key, s in (payloads.get(stem) or {}).items()
            if s.get("source") in withheld]


def missing_problems(payloads: dict[str, dict], required: dict[str, set[str]]) -> list[str]:
    """Series an enabled switchable source defines but the payload lacks."""
    return [f"{stem}.{key}: missing" for stem, keys in required.items()
            for key in sorted(keys - set(payloads.get(stem) or {}))]


def check(payloads: dict[str, dict], generated: date) -> None:
    found = problems(payloads, generated)
    if found:
        raise SystemExit("Refresh stopped; nothing was written.\n" + "\n".join(f"- {p}" for p in found))
