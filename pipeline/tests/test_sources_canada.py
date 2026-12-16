import json
from datetime import date

import pytest

from ed.rates import boc, statcan
from ed import sources
from ed.sources import SOURCES


def test_boc_parse_reads_values_and_blanks():
    raw = json.dumps({"observations": [
        {"d": "2026-12-09", "V39079": {"v": "2.75"}, "AVG.INTWO": {"v": ""}},
        {"d": "2026-12-10", "V39079": {"v": "2.75"}, "AVG.INTWO": {"v": "2.751"}},
    ]}).encode()
    out = boc.parse(raw, {"policy": "V39079", "corra": "AVG.INTWO"})
    assert out["policy"] == {"2026-12-09": 2.75, "2026-12-10": 2.75}
    assert out["corra"] == {"2026-12-09": None, "2026-12-10": 2.751}


def test_target_changes_keep_only_moves():
    policy = {"dates": ["2025-10-29", "2025-10-30", "2025-10-31", "2026-10-29"],
              "values": [2.5, 2.25, 2.25, 2.5]}
    assert boc.target_changes(policy)["changes"] == [
        {"date": "2025-10-29", "rate": 2.5, "available": "2025-10-29", "baseline": True},
        {"date": "2025-10-30", "rate": 2.25, "available": "2025-10-30"},
        {"date": "2026-10-29", "rate": 2.5, "available": "2026-10-29"}]


def test_slos_stored_on_quarter_end_and_available_on_release():
    assert boc.quarter_end("2026-07-01") == "2026-09-30"
    assert boc.slos_available("2026-09-30") == "2026-11-20"
    assert boc.slos_available("2025-12-31") == "2026-02-28"
    assert boc.slos_available("2024-03-31") == "2024-05-31"
    assert boc.slos_available("2019-09-30") == "2019-10-22"
    assert boc.slos_fallback("2026-12-31") == "2027-02-28"


def test_statcan_dating_rules():
    assert statcan.store_date(statcan.FIN, "2026-11-01") == "2026-11-25"  # last Wednesday
    assert statcan.store_date(statcan.FIN, "2024-07-01") == "2024-07-31"  # a Wednesday itself
    assert statcan.store_date(statcan.BCPI, "2026-07-01") == "2026-09-30"
    assert statcan.store_date(statcan.RENT, "2025-01-01") == "2025-10-31"
    assert statcan.store_date(statcan.PERMITS, "2026-02-01") == "2026-02-28"


def test_statcan_points_scale_and_no_value():
    pts = [{"refPer": "2026-09-01", "value": 136243.0, "releaseTime": "2026-12-11T08:30"},
           {"refPer": "2026-10-01", "value": None, "releaseTime": "2026-12-11T08:30"}]
    out = statcan.parse_points(statcan.PERMITS, pts, 3)
    assert out == {"2026-09-30": (136_243_000.0, "2026-12-11"), "2026-10-31": (None, "2026-12-11")}
    fin = statcan.parse_points(statcan.FIN, [{"refPer": "2019-11-01", "value": -99999}], 0)
    assert fin == {"2019-11-27": (None, "2020-01-11")}


def test_statcan_unknown_scalar_fails():
    with pytest.raises(ValueError):
        statcan.parse_points(statcan.PERMITS, [{"refPer": "2026-09-01", "value": 1.0}], 2)
    with pytest.raises(ValueError):
        statcan.parse_points(statcan.PERMITS, [{"refPer": "2026-09-01", "value": 1.0, "scalarFactorCode": 6}], 3)


def test_availability_never_after_release_time_or_estimate():
    # A revision long after first release: the late estimate wins.
    assert statcan.available(statcan.PERMITS, "2018-01-31", "2025-06-25T08:30") == "2018-04-16"
    # A first release sooner than the estimate: the release date wins.
    assert statcan.available(statcan.PERMITS, "2026-10-31", "2026-12-11T08:30") == "2026-12-11"
    assert statcan.available(statcan.FIN, "2026-11-25", "2026-11-27T08:30") == "2026-11-27"
    # CMHC tables are not revised: the release date is used as is, however late.
    assert statcan.available(statcan.VACANCY, "2023-10-31", "2024-06-06T08:30") == "2024-06-06"
    with pytest.raises(ValueError):
        statcan.available(statcan.RENT, "2023-10-31", None)


