// Notes on short charts and figures not yet published (coverage.js), and
// the links to the source data under each exhibit (cite.dataLinks).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as coverage from "../js/coverage.js";
import * as cite from "../js/cite.js";

const VERSION = new URL("../data/v/2026-12/", import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, VERSION), "utf8"));
const wpg = readJson("city/winnipeg.json");
const nat = readJson("national.json");
const manifest = readJson("manifest.json");

const construction = (raw, start, end) => coverage.chartNote([{
  label: "Winnipeg construction price", what: "Statistics Canada's construction price index for Winnipeg",
  raw, frequency: "quarterly", fmt: coverage.quarterLabel,
}], start, end);

test("a chart whose table starts inside the window says when, and a full chart says nothing", () => {
  // Winnipeg's index covers Q1 2017 on but was first released in May 2018.
  assert.equal(construction(wpg.bcpi.nonres, "2013-03-01", "2018-03-01"),
    "Statistics Canada's construction price index for Winnipeg was first published on May 23, 2018, back to Q1 2017.");
  assert.equal(construction(wpg.bcpi.nonres, "2014-03-01", "2019-03-01"),
    "Statistics Canada's construction price index for Winnipeg starts in Q1 2017.");
  assert.equal(construction(wpg.bcpi.nonres, "2021-12-01", "2026-12-01"), "");
  // Regina's index starts in 2023, so even the latest view has a note.
  const regina = readJson("city/regina.json");
  assert.match(coverage.chartNote([{ label: "Regina", what: "Statistics Canada's construction price index for Regina",
    raw: regina.bcpi.nonres, frequency: "quarterly", fmt: coverage.quarterLabel }], "2021-12-01", "2026-12-01"), /Regina starts in Q1 2023\./);
});

test("a derived line says when its first value falls, and the note goes once the window fills", () => {
  const raw = { first: "2018-01-31", dates: ["2018-01-31", "2018-12-31"], values: [1, 5] };
  const line = (plotted) => [{ label: "Winnipeg permit", what: "Statistics Canada's monthly permit table", raw,
    plotted, frequency: "monthly", fmt: coverage.monthLabel, derivedMonths: 11, derivedWords: "the first 12-month total is for" }];
  const expected = "Statistics Canada's monthly permit table starts in January 2018, so the first 12-month total is for December 2018.";
  // A window from June 2018: the monthly series exists but the totals do not until December.
  const partial = { dates: ["2018-06-30", "2018-11-30", "2018-12-31"], values: [null, null, 5] };
  assert.equal(coverage.chartNote(line(partial), "2018-06-01", "2023-06-01"), expected);
  const full = { dates: ["2019-01-31", "2019-02-28"], values: [5, 6] };
  assert.equal(coverage.chartNote(line(full), "2019-01-01", "2024-01-01"), "");
});

test("a line this site holds from later than its table says so", () => {
  const raw = { first: "2006-01-31", dates: ["2016-01-31"], values: [100] };
  assert.equal(coverage.chartNote([{ label: "Canada commercial rents", what: "x", raw, frequency: "monthly", fmt: coverage.monthLabel }],
    "2013-03-01", "2018-03-01"),
  "This site's Canada commercial rents data starts in January 2016; Statistics Canada's table goes back to January 2006.");
});

test("lines with the same reason give one sentence", () => {
  const lines = ["nonres", "office", "school"].map((k) => ({ label: "Winnipeg", what: "Statistics Canada's construction price index for Winnipeg",
    raw: wpg.bcpi[k], frequency: "quarterly", fmt: coverage.quarterLabel }));
  assert.equal(coverage.chartNote(lines, "2013-03-01", "2018-03-01"), "Statistics Canada's construction price index for Winnipeg was first published on May 23, 2018, back to Q1 2017.");
});

test("first publication dates come from availability, not the reference period", () => {
  const shown = (s, kind) => coverage.firstShownDate(coverage.firstAvailable(s, kind));
  assert.equal(shown(wpg.bcpi.highrise, "change12"), "2018-07-01");
  // Permits now reach back to 2004 through the older tables (decision 0014).
  assert.equal(shown(wpg.permits.total, "sum12"), "2005-04-01");
  assert.equal(shown(wpg.crspi.all, "change12"), "2020-10-01");
  assert.equal(coverage.firstShownDate("2026-12-01"), "2026-12-01");
  assert.equal(coverage.firstShownDate("2026-12-02"), "2027-01-01");
  assert.equal(coverage.firstAvailable({ dates: [], values: [] }, "level"), null);
  assert.equal(coverage.firstAvailable(undefined, "change12"), null);
});

test("the not-yet line lists only figures first published after the date", () => {
  const items = (has) => [
    { name: "the construction 12-month change", has, series: wpg.bcpi.highrise, kind: "change12" },
    { name: "the commercial rents 12-month change", has, series: wpg.crspi.all, kind: "change12" },
    { name: "the 12-month building permit total", has, series: wpg.permits.total, kind: "sum12" },
  ];
  assert.equal(coverage.notYetSentence(items(false), "2018-03-01"),
    "Not yet published on March 1, 2018: the construction 12-month change (from July 1, 2018) and the commercial rents 12-month change (from October 1, 2020).");
  // Just before and on each boundary.
  assert.match(coverage.notYetSentence(items(false).slice(0, 1), "2018-06-01"), /from July 1, 2018/);
  assert.equal(coverage.notYetSentence(items(false).slice(0, 1), "2018-07-01"), "");
  assert.equal(coverage.notYetSentence(items(false).slice(2), "2005-03-01").includes("April 1, 2005"), true);
  assert.equal(coverage.notYetSentence(items(false).slice(2), "2005-04-01"), "");
  // A figure that has a value, or that is missing for another reason, is not listed.
  assert.equal(coverage.notYetSentence(items(true), "2018-03-01"), "");
  assert.equal(coverage.notYetSentence(items(false), "2026-12-01"), "");
});

