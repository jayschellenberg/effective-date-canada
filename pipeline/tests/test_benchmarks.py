"""ISED Financial Performance Data benchmarks (decision 0015)."""

import csv
import io
import json

import pytest

from ed import benchmarks as b
from ed import version

TAIL = ["Quality Indicator", "Bottom Quartile {n}", "Lower Middle {n}", "Upper Middle {n}", "Top Quartile {n}",
        "% of Businesses Reporting"]
YEAR = 2024
BOWL = {"slug": "bowling", "label": "Bowling centres", "codes": {2016: "713950"}, "url": "u", "note": "n"}
GAS = {"slug": "gas-stations", "label": "Gas stations", "codes": {2016: "447110", 2022: "457110"},
       "url": "u", "note": "n"}

# A bowling centre: whole-industry column, then the four size groups.
ITEMS = {
    "cos": [22.7, 44.8, 15.1, 11.6, 26.3], "wages": [7.2, 22.3, 0.0, 0.5, 9.4],
    "purchases": [15.6, 22.5, 15.1, 11.1, 16.8], "open_inv": [0.1, 0.8, 1.5, 0.0, 0.0],
    "close_inv": [0.1, 0.9, 1.5, 0.0, 0.0], "opex": [68.4, 46.8, 74.1, 81.3, 64.5],
    "labour": [26.0, 9.5, 27.4, 29.6, 25.2], "amort": [6.0, 4.0, 5.4, 5.1, 6.4],
    "repairs": [6.2, 3.2, 3.9, 12.7, 4.4], "utilities": [3.2, 6.5, 9.5, 3.9, 2.5],
    "rent": [8.9, 1.0, 3.5, 14.1, 7.9], "interest": [2.6, 2.1, 4.5, 3.5, 2.1],
    "fees": [1.3, 2.7, 0.8, 2.5, 1.0], "advertising": [1.2, 0.9, 0.7, 1.0, 1.3],
    "delivery": [0.2, 0.0, 0.1, 0.0, 0.2], "insurance": [2.0, 5.6, 6.0, 2.0, 1.6],
    "other": [11.6, 11.3, 11.8, 6.9, 11.9], "total": [91.1, 91.6, 89.2, 92.9, 90.8],
    "profit": [8.9, 8.4, 10.8, 7.1, 9.2],
}


@pytest.fixture(autouse=True)
def small_files(monkeypatch):
    monkeypatch.setattr(b, "MIN_ROWS", 1)


def _csv(rows):
    out = io.StringIO()
    csv.writer(out).writerows(rows)
    return out.getvalue()


def expense_file(rows, year=YEAR):
    header = ["Incorporation Status\nStatut", "Naics code", "Province/Canada"]
    for _, name in b.ITEMS:
        header += [name + "\n(français)"] + [t.format(n=name) for t in TAIL]
    header.append("Year")
    body = []
    for status, code, geo, items in rows:
        row = [status, code, geo]
        for key, _ in b.ITEMS:
            vals = items[key]
            row += [vals[0], "B", *vals[1:5], 81.0]
        row.append(year)
        body.append(row)
    return _csv([header, *body])


def revenue_file(rows, year=YEAR):
    header = b.REVENUE_COLUMNS + ["Whole industry Sales of goods and services", "Quality Indicator",
                                  "Bottom quartile Sales", "Lower middle Sales", "Upper middle Sales",
                                  "Top quartile Sales", "Whole industry All other revenue", "Quality Indicator",
                                  "Bottom quartile Other", "Lower middle Other", "Upper middle Other",
                                  "Top quartile Other", "Percent sales", "Percent other", "year"]
    body = []
    for status, code, geo, n in rows:
        rev = [9999.9] * 5 if n == 9999 else [744.5, 44.6, 151.6, 654.4, 2127.4]
        row = [status, code, geo, n, 30, 5000, 30, 49, 49, 248, 248, 981, 981, 5000,
               rev[0], "B", *rev[1:]] + [0] * 14 + [year]
        body.append(row)
    return _csv([header, *body])


