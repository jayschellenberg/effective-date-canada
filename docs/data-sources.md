# Data sources

Every series on the site, with its publisher, code, frequency, dating and reuse terms. Source keys are the `source` value in the published series files and the keys of `sources` in `manifest.json`. The pipeline loads Bank of Canada daily and weekly series from 2008-01-01, the lending survey from 1999-01-01, Statistics Canada monthly and quarterly series from 2004-01-01 and CMHC annual series from 1994-01-01, so every chart is full from the first effective date, January 1, 2010 (decision 0014).

## Bank of Canada, Valet (source keys `boc`, `slos`)

Endpoint: `https://www.bankofcanada.ca/valet/observations/<series,...>/json?start_date=<date>`. One request per group per day; a day-old copy is reused.

| Key | Valet series | Description | Frequency |
|---|---|---|---|
| `policy` | `V39079` | Target for the overnight rate | Business daily |
| `corra` | `AVG.INTWO` | Canadian Overnight Repo Rate Average | Business daily |
| `prime` | `V80691311` | Chartered bank prime rate | Weekly (Wednesday) |
| `mortgage_5y` | `V80691335` | Chartered bank 5-year conventional mortgage rate (posted) | Weekly (Wednesday) |
| `bus_overall` | `SLOS_BUS_LEND` | Senior Loan Officer Survey, overall business lending conditions | Quarterly |
| `bus_price` | `SLOS_BUS_LEND_PC` | Business lending, price conditions | Quarterly |
| `bus_nonprice` | `SLOS_BUS_LEND_NP` | Business lending, non-price conditions | Quarterly |

`target.json` holds the change events of `V39079`.

Valet dates a survey quarter to its first day (`2026-07-01` is the third quarter of 2026); the site stores it on the quarter end. The Bank stopped publishing the survey report in 2020 but still posts the data each quarter, and has announced at least one release date (November 20, 2026, for the third quarter of 2026). Known release dates are kept in `SLOS_RELEASES` in `pipeline/ed/rates/boc.py`; add each new one at refresh time. See the methodology for the availability rules.

Every series file also carries an `available` array: the date each value is deemed published.

Not used: the daily benchmark bond yields (`BD.CDN.*.DQ.YLD`). Valet marks them as CanDeal data whose redistribution "is not authorized by the Bank". See decision 0009.

### Government of Canada auction results (source key `auction`), withheld

Endpoint: `https://www.bankofcanada.ca/valet/observations/group/<group>/json?start_date=<date>`, for the groups `AUC_TBILL_RESULTS` and `AUC_BOND_RESULTS`. Each row is one auction, keyed `bond_id`, with the auction date as a field (`AUC_BOND_AUCTION_DATE`); rows have no `d` key.

