# 0010. Government of Canada auction yields

Date: 2026-12-15

## Context

The benchmark bond yields and the 3-month Treasury bill are withheld (decision 0009). Valet's daily benchmark yields are CanDeal data the Bank does not license, and Statistics Canada table 10-10-0122-01 is Bank of Canada material outside the Open Licence.

The Bank of Canada also publishes the results of the Government of Canada securities auctions it runs: the average, low and high yield of each Treasury bill and bond auction, back to 1998. They are on Valet as the groups `AUC_TBILL_RESULTS` and `AUC_BOND_RESULTS`. Unlike the benchmark yields, their series metadata names no outside source and carries no reuse note; each response points only to the Bank's terms of use. On that reading they fall under the terms the site already uses for the policy rate and prime (free reuse with attribution, changes noted, no endorsement implied). That is a reading, not a grant, so the Bank was asked to confirm it on 2026-12-15, in the same email as the decision 0009 request.

Auction yields are not a daily market rate. Each is the yield on one bond on one day, and the gaps are long: the 10-year bond was auctioned 4 or 5 times a year from 2016 to 2019 and about 16 times in 2025. Treasury bills are auctioned every two weeks.

## Decision

The site can show four auction series: the 3-month Treasury bill (95 to 100 days) and new-issue 2-, 5- and 10-year nominal bonds, each at the average yield of its latest auction on or before the effective date, with the auction date beside it.

- The series sit behind `AUCTION_YIELDS` in `pipeline/ed/config.py`, which is False until the Bank confirms (or until the owner decides to rely on the terms). While False, the refresh does not fetch them and stops if any reaches a payload. While True, the refresh stops if any of the four is missing.
- A value counts as published the day after its auction.
- The 12-month change compares the latest auction with the latest auction of the same term on or before the date a year earlier, and is left out when that auction was more than 45 days before it.
- The summary's yield sentence uses the 10-year auction only when no benchmark yield has a value. The chart draws the 10-year auctions as dots, with no marker on the effective date.
- Reopenings flagged off the run, 3- and 30-year bonds, real return bonds and cash management bonds are not used.
- Version 2026-12 is not changed. The series first appear in the first refresh after the switch is turned on.

## To withdraw them

If the Bank says no after a version carrying them is committed: set `AUCTION_YIELDS = False`, remove the four `auc_*` series and the `auction` manifest entries from every committed version (as was done for table 10-10-0122-01 in version 2026-12), and rely on the fresh-history step before the repository goes public. `test_committed_versions_hold_no_withheld_series` fails until every version is clean.

## Consequences

- A rate on the page can be weeks old (Treasury bills) to months old (10-year bonds before 2020). Its date is always shown.
- An auction yield differs from the benchmark yield on the same day by a few basis points, and it is a specific bond whose term is close to, not exactly, the nominal one (10-year issues have 9.7 to 11.9 years to run at auction).
