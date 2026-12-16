"""Data versions under site/data/v/YYYY-MM (decision 0006).

Layout 2 (decision 0012):

    manifest.json                     version, cities, coverage, sources, notices
    rates.json target.json slos.json  national rates, policy changes, lending survey
    national.json                     {"bcpi": {...}, "crspi": {...}} comparisons
    city/<slug>.json                  {"bcpi", "rental", "permits", "crspi"} for one city
    benchmarks/index.json             expense benchmarks: industries, years, release dates
    benchmarks/<industry>.json        one industry's rows by year, province and status
                                      (decision 0015; optional, so older versions lack it)

Every series has a qualified id: "rates/<key>", "slos/<key>",
"national/<group>/<key>" or "city/<slug>/<group>/<key>". iter_series() walks a
payload in that form; the refresh, validation and diff all use it.

A version is written to a staging folder, checked, then moved into place.
While config.VERSIONS_FROZEN is False (before launch) the latest version may be
replaced: the old folder is moved to a backup outside site/ first and moved
back if the swap fails. Once frozen, a version is never rewritten.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import shutil
from pathlib import Path
from typing import Iterator

LAYOUT = 2
NATIONAL_FILES = ("rates", "target", "slos", "national")
SERIES_STEMS = ("rates", "slos")          # flat {key: series} files
GROUPS = ("bcpi", "rental", "permits", "crspi")

# Keys that would identify a property or a person. None may appear in a
# published file.
BANNED_KEYS = frozenset({"name", "address", "roll", "owner"})

# Largest a staged version folder may be (bytes). Keeps repository growth in
# view as cities and history are added.
SIZE_BUDGET = 8 * 1024 * 1024

_VERSION = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
_SLUG = re.compile(r"^[a-z][a-z-]*$")


def versions_dir(site_dir: Path) -> Path:
    return Path(site_dir) / "data" / "v"


def existing(site_dir: Path) -> list[str]:
    """Versions on the site, newest first."""
    root = versions_dir(site_dir)
    if not root.is_dir():
        return []
    return sorted((p.name for p in root.iterdir() if p.is_dir() and _VERSION.match(p.name)), reverse=True)


def iter_series(payloads: dict) -> Iterator[tuple[str, dict]]:
    """(qualified id, series) for every series in a layout-2 payload."""
    for stem in SERIES_STEMS:
        for key, s in (payloads.get(stem) or {}).items():
            yield f"{stem}/{key}", s
    for group, series in (payloads.get("national") or {}).items():
        for key, s in series.items():
            yield f"national/{group}/{key}", s
    for slug, groups in (payloads.get("cities") or {}).items():
        for group, series in groups.items():
            for key, s in series.items():
                yield f"city/{slug}/{group}/{key}", s


def _banned(obj, path="") -> str | None:
    if isinstance(obj, dict):
        for key, value in obj.items():
            if str(key).lower() in BANNED_KEYS:
                return f"{path}/{key}"
            found = _banned(value, f"{path}/{key}")
            if found:
                return found
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            found = _banned(value, f"{path}[{i}]")
            if found:
                return found
    return None


def _files(payloads: dict) -> dict[str, dict]:
    """Relative path -> JSON content for a version's files."""
    missing = [f for f in ("manifest", *NATIONAL_FILES, "cities") if f not in payloads]
    if missing:
        raise ValueError(f"missing payloads: {', '.join(missing)}")
    files = {f"{stem}.json": payloads[stem] for stem in ("manifest", *NATIONAL_FILES)}
    for slug, groups in payloads["cities"].items():
        if not _SLUG.match(slug):
            raise ValueError(f"bad city slug {slug!r}")
        files[f"city/{slug}.json"] = groups
    bench = payloads.get("benchmarks")
    if bench:
        files["benchmarks/index.json"] = bench["index"]
        listed = {i["slug"] for i in bench["index"]["industries"]}
        if listed != set(bench["industries"]):
            raise ValueError("benchmark index and industry files do not match")
        for slug, rows in bench["industries"].items():
            if not _SLUG.match(slug):
                raise ValueError(f"bad industry slug {slug!r}")
            files[f"benchmarks/{slug}.json"] = rows
        # The page takes release dates from the manifest; they must be the
        # index's own (pinned, evidenced) dates.
        shown = (payloads["manifest"].get("benchmarks") or {}).get("available") or {}
        years = bench["index"].get("years") or {}
        for year, date in shown.items():
            if (years.get(year) or {}).get("available") != date:
                raise ValueError(f"manifest benchmark release {year} {date} is not the index's "
                                 f"{(years.get(year) or {}).get('available')}")
    for rel, content in files.items():
        found = _banned(content)
        if found:
            raise ValueError(f"identifying key in {rel}: {found}")
    return files