| Key | Group | Rows kept | Value |
|---|---|---|---|
| `auc_tbill_3m` | `AUC_TBILL_RESULTS` | `AUC_TBILL_TERM_DAYS` 95 to 100 (the Bank's 3-month bills run 97 to 99 days) | `AUC_TBILL_AVG_YIELD` |
| `auc_2y`, `auc_5y`, `auc_10y` | `AUC_BOND_RESULTS` | `AUC_BOND_TERM_YEARS` 2, 5 or 10, not flagged `AUC_BOND_OFF_THE_RUN` | `AUC_BOND_AVG_YIELD` |

Stored on the auction date, frequency `auction`. Rows with no term are overview rows and are skipped. A row with a term and no yield is an upcoming auction, allowed only on or after the build date. A past auction with no yield, a malformed date, term or yield, a yield outside -1% to 25%, or two auctions of one series on one day stop the refresh. Not fetched or published while `AUCTION_YIELDS` in `pipeline/ed/config.py` is False (decision 0010).

Reuse terms (https://www.bankofcanada.ca/terms/): content may be used, copied and distributed if the Bank is attributed as the source and changes are noted, with no suggestion of endorsement. Paid products must say the content is free on the Bank's site. Third-party content is not licensed. Request limits may not be circumvented.

## Statistics Canada, Web Data Service (source keys `fin`, `bcpi`, `cmhc`, `crspi`, `permits`)

Endpoints: `getSeriesInfoFromCubePidCoord` (POST) to resolve each table and coordinate to a vector, then `getDataFromVectorByReferencePeriodRange` (GET). Base: `https://www150.statcan.gc.ca/t1/wds/rest/`.

| File | Table | Coordinates (member ids) | Dating |
|---|---|---|---|
| `rates` (`fin`), withheld | 10-10-0122-01 | Canada; 3-month T-bill (56), GoC benchmark 2y (17), 3y (18), 5y (19), 7y (20), 10y (21), long (22) | Last Wednesday of the month |
| `bcpi` | 18-10-0289-01 | Each city's CMA and the 15-CMA composite (1); non-residential (7), high-rise apartment (3), low-rise apartment (4), office (9), shopping centre (11), warehouse (10), factory (13), school (16); division composite (1) | Quarter end |
| `rental` (`cmhc`) | 34-10-0127-01 | Each city's CMA vacancy rate | October 31 of the survey year |
| `rental` (`cmhc`) | 34-10-0133-01 | Each city's CMA (and Brandon, 130, with Winnipeg); apartment structures of six units and over (4); two-bedroom (3) | October 31 of the survey year |
| `crspi` | 18-10-0255-01 | Each city's CMA, or its province where the table has no index for the city (Moncton, London, Regina, Victoria); Canada for all building types, office, retail and industrial | Month end; 2019 = 100 |
| `permits` | 34-10-0292-01 (January 2018 on) | Each city's CMA; total (1), residential (4), non-residential (33), commercial (49), industrial (36), institutional and governmental (73); all types of work (1); value (1); unadjusted, current dollars (1) | Month end; values scaled from thousands to dollars |
| `permits` | 34-10-0066-01, inactive (2011 to 2017) | Same member ids as 34-10-0292-01 | As above |
| `permits` | 34-10-0003-01, archived (before 2011) | Each city's CMA (`permits_old` in `cities.py`; Winnipeg is 39); total (1), residential (2), non-residential (3), industrial (4), commercial (5), institutional and governmental (6) | As above |

The member id of each city in each table is in `pipeline/ed/cities.py` (Winnipeg is 16 in the construction table, 28 and 134 in the rental tables and 48 in the permit table). Each refresh checks the geography Statistics Canada names for every series against the expected city or province (decision 0012). Ottawa is the Ontario part of Ottawa–Gatineau in every table.

Each series records its vector id (`vector`) and the first date in its table (`first`), so a value can be checked in the table viewer. A permit series also records `segments`, the table and vector each span of months comes from. A series first released after the periods it covers records that date (`introduced`); see the methodology. Commercial rent series also record the place they cover (`geo_label`) and whether it is a province standing in for the city (`fallback`).

Reuse terms (https://www.statcan.gc.ca/en/reference/licence): the Statistics Canada Open Licence allows use, reproduction, distribution and sale, including commercial use. Derived products must say "Adapted from Statistics Canada, <product>, <reference date>. This does not constitute an endorsement by Statistics Canada of this product." The licence covers information Statistics Canada owns or licenses; it does not cover the CMHC rental tables (below) or table 10-10-0122-01, which a refresh does not fetch while `config.FIN_TABLE` is False (see decision 0009).

Reuse terms for `rental` (`cmhc`): tables 34-10-0127-01 and 34-10-0133-01 carry the footnote "These data are obtained from Canada Mortgage and Housing Corporation (CMHC) and are provided subject to CMHC Licence Agreement for the Use of Data" (https://www.cmhc-schl.gc.ca/about-us/terms-conditions/hmip-terms-conditions). The agreement allows use, reproduction, distribution and sale, including commercial use, and is revocable. The page credits the data "Adapted from Canada Mortgage and Housing Corporation" with CMHC's no-endorsement line; each CMHC series in the city files carries CMHC's "Source: ... as is" reproduction notice in a `notice` field. Redistribution requires that recipients agree to the agreement, so the notices say so. CMHC's name and marks are not used other than to credit the data. See decision 0011.

## ISED, Financial Performance Data (source key `ised`)

Two CSV files per data year from ISED's open data records, for businesses with $30,000 to $5 million of revenue: `total_revenue_<year>_30k_5m.csv` (business count, size-group bounds, average revenue) and `total_expenses_percentage_<year>_30k_5m.csv` (each item as a percent of revenue, its quality grade, the four size groups and the share reporting). The URLs, the open data record of each year and the evidence for each release date are pinned in `pipeline/ed/benchmarks.py` (`YEARS`). Headers are bilingual and the files are Windows-1252. 9999, 9999.9, 99999.9 and 999999 mean "not available or suppressed".

Rows are kept for the NAICS codes in `INDUSTRIES` (gas stations change from 447110 to 457110 with the 2022 data year), the provinces and territories and Canada (codes 00, 10 to 13, 24, 35, 46 to 48 and 59 to 62; ISED's regional totals 15, 49 and 63 are not used), and incorporation status 1 (unincorporated), 2 (incorporated) and 3 (all). The version holds `benchmarks/index.json` and one `benchmarks/<industry>.json` per industry, by year, province and status.

Reuse terms (https://open.canada.ca/en/open-government-licence-canada): each yearly record carries the Open Government Licence - Canada, which allows copying, modification, publication and commercial use with the attribution "Contains information licensed under the Open Government Licence - Canada." and no suggestion of official status or endorsement. ISED's own website terms restrict commercial reproduction of the site itself; the site uses the open data files, not the web tool.

## Citation forms

On the page, `<Reference date>` is the reference date of the latest figure shown from that source (for example "Latest quarter used: Q3 2026"), followed by "Retrieved <Month D, YYYY>", the date the data version was built.

- `Source: Bank of Canada, Valet interest rate series (<series>). <Reference date>.`
- `Source: Bank of Canada, Senior Loan Officer Survey (<series>). <Reference date>.`
- `Source: Bank of Canada, Government of Canada securities auction results (<series>). <Reference date>.`
- `Adapted from Statistics Canada, <table title> (table <id>). <Reference date>. This does not constitute an endorsement by Statistics Canada of this product.`
- `Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey (<series>), Statistics Canada tables 34-10-0127-01 and 34-10-0133-01. <Reference date>. This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product.`
- `Adapted from Innovation, Science and Economic Development Canada, Financial Performance Data (<year>), NAICS <code>. Data year <year>, released by <date>. Retrieved <date>. Contains information licensed under the Open Government Licence - Canada.`
- In `rental.json`: `Source: Canada Mortgage and Housing Corporation (CMHC), Rental Market Survey, October <first> to October <last> surveys, from Statistics Canada tables 34-10-0127-01 and 34-10-0133-01. This information is reproduced and distributed on an "as is" basis with the permission of CMHC. Use of this information is subject to the CMHC Licence Agreement for the Use of Data (<url>); by using it you agree to those terms.`
