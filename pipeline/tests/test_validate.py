from datetime import date

import pytest

from ed import validate


def _series(source="permits", freq="monthly", n=40, last="2026-10-31", available_shift=0):
    from datetime import date as d, timedelta
    end = d.fromisoformat(last)
    dates = [(end - timedelta(days=31 * (n - 1 - i))).isoformat() for i in range(n)]
    avail = [(d.fromisoformat(x) + timedelta(days=available_shift)).isoformat() for x in dates]
    return {"source": source, "frequency": freq, "dates": dates, "values": [1.0] * n, "available": avail}


def _payload(permits=None, **over):
    base = {stem: {"x": _series()} for stem in ("rates", "slos")}
    base["national"] = {"bcpi": {"x": _series()}}
    base["cities"] = {"winnipeg": {"permits": permits if permits is not None else {"x": _series()}}}
    base["target"] = {"changes": [{"date": "2026-10-29", "rate": 2.25, "available": "2026-10-29"}]}
    base.update(over)
    return base


EXPECTED = {"city/winnipeg/permits/x", "national/bcpi/x"}


GEN = date(2026, 12, 13)


def test_clean_payload_passes():
    assert validate.problems(_payload(), GEN, EXPECTED) == []


def test_empty_stale_and_misaligned_series_fail():
    stale = _series(last="2026-01-31")
    short = _series(n=5)
    bad = _series()
    bad["available"] = bad["available"][:-1]
    found = validate.problems(_payload(permits={"stale": stale, "short": short, "bad": bad}), GEN, EXPECTED)
    text = "\n".join(found)
    assert "city/winnipeg/permits/stale" in text and "days old" in text
    assert "city/winnipeg/permits/short: 5 values" in text
    assert "city/winnipeg/permits/bad" in text and "available dates" in text
    assert "city/winnipeg/permits/x: missing" in text


def test_available_before_date_fails_except_slos():
    early = _series(available_shift=-3)
    assert any("available before" in p for p in validate.problems(_payload(permits={"e": early}), GEN, set()))
    slos = _series(source="slos", freq="quarterly", available_shift=-2)
    assert validate.problems(_payload(slos={"s": slos}), GEN, EXPECTED) == []


def test_check_raises_and_names_the_series():
    with pytest.raises(SystemExit, match="nothing was written"):
        validate.check(_payload(slos={}), GEN, EXPECTED)


def test_auction_freshness_is_set_per_series():
    tbill = _series(source="auction", freq="auction", n=40, last="2026-11-10")
    ten = _series(source="auction", freq="auction", n=40, last="2026-09-10")
    found = "\n".join(validate.problems(_payload(rates={"auc_tbill_3m": tbill, "auc_10y": ten}), GEN, EXPECTED))
    assert "rates/auc_tbill_3m: last value 2026-11-10 is 33 days old (limit 30)" in found
    assert "rates/auc_10y" not in found


def test_missing_and_withheld_series_are_named():
    payload = _payload(rates={"auc_10y": _series(source="auction")})
    assert validate.missing_problems(payload, {"rates/auc_10y", "rates/auc_5y"}) == ["rates/auc_5y: missing"]
    assert validate.withheld_problems(payload, {"auction"}) == [
        "rates/auc_10y: source auction is withheld (config.AUCTION_YIELDS is False)"]
    assert validate.withheld_problems(payload, {"fin"}) == []


def test_every_local_series_is_expected():
    ids = validate.expected_ids()
    assert len(ids) == 268
    assert "city/regina/crspi/all" in ids and "national/crspi/all" in ids
    assert "city/winnipeg/rental/brandon_rent_2br" in ids
    assert not any(i.startswith("city/calgary/rental/brandon") for i in ids)