def folder_size(folder: Path) -> int:
    return sum(p.stat().st_size for p in Path(folder).rglob("*") if p.is_file())


def stage(version: str, payloads: dict, site_dir: Path) -> Path:
    """Write a version into a staging folder (not published) and return it.

    The manifest payload carries generated, coverage, sources and notices;
    this adds version, layout and versions. Raises ValueError on a bad version
    string, a missing file, an identifying key or a folder over SIZE_BUDGET.
    """
    if not _VERSION.match(version):
        raise ValueError(f"version must be YYYY-MM, got {version!r}")
    manifest = dict(payloads["manifest"])
    manifest["version"] = version
    manifest["layout"] = LAYOUT
    manifest["versions"] = sorted({*existing(site_dir), version}, reverse=True)
    files = _files({**payloads, "manifest": manifest})

    tmp = versions_dir(site_dir) / f".{version}.tmp"
    if tmp.exists():
        shutil.rmtree(tmp)
    (tmp / "city").mkdir(parents=True)
    if any(rel.startswith("benchmarks/") for rel in files):
        (tmp / "benchmarks").mkdir()
    for rel, content in files.items():
        text = json.dumps(content, separators=(",", ":"), ensure_ascii=False)
        (tmp / rel).write_text(text + "\n", encoding="utf-8")
    size = folder_size(tmp)
    if size > SIZE_BUDGET:
        shutil.rmtree(tmp)
        raise ValueError(f"version {version} is {size:,} bytes, over the {SIZE_BUDGET:,}-byte budget")
    return tmp


def promote(tmp: Path, version: str, site_dir: Path, *, replace: bool = False,
            frozen: bool = True, backup_root: Path | None = None) -> Path:
    """Move a staged version into place and rewrite latest.json.

    replace=True swaps out an existing version. Allowed only while not frozen
    and only for the latest version; the old folder goes to backup_root
    (outside site/), comes back if the swap fails, and is deleted once the
    swap succeeds.
    """
    folder = versions_dir(site_dir) / version
    if not folder.exists():
        os.replace(tmp, folder)
        write_pointer(site_dir)
        return folder
    if not replace:
        raise FileExistsError(f"version {version} already exists: {folder}")
    if frozen:
        raise PermissionError(f"version {version} exists and versions are frozen (decision 0006)")
    latest = existing(site_dir)[0]
    if version != latest:
        raise PermissionError(f"only the latest version ({latest}) may be replaced, not {version}")
    if backup_root is None:
        raise ValueError("replacing a version needs a backup folder outside site/")
    backup_root = Path(backup_root)
    backup_root.mkdir(parents=True, exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%dT%H%M%S%f")
    backup = backup_root / f"{version}-{stamp}"
    os.replace(folder, backup)
    try:
        os.replace(tmp, folder)
    except BaseException:
        os.replace(backup, folder)
        raise
    # Swapped: the old copy is in git history. A backup left behind means an
    # interrupted run, which recover() puts back.
    shutil.rmtree(backup)
    write_pointer(site_dir)
    return folder


def write(version: str, payloads: dict, site_dir: Path, **kw) -> Path:
    """Stage and promote in one step."""
    return promote(stage(version, payloads, site_dir), version, site_dir, **kw)


def recover(site_dir: Path, backup_root: Path | None) -> list[str]:
    """Undo what an interrupted refresh left: staging folders are removed, and
    a version whose folder is missing but whose backup exists is restored.
    Returns what was done."""
    done = []
    root = versions_dir(site_dir)
    if root.is_dir():
        for p in root.iterdir():
            if p.name.startswith(".") and p.name.endswith(".tmp"):
                shutil.rmtree(p)
                done.append(f"removed staging folder {p.name}")
    if backup_root and Path(backup_root).is_dir():
        newest: dict[str, Path] = {}
        for p in sorted(Path(backup_root).iterdir()):
            version = p.name[:7]
            if _VERSION.match(version):
                newest[version] = p
        for version, p in newest.items():
            if not (root / version).exists():
                os.replace(p, root / version)
                done.append(f"restored {version} from {p}")
    if done:
        write_pointer(site_dir)
    return done


def write_pointer(site_dir: Path) -> Path:
    """Rewrite site/data/latest.json, which names the newest version, every
    version, and the newest version's build time (the page adds it to data
    requests so a replaced version is never mixed with cached files)."""
    versions = existing(site_dir)
    built = None
    if versions:
        manifest = versions_dir(site_dir) / versions[0] / "manifest.json"
        if manifest.exists():
            m = json.loads(manifest.read_text(encoding="utf-8"))
            built = m.get("built") or m.get("generated")
    path = Path(site_dir) / "data" / "latest.json"
    payload = {"version": versions[0] if versions else None, "versions": versions, "built": built}
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, separators=(",", ":")) + "\n", encoding="utf-8")
    os.replace(tmp, path)
    return path


