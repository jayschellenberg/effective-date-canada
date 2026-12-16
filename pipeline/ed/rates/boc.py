"""Bank of Canada Valet API: policy rate, CORRA, prime rate and the Senior Loan Officer Survey.

Valet answers GET /valet/observations/<names>/json?start_date=YYYY-MM-DD with
{"observations": [{"d": "2026-12-10", "<name>": {"v": "2.25"}}, ...]}.
A missing value is an absent key or an empty string.

The Bank's benchmark bond yields are not read here. Valet marks them as
CanDeal data that may not be redistributed (see docs/data-sources.md); the
monthly yields in Statistics Canada table 10-10-0122-01 are withheld too
(config.FIN_TABLE, decision 0009). Government of Canada auction yields are
read in auctions.py (decision 0010).

Availability (see docs/methodology.md): daily values are taken as published
the next day and weekly values seven days after their date. A policy rate
change is available on its Valet date, which is not before the announcement.
The Senior Loan Officer Survey is stored on its quarter end and available on
its release date: the Bank's own dates through 2019Q3 and for the releases
listed in SLOS_RELEASES; otherwise the last day of the second month after the
quarter (2026Q3 was released November 20, 2026, 51 days after the quarter).
"""

from __future__ import annotations

import calendar
import json
from datetime import date, timedelta

from ed import config, http

BASE = "https://www.bankofcanada.ca/valet/observations/"

# key: (Valet series, label, unit, frequency)
DAILY = {
    "policy": ("V39079", "Target for the overnight rate", "percent", "daily"),
    "corra": ("AVG.INTWO", "Canadian Overnight Repo Rate Average (CORRA)", "percent", "daily"),
    "prime": ("V80691311", "Chartered bank prime rate", "percent", "weekly"),
    "mortgage_5y": ("V80691335", "Chartered bank 5-year conventional mortgage rate (posted)", "percent", "weekly"),
}

# Days after its date that a daily or weekly value is taken as published.
PUBLISH_LAG = {"daily": 1, "weekly": 7}

# Quarter end -> release date, from the Bank's SLOS releases and its release
# announcements. Quarters not listed (all before 2016) use slos_fallback(),
# which is later than the Bank's actual releases, so a survey is never shown
# early.
SLOS_RELEASES = {
    "2016-03-31": "2016-04-01", "2016-06-30": "2016-07-04", "2016-09-30": "2016-10-07",
    "2016-12-31": "2017-01-09", "2017-03-31": "2017-04-03", "2017-06-30": "2017-06-30",
    "2017-09-30": "2017-10-16", "2017-12-31": "2018-01-08", "2018-03-31": "2018-04-09",
    "2018-06-30": "2018-06-29", "2018-09-30": "2018-10-15", "2018-12-31": "2018-12-21",
    "2019-03-31": "2019-04-15", "2019-06-30": "2019-06-28", "2019-09-30": "2019-10-22",
    "2026-09-30": "2026-11-20",
}

SLOS = {
    "bus_overall": ("SLOS_BUS_LEND", "Overall business lending conditions"),
    "bus_price": ("SLOS_BUS_LEND_PC", "Business lending, price conditions"),
    "bus_nonprice": ("SLOS_BUS_LEND_NP", "Business lending, non-price conditions"),
}


def _number(cell) -> float | None:
    if not isinstance(cell, dict):
        return None
    raw = cell.get("v")
    if raw is None or raw == "":
        return None
    return float(raw)


def parse(raw: bytes, codes: dict[str, str]) -> dict[str, dict[str, float | None]]:
    """Return {key: {date: value}} for each key whose Valet name is in `codes`."""
    payload = json.loads(raw)
    out: dict[str, dict[str, float | None]] = {k: {} for k in codes}
    for row in payload.get("observations", []):
        day = row["d"]
        for key, name in codes.items():
            if name in row:
                out[key][day] = _number(row[name])
    return out


