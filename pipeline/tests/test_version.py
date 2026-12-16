import json

import pytest

from ed import version

STEMS = ("rates", "target", "slos", "bcpi", "rental", "permits")


def _series(dates, values):
    return {"label": "x", "unit": "percent", "frequency": "monthly", "source": "fin",
            "dates": list(dates), "values": list(values)}


def payloads(last="2026-11-25"):
    p = {s: {"k": _series(["2026-10-28", last], [3.0, 3.1])} for s in STEMS if s != "target"}
    p["target"] = {"source": "boc", "changes": [{"date": "2026-10-29", "rate": 2.5}]}
    p["manifest"] = {"generated": "2026-12-13", "data_through": {}, "sources": {}}
    return p


def test_write_creates_every_file(tmp_path):
    folder = version.write("2026-12", payloads(), tmp_path)
    assert sorted(f.stem for f in folder.iterdir()) == sorted(version.FILES)


def test_write_refuses_existing_version(tmp_path):
    version.write("2026-12", payloads(), tmp_path)
    with pytest.raises(FileExistsError):
        version.write("2026-12", payloads(), tmp_path)


def test_manifest_lists_all_versions_newest_first(tmp_path):
    version.write("2026-11", payloads(), tmp_path)
    folder = version.write("2026-12", payloads(), tmp_path)
    manifest = json.loads((folder / "manifest.json").read_text())
    assert manifest["versions"] == ["2026-12", "2026-11"]
    assert json.loads((tmp_path / "data" / "latest.json").read_text())["version"] == "2026-12"


def test_write_rejects_identifying_keys_in_any_case(tmp_path):
    bad = payloads()
    bad["rental"]["k"]["Address"] = "1 Main St"
    with pytest.raises(ValueError, match="identifying"):
        version.write("2026-12", bad, tmp_path)


def test_write_rejects_bad_version_string(tmp_path):
    with pytest.raises(ValueError):
        version.write("2026-13", payloads(), tmp_path)


def test_diff_reports_moved_dates(tmp_path):
    old = version.write("2026-11", payloads("2026-10-28"), tmp_path)
    new = version.write("2026-12", payloads(), tmp_path)
    text = version.diff(old, new)
    assert "k: through 2026-11-25 (was 2026-10-28)" in text
    assert "First version." in version.diff(None, new)


def test_last_date_skips_trailing_no_value_days():
    assert version.last_date(_series(["a", "b", "c"], [1.0, None, None])) == "a"
