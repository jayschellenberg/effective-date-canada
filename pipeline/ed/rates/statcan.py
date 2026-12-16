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
- 18-10-0255 commercial rents services price index is monthly (2019=100),
  stored on the month end. It is released about six to seven months later,
  often two quarters at a time.

Local series (construction, rental, permits, commercial rents) are fetched for
every city in cities.CITIES and for the national comparisons. Each series id
is qualified: "city/<slug>/<group>/<key>" or "national/<group>/<key>".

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
CRSPI = 18100255

TABLES = {
    FIN: "Financial market statistics, last Wednesday unless otherwise stated, Bank of Canada (table 10-10-0122-01)",
    BCPI: "Building construction price indexes, by type of building and division (table 18-10-0289-01)",
    VACANCY: ("Canada Mortgage and Housing Corporation, vacancy rates, apartment structures of six units "
              "and over, privately initiated in census metropolitan areas (table 34-10-0127-01)"),
    RENT: ("Canada Mortgage and Housing Corporation, average rents for areas with a population of "
           "10,000 and over (table 34-10-0133-01)"),
    PERMITS: "Building permits, by type of structure and type of work (table 34-10-0292-01)",
    CRSPI: "Commercial rents services price index, monthly (table 18-10-0255-01)",
}

# Source keys used in the published files and the manifest.
SOURCE_OF = {FIN: "fin", BCPI: "bcpi", VACANCY: "cmhc", RENT: "cmhc", PERMITS: "permits", CRSPI: "crspi"}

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
}

BCPI_TYPES = (
    ("nonres", 7, "non-residential buildings"),
    ("highrise", 3, "high-rise apartment building"),
    ("lowrise", 4, "low-rise apartment building"),
    ("office", 9, "office building"),
    ("shopping", 11, "shopping centre"),
    ("warehouse", 10, "warehouse"),
    ("factory", 13, "factory"),
    ("school", 16, "school"),
)
PERMIT_TYPES = (
    ("total", 1, "residential and non-residential"),
    ("res", 4, "residential"),
    ("nonres", 33, "non-residential"),
    ("commercial", 49, "commercial"),
    ("industrial", 36, "industrial"),
    ("institutional", 73, "institutional and governmental"),
)
CRSPI_NATIONAL = (("all", 1, "all building types"), ("office", 2, "office buildings"),
                  ("retail", 3, "retail buildings"), ("industrial", 4, "industrial buildings and warehouses"))


def local_specs() -> dict[str, dict]:
    """Qualified id -> spec for every local series: table, coord, label, unit,
    frequency, the geography the WDS title must name, and extra fields to
    publish with the series."""
    from ed.cities import CITIES, crspi_geo_label, crspi_match

    out: dict[str, dict] = {}

    def add(qid, table, coord, label, unit, freq, match, **extra):
        out[qid] = {"table": table, "coord": coord, "label": label, "unit": unit,
                    "frequency": freq, "match": match, "extra": extra}

    for key, tid, label in BCPI_TYPES:
        add(f"national/bcpi/{key}", BCPI, f"1.{tid}.1", f"15-CMA composite, {label}", "index",
            "quarterly", "fifteen census metropolitan area composite")
    for key, bid, label in CRSPI_NATIONAL:
        add(f"national/crspi/{key}", CRSPI, f"1.{bid}", f"Canada commercial rents, {label} (2019=100)",
            "index", "monthly", "canada", geo_label="Canada", fallback=False)
    for c in CITIES:
        base = f"city/{c.slug}"
        for key, tid, label in BCPI_TYPES:
            add(f"{base}/bcpi/{key}", BCPI, f"{c.bcpi}.{tid}.1", f"{c.label}, {label}", "index",
                "quarterly", c.match)
        add(f"{base}/rental/vacancy", VACANCY, f"{c.vacancy}",
            f"{c.label} CMA apartment vacancy rate (six units and over)", "percent", "annual", c.match)
        add(f"{base}/rental/rent_2br", RENT, f"{c.rent}.4.3",
            f"{c.label} average two-bedroom rent (apartments, six units and over)", "dollars", "annual",
            c.match)
        for key, tid, label in PERMIT_TYPES:
            add(f"{base}/permits/{key}", PERMITS, f"{c.permits}.{tid}.1.1.1",
                f"{c.label} CMA building permits, {label}", "dollars", "monthly", c.match)
        geo = crspi_geo_label(c)
        add(f"{base}/crspi/all", CRSPI, f"{c.crspi}.1",
            f"{geo} commercial rents, all building types (2019=100)", "index", "monthly",
            crspi_match(c), geo_label=geo, fallback=c.crspi_fallback)
    # Brandon has no construction or vacancy series, so it is not a city of
    # its own; its rent is shown with Winnipeg.
    add("city/winnipeg/rental/brandon_rent_2br", RENT, "130.4.3",
        "Brandon average two-bedroom rent (apartments, six units and over)", "dollars", "annual",
        "brandon, manitoba")
    return out