def _plus(day: str, days: int) -> str:
    return (date.fromisoformat(day) + timedelta(days=days)).isoformat()


def _series(by_date: dict, label: str, unit: str, frequency: str, source: str, available) -> dict:
    dates = sorted(by_date)
    return {"label": label, "unit": unit, "frequency": frequency, "source": source,
            "dates": dates, "values": [by_date[d] for d in dates],
            "available": [available(d) for d in dates]}


def _valet(url: str, cache_name: str) -> bytes:
    # One request per day; Section 3 of the Bank's terms forbids working around
    # its request limits, so a day-old copy is reused and calls are spaced.
    today = date.today().isoformat()
    return http.fetch(url, cache_key=f"boc/{cache_name}-{today}.json", max_age_days=1, min_interval=1.0)


def _get(names: list[str], start: str, tag: str) -> bytes:
    key = "_".join(names).replace(".", "")
    return _valet(f"{BASE}{','.join(names)}/json?start_date={start}", f"{tag}-{key}-{start}")


def get_group(name: str, start: str) -> bytes:
    """Every series in a Valet group, from `start`."""
    return _valet(f"{BASE}group/{name}/json?start_date={start}", f"group-{name}-{start}")


def series_first(by_date: dict, start: str) -> str | None:
    """The first date with a value, when the Valet series itself starts there
    (more than a month after the requested start). The target for the
    overnight rate (V39079) starts April 21, 2009."""
    valued = sorted(d for d, v in by_date.items() if v is not None)
    if valued and valued[0] > _plus(start, 31):
        return valued[0]
    return None


def fetch() -> dict[str, dict]:
    codes = {k: v[0] for k, v in DAILY.items()}
    parsed = parse(_get(list(codes.values()), config.DAILY_START, "rates"), codes)
    out = {}
    for k, (_, label, unit, freq) in DAILY.items():
        out[k] = _series(parsed[k], label, unit, freq, "boc", lambda d, lag=PUBLISH_LAG[freq]: _plus(d, lag))
        first = series_first(parsed[k], config.DAILY_START)
        if first:
            out[k]["first"] = first
    return out


def target_changes(policy: dict) -> dict:
    """Collapse the daily target series into change events. The first entry is
    the rate in force when the loaded series starts, marked as a baseline: it
    is not a decision, and it moves whenever the start date does."""
    changes: list[dict] = []
    last = None
    for day, value in zip(policy["dates"], policy["values"]):
        if value is None or value == last:
            continue
        change = {"date": day, "rate": value, "available": day}
        if last is None:
            change["baseline"] = True
        changes.append(change)
        last = value
    return {"source": "boc", "changes": changes}


def quarter_end(first_day: str) -> str:
    """Valet dates a survey to the first day of its quarter; store the quarter end."""
    y, m = int(first_day[:4]), int(first_day[5:7]) + 2
    return f"{y:04d}-{m:02d}-{calendar.monthrange(y, m)[1]:02d}"


def slos_fallback(quarter_end_day: str) -> str:
    """Last day of the second month after the quarter end (Q3 -> November 30)."""
    y, m = int(quarter_end_day[:4]), int(quarter_end_day[5:7]) + 2
    if m > 12:
        y, m = y + 1, m - 12
    return f"{y:04d}-{m:02d}-{calendar.monthrange(y, m)[1]:02d}"


def slos_available(quarter_end_day: str) -> str:
    return SLOS_RELEASES.get(quarter_end_day) or slos_fallback(quarter_end_day)


def fetch_slos() -> dict[str, dict]:
    codes = {k: v[0] for k, v in SLOS.items()}
    parsed = parse(_get(list(codes.values()), config.SLOS_START, "slos"), codes)
    out = {}
    for key, (_, label) in SLOS.items():
        by_date = {quarter_end(d): v for d, v in parsed[key].items()}
        out[key] = _series(by_date, f"{label} (balance of opinion)", "balance of opinion",
                           "quarterly", "slos", slos_available)
    return out
