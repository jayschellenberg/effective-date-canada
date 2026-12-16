"""Checks run on a built payload before any version file is written.

A refresh that fails here writes nothing under site/data (fetches may still
have filled the HTTP cache). Each problem names the file and series.
"""

from __future__ import annotations

from datetime import date

from ed.config import SWITCHES
from ed.version import iter_series, last_date

# Fewest non-null values a series may have.
MIN_VALUES = {"daily": 500, "weekly": 100, "monthly": 36, "quarterly": 12, "annual": 8, "auction": 20}

# Most days the last value may be older than the build date, by source.
MAX_AGE_DAYS = {"boc": 10, "fin": 60, "slos": 250, "bcpi": 200, "permits": 120, "cmhc": 500,
                "auction": 120, "crspi": 300}

# Tighter limits for single series. Treasury bills are auctioned every two
# weeks; 2-, 5- and 10-year bonds every few weeks to months.
MAX_AGE_DAYS_BY_SERIES = {"rates/auc_tbill_3m": 30, "rates/auc_2y": 60, "rates/auc_5y": 90,
                          "rates/auc_10y": 120}

# Sources whose release can fall a few days before the stored date (the Bank
# released some quarterly surveys just before the quarter ended).
EARLY_RELEASE_OK = {"slos"}


def series_problems(where: str, s: dict, generated: date) -> list[str]:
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


# Permit parts must add up (thousands of dollars, so allow rounding).
PERMIT_SUMS = (("total", ("res", "nonres")), ("nonres", ("commercial", "industrial", "institutional")))
PERMIT_TOLERANCE = 2000.0


def permit_problems(payloads: dict) -> list[str]:
    """Each city's permit totals equal the sum of their parts, month by month,
    across all three permit tables (decision 0014)."""
    out = []
    for slug, groups in (payloads.get("cities") or {}).items():
        permits = groups.get("permits") or {}
        by_key = {k: dict(zip(s["dates"], s["values"])) for k, s in permits.items()}
        for whole, parts in PERMIT_SUMS:
            if whole not in by_key or any(p not in by_key for p in parts):
                continue
            for d, v in by_key[whole].items():
                got = [by_key[p].get(d) for p in parts]
                if v is None or None in got:
                    continue
                if abs(v - sum(got)) > PERMIT_TOLERANCE:
                    out.append(f"city/{slug}/permits/{whole} {d}: {v} is not {' + '.join(parts)} ({sum(got)})")
    return out


def expected_ids() -> set[str]:
    """Every local series a refresh must publish (statcan.local_specs)."""
    from ed.rates.statcan import local_specs
    return set(local_specs())


def problems(payloads: dict, generated: date, expected: set[str] | None = None) -> list[str]:
    out = []
    if not payloads.get("rates"):
        out.append("rates: no series")
    if not payloads.get("slos"):
        out.append("slos: no series")
    found = dict(iter_series(payloads))
    want = expected_ids() if expected is None else expected
    out += [f"{qid}: missing" for qid in sorted(want - set(found))]
    for qid, s in found.items():
        out += series_problems(qid, s, generated)
    out += permit_problems(payloads)
    changes = (payloads.get("target") or {}).get("changes") or []
    if not changes:
        out.append("target: no policy rate changes")
    elif any(c.get("available") is None for c in changes):
        out.append("target: a change has no available date")
    return out


def withheld_problems(payloads: dict, withheld: set[str]) -> list[str]:
    """Series from a withheld source (decisions 0009, 0010) that reached a payload."""
    return [f"{qid}: source {s.get('source')} is withheld "
            f"(config.{SWITCHES[s.get('source')]} is False)"
            for qid, s in iter_series(payloads) if s.get("source") in withheld]


def missing_problems(payloads: dict, required: set[str]) -> list[str]:
    """Series an enabled switchable source defines but the payload lacks."""
    have = {qid for qid, _ in iter_series(payloads)}
    return [f"{qid}: missing" for qid in sorted(required - have)]


def check(payloads: dict, generated: date, expected: set[str] | None = None) -> None:
    found = problems(payloads, generated, expected)
    if found:
        raise SystemExit("Refresh stopped; nothing was written.\n" + "\n".join(f"- {p}" for p in found))
