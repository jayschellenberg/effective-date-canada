# 0009. Government of Canada yields from Statistics Canada, monthly

Date: 2026-12-13

## Context

The Bank of Canada's Valet service publishes daily Government of Canada benchmark bond yields, but marks them as CanDeal Data and Analytics data: "Commercial use, redistribution, or other reuse is not authorized by the Bank." Section 2.3 of the Bank's terms of use does not license third-party content.

Statistics Canada table 10-10-0122-01 carries monthly (last-Wednesday) benchmark yields, sourced from the Bank of Canada, with no CanDeal footnote. The Statistics Canada Open Licence covers information Statistics Canada owns or licenses; whether it extends to these Bank-sourced yields is not stated.

## Decision

The site shows monthly benchmark yields from table 10-10-0122-01 and does not read the daily Valet yields.

## Open question

Before the site is public, confirm that the monthly benchmark yields in table 10-10-0122-01 may be republished. If they may not, drop the benchmark yields and keep the 3-month Treasury bill, whose auction data the Bank produces itself, or link to the source instead of showing the values.

## Statistics Canada's answer (2026-12-15)

Asked on 2026-12-14 whether the table's monthly yields could be republished under the Open Licence. Infostats replied that information third parties hold intellectual property rights in is excluded from the Open Licence (Open Licence FAQ, question 6), that the source of this table is the Bank of Canada, and that permission must come from the owner. They referred the question to Bank of Canada Public Information (info@bankofcanada.ca, 1-800-303-1282).

Result: the Open Licence does not cover the benchmark yields. The question now goes to the Bank of Canada. Until the Bank grants permission, the benchmark yields cannot be shown on the public site.

## Decision (2026-12-15)

The site ships without table 10-10-0122-01. This replaces the 2026-12-13 decision above. The whole table is withheld, the 3-month Treasury bill included: Statistics Canada's answer named the table's source, not only the yields, so the Treasury bill is withheld as a precaution until the Bank's answer covers it.

- `FIN_TABLE = False` in `pipeline/ed/config.py`. The refresh does not fetch the table, and it stops before writing if any `fin` series reaches a payload. The manifest's sources and coverage dates are built from the series actually published, so no `fin` citation appears.
- The site shows the Treasury bill and yield rows, chart lines and summary sentence only when a data version carries them.
- Version 2026-12, never published, had its seven `fin` series and their manifest entries removed. Nothing else in it changed.
- The Bank of Canada was asked on 2026-12-15 (info@bankofcanada.ca) for permission to republish the monthly benchmark yields.

### To restore the table

1. Get permission that covers each series to be shown. The request to the Bank names the benchmark yields, not the Treasury bill. Narrow `statcan.SPECS["rates"]` to the permitted series. The 3- and 7-year yields are fetched but not shown on the page, so drop them unless they will be shown.
2. Review the attribution the permission asks for. Update the `fin` entry in `pipeline/ed/sources.py`, the credit paragraph in `site/index.html`, and the Sources table and Rates section in `docs/methodology.md`. The current `fin` entry uses the Statistics Canada "Adapted from" form, which may no longer fit.
3. Set `FIN_TABLE = True`, update the tests that assume the table is withheld, and build a new version. Rebuild `site/methodology.html`.

### Before the repository goes public

Commits before 2026-12-15 hold version 2026-12 with the yields in `rates.json`. Publish from a fresh history (a new root commit or a new repository), with no old branches or tags.

Done on 2026-12-15: the old repository was renamed `effective-date-canada-archive` (private), and `effective-date-canada` was recreated from a single new commit with no withheld data.
