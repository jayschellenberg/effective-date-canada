"""Business expense benchmarks from ISED's Financial Performance Data (decision 0015).

Innovation, Science and Economic Development Canada publishes, for each data
year, small-business income statements by industry, province and incorporation
status, built by Statistics Canada from CRA T1 and T2 returns. Each year is an
open data record under the Open Government Licence - Canada. This module reads
two files per year for businesses with $30,000 to $5 million of revenue:

    total_revenue_<year>_30k_5m.csv              business count, revenue-size
                                                 group bounds, average revenue
    total_expenses_percentage_<year>_30k_5m.csv  each expense item as a percent
                                                 of revenue

and keeps the industries in INDUSTRIES. Values are published figures only:
nothing is derived from a suppressed cell.

A data year is offered from AVAILABLE[year]: the first day an archived copy of
ISED's own tool page shows that year as available (Internet Archive capture,
evidence URL kept). That is on or after the real release, so a year never shows
early. The open data catalogue's dates are kept for audit only (Codex review,
2026-12-16: they predate the files for some years and were all modified in
September 2026).
"""

from __future__ import annotations

import csv
import io
import re

from ed import http

SOURCE = "ised"
LICENCE = "Open Government Licence - Canada"
LICENCE_URL = "https://open.canada.ca/en/open-government-licence-canada"
TOOL_URL = "https://ised-isde.canada.ca/site/financial-performance-data/en"
RANGE = (30, 5000)  # revenue range covered, $ thousands

_FILES = "https://ised-isde.canada.ca/site/financial-performance-data/sites/default/files/"
_WAYBACK = "https://web.archive.org/web/{stamp}/{url}"
_OLD_TOOL = "https://www.ic.gc.ca/eic/site/pp-pp.nsf/eng/home"


def _year(dataset, available, stamp, tool, revenue, expenses, published, created):
    return {
        "dataset": dataset,
        "record": f"https://open.canada.ca/data/en/dataset/{dataset}",
        "available": available,
        "evidence": _WAYBACK.format(stamp=stamp, url=tool),
        "revenue": revenue if revenue.startswith("http") else _FILES + revenue,
        "expenses": expenses if expenses.startswith("http") else _FILES + expenses,
        "catalogue": {"published": published, "created": created},
    }


# Pinned per data year. `available` is the date of the first archived capture
# of ISED's tool page that names the year as available (the capture before it
# names the previous year). 2016: the first capture naming 2016 announces the
# $5M-$20M range; the open data files for $30K-$5M are dated two days earlier.
YEARS = {
    2016: _year("37653ec6-9c7d-4e74-82b0-299d22530519", "2018-05-04", "20180504002339", _OLD_TOOL,
                "attachments/Total_revenue_2016_30K_5M.csv",
                "attachments/Total_expenses_percentage_2016_30K_5M.csv", "2018-05-01", "2018-05-02"),
    2017: _year("896e9824-06ba-4ddf-8d7b-67099b7a6d09", "2019-05-11", "20190511075020", _OLD_TOOL,
                "attachments/Total_revenue_2017_30K_5M.csv",
                "attachments/Total_expenses_percentage_2017_30K_5M.csv", "2019-05-01", "2019-05-01"),
    2018: _year("670591c6-f892-4332-a049-3d2d352e4941", "2020-03-25", "20200325063832", _OLD_TOOL,
                "https://ised-isde.canada.ca/site/ised/sites/default/files/documents/fpd-dpf-total_revenue_2018_30k_5m.csv",
                "attachments/Total_expenses_percentage_2018_30K_5M.csv", "2020-02-26", "2020-03-24"),
    2019: _year("2f49ebad-f1f9-4135-bd80-0b8ccedea960", "2021-03-01", "20210301024141", _OLD_TOOL,
                "documents/2022-07/Total_revenue_2019_30K_5M.csv",
                "attachments/Total_expenses_percentage_2019_30K_5M.csv", "2021-02-04", "2021-02-05"),
    2020: _year("f4e418fa-185e-4140-9e10-42b0b5be7975", "2022-01-30", "20220130131640", _OLD_TOOL,
                "attachments/Total_revenue_2020_30K_5M.csv",
                "attachments/Total_expenses_percentage_2020_30K_5M.csv", "2021-12-22", "2021-12-23"),
    2021: _year("4c1e766a-9744-45dc-bc87-3dd836e2bf7a", "2022-11-26", "20221126031613", TOOL_URL,
                "attachments/2022/total_revenue_2021_30k_5m.csv",
                "attachments/2022/total_expenses_percentage_2021_30k_5m.csv", "2022-12-09", "2022-12-13"),
    2022: _year("ee04cfb2-9473-47cb-a0e1-64823da7ab82", "2023-11-27", "20231127094344", TOOL_URL,
                "documents/2023-11/total_revenue_2022_30k_5m.csv",
                "documents/2023-11/total_expenses_percentage_2022_30k_5m.csv", "2023-12-01", "2023-12-01"),
    2023: _year("16b7eeb0-9a97-46c0-af3d-7f2114dedf5e", "2025-06-17", "20250617123643", TOOL_URL,
                "documents/total_revenue_2023_30k_5m.csv",
                "documents/total_expenses_percentage_2023_30k_5m.csv", "2024-12-01", "2025-02-03"),
    2024: _year("3f9e1080-4a08-4c0f-ace7-1b94a1afd61d", "2025-12-19", "20251219154214", TOOL_URL,
                "documents/total_revenue_2024_30k_5m.csv",
                "documents/total_expenses_percentage_2024_30k_5m.csv", "2026-01-06", "2026-01-06"),
}

