"""Statistics Canada Web Data Service (WDS): yields, construction prices, rents, permits.

Each series is named by its table (product id) and coordinate. The coordinate
lists one member id per dimension; WDS pads it to ten places with zeros. The
pipeline asks WDS for the vector id of each coordinate, then reads every
vector's data points from one start date.

Dating rules (see docs/methodology.md):
- 10-10-0122 financial market statistics are last-Wednesday values. Each month
  is stored on its last Wednesday.
- 18-10-0289 building construction price indexes are quarterly. WDS dates a
  quarter to its first day; the site stores the quarter end.
- 34-10-0127 and 34-10-0133 CMHC rental series come from the October Rental
  Market Survey. WDS dates them to January 1 of the year; the site stores
  October 31 of that year.
- 34-10-0292 building permits are monthly, stored on the month end, in dollars.

Availability (see docs/methodology.md): each point also gets the date it is
deemed published. WDS gives a releaseTime per point, but it is the latest
release, revisions included: every 2018-2024 permit point now reads June 2025.
So for tables that are revised the pipeline takes the earlier of releaseTime
and a deliberately late estimate of first release (LAG_DAYS after the stored
date, well past the usual lag). The CMHC tables are not revised (one
release per survey year), so their releaseTime is used as is. A refresh
fails if the newest point of a series, whose releaseTime is its first
release, came out later than the estimate allows.
"""

from __future__ import annotations

import calendar
import hashlib
import json
import urllib.parse
from datetime import date, timedelta

from ed import config, http

BASE = "https://www150.statcan.gc.ca/t1/wds/rest/"

FIN = 10100122
BCPI = 18100289
VACANCY = 34100127
RENT = 34100133
PERMITS = 34100292

TABLES = {
    FIN: "Financial market statistics, last Wednesday unless otherwise stated, Bank of Canada (table 10-10-0122-01)",
    BCPI: "Building construction price indexes, by type of building and division (table 18-10-0289-01)",
    VACANCY: ("Canada Mortgage and Housing Corporation, vacancy rates, apartment structures of six units "
              "and over, privately initiated in census metropolitan areas (table 34-10-0127-01)"),
    RENT: ("Canada Mortgage and Housing Corporation, average rents for areas with a population of "
           "10,000 and over (table 34-10-0133-01)"),
    PERMITS: "Building permits, by type of structure and type of work (table 34-10-0292-01)",
}

# Source keys used in the published files and the manifest.
SOURCE_OF = {FIN: "fin", BCPI: "bcpi", VACANCY: "cmhc", RENT: "cmhc", PERMITS: "permits"}

# file stem -> key -> (table, coordinate, label, unit, frequency)
SPECS: dict[str, dict[str, tuple]] = {
    "rates": {
        "tbill_3m": (FIN, "1.56", "3-month Treasury bill", "percent", "monthly"),
        "goc_2y": (FIN, "1.17", "2-year Government of Canada benchmark bond yield", "percent", "monthly"),
        "goc_3y": (FIN, "1.18", "3-year Government of Canada benchmark bond yield", "percent", "monthly"),
        "goc_5y": (FIN, "1.19", "5-year Government of Canada benchmark bond yield", "percent", "monthly"),
        "goc_7y": (FIN, "1.20", "7-year Government of Canada benchmark bond yield", "percent", "monthly"),
        "goc_10y": (FIN, "1.21", "10-year Government of Canada benchmark bond yield", "percent", "monthly"),
        "goc_long": (FIN, "1.22", "Long-term Government of Canada benchmark bond yield", "percent", "monthly"),
    },
    "bcpi": {
        f"{geo}_{key}": (BCPI, f"{gid}.{tid}.1", f"{geo_label}, {label}", "index", "quarterly")
        for geo, gid, geo_label in (("wpg", 16, "Winnipeg"), ("cma15", 1, "15-CMA composite"))
        for key, tid, label in (
            ("nonres", 7, "non-residential buildings"),
            ("highrise", 3, "high-rise apartment building"),
            ("lowrise", 4, "low-rise apartment building"),
            ("office", 9, "office building"),
            ("shopping", 11, "shopping centre"),
            ("warehouse", 10, "warehouse"),
            ("factory", 13, "factory"),
            ("school", 16, "school"),
        )
    },
    "rental": {
        "wpg_vacancy": (VACANCY, "28", "Winnipeg CMA apartment vacancy rate (six units and over)", "percent", "annual"),
        "wpg_rent_2br": (RENT, "134.4.3", "Winnipeg average two-bedroom rent (apartments, six units and over)", "dollars", "annual"),
        "brandon_rent_2br": (RENT, "130.4.3", "Brandon average two-bedroom rent (apartments, six units and over)", "dollars", "annual"),
    },
    "permits": {
        f"wpg_{key}": (PERMITS, f"48.{tid}.1.1.1", f"Winnipeg CMA building permits, {label}", "dollars", "monthly")
        for key, tid, label in (
            ("total", 1, "residential and non-residential"),
            ("res", 4, "residential"),
            ("nonres", 33, "non-residential"),
            ("commercial", 49, "commercial"),
            ("industrial", 36, "industrial"),
            ("institutional", 73, "institutional and governmental"),
        )
    },
}