test("every exhibit links its source data, both CMHC tables, and never a withheld source", () => {
  const urls = (keys) => cite.dataLinks(manifest, keys).map((l) => l.url);
  assert.equal(urls(["cmhc"]).length, 2);
  assert.match(urls(["cmhc"])[0], /pid=3410012701/);
  assert.match(urls(["cmhc"])[1], /pid=3410013301/);
  assert.deepEqual(urls(["boc", "auction", "fin"]), ["https://www.bankofcanada.ca/valet/observations/V39079,AVG.INTWO,V80691311,V80691335/csv"]);
  for (const k of ["bcpi", "crspi", "slos"]) assert.equal(urls([k]).length, 1, k);
  // Permits draw on three tables over time (decision 0014).
  assert.deepEqual(urls(["permits"]).map((u) => u.slice(-10)), ["3410029201", "3410006601", "3410000301"]);
  // An older manifest with only url still gives a link, and duplicates are dropped.
  const legacy = { sources: { bcpi: { series: "BCPI", url: "https://example.org/a" }, permits: { series: "P", url: "https://example.org/a" } } };
  assert.deepEqual(cite.dataLinks(legacy, ["bcpi", "permits"]), [{ label: "BCPI", url: "https://example.org/a" }]);
});

test("the page has a note and a data-links slot under every exhibit, and no citation box", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const ex of ["rates", "construction", "rental", "commercial", "permits", "lending"]) {
    assert.match(html, new RegExp(`id="${ex}-note"`), ex);
    assert.match(html, new RegExp(`id="${ex}-data"`), ex);
  }
  assert.doesNotMatch(html, /Cite this page|cite-text/);
  const bench = readFileSync(new URL("../benchmarks.html", import.meta.url), "utf8");
  const method = readFileSync(new URL("../methodology.html", import.meta.url), "utf8");
  for (const page of [html, bench, method]) {
    assert.match(page, /For reference only\. Please check and cite the original sources/);
    assert.doesNotMatch(page, /copy-link/);
  }
  assert.match(html, /id="version-print"/);
});

test("a derived figure is available once every input is (decision 0014)", () => {
  const s = { dates: ["2016-03-31", "2017-03-31"], values: [100, 103], available: ["2018-05-23", "2017-05-15"] };
  assert.equal(coverage.firstAvailable(s, "change12"), "2018-05-23");
  const m = {
    dates: Array.from({ length: 12 }, (_, i) => `2010-${String(i + 1).padStart(2, "0")}-28`),
    values: Array(12).fill(1),
    available: Array.from({ length: 12 }, (_, i) => (i === 0 ? "2011-06-01" : `2010-${String(i + 1).padStart(2, "0")}-28`)),
  };
  assert.equal(coverage.firstAvailable(m, "sum12"), "2011-06-01");
});

test("a chart note names a series' first release when it comes after the date", () => {
  const raw = { first: "2017-03-31", introduced: "2018-05-23", dates: ["2017-03-31"], values: [100], available: ["2018-05-23"] };
  const note = coverage.chartNote([{ label: "x", what: "Statistics Canada's index for Winnipeg", raw, plotted: { dates: [], values: [] },
    frequency: "quarterly", fmt: coverage.quarterLabel }], "2013-01-01", "2018-01-01");
  assert.equal(note, "Statistics Canada's index for Winnipeg was first published on May 23, 2018, back to Q1 2017.");
});

test("permit source lines name the tables the view uses", () => {
  const segments = [
    { table: "34-10-0003-01", from: "2004-01-31", to: "2010-12-31" },
    { table: "34-10-0066-01", from: "2011-01-31", to: "2017-12-31" },
    { table: "34-10-0292-01", from: "2018-01-31", to: "2026-10-31" }];
  assert.deepEqual(cite.permitTables(segments, "2024-01-01", "2026-12-01"), ["34-10-0292-01"]);
  assert.deepEqual(cite.permitTables(segments, "2009-01-01", "2015-01-01"), ["34-10-0003-01", "34-10-0066-01"]);
  assert.equal(cite.permitSeries(["34-10-0066-01", "34-10-0292-01"]), "Building permits (tables 34-10-0066-01 and 34-10-0292-01)");
  assert.equal(cite.permitSeries([]), null);
  const lines = cite.sourceLines({ sources: { permits: { publisher: "Adapted from Statistics Canada", series: "old" } } },
    { permits: "2026-10-31" }, ["permits"], {}, { permits: "Building permits (table 34-10-0292-01)" });
  assert.match(lines[0], /^Adapted from Statistics Canada, Building permits \(table 34-10-0292-01\)\./);
});