_NAICS = "https://www23.statcan.gc.ca/imdb/p3VD.pl?Function=getVD&TVD=1369825&CVD={cvd}&CPV={cpv}&CST=27012022&CLV={clv}&MLV=5&D=1"


def _naics_url(cpv: str, level: int) -> str:
    cvd = {3: "1369949", 4: "1370274"}[level]
    return _NAICS.format(cvd=cvd, cpv=cpv, clv=level)


# Industries (user-confirmed 2026-12-16). `codes` maps data years to the NAICS
# code used in that year's files; a code change is a new key. Notes paraphrase
# Statistics Canada's NAICS 2022 definitions (the parent class page in `url`).
INDUSTRIES = [
    {"slug": "hotels", "label": "Hotels", "codes": {2016: "721111"},
     "url": _naics_url("72111", 4),
     "note": "Short-term lodging in multi-storey buildings with rooms reached from inside. Excludes motor "
             "hotels and motels, resorts with extensive leisure facilities (721113), casino hotels (721120) "
             "and apartment or residential hotels (531111)."},
    {"slug": "motels", "label": "Motels", "codes": {2016: "721114"},
     "url": _naics_url("72111", 4),
     "note": "Short-term lodging for motorists in one- or two-storey buildings with outside room doors and "
             "parking by each room. Motor hotels with inside room access are a separate class (721112)."},
    {"slug": "rv-parks", "label": "RV parks and campgrounds", "codes": {2016: "721211"},
     "url": _naics_url("72121", 4),
     "note": "Serviced or unserviced sites for tents, trailers and recreational vehicles. Excludes "
             "residential mobile home sites (531190), housekeeping cottages and cabins (721192), hunting "
             "and fishing camps (721212) and recreational and vacation camps (721213)."},
    {"slug": "gas-stations", "label": "Gas stations with convenience stores",
     "codes": {2016: "447110", 2022: "457110"},
     "url": _naics_url("4571", 3),
     "note": "Fuel retailing together with a limited line of convenience goods. NAICS 2022 renumbered the "
             "class from 447110 to 457110 from the 2022 data year; Statistics Canada's concordance treats "
             "it as the same class, though it absorbed some activities from retired codes."},
    {"slug": "bowling", "label": "Bowling centres", "codes": {2016: "713950"},
     "url": _naics_url("7139", 3),
     "note": "Bowling centres, often with food and beverage service. Resorts that combine recreation with "
             "lodging are classed in accommodation (721)."},
    {"slug": "golf", "label": "Golf courses and country clubs", "codes": {2016: "713910"},
     "url": _naics_url("7139", 3),
     "note": "Golf courses and country clubs, often with dining, equipment rental and lessons. Golf resorts "
             "with lodging are classed in accommodation (721113)."},
    {"slug": "skiing", "label": "Skiing facilities", "codes": {2016: "713920"},
     "url": _naics_url("7139", 3),
     "note": "Downhill and cross-country ski areas and their lifts and tows, often with food, rental and "
             "lessons. Ski resorts with lodging are classed in accommodation (721113)."},
    {"slug": "marinas", "label": "Marinas", "codes": {2016: "713930"},
     "url": _naics_url("7139", 3),
     "note": "Docks and storage for pleasure boats, with or without fuel sales, repair, supplies or "
             "rentals, including sailing and yacht clubs that run marinas."},
    {"slug": "movie-theatres", "label": "Movie theatres", "codes": {2016: "512130"},
     "url": _naics_url("5121", 3),
     "note": "Motion picture and video exhibition, including occasional exhibition such as film festivals. "
             "Live theatres are a separate sector (71)."},
    {"slug": "nursing-homes", "label": "Nursing care facilities", "codes": {2016: "623110"},
     "url": _naics_url("6231", 3),
     "note": "In-patient nursing and rehabilitation with continuous personal care for extended stays."},
    {"slug": "retirement-homes", "label": "Retirement homes (care facilities for the elderly)",
     "codes": {2016: "623310"},
     "url": _naics_url("6233", 3),
     "note": "Residential personal care (room, board, supervision, help with daily living) for seniors. "
             "Seniors' housing without care services is not in this class."},
    {"slug": "car-washes", "label": "Car washes", "codes": {2016: "811192"},
     "url": _naics_url("8111", 3),
     "note": "Washing motor vehicles. A car wash run as a sideline of a gas station is usually counted "
             "with the gas station."},
    {"slug": "self-storage", "label": "Self-storage mini-warehouses", "codes": {2016: "531130"},
     "url": _naics_url("5311", 3),
     "note": "Renting secure space (rooms, lockers, containers or outdoor areas) for customers to store "
             "goods. Property management for other owners is a separate class (531310)."},
]

