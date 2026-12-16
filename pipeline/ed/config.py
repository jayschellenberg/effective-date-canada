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

# Daily, weekly, monthly and quarterly series are requested from here so the
# published files stay small. The first selectable date is January 1, 2017.
SERIES_START = "2016-01-01"
# Annual CMHC series start earlier so a 2016 effective date has a prior year.
ANNUAL_START = "2010-01-01"
