"""The census metropolitan areas the site covers (decision 0012).

A city is listed only if it appears in all three local Statistics Canada
tables: building construction price indexes (18-10-0289), building permits
(34-10-0292) and CMHC apartment vacancy rates (34-10-0127). Member ids were
read from WDS cube metadata on 2026-12-16. At fetch time each series title is
checked against `match` (statcan.check_geography), so a wrong id that still
returns a valid series fails the refresh instead of publishing another place.

The commercial rents services price index (18-10-0255) has no series for four
of the cities. They show their province's index, marked as a fallback.
"""

from __future__ import annotations

from dataclasses import dataclass

DEFAULT = "winnipeg"


@dataclass(frozen=True)
class City:
    slug: str
    label: str        # shown on the page
    province: str
    match: str        # normalised start of the WDS geography name
    bcpi: int         # 18-10-0289 geography member
    permits: int      # 34-10-0292
    vacancy: int      # 34-10-0127
    rent: int         # 34-10-0133
    crspi: int        # 18-10-0255: the city, or the province when crspi_fallback
    crspi_fallback: bool = False


# West to east.
CITIES: tuple[City, ...] = (
    City("victoria", "Victoria", "British Columbia", "victoria, british columbia", 25, 60, 26, 186, 26, True),
    City("vancouver", "Vancouver", "British Columbia", "vancouver, british columbia", 24, 59, 25, 184, 27),
    City("calgary", "Calgary", "Alberta", "calgary, alberta", 21, 53, 2, 146, 24),
    City("edmonton", "Edmonton", "Alberta", "edmonton, alberta", 22, 54, 4, 148, 25),
    City("saskatoon", "Saskatoon", "Saskatchewan", "saskatoon, saskatchewan", 19, 51, 19, 141, 22),
    City("regina", "Regina", "Saskatchewan", "regina, saskatchewan", 18, 50, 15, 140, 21, True),
    City("winnipeg", "Winnipeg", "Manitoba", "winnipeg, manitoba", 16, 48, 28, 134, 20),
    City("london", "London", "Ontario", "london, ontario", 14, 39, 8, 96, 14, True),
    City("toronto", "Toronto", "Ontario", "toronto, ontario", 13, 45, 23, 125, 16),
    City("ottawa", "Ottawa–Gatineau (Ontario part)", "Ontario", "ottawa-gatineau, ontario part", 12, 41, 12, 106, 15),
    City("montreal", "Montréal", "Quebec", "montreal, quebec", 10, 24, 9, 46, 13),
    City("quebec", "Québec", "Quebec", "quebec, quebec", 9, 26, 14, 48, 31),
    City("moncton", "Moncton", "New Brunswick", "moncton, new brunswick", 7, 21, 36, 20, 9, True),
    City("halifax", "Halifax", "Nova Scotia", "halifax, nova scotia", 5, 19, 5, 10, 8),
    City("st-johns", "St. John's", "Newfoundland and Labrador",
         "st. john's, newfoundland and labrador", 3, 17, 18, 6, 4),
)

BY_SLUG = {c.slug: c for c in CITIES}


def crspi_match(city: City) -> str:
    """The geography the city's commercial rent index must come from."""
    return city.province.lower() if city.crspi_fallback else city.match


def crspi_geo_label(city: City) -> str:
    return city.province if city.crspi_fallback else city.label


def manifest_list() -> list[dict]:
    """The city list published in each manifest. `label`, not `name`: `name`
    is a banned key in published files (version.BANNED_KEYS)."""
    return [{"slug": c.slug, "label": c.label, "province": c.province,
             "crspi_fallback": c.crspi_fallback} for c in CITIES]
