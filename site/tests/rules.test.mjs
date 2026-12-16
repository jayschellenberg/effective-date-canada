import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as rules from "../js/rules.js";
import * as cite from "../js/cite.js";
import * as dataMod from "../js/data.js";

function ctx(overrides = {}) {
  return {
    asOf: "2026-11-30",
    type: "all",
    policy: { value: 2.5, change12: 0.25 },
    corra: 2.54,
    goc10: { value: 3.65, change12: 0.5, date: "2026-11-25" },
    goc5: { value: 3.41 },
    slos: { value: -6.48, date: "2026-07-31", streak: 2 },
    constructionLead: { key: "nonres", label: "Non-residential buildings", change12: 0.037, date: "2026-09-30" },
    rental: {
      vacancy: { value: 2.8, change12: 1.1, date: "2025-10-31" },
      rentWpg: { value: 1577 },
    },
    permitLead: { key: "total", sum: 3_894_300_000, change: 0.161, through: "2026-10-31" },
    ...overrides,
  };
}

const text = (c) => rules.summary(c).join(" ");

test("summary reads the shared values in order", () => {
  const s = rules.summary(ctx());
  assert.equal(s[0], "On November 30, 2026, the Bank of Canada's target for the overnight rate was 2.50%, up 25 basis points from a year earlier, and CORRA was 2.54%.");
  assert.equal(s[1], "The 10-year Government of Canada benchmark bond yield was 3.65% on November 25, 2026, up 50 basis points from a year earlier. The 5-year yield was 3.41%.");
  assert.equal(s[2], "Lenders reported net easing of business lending conditions in the Bank of Canada's Senior Loan Officer Survey for the third quarter of 2026 (balance of opinion -6.5).");
  assert.equal(s[3], "Winnipeg construction prices for new non-residential buildings rose 3.7% in the 12 months to the end of the third quarter of 2026.");
  assert.equal(s[4], "CMHC's October 2025 Rental Market Survey put the Winnipeg apartment vacancy rate at 2.8%, up from 1.7% a year earlier. The average two-bedroom rent was $1,577 a month.");
  assert.equal(s[5], "The value of building permits issued in Winnipeg totalled $3.89 billion in the 12 months to October 31, 2026, up 16.1% from the prior 12 months.");
});

test("summary says unchanged under 5 bp and sharply at 100 bp", () => {
  assert.match(text(ctx({ policy: { value: 2.5, change12: 0.04 } })), /2\.50%, unchanged from a year earlier/);
  assert.match(text(ctx({ goc10: { value: 3, change12: -1.25, date: "2026-11-25" } })), /down sharply from a year earlier, by 125 basis points/);
});

test("lending sentence: flat band and streaks", () => {
  assert.match(text(ctx({ slos: { value: 1.2, date: "2017-01-31", streak: 4 } })), /little net change in business lending conditions \(balance of opinion 1\.2\)/);
  assert.match(text(ctx({ slos: { value: 12, date: "2020-04-30", streak: 3 } })), /net tightening of business lending conditions for the third straight quarter/);
  assert.match(text(ctx({ slos: { value: 12, date: "2020-04-30", streak: 5, streakAtStart: true } })), /for at least the fifth straight quarter/);
});

test("missing values drop their sentence and never print null", () => {
  const s = text(ctx({ goc10: { value: null }, permitLead: { key: "total", sum: null }, rental: { vacancy: { value: null } } }));
  assert.doesNotMatch(s, /10-year|permits|vacancy|null|NaN|undefined/);
});

test("type picks the matching construction and permit series", () => {
  assert.equal(rules.BCPI_FOR_TYPE.multifamily, "highrise");
  assert.equal(rules.BCPI_FOR_TYPE.retail, "shopping");
  assert.equal(rules.PERMITS_FOR_TYPE.office, "commercial");
  assert.equal(rules.PERMITS_FOR_TYPE.industrial, "industrial");
});

test("rollingSum needs twelve published months", () => {
  const dates = [];
  const values = [];
  for (let i = 0; i < 24; i += 1) {
    const y = 2024 + Math.floor(i / 12);
    const m = (i % 12) + 1;
    dates.push(`${y}-${String(m).padStart(2, "0")}-28`);
    values.push(i < 12 ? 1 : 2);
  }
  const r = rules.rollingSum({ dates, values }, "2025-12-31");
  assert.deepEqual([r.sum, r.prior, r.change], [24, 12, 1]);
  values[20] = null;
  assert.equal(rules.rollingSum({ dates, values }, "2025-12-31").sum, null);
});

test("cite line carries the type, month and version", () => {
  const line = cite.line({ date: "2026-11", type: "office", v: "2026-12" });
  assert.match(line, /^Effective Date Canada, Market conditions for office in Winnipeg as of November 30, 2026: figures published on or before that date, data version 2026-12\./);
  assert.match(line, /\?date=2026-11&type=office&v=2026-12$/);
});