PROVINCES = {
    "00": "Canada", "10": "Newfoundland and Labrador", "11": "Prince Edward Island", "12": "Nova Scotia",
    "13": "New Brunswick", "24": "Quebec", "35": "Ontario", "46": "Manitoba", "47": "Saskatchewan",
    "48": "Alberta", "59": "British Columbia", "60": "Yukon", "61": "Northwest Territories", "62": "Nunavut",
}
STATUSES = {"3": "All businesses", "2": "Incorporated businesses", "1": "Unincorporated businesses"}

# Expense items in file order: (key, English header in the file).
ITEMS = [
    ("cos", "Cost of Sales (direct expenses)"),
    ("wages", "Wages and Benefits"),
    ("purchases", "Purchases, materials and sub-contracts"),
    ("open_inv", "Opening Inventory"),
    ("close_inv", "Closing Inventory"),
    ("opex", "Operating expenses (indirect)"),
    ("labour", "Labour and Commissions"),
    ("amort", "Amortization and depletion"),
    ("repairs", "Repairs and maintenance"),
    ("utilities", "Utilities and telephone/telecommunication"),
    ("rent", "Rent"),
    ("interest", "Interest and bank charges"),
    ("fees", "Professional and business fees"),
    ("advertising", "Advertising and promotion"),
    ("delivery", "Delivery, shipping and warehouse"),
    ("insurance", "Insurance"),
    ("other", "Other expenses"),
    ("total", "Total expenses"),
    ("profit", "Net Profit/Loss"),
]
# The six columns after each item's whole-industry column, by header prefix.
_ITEM_TAIL = ("quality indicator", "bottom quartile", "lower middle", "upper middle", "top quartile",
              "% of businesses reporting")

REVENUE_COLUMNS = [
    "Incorporation Status", "Naics_code", "Province", "Whole Industry (Reliability)",
    "Whole industry low revenue range", "Whole industry High revenue range",
    "Bottom quartile Low revenue range", "Bottom quartile High revenue range",
    "Lower middle Low revenue range", "Lower middle High revenue range",
    "Upper middle Low revenue range", "Upper middle High revenue range",
    "Top quartile Low revenue range", "Top quartile High revenue range",
    "Whole industry Total revenue", "Quality Indicator", "Bottom quartile Total revenue",
    "Lower middle Total revenue", "Upper middle Total revenue", "Top quartile Total revenue",
]

# "Data not available or suppressed due to confidentiality" (ISED data
# dictionary): 9999, 99999.9 and 999999, written 9999, 9999.9, 99999.9 or
# 999999 in the files.
SENTINELS = frozenset({9999.0, 9999.9, 99999.9, 999999.0})
QUALITY = frozenset("ABCDE")