def _load(folder: Path, rel: str) -> dict:
    return json.loads((Path(folder) / rel).read_text(encoding="utf-8"))


# Layout 1 (Winnipeg only, before decision 0012): file.key -> qualified id.
def _legacy_id(stem: str, key: str) -> str:
    if stem in SERIES_STEMS:
        return f"{stem}/{key}"
    if stem == "bcpi" and key.startswith("cma15_"):
        return f"national/bcpi/{key[6:]}"
    if stem == "rental" and key == "brandon_rent_2br":
        return "city/winnipeg/rental/brandon_rent_2br"
    if key.startswith("wpg_"):
        return f"city/winnipeg/{stem}/{key[4:]}"
    return f"{stem}/{key}"


def load_series(folder: Path) -> dict[str, dict]:
    """Every series in a version folder by qualified id, either layout."""
    folder = Path(folder)
    manifest = _load(folder, "manifest.json")
    if manifest.get("layout") == LAYOUT:
        payloads = {stem: _load(folder, f"{stem}.json") for stem in SERIES_STEMS}
        payloads["national"] = _load(folder, "national.json")
        payloads["cities"] = {p.stem: _load(folder, f"city/{p.name}")
                              for p in sorted((folder / "city").glob("*.json"))}
        out = dict(iter_series(payloads))
    else:
        out = {}
        for stem in ("rates", "slos", "bcpi", "rental", "permits"):
            for key, s in _load(folder, f"{stem}.json").items():
                out[_legacy_id(stem, key)] = s
    changes = _load(folder, "target.json").get("changes") or []
    out["target/changes"] = {"dates": [c["date"] for c in changes],
                             "values": [c.get("rate") for c in changes],
                             "available": [c.get("available") for c in changes]}
    return out


def load_benchmarks(folder: Path) -> dict[str, object]:
    """Every stored benchmark figure in a version folder by key
    (benchmarks.flatten); empty for a version without benchmarks."""
    from ed import benchmarks
    root = Path(folder) / "benchmarks"
    if not (root / "index.json").exists():
        return {}
    index = _load(root, "index.json")
    industries = {i["slug"]: _load(root, f"{i['slug']}.json") for i in index["industries"]}
    out = benchmarks.flatten({"index": index, "industries": industries})
    for year, meta in (index.get("years") or {}).items():
        out[f"release/{year}"] = meta.get("available")
    # The dates the page actually uses (manifest), kept apart from the index's.
    path = Path(folder) / "manifest.json"
    manifest = (json.loads(path.read_text(encoding="utf-8")).get("benchmarks") or {}) if path.exists() else {}
    for year, date in (manifest.get("available") or {}).items():
        out[f"shown/{year}"] = date
    return out


def benchmark_preservation_problems(old: Path, new: Path) -> list[str]:
    """A rebuild may add benchmark years, provinces or industries, but may not
    change or drop a figure, a NAICS code or a release date the old version had."""
    was, now = load_benchmarks(old), load_benchmarks(new)
    out = []
    for key, value in was.items():
        if key not in now:
            out.append(f"benchmarks {key}: removed")
        elif now[key] != value:
            out.append(f"benchmarks {key}: {value} -> {now[key]}")
    return out


def benchmark_diff(old: Path | None, new: Path) -> list[str]:
    was = load_benchmarks(old) if old is not None else {}
    now = load_benchmarks(new)
    if not was and not now:
        return []
    added = sorted(set(now) - set(was))
    removed = sorted(set(was) - set(now))
    changed = sorted(k for k in set(was) & set(now) if was[k] != now[k])
    if not (added or removed or changed):
        return ["Benchmarks: no changes."]
    lines = [f"Benchmarks: {len(added)} figures added, {len(changed)} changed, {len(removed)} removed."]
    lines += [f"benchmarks {k}: {was[k]} -> {now[k]}" for k in changed[:10]]
    lines += [f"benchmarks {k}: removed" for k in removed[:10]]
    return lines


