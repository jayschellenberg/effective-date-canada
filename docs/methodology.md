# Methodology

This page says how every figure on Effective Date Canada is built. The site covers 15 census metropolitan areas (Victoria, Vancouver, Calgary, Edmonton, Saskatoon, Regina, Winnipeg, London, Toronto, Ottawa (Ontario part), Montréal, Québec, Moncton, Halifax and St. John's): local construction, rental, commercial rent and permit data for each, with national rates and lending conditions. These are the cities found in all of Statistics Canada's local tables the site uses (decision 0012). It is written for appraisers, lenders, assessors and lawyers who need to cite a figure and defend it.

The site page `site/methodology.html` is generated from `docs/methodology.md` by `python -m ed docs`, so the two always match. Endpoints, series codes and reuse terms are in `docs/data-sources.md`.

## Dates and versions

### The effective date

The effective date is the first day of a month: "as of December 1, 2026" shows every figure published on or before December 1, 2026 (decision 0013). Dates run from January 1, 2017 to the first of the month the data was built, so a chosen date is always in the past when the data is built. A link carries the city, the date, the property type and the data version: `?city=<slug>&date=YYYY-MM-01&type=<slug>&v=YYYY-MM`. A link with a bare month (`date=2026-11`) is read as the first of that month, with a note.

With no date in the link, the page opens the latest date. With no city, it opens Winnipeg.

### How each source is dated

Every value is the latest observation published on or before the effective date (see the next section). This table gives the reference date each observation is stored on.

| Source | Date stored | Example |
|---|---|---|
| Target for the overnight rate, CORRA | The business day of the observation | 2026-12-10 |
| Prime rate, 5-year conventional mortgage rate | The Wednesday of the weekly observation | 2026-12-09 |
| Government of Canada yields, 3-month Treasury bill (withheld pending permission; see decision 0009) | The last Wednesday of the month, the day the values are taken | November 2026 is stored as 2026-11-25 |
| Government of Canada bond and Treasury bill auctions (withheld pending confirmation; see decision 0010) | The auction date | The 10-year bond auction of December 10, 2026, is stored as 2026-12-10 |
| Senior Loan Officer Survey | The quarter end | The third-quarter 2026 survey, dated 2026-07-01 by the Bank, is stored as 2026-09-30 |
| Building construction price indexes | The quarter end | The third quarter of 2026 is stored as 2026-09-30 |
| CMHC vacancy rate and average rents | October 31 of the survey year | The October 2025 survey is stored as 2025-10-31 |
| Building permits | The last day of the month | October 2026 is stored as 2026-10-31 |
| Commercial rents services price index | The last day of the month | September 2026 is stored as 2026-09-30 |

The "as of" date in the summary is the date of the CORRA observation used: the last business day with a value on or before the effective date.

### When a figure counts as published

A figure is shown for an effective date only once it counts as published by that date, so the page never shows a number before it was public. Each observation carries an availability date, set by these rules:

| Source | Availability date |
|---|---|
| Target for the overnight rate | The day of the change, which is not before the Bank's announcement. Valet records each new target from the day after the announcement: the increase announced on December 9, 2026 appears on December 10, so the chart's tick for it is on December 10. This only matters when the effective date is an announcement day |
| CORRA | The day after the observation |
| Prime rate, 5-year conventional mortgage rate | Seven days after the weekly observation |
| Government of Canada yields, Treasury bill (withheld pending permission; see decision 0009) | The earlier of Statistics Canada's latest release date for the value and 45 days after the last Wednesday |
| Government of Canada bond and Treasury bill auctions | The day after the auction |
| Senior Loan Officer Survey | The Bank's release date where known (each quarter through 2019, and the third quarter of 2026, released November 20, 2026); otherwise the last day of the second month after the quarter |
| Building construction price indexes | The earlier of Statistics Canada's latest release date and 75 days after the quarter end |
| Building permits | The earlier of Statistics Canada's latest release date and 75 days after the month end |
| Commercial rents services price index | The earlier of Statistics Canada's latest release date and 240 days after the month end. The index comes out two quarters at a time, about 150 to 210 days after the oldest month in the release |
| CMHC vacancy rate and average rents | The date Statistics Canada loaded the survey into its tables |

Statistics Canada gives a release date for each value, but it is the latest release, revisions included: every 2018 to 2024 permit value now carries a June 2025 date. The first release is not kept. For tables that are revised, the site therefore takes the earlier of that date and a deliberately late estimate of the first release, well past the usual lag (yields about 2 days, construction prices about 30, permits about 40). The cost is that a figure can appear on the page a month or more after it really came out. Both are on or after the true first release. The estimates are conservative judgments, not published dates: a figure can appear on the page somewhat later than it really came out, and an unusually late first release could exceed an estimate. Each refresh checks the newest value of every Statistics Canada series, whose release date is its first, and stops if it came out later than the estimate allows. For the commercial rents index, which releases several months at once, every month in the newest release is checked.

The CMHC tables are not revised, so their release date is used as it stands. Statistics Canada has loaded the October survey from late November to, in 2024, June of the following year. CMHC's own reports usually come out earlier, in December or January, so for an effective date between the two the page shows the previous year's survey even though CMHC had published the newer one. Check CMHC's Rental Market Report when that matters.

Figures are shown at their current revised values, not as first published. Each version keeps the values as they stood when it was built, so a link to a version shows the same numbers later.

### Versions

Each monthly refresh writes a new folder, `site/data/v/YYYY-MM/`. A link with `v=` shows that version's numbers. A link to an older version shows a note that a newer version exists.

The site is in development and nobody relies on it yet, so for now the latest version may be rebuilt in place (`python -m ed refresh --replace`). The refresh lists every value that changed before it replaces the folder. From lock-in, versions are frozen: a refresh never edits an existing folder, and a link with `v=` always shows the same numbers (decision 0006).

## Written summary

The summary is written by fixed rules, not by a person or a language model. Every number in it is read from the same values the exhibits show.

- Direction words: "up" or "down" when a change rounds to 5 basis points or more, otherwise "unchanged".
- "Sharply" when a 12-month change is 100 basis points or more.
- The lending sentence says "little net change" when the balance of opinion is within 2.5 points of zero; 2.5 or more either way is net tightening or easing.
- A streak sentence ("for the third straight quarter") when the Senior Loan Officer Survey shows net tightening, or net easing, by that same test for 3 or more quarters in a row. A quarter of little net change ends a streak.
- Building permit values are summed over the 12 months ending with the latest published month, and compared with the 12 months before. A window with a missing month is not reported.
- When Government of Canada benchmark yields are shown, they are last-Wednesday monthly values and the summary names the Wednesday used.
- When no benchmark yield has a value but auction yields are shown, the summary gives the latest 10-year bond auction on or before the date the rates are read, with its auction date. Its 12-month change compares it with the latest 10-year auction on or before the same date a year earlier, and is left out when that auction was more than 45 days before it.
- A sentence whose value is missing is left out.

## Property type

The property type picks which series leads the construction and permit exhibits and the summary. It does not filter the rates or the lending survey, which are not published by property type.

| Property type | Construction price index | Building permits |
|---|---|---|
| All property types | Non-residential buildings | All permits |
| Multifamily | High-rise apartment building | Residential |
| Office | Office building | Commercial |
| Retail | Shopping centre | Commercial |
| Industrial | Warehouse | Industrial |
| Institutional | School | Institutional and governmental |

## Rates

The target for the overnight rate, CORRA, the chartered bank prime rate and the 5-year conventional mortgage rate come from the Bank of Canada's Valet service. The 5-year mortgage rate is the typical posted rate at the major chartered banks, not a negotiated rate.

Government of Canada benchmark bond yields and the 3-month Treasury bill are not shown for now. Statistics Canada table 10-10-0122-01, which carries them, is Bank of Canada material that Statistics Canada's Open Licence does not cover, and the Bank of Canada has been asked for permission to republish it. If permission is given, the site will show the monthly values taken on the last Wednesday of each month. The Bank's daily benchmark yields are CanDeal data that the Bank says may not be redistributed, so they will not be shown. See decision 0009.

Government of Canada auction yields can be shown in their place: the average yield at the latest auction of the 3-month Treasury bill and of new 2-, 5- and 10-year bonds, each with its auction date. The Bank of Canada runs the auctions and publishes the results without a third-party note; the Bank has been asked to confirm they fall under its terms of use, and they are not shown until then. An auction yield is the yield on one bond on one day, not a daily market rate. Treasury bills are auctioned every two weeks, but the 10-year bond only four or five times a year before 2020, so the figure can be months old; its date is always shown. Auctions are read on the same date as CORRA, the end of the chart, and the chart draws the 10-year auctions as dots. See decision 0010.

The change column compares each rate with its value a year earlier. Monthly yields are compared with the same month a year before, whichever Wednesday it fell on; daily and weekly rates with the last value on or before the same date a year before; auction yields with the latest auction of the same term on or before the same date a year before, if it was held no more than 45 days earlier. Quarterly and annual series elsewhere on the page compare the same quarter or survey a year before. When that value is missing, no change is shown.

## Lending conditions

The Bank of Canada's Senior Loan Officer Survey asks major lenders each quarter how their business lending conditions changed. The balance of opinion is the weighted share of institutions reporting tighter conditions less the share reporting easier ones. A positive number is net tightening. The site shows the overall measure and its price and non-price parts.

The survey covers business lending in general: small business, commercial and corporate. It is not specific to commercial real estate, and Canada publishes no public survey that is.

## Construction cost

Statistics Canada's building construction price indexes measure the price contractors charge to build a fixed set of model buildings. The site shows the city's census metropolitan area index for each building type, all trade divisions combined, and the 12-month change for the same building type in the 15-CMA composite for comparison, when both are for the same quarter. The chart rebases each index to 100 at its first value in the five years shown.

The indexes start at different times: in 1981 for Halifax, Montréal, Ottawa, Toronto, Calgary, Edmonton and Vancouver; in the first quarter of 2017 for Winnipeg, Saskatoon, St. John's and Moncton; and in the first quarter of 2023 for Québec, London, Regina and Victoria. Before a city's index starts, the exhibit says when it starts. The 12-month change starts a year after the index.

## Rental market

CMHC's Rental Market Survey is taken each October. The site shows the city's census metropolitan area vacancy rate for privately initiated apartment structures of six units and over, and the average two-bedroom rent in the same structures (for Winnipeg, Brandon's rent too). The vacancy change is in percentage points; the rent change is a percent. The summary quotes the rent with the vacancy rate only when both come from the same October survey.

## Commercial rents

Statistics Canada's commercial rents services price index (table 18-10-0255-01) tracks the rent for the same office, retail and industrial space over time, monthly, with 2019 = 100. The site shows the city's index for all building types and, for comparison, Canada's index for all types, office, retail and industrial. Building types are published for Canada only, so with office, retail or industrial selected the national line for that type leads the exhibit and the summary.

Statistics Canada publishes no index for Moncton, London, Regina or Victoria. For those cities the site shows the province's index (New Brunswick, Ontario, Saskatchewan, British Columbia), and the exhibit, summary, source line and citation say so.

The index starts in January 2019, so its 12-month change starts in January 2020. It is released two quarters at a time, five to seven months after the month.

## Building permits

Statistics Canada's monthly building permit table gives the value of permits issued in the city's census metropolitan area by type of building. Values are in current dollars, not seasonally adjusted, for all types of work. The site sums the 12 months ending with the latest published month on or before the effective date, so one large project does not swing the figure. The table starts in January 2018, so the first 12-month total is for December 2018.

Non-residential is the sum of commercial, industrial and institutional and governmental.

## Coverage and limits

- The site reports public data. It is not an appraisal and does not replace an appraiser's own market analysis.
- There is no capitalization rate, sale price or commercial vacancy series. Canada has no public primary source for them; the private surveys that publish them cannot be redistributed. See decision 0001.
- There are no loan terms, and no operating expense benchmarks yet. Canada has no public loan-level commercial mortgage disclosure like the U.S. SEC's Form ABS-EE filings.
- Rental data covers purpose-built apartments in structures of six units and over. It does not cover condominiums, secondary rentals or houses.
- Brandon rents come from CMHC's survey of centres of 10,000 people and over. Brandon has no vacancy series in the census metropolitan area table.
- Ottawa is the Ontario part of the Ottawa–Gatineau census metropolitan area in every table, because the construction and commercial rent tables publish only that part.
- Provinces are not offered: the construction price and permit tables the site uses are published by census metropolitan area, not by province.

## Sources

| Source key | Publisher | What | Reuse terms |
|---|---|---|---|
| `boc` | Bank of Canada | Target for the overnight rate, CORRA, prime rate, 5-year conventional mortgage rate | Bank of Canada terms of use: free reuse with attribution, no endorsement implied |
| `slos` | Bank of Canada | Senior Loan Officer Survey | Bank of Canada terms of use |
| `auction` | Bank of Canada | Government of Canada bond and Treasury bill auction results: withheld | Bank of Canada terms of use, pending the Bank's confirmation (decision 0010) |
| `fin` | Statistics Canada, table 10-10-0122-01 (Bank of Canada data) | Government of Canada yields, Treasury bill: withheld | Not covered by the Statistics Canada Open Licence; permission requested from the Bank of Canada (decision 0009) |
| `bcpi` | Statistics Canada, table 18-10-0289-01 | Building construction price indexes | Statistics Canada Open Licence |
| `cmhc` | Canada Mortgage and Housing Corporation, Rental Market Survey, from Statistics Canada tables 34-10-0127-01 and 34-10-0133-01 | Vacancy rate, average rents | CMHC Licence Agreement for the Use of Data (decision 0011) |
| `permits` | Statistics Canada, table 34-10-0292-01 | Building permits | Statistics Canada Open Licence |
| `crspi` | Statistics Canada, table 18-10-0255-01 | Commercial rents services price index | Statistics Canada Open Licence |

Figures adapted from Statistics Canada are credited "Adapted from Statistics Canada, <table>, <reference date>. This does not constitute an endorsement by Statistics Canada of this product." The rental figures are CMHC data, which Statistics Canada provides under CMHC's own licence rather than the Open Licence; they are credited "Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey, <reference date>. This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product.", and the data files carry CMHC's notice for reproductions, which says use of the figures is subject to CMHC's licence. Bank of Canada content is used under the Bank's terms of use; the changes made are that the value on or before each date is selected from the Bank's daily and weekly series, survey quarters are dated to their quarter end, and, for auction results, the latest auction of each term on or before each date is selected. The Bank does not endorse this site.

Each source line under an exhibit names the reference date of the latest figure shown from that source and the date the data was retrieved. A source with no figure on the page is not listed.

Under each source line, "Source data" links to the publisher's own copy: the Statistics Canada table, or a Bank of Canada Valet download (CSV) of the exact series the site uses. These links show on every date, so a reader can check a figure or take the data themselves.

### Short charts and figures not yet published

When a chart line starts after the chart's first date, a note under the chart says why: the source table starts then (Winnipeg's construction price index starts in the first quarter of 2017), a derived figure needs a year of data first (the first 12-month permit total is for December 2018), or this site holds the series from a later date than the source table does. When a headline figure has no value on the chosen date only because it was first published later, the summary says so and gives the first effective date that shows it. That date comes from when the figure counted as published, not from its reference period: Winnipeg's first construction 12-month change is for the first quarter of 2018 but first shows on July 1, 2018.

## Checks

- The pipeline matches each Statistics Canada series to its table and coordinate, not to the order of the answer, and checks that the geography Statistics Canada names for the series is the city (or province) expected. The tests check both.
- Each Statistics Canada series must carry the scale (units, thousands) and unit of measure expected for its table; any other code stops the refresh.
- Before a version is written, every series is checked: dates in order, a value and an availability date for each date, a minimum number of values, and a last value recent enough for its source. A failure stops the refresh and writes nothing to the site.
- Permit categories add up: residential plus non-residential equals the total, and commercial, industrial and institutional equal non-residential.
- A refresh does not fetch table 10-10-0122-01 or the auction results while they are withheld, and stops if any of their series reaches a version; a test checks that no committed version carries them. When either is turned on, a refresh stops if any of its series is missing.
- Auction results are checked as they are read: a past auction with no yield, a malformed or out-of-range value, or two auctions of one series on one day stops the refresh. The last Treasury bill auction may be at most 30 days old, the 2-year 60, the 5-year 90 and the 10-year 120.
- Before each version is committed, spot-check the policy rate and, for Winnipeg and at least two other cities, the office construction index, permits and commercial rents against the Statistics Canada table viewer, and note it in `CHANGELOG.md`.
- A version folder over 8 MB stops the refresh before it is published.
- A test builds the summary from the real data for every city and property type at several dates and checks that no figure reads NaN, null or undefined.
