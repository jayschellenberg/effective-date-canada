# 0006. Frozen monthly data versions

Date: 2026-12-12

## Context

Agencies revise series: Statistics Canada revises permits and construction price indexes, and CMHC data can change. A citation to a number must keep showing that number.

## Decision

Each refresh writes a new folder, `site/data/v/YYYY-MM/`. It never edits an older folder. Links carry `v=YYYY-MM`. A link with no version opens the latest. A month that is not yet over is labeled Preliminary.

## Consequences

- A cited link always shows the cited numbers.
- A quiet note appears when a newer version exists.
- The repo grows with each refresh.
- Fixing an error means a new version, not an edit.
