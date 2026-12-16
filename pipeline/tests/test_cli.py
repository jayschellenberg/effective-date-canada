import json
from pathlib import Path

import pytest

from ed import cli, config, sources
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
        "national": {"bcpi": {"office": _series(["2026-09-30"], [108.0], "bcpi")}},
        "cities": {"winnipeg": {
            "bcpi": {"office": _series(["2026-09-30"], [110.1], "bcpi")},
            "rental": {"vacancy": _series(["2025-10-31"], [2.8], "cmhc")},
            "permits": {"total": _series(["2026-10-31"], [3.5e8], "permits")},
            "crspi": {"all": _series(["2026-09-30"], [113.7], "crspi")},
        }},
    }


def no_check(payloads, generated):
    pass


def _args(tmp_path, **kw):
    # Backups go under tmp_path, never the real cache folder.
    return type("A", (), {"site_dir": str(tmp_path), "version": "2026-12",
                          "backup_dir": str(tmp_path / "backups"), **kw})()


def test_refresh_writes_version_and_data_through(tmp_path):
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    # boc is the earliest last date of its series: policy (12-10), not corra.
    assert manifest["data_through"] == {"boc": "2026-12-10", "slos": "2026-09-30", "bcpi": "2026-09-30",
                                        "cmhc": "2025-10-31", "permits": "2026-10-31", "crspi": "2026-09-30"}
    assert set(manifest["sources"]) == {"boc", "slos", "bcpi", "cmhc", "permits", "crspi"}
    assert manifest["series_through"]["city/winnipeg/bcpi/office"] == "2026-09-30"
    assert manifest["default_city"] == "winnipeg" and len(manifest["cities"]) == 15