def last_date(series: dict) -> str | None:
    """Last date that carries a value; trailing no-value days do not count."""
    pairs = zip(reversed(series.get("dates") or []), reversed(series.get("values") or []))
    return next((d for d, v in pairs if v is not None), None)


def _compare(old: dict, new: dict) -> list[str]:
    notes = []
    if old.get("vector") != new.get("vector"):
        notes.append(f"vector {old.get('vector')} -> {new.get('vector')}")
    if old.get("segments") != new.get("segments"):
        notes.append(f"segments {old.get('segments')} -> {new.get('segments')}")
    if old.get("introduced") != new.get("introduced"):
        notes.append(f"first released {old.get('introduced')} -> {new.get('introduced')}")
    was, now = last_date(old), last_date(new)
    if was != now:
        notes.append(f"through {now} (was {was})")
    added = sorted(set(new.get("dates") or []) - set(old.get("dates") or []))
    if added:
        notes.append(f"{len(added)} dates added ({added[0]} to {added[-1]})")
    o = dict(zip(old.get("dates") or [], zip(old.get("values") or [], old.get("available") or [])))
    n = dict(zip(new.get("dates") or [], zip(new.get("values") or [], new.get("available") or [])))
    common = sorted(set(o) & set(n))
    values = [d for d in common if o[d][0] != n[d][0]]
    avail = [d for d in common if o[d][1] != n[d][1]]
    if values:
        shown = ", ".join(f"{d}: {o[d][0]} -> {n[d][0]}" for d in values[:5])
        notes.append(f"{len(values)} values changed ({shown}{', ...' if len(values) > 5 else ''})")
    if avail:
        notes.append(f"{len(avail)} available dates changed (first {avail[0]}: {o[avail[0]][1]} -> {n[avail[0]][1]})")
    gone = sorted(set(o) - set(n))
    if gone:
        notes.append(f"{len(gone)} dates removed (first {gone[0]})")
    return notes


def preservation_problems(old: Path, new: Path) -> list[str]:
    """What a rebuild of a published version may not do (decision 0014): change
    a value or drop a date that the old version had. Adding older dates and
    moving an availability date are reported by diff() but allowed; the
    policy-rate baseline (the first change, which moves with the start date)
    is not compared."""
    old_series, new_series = load_series(old), load_series(new)
    out = []
    for qid, o in old_series.items():
        if qid == "target/changes":
            continue
        n = new_series.get(qid)
        if n is None:
            out.append(f"{qid}: removed")
            continue
        nv = dict(zip(n.get("dates") or [], n.get("values") or []))
        for d, v in zip(o.get("dates") or [], o.get("values") or []):
            if d not in nv:
                out.append(f"{qid} {d}: date removed")
            elif nv[d] != v:
                out.append(f"{qid} {d}: {v} -> {nv[d]}")
    old_changes = _load(old, "target.json").get("changes") or []
    new_changes = {(c["date"], c["rate"]) for c in _load(new, "target.json").get("changes") or []}
    for c in old_changes[1:]:
        if (c["date"], c["rate"]) not in new_changes:
            out.append(f"target: change {c['date']} to {c['rate']} removed")
    return out


def diff(old: Path | None, new: Path) -> str:
    """Plain-text summary of what changed from `old` to `new`, per series:
    vector ids, coverage, changed values and availability, and series added or
    removed. Either folder may be staged; either layout is read."""
    new_series = load_series(new)
    lines = [f"Version {Path(new).name.strip('.').removesuffix('.tmp')}"]
    if old is None:
        lines.append(f"First version: {len(new_series)} series.")
        lines += benchmark_diff(None, new)
        return "\n".join(lines)
    old_series = load_series(old)
    lines.append(f"Compared with {Path(old).name}.")
    added = sorted(set(new_series) - set(old_series))
    removed = sorted(set(old_series) - set(new_series))
    if added:
        lines.append(f"{len(added)} series added (for example {', '.join(added[:3])})")
    for qid in removed:
        lines.append(f"{qid}: removed")
    for qid in sorted(set(old_series) & set(new_series)):
        notes = _compare(old_series[qid], new_series[qid])
        if notes:
            lines.append(f"{qid}: " + "; ".join(notes))
    if len(lines) == 2 and not added and not removed:
        lines.append("No changes.")
    lines += benchmark_diff(old, new)
    return "\n".join(lines)
