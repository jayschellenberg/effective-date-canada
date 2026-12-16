"""Government of Canada securities auction results from the Bank of Canada's Valet API.

Source key "auction" (decision 0010). Valet serves each auction as one row of a
group: GET /valet/observations/group/<GROUP>/json?start_date=YYYY-MM-DD returns
{"observations": [{"bond_id": "...", "AUC_BOND_AUCTION_DATE": {"v": "2026-12-10"},
"AUC_BOND_TERM_YEARS": {"v": "10"}, "AUC_BOND_AVG_YIELD": {"v": "3.623"}, ...}]}.
Rows carry no "d" key; the auction date is a field.

Kept: the average yield of each 3-month Treasury bill auction (95 to 100 days;
the Bank's are 97 to 99) and of each new-issue 2-, 5- and 10-year nominal bond
auction. Reopenings flagged off the run are skipped. Rows with no term are
overview rows and are skipped. A row with a term and no yield is an upcoming
auction and is allowed only on or after the build date; a past one stops the
refresh, as do a malformed date, term or yield, and two auctions of one series
on one day.

Availability: results are posted shortly after the noon bidding deadline; a
value is taken as published the day after its auction.
"""

from __future__ import annotations

import json
import math
import re
from datetime import date

from ed import config
from ed.rates import boc

# group: (Valet group, field prefix, term field)
GROUPS = {
    "tbill": ("AUC_TBILL_RESULTS", "AUC_TBILL_", "TERM_DAYS"),
    "bond": ("AUC_BOND_RESULTS", "AUC_BOND_", "TERM_YEARS"),
}

# key: (group, lowest term, highest term, label)
SERIES = {
    "auc_tbill_3m": ("tbill", 95, 100, "3-month Treasury bill auction, average yield"),
    "auc_2y": ("bond", 2, 2, "2-year Government of Canada bond auction, average yield"),
    "auc_5y": ("bond", 5, 5, "5-year Government of Canada bond auction, average yield"),
    "auc_10y": ("bond", 10, 10, "10-year Government of Canada bond auction, average yield"),
}

PUBLISH_LAG_DAYS = 1
# A yield outside this range, in percent, is taken as an error.
YIELD_RANGE = (-1.0, 25.0)

_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _text(cell) -> str:
    if isinstance(cell, dict):
        cell = cell.get("v")
    return "" if cell is None else str(cell).strip()


def _key_for(group: str, term: int) -> str | None:
    for key, (g, lo, hi, _) in SERIES.items():
        if g == group and lo <= term <= hi:
            return key
    return None


def parse(raw: bytes, group: str, today: str) -> dict[str, dict[str, float]]:
    """Return {key: {auction date: average yield}} for the keys of one group."""
    _, prefix, term_field = GROUPS[group]
    out: dict[str, dict[str, float]] = {k: {} for k, s in SERIES.items() if s[0] == group}
    for row in json.loads(raw).get("observations", []):
        f = {name[len(prefix):]: _text(cell) for name, cell in row.items() if name.startswith(prefix)}
        term_text = f.get(term_field, "")
        if not term_text:
            continue  # overview row
        where = f"{group} auction {row.get('bond_id', '?')}"
        day = f.get("AUCTION_DATE", "")
        if not _DATE.match(day):
            raise ValueError(f"{where}: auction date {day!r} is not YYYY-MM-DD")
        date.fromisoformat(day)
        if not term_text.isdigit():
            raise ValueError(f"{where}: term {term_text!r} is not a whole number")
        key = _key_for(group, int(term_text))
        if key is None or f.get("OFF_THE_RUN", "").lower() == "yes":
            continue
        yield_text = f.get("AVG_YIELD", "")
        if day > today:
            continue  # not yet held
        if not yield_text:
            if day == today:
                continue  # held today; results may not be posted yet
            raise ValueError(f"{where}: auction of {day} has no average yield")
        try:
            value = float(yield_text)
        except ValueError:
            raise ValueError(f"{where}: average yield {yield_text!r} is not a number") from None
        if not math.isfinite(value) or not YIELD_RANGE[0] <= value <= YIELD_RANGE[1]:
            raise ValueError(f"{where}: average yield {yield_text!r} is out of range")
        if day in out[key]:
            raise ValueError(f"{where}: two {key} auctions on {day}")
        out[key][day] = value
    return out


def fetch(today: str | None = None) -> dict[str, dict]:
    today = today or date.today().isoformat()
    by_key: dict[str, dict[str, float]] = {}
    for group, (name, _, _) in GROUPS.items():
        by_key.update(parse(boc.get_group(name, config.SERIES_START), group, today))
    return {key: boc._series(by_key[key], label, "percent", "auction", "auction",
                             lambda d: boc._plus(d, PUBLISH_LAG_DAYS))
            for key, (_, _, _, label) in SERIES.items()}