def test_fin_series_cite_and_date_when_enabled(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", True)
    folder = cli.refresh(_args(tmp_path), log=lambda _: None,
                         builder=lambda log: fake_build(log, fin=True), checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["data_through"]["fin"] == "2026-11-25"
    assert manifest["series_through"]["rates/goc_10y"] == "2026-11-25"
    assert "fin" in manifest["sources"]


def test_withheld_fin_series_stop_the_refresh(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "FIN_TABLE", False)
    with pytest.raises(SystemExit, match="rates/goc_10y: source fin is withheld"):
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
    monkeypatch.setattr(statcan, "fetch_local", lambda: {"national": {}, "cities": {}})
    monkeypatch.setattr(config, "BENCHMARKS", False)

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
    with pytest.raises(SystemExit, match=r"rates/auc_10y: source auction is withheld \(config.AUCTION_YIELDS is False\)"):
        cli.refresh(_args(tmp_path), log=lambda _: None,
                    builder=lambda log: fake_build(log, auction=True), checker=no_check)
    assert not (tmp_path / "data").exists()


def test_enabled_source_missing_a_series_stops_the_refresh(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "AUCTION_YIELDS", True)

    def build(log):
        out = fake_build(log, auction=True)
        del out["rates"]["auc_tbill_3m"]
        return out
    with pytest.raises(SystemExit, match="rates/auc_tbill_3m: missing"):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=build, checker=no_check)
    with pytest.raises(SystemExit, match="rates/auc_2y: missing"):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    assert not (tmp_path / "data").exists()


def test_auction_series_cite_and_date_when_enabled(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "AUCTION_YIELDS", True)
    folder = cli.refresh(_args(tmp_path), log=lambda _: None,
                         builder=lambda log: fake_build(log, auction=True), checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["data_through"]["auction"] == "2026-12-10"
    assert manifest["sources"]["auction"]["publisher"] == "Bank of Canada"
    assert "latest auction of each term" in _bank_notice(manifest)


def _bank_notice(manifest):
    found = [n for n in manifest["notices"] if n.startswith("Bank of Canada content is used under")]
    assert len(found) == 1
    return found[0]


def test_rental_notice_covers_the_published_surveys(tmp_path):
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert sources.CMHC_NOTE in manifest["notices"]
    data_notice = [n for n in manifest["notices"] if n.startswith("Source: Canada Mortgage and Housing Corporation")]
    assert len(data_notice) == 1 and "October 2025 to October 2025 surveys" in data_notice[0]
    assert manifest["sources"]["cmhc"]["publisher"] == "Adapted from Canada Mortgage and Housing Corporation"


def test_committed_versions_credit_cmhc_under_its_licence():
    # Stable requirements, not today's exact wording: frozen versions keep
    # their text (decision 0006), but none may credit CMHC data to
    # Statistics Canada (decision 0011).
    from ed import version
    for folder in sorted(VERSIONS.iterdir()):
        manifest = json.loads((folder / "manifest.json").read_text())
        rental = {qid: s for qid, s in version.load_series(folder).items() if "/rental/" in qid}
        has_cmhc = any(s["source"] == "cmhc" for s in rental.values())
        assert ("cmhc" in manifest["sources"]) == has_cmhc, folder.name
        if not has_cmhc:
            continue
        src = manifest["sources"]["cmhc"]
        assert src["publisher"] == "Adapted from Canada Mortgage and Housing Corporation", folder.name
        assert "Statistics Canada of this product" not in src["citation"], folder.name
        assert src["note"] == sources.CMHC_NOTE and src["licence"].startswith("https://"), folder.name
        assert sources.CMHC_NOTE in manifest["notices"], folder.name
        assert any(n.startswith("Source: Canada Mortgage and Housing Corporation (CMHC)") and "as is" in n
                   for n in manifest["notices"]), folder.name
        for key, s in rental.items():
            if s["source"] == "cmhc":
                assert s["notice"].startswith("Source: Canada Mortgage and Housing Corporation (CMHC)"), (folder.name, key)
                assert f"October {s['dates'][0][:4]} to October {s['dates'][-1][:4]}" in s["notice"], (folder.name, key)
        assert len(manifest["notices"]) == len(set(manifest["notices"])), folder.name


def test_notices_mention_auctions_only_when_published(tmp_path):
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert "auction" not in _bank_notice(manifest)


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
        out["cities"]["winnipeg"]["permits"]["res"] = _series(["2026-08-31"], [1e8], "permits")
        return out
    folder = cli.refresh(_args(tmp_path), log=lambda _: None, builder=build, checker=no_check)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["data_through"]["permits"] == "2026-08-31"


def test_failed_validation_writes_nothing(tmp_path):
    with pytest.raises(SystemExit, match="nothing was written"):
        cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build)
    assert not (tmp_path / "data").exists()


def test_replace_rebuilds_the_latest_version_only_while_unfrozen(tmp_path, monkeypatch):
    cli.refresh(_args(tmp_path), log=lambda _: None, builder=fake_build, checker=no_check)
    monkeypatch.setattr(config, "VERSIONS_FROZEN", True)
    with pytest.raises(SystemExit, match="frozen"):
        cli.refresh(_args(tmp_path, replace=True), log=lambda _: None, builder=fake_build, checker=no_check)
    monkeypatch.setattr(config, "VERSIONS_FROZEN", False)
    logged = []
    cli.refresh(_args(tmp_path, replace=True), log=logged.append, builder=fake_build, checker=no_check)
    assert any(line.startswith("Version 2026-12\nCompared with 2026-12.") for line in logged)
    assert not (tmp_path / "backups").exists() or not list((tmp_path / "backups").iterdir())


def test_committed_versions_cover_every_city():
    from ed import cities, version
    for folder in sorted(VERSIONS.iterdir()):
        manifest = json.loads((folder / "manifest.json").read_text())
        if manifest.get("layout") != 2:
            continue
        assert [c["slug"] for c in manifest["cities"]] == [c.slug for c in cities.CITIES]
        ids = set(version.load_series(folder))
        from ed import validate
        assert validate.expected_ids() <= ids, folder.name
