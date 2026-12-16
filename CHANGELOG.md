# Changelog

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
