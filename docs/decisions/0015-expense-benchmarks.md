# 0015. Expense benchmarks from ISED Financial Performance Data

Date: 2026-12-16

## Context

Appraisers valuing a going-concern property (a hotel, golf course, retirement home or gas station) test the operator's statements against what similar businesses spend. Canada has no public operating-expense survey for income properties, but Innovation, Science and Economic Development Canada (ISED) publishes Financial Performance Data: average small-business income statements by industry, province and incorporation status, built by Statistics Canada from CRA T1 and T2 returns. Each data year is an open data record under the Open Government Licence - Canada. The figures describe businesses, not properties, so they suit business-value properties and not market rent or NOI analysis.

A Codex review of the plan (2026-12-16) raised 22 points, all accepted; the main ones are below.

## Decision

- Thirteen industries, chosen by Jason: hotels (721111), motels (721114), RV parks and campgrounds (721211), gas stations with convenience stores (447110 to 2021, 457110 from 2022), bowling centres (713950), golf courses (713910), skiing facilities (713920), marinas (713930), movie theatres (512130), nursing care facilities (623110), retirement homes with care (623310), car washes (811192) and self-storage (531130). Each industry's page states its NAICS code for the year shown and Statistics Canada's main exclusions.
- Businesses with $30,000 to $5 million of revenue, as percentages of revenue only. All businesses by default; incorporated and unincorporated on request. Canada, the ten provinces and three territories.
- Figures are shown as ISED published them. A suppressed cell shows "x"; nothing is derived, filled from another status or geography, or turned into dollars. A view with nothing published says so and links to published alternatives. Where every figure in a row is suppressed, the grades and shares reporting that ISED still lists are dropped.
- Data years 2016 to 2024, all with the same file layout. The pipeline checks the layout by column name and the item identities (cost of sales, operating expenses, total, total plus profit equals 100) on published cells, within rounding tolerances measured on the files.
- A data year is offered from its proven release: the first archived copy (Internet Archive) of ISED's tool page naming that year as available, whose previous copy named the year before. The evidence URL is kept with the year. The open data catalogue's dates are recorded for audit only: some predate the files, and all were modified in September 2026. 2016 is inferred from a notice for the $5M to $20M range, two days after the $30K to $5M files were dated.
- The rent row reads "Rent (land, buildings, machinery and equipment)", as ISED defines it. Property taxes are not separate; ISED counts them in other expenses.
- The page offers the newest year released by the effective date, and older years on request, and states the year's age. A subject's revenue highlights its size group; revenue outside $30,000 to $5 million gets none.

## Consequences

- The data version grows by 1.7 MB, to 3.4 MB, inside the 8 MB budget.
- A release can show a little later than it happened, never earlier. Years before 2016 exist (Internet Archive has 2014 and 2015 files) but are not loaded.
- Small provinces and territories are often suppressed, especially for the less common industries; the page then points to Canada or another business type.
- The rebuild of a version may add years, provinces or industries, but stops if it would change or drop a published figure, the item order, a NAICS code or a release date. `--allow-changes`, meant for reviewed source revisions, lifts this check as it does for the other series.
