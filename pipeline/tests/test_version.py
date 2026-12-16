import json
import os

import pytest

from ed import version


def _series(dates, values, vector="v1"):
    return {"label": "x", "unit": "percent", "frequency": "monthly", "source": "fin", "vector": vector,
            "dates": list(dates), "values": list(values), "available": list(dates)}


def payloads(last="2026-11-25", value=3.1):
    s = lambda: _series(["2026-10-28", last], [3.0, value])
    return {
        "rates": {"k": s()}, "slos": {"k": s()},
        "target": {"source": "boc", "changes": [{"date": "2026-10-29", "rate": 2.5, "available": "2026-10-29"}]},
        "national": {"bcpi": {"office": s()}, "crspi": {"all": s()}},
        "cities": {"winnipeg": {"bcpi": {"office": s()}, "rental": {"vacancy": s()},
                                "permits": {"total": s()}, "crspi": {"all": s()}},
                   "st-johns": {"bcpi": {"office": s()}}},
        "manifest": {"generated": "2026-12-13", "built": "2026-12-13T12:00:00Z", "data_through": {},
                     "sources": {}},
    }


def test_write_creates_every_file(tmp_path):
    folder = version.write("2026-12", payloads(), tmp_path)
    files = sorted(str(p.relative_to(folder)).replace(os.sep, "/") for p in folder.rglob("*.json"))
    assert files == ["city/st-johns.json", "city/winnipeg.json", "manifest.json", "national.json",
                     "rates.json", "slos.json", "target.json"]
    assert json.loads((folder / "manifest.json").read_text())["layout"] == 2


def test_iter_series_qualifies_every_id():
    ids = dict(version.iter_series(payloads()))
    assert {"rates/k", "slos/k", "national/bcpi/office", "national/crspi/all",
            "city/winnipeg/bcpi/office", "city/winnipeg/permits/total", "city/st-johns/bcpi/office"} <= set(ids)
    # The same key in two groups or cities stays distinct.
    assert len(ids) == 9


def test_write_refuses_existing_version(tmp_path):
    version.write("2026-12", payloads(), tmp_path)
    with pytest.raises(FileExistsError):
        version.write("2026-12", payloads(), tmp_path)


