# 0002. Primary agencies only

Date: 2026-12-13

## Context

Aggregators and data vendors carry Canadian rates and real estate series, but their terms limit reuse. Some series on the Bank of Canada's own Valet service are third-party data the Bank does not license for reuse (see decision 0009).

## Decision

Every series comes from the agency that publishes it: the Bank of Canada, Statistics Canada, or CMHC through Statistics Canada tables. Each source line names the publisher and table.

## Consequences

- Reuse terms are known for every series and listed in `docs/data-sources.md`.
- Some useful series (daily bond yields, commercial vacancy, cap rates) are left out.
