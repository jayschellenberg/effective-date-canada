// The source-line rule: every exhibit that shows a number has a source line
// beneath it, and the page script fills that line. The rendered check, under
// several filter states, runs in the dev-browser (see the Task 14 report).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as cite from "../js/cite.js";

const SITE = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, SITE), "utf8");

// Exhibits that show no data: the citation box and the caveats list.
const NO_DATA = ["cite-box", "caveats"];

// Each exhibit block on a page: its classes, its body and its source-line ids.
function exhibits(html) {
  const found = [];
  const re = /<(section|aside)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  for (const [, , attrs, body] of html.matchAll(re)) {
    const cls = (attrs.match(/class="([^"]*)"/) || [, ""])[1].split(/\s+/);
    if (!cls.includes("exhibit")) continue;
    const id = (attrs.match(/aria-labelledby="([^"]*)"/) || [, "?"])[1];
    const sources = [...body.matchAll(/<p class="source-line" id="([^"]+)"/g)].map((m) => m[1]);
    found.push({ id, cls, body, sources });
  }
  return found;
}

const PAGES = [
  { page: "index.html", script: "js/conditions.js" },
];

for (const { page, script } of PAGES) {
  test(`${page}: every data exhibit has a source line`, () => {
    const list = exhibits(read(page));
    assert.ok(list.length >= 5, `found only ${list.length} exhibits`);
    for (const ex of list) {
      if (NO_DATA.some((c) => ex.cls.includes(c))) continue;
      assert.equal(ex.sources.length, 1, `${page} exhibit ${ex.id} has ${ex.sources.length} source lines`);
    }
  });

  test(`${page}: the page script fills every source line`, () => {
    const js = read(script);
    for (const ex of exhibits(read(page))) {
      for (const id of ex.sources) {
        assert.ok(js.includes(`"${id}"`), `${script} never names ${id}`);
      }
    }
  });

  test(`${page}: the no-data exhibits hold no chart, table or figure`, () => {
    for (const ex of exhibits(read(page))) {
      if (!NO_DATA.some((c) => ex.cls.includes(c))) continue;
      assert.doesNotMatch(ex.body, /chart-box|<table|<dl/, `${page} exhibit ${ex.id}`);
    }
  });
}

const REFS = { boc: "2026-12-10", fin: "2026-11-25", slos: "2026-09-30", bcpi: "2026-09-30", cmhc: "2025-10-31", crspi: "2026-09-30", permits: "2026-10-31" };

test("source lines follow the Source or Adapted from form and carry both dates", () => {
  const manifest = JSON.parse(read("data/v/2026-12/manifest.json"));
  // The benchmarks page writes its own line, dated by data year (benchmarks.js).
  const keys = Object.keys(manifest.sources).filter((k) => k !== "ised");
  const lines = cite.sourceLines(manifest, REFS, keys);
  assert.equal(lines.length, keys.length);
  for (const line of lines) {
    assert.match(line, /^(Source: |Adapted from Statistics Canada, |Adapted from Canada Mortgage and Housing Corporation, ).+\. Latest .+ used: .+\. Retrieved [A-Z][a-z]+ \d{1,2}, \d{4}\.( This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product\.)?$/);
  }
});

test("source lines use the figure's own reference date", () => {
  const manifest = { generated: "2026-12-13", sources: { bcpi: { publisher: "Adapted from Statistics Canada", series: "BCPI" }, permits: { publisher: "Adapted from Statistics Canada", series: "Permits" } } };
  assert.deepEqual(cite.sourceLines(manifest, { bcpi: "2020-03-31", permits: "2020-02-29" }, ["bcpi", "permits"]), [
    "Adapted from Statistics Canada, BCPI. Latest quarter used: Q1 2020. Retrieved December 13, 2026.",
    "Adapted from Statistics Canada, Permits. Latest month used: February 2020. Retrieved December 13, 2026.",
  ]);
});

test("a source with no figure on the page is not cited", () => {
  const manifest = JSON.parse(read("data/v/2026-12/manifest.json"));
  assert.deepEqual(cite.sourceLines(manifest, { ...REFS, permits: null }, ["permits"]), []);
});

test("every Statistics Canada table is credited with Adapted from", () => {
  const manifest = JSON.parse(read("data/v/2026-12/manifest.json"));
  for (const key of ["bcpi", "permits", "crspi"]) {
    assert.ok(cite.sourceLines(manifest, REFS, [key])[0].startsWith("Adapted from Statistics Canada"), key);
  }
});

test("rental figures are credited to CMHC under its licence, not to Statistics Canada", () => {
  // The rental tables carry CMHC data under the CMHC licence (decision 0011).
  const manifest = JSON.parse(read("data/v/2026-12/manifest.json"));
  const [line] = cite.sourceLines(manifest, REFS, ["cmhc"]);
  assert.ok(line.startsWith("Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey"), line);
  assert.match(line, /34-10-0127-01/);
  assert.match(line, /34-10-0133-01/);
  assert.ok(line.endsWith("This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product."), line);
  assert.doesNotMatch(line, /Statistics Canada of this product/);
});

test("the footer credits each licensor and links the CMHC licence", () => {
  for (const page of ["index.html", "methodology.html"]) {
    const html = read(page);
    const footer = html.slice(html.indexOf('<footer class="site-footer">'), html.indexOf("</footer>"));
    assert.match(footer, /This does not constitute an endorsement by Statistics Canada of this product\./, page);
    assert.match(footer, /This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product\./, page);
    assert.match(footer, /href="https:\/\/www\.cmhc-schl\.gc\.ca\/about-us\/terms-conditions\/hmip-terms-conditions"/, page);
    assert.match(footer, /the Bank does not endorse this site/, page);
    // CMHC's name appears only to credit its data, not in the masthead.
    const head = html.slice(0, html.indexOf("</header>"));
    assert.doesNotMatch(head, /CMHC|Mortgage and Housing/, page);
  }
});

test("a province's commercial rents index is named in the source line", () => {
  const manifest = JSON.parse(read("data/v/2026-12/manifest.json"));
  const [line] = cite.sourceLines(manifest, REFS, ["crspi"], { crspi: "Saskatchewan index; Statistics Canada publishes none for Regina." });
  assert.equal(line, "Adapted from Statistics Canada, Commercial rents services price index, monthly (table 18-10-0255-01). Saskatchewan index; Statistics Canada publishes none for Regina. Latest month used: September 2026. Retrieved December 16, 2026.");
});

test("a withheld source has no citation even with a date", () => {
  // Table 10-10-0122-01 is withheld (decision 0009): the manifest carries no
  // fin note, so the rates exhibit cites the Bank of Canada alone.
  const manifest = JSON.parse(read("data/v/2026-12/manifest.json"));
  assert.ok(!("fin" in manifest.sources));
  assert.deepEqual(cite.sourceLines(manifest, REFS, ["fin"]), []);
  assert.equal(cite.sourceLines(manifest, REFS, ["boc", "fin"]).length, 1);
});