# WDS scalar factor code to multiplier (3 is thousands). Any other code fails.
SCALAR = {0: 1, 3: 1_000, 6: 1_000_000}
NO_VALUE = -99999  # 10-10-0122: "no transactions"

# table -> (scalar factor code, unit of measure code) each series must carry.
# UOM 239 percent, 451 index, 257 rate (percent), 81 dollars.
EXPECT = {FIN: (0, 239), BCPI: (0, 451), VACANCY: (0, 257), RENT: (0, 81), PERMITS: (3, 81)}

# Days after the stored reference date by which a first release is assumed to
# have happened, set well past the usual lag (yields about 2 days, BCPI about
# 30, permits about 40). None: use releaseTime alone (tables never revised;
# CMHC loads have taken 28 to 219 days).
LAG_DAYS: dict[int, int | None] = {FIN: 45, BCPI: 75, PERMITS: 75, VACANCY: None, RENT: None}


def pad(coordinate: str) -> str:
    parts = coordinate.split(".")
    return ".".join(parts + ["0"] * (10 - len(parts)))


def last_wednesday(year: int, month: int) -> str:
    last = calendar.monthrange(year, month)[1]
    day = last - (date(year, month, last).weekday() - 2) % 7
    return f"{year:04d}-{month:02d}-{day:02d}"


def store_date(table: int, ref: str) -> str:
    """The date a WDS reference period is stored on (see the module notes)."""
    y, m = int(ref[:4]), int(ref[5:7])
    if table == FIN:
        return last_wednesday(y, m)
    if table == BCPI:
        end = m + 2
        return f"{y:04d}-{end:02d}-{calendar.monthrange(y, end)[1]:02d}"
    if table in (VACANCY, RENT):
        return f"{y:04d}-10-31"
    return f"{y:04d}-{m:02d}-{calendar.monthrange(y, m)[1]:02d}"


def _post(method: str, body: list, tag: str) -> list:
    raw = http.fetch(BASE + method, cache_key=f"statcan/{tag}-{date.today().isoformat()}.json",
                     max_age_days=1, data=json.dumps(body).encode(),
                     headers={"Content-Type": "application/json"})
    return json.loads(raw)


def vector_ids(specs: dict[str, tuple]) -> dict[str, tuple[int, int]]:
    """key -> (vector id, scalar factor code). Raises if a series does not
    carry the scalar factor and unit its table is expected to have."""
    keys = list(specs)
    body = [{"productId": specs[k][0], "coordinate": pad(specs[k][1])} for k in keys]
    tag = "series-info-" + hashlib.sha1(json.dumps(body, sort_keys=True).encode()).hexdigest()[:12]
    answer = _post("getSeriesInfoFromCubePidCoord", body, tag)
    # WDS does not answer in request order, so match on table and coordinate.
    found = {}
    for item in answer:
        if item.get("status") == "SUCCESS":
            obj = item["object"]
            found[(int(obj["productId"]), obj["coordinate"])] = (
                int(obj["vectorId"]), obj.get("scalarFactorCode"), obj.get("memberUomCode"))
    out = {}
    for key, req in zip(keys, body):
        hit = found.get((req["productId"], req["coordinate"]))
        if hit is None:
            raise ValueError(f"StatCan has no series for {key} {req}")
        vec, scalar, uom = hit
        want = EXPECT[req["productId"]]
        if (scalar, uom) != want:
            raise ValueError(f"StatCan series {key} (v{vec}) has scalar factor {scalar} and unit "
                             f"{uom}; expected {want[0]} and {want[1]}")
        out[key] = (vec, scalar)
    return out


