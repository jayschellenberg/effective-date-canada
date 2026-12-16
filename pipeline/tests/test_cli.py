import json
from pathlib import Path

import pytest

from ed import cli, config
from ed.rates import auctions, boc, statcan

VERSIONS = Path(__file__).resolve().parents[2] / "site" / "data" / "v"


def _series(dates, values, source):
    return {"label": "x", "unit": "percent", "frequency": "daily", "source": source,
            "dates": dates, "values": values, "available": dates}


def fake_build(log, fin=False, auction=False):
    rates = {"corra": _series(["2026-12-10", "2026-12-11"], [2.75, None], "boc"),
             "policy": _series(["2026-12-10"], [2.75], "boc")}
    if fin:
        for key in statcan.SPECS["rates"]:
            rates[key] = _series(["2026-11-25"], [3.65], "fin")
    if auction:
        for key in auctions.SERIES:
            rates[key] = _series(["2026-12-10"], [3.62], "auction")
    return {
        "rates": rates,
        "target": {"source": "boc", "changes": [{"date": "2026-12-10", "rate": 2.75, "available": "2026-12-10"}]},
        "slos": {"bus_overall": _series(["2026-09-30"], [-6.5], "slos")},
        "bcpi": {"wpg_office": _series(["2026-09-30"], [110.1], "bcpi")},
        "rental": {"wpg_vacancy": _series(["2025-10-31"], [2.8], "cmhc")},
        "permits": {"wpg_total": _series(["2026-10-31"], [3.5e8], "permits")},
    }


def no_check(payloads, generated):
    pass


def _args(tmp_path, **kw):
    return type("A", (), {"site_dir": str(tmp_path), "version": "2026-12", **kw})()


def test_refresh_writes_version_and_data_through(tmp_path):
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    # boc is the earliest last date of its series: policy (12-10), not corra.
    assert manifest["data_through"] == {"boc": "2026-12-10", "slos": "2026-09-30",
                                        "bcpi": "2026-09-30", "cmhc": "2025-10-31", "permits": "2026-10-31"}
    assert set(manifest["sources"]) == {"boc", "slos", "bcpi", "cmhc", "permits"}