# Expected rows per file (2016-2024 range from 69,600 to 71,800); a file far
# outside this was truncated or replaced.
MIN_ROWS = 60_000


class LayoutError(ValueError):
    """A file's columns or values are not what this module reads."""


def _head(cell: str) -> str:
    """The English part of a bilingual header cell, whitespace collapsed."""
    return re.sub(r"\s+", " ", cell.strip().split("\n")[0]).strip()


def _number(raw: str, where: str) -> float | None:
    """A published number, or None for a suppressed cell."""
    text = raw.strip()
    try:
        x = float(text)
    except ValueError:
        raise LayoutError(f"{where}: not a number: {raw!r}") from None
    return None if x in SENTINELS else x


def _quality(raw: str, where: str) -> str | None:
    q = raw.strip().upper()
    if q in QUALITY:
        return q
    if q in ("", "X", "..", "F"):
        return None
    raise LayoutError(f"{where}: unknown quality grade {raw!r}")


def decode(body: bytes) -> str:
    """The files are Windows-1252 (accented French headers)."""
    try:
        return body.decode("utf-8-sig")
    except UnicodeDecodeError:
        return body.decode("cp1252")


def _rows(text: str, what: str):
    reader = csv.reader(io.StringIO(text))
    header = [_head(c) for c in next(reader)]
    rows = []
    for r in reader:
        if len(r) == len(header):
            rows.append(r)
        elif len(r) >= 3:
            # A short or long data row would shift every number after the gap;
            # only stray fragments (the 2023 file ends with a two-cell line) are skipped.
            raise LayoutError(f"{what}: row {reader.line_num} has {len(r)} columns, expected {len(header)}")
    if len(rows) < MIN_ROWS:
        raise LayoutError(f"{what}: only {len(rows):,} rows (expected over {MIN_ROWS:,})")
    return header, rows


def _wanted(codes: dict[str, str]):
    """codes: NAICS code -> industry slug for this year."""
    def keep(row) -> bool:
        return row[1].strip() in codes and row[2].strip().zfill(2) in PROVINCES and row[0].strip() in STATUSES
    return keep


# Files ISED published with the year column left blank in every row. Any other
# file must carry the year in each row used, so a row from another year cannot
# pass as this one.
YEARLESS = {(2017, "revenue")}


def _check_year(row, header, year, what):
    lower = [h.lower() for h in header]
    col = lower.index("year") if "year" in lower else len(header) - 1
    raw = row[col].strip()
    if not raw and (year, what.split()[0]) in YEARLESS:
        return
    try:
        found = int(float(raw))
    except ValueError:
        raise LayoutError(f"{what}: row {row[:3]} has no year ({raw!r})") from None
    if found != year:
        raise LayoutError(f"{what}: row for year {raw}, expected {year}")


def parse_revenue(text: str, year: int, codes: dict[str, str]) -> dict[tuple, dict]:
    """(slug, province, status) -> {n, bounds, rev, q} from a revenue file."""
    what = f"revenue {year}"
    header, rows = _rows(text, what)
    if header[: len(REVENUE_COLUMNS)] != REVENUE_COLUMNS:
        raise LayoutError(f"{what}: columns are not the known layout: {header[:len(REVENUE_COLUMNS)]}")
    keep = _wanted(codes)
    out = {}
    for row in rows:
        if not keep(row):
            continue
        _check_year(row, header, year, what)
        where = f"{what} {row[1]}/{row[2]}/{row[0]}"
        num = [_number(row[i], where) for i in range(3, 15)] + [None]
        n = num[0]
        # Group bounds: bottom low, lower-middle low, upper-middle low, top
        # low, top high ($ thousands). Each group's high is the next one's low.
        bounds = [num[3], num[5], num[7], num[9], num[10]]
        for hi, lo in ((num[4], num[5]), (num[6], num[7]), (num[8], num[9])):
            if hi is not None and lo is not None and hi != lo:
                raise LayoutError(f"{where}: group bounds do not meet ({hi} vs {lo})")
        rev = [num[11]] + [_number(row[i], where) for i in range(16, 20)]
        key = (codes[row[1].strip()], row[2].strip().zfill(2), row[0].strip())
        if key in out:
            raise LayoutError(f"{where}: duplicate row")
        out[key] = {"n": None if n is None else int(n), "bounds": bounds, "rev": rev,
                    "q": _quality(row[15], where)}
    return out


