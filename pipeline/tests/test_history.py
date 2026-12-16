"""History to 2010 (decision 0014): permit tables joined by period, first
release floors, permit sums and the rebuild preservation check."""

import pytest

from ed import validate, version
from ed.rates import statcan
from ed.rates.statcan import PERMITS, PERMITS_2011, PERMITS_OLD


def _rows(pairs):
    return {d: (v, f"{d[:4]}-12-31") for d, v in pairs}


def _current(pairs):
    return {"label": "x", "unit": "dollars", "frequency": "monthly", "source": "permits",
            "vector": "v3", "first": "2018-01-31", "dates": [d for d, _ in pairs],
            "values": [v for _, v in pairs], "available": [f"{d[:4]}-12-31" for d, _ in pairs],
            "_vectors": ["v1", "v2", "v3"]}


def _chain(old, mid, cur):
    return statcan.chain_permits("q", _current(cur), {PERMITS_OLD: _rows(old), PERMITS_2011: _rows(mid)})


def test_each_month_comes_from_its_owning_table():
    joined, problems = _chain(
        [("2010-12-31", 10.0), ("2011-01-31", 20.0), ("2016-12-31", 30.0), ("2017-06-30", 1.0)],
        [("2011-01-31", 20.0), ("2016-12-31", 30.0), ("2017-06-30", 2.0), ("2018-01-31", 40.0)],
        [("2018-01-31", 40.0), ("2026-01-31", 50.0)])
    assert problems == []
    got = dict(zip(joined["dates"], joined["values"]))
    # 2017 belongs to 34-10-0066 even though 34-10-0003 differs there.
    assert got == {"2010-12-31": 10.0, "2011-01-31": 20.0, "2016-12-31": 30.0, "2017-06-30": 2.0,
                   "2018-01-31": 40.0, "2026-01-31": 50.0}
    assert [s["table"] for s in joined["segments"]] == ["34-10-0003-01", "34-10-0066-01", "34-10-0292-01"]
    assert joined["segments"][0] == {"table": "34-10-0003-01", "vector": "v1", "from": "2010-12-31",
                                     "to": "2010-12-31"}
    assert "_vectors" not in joined


def test_a_null_in_the_owning_table_stays_null():
    joined, _ = _chain([("2010-11-30", 5.0)], [("2011-01-31", 1.0), ("2011-02-28", None)],
                       [("2018-01-31", 1.0)])
    got = dict(zip(joined["dates"], joined["values"]))
    assert got["2011-02-28"] is None


def test_overlap_disagreement_is_reported():
    _, problems = _chain([("2012-03-31", 100000.0)], [("2012-03-31", 200000.0)], [("2018-01-31", 1.0)])
    assert problems and "2012-03-31" in problems[0]


def test_overlap_allows_rounding_but_not_a_missing_value():
    _, ok = _chain([("2012-03-31", 1_000_000.0)], [("2012-03-31", 1_004_000.0), ("2018-01-31", 1.0)],
                   [("2018-01-31", 1.0)])
    assert ok == []
    _, missing = _chain([("2012-03-31", 5.0)], [("2012-04-30", 5.0), ("2018-01-31", 1.0)],
                        [("2018-01-31", 1.0)])
    assert len(missing) == 2


def test_overlap_between_0066_and_0292_is_checked():
    _, problems = _chain([("2012-03-31", 1.0)], [("2012-03-31", 1.0), ("2018-05-31", 5.0e6)],
                         [("2018-05-31", 9.0e6)])
    assert any("2018-05-31" in p for p in problems)


def test_floor_holds_values_until_first_release():
    rows = {"2017-03-31": (100.0, "2017-05-15"), "2024-06-30": (120.0, "2024-08-15")}
    assert statcan.floor_available(rows, "2018-05-23") == {
        "2017-03-31": (100.0, "2018-05-23"), "2024-06-30": (120.0, "2024-08-15")}


