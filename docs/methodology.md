# Methodology

This page says how every figure on Effective Date Canada is built. The site covers 15 census metropolitan areas (Victoria, Vancouver, Calgary, Edmonton, Saskatoon, Regina, Winnipeg, London, Toronto, Ottawa (Ontario part), Montréal, Québec, Moncton, Halifax and St. John's): local construction, rental, commercial rent and permit data for each, with national rates and lending conditions. These are the cities found in all of Statistics Canada's local tables the site uses (decision 0012). It is written for appraisers, lenders, assessors and lawyers who need to cite a figure and defend it.

The site page `site/methodology.html` is generated from `docs/methodology.md` by `python -m ed docs`, so the two always match. Endpoints, series codes and reuse terms are in `docs/data-sources.md`.

## Dates and versions

### The effective date

The effective date is the first day of a month: "as of December 1, 2026" shows every figure published on or before December 1, 2026 (decision 0013). Dates run from January 1, 2010 to the first of the month the data was built, so a chosen date is always in the past when the data is built (decision 0014). The date list is grouped by year. A link carries the city, the date, the property type and the data version: `?city=<slug>&date=YYYY-MM-01&type=<slug>&v=YYYY-MM`. A link with a bare month (`date=2026-11`) is read as the first of that month, with a note.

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
| Senior Loan Officer Survey | The Bank's release date where known (each quarter from 2016 through 2019, and the third quarter of 2026, released November 20, 2026); otherwise, including every survey before 2016, the last day of the second month after the quarter, which is later than the Bank's usual release |
| Building construction price indexes | The earlier of Statistics Canada's latest release date and 75 days after the quarter end |
| Building permits | The earlier of Statistics Canada's latest release date and 75 days after the month end |
| Commercial rents services price index | The earlier of Statistics Canada's latest release date and 240 days after the month end. Each quarterly release adds one quarter, about 50 days or more after it ends, and revises the quarter before. The table keeps only the latest date, so a quarter that has been revised shows from its revised release, about 140 to 220 days after the month |
| CMHC vacancy rate and average rents | The date Statistics Canada loaded the survey into its tables |

Statistics Canada gives a release date for each value, but it is the latest release, revisions included: every 2018 to 2024 permit value now carries a June 2025 date. The first release is not kept. For tables that are revised, the site therefore takes the earlier of that date and a deliberately late estimate of the first release, well past the usual lag (yields about 2 days, construction prices about 30, permits about 40). The cost is that a figure can appear on the page a month or more after it really came out. Both are on or after the true first release. The estimates are conservative judgments, not published dates: a figure can appear on the page somewhat later than it really came out, and an unusually late first release could exceed an estimate. Each refresh checks the newest value of every Statistics Canada series, whose release date is its first, and stops if it came out later than the estimate allows. For the commercial rents index, which releases several months at once, every month in the newest release is checked.

The CMHC tables are not revised, so their release date is used as it stands. Statistics Canada has loaded the October survey from late November to, in 2024, June of the following year. CMHC's own reports usually come out earlier, in December or January, so for an effective date between the two the page shows the previous year's survey even though CMHC had published the newer one. Check CMHC's Rental Market Report when that matters.

Some series were first published long after the periods they cover. A value is never shown before its series was first released, whatever its reference period (decision 0014):

| Series | First released | Covers from |
|---|---|---|
| Construction price indexes for Winnipeg, Saskatoon, Moncton and St. John's, and every high-rise and low-rise apartment index | May 23, 2018, with the first quarter 2018 release of the Building Construction Price Index | Q1 2017 (the 15-CMA high-rise composite from 1986) |
| Construction price indexes for Victoria, Regina, London and Québec | November 5, 2024, with the third quarter 2024 release | Q1 2023 |
| Commercial rents for Canada, all building types | July 7, 2011, the earliest release found (older releases are no longer online) | January 2006 |
| Commercial rents for cities, provinces and building types | September 10, 2020 | January 2019 |

Statistics Canada stopped its apartment construction price index in 2008 (table 18-10-0105-01) and published apartment indexes again only with the 2018 Building Construction Price Index, so no apartment index is shown before May 23, 2018. The non-residential indexes for Halifax, Montréal, Ottawa, Toronto, Calgary, Edmonton and Vancouver, and their composite, were published throughout.

Figures are shown at their current revised values, not as first published. For older dates the difference can be large: the construction indexes have since been rebased and reweighted, and in 2013 the commercial rents index was not yet on a 2019 = 100 base. The page says so under its title. The values are the ones a reader would download from the source table today, which is what a reader checking a figure will compare against. Each version keeps the values as they stood when it was built, so a link to a version shows the same numbers later.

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
| Multifamily | High-rise apartment building (from May 23, 2018; see below) | Residential |
| Office | Office building | Commercial |
| Retail | Shopping centre | Commercial |
| Industrial | Warehouse | Industrial |
| Institutional | School | Institutional and governmental |

## Rates

The target for the overnight rate, CORRA, the chartered bank prime rate and the 5-year conventional mortgage rate come from the Bank of Canada's Valet service. The rates are loaded from January 2008, so the two-year chart is full from 2010. The Bank's daily series for the target rate starts on April 21, 2009, so before April 21, 2010 the target has no 12-month change and the chart notes where the line starts. The 5-year mortgage rate is the typical posted rate at the major chartered banks, not a negotiated rate.

Government of Canada benchmark bond yields and the 3-month Treasury bill are not shown for now. Statistics Canada table 10-10-0122-01, which carries them, is Bank of Canada material that Statistics Canada's Open Licence does not cover, and the Bank of Canada has been asked for permission to republish it. If permission is given, the site will show the monthly values taken on the last Wednesday of each month. The Bank's daily benchmark yields are CanDeal data that the Bank says may not be redistributed, so they will not be shown. See decision 0009.

Government of Canada auction yields can be shown in their place: the average yield at the latest auction of the 3-month Treasury bill and of new 2-, 5- and 10-year bonds, each with its auction date. The Bank of Canada runs the auctions and publishes the results without a third-party note; the Bank has been asked to confirm they fall under its terms of use, and they are not shown until then. An auction yield is the yield on one bond on one day, not a daily market rate. Treasury bills are auctioned every two weeks, but the 10-year bond only four or five times a year before 2020, so the figure can be months old; its date is always shown. Auctions are read on the same date as CORRA, the end of the chart, and the chart draws the 10-year auctions as dots. See decision 0010.

The change column compares each rate with its value a year earlier. Monthly yields are compared with the same month a year before, whichever Wednesday it fell on; daily and weekly rates with the last value on or before the same date a year before; auction yields with the latest auction of the same term on or before the same date a year before, if it was held no more than 45 days earlier. Quarterly and annual series elsewhere on the page compare the same quarter or survey a year before. When that value is missing, no change is shown.

## Lending conditions

The Bank of Canada's Senior Loan Officer Survey asks major lenders each quarter how their business lending conditions changed. The balance of opinion is the weighted share of institutions reporting tighter conditions less the share reporting easier ones. A positive number is net tightening. The site shows the overall measure and its price and non-price parts, with ten years of quarters in the chart. The Bank's series start in 1999.

The survey covers business lending in general: small business, commercial and corporate. It is not specific to commercial real estate, and Canada publishes no public survey that is.

## Construction cost

Statistics Canada's building construction price indexes measure the price contractors charge to build a fixed set of model buildings. The site shows the city's census metropolitan area index for each building type, all trade divisions combined, and the 12-month change for the same building type in the 15-CMA composite for comparison, when both are for the same quarter. The chart rebases each index to 100 at its first value in the five years shown.

The indexes start at different times: in 1981 for Halifax, Montréal, Ottawa, Toronto, Calgary, Edmonton and Vancouver; in the first quarter of 2017 for Winnipeg, Saskatoon, St. John's and Moncton (first released May 23, 2018); and in the first quarter of 2023 for Québec, London, Regina and Victoria (first released November 5, 2024). Apartment indexes start in the first quarter of 2017 for every city and were first released May 23, 2018.

Until a city's own index has a 12-month change on the chosen date, the 15-CMA composite for the same building type leads the exhibit, the headline tile and the summary, and each says it is the composite: "Statistics Canada published no Winnipeg construction price index for new non-residential buildings by this date; across its 15-city composite, prices rose ...". The chart adds the composite line in the accent colour. The city's own index takes over once it has a 12-month change. Before May 23, 2018 there is no apartment index at all, so with multifamily selected the exhibit says none was published.

## Rental market

CMHC's Rental Market Survey is taken each October. The chart shows the October surveys of the 15 years to the chosen date. The site shows the city's census metropolitan area vacancy rate for privately initiated apartment structures of six units and over, and the average two-bedroom rent in the same structures (for Winnipeg, Brandon's rent too). The vacancy change is in percentage points; the rent change is a percent. The summary quotes the rent with the vacancy rate only when both come from the same October survey.

## Commercial rents

Statistics Canada's commercial rents services price index (table 18-10-0255-01) tracks the rent for the same office, retail and industrial space over time, monthly, with 2019 = 100. The site shows the city's index for all building types and, for comparison, Canada's index for all types, office, retail and industrial. Building types are published for Canada only, so with office, retail or industrial selected the national line for that type leads the exhibit and the summary.

Statistics Canada publishes no index for Moncton, London, Regina or Victoria. For those cities the site shows the province's index (New Brunswick, Ontario, Saskatchewan, British Columbia), and the exhibit, summary, source line and citation say so.

Canada's index for all building types starts in January 2006; the earliest release found is July 7, 2011. City, province and building-type indexes start in January 2019 and were first released on September 10, 2020, so their 12-month change first shows on October 1, 2020. Until the chosen index has a 12-month change, Canada's all-types index leads the exhibit and the summary, and the exhibit says why. Statistics Canada releases the index quarterly, about two months after the quarter ends; the newest quarter is preliminary and is revised in the next release. For past dates the site shows a quarter from that revised release, five to seven months after the month, so it can show later than it first came out, never earlier.

## Building permits

Statistics Canada's monthly building permit tables give the value of permits issued in the city's census metropolitan area by type of building. Values are in current dollars, not seasonally adjusted, for all types of work. The site sums the 12 months ending with the latest published month on or before the effective date, so one large project does not swing the figure.

The current table, 34-10-0292-01, starts in January 2018. Earlier months come from two tables Statistics Canada no longer updates, and each month comes from one table only (decision 0014):

| Months | Table |
|---|---|
| January 2004 to December 2010 | 34-10-0003-01, values by activity sector (archived; ends December 2017) |
| January 2011 to December 2017 | 34-10-0066-01, by type of structure and type of work (inactive; ends October 2023) |
| January 2018 on | 34-10-0292-01, by type of structure and type of work |

The tables measure the same thing for the same areas. Every refresh checks that they agree where they overlap: 34-10-0003-01 and 34-10-0066-01 from 2011 through 2016, and 34-10-0066-01 and 34-10-0292-01 in 2018 and 2019, for every city, category and month, within the larger of $1,000 and 0.5%. In 2017, 54 values in 34-10-0003-01 differ from 34-10-0066-01 because the older table was archived before Statistics Canada's last revisions to 2017, so 2017 comes from 34-10-0066-01 and is not compared. A month missing from its own table is left out; it is never filled from another table. The source line names only the tables the figures shown use, and the source data links list all three.

Non-residential is the sum of commercial, industrial and institutional and governmental.

## Expense benchmarks

The benchmarks page shows Innovation, Science and Economic Development Canada's (ISED) Financial Performance Data for 13 industries tied to business-value properties: hotels, motels, RV parks and campgrounds, gas stations with convenience stores, bowling centres, golf courses, skiing facilities, marinas, movie theatres, nursing care facilities, retirement homes with care, car washes and self-storage (decision 0015). Statistics Canada builds the data from Canada Revenue Agency T1 and T2 returns; ISED publishes average income statements for businesses with $30,000 to $5 million of revenue, by industry, province and incorporation status.

Each expense item is a percent of revenue, for the whole industry and for four revenue-size groups. ISED ranks the businesses by revenue and splits them into four groups of equal count (bottom quartile, lower middle, upper middle, top quartile); the revenue range of each group is shown, exactly as published in thousands of dollars. A subject's revenue can be entered to highlight its group; a revenue exactly on a cutoff goes to the higher group.

ISED's ranges and averages are each rounded to $1,000, and in 19 of the published rows a group's average revenue lies outside its own range: mostly by under $5,000, but by more in a few (2021 Quebec skiing facilities: a lower middle average of $665,900 against a $129,000 to $387,000 range). The site shows both as published, and the page notes the mismatch under the revenue table, since a subject near a cutoff may then belong to either group.

Figures are shown as published, without recalculation, and rows may not add exactly because of rounding. A cell ISED suppressed, for confidentiality or because too few businesses reported, shows "x". Nothing is estimated in its place: a suppressed province is not filled from Canada, and a suppressed status is not filled from another. When every figure in a view is suppressed, the page says so and links to the views that were published. In those fully suppressed rows ISED still lists grades and the share reporting each item; the site drops them.

ISED's rent covers machinery and equipment as well as land and buildings. Property taxes are not a separate item; ISED counts them in other expenses. The averages include businesses that reported nothing for an item, so the share reporting matters: in 2024 only 43% of Manitoba bowling centres reported rent.

Grades are ISED's quality indicator for the whole-industry figure: a measure of how much of it Statistics Canada imputed because returns were incomplete or implausible. A is excellent, B very good, C good, D acceptable and E use with caution. The page shows the grade of the average revenue and of each item, and marks E.

The figures describe operating businesses, not properties. They help test an operator's statement against its peers; they are not a market rent, an expense ratio for an income property or a forecast.

### Release dates

A data year is offered from the first day it is proven public: the date of the first archived copy (Internet Archive) of ISED's own tool page that lists the year as available, where the copy before it listed the previous year. The archived copy is linked on the page. The open data catalogue's dates are not used: some predate the files and all were modified in September 2026.

| Data year | Offered from | Data year | Offered from |
|---|---|---|---|
| 2016 | May 4, 2018 | 2021 | November 26, 2022 |
| 2017 | May 11, 2019 | 2022 | November 27, 2023 |
| 2018 | March 25, 2020 | 2023 | June 17, 2025 |
| 2019 | March 1, 2021 | 2024 | December 19, 2025 |
| 2020 | January 30, 2022 | | |

The 2016 date comes from a notice announcing 2016 data for the $5 million to $20 million range; the $30,000 to $5 million files are dated two days earlier. The 2023 date may be late: no copy was archived between August 2024 and June 2025. Either way, a year never shows before it was public. The page shows the newest year released by the effective date, says how long after the year ended that is, and offers older years.

## Coverage and limits

- The site reports public data. It is not an appraisal and does not replace an appraiser's own market analysis.
- There is no capitalization rate, sale price or commercial vacancy series. Canada has no public primary source for them; the private surveys that publish them cannot be redistributed. See decision 0001.
- There are no loan terms. Canada has no public loan-level commercial mortgage disclosure like the U.S. SEC's Form ABS-EE filings.
- Expense benchmarks cover 13 business-value industries and businesses with $30,000 to $5 million of revenue; there are none for income properties such as apartments, offices or retail.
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
| `permits` | Statistics Canada, table 34-10-0292-01; before 2018, tables 34-10-0066-01 and 34-10-0003-01 | Building permits | Statistics Canada Open Licence |
| `crspi` | Statistics Canada, table 18-10-0255-01 | Commercial rents services price index | Statistics Canada Open Licence |
| `ised` | Innovation, Science and Economic Development Canada, Financial Performance Data | Expense benchmarks | Open Government Licence - Canada (decision 0015) |

Figures adapted from Statistics Canada are credited "Adapted from Statistics Canada, <table>, <reference date>. This does not constitute an endorsement by Statistics Canada of this product." The rental figures are CMHC data, which Statistics Canada provides under CMHC's own licence rather than the Open Licence; they are credited "Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey, <reference date>. This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product.", and the data files carry CMHC's notice for reproductions, which says use of the figures is subject to CMHC's licence. The expense benchmarks are credited "Adapted from Innovation, Science and Economic Development Canada, Financial Performance Data (<year>). Contains information licensed under the Open Government Licence - Canada." Bank of Canada content is used under the Bank's terms of use; the changes made are that the value on or before each date is selected from the Bank's daily and weekly series, survey quarters are dated to their quarter end, and, for auction results, the latest auction of each term on or before each date is selected. The Bank does not endorse this site.

Each source line under an exhibit names the reference date of the latest figure shown from that source and the date the data was retrieved. A source with no figure on the page is not listed.

Under each source line, "Source data" links to the publisher's own copy: the Statistics Canada table, or a Bank of Canada Valet download (CSV) of the exact series the site uses. These links show on every date, so a reader can check a figure or take the data themselves.

### Short charts and figures not yet published

When a chart line starts after the chart's first date, a note under the chart says why: the series was first published after the chosen date ("Statistics Canada's construction price index for Winnipeg was first published on May 23, 2018, back to Q1 2017"), the source table starts then (Regina's construction price index starts in the first quarter of 2023), a derived figure needs a year of data first, or this site holds the series from a later date than the source does (the Bank's target rate series starts on April 21, 2009). When a headline figure has no value on the chosen date only because it was first published later, the summary says so and gives the first effective date that shows it. That date comes from when every value the figure uses counted as published, not from its reference period: Winnipeg's first construction 12-month change is for the first quarter of 2018 but first shows on July 1, 2018.

## Checks

- The pipeline matches each Statistics Canada series to its table and coordinate, not to the order of the answer, and checks that the geography Statistics Canada names for the series is the city (or province) expected. The tests check both.
- Each Statistics Canada series must carry the scale (units, thousands) and unit of measure expected for its table; any other code stops the refresh.
- Before a version is written, every series is checked: dates in order, a value and an availability date for each date, a minimum number of values, and a last value recent enough for its source. A failure stops the refresh and writes nothing to the site.
- Permit categories add up, month by month in all three permit tables: residential plus non-residential equals the total, and commercial, industrial and institutional equal non-residential, within $2,000 for rounding.
- The permit tables must agree where they overlap (see Building permits), and each archived table must still end where expected (December 2017 and October 2023). Either failure stops the refresh.
- Rebuilding the latest version before lock-in may add older dates and move availability dates, and the refresh lists both. It stops if any value the version already had would change or disappear, unless the run is told those are source revisions (`--allow-changes`).
- A refresh does not fetch table 10-10-0122-01 or the auction results while they are withheld, and stops if any of their series reaches a version; a test checks that no committed version carries them. When either is turned on, a refresh stops if any of its series is missing.
- Auction results are checked as they are read: a past auction with no yield, a malformed or out-of-range value, or two auctions of one series on one day stops the refresh. The last Treasury bill auction may be at most 30 days old, the 2-year 60, the 5-year 90 and the 10-year 120.
- Before each version is committed, spot-check the policy rate and, for Winnipeg and at least two other cities, the office construction index, permits and commercial rents against the Statistics Canada table viewer, and note it in `CHANGELOG.md`. When history is added, include values from each older table.
- Expense benchmark files must have the known columns, each size-group column naming its own item, a year in every row matching the file, every data row the full width, the same rows in the revenue and expense files, and at least 60,000 rows. For every published row, the items must add up within rounding: cost of sales within 0.6 points of wages, purchases and opening less closing inventory; operating expenses within 1.2 points of their items; total within 0.3 of cost of sales plus operating expenses; and total plus profit within 0.3 of 100. Group bounds must rise and stay inside $30,000 to $5 million, shares reporting must lie between 0 and 100%, every industry needs a Canada row in every year, and each release date must be on or after the date of its archived evidence. A failure stops the refresh. A rebuild may add benchmark years, provinces or industries but stops if it would change or drop a figure, the item order, a NAICS code or a release date (as stored and as the page reads it from the manifest). As for the other series, `--allow-changes` lets a rebuild go ahead for ISED revisions; it lifts these benchmark checks too, so it is for reviewed source revisions only.
- A version folder over 8 MB stops the refresh before it is published.
- A test builds the summary from the real data for every city and property type at several dates and checks that no figure reads NaN, null or undefined.
