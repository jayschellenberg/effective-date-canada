# 0014. History to January 2010

Date: 2026-12-16

## Context

Effective dates started on January 1, 2017, because the permit table and several construction indexes start in 2017 or 2018. Jason asked for 2010, enough for most retrospective appraisals, with notes where a series cannot go that far back. Three problems had to be solved: older permits sit in two tables Statistics Canada no longer updates; several series were first published years after the periods they now cover; and some cities have no construction index for most of the period.

## Decision

- Effective dates start January 1, 2010. Each source is loaded far enough back that its chart is full on that date.
- Permits are joined from three tables with the same concept and geography: 34-10-0003-01 before 2011, 34-10-0066-01 for 2011 to 2017 and 34-10-0292-01 from 2018. Each month has one owning table; a gap in it stays a gap. A refresh stops if the tables disagree where they overlap (2011 to 2016, and 2018 to 2019) by more than the larger of $1,000 and 0.5%, if a value is missing on one side only, if the parts do not add up, or if an archived table's last month moves. 2017 is not compared, because 34-10-0003-01 was archived before the last revisions to it.
- A series first released after the periods it covers is not shown before that release (`introduced`): construction indexes for Winnipeg, Saskatoon, Moncton and St. John's and all apartment indexes from May 23, 2018; for Victoria, Regina, London and Québec from November 5, 2024; city and building-type commercial rents from September 10, 2020; Canada's commercial rents from July 7, 2011, the earliest release still documented. Sources: Statistics Canada's survey records for the Building Construction Price Index (IMDB 2317), table 18-10-0105-01 (the apartment index, stopped in 2008), and The Daily of November 5, 2024, September 10, 2020 and April 12, 2012.
- Where a city has no construction index with a 12-month change on the date, the 15-CMA composite for the same building type leads, labelled as the composite on the page, the tile and the summary. Where the chosen commercial rents index has no 12-month change, Canada's all-types index leads.
- Values are today's revised values. The page head says so: "Every figure is for a period first released on or before that date, shown at today's revised values."
- A rebuild of the latest version may add dates and move availability, but stops if it would change or drop a value the version already had, unless `--allow-changes` says the changes are source revisions.

## Consequences

- The data version grows from 0.9 MB to 1.7 MB, well inside the 8 MB budget.
- For older dates a figure can differ from what was published then: indexes have been rebased and reweighted, and permit values revised. Someone who needs the as-published figure must go to the archived release.
- Before May 23, 2018 there is no apartment construction index at all, so multifamily shows none.
- The Bank's daily target series starts April 21, 2009, so dates before April 21, 2010 have no 12-month change for the target.
- The commercial rents floor of July 7, 2011 may be later than the true first release; that errs toward showing a figure late, never early.
