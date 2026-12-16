from datetime import date

import pytest

from ed import validate


def _series(source="permits", freq="monthly", n=40, last="2026-10-31", available_shift=0):
    from datetime import date as d, timedelta
    end = d.fromisoformat(last)
    dates = [(end - timedelta(days=31 * (n - 1 - i))).isoformat() for i in range(n)]
    avail = [(d.fromisoformat(x) + timedelta(days=available_shift)).isoformat() for x in dates]
    return {"source": source, "frequency": freq, "dates": dates, "values": [1.0] * n, "available": avail}


def _payload(**over):
    base = {stem: {"x": _series()} for stem in ("rates", "slos", "bcpi", "rental", "permits")}
    base["target"] = {"changes": [{"date": "2026-10-29", "rate": 2.25, "available": "2026-10-29"}]}
    base.update(over)
    return base


GEN = date(2026, 12, 13)


def test_clean_payload_passes():
    assert validate.problems(_payload(), GEN) == []


def test_empty_stale_and_misaligned_series_fail():
    stale = _series(last="2026-01-31")
    short = _series(n=5)
    bad = _series()
    bad["available"] = bad["available"][:-1]
    found = validate.problems(_payload(permits={"stale": stale, "short": short, "bad": bad}), GEN)
    text = "\n".join(found)
    assert "permits.stale" in text and "days old" in text
    assert "permits.short: 5 values" in text
    assert "permits.bad" in text and "available dates" in text


def test_available_before_date_fails_except_slos():
    early = _series(available_shift=-3)
    assert any("available before" in p for p in validate.problems(_payload(permits={"e": early}), GEN))
    slos = _series(source="slos", freq="quarterly", available_shift=-2)
    assert validate.problems(_payload(slos={"s": slos}), GEN) == []


def test_check_raises_and_names_the_series():
    with pytest.raises(SystemExit, match="nothing was written"):
        validate.check(_payload(rental={}), GEN)


def test_auction_freshness_is_set_per_series():
    tbill = _series(source="auction", freq="auction", n=40, last="2026-11-10")
    ten = _series(source="auction", freq="auction", n=40, last="2026-09-10")
    found = "\n".join(validate.problems(_payload(rates={"auc_tbill_3m": tbill, "auc_10y": ten}), GEN))
    assert "rates.auc_tbill_3m: last value 2026-11-10 is 33 days old (limit 30)" in found
    assert "rates.auc_10y" not in found


def test_missing_and_withheld_series_are_named():
    payload = _payload(rates={"auc_10y": _series(source="auction")})
    assert validate.missing_problems(payload, {"rates": {"auc_10y", "auc_5y"}}) == ["rates.auc_5y: missing"]
    assert validate.withheld_problems(payload, {"auction"}) == [
        "rates.auc_10y: source auction is withheld (config.AUCTION_YIELDS is False)"]
    assert validate.withheld_problems(payload, {"fin"}) == []
