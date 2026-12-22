# Changelog

## 2026-12-22: for reference, not for citing

- Every page and printout now asks readers to check and cite the original sources, not this site.
- Printouts carry the data version only; the name and web link are gone.
- The "Copy link to this view" button is gone. The address bar still holds the view.

## 2026-12-22: chart axis and commercial rents wording

- Chart axis labels are no longer cut off in print or PDF: the left margin now fits the widest label, and building permit axes use thousands separators ($5,000M).
- The commercial rents text said the index comes out two quarters at a time. It comes out quarterly, about two months after the quarter, and each release revises the quarter before. The text and the methodology now say so. No figure or date changed.

## 2026-12-16: benchmark review fixes

An outside code review (Codex) of the benchmarks found 15 problems; all are fixed. No published figure changed.

- Page: revenue cutoffs in millions are shown exactly ($1.879M, was $1.88M), so the highlighted group matches the range shown. The average revenue now shows its ISED grade and marks E. Where ISED's average for a group lies outside the group's range (19 rows), a note says so. A bare-month date link (`date=2025-12`) is read as the first of the month, as on the market conditions page, so it cannot show a year released later. A revenue typed with a decimal comma (40 000,00) is read correctly. Two quick changes in a row no longer lose the first. A malformed link no longer stops the page loading.
- Pipeline: a refresh now stops if two items' size-group columns trade places, a row has no year, a data row is the wrong width, a row is in only one of the two files, a share reporting is outside 0 to 100%, or a release date is earlier than its archived evidence.
- Rebuild check: now also stops on a change to the item order or to the release dates the page reads from the manifest. `--allow-changes` lifting these checks is now documented.

## 2026-12-16: expense benchmarks

Version 2026-12 was rebuilt in place to add the benchmarks. Every value already published is unchanged (decision 0015).