def test_parse_expenses_reads_items_and_sentinels():
    items = {k: list(v) for k, v in ITEMS.items()}
    items["rent"][1] = 9999.9  # suppressed size-group cell
    text = expense_file([("3", "713950", "46", items), ("3", "999999", "46", ITEMS)])
    out = b.parse_expenses(text, YEAR, {"713950": "bowling"})
    assert list(out) == [("bowling", "46", "3")]
    rent = out[("bowling", "46", "3")]["rent"]
    assert rent == [8.9, None, 3.5, 14.1, 7.9, "B", 81.0]


def test_parse_expenses_rejects_a_moved_column():
    text = expense_file([("3", "713950", "46", ITEMS)]).replace("Lower Middle Rent", "Rent lower")
    with pytest.raises(b.LayoutError, match="after 'Rent'"):
        b.parse_expenses(text, YEAR, {"713950": "bowling"})


def test_parse_rejects_a_row_for_another_year():
    with pytest.raises(b.LayoutError, match="expected 2024"):
        b.parse_expenses(expense_file([("3", "713950", "46", ITEMS)], year=2023), YEAR, {"713950": "bowling"})


def test_parse_rejects_a_truncated_file(monkeypatch):
    monkeypatch.setattr(b, "MIN_ROWS", 5)
    with pytest.raises(b.LayoutError, match="only 1 rows"):
        b.parse_revenue(revenue_file([("3", "713950", "46", 21)]), YEAR, {"713950": "bowling"})


def test_parse_revenue_reads_count_bounds_and_revenue():
    text = revenue_file([("3", "713950", "46", 21), ("1", "713950", "46", 9999)])
    out = b.parse_revenue(text, YEAR, {"713950": "bowling"})
    assert out[("bowling", "46", "3")] == {"n": 21, "bounds": [30, 49, 248, 981, 5000],
                                           "rev": [744.5, 44.6, 151.6, 654.4, 2127.4], "q": "B"}
    assert out[("bowling", "46", "1")]["n"] is None


def test_codes_follow_the_naics_change():
    assert b.codes_for(2021, [GAS]) == {"447110": "gas-stations"}
    assert b.codes_for(2022, [GAS]) == {"457110": "gas-stations"}


def _payload(items=ITEMS, years=None):
    years = years or {YEAR: dict(b.YEARS[YEAR])}
    files = {}
    for y in years:
        files[f"fpd/{y}_rev_30k_5m.csv"] = revenue_file(
            [("3", "713950", "00", 439), ("3", "713950", "46", 21), ("2", "713950", "46", 9999)], y)
        files[f"fpd/{y}_pct_30k_5m.csv"] = expense_file(
            [("3", "713950", "00", items), ("3", "713950", "46", items),
             ("2", "713950", "46", {k: [9999.9] * 5 for k in items})], y)
    return b.build(log=lambda *_: None, fetch=lambda url, key: files[key], industries=[BOWL], years=years)


def test_build_stores_rows_compactly_and_marks_suppressed_rows():
    p = _payload()
    mb = p["industries"]["bowling"]["2024"]["46"]
    assert mb["2"] == {}  # every figure suppressed
    row = b.unpack(mb["3"])
    assert row["n"] == 21 and row["items"]["rent"][:5] == [8.9, 1.0, 3.5, 14.1, 7.9]
    assert mb["3"]["b"] == [30, 49, 248, 981, 5000]  # whole numbers stay integers
    assert p["index"]["items"][10] == "rent"
    assert p["index"]["years"]["2024"]["available"] == "2025-12-19"
    assert b.problems(p, industries=[BOWL], years={YEAR: None}) == []


def test_problems_catch_a_broken_identity():
    items = {k: list(v) for k, v in ITEMS.items()}
    items["opex"][0] = 60.0
    found = b.problems(_payload(items), industries=[BOWL], years={YEAR: None})
    assert any("opex identity" in p for p in found)


def test_problems_catch_a_missing_canada_row():
    p = _payload()
    del p["industries"]["bowling"]["2024"]["00"]
    assert any("no Canada row" in x for x in b.problems(p, industries=[BOWL], years={YEAR: None}))


