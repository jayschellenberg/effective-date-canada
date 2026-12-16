# 0012. Fifteen cities

Date: 2026-12-16

## Context

The site began with Winnipeg only. Appraisers elsewhere need the same exhibits for their market. Statistics Canada's local tables cover different places: the construction price index (18-10-0289-01) has 15 census metropolitan areas, permits (34-10-0292-01) and CMHC's rental tables (34-10-0127-01, 34-10-0133-01) have many more, and the commercial rents index (18-10-0255-01) has some cities and every province.

## Decision

Offer the 15 census metropolitan areas in the construction price index, which all appear in the permit and rental tables: Victoria, Vancouver, Calgary, Edmonton, Saskatoon, Regina, Winnipeg, London, Toronto, Ottawa (Ontario part), Montréal, Québec, Moncton, Halifax and St. John's. Winnipeg is the default.

- Ottawa is the Ontario part in every table, because the construction and commercial rent tables publish only that part.
- Moncton, London, Regina and Victoria have no commercial rents index; the site shows their province's index and says so wherever it appears (exhibit, summary, source line, citation). The series carries `geo_label` and `fallback` so the page cannot lose the note.
- Provinces are not offered: construction prices and permits are not published by province in these tables.
- The city table lives in `pipeline/ed/cities.py`. At each refresh the geography Statistics Canada names for every series is checked against the expected city or province.
- A version holds the national files and one file per city (`city/<slug>.json`); the page loads one city at a time.

## Consequences

- A version folder is about 0.9 MB, against 0.3 MB for Winnipeg alone. The refresh stops over 8 MB.
- Cities' construction indexes start at different dates (1981, 2017 or 2023); the page says when a city's index starts.
- Adding a city means adding a row to `cities.py` with its member id in each table.
