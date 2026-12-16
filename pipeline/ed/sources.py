"""Source notes for manifest.json. Text matches docs/data-sources.md.

Statistics Canada's Open Licence asks for "Adapted from Statistics Canada,
<product>, <reference date>" on derived products and a no-endorsement line.
The rental tables carry CMHC data under the CMHC Licence Agreement for the Use
of Data, not the Open Licence (decision 0011): "Adapted from Canada Mortgage
and Housing Corporation, <product>, <reference date>" and CMHC's no-endorsement
line on the page, and CMHC's "Source: ... as is" notice on the data itself.
The Bank of Canada's terms ask that the Bank be named as the source and that
changes be noted.
"""

from ed.rates.statcan import BCPI, CRSPI, FIN, PERMITS, PERMITS_2011, PERMITS_OLD, RENT, TABLES, VACANCY

BOC = "Bank of Canada"
STATCAN = "Statistics Canada"
CMHC = "Canada Mortgage and Housing Corporation"
ISED = "Innovation, Science and Economic Development Canada"
OGL_NOTE = "Contains information licensed under the Open Government Licence - Canada."
OGL_URL = "https://open.canada.ca/en/open-government-licence-canada"
ISED_NOTICE = (f"{ISED} Financial Performance Data is used under the Open Government Licence - Canada "
               f"({OGL_URL}). Changes made: selected industries, provinces and items are shown, as "
               "published, without recalculation. ISED does not endorse this site.")
STATCAN_NOTE = "This does not constitute an endorsement by Statistics Canada of this product."
CMHC_NOTE = "This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product."
CMHC_LICENCE_URL = "https://www.cmhc-schl.gc.ca/about-us/terms-conditions/hmip-terms-conditions"
CMHC_PRODUCT = "Rental Market Survey"
CMHC_TERMS = ("Use of this information is subject to the CMHC Licence Agreement for the Use of Data "
              f"({CMHC_LICENCE_URL}); by using it you agree to those terms.")


def _table_no(table: int) -> str:
    """'34-10-0127-01' for 34100127."""
    s = str(table)
    return f"{s[:2]}-{s[2:4]}-{s[4:]}-01"


def cmhc_data_notice(first: str, last: str) -> str:
    """CMHC's notice for a reproduction of its data, for surveys first..last (ISO dates)."""
    return (f"Source: {CMHC} (CMHC), {CMHC_PRODUCT}, October {first[:4]} to October {last[:4]} surveys, "
            f"from Statistics Canada tables {_table_no(VACANCY)} and {_table_no(RENT)}. "
            "This information is reproduced and distributed on an \"as is\" basis with the permission of CMHC. "
            + CMHC_TERMS)

SOURCES = {
    "boc": {
        "publisher": BOC,
        "series": "Valet interest rate series (target for the overnight rate, CORRA, prime rate, 5-year conventional mortgage rate)",
        "url": "https://www.bankofcanada.ca/rates/interest-rates/",
        "citation": f"Source: {BOC}, Valet interest rate series (<series>). <Reference date>.",
    },
    "slos": {
        "publisher": BOC,
        "series": "Senior Loan Officer Survey",
        "url": "https://www.bankofcanada.ca/publications/slos/",
        "citation": f"Source: {BOC}, Senior Loan Officer Survey (<series>). <Reference date>.",
    },
    "auction": {
        "publisher": BOC,
        "series": ("Government of Canada securities auction results (3-month Treasury bills; "
                   "2-, 5- and 10-year nominal bonds)"),
        "url": "https://www.bankofcanada.ca/markets/government-securities-auctions/calls-for-tenders-and-results/",
        "citation": f"Source: {BOC}, Government of Canada securities auction results (<series>). <Reference date>.",
    },
    "fin": {
        "publisher": f"Adapted from {STATCAN}",
        "series": TABLES[FIN],
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1010012201",
        "citation": f"Adapted from {STATCAN}, {TABLES[FIN]}. <Reference date>. {STATCAN_NOTE}",
    },
    "bcpi": {
        "publisher": f"Adapted from {STATCAN}",
        "series": TABLES[BCPI],
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810028901",
        "citation": f"Adapted from {STATCAN}, {TABLES[BCPI]}. <Reference date>. {STATCAN_NOTE}",
    },
    "cmhc": {
        "publisher": f"Adapted from {CMHC}",
        "series": (f"{CMHC_PRODUCT} (apartment vacancy rate; average two-bedroom rents), "
                   f"Statistics Canada tables {_table_no(VACANCY)} and {_table_no(RENT)}"),
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410013301",
        "licence": CMHC_LICENCE_URL,
        "note": CMHC_NOTE,
        "citation": (f"Adapted from {CMHC}, {CMHC_PRODUCT} (<series>), Statistics Canada tables "
                     f"{_table_no(VACANCY)} and {_table_no(RENT)}. <Reference date>. {CMHC_NOTE}"),
    },
    "permits": {
        "publisher": f"Adapted from {STATCAN}",
        "series": (f"{TABLES[PERMITS]}; before 2018, tables {_table_no(PERMITS_2011)} (2011 to 2017) "
                   f"and {_table_no(PERMITS_OLD)} (before 2011)"),
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410029201",
        # <tables> is filled by the site with the tables the chart window uses.
        "citation": f"Adapted from {STATCAN}, building permits (<tables>). <Reference date>. {STATCAN_NOTE}",
    },
    "crspi": {
        "publisher": f"Adapted from {STATCAN}",
        "series": TABLES[CRSPI],
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810025501",
        "citation": f"Adapted from {STATCAN}, {TABLES[CRSPI]}. <Reference date>. {STATCAN_NOTE}",
    },
    "ised": {
        "publisher": f"Adapted from {ISED}",
        "series": "Financial Performance Data, businesses with $30,000 to $5 million of revenue",
        "url": "https://ised-isde.canada.ca/site/financial-performance-data/en",
        # <year> is the financial data year shown.
        "citation": f"Adapted from {ISED}, Financial Performance Data (<year>). {OGL_NOTE}",
    },
}