def test_fin_series_cite_and_date_when_enabled(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", True)
    folder = cli.refresh(_args(tmp_path), log=lambda _: None,
                         builder=lambda log: fake_build(log, fin=True), checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["data_through"]["fin"] == "2026-11-25"
    assert manifest["series_through"]["rates.goc_10y"] == "2026-11-25"
    assert "fin" in manifest["sources"]


def test_withheld_fin_series_stop_the_refresh(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", False)
    with pytest.raises(SystemExit, match="rates.goc_10y: source fin is withheld"):
        cli.refresh(_args(tmp_path), log=lambda _: None,
                    builder=lambda log: fake_build(log, fin=True), checker=no_check)
    assert not (tmp_path / "data").exists()


def _stub_fetchers(monkeypatch):
    """No test touches the network: every fetcher is replaced."""
    calls = {"stems": [], "auctions": 0}
    monkeypatch.setattr(boc, "fetch", lambda: {"policy": _series(["2026-12-10"], [2.75], "boc")})
    monkeypatch.setattr(boc, "fetch_slos", lambda: {})
    monkeypatch.setattr(boc, "target_changes", lambda s: {"changes": []})
    monkeypatch.setattr(statcan, "fetch_stem", lambda stem: calls["stems"].append(stem) or {})

    def fake_auctions():
        calls["auctions"] += 1
        return {"auc_10y": _series(["2026-12-10"], [3.62], "auction")}
    monkeypatch.setattr(auctions, "fetch", fake_auctions)
    return calls


def test_build_skips_withheld_sources(monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", False)
    monkeypatch.setattr(config, "AUCTION_YIELDS", False)
    calls = _stub_fetchers(monkeypatch)
    out = cli.build(lambda _: None)
    assert "rates" not in calls["stems"]
    assert calls["auctions"] == 0
    assert set(out["rates"]) == {"policy"}


def test_build_fetches_table_10_10_0122_when_enabled(monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", True)
    monkeypatch.setattr(config, "AUCTION_YIELDS", False)
    calls = _stub_fetchers(monkeypatch)
    cli.build(lambda _: None)
    assert "rates" in calls["stems"]


def test_build_fetches_auctions_when_enabled(monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", False)
    monkeypatch.setattr(config, "AUCTION_YIELDS", True)
    calls = _stub_fetchers(monkeypatch)
    out = cli.build(lambda _: None)
    assert calls["auctions"] == 1
    assert "auc_10y" in out["rates"]


def test_withheld_auction_series_stop_the_refresh(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "AUCTION_YIELDS", False)
    with pytest.raises(SystemExit, match=r"rates.auc_10y: source auction is withheld \(config.AUCTION_YIELDS is False\)"):
        cli.refresh(_args(tmp_path), log=lambda _: None,
                    builder=lambda log: fake_build(log, auction=True), checker=no_check)
    assert not (tmp_path / "data").exists()


def test_enabled_source_missing_a_series_stops_the_refresh(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "AUCTION_YIELDS", True)

    def build(log):
        out = fake_build(log, auction=True)
        del out["rates"]["auc_tbill_3m"]
        return out
    with pytest.raises(SystemExit, match="rates.auc_tbill_3m: missing"):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=build, checker=no_check)
    with pytest.raises(SystemExit, match="rates.auc_2y: missing"):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    assert not (tmp_path / "data").exists()


def test_auction_series_cite_and_date_when_enabled(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "AUCTION_YIELDS", True)
    folder = cli.refresh(_args(tmp_path), log=lambda _: None,
                         builder=lambda log: fake_build(log, auction=True), checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["data_through"]["auction"] == "2026-12-10"
    assert manifest["sources"]["auction"]["publisher"] == "Bank of Canada"
    assert "latest auction of each term" in manifest["notices"][1]


def test_notices_mention_auctions_only_when_published(tmp_path):
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert "auction" not in manifest["notices"][1]
    assert manifest["notices"][1].startswith("Bank of Canada content is used under the Bank's terms of use.")


def test_withheld_sources_follow_the_switches(monkeypatch):
    for fin in (False, True):
        for auction in (False, True):
            monkeypatch.setattr(config, "FIN_TABLE", fin)
            monkeypatch.setattr(config, "AUCTION_YIELDS", auction)
            expected = ({"fin"} if not fin else set()) | ({"auction"} if not auction else set())
            assert config.withheld_sources() == expected


def test_committed_versions_hold_no_withheld_series():
    withheld = config.withheld_sources()
    if not withheld:
        pytest.skip("no source is withheld")
    for folder in sorted(VERSIONS.iterdir()):
        rates = json.loads((folder / "rates.json").read_text())
        manifest = json.loads((folder / "manifest.json").read_text())
        for src in withheld:
            assert not [k for k, s in rates.items() if s["source"] == src], (folder.name, src)
            assert src not in manifest["sources"], (folder.name, src)
            assert src not in manifest["data_through"], (folder.name, src)


def test_refresh_refuses_existing_and_older_versions(tmp_path):
    cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    with pytest.raises(SystemExit):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    with pytest.raises(SystemExit, match="older"):
        cli.refresh(_args(tmp_path, version="2026-11"), log=lambda _: None, builder=fake_build, checker=no_check)


def test_lagging_series_sets_data_through(tmp_path):
    def build(log):
        out = fake_build(log)
        out["permits"]["wpg_res"] = _series(["2026-08-31"], [1e8], "permits")
        return out
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["data_through"]["permits"] == "2026-08-31"


def test_failed_validation_writes_nothing(tmp_path):
    with pytest.raises(SystemExit, match="nothing was written"):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build)
    assert not (tmp_path / "data").exists()
