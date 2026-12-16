"""Source notes for manifest.json. Text matches docs/data-sources.md.

Statistics Canada's Open Licence asks for "Adapted from Statistics Canada,
<product>, <reference date>" on derived products and a no-endorsement line.
The Bank of Canada's terms ask that the Bank be named as the source and that
changes be noted.
"""

from ed.rates.statcan import BCPI, FIN, PERMITS, RENT, TABLES, VACANCY

BOC = "Bank of Canada"
STATCAN = "Statistics Canada"
CMHC = "Canada Mortgage and Housing Corporation"
STATCAN_NOTE = "This does not constitute an endorsement by Statistics Canada of this product."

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
        "publisher": f"Adapted from {STATCAN}",
        "series": f"{TABLES[VACANCY]}, and {TABLES[RENT]} (Rental Market Survey)",
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410013301",
        "citation": (f"Adapted from {STATCAN}, {TABLES[VACANCY]}, and {TABLES[RENT]} (Rental Market "
                     f"Survey). <Reference date>. {STATCAN_NOTE}"),
    },
    "permits": {
        "publisher": f"Adapted from {STATCAN}",
        "series": TABLES[PERMITS],
        "url": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3410029201",
        "citation": f"Adapted from {STATCAN}, {TABLES[PERMITS]}. <Reference date>. {STATCAN_NOTE}",
    },
}

BOC_CHANGES = [
    "the value on or before each date is selected from the Bank's daily and weekly series",
    "survey quarters are dated to their quarter end",
]
AUCTION_CHANGE = "the latest auction of each term on or before each date is selected"


def _boc_notice(changes: list[str]) -> str:
    listed = ", ".join(changes[:-1]) + ", and " + changes[-1]
    return (f"Bank of Canada content is used under the Bank's terms of use. Changes made: {listed}. "
            "The Bank does not endorse this site.")


def notices(used: set[str]) -> list[str]:
    """The notices for a version publishing the source keys in `used`."""
    changes = BOC_CHANGES + ([AUCTION_CHANGE] if "auction" in used else [])
    return [STATCAN_NOTE, _boc_notice(changes)]


# Every notice, for the methodology page.
NOTICES = notices(set(SOURCES))


