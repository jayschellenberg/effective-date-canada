# 0006. Frozen monthly data versions

Date: 2026-12-12

## Context

Agencies revise series: Statistics Canada revises permits and construction price indexes, and CMHC data can change. A citation to a number must keep showing that number.

## Decision

Each refresh writes a new folder, `site/data/v/YYYY-MM/`. It never edits an older folder. Links carry `v=YYYY-MM`. A link with no version opens the latest.

## Consequences

- A link with `v=` always shows the same numbers.
- A quiet note appears when a newer version exists.
- The repo grows with each refresh.
- Fixing an error means a new version, not an edit.

## Amendment, 2026-12-16: before lock-in

The site is in development and nobody relies on it yet. Until Jason says to lock in, the latest version may be rebuilt in place with `python -m ed refresh --replace`, which is allowed only while `config.VERSIONS_FROZEN` is `False` and only for the latest version. The new folder is staged, the changed values are listed, the old folder is moved to a backup outside `site/` and restored if the swap fails. At lock-in, `VERSIONS_FROZEN` becomes `True` and the rule above applies in full; the citation guarantee runs from then.

The Preliminary label is gone: effective dates are now the first of a month and always in the past when a version is built (decision 0013).