def available(table: int, stored: str, release_time: str | None) -> str:
    """Date a point is deemed published: the earlier of the late estimate and
    the latest releaseTime (both on or after the true first release)."""
    lag = LAG_DAYS[table]
    if lag is None:
        if not release_time:
            raise ValueError(f"StatCan point {stored} in table {table} has no releaseTime")
        return release_time[:10]
    estimate = (date.fromisoformat(stored) + timedelta(days=lag)).isoformat()
    if release_time:
        return min(estimate, release_time[:10])
    return estimate


def check_newest_lag(table: int, key: str, points: list[dict]) -> None:
    """The newest point's releaseTime is its first release. If that came later
    than LAG_DAYS allows, the estimate is too short and could show history early."""
    lag = LAG_DAYS[table]
    dated = [p for p in points if p.get("releaseTime") and p.get("value") is not None]
    if lag is None or not dated:
        return
    newest = max(dated, key=lambda p: p["refPer"])
    stored = date.fromisoformat(store_date(table, newest["refPer"]))
    took = (date.fromisoformat(newest["releaseTime"][:10]) - stored).days
    if took > lag:
        raise ValueError(f"{key}: {newest['refPer']} was first released {took} days after "
                         f"{stored}, past the {lag}-day estimate; raise LAG_DAYS for table {table}")


def parse_points(table: int, points: list[dict], scalar: int) -> dict[str, tuple[float | None, str]]:
    """stored date -> (value, available date)."""
    if scalar not in SCALAR:
        raise ValueError(f"unknown StatCan scalar factor code {scalar} for table {table}")
    factor = SCALAR[scalar]
    out: dict[str, tuple[float | None, str]] = {}
    for p in points:
        code = p.get("scalarFactorCode", scalar)
        if code != scalar:
            raise ValueError(f"StatCan point {p.get('refPer')} in table {table} has scalar factor "
                             f"{code}, series has {scalar}")
        value = p.get("value")
        if value is None or value == NO_VALUE:
            num = None
        else:
            num = float(value) * factor
        stored = store_date(table, p["refPer"])
        out[stored] = (num, available(table, stored, p.get("releaseTime")))
    return out


def fetch_stem(stem: str) -> dict[str, dict]:
    specs = SPECS[stem]
    ids = vector_ids(specs)
    start = config.ANNUAL_START if stem == "rental" else config.SERIES_START
    end = date.today().isoformat()
    quoted = ",".join(f'"{v}"' for v, _ in ids.values())
    url = (BASE + "getDataFromVectorByReferencePeriodRange?vectorIds="
           + urllib.parse.quote(quoted, safe=",") + f"&startRefPeriod={start}&endReferencePeriod={end}")
    digest = hashlib.sha1(quoted.encode()).hexdigest()[:12]
    raw = http.fetch(url, cache_key=f"statcan/data-{stem}-{digest}-{start}-{end}.json", max_age_days=1)
    by_vector = {int(item["object"]["vectorId"]): item["object"]["vectorDataPoint"]
                 for item in json.loads(raw) if item.get("status") == "SUCCESS"}
    out = {}
    for key, (table, coord, label, unit, freq) in specs.items():
        vec, scalar = ids[key]
        if vec not in by_vector:
            raise ValueError(f"StatCan returned no data for {key} (v{vec})")
        check_newest_lag(table, key, by_vector[vec])
        by_date = parse_points(table, by_vector[vec], scalar)
        dates = sorted(by_date)
        out[key] = {"label": label, "unit": unit, "frequency": freq, "source": SOURCE_OF[table],
                    "vector": f"v{vec}", "dates": dates,
                    "values": [by_date[d][0] for d in dates],
                    "available": [by_date[d][1] for d in dates]}
        if SOURCE_OF[table] == "cmhc" and dates:
            # CMHC asks for its notice on every reproduction of its data
            # (decision 0011), so it travels with the series.
            from ed.sources import cmhc_data_notice
            out[key]["notice"] = cmhc_data_notice(dates[0], dates[-1])
    return out
