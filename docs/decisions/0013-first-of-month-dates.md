# 0013. Effective dates on the first of the month

Date: 2026-12-16

## Context

The site used month ends: "as of November 30, 2026". Jason prefers the first of the month, which is common for appraisal effective dates. Nothing about the data favours either: every source is dated by its own reference period, and the page shows what was published on or before the effective date either way.

## Decision

Effective dates are the first of a month: "as of December 1, 2026" shows every figure published on or before December 1, 2026. Links carry `date=YYYY-MM-01`. A bare month (`date=2026-11`) is read as the first of that month, with a note; any other day is refused with a note. The latest date is the first of the month the version was built, so it is always in the past and the old Preliminary label is not needed. The earliest date is January 1, 2017.

## Consequences

- A date's figures are those public on its first morning; anything released later that month waits for the next date.
- Old month-end links read as the first of that month, a month earlier than before. Acceptable before lock-in (decision 0006 amendment).
- Phase 2 (history to 2010) moves the earliest date to January 1, 2010 (decision 0014).
