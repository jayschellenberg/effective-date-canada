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
  assert.equal(construction(wpg.bcpi.nonres, "2013-03-01", "2018-03-01"),
    "Statistics Canada's construction price index for Winnipeg starts in Q1 2017.");
  assert.equal(construction(wpg.bcpi.nonres, "2021-12-01", "2026-12-01"), "");
  // Regina's index starts in 2023, so even the latest view has a note.
  const regina = readJson("city/regina.json");
  assert.match(coverage.chartNote([{ label: "Regina", what: "Statistics Canada's construction price index for Regina",
    raw: regina.bcpi.nonres, frequency: "quarterly", fmt: coverage.quarterLabel }], "2021-12-01", "2026-12-01"), /Regina starts in Q1 2023\./);
});

test("a derived line says when its first value falls, and the note goes once the window fills", () => {
  const line = (plotted) => [{ label: "Winnipeg permit", what: "Statistics Canada's monthly permit table", raw: wpg.permits.total,
    plotted, frequency: "monthly", fmt: coverage.monthLabel, derivedMonths: 11, derivedWords: "the first 12-month total is for" }];
  const expected = "Statistics Canada's monthly permit table starts in January 2018, so the first 12-month total is for December 2018.";
  // A window from June 2018: the monthly series exists but the totals do not until December.
  const partial = { dates: ["2018-06-30", "2018-11-30", "2018-12-31"], values: [null, null, 5] };
  assert.equal(coverage.chartNote(line(partial), "2018-06-01", "2023-06-01"), expected);
  const full = { dates: ["2019-01-31", "2019-02-28"], values: [5, 6] };
  assert.equal(coverage.chartNote(line(full), "2019-01-01", "2024-01-01"), "");
});

test("a line this site holds from later than its table says so", () => {
  assert.equal(coverage.chartNote([{ label: "Canada commercial rents", what: "x", raw: nat.crspi.all, frequency: "monthly", fmt: coverage.monthLabel }],
    "2013-03-01", "2018-03-01"),
  "This site's Canada commercial rents data starts in January 2016; Statistics Canada's table goes back to January 2006.");
});

test("lines with the same reason give one sentence", () => {
  const lines = ["nonres", "office", "school"].map((k) => ({ label: "Winnipeg", what: "Statistics Canada's construction price index for Winnipeg",
    raw: wpg.bcpi[k], frequency: "quarterly", fmt: coverage.quarterLabel }));
  assert.equal(coverage.chartNote(lines, "2013-03-01", "2018-03-01"), "Statistics Canada's construction price index for Winnipeg starts in Q1 2017.");
});

test("first publication dates come from availability, not the reference period", () => {
  const shown = (s, kind) => coverage.firstShownDate(coverage.firstAvailable(s, kind));
  assert.equal(shown(wpg.bcpi.highrise, "change12"), "2018-07-01");
  assert.equal(shown(wpg.permits.total, "sum12"), "2019-04-01");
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
    "Not yet published on March 1, 2018: the construction 12-month change (from July 1, 2018), the commercial rents 12-month change (from October 1, 2020) and the 12-month building permit total (from April 1, 2019).");
  // Just before and on each boundary.
  assert.match(coverage.notYetSentence(items(false).slice(0, 1), "2018-06-01"), /from July 1, 2018/);
  assert.equal(coverage.notYetSentence(items(false).slice(0, 1), "2018-07-01"), "");
  assert.equal(coverage.notYetSentence(items(false).slice(2), "2019-03-01").includes("April 1, 2019"), true);
  assert.equal(coverage.notYetSentence(items(false).slice(2), "2019-04-01"), "");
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
  for (const k of ["bcpi", "crspi", "permits", "slos"]) assert.equal(urls([k]).length, 1, k);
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
  assert.match(html, /id="copy-link"/);
  assert.match(html, /id="version-print"/);
});