def _names(rest: str, name: str) -> bool:
    """A size-group header's item part matches the item: the files shorten
    some names ("Cost of Sales" for "Cost of Sales (direct expenses)") and
    lengthen one ("... and warehouse expense")."""
    return len(rest) >= 4 and (rest.startswith(name) or name.startswith(rest))


def _item_columns(header: list[str], what: str) -> dict[str, int]:
    """Item key -> index of its whole-industry column, checking the six
    columns after it."""
    lower = [h.lower() for h in header]
    found = {}
    start = 3
    for key, name in ITEMS:
        try:
            i = lower.index(name.lower(), start)
        except ValueError:
            raise LayoutError(f"{what}: no column {name!r}") from None
        for j, prefix in enumerate(_ITEM_TAIL, start=1):
            if not lower[i + j].startswith(prefix):
                raise LayoutError(f"{what}: column {i + j} after {name!r} is {header[i + j]!r}, expected {prefix}")
            # The four size-group headers also name the item ("Bottom Quartile
            # Cost of Sales"), so two items' group columns cannot trade places.
            if 2 <= j <= 5 and not _names(lower[i + j][len(prefix):].strip(), name.lower()):
                raise LayoutError(f"{what}: column {i + j} is {header[i + j]!r}, expected {prefix} {name}")
        found[key] = i
        start = i + 7
    return found


def parse_expenses(text: str, year: int, codes: dict[str, str]) -> dict[tuple, dict]:
    """(slug, province, status) -> {item: [whole, q1, q2, q3, q4, grade, reporting]}.
    Numbers are percent of revenue; a suppressed cell is None."""
    what = f"expenses {year}"
    header, rows = _rows(text, what)
    if [h.lower() for h in header[:3]] != ["incorporation status", "naics code", "province/canada"]:
        raise LayoutError(f"{what}: first columns are {header[:3]}")
    cols = _item_columns(header, what)
    keep = _wanted(codes)
    out = {}
    for row in rows:
        if not keep(row):
            continue
        _check_year(row, header, year, what)
        where = f"{what} {row[1]}/{row[2]}/{row[0]}"
        items = {}
        for key, i in cols.items():
            whole = _number(row[i], where)
            groups = [_number(row[i + j], where) for j in range(2, 6)]
            items[key] = [whole, *groups, _quality(row[i + 1], where), _number(row[i + 6], where)]
        key = (codes[row[1].strip()], row[2].strip().zfill(2), row[0].strip())
        if key in out:
            raise LayoutError(f"{where}: duplicate row")
        out[key] = items
    return out


def codes_for(year: int, industries=INDUSTRIES) -> dict[str, str]:
    """NAICS code -> slug for one data year."""
    out = {}
    for ind in industries:
        code = ind["codes"][max(y for y in ind["codes"] if y <= year)]
        out[code] = ind["slug"]
    return out


def code_of(industry: dict, year: int) -> str:
    return industry["codes"][max(y for y in industry["codes"] if y <= year)]


def _fetch(url: str, key: str) -> str:
    return decode(http.fetch(url, cache_key=key, min_interval=2.0))


def build(log=print, fetch=_fetch, industries=INDUSTRIES, years=YEARS, provinces=None) -> dict:
    """{"index": {...}, "industries": {slug: {...}}} for every year in `years`."""
    provinces = provinces or PROVINCES
    data = {ind["slug"]: {} for ind in industries}
    for year in sorted(years):
        y = years[year]
        codes = codes_for(year, industries)
        log(f"Reading ISED Financial Performance Data {year}")
        revenue = parse_revenue(fetch(y["revenue"], f"fpd/{year}_rev_30k_5m.csv"), year, codes)
        expenses = parse_expenses(fetch(y["expenses"], f"fpd/{year}_pct_30k_5m.csv"), year, codes)
        unpaired = sorted(set(revenue) ^ set(expenses))
        if unpaired:
            raise LayoutError(f"{year}: {len(unpaired)} rows in only one of the revenue and expense files, "
                              f"first {unpaired[0]}")
        for (slug, geo, status) in sorted(set(revenue) | set(expenses)):
            if geo not in provinces:
                continue
            r = revenue.get((slug, geo, status))
            e = expenses.get((slug, geo, status))
            entry = {}
            if r:
                entry.update(r)
            if e:
                entry["items"] = e
            data[slug].setdefault(str(year), {}).setdefault(geo, {})[status] = _prune(entry)
    index = {
        "source": SOURCE,
        "licence": LICENCE,
        "licence_url": LICENCE_URL,
        "tool": TOOL_URL,
        "range": list(RANGE),
        "items": [k for k, _ in ITEMS],
        "industries": [{"slug": i["slug"], "label": i["label"], "note": i["note"], "url": i["url"],
                        "codes": {str(y): code_of(i, y) for y in sorted(years)}} for i in industries],
        "years": {str(y): {k: v for k, v in years[y].items()} for y in sorted(years)},
        "provinces": {k: v for k, v in provinces.items()},
        "statuses": STATUSES,
    }
    return {"index": index, "industries": data}


