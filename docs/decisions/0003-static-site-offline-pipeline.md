# 0003. Static site with an offline pipeline

Date: 2026-12-13

## Context

The tool must cost nothing to run and need no server. The Bank of Canada's terms forbid working around its request limits, so visitors' browsers should not call Valet.

## Decision

A standard-library Python pipeline runs by hand once a month (on Windows, macOS or Linux) and writes small JSON files. The site is plain HTML, CSS and ES modules with D3 copied into the repo. There is no build step. GitHub Pages serves it.

## Consequences

- No server, no API key, no hosting bill.
- Data is as fresh as the last refresh.
