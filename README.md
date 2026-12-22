# Effective Date Canada

Effective Date Canada shows real estate market conditions in 15 Canadian cities as of the first of a chosen month, from January 1, 2010 on, with national rates and lending conditions. Every figure is one that was published by the effective date, from a public primary source, with a source line.

It is a Canadian adaptation of [Effective Date](https://github.com/justincgohn/effective-date) by Justin C Gohn (MIT licence).

## Who it is for

Appraisers, lenders, assessors and lawyers who need a dated view of a local market, with links to the original sources.

## What it holds

- Rates: Bank of Canada target for the overnight rate, CORRA, prime, the 5-year posted mortgage rate, the 3-month Treasury bill and Government of Canada benchmark yields. The Treasury bill and yields are withheld until the Bank of Canada grants permission (decision 0009). Government of Canada bond and Treasury bill auction yields are built but switched off until the Bank confirms they fall under its terms of use (decision 0010).
- Lending conditions: the Bank of Canada Senior Loan Officer Survey (business lending).
- Cities: Victoria, Vancouver, Calgary, Edmonton, Saskatoon, Regina, Winnipeg (the default), London, Toronto, Ottawa (Ontario part), Montréal, Québec, Moncton, Halifax and St. John's (decision 0012).
- Construction cost: Statistics Canada building construction price indexes for the city, by building type, against the 15-CMA composite.
- Rental market: CMHC vacancy and two-bedroom rents for the city (and Brandon rents with Winnipeg).
- Commercial rents: Statistics Canada's commercial rents services price index for the city, or its province where there is no city index, and for Canada by building type.
- Building permits: 12-month permit values for the city's CMA, by category.
- Expense benchmarks: ISED Financial Performance Data for 13 business-value industries (hotels, motels, RV parks, gas stations, bowling, golf, skiing, marinas, movie theatres, nursing and retirement homes, car washes and self-storage), by province, 2016 data on (decision 0015).

There are no cap rates, sale prices, commercial vacancy or loan terms. See `docs/decisions/0001-no-cap-rate.md`.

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

The command pulls every source, writes a new folder at `site/data/v/YYYY-MM/` and prints which series moved. It never edits an older version. Until lock-in, `python -m ed refresh --replace` rebuilds the latest version in place and lists every changed value (decision 0006).

Then:

1. Read the change summary. Spot-check the policy rate against the Bank of Canada's announcements, and, for Winnipeg and at least two other cities, the office construction index, permits and commercial rents against the Statistics Canada table viewer.
2. Add a dated entry to `CHANGELOG.md`.
3. If `docs/methodology.md` changed, run `python -m ed docs` to rebuild `site/methodology.html`.
4. Commit and push to `main`. GitHub Actions publishes `site/` to Pages.

## Before going public

- The site is for reference and is not meant to be cited: every page asks readers to cite the original sources, and printouts carry the data version but no name or link.
- Decision 0009: the Treasury bill and Government of Canada yields stay withheld unless the Bank of Canada grants permission. To restore them, follow the steps in the decision.
- Decision 0010: the auction yields stay off (`AUCTION_YIELDS = False`) until the Bank of Canada confirms they fall under its terms of use, or you decide to rely on the terms. Turning them on takes effect at the next refresh.
- History: done. On December 15, 2026 the development history moved to the private repository `effective-date-canada-archive`, which holds the withheld yields and must never be made public. This repository starts from a single new commit. Never push the archive's branches here.
- Launch: done. The repository is public and GitHub Pages publishes `site/`.
- Lock-in: when the design is settled, set `config.VERSIONS_FROZEN = True` and remove `--replace` from these instructions. From then a linked version never changes.

## Licence

Code is MIT. Data keeps each publisher's terms. See `LICENSE` and `docs/data-sources.md`.