def test_manifest_lists_all_versions_newest_first(tmp_path):
    version.write("2026-11", payloads(), tmp_path)
    folder = version.write("2026-12", payloads(), tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["versions"] == ["2026-12", "2026-11"]
    pointer = json.loads((tmp_path / "data" / "latest.json").read_text())
    assert pointer == {"version": "2026-12", "versions": ["2026-12", "2026-11"], "built": "2026-12-13T12:00:00Z"}


def test_write_rejects_identifying_keys_in_any_case(tmp_path):
    bad = payloads()
    bad["cities"]["winnipeg"]["rental"]["vacancy"]["Address"] = "1 Main St"
    with pytest.raises(ValueError, match="identifying key in city/winnipeg.json"):
        version.write("2026-12", bad, tmp_path)
    assert not (tmp_path / "data" / "v" / "2026-12").exists()


def test_write_rejects_bad_version_string_and_slug(tmp_path):
    with pytest.raises(ValueError):
        version.write("2026-13", payloads(), tmp_path)
    bad = payloads()
    bad["cities"]["../x"] = {}
    with pytest.raises(ValueError, match="slug"):
        version.write("2026-12", bad, tmp_path)


def test_size_budget_is_checked_before_publishing(tmp_path, monkeypatch):
    monkeypatch.setattr(version, "SIZE_BUDGET", 100)
    with pytest.raises(ValueError, match="budget"):
        version.write("2026-12", payloads(), tmp_path)
    assert version.existing(tmp_path) == []
    assert not list((tmp_path / "data" / "v").iterdir())


def test_replace_only_latest_and_only_unfrozen(tmp_path):
    backups = tmp_path / "backups"
    version.write("2026-11", payloads(), tmp_path)
    version.write("2026-12", payloads(), tmp_path)
    with pytest.raises(PermissionError, match="frozen"):
        version.write("2026-12", payloads(), tmp_path, replace=True, frozen=True, backup_root=backups)
    with pytest.raises(PermissionError, match="latest"):
        version.write("2026-11", payloads(), tmp_path, replace=True, frozen=False, backup_root=backups)
    folder = version.write("2026-12", payloads(value=9.9), tmp_path, replace=True, frozen=False,
                           backup_root=backups)
    assert json.loads((folder / "rates.json").read_text())["k"]["values"] == [3.0, 9.9]
    assert list(backups.iterdir()) == []
    assert not (tmp_path / "site").exists()


def test_failed_swap_restores_the_old_version(tmp_path, monkeypatch):
    backups = tmp_path / "backups"
    version.write("2026-12", payloads(), tmp_path)
    tmp = version.stage("2026-12", payloads(value=9.9), tmp_path)
    real = os.replace
    calls = []

    def flaky(src, dst):
        calls.append(src)
        if len(calls) == 2:
            raise OSError("disk full")
        return real(src, dst)

    monkeypatch.setattr(version.os, "replace", flaky)
    with pytest.raises(OSError):
        version.promote(tmp, "2026-12", tmp_path, replace=True, frozen=False, backup_root=backups)
    monkeypatch.setattr(version.os, "replace", real)
    rates = json.loads((tmp_path / "data" / "v" / "2026-12" / "rates.json").read_text())
    assert rates["k"]["values"] == [3.0, 3.1]


def test_recover_cleans_staging_and_restores_a_missing_version(tmp_path):
    backups = tmp_path / "backups"
    version.write("2026-12", payloads(), tmp_path)
    version.stage("2027-01", payloads(), tmp_path)
    # An interrupted swap: the old folder moved to backup, the new one never arrived.
    backups.mkdir()
    os.replace(tmp_path / "data" / "v" / "2026-12", backups / "2026-12-20261216T000000")
    done = version.recover(tmp_path, backups)
    assert any("staging" in d for d in done) and any("restored 2026-12" in d for d in done)
    assert version.existing(tmp_path) == ["2026-12"]


def test_diff_reports_values_coverage_vectors_and_series(tmp_path):
    old = version.write("2026-11", payloads("2026-10-28"), tmp_path)
    changed = payloads(value=3.4)
    changed["cities"]["winnipeg"]["bcpi"]["office"]["vector"] = "v9"
    del changed["national"]["crspi"]
    changed["cities"]["calgary"] = {"bcpi": {"office": _series(["2026-10-28"], [1.0])}}
    staged = version.stage("2026-12", changed, tmp_path)
    text = version.diff(old, staged)
    assert "rates/k: through 2026-11-25 (was 2026-10-28)" in text
    assert "city/winnipeg/bcpi/office: vector v1 -> v9" in text
    assert "national/crspi/all: removed" in text
    assert "1 series added (for example city/calgary/bcpi/office)" in text
    assert "First version" in version.diff(None, staged)


def test_diff_reads_the_winnipeg_only_layout(tmp_path):
    legacy = tmp_path / "old"
    legacy.mkdir()
    s = _series(["2026-09-30"], [110.1])
    files = {"manifest": {"version": "2026-12"}, "rates": {}, "slos": {},
             "target": {"changes": []}, "bcpi": {"wpg_office": s, "cma15_office": s},
             "rental": {"wpg_vacancy": s, "brandon_rent_2br": s}, "permits": {"wpg_total": s}}
    for stem, content in files.items():
        (legacy / f"{stem}.json").write_text(json.dumps(content))
    assert set(version.load_series(legacy)) == {
        "city/winnipeg/bcpi/office", "national/bcpi/office", "city/winnipeg/rental/vacancy",
        "city/winnipeg/rental/brandon_rent_2br", "city/winnipeg/permits/total", "target/changes"}


def test_last_date_skips_trailing_no_value_days():
    assert version.last_date(_series(["a", "b", "c"], [1.0, None, None])) == "a"