test("context and summary over the real data never print NaN, null or undefined", () => {
  const read = (n) => JSON.parse(readFileSync(new URL(`../data/v/2026-12/${n}.json`, import.meta.url), "utf8"));
  const data = Object.fromEntries(["manifest", "rates", "target", "slos", "bcpi", "rental", "permits"].map((n) => [n, read(n)]));
  for (const date of ["2016-12", "2018-06", "2020-04", "2023-03", "2026-11", "2026-12"]) {
    for (const type of ["all", "multifamily", "office", "retail", "industrial", "institutional"]) {
      const s = text(rules.context(data, { date, type }));
      assert.ok(s.length > 100, `${date} ${type}`);
      assert.doesNotMatch(s, /NaN|null|undefined/, `${date} ${type}: ${s}`);
    }
  }
  const c = rules.context(data, { date: "2026-11", type: "all" });
  assert.equal(c.asOf, "2026-11-30");
});

test("the committed data withholds table 10-10-0122-01 and nothing on the page names it", () => {
  const read = (n) => JSON.parse(readFileSync(new URL(`../data/v/2026-12/${n}.json`, import.meta.url), "utf8"));
  const data = Object.fromEntries(["manifest", "rates", "target", "slos", "bcpi", "rental", "permits"].map((n) => [n, read(n)]));
  const ends = { "2017-03": "2017-03-31", "2024-05": "2024-05-31", "2026-11": "2026-11-30", "2026-12": "2026-12-31" };
  for (const [date, end] of Object.entries(ends)) {
    const view = dataMod.asOf(data, end);
    const c = rules.context(view, { date, type: "all" });
    const shown = [text(c), ...c.rates.map((r) => r.label)].join(" ");
    assert.equal(c.goc10, null, date);
    assert.equal(c.refs.fin, null, date);
    assert.doesNotMatch(shown, /Government of Canada|Treasury bill|NaN|null|undefined/, `${date}: ${shown}`);
    assert.deepEqual(c.rates.map((r) => r.key), ["policy", "corra", "prime", "mortgage_5y"], date);
    assert.ok(!rules.summarySources(c).includes("fin"), date);
  }
});

test("a data version that carries the yields shows them", () => {
  const monthly = (dates, values) => ({ frequency: "monthly", source: "fin", dates, values, available: dates });
  const data = {
    manifest: { data_through: {} },
    rates: {
      goc_10y: monthly(["2025-11-26", "2026-11-25"], [3.15, 3.65]),
      tbill_3m: monthly(["2026-11-25"], [2.2]),
    },
    target: { changes: [] }, slos: {}, bcpi: {}, rental: {}, permits: {},
  };
  const c = rules.context(data, { date: "2026-11", type: "all" });
  assert.equal(c.goc10.date, "2026-11-25");
  assert.equal(c.refs.fin, "2026-11-25");
  assert.deepEqual(c.rates.map((r) => r.key), ["policy", "corra", "prime", "mortgage_5y", "tbill_3m", "goc_10y"]);
  assert.match(text(c), /10-year Government of Canada benchmark bond yield was 3\.65% on November 25, 2026, up 50 basis points/);
});

test("SLOS direction: within the flat band is no direction, and ends a streak", () => {
  assert.equal(rules.slosDirection(2.4), 0);
  assert.equal(rules.slosDirection(-2.4), 0);
  assert.equal(rules.slosDirection(2.5), 1);
  assert.equal(rules.slosDirection(-6), -1);
  // October 2025 case: 1.51, 0.67, 0.67 then 9.0 is one quarter of tightening, not four.
  const slos = { bus_overall: { frequency: "quarterly", dates: ["2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"], values: [1.51, 0.67, 0.67, 9.0] } };
  slos.bus_price = slos.bus_overall;
  slos.bus_nonprice = slos.bus_overall;
  const data = {
    manifest: { data_through: {} },
    rates: {}, target: { changes: [] }, slos, bcpi: {}, rental: {}, permits: {},
  };
  const ctx = rules.context(data, { date: "2026-01", type: "all" });
  assert.equal(ctx.slos.streak, 1);
  assert.doesNotMatch(rules.summary(ctx).join(" "), /straight quarter/);
});

test("summary sources list only sources with a sentence", () => {
  const only = ctx({ policy: null, goc10: null, slos: null, constructionLead: null, rental: null });
  assert.deepEqual(rules.summarySources(only), ["permits"]);
});

test("cite line carries the byline", () => {
  const line = cite.line({ date: "2026-11", type: "office", v: "2026-12" });
  assert.match(line, /data version 2026-12\. Jason Schellenberg\. https:\/\//);
});