def test_problems_catch_an_availability_date_inside_the_data_year():
    p = _payload()
    p["index"]["years"]["2024"]["available"] = "2024-06-01"
    assert any("before the year ended" in x for x in b.problems(p, industries=[BOWL], years={YEAR: None}))


def test_every_pinned_year_has_evidence_and_open_data_files():
    for year, meta in b.YEARS.items():
        assert meta["available"] > f"{year}-12-31"
        assert meta["evidence"].startswith("https://web.archive.org/web/")
        for kind in ("revenue", "expenses"):
            assert meta[kind].startswith("https://ised-isde.canada.ca/") and str(year) in meta[kind]
            assert "30k_5m" in meta[kind].lower()


def _version(tmp_path, name, payload):
    folder = tmp_path / name
    (folder / "benchmarks").mkdir(parents=True)
    (folder / "benchmarks" / "index.json").write_text(json.dumps(payload["index"]), encoding="utf-8")
    for slug, rows in payload["industries"].items():
        (folder / "benchmarks" / f"{slug}.json").write_text(json.dumps(rows), encoding="utf-8")
    return folder


def test_preservation_allows_additions_but_not_changes(tmp_path):
    old = _payload()
    new = _payload(years={2023: dict(b.YEARS[2023]), 2024: dict(b.YEARS[2024])})
    assert version.benchmark_preservation_problems(_version(tmp_path, "a", old), _version(tmp_path, "b", new)) == []

    items = {k: list(v) for k, v in ITEMS.items()}
    items["rent"][0] = 9.0
    changed = _payload(items)
    found = version.benchmark_preservation_problems(_version(tmp_path, "c", old), _version(tmp_path, "d", changed))
    assert any("items/rent" in p for p in found)

    moved = _payload()
    moved["index"]["years"]["2024"]["available"] = "2026-01-02"
    found = version.benchmark_preservation_problems(_version(tmp_path, "e", old), _version(tmp_path, "f", moved))
    assert found == ["benchmarks release/2024: 2025-12-19 -> 2026-01-02"]


def test_version_files_include_benchmarks(tmp_path):
    payloads = {"manifest": {"generated": "2026-12-16"}, "rates": {}, "target": {"changes": []}, "slos": {},
                "national": {}, "cities": {}, "benchmarks": _payload()}
    staged = version.stage("2026-12", payloads, tmp_path)
    assert (staged / "benchmarks" / "bowling.json").exists()
    index = json.loads((staged / "benchmarks" / "index.json").read_text(encoding="utf-8"))
    assert index["industries"][0]["slug"] == "bowling"
    bad = {**payloads, "benchmarks": {**_payload(), "industries": {}}}
    with pytest.raises(ValueError, match="do not match"):
        version.stage("2026-12", bad, tmp_path)


# ---------- Review fixes (Codex, December 16, 2026) ----------

def test_parse_rejects_size_group_columns_that_traded_places():
    text = expense_file([("3", "713950", "46", ITEMS)])
    text = text.replace("Bottom Quartile Rent", "@@").replace("Bottom Quartile Insurance", "Bottom Quartile Rent")
    text = text.replace("@@", "Bottom Quartile Insurance")
    with pytest.raises(b.LayoutError, match="expected bottom quartile Rent"):
        b.parse_expenses(text, YEAR, {"713950": "bowling"})


def test_size_group_names_match_the_files_short_and_long_forms():
    assert b._names("cost of sales", "cost of sales (direct expenses)")
    assert b._names("delivery, shipping and warehouse expense", "delivery, shipping and warehouse")
    assert not b._names("insurance", "rent")


def test_parse_rejects_a_row_without_a_year():
    text = expense_file([("3", "713950", "46", ITEMS)], year="")
    with pytest.raises(b.LayoutError, match="has no year"):
        b.parse_expenses(text, YEAR, {"713950": "bowling"})