# WDS scalar factor code to multiplier (3 is thousands). Any other code fails.
SCALAR = {0: 1, 3: 1_000, 6: 1_000_000}
NO_VALUE = -99999  # 10-10-0122: "no transactions"

# table -> (scalar factor code, unit of measure code) each series must carry.
# UOM 239 percent, 451 index (2023=100), 257 rate (percent), 81 dollars,
# 401 index (2019=100).
EXPECT = {FIN: (0, 239), BCPI: (0, 451), VACANCY: (0, 257), RENT: (0, 81), PERMITS: (3, 81),
          CRSPI: (0, 401)}

# Days after the stored reference date by which a first release is assumed to
# have happened, set well past the usual lag (yields about 2 days, BCPI about
# 30, permits about 40, commercial rents 150 to 210 because a quarter is
# released two quarters later). None: use releaseTime alone (tables never
# revised; CMHC loads have taken 28 to 219 days).
LAG_DAYS: dict[int, int | None] = {FIN: 45, BCPI: 75, PERMITS: 75, VACANCY: None, RENT: None,
                                   CRSPI: 240}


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


INFO_CHUNK = 100   # coordinates per getSeriesInfoFromCubePidCoord request
DATA_CHUNK = 40    # vectors per getDataFromVectorByReferencePeriodRange request


def normalise(text: str) -> str:
    """Lower case, no accents, plain hyphens and spaces, for comparing WDS names."""
    import unicodedata
    text = text.replace("\u2013", "-").replace("\u2014", "-").replace("\xa0", " ")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return " ".join(text.lower().split())


def check_geography(key: str, title: str, match: str) -> None:
    """The WDS series title starts with the geography; it must be `match`
    (allowing a longer qualified name such as "..., Ontario/Quebec")."""
    geo = normalise(title.split(";")[0])
    if not (geo == match or geo.startswith(match + ",")):
        raise ValueError(f"StatCan series {key} is for '{title.split(';')[0]}', expected '{match}'")


def _info(requests: list[dict]) -> dict[tuple[int, str], dict]:
    """(table, padded coordinate) -> series info object, in chunks."""
    found = {}
    for i in range(0, len(requests), INFO_CHUNK):
        body = requests[i:i + INFO_CHUNK]
        tag = "series-info-" + hashlib.sha1(json.dumps(body, sort_keys=True).encode()).hexdigest()[:12]
        # WDS does not answer in request order, so match on table and coordinate.
        for item in _post("getSeriesInfoFromCubePidCoord", body, tag):
            if item.get("status") == "SUCCESS":
                obj = item["object"]
                found[(int(obj["productId"]), obj["coordinate"])] = obj
    return found


def vector_ids(specs: dict) -> dict[str, tuple[int, int]]:
    """key -> (vector id, scalar factor code). Specs are (table, coordinate,
    ...) tuples or local_specs() dicts. Raises if a series is missing, does not
    carry the scalar factor and unit its table is expected to have, or (for
    dict specs) names another geography."""
    def parts(spec):
        if isinstance(spec, dict):
            return spec["table"], spec["coord"], spec.get("match")
        return spec[0], spec[1], None

    keys = list(specs)
    body = [{"productId": parts(specs[k])[0], "coordinate": pad(parts(specs[k])[1])} for k in keys]
    found = _info(body)
    out = {}
    for key, req in zip(keys, body):
        obj = found.get((req["productId"], req["coordinate"]))
        if obj is None:
            raise ValueError(f"StatCan has no series for {key} {req}")
        vec, scalar, uom = int(obj["vectorId"]), obj.get("scalarFactorCode"), obj.get("memberUomCode")
        want = EXPECT[req["productId"]]
        if (scalar, uom) != want:
            raise ValueError(f"StatCan series {key} (v{vec}) has scalar factor {scalar} and unit "
                             f"{uom}; expected {want[0]} and {want[1]}")
        match = parts(specs[key])[2]
        if match is not None:
            check_geography(key, obj.get("SeriesTitleEn") or "", match)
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


# Tables whose release adds several new periods at once (commercial rents come
# two quarters at a time). Every point of their newest release is checked.
# Other tables revise earlier periods in each release, so only their newest
# point is first-release dated.
RELEASE_WIDE = {CRSPI}