# Where a reader can get the data themselves: the publisher's own table or a
# direct download of the series the site uses. Shown under each exhibit.
LINKS = {
    "boc": [
        {"label": "Bank of Canada Valet: policy rate, CORRA, prime and 5-year mortgage rate (CSV)", "url": "https://www.bankofcanada.ca/valet/observations/V39079,AVG.INTWO,V80691311,V80691335/csv"},
    ],
    "slos": [
        {"label": "Bank of Canada Valet: Senior Loan Officer Survey, business lending (CSV)", "url": "https://www.bankofcanada.ca/valet/observations/SLOS_BUS_LEND,SLOS_BUS_LEND_PC,SLOS_BUS_LEND_NP/csv"},
    ],
    "auction": [
        {"label": "Bank of Canada auction results", "url": "https://www.bankofcanada.ca/markets/government-securities-auctions/calls-for-tenders-and-results/"},
    ],
    "fin": [
        {"label": "Statistics Canada table 10-10-0122-01", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1010012201"},
    ],
    "bcpi": [
        {"label": "Statistics Canada table 18-10-0289-01", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810028901"},
    ],
    "cmhc": [
        {"label": "Statistics Canada table 34-10-0127-01 (vacancy rates)", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410012701"},
        {"label": "Statistics Canada table 34-10-0133-01 (average rents)", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410013301"},
    ],
    "permits": [
        {"label": "Statistics Canada table 34-10-0292-01 (2018 on)", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410029201"},
        {"label": "Statistics Canada table 34-10-0066-01 (2011 to 2017)", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410006601"},
        {"label": "Statistics Canada table 34-10-0003-01 (before 2011)", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410000301"},
    ],
    "crspi": [
        {"label": "Statistics Canada table 18-10-0255-01", "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=1810025501"},
    ],
    "ised": [
        {"label": "ISED Financial Performance Data tool", "url": "https://ised-isde.canada.ca/site/financial-performance-data/en"},
        {"label": "Open data records, one per data year (CSV files)", "url": "https://open.canada.ca/data/en/dataset?q=%22Financial+Performance+Data%22"},
    ],
}
for _key, _links in LINKS.items():
    SOURCES[_key]["links"] = _links

BOC_CHANGES = [
    "the value on or before each date is selected from the Bank's daily and weekly series",
    "survey quarters are dated to their quarter end",
]
AUCTION_CHANGE = "the latest auction of each term on or before each date is selected"


def _boc_notice(changes: list[str]) -> str:
    listed = ", ".join(changes[:-1]) + ", and " + changes[-1]
    return (f"Bank of Canada content is used under the Bank's terms of use. Changes made: {listed}. "
            "The Bank does not endorse this site.")


# Sources credited "Adapted from Statistics Canada" under the Open Licence.
# fin is not one: it is Bank of Canada material outside the Open Licence, and
# its attribution follows whatever permission is granted (decision 0009).
STATCAN_OPEN = {"bcpi", "permits", "crspi"}
BOC_KEYS = {"boc", "slos", "auction"}


def notices(used: set[str], rental_surveys: tuple[str, str] | None = None) -> list[str]:
    """The notices for a version publishing the source keys in `used`.

    rental_surveys is the (first, last) survey date of the published CMHC
    series, for CMHC's reproduction notice.
    """
    out = []
    if used & STATCAN_OPEN:
        out.append(STATCAN_NOTE)
    if "cmhc" in used:
        out.append(CMHC_NOTE)
        first, last = rental_surveys or ("<first>", "<last>")
        out.append(cmhc_data_notice(first, last))
    if used & BOC_KEYS:
        changes = BOC_CHANGES + ([AUCTION_CHANGE] if "auction" in used else [])
        out.append(_boc_notice(changes))
    if "ised" in used:
        out.append(ISED_NOTICE)
    return out


# Every notice, for the methodology page.
NOTICES = notices(set(SOURCES))


