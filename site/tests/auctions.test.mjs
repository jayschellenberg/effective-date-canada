// Government of Canada auction yields (decision 0010), through the same
// availability filter the page uses (data.asOf).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as rules from "../js/rules.js";
import * as cite from "../js/cite.js";
import * as series from "../js/series.js";
import * as dataMod from "../js/data.js";

const nextDay = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const auction = (dates, values) => ({ frequency: "auction", source: "auction", dates, values, available: dates.map(nextDay) });
const daily = (dates, values) => ({ frequency: "daily", source: "boc", dates, values, available: dates.map(nextDay) });

function version(rates) {
  return {
    manifest: { generated: "2026-12-15", data_through: {} },
    rates: { corra: daily(["2026-11-27", "2026-11-30"], [2.5, 2.5]), ...rates },
    target: { changes: [] }, slos: {}, national: {}, city: {}, citySlug: "winnipeg",
  };
}

const AUCTIONS = {
  auc_tbill_3m: auction(["2026-11-17"], [2.3]),
  auc_2y: auction(["2026-11-25"], [3.26]),
  auc_5y: auction(["2026-09-01"], [3.5]),
  auc_10y: auction(["2025-10-01", "2025-11-20", "2026-11-30", "2026-12-20"], [3.0, 3.2, 3.6, 3.7]),
};

const view = (data, cutoff) => rules.context(dataMod.asOf(data, cutoff), { city: "winnipeg", date: cutoff, type: "all" });
const text = (c) => rules.summary(c).join(" ");

test("an auction is shown only from the day after it is held", () => {
  // Cutoff November 30: the 30th's CORRA and auction are not yet published.
  const c = view(version(AUCTIONS), "2026-11-30");
  assert.equal(c.asOf, "2026-11-27");
  assert.equal(c.auc10.date, "2025-11-20");
  assert.equal(c.auc10.change12, null);
  assert.match(text(c), /The latest 10-year Government of Canada bond auction, on November 20, 2025, averaged a yield of 3\.20%\./);
});

test("the auction row, summary and source line agree once published", () => {
  const c = view(version(AUCTIONS), "2026-12-01");
  assert.equal(c.asOf, "2026-11-30");
  assert.deepEqual(c.rates.map((r) => r.key),
    ["policy", "corra", "prime", "mortgage_5y", "auc_tbill_3m", "auc_2y", "auc_5y", "auc_10y"]);
  const ten = c.rates.find((r) => r.key === "auc_10y");
  assert.equal(ten.date, "2026-11-30");
  assert.equal(ten.priorDate, "2025-11-20");
  assert.ok(Math.abs(ten.change12 - 0.4) < 1e-9);
  assert.equal(c.refs.auction, "2026-11-30");
  const s = text(c);
  assert.match(s, /The latest 10-year Government of Canada bond auction, on November 30, 2026, averaged a yield of 3\.60%, up 40 basis points from the auction a year earlier\./);
  assert.doesNotMatch(s, /2026-12-20|3\.70%|NaN|null|undefined/);
  assert.ok(rules.summarySources(c).includes("auction"));

  const manifest = { generated: "2026-12-15", sources: { auction: { publisher: "Bank of Canada", series: "Government of Canada securities auction results (3-month Treasury bills; 2-, 5- and 10-year nominal bonds)" } } };
  assert.deepEqual(cite.sourceLines(manifest, c.refs, ["boc", "auction", "fin"]), [
    "Source: Bank of Canada, Government of Canada securities auction results (3-month Treasury bills; 2-, 5- and 10-year nominal bonds). Latest auction used: November 30, 2026. Retrieved December 15, 2026.",
  ]);
});

test("auctions are read at the end of the rates chart, not the effective date", () => {
  // CORRA stops on the 27th, so the chart ends there; the auction of the 30th
  // is left out of the table and summary too.
  const data = version(AUCTIONS);
  data.rates.corra = daily(["2026-11-27"], [2.5]);
  const c = view(data, "2026-12-05");
  assert.equal(c.asOf, "2026-11-27");
  assert.equal(c.auc10.date, "2025-11-20");
});

test("a long gap before the year-earlier auction shows no change", () => {
  const c = view(version({ auc_10y: auction(["2025-08-01", "2026-11-30"], [3.0, 3.6]) }), "2026-12-01");
  assert.equal(c.auc10.change12, null);
  assert.equal(c.auc10.priorDate, "2025-08-01");
  assert.match(text(c), /averaged a yield of 3\.60%\./);
  assert.doesNotMatch(text(c), /basis points from the auction/);
});

test("gappedChange takes the window in days, inclusive", () => {
  const s = auction(["2025-10-16", "2026-11-30"], [3.0, 3.5]);
  assert.ok(Math.abs(series.gappedChange(s, "2026-11-30", 12, 45).change - 0.5) < 1e-9);
  assert.equal(series.gappedChange(s, "2026-11-30", 12, 44).change, null);
  assert.deepEqual(series.gappedChange(auction([], []), "2026-11-30", 12, 45), { change: null, priorDate: null });
});

test("an auction series with nothing published yet prints nothing", () => {
  const c = view(version({ auc_10y: auction(["2026-12-20"], [3.7]) }), "2026-12-01");
  assert.equal(c.auc10.value, null);
  assert.equal(c.refs.auction, null);
  assert.ok(!rules.summarySources(c).includes("auction"));
  assert.doesNotMatch(text(c), /auction|NaN|null|undefined/);
});

test("a benchmark yield with a value takes the summary; an empty one does not", () => {
  const monthly = (dates, values) => ({ frequency: "monthly", source: "fin", dates, values, available: dates });
  const both = view(version({ ...AUCTIONS, goc_10y: monthly(["2026-11-25"], [3.65]) }), "2026-12-01");
  assert.match(text(both), /benchmark bond yield was 3\.65%/);
  assert.doesNotMatch(text(both), /bond auction/);
  assert.deepEqual(rules.summarySources(both).filter((k) => k === "fin" || k === "auction"), ["fin"]);

  const empty = view(version({ ...AUCTIONS, goc_10y: monthly(["2026-12-30"], [3.65]) }), "2026-12-01");
  assert.match(text(empty), /bond auction, on November 30, 2026/);
});
