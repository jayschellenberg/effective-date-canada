import json

import pytest

from ed.rates import auctions, boc

TODAY = "2026-12-15"


def _bond(bond_id, day, term, avg, off=None, **extra):
    row = {"bond_id": bond_id, "AUC_BOND_AUCTION_DATE": {"v": day}, "AUC_BOND_BID_DEADLINE": {"v": "12:00"}}
    if term is not None:
        row["AUC_BOND_TERM_YEARS"] = {"v": term}
    if avg is not None:
        row["AUC_BOND_AVG_YIELD"] = {"v": avg}
    if off:
        row["AUC_BOND_OFF_THE_RUN"] = {"v": off}
    row.update(extra)
    return row


def _bill(bill_id, day, days, avg):
    row = {"bond_id": bill_id, "AUC_TBILL_AUCTION_DATE": {"v": day}, "AUC_TBILL_TERM_DAYS": {"v": days}}
    if avg is not None:
        row["AUC_TBILL_AVG_YIELD"] = {"v": avg}
    return row


def _raw(rows):
    return json.dumps({"observations": rows}).encode()


def test_bonds_keep_new_issues_of_2_5_and_10_years():
    rows = [
        _bond("hdr", "2026-12-02", None, None),             # overview row
        _bond("a", "2026-12-02", "5", "3.618"),
        _bond("b", "2026-12-10", "10", "3.623"),
        _bond("c", "2025-07-24", "10", "3.632", off="Yes"),  # reopening, off the run
        _bond("d", "2026-11-25", "2", "3.257"),
        _bond("e", "2026-11-12", "30", "3.9"),               # not kept
        _bond("f", "2026-11-05", "3", "3.1"),                # not kept
        _bond("g", "2026-12-16", "2", None),                 # upcoming
        _bond("h", "2026-12-17", "30", None),                # upcoming, not kept
    ]
    out = auctions.parse(_raw(rows), "bond", TODAY)
    assert out == {"auc_2y": {"2026-11-25": 3.257}, "auc_5y": {"2026-12-02": 3.618},
                   "auc_10y": {"2026-12-10": 3.623}}


def test_bill_term_boundaries():
    rows = [_bill("a", "2026-10-06", "94", "2.1"), _bill("b", "2026-10-07", "95", "2.2"),
            _bill("c", "2026-10-08", "100", "2.3"), _bill("d", "2026-10-09", "101", "2.4"),
            _bill("e", "2026-10-10", "168", "2.5")]
    assert auctions.parse(_raw(rows), "tbill", TODAY) == {"auc_tbill_3m": {"2026-10-07": 2.2, "2026-10-08": 2.3}}


def test_rows_today_or_later_without_results_are_skipped():
    rows = [_bond("a", TODAY, "10", None), _bond("b", "2026-12-20", "10", "3.5")]
    assert auctions.parse(_raw(rows), "bond", TODAY)["auc_10y"] == {}


@pytest.mark.parametrize("row, message", [
    (_bond("a", "2026-12-10", "10", None), "has no average yield"),
    (_bond("a", "2026-12-10", "10", "NaN"), "out of range"),
    (_bond("a", "2026-12-10", "10", "abc"), "not a number"),
    (_bond("a", "2026-12-10", "10", "31.0"), "out of range"),
    (_bond("a", "10/12/2026", "10", "3.5"), "not YYYY-MM-DD"),
    (_bond("a", "2026-12-10", "ten", "3.5"), "not a whole number"),
])
def test_malformed_completed_auctions_stop(row, message):
    with pytest.raises(ValueError, match=message):
        auctions.parse(_raw([row]), "bond", TODAY)


def test_two_auctions_of_one_series_on_one_day_stop():
    rows = [_bond("a", "2026-12-10", "10", "3.6"), _bond("b", "2026-12-10", "10", "3.7")]
    with pytest.raises(ValueError, match="two auc_10y auctions on 2026-12-10"):
        auctions.parse(_raw(rows), "bond", TODAY)


def test_fetch_builds_series_available_the_next_day(monkeypatch):
    raws = {"AUC_BOND_RESULTS": _raw([_bond("a", "2026-12-10", "10", "3.623"), _bond("b", "2026-12-02", "5", "3.618"),
                                      _bond("c", "2026-11-25", "2", "3.257")]),
            "AUC_TBILL_RESULTS": _raw([_bill("d", "2026-12-01", "98", "2.25")])}
    seen = []
    monkeypatch.setattr(boc, "get_group", lambda name, start: seen.append(name) or raws[name])
    out = auctions.fetch(today=TODAY)
    assert sorted(seen) == ["AUC_BOND_RESULTS", "AUC_TBILL_RESULTS"]
    assert set(out) == set(auctions.SERIES)
    ten = out["auc_10y"]
    assert ten["dates"] == ["2026-12-10"] and ten["values"] == [3.623] and ten["available"] == ["2026-12-11"]
    assert ten["source"] == "auction" and ten["frequency"] == "auction" and ten["unit"] == "percent"
