"""Command line: `python -m ed refresh`."""

from __future__ import annotations

import argparse
import datetime as dt
import sys
from pathlib import Path

from ed import config, docs, validate, version
from ed.rates import auctions, boc, statcan
from ed.sources import SOURCES, notices

SITE_DIR = Path(__file__).resolve().parents[2] / "site"
_last = version.last_date


def _latest_through(payload: dict) -> str | None:
    """The earliest last date among a source's series, so a lagging series
    is not hidden behind a fresher sibling."""
    dates = [_last(s) for s in payload.values()]
    if not dates or None in dates:
        return None
    return min(dates)


def build(log) -> dict[str, dict]:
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
    return {
        "rates": rates,
        "target": boc.target_changes(rates["policy"]),
        "slos": slos,
        "bcpi": statcan.fetch_stem("bcpi"),
        "rental": statcan.fetch_stem("rental"),
        "permits": statcan.fetch_stem("permits"),
    }


def required_series() -> dict[str, set[str]]:
    """Series every enabled switchable source must deliver."""
    keys: set[str] = set()
    if config.FIN_TABLE:
        keys |= set(statcan.SPECS["rates"])
    if config.AUCTION_YIELDS:
        keys |= set(auctions.SERIES)
    return {"rates": keys} if keys else {}


def _survey_span(series: dict[str, dict]) -> tuple[str, str] | None:
    """First and last survey date across the published CMHC series."""
    dates = [d for s in series.values() for d in s["dates"]]
    return (min(dates), max(dates)) if dates else None


def refresh(args, log=print, builder=build, checker=validate.check) -> Path:
    site_dir = Path(args.site_dir)
    ver = args.version or dt.date.today().strftime("%Y-%m")
    if (version.versions_dir(site_dir) / ver).exists():
        raise SystemExit(f"Version {ver} already exists. Versions are never rewritten.")
    previous = version.existing(site_dir)
    if previous and ver < previous[0]:
        raise SystemExit(f"Version {ver} is older than the latest, {previous[0]}. "
                         "New versions must come after it.")

    payloads = builder(log)
    generated = dt.date.today()
    switched = (validate.withheld_problems(payloads, config.withheld_sources())
                + validate.missing_problems(payloads, required_series()))
    if switched:
        raise SystemExit("Refresh stopped; nothing was written.\n" + "\n".join(f"- {p}" for p in switched))
    checker(payloads, generated)
    # Coverage and source notes come from the series actually published, so a
    # withheld source has neither a date nor a citation.
    by_source: dict[str, dict] = {}
    for stem in version.SERIES_FILES:
        for key, s in payloads[stem].items():
            by_source.setdefault(s["source"], {})[f"{stem}.{key}"] = s
    data_through = {src: _latest_through(by_source[src]) for src in SOURCES if src in by_source}
    series_through = {f"{stem}.{key}": _last(s)
                      for stem in version.SERIES_FILES for key, s in payloads[stem].items()}
    payloads["manifest"] = {
        "generated": generated.isoformat(),
        "data_through": data_through,
        "series_through": series_through,
        "sources": {src: note for src, note in SOURCES.items() if src in by_source},
        "notices": notices(set(by_source), _survey_span(by_source.get("cmhc", {}))),
    }
    folder = version.write(ver, payloads, site_dir)
    old = version.versions_dir(site_dir) / previous[0] if previous else None
    log(version.diff(old, folder))
    return folder


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ed")
    sub = parser.add_subparsers(dest="command", required=True)
    r = sub.add_parser("refresh", help="Build a new frozen data version.")
    r.add_argument("--version", help="YYYY-MM; defaults to this month.")
    r.add_argument("--site-dir", default=str(SITE_DIR))
    sub.add_parser("docs", help="Build site/methodology.html from docs/methodology.md.")
    args = parser.parse_args(argv)
    if args.command == "docs":
        print(docs.build())
    else:
        refresh(args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
