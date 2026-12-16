"""Command line: `python -m ed refresh`."""

from __future__ import annotations

import argparse
import datetime as dt
import shutil
import sys
from pathlib import Path

from ed import benchmarks, cities, config, docs, validate, version
from ed.rates import auctions, boc, statcan
from ed.sources import SOURCES, notices

SITE_DIR = Path(__file__).resolve().parents[2] / "site"
_last = version.last_date


def _latest_through(series: list[dict]) -> str | None:
    """The earliest last date among a source's series, so a lagging series
    is not hidden behind a fresher sibling."""
    dates = [_last(s) for s in series]
    if not dates or None in dates:
        return None
    return min(dates)


def build(log) -> dict:
    log("Fetching Bank of Canada Valet series")
    rates = boc.fetch()
    slos = boc.fetch_slos()
    log("Fetching Statistics Canada tables")
    if config.FIN_TABLE:
        rates.update(statcan.fetch_stem("rates"))
    else:
        log("Skipping table 10-10-0122-01 (withheld, decision 0009)")
    if config.AUCTION_YIELDS:
        log("Fetching Government of Canada auction results")
        rates.update(auctions.fetch())
    else:
        log("Skipping Government of Canada auction yields (withheld, decision 0010)")
    local = statcan.fetch_local()
    out = {
        "rates": rates,
        "target": boc.target_changes(rates["policy"]),
        "slos": slos,
        "national": local["national"],
        "cities": local["cities"],
    }
    if config.BENCHMARKS:
        out["benchmarks"] = benchmarks.build(log)
    return out


def _benchmark_manifest(bench: dict, generated: dt.date) -> dict:
    """The manifest's benchmark entry: the data years offered and when each
    was first released, so the page can pick the year current on a date."""
    years = bench["index"]["years"]
    released = {y: m["available"] for y, m in years.items() if m["available"] <= generated.isoformat()}
    return {"years": sorted(released), "available": released,
            "industries": [i["slug"] for i in bench["index"]["industries"]]}


def required_series() -> set[str]:
    """Series every enabled switchable source must deliver."""
    keys: set[str] = set()
    if config.FIN_TABLE:
        keys |= set(statcan.SPECS["rates"])
    if config.AUCTION_YIELDS:
        keys |= set(auctions.SERIES)
    return {f"rates/{k}" for k in keys}


def _survey_span(series: list[dict]) -> tuple[str, str] | None:
    """First and last survey date across the published CMHC series."""
    dates = [d for s in series for d in s["dates"]]
    return (min(dates), max(dates)) if dates else None


def refresh(args, log=print, builder=build, checker=validate.check) -> Path:
    site_dir = Path(args.site_dir)
    replace = getattr(args, "replace", False)
    backup_root = Path(getattr(args, "backup_dir", None) or config.BACKUP_DIR)
    for note in version.recover(site_dir, backup_root):
        log(f"Recovered from an interrupted refresh: {note}")
    ver = args.version or dt.date.today().strftime("%Y-%m")
    previous = version.existing(site_dir)
    if ver in previous:
        if not replace:
            raise SystemExit(f"Version {ver} already exists. Versions are never rewritten "
                             "(before launch, --replace rebuilds the latest).")
        if config.VERSIONS_FROZEN:
            raise SystemExit(f"Version {ver} exists and versions are frozen (decision 0006).")
        if ver != previous[0]:
            raise SystemExit(f"Only the latest version, {previous[0]}, may be replaced.")
    elif previous and ver < previous[0]:
        raise SystemExit(f"Version {ver} is older than the latest, {previous[0]}. "
                         "New versions must come after it.")

    payloads = builder(log)
    generated = dt.date.today()
    switched = (validate.withheld_problems(payloads, config.withheld_sources())
                + validate.missing_problems(payloads, required_series()))
    if switched:
        raise SystemExit("Refresh stopped; nothing was written.\n" + "\n".join(f"- {p}" for p in switched))
    checker(payloads, generated)
    bench = payloads.get("benchmarks")
    if bench:
        found = benchmarks.problems(bench)
        if found:
            raise SystemExit("Refresh stopped; nothing was written.\n" + "\n".join(f"- {p}" for p in found[:40]))
        odd = sum(1 for rows in bench["industries"].values() for g in rows.values() for s in g.values()
                  for e in s.values() if benchmarks.outside_ranges(benchmarks.unpack(e)))
        if odd:
            log(f"Benchmarks: {odd} rows have a size group's average revenue outside its range "
                "(as ISED published them; the page notes each one).")
    # Coverage and source notes come from the series actually published, so a
    # withheld source has neither a date nor a citation.
    all_series = dict(version.iter_series(payloads))
    by_source: dict[str, list[dict]] = {}
    for s in all_series.values():
        by_source.setdefault(s["source"], []).append(s)
    used = set(by_source) | ({benchmarks.SOURCE} if bench else set())
    payloads["manifest"] = {
        "generated": generated.isoformat(),
        "built": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "cities": cities.manifest_list(),
        "default_city": cities.DEFAULT,
        "data_through": {src: _latest_through(series) for src, series in by_source.items()
                         if src in SOURCES},
        "series_through": {qid: _last(s) for qid, s in all_series.items()},
        "sources": {src: note for src, note in SOURCES.items() if src in used},
        "notices": notices(used, _survey_span(by_source.get("cmhc", []))),
    }
    if bench:
        payloads["manifest"]["benchmarks"] = _benchmark_manifest(bench, generated)
    staged = version.stage(ver, payloads, site_dir)
    log(f"Staged {ver}: {version.folder_size(staged):,} bytes")
    old = version.versions_dir(site_dir) / (ver if ver in previous else previous[0]) if previous else None
    log(version.diff(old, staged))
    if replace and ver in previous:
        kept = version.preservation_problems(old, staged) + version.benchmark_preservation_problems(old, staged)
        if kept and not getattr(args, "allow_changes", False):
            shutil.rmtree(staged)
            raise SystemExit(f"Refresh stopped: rebuilding {ver} would change {len(kept)} published "
                             "values; nothing was written. Review them and rerun with --allow-changes "
                             "if they are Statistics Canada, Bank of Canada or ISED revisions.\n"
                             + "\n".join(f"- {p}" for p in kept[:20]))
    try:
        folder = version.promote(staged, ver, site_dir, replace=replace,
                                 frozen=config.VERSIONS_FROZEN, backup_root=backup_root)
    except BaseException:
        if staged.exists():
            shutil.rmtree(staged)
        raise
    log(f"Published {ver}; site/data is {version.folder_size(version.versions_dir(site_dir).parent):,} bytes")
    return folder


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ed")
    sub = parser.add_subparsers(dest="command", required=True)
    r = sub.add_parser("refresh", help="Build a new data version.")
    r.add_argument("--version", help="YYYY-MM; defaults to this month.")
    r.add_argument("--site-dir", default=str(SITE_DIR))
    r.add_argument("--replace", action="store_true",
                   help="Rebuild the latest version in place (only while config.VERSIONS_FROZEN is False).")
    r.add_argument("--allow-changes", action="store_true",
                   help="With --replace: accept changed published values (source revisions).")
    sub.add_parser("docs", help="Build site/methodology.html from docs/methodology.md.")
    args = parser.parse_args(argv)
    if args.command == "docs":
        print(docs.build())
    else:
        refresh(args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
