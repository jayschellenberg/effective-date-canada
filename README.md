# Effective Date Canada

Effective Date Canada shows Winnipeg real estate market conditions as of a chosen month, from December 2016 on, with national rates and lending conditions. Every figure is one that was published by the effective date, from a public primary source, with a source line. It starts with Winnipeg; Statistics Canada and CMHC publish the same tables for other cities, so others can be added.

It is a Canadian adaptation of [Effective Date](https://github.com/justincgohn/effective-date) by Justin C Gohn (MIT licence).

## Who it is for

Appraisers, lenders, assessors and lawyers who need a dated, citable view of the market for a Winnipeg effective date.

## What it holds

- Rates: Bank of Canada target for the overnight rate, CORRA, prime, the 5-year posted mortgage rate, the 3-month Treasury bill and Government of Canada benchmark yields. The Treasury bill and yields are withheld until the Bank of Canada grants permission (decision 0009). Government of Canada bond and Treasury bill auction yields are built but switched off until the Bank confirms they fall under its terms of use (decision 0010).
- Lending conditions: the Bank of Canada Senior Loan Officer Survey (business lending).
- Construction cost: Statistics Canada building construction price indexes for Winnipeg, by building type, against the 15-CMA composite.
- Rental market: CMHC vacancy for Winnipeg and two-bedroom rents for Winnipeg and Brandon.
- Building permits: 12-month permit values for the Winnipeg CMA, by category.

There are no cap rates, sale prices, commercial vacancy, loan terms or expense benchmarks. See `docs/decisions/0001-no-cap-rate.md`.

## Layout

- `site/` is the published site: plain HTML, CSS and ES modules, no build step.
- `pipeline/` is the Python data pipeline (standard library only). It runs offline, by hand.
- `docs/` holds the methodology, data sources and decision records.

## Run the tests

```
python -m pytest
node --test site/tests/*.test.mjs
```

## Refresh the data

Once a month:

```
python -m ed refresh
```

(From the repo root; `pyproject.toml` puts `pipeline/` on the path for pytest. To run the module directly, set `PYTHONPATH=pipeline`.)

The command pulls every source, writes a new frozen folder at `site/data/v/YYYY-MM/` and prints which series moved. It never edits an older version.

Then:

1. Read the change summary. Spot-check the policy rate against the Bank of Canada's announcements, the Winnipeg office construction index and Winnipeg permits against the Statistics Canada table viewer.
2. Add a dated entry to `CHANGELOG.md`.
3. If `docs/methodology.md` changed, run `python -m ed docs` to rebuild `site/methodology.html`.
4. Commit and push to `main`. GitHub Actions publishes `site/` to Pages.

## Before going public

- Set `SITE_URL` and `BYLINE` in `site/js/cite.js`.
- Decision 0009: the Treasury bill and Government of Canada yields stay withheld unless the Bank of Canada grants permission. To restore them, follow the steps in the decision.
- Decision 0010: the auction yields stay off (`AUCTION_YIELDS = False`) until the Bank of Canada confirms they fall under its terms of use, or you decide to rely on the terms. Turning them on takes effect at the next refresh.
- History: done. On December 15, 2026 the development history moved to the private repository `effective-date-canada-archive`, which holds the withheld yields and must never be made public. This repository starts from a single new commit. Never push the archive's branches here.
- To launch: make this repository public, set Settings, Pages, Source to GitHub Actions, and enable the "Publish site" workflow (it is disabled until then).

## Licence

Code is MIT. Data keeps each publisher's terms. See `LICENSE` and `docs/data-sources.md`.
