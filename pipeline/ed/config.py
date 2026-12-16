"""Paths, identity and series start dates."""

import os
import sys
from pathlib import Path


def _cache_root() -> Path:
    if sys.platform == "win32":
        return Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Caches"
    return Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache"))


# Raw downloads are cached outside the repo.
CACHE_DIR = Path(os.environ.get("ED_CACHE_DIR", _cache_root() / "effective-date-mb"))

USER_AGENT = "effective-date-canada data pipeline (Python urllib)"

# Statistics Canada table 10-10-0122-01 (Government of Canada benchmark yields
# and the 3-month Treasury bill, source key "fin") is Bank of Canada material
# outside the Statistics Canada Open Licence. It is withheld until the Bank
# grants permission (decision 0009). While False the refresh does not fetch it
# and stops if any "fin" series reaches a payload. Before setting True, confirm
# the permission covers every series in statcan.SPECS["rates"] and review the
# "fin" attribution in sources.py, site/index.html and docs/methodology.md.
FIN_TABLE = False

# Government of Canada auction yields from the Bank of Canada's Valet API
# (source key "auction", decision 0010). They carry no third-party note, but
# the Bank has been asked to confirm they fall under its terms of use. While
# False the refresh does not fetch them and stops if any reaches a payload.
AUCTION_YIELDS = False

# ISED Financial Performance Data expense benchmarks (source key "ised",
# decision 0015). Open Government Licence - Canada.
BENCHMARKS = True

# Each switchable source and the setting that controls it.
SWITCHES = {"fin": "FIN_TABLE", "auction": "AUCTION_YIELDS"}


def withheld_sources() -> set[str]:
    """Source keys whose switch is off."""
    return {src for src, name in SWITCHES.items() if not globals()[name]}

# Before launch the latest data version may be rebuilt in place
# (`python -m ed refresh --replace`); nobody relies on it yet. Set True at
# lock-in: from then on a published version is never rewritten (decision 0006).
VERSIONS_FROZEN = False

# Where a replaced version is kept until the swap succeeds. Outside site/, so
# a backup is never published.
BACKUP_DIR = CACHE_DIR / "version-backups"

# The first selectable effective date (decision 0014). Each series is loaded
# from far enough before it that a chart at that date is full: rates 24 months,
# construction, permits (12-month totals over 5 years) and commercial rents
# 60 months, the lending survey 10 years and rental 15 years.
FIRST_EFFECTIVE = "2010-01-01"
DAILY_START = "2008-01-01"       # Valet daily and weekly series
MONTHLY_START = "2004-01-01"     # StatCan monthly and quarterly series
SLOS_START = "1999-01-01"        # Valet lending survey (starts 1999)
ANNUAL_START = "1994-01-01"      # CMHC annual series
# Kept for the withheld auction yields (auctions.py, decision 0010).
SERIES_START = DAILY_START