def test_introduced_dates_by_city_and_type():
    specs = statcan.local_specs()
    assert specs["city/toronto/bcpi/office"]["introduced"] is None
    assert specs["city/toronto/bcpi/highrise"]["introduced"] == "2018-05-23"
    assert specs["city/winnipeg/bcpi/office"]["introduced"] == "2018-05-23"
    assert specs["city/victoria/bcpi/office"]["introduced"] == "2024-11-05"
    assert specs["national/bcpi/office"]["introduced"] is None
    assert specs["national/crspi/all"]["introduced"] == "2011-07-07"
    assert specs["national/crspi/office"]["introduced"] == "2020-09-10"
    assert specs["city/winnipeg/crspi/all"]["introduced"] == "2020-09-10"


def test_archive_specs_follow_the_permit_series():
    specs = {"city/winnipeg/permits/total": {}, "city/winnipeg/bcpi/office": {}}
    arch = statcan.archive_specs(specs)
    assert arch == {
        f"archive/{PERMITS_2011}/winnipeg/total": {"table": PERMITS_2011, "coord": "48.1.1.1.1",
                                                   "match": "winnipeg, manitoba"},
        f"archive/{PERMITS_OLD}/winnipeg/total": {"table": PERMITS_OLD, "coord": "39.1",
                                                  "match": "winnipeg, manitoba"}}


def _permits(total, res, nonres, com, ind, inst):
    def s(v):
        return {"dates": ["2012-01-31"], "values": [v], "available": ["2012-03-31"]}
    return {"cities": {"winnipeg": {"permits": {
        "total": s(total), "res": s(res), "nonres": s(nonres), "commercial": s(com),
        "industrial": s(ind), "institutional": s(inst)}}}}


def test_permit_parts_add_up():
    assert validate.permit_problems(_permits(10_000.0, 6_000.0, 4_000.0, 2_000.0, 1_000.0, 1_000.0)) == []
    found = validate.permit_problems(_permits(20_000.0, 6_000.0, 4_000.0, 2_000.0, 1_000.0, 1_000.0))
    assert found == ["city/winnipeg/permits/total 2012-01-31: 20000.0 is not res + nonres (10000.0)"]


def _series(dates, values):
    return {"label": "k", "unit": "%", "frequency": "monthly", "source": "boc",
            "dates": dates, "values": values, "available": dates}


def _payloads(series, changes):
    return {"manifest": {}, "rates": {"k": series}, "target": {"changes": changes}, "slos": {},
            "national": {}, "cities": {}}


def test_rebuild_may_add_history_but_not_change_values(tmp_path):
    base = [{"date": "2016-01-01", "rate": 0.5, "available": "2016-01-01", "baseline": True},
            {"date": "2017-07-12", "rate": 0.75, "available": "2017-07-12"}]
    old = version.write("2026-11", _payloads(_series(["2016-01-31", "2016-02-29"], [1.0, 2.0]), base), tmp_path)
    longer = [{"date": "2008-01-01", "rate": 4.25, "available": "2008-01-01", "baseline": True},
              {"date": "2015-07-15", "rate": 0.5, "available": "2015-07-15"}] + base[1:]
    ok = version.stage("2026-12", _payloads(_series(["2010-01-31", "2016-01-31", "2016-02-29"],
                                                    [9.0, 1.0, 2.0]), longer), tmp_path)
    assert version.preservation_problems(old, ok) == []
    bad = version.stage("2026-10", _payloads(_series(["2016-01-31"], [1.5]), longer[:2]), tmp_path)
    assert version.preservation_problems(old, bad) == [
        "rates/k 2016-01-31: 1.0 -> 1.5", "rates/k 2016-02-29: date removed",
        "target: change 2017-07-12 to 0.75 removed"]


def test_a_valet_series_that_starts_late_records_its_start():
    from ed.rates import boc
    assert boc.series_first({"2009-04-21": 0.25, "2009-04-22": 0.25}, "2008-01-01") == "2009-04-21"
    assert boc.series_first({"2008-01-02": 4.25}, "2008-01-01") is None