def _num(x):
    """Whole numbers are written without a decimal point (30, not 30.0)."""
    return int(x) if isinstance(x, float) and x.is_integer() else x


def _prune(entry: dict) -> dict:
    """The stored form of one row (index.json documents it):
    n business count, b group bounds, r average revenue ($ thousands, whole
    industry then the four size groups), q revenue quality grade, i expense
    items in index["items"] order, each [whole, g1, g2, g3, g4, grade,
    % reporting]. null is a suppressed cell. A row whose count, revenue and
    item values are all suppressed is stored as {} so the page can say it was
    suppressed, not missing; ISED still lists grades and the share reporting
    for such rows, which are dropped (methodology, "Expense benchmarks")."""
    out = {}
    if "n" in entry:
        out["n"] = entry["n"]
        out["b"] = [_num(x) for x in entry["bounds"]]
        out["r"] = [_num(x) for x in entry["rev"]]
        out["q"] = entry["q"]
    if "items" in entry:
        out["i"] = [[_num(x) for x in entry["items"][k]] for k, _ in ITEMS]
    numbers = [out.get("n"), *out.get("r", []), *(v for row in out.get("i", []) for v in row[:5])]
    if all(x is None for x in numbers):
        return {}
    return out


def unpack(e: dict, items: list[str] | None = None) -> dict:
    """The readable form of a stored row (for checks and tests). `items` is
    the stored index's item order, which the page uses; the default is the
    current ITEMS order."""
    if not e:
        return {}
    keys = items or [k for k, _ in ITEMS]
    out = {"n": e.get("n"), "bounds": e.get("b"), "rev": e.get("r"), "q": e.get("q")}
    if "i" in e:
        if len(e["i"]) != len(keys):
            raise ValueError(f"row has {len(e['i'])} items, index lists {len(keys)}")
        out["items"] = dict(zip(keys, e["i"]))
    return out


# ---------- Checks ----------

# Tolerances in percentage points for identities on published, rounded
# percentages (one decimal each), set from the 2016-2024 files.
TOLERANCE = {"cos": 0.6, "opex": 1.2, "total": 0.3, "profit": 0.3}
_COS = ("wages", "purchases", "open_inv")
_OPEX = ("labour", "amort", "repairs", "utilities", "rent", "interest", "fees", "advertising", "delivery",
         "insurance", "other")


def _sum(items: dict, keys, col: int) -> float | None:
    vals = [items[k][col] for k in keys]
    return None if any(v is None for v in vals) else sum(vals)


def identity_gaps(items: dict, col: int = 0) -> dict[str, float]:
    """For one column (0 whole industry, 1-4 size groups): how far each
    identity misses, for the identities whose parts are all published."""
    gaps = {}
    cos = _sum(items, _COS, col)
    close = items["close_inv"][col]
    if cos is not None and close is not None and items["cos"][col] is not None:
        gaps["cos"] = abs(cos - close - items["cos"][col])
    opex = _sum(items, _OPEX, col)
    if opex is not None and items["opex"][col] is not None:
        gaps["opex"] = abs(opex - items["opex"][col])
    parts = [items["cos"][col], items["opex"][col], items["total"][col]]
    if None not in parts:
        gaps["total"] = abs(parts[0] + parts[1] - parts[2])
    if items["total"][col] is not None and items["profit"][col] is not None:
        gaps["profit"] = abs(items["total"][col] + items["profit"][col] - 100)
    return gaps