def check_newest_lag(table: int, key: str, points: list[dict]) -> None:
    """The newest point's releaseTime is its first release. If that came later
    than LAG_DAYS allows, the estimate is too short and could show history
    early. For RELEASE_WIDE tables every point in the newest release is
    checked, since the oldest month in a release waits longest."""
    lag = LAG_DAYS[table]
    dated = [p for p in points if p.get("releaseTime") and p.get("value") is not None]
    if lag is None or not dated:
        return
    newest = max(dated, key=lambda p: p["refPer"])
    newest_release = newest["releaseTime"][:10]
    if table in RELEASE_WIDE:
        check = [p for p in dated if p["releaseTime"][:10] == newest_release]
    else:
        check = [newest]
    for p in check:
        stored = date.fromisoformat(store_date(table, p["refPer"]))
        took = (date.fromisoformat(p["releaseTime"][:10]) - stored).days
        if took > lag:
            raise ValueError(f"{key}: {p['refPer']} was first released {took} days after "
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


# Data are requested from here so each series' first point in the source
# table is known (published as "first"); the published points start at
# config.SERIES_START (ANNUAL_START for the annual CMHC series).
HISTORY_START = "1950-01-01"


def _points(vectors: list[int], start: str, tag: str) -> dict[int, list[dict]]:
    """vector id -> data points from start to today, in chunks."""
    end = date.today().isoformat()
    out: dict[int, list[dict]] = {}
    for i in range(0, len(vectors), DATA_CHUNK):
        chunk = vectors[i:i + DATA_CHUNK]
        quoted = ",".join(f'"{v}"' for v in chunk)
        url = (BASE + "getDataFromVectorByReferencePeriodRange?vectorIds="
               + urllib.parse.quote(quoted, safe=",") + f"&startRefPeriod={start}&endReferencePeriod={end}")
        digest = hashlib.sha1(quoted.encode()).hexdigest()[:12]
        raw = http.fetch(url, cache_key=f"statcan/data-{tag}-{digest}-{start}-{end}.json", max_age_days=1)
        for item in json.loads(raw):
            if item.get("status") == "SUCCESS":
                out[int(item["object"]["vectorId"])] = item["object"]["vectorDataPoint"]
    return out


def _series(key: str, table: int, label: str, unit: str, freq: str, vec: int, scalar: int,
            points: list[dict], start: str) -> dict:
    check_newest_lag(table, key, points)
    by_date = parse_points(table, points, scalar)
    valued = sorted(d for d, (v, _) in by_date.items() if v is not None)
    dates = sorted(d for d in by_date if d >= start)
    out = {"label": label, "unit": unit, "frequency": freq, "source": SOURCE_OF[table],
           "vector": f"v{vec}", "first": valued[0] if valued else None, "dates": dates,
           "values": [by_date[d][0] for d in dates],
           "available": [by_date[d][1] for d in dates]}
    if SOURCE_OF[table] == "cmhc" and dates:
        # CMHC asks for its notice on every reproduction of its data
        # (decision 0011), so it travels with the series.
        from ed.sources import cmhc_data_notice
        out["notice"] = cmhc_data_notice(dates[0], dates[-1])
    return out


def fetch_stem(stem: str) -> dict[str, dict]:
    """The national series in SPECS (table 10-10-0122, withheld; decision 0009)."""
    specs = SPECS[stem]
    ids = vector_ids(specs)
    by_vector = _points([v for v, _ in ids.values()], config.SERIES_START, stem)
    out = {}
    for key, (table, coord, label, unit, freq) in specs.items():
        vec, scalar = ids[key]
        if vec not in by_vector:
            raise ValueError(f"StatCan returned no data for {key} (v{vec})")
        out[key] = _series(key, table, label, unit, freq, vec, scalar, by_vector[vec], config.SERIES_START)
        out[key].pop("first")
    return out


def fetch_local() -> dict:
    """Every local series, as {"national": {group: {key: series}},
    "cities": {slug: {group: {key: series}}}}."""
    specs = local_specs()
    ids = vector_ids(specs)
    by_vector = _points(sorted({v for v, _ in ids.values()}), HISTORY_START, "local")
    national: dict[str, dict] = {}
    cities: dict[str, dict] = {}
    for qid, spec in specs.items():
        vec, scalar = ids[qid]
        if vec not in by_vector:
            raise ValueError(f"StatCan returned no data for {qid} (v{vec})")
        start = config.ANNUAL_START if spec["frequency"] == "annual" else config.SERIES_START
        series = _series(qid, spec["table"], spec["label"], spec["unit"], spec["frequency"], vec, scalar,
                         by_vector[vec], start)
        series.update(spec["extra"])
        parts = qid.split("/")
        if parts[0] == "national":
            national.setdefault(parts[1], {})[parts[2]] = series
        else:
            cities.setdefault(parts[1], {}).setdefault(parts[2], {})[parts[3]] = series
    return {"national": national, "cities": cities}
