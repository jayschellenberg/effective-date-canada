# 0011. Rental data under the CMHC licence

Date: 2026-12-15

## Context

The rental figures (Winnipeg vacancy rate, Winnipeg and Brandon two-bedroom rents) come from Statistics Canada tables 34-10-0127-01 and 34-10-0133-01. The site credited them "Adapted from Statistics Canada" under the Statistics Canada Open Licence. Statistics Canada had told us its Open Licence does not cover the Bank of Canada data in table 10-10-0122-01 (decision 0009), which raised the same question for CMHC.

Each of the two tables carries this footnote (read 2026-12-15 through the Web Data Service `getCubeMetadata`): "These data are obtained from Canada Mortgage and Housing Corporation (CMHC) and are provided subject to CMHC Licence Agreement for the Use of Data." So the rental figures are under CMHC's licence, not the Open Licence.

The CMHC Licence Agreement for the Use of Data was read on 2026-12-15 on CMHC's site (https://www.cmhc-schl.gc.ca/about-us/terms-conditions/hmip-terms-conditions). Statistics Canada hosts the same text (https://www.statcan.gc.ca/en/reference/agreement_CMHC, page modified 2024-08-23). The agreement says the terms in force when the data is accessed apply; version 2026-12 was retrieved on 2026-12-13. Its main terms:

- A revocable, worldwide, royalty-free, non-exclusive licence to use, reproduce, publish, distribute or sell the Information and Value-added Products, and to sub-licence on consistent terms.
- Reproduce the Information accurately and acknowledge the source as the agreement sets out. No implied endorsement, no misrepresentation.
- Redistribution is allowed if the recipients agree to be bound by the terms.
- No CMHC name, crest, logos, domain names or other official marks on reproductions or material relating to a Value-added Product without CMHC's written permission.
- CMHC may require a use to be limited or stopped at any time, and the user must comply at once.
- Notices. On reproductions: "Source: Canada Mortgage and Housing Corporation (CMHC), name of product or information, reference date. This information is reproduced and distributed on an "as is" basis with the permission of CMHC." On Value-added Products: "Adapted from Canada Mortgage and Housing Corporation, name of product or information, reference date. This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product."

## Decision

The rental figures are kept and credited under the CMHC licence.

- The page is a Value-added Product. The rental source line reads "Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey (...), Statistics Canada tables 34-10-0127-01 and 34-10-0133-01. Latest survey used: October YYYY. Retrieved ..." followed by CMHC's no-endorsement sentence, on the same line. The footer of both pages repeats the CMHC credit, links the agreement and says use of the rental figures is subject to it.
- The data files are reproductions. Each CMHC series in `rental.json` carries a `notice` field in CMHC's "Source: ... as is" form, with the surveys it covers, a link to the agreement and "by using it you agree to those terms". The manifest notices carry the same. That is how the redistribution condition is met on a public site: the same browse-wrap form CMHC's own agreement uses ("By using the Information you agree to be bound"). This is a reading of the agreement, not legal advice.
- CMHC's name appears only where it credits the data (source lines, the summary's rental sentence, the rental exhibit's description and caption, the footer, the methodology, the data notices). It was removed from the masthead and the repository description, which are about the product rather than credits.
- Notices are now added per publisher only when that publisher's data is in the version. `fin` gets no automatic Statistics Canada notice; its attribution follows the permission it may get (decision 0009).
- Version 2026-12, never published, had its `cmhc` source entry and notices replaced and a `notice` field added to each rental series. No value changed. A test checks every committed version credits CMHC this way.

## If CMHC requires the use to stop

The site cannot yet drop the rental data cleanly: `site/js/data.js` loads `rental.json` for every page, the refresh always fetches the rental tables, and validation rejects an empty rental payload. The steps, untested:

1. Remove `rental` from `CONDITIONS_FILES` and `SERIES_FILES` in `site/js/data.js`, and the rental exhibit and summary sentence from `site/js/conditions.js`, `site/js/rules.js` and `site/index.html`.
2. Remove the `rental` stem from `statcan.SPECS`, `version.SERIES_FILES` and `validate`, and the `cmhc` entry from `sources.py`.
3. Delete `rental.json` and the `cmhc` manifest entries and notices from every committed version, update the tests, and redeploy.
4. If the repository is public by then, consider whether the history needs the same fresh start used for the yields.

## Consequences

- The README item "Confirm that the CMHC Rental Market Survey data ... is covered by the Open Licence, or get CMHC's permission" is closed: it is not covered by the Open Licence, and CMHC's own licence permits the use with these notices.
- The licence is revocable. If CMHC changes its terms, the terms in force at each retrieval apply to that version.