def evidence_date(url: str) -> str | None:
    """The capture date of an Internet Archive URL (web/20251219.../...)."""
    m = re.search(r"/web/(\d{4})(\d{2})(\d{2})", url)
    return f"{m[1]}-{m[2]}-{m[3]}" if m else None


def outside_ranges(e: dict) -> list[int]:
    """Size groups (0-3) whose published average revenue is outside the
    group's published range. ISED's bounds and averages are each rounded to
    $1,000 and come from its own files; the page notes these rather than
    the pipeline refusing them (methodology, "Expense benchmarks")."""
    b, r = e.get("bounds") or [], e.get("rev") or []
    out = []
    for g in range(4):
        if len(b) == 5 and len(r) == 5 and None not in (b[g], b[g + 1], r[g + 1]):
            if not b[g] <= r[g + 1] <= b[g + 1]:
                out.append(g)
    return out


def problems(payload: dict, industries=INDUSTRIES, years=YEARS) -> list[str]:
    out = []
    index, data = payload["index"], payload["industries"]
    order = index.get("items")
    if order != [k for k, _ in ITEMS]:
        out.append(f"benchmarks: index item order {order} is not the parsed order")
    for ind in industries:
        slug = ind["slug"]
        for year in years:
            canada = unpack((data.get(slug) or {}).get(str(year), {}).get("00", {}).get("3") or {})
            if not canada or canada.get("n") is None:
                out.append(f"benchmarks {slug} {year}: no Canada row for all businesses")
    for slug, by_year in data.items():
        for year, by_geo in by_year.items():
            for geo, by_status in by_geo.items():
                for status, stored in by_status.items():
                    e = unpack(stored, order)
                    if not e:
                        continue
                    where = f"benchmarks {slug} {year} {geo}/{status}"
                    b = [x for x in e.get("bounds") or [] if x is not None]
                    if b != sorted(b):
                        out.append(f"{where}: group bounds out of order {e['bounds']}")
                    if b and (b[0] < RANGE[0] or b[-1] > RANGE[1]):
                        out.append(f"{where}: bounds {b} outside {RANGE}")
                    if e.get("n") is not None and e["n"] <= 0:
                        out.append(f"{where}: business count {e['n']}")
                    items = e.get("items")
                    if items is None:
                        continue
                    if e.get("n") is None and any(v[0] is not None for v in items.values()):
                        out.append(f"{where}: expense values published but the business count is suppressed")
                    for item, vals in items.items():
                        share = vals[6]
                        if share is not None and not 0 <= share <= 100:
                            out.append(f"{where}: {item} reported by {share}% of businesses")
                    for col in range(5):
                        for name, gap in identity_gaps(items, col).items():
                            if gap > TOLERANCE[name]:
                                out.append(f"{where} column {col}: {name} identity off by {gap:.2f} points")
    years_index = index.get("years") or {}
    for y, meta in years_index.items():
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", meta.get("available") or ""):
            out.append(f"benchmarks {y}: no availability date")
        elif meta["available"] <= f"{y}-12-31":
            out.append(f"benchmarks {y}: available {meta['available']} before the year ended")
        else:
            seen = evidence_date(meta.get("evidence") or "")
            if seen is None:
                out.append(f"benchmarks {y}: no archived evidence for the release date")
            elif meta["available"] < seen:
                out.append(f"benchmarks {y}: available {meta['available']} before the archived evidence ({seen})")
    return out


# ---------- Version support ----------

def flatten(payload: dict) -> dict[str, object]:
    """Every stored figure by a stable key, for diff and preservation:
    <slug>/<year>/<geo>/<status>/<field>[/<item>]."""
    out = {}
    order = (payload.get("index") or {}).get("items")
    out["items/order"] = order
    for slug, by_year in (payload.get("industries") or {}).items():
        for year, by_geo in by_year.items():
            for geo, by_status in by_geo.items():
                for status, stored in by_status.items():
                    base = f"{slug}/{year}/{geo}/{status}"
                    e = unpack(stored, order)
                    if not e:
                        out[base] = "suppressed"
                        continue
                    for field in ("n", "bounds", "rev", "q"):
                        out[f"{base}/{field}"] = e[field]
                    for item, vals in (e.get("items") or {}).items():
                        out[f"{base}/items/{item}"] = vals
    for ind in (payload.get("index") or {}).get("industries") or []:
        for year, code in ind["codes"].items():
            out[f"naics/{ind['slug']}/{year}"] = code
    return out