def test_newest_point_later_than_estimate_fails():
    ok = [{"refPer": "2026-10-01", "value": 1.0, "releaseTime": "2026-12-11T08:30"}]
    statcan.check_newest_lag(statcan.PERMITS, "wpg_total", ok)
    late = [{"refPer": "2026-08-01", "value": 1.0, "releaseTime": "2026-12-11T08:30"}]
    with pytest.raises(ValueError, match="raise LAG_DAYS"):
        statcan.check_newest_lag(statcan.PERMITS, "wpg_total", late)


def test_coordinates_pad_to_ten():
    assert statcan.pad("48.33.1.1.1") == "48.33.1.1.1.0.0.0.0.0"


def test_vector_ids_match_on_coordinate_not_order(monkeypatch):
    pid = statcan.PERMITS
    specs = {"a": (pid, "1.2", "", "", ""), "b": (pid, "1.3", "", "", "")}
    answer = [
        {"status": "SUCCESS", "object": {"productId": str(pid), "coordinate": statcan.pad("1.3"),
                                         "vectorId": 30, "scalarFactorCode": 3, "memberUomCode": 81}},
        {"status": "SUCCESS", "object": {"productId": str(pid), "coordinate": statcan.pad("1.2"),
                                         "vectorId": 20, "scalarFactorCode": 3, "memberUomCode": 81}},
    ]
    monkeypatch.setattr(statcan, "_post", lambda *a, **k: answer)
    assert statcan.vector_ids(specs) == {"a": (20, 3), "b": (30, 3)}


def test_vector_ids_reject_unexpected_units(monkeypatch):
    pid = statcan.PERMITS
    specs = {"a": (pid, "1.2", "", "", "")}
    answer = [{"status": "SUCCESS", "object": {"productId": str(pid), "coordinate": statcan.pad("1.2"),
                                               "vectorId": 20, "scalarFactorCode": 0, "memberUomCode": 81}}]
    monkeypatch.setattr(statcan, "_post", lambda *a, **k: answer)
    with pytest.raises(ValueError, match="scalar factor"):
        statcan.vector_ids(specs)


def test_citations_name_publisher_and_date():
    for key, src in SOURCES.items():
        assert src["citation"].startswith(("Source: ", "Adapted from Statistics Canada",
                                           "Adapted from Canada Mortgage and Housing Corporation",
                                           "Adapted from Innovation, Science and Economic Development Canada")), key
        # Benchmarks are dated by financial year, not a reference date.
        assert ("(<year>)." if key == "ised" else "<Reference date>.") in src["citation"], key
    assert SOURCES["ised"]["citation"].endswith(sources.OGL_NOTE)
    assert sources.ISED_NOTICE in sources.notices({"ised"})
    for key in ("bcpi", "permits", "fin"):
        assert SOURCES[key]["citation"].endswith(sources.STATCAN_NOTE), key
    cmhc = SOURCES["cmhc"]
    assert cmhc["publisher"] == "Adapted from Canada Mortgage and Housing Corporation"
    assert cmhc["citation"].endswith(sources.CMHC_NOTE) and "Statistics Canada of this product" not in cmhc["citation"]
    assert cmhc["note"] == sources.CMHC_NOTE and cmhc["licence"] == sources.CMHC_LICENCE_URL
    assert "34-10-0127-01" in cmhc["series"] and "34-10-0133-01" in cmhc["series"]


def test_notices_follow_the_sources_published():
    assert sources.notices(set()) == []
    assert sources.notices({"bcpi"}) == [sources.STATCAN_NOTE]
    only_cmhc = sources.notices({"cmhc"}, ("2010-10-31", "2025-10-31"))
    assert only_cmhc[0] == sources.CMHC_NOTE and len(only_cmhc) == 2
    assert only_cmhc[1].startswith("Source: Canada Mortgage and Housing Corporation (CMHC), Rental Market Survey, "
                                   "October 2010 to October 2025 surveys")
    assert '"as is" basis with the permission of CMHC' in only_cmhc[1] and sources.CMHC_LICENCE_URL in only_cmhc[1]
    assert not any("Bank of Canada" in n or "Statistics Canada of this product" in n for n in only_cmhc)
    assert [n[:20] for n in sources.notices({"slos"})] == ["Bank of Canada conte"]
    assert sources.notices({"fin"}) == []  # fin's attribution follows its permission (decision 0009)
    mixed = sources.notices({"boc", "bcpi", "cmhc", "permits"}, ("2010-10-31", "2025-10-31"))
    assert len(mixed) == 4 and len(set(mixed)) == 4