- New page, Expense benchmarks: ISED Financial Performance Data for hotels, motels, RV parks and campgrounds, gas stations with convenience stores, bowling centres, golf courses, skiing facilities, marinas, movie theatres, nursing care facilities, retirement homes, car washes and self-storage. Canada, every province and territory; all, incorporated or unincorporated businesses; data years 2016 to 2024.
- Each item as a percent of revenue for the whole industry and four revenue-size groups, with ISED's quality grade and the share reporting. Entering a subject's revenue highlights its group. Suppressed cells show x; nothing is estimated.
- The effective date picks the newest data year proven public by then (an archived copy of ISED's site), and the page says how old it is. Older years can be chosen.
- The market conditions page links to the benchmarks for the city's province and date. All pages link to each other.
- Size: version 2026-12 is 3.4 MB (was 1.7 MB).

Reconciled on December 16, 2026: 1,260 cells from 60 random rows in the 2016, 2019, 2021 and 2024 files (rent, insurance, wages, total expenses and net profit: whole industry, grade, bottom and top group, share reporting), read again from the raw files by column name, all match the site. The 120 other cells checked are the shares reporting in fully suppressed rows, which the site drops by design. Manitoba bowling centres, 2024: 21 businesses, average revenue $744,500, groups $30K/$49K/$248K/$981K/$5M, rent 8.9% (42.9% reporting), total expenses 91.1%, net profit 8.9%.

## 2026-12-16: history to January 2010

Version 2026-12, not yet relied on, was rebuilt in place. The refresh compared it with the version it replaced: every value already published is unchanged; older dates were added and some availability dates moved later (decision 0014).

- Effective dates start January 1, 2010; the date list is grouped by year. The page head now says every figure is for a period first released on or before the date, shown at today's revised values.
- Rates load from January 2008, statistical series from January 2004, the lending survey from 1999 and CMHC surveys from 1994, so every chart is full in 2010. The lending chart shows ten years and the rental chart 15.
- Permits before 2018 come from table 34-10-0066-01 (2011 to 2017) and archived table 34-10-0003-01 (before 2011), each month from one table. The refresh checks they agree where they overlap and that the parts add up. Source lines name the tables a view uses; the data links list all three.
- No value is shown before its series was first released: Winnipeg, Saskatoon, Moncton and St. John's construction indexes and all apartment indexes from May 23, 2018; Victoria, Regina, London and Québec from November 5, 2024 (they showed too early before); city and building-type commercial rents from September 10, 2020; Canada's commercial rents from July 7, 2011.
- Until a city's construction index has a 12-month change, the 15-CMA composite leads and is labelled as the composite. Until the chosen commercial rents index has a 12-month change, Canada's all-types index leads.
- The Bank's target rate series starts April 21, 2009, so dates before April 21, 2010 show the target without a 12-month change.
- A rebuild of the latest version now stops if it would change or drop a published value, unless told the changes are source revisions.
- The phase 1b entry below was dated December 17 by mistake; it is December 16.
- Size: version 2026-12 is 1.7 MB (was 0.9 MB).
- On phones, tables scroll inside their card instead of widening the page, and table headers wrap.
- Every script module now loads at the page's revision through an import map, so a browser never runs a new page with an older cached module after a deploy. A test checks the map lists every module.

Spot-checked on December 16, 2026: each value below was read again from the source by a different route from the pipeline (Statistics Canada by table coordinate, the Bank by Valet CSV). All match the site.

| Value | Source | Site and source |
|---|---|---|
| Winnipeg permits, total, June 2008 | 34-10-0003-01 | $75,191,000 |
| Halifax permits, commercial, March 2005 | 34-10-0003-01 | $9,273,000 |
| Winnipeg permits, total, June 2012 | 34-10-0066-01 | $160,062,000 |
| Calgary permits, residential, September 2015 | 34-10-0066-01 | $377,097,000 |
| Toronto office construction index, Q2 2012 | 18-10-0289-01 | 60.0 |
| Canada commercial rents, all types, June 2013 | 18-10-0255-01 | 90.0 |
| Winnipeg vacancy, October 2012 | 34-10-0127-01 | 1.7% |
| Prime rate, March 3, 2010 | Valet V80691311 | 2.25% |
| 5-year posted mortgage, June 1, 2011 | Valet V80691335 | 5.49% |
| Target for the overnight rate, May 15, 2012 | Valet V39079 | 1.00% |
| CORRA, February 3, 2014 | Valet AVG.INTWO | 1.028% |
| Senior Loan Officer Survey, overall, Q4 2011 | Valet SLOS_BUS_LEND | -6.33 |

## 2026-12-16: chart notes, source-data links, red accent, full-width text

- Notes under each chart say why a line starts late (the source table starts then, a 12-month figure needs a year of data, or this site holds the series from a later date). The summary lists headline figures not yet published on the chosen date, with the first date that shows each.
- "Cite this page" is gone. Each exhibit links to its source data: the Statistics Canada table, or a Bank of Canada Valet CSV of the exact series. The page head has "Copy link to this view" and "Print or save as PDF"; a printed page carries its data version and link.
- Colours: red accent (#c8102e) with steel blue for comparisons; lighter versions in dark mode. Both pass the palette checks.
- Text runs the full width of its card. The methodology page has a sticky contents sidebar.
- Version 2026-12 manifest: each source gains a `links` list. No figure changed.

## 2026-12-16: 15 cities, commercial rents, first-of-month dates, new design

Version 2026-12, not yet relied on, was rebuilt in place (decision 0006 amendment).

- Cities: 15 census metropolitan areas, chosen from a selector; Winnipeg is the default (decision 0012). Each city's construction, rental, commercial rent and permit series are in `city/<slug>.json`; national series are in `national.json`.
- Commercial rents: Statistics Canada's commercial rents services price index (table 18-10-0255-01), for each city or its province (Moncton, London, Regina and Victoria have no city index), and for Canada by building type.
- Effective dates are the first of the month, from January 1, 2017 (decision 0013). Links carry the city: `?city=&date=YYYY-MM-01&type=&v=`.
- Rebuild: 243 series added; CORRA and the policy rate now run to December 14, 2026. No Winnipeg value already in the version changed.
- Design: new layout with a sticky selector bar, summary tiles and two-column exhibit cards; new chart colours checked for colour-blind contrast in light and dark modes; the system font replaces the bundled serif fonts.
- The summary quotes the two-bedroom rent only with a vacancy rate from the same survey, and compares a city's construction index with the composite only for the same quarter.

Spot-checked on December 16, 2026 against Statistics Canada's Web Data Service by vector, with each series title. All values match the site:

| City | Office construction index, Q3 2026 (18-10-0289-01) | Permits, October 2026, total (34-10-0292-01) | Commercial rents, September 2026 (18-10-0255-01) | Vacancy, October 2025 (34-10-0127-01) |
|---|---|---|---|---|
| Calgary | 113.5 | $869,518,000 | 110.6 | 5.0% |
| Québec | 119.8 | $160,822,000 | 113.4 | 2.6% |
| Ottawa (Ontario part) | 110.2 | $335,760,000 | 111.5 | 3.1% |
| Regina | 118.9 | $79,980,000 | 103.5 (Saskatchewan) | 2.7% |

## 2026-12-15: version 2026-12 spot-checked

- Policy rate: 2.75% from the Bank of Canada's December 9, 2026 announcement (up 25 basis points from 2.50%). Valet, and so the site, dates the change December 10, the day after the announcement; the methodology now says so.
- Winnipeg office construction price index, third quarter 2026: 110.1 (Statistics Canada table 18-10-0289-01, vector v1617913956, "Winnipeg, Manitoba; Office building; Division composite").
- Winnipeg building permits, October 2026: total $357,708,000, residential $280,612,000, non-residential $77,097,000 (table 34-10-0292-01, values in thousands, released December 11, 2026). Residential plus non-residential is $1,000 over the total, from rounding in the table.

Checked against Statistics Canada's Web Data Service by vector, with each vector's series title, because the table viewer showed a browser check that was not bypassed.

## 2026-12-15: rental data credited under the CMHC licence

The rental tables carry CMHC data under the CMHC Licence Agreement for the Use of Data, not the Statistics Canada Open Licence (decision 0011). The rental source line, footer, methodology and data notices now credit CMHC in the agreement's own forms, and each rental series in the data files carries CMHC's reproduction notice. CMHC's name was taken out of the masthead. In version 2026-12, never published, the `cmhc` source entry and the notices were replaced and the rental series gained a `notice` field; no value changed.

The development history moved to a private archive repository, and this repository starts from a single new commit, so no commit holds the withheld yields.

## 2026-12-15: auction yields, switched off

The pipeline and site can show Government of Canada auction yields from the Bank of Canada (3-month Treasury bill; 2-, 5- and 10-year bonds), as a stand-in for the withheld benchmark yields (decision 0010). They stay off (`AUCTION_YIELDS = False`) until the Bank confirms they fall under its terms of use. No data version changed.

## 2026-12-15: version 2026-12 without table 10-10-0122-01

Statistics Canada confirmed that table 10-10-0122-01 is Bank of Canada material outside its Open Licence (decision 0009). The 3-month Treasury bill and the Government of Canada benchmark yields were removed from version 2026-12, which has never been published. Every other figure is unchanged. The refresh no longer fetches the table while `FIN_TABLE` is False.

## 2026-12-13: version 2026-12

First version of the Winnipeg and Manitoba adaptation.

- Rates: Bank of Canada data through December 10, 2026; Government of Canada yields through November 25, 2026.
- Senior Loan Officer Survey through the third quarter of 2026.
- Building construction price indexes through the third quarter of 2026.
- CMHC Rental Market Survey through October 2025.
- Building permits through October 2026.
