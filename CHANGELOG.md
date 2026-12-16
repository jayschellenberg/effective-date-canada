# Changelog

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