def test_cmhc_series_carry_their_data_notice(monkeypatch):
    spec = statcan.local_specs()["city/winnipeg/rental/vacancy"]
    monkeypatch.setattr(statcan, "local_specs", lambda: {"city/winnipeg/rental/vacancy": spec})
    monkeypatch.setattr(statcan, "vector_ids", lambda s: {"city/winnipeg/rental/vacancy": (733354, 0)})
    points = [{"refPer": f"{y}-01-01", "value": 2.0 + y % 3, "scalarFactorCode": 0, "releaseTime": f"{y + 1}-01-15T08:30"}
              for y in (1990, 2016, 2017)]
    monkeypatch.setattr(statcan.http, "fetch", lambda url, **k: json.dumps(
        [{"status": "SUCCESS", "object": {"vectorId": 733354, "vectorDataPoint": points}}]))
    out = statcan.fetch_local()["cities"]["winnipeg"]["rental"]["vacancy"]
    # 1990 is before ANNUAL_START: not published, but recorded as the first point.
    assert out["dates"] == ["2016-10-31", "2017-10-31"] and out["first"] == "1990-10-31"
    assert out["notice"] == sources.cmhc_data_notice("2016-10-31", "2017-10-31")


def test_geography_must_match_the_city():
    statcan.check_geography("k", "Ottawa\u2013Gatineau, Ontario part, Ontario/Quebec;Office building", "ottawa-gatineau, ontario part")
    statcan.check_geography("k", "Montr\u00e9al, Quebec", "montreal, quebec")
    with pytest.raises(ValueError, match="expected 'victoria, british columbia'"):
        statcan.check_geography("k", "Victoriaville, Quebec", "victoria, british columbia")
    with pytest.raises(ValueError):
        statcan.check_geography("k", "Ottawa-Gatineau, Quebec part, Ontario/Quebec", "ottawa-gatineau, ontario part")


def test_every_city_spec_names_its_own_geography():
    from ed.cities import CITIES
    specs = statcan.local_specs()
    for c in CITIES:
        mine = {k: v for k, v in specs.items() if k.startswith(f"city/{c.slug}/")}
        assert len([k for k in mine if "/bcpi/" in k]) == 8
        assert len([k for k in mine if "/permits/" in k]) == 6
        for k, v in mine.items():
            if k.endswith("brandon_rent_2br"):
                continue
            want = c.province.lower() if (k.endswith("/crspi/all") and c.crspi_fallback) else c.match
            assert v["match"] == want, k
    fallbacks = sorted(c.slug for c in CITIES if c.crspi_fallback)
    assert fallbacks == ["london", "moncton", "regina", "victoria"]


def test_release_wide_lag_check_covers_every_new_month():
    # Commercial rents: one release carries April to September.
    pts = [{"refPer": f"2026-{m:02d}-01", "value": 1.0, "releaseTime": "2026-11-19T08:30"} for m in range(4, 10)]
    statcan.check_newest_lag(statcan.CRSPI, "k", pts)  # April waited 203 days, under 240
    late = [{"refPer": "2026-01-01", "value": 1.0, "releaseTime": "2026-11-19T08:30"}] + pts
    with pytest.raises(ValueError, match="2026-01-01"):
        statcan.check_newest_lag(statcan.CRSPI, "k", late)
    # Other tables: a revised older quarter in the newest release is not a first release.
    bcpi = [{"refPer": "2026-01-01", "value": 1.0, "releaseTime": "2026-11-05T08:30"},
            {"refPer": "2026-07-01", "value": 1.0, "releaseTime": "2026-11-05T08:30"}]
    statcan.check_newest_lag(statcan.BCPI, "k", bcpi)