def test_only_the_pinned_2017_revenue_file_may_leave_years_blank():
    text = revenue_file([("3", "713950", "46", 21)], year="")
    assert b.parse_revenue(text, 2017, {"713950": "bowling"})
    with pytest.raises(b.LayoutError, match="has no year"):
        b.parse_revenue(text, 2018, {"713950": "bowling"})


def test_parse_rejects_a_short_data_row_but_skips_stray_fragments():
    text = expense_file([("3", "713950", "46", ITEMS)])
    assert b.parse_expenses(text + '"",3\n', YEAR, {"713950": "bowling"})
    short = text.rstrip("\r\n").rsplit(",", 1)[0] + "\n"
    with pytest.raises(b.LayoutError, match="columns, expected"):
        b.parse_expenses(short, YEAR, {"713950": "bowling"})


def test_build_rejects_rows_in_only_one_file():
    files = {f"fpd/{YEAR}_rev_30k_5m.csv": revenue_file([("3", "713950", "00", 439), ("3", "713950", "46", 21)]),
             f"fpd/{YEAR}_pct_30k_5m.csv": expense_file([("3", "713950", "00", ITEMS)])}
    with pytest.raises(b.LayoutError, match="only one of the revenue and expense files"):
        b.build(log=lambda *_: None, fetch=lambda url, key: files[key], industries=[BOWL],
                years={YEAR: dict(b.YEARS[YEAR])})


def test_problems_catch_a_reporting_share_over_100():
    p = _payload()
    p["industries"]["bowling"]["2024"]["46"]["3"]["i"][10][6] = 142.9
    assert any("rent reported by 142.9%" in x for x in b.problems(p, industries=[BOWL], years={YEAR: None}))


def test_problems_catch_a_release_date_before_the_archived_evidence():
    p = _payload()
    p["index"]["years"]["2024"]["available"] = "2025-01-01"
    assert any("before the archived evidence (2025-12-19)" in x
               for x in b.problems(p, industries=[BOWL], years={YEAR: None}))


def test_every_pinned_release_date_is_its_evidence_date():
    for meta in b.YEARS.values():
        assert b.evidence_date(meta["evidence"]) == meta["available"]


def test_problems_catch_an_item_order_the_page_would_misread():
    p = _payload()
    order = p["index"]["items"]
    order[10], order[15] = order[15], order[10]
    assert any("item order" in x for x in b.problems(p, industries=[BOWL], years={YEAR: None}))


def test_outside_ranges_finds_a_group_average_beyond_its_bounds():
    row = {"bounds": [30, 129, 387, 900, 5000], "rev": [700, 60, 665.9, 600, 2000]}
    assert b.outside_ranges(row) == [1]


def test_preservation_catches_a_swapped_item_order(tmp_path):
    old = _payload()
    swapped = _payload()
    order = swapped["index"]["items"]
    order[10], order[15] = order[15], order[10]
    found = version.benchmark_preservation_problems(_version(tmp_path, "a", old), _version(tmp_path, "b", swapped))
    assert any("items/rent" in x for x in found)


def test_preservation_catches_a_moved_date_in_the_manifest(tmp_path):
    p = _payload()
    old, new = _version(tmp_path, "a", p), _version(tmp_path, "b", p)
    for folder, date in ((old, "2025-12-19"), (new, "2025-12-01")):
        (folder / "manifest.json").write_text(json.dumps({"benchmarks": {"available": {"2024": date}}}),
                                              encoding="utf-8")
    assert version.benchmark_preservation_problems(old, new) == ["benchmarks shown/2024: 2025-12-19 -> 2025-12-01"]


def test_staging_rejects_manifest_dates_that_differ_from_the_index(tmp_path):
    payloads = {"manifest": {"generated": "2026-12-16", "benchmarks": {"available": {"2024": "2025-12-01"}}},
                "rates": {}, "target": {"changes": []}, "slos": {}, "national": {}, "cities": {},
                "benchmarks": _payload()}
    with pytest.raises(ValueError, match="manifest benchmark release 2024"):
        version.stage("2026-12", payloads, tmp_path)
