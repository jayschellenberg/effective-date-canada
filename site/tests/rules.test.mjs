import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as rules from "../js/rules.js";
import * as cite from "../js/cite.js";
import * as dataMod from "../js/data.js";

function ctx(overrides = {}) {
  return {
    cityLabel: "Winnipeg",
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
      rent: { value: 1577, date: "2025-10-31" },
    },
    commercialLead: { key: "all", scope: "local", geo: "Winnipeg", fallback: false, change12: 0.023, date: "2026-09-30" },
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
  assert.equal(s[5], "Statistics Canada's commercial rents index for Winnipeg rose 2.3% in the 12 months to September 2026.");
  assert.equal(s[6], "The value of building permits issued in Winnipeg totalled $3.89 billion in the 12 months to October 31, 2026, up 16.1% from the prior 12 months.");
});

test("summary names the city, a province standing in, and pairs only same-period figures", () => {
  const s = text(ctx({
    cityLabel: "Regina",
    rental: { vacancy: { value: 2.7, change12: 0, date: "2025-10-31" }, rent: { value: 1400, date: "2024-10-31" } },
    commercialLead: { key: "all", scope: "local", geo: "Saskatchewan", fallback: true, change12: -0.004, date: "2026-09-30" },
  }));
  assert.match(s, /^On November 30/);
  assert.match(s, /Regina construction prices/);
  assert.match(s, /put the Regina apartment vacancy rate at 2\.7%, unchanged from a year earlier\./);
  // The rent is from an older survey than the vacancy rate, so it is left out.
  assert.doesNotMatch(s, /two-bedroom rent/);
  assert.match(s, /commercial rents index for Saskatchewan \(Statistics Canada publishes no index for Regina\) fell 0\.4% in the 12 months to September 2026\./);
  assert.match(s, /issued in Regina totalled/);
  const office = text(ctx({ commercialLead: { key: "office", scope: "national", geo: "Canada", change12: 0.01, date: "2026-09-30" } }));
  assert.match(office, /commercial rents index for office space in Canada rose 1\.0%/);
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
  const s = text(ctx({ goc10: { value: null }, permitLead: { key: "total", sum: null }, rental: { vacancy: { value: null } }, commercialLead: { change12: null } }));
  assert.doesNotMatch(s, /10-year|permits|vacancy|commercial|null|NaN|undefined/);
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

test("the print line and copied link carry the city, date, type and version", () => {
  const sel = { city: "calgary", date: "2026-11-01", type: "office", v: "2026-12" };
  assert.equal(cite.viewUrl(sel), "https://jayschellenberg.github.io/effective-date-canada/?city=calgary&date=2026-11-01&type=office&v=2026-12");
  assert.equal(cite.printLine(sel), `Data version 2026-12. Compiled by Jason Schellenberg. ${cite.viewUrl(sel)}`);
});

const VERSION = new URL("../data/v/2026-12/", import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, VERSION), "utf8"));
const national = () => Object.fromEntries(dataMod.NATIONAL_FILES.map((n) => [n, readJson(`${n}.json`)]));
const forCity = (slug) => dataMod.combine(national(), slug, readJson(`city/${slug}.json`));

test("context and summary over the real data never print NaN, null or undefined, in any city", () => {
  const nat = national();
  for (const { slug, label } of nat.manifest.cities) {
    const loaded = dataMod.combine(nat, slug, readJson(`city/${slug}.json`));
    for (const date of ["2010-01-01", "2013-06-01", "2017-01-01", "2018-06-01", "2020-04-01", "2023-03-01", "2026-11-01", "2026-12-01"]) {
      for (const type of ["all", "multifamily", "office", "retail", "industrial", "institutional"]) {
        const c = rules.context(dataMod.asOf(loaded, date), { city: slug, date, type });
        const s = text(c);
        assert.ok(s.length > 100, `${slug} ${date} ${type}`);
        assert.doesNotMatch(s, /NaN|null|undefined/, `${slug} ${date} ${type}: ${s}`);
        if (typeof c.constructionLead.change12 === "number") {
          const want = c.constructionLead.scope === "composite"
            ? new RegExp(`no ${label.replace(/[()]/g, "\\$&")} construction price index.*15-city composite`)
            : new RegExp(`${label.replace(/[()]/g, "\\$&")} construction prices`);
          assert.match(s, want, `${slug} ${date} ${type}`);
        }
      }
    }
  }
});

test("before a city's construction index, the 15-CMA composite leads (decision 0014)", () => {
  const loaded = forCity("quebec");
  const c = rules.context(dataMod.asOf(loaded, "2020-06-01"), { city: "quebec", date: "2020-06-01", type: "all" });
  assert.equal(c.constructionLead.scope, "composite");
  assert.equal(c.constructionLead.cityRow.date, null);
  assert.equal(c.constructionLead.cityRow.startsAfter, "2023-03-31");
  assert.equal(typeof c.constructionLead.change12, "number");
  assert.match(text(c), /published no Québec construction price index for new non-residential buildings by this date; across its 15-city composite, prices (rose|fell)/);
  const later = rules.context(dataMod.asOf(loaded, "2026-12-01"), { city: "quebec", date: "2026-12-01", type: "all" });
  assert.equal(later.constructionLead.scope, "city");
});

test("Canada's all-types rents lead while the chosen index has no 12-month change", () => {
  const loaded = forCity("winnipeg");
  const c = rules.context(dataMod.asOf(loaded, "2015-01-01"), { city: "winnipeg", date: "2015-01-01", type: "office" });
  assert.equal(c.commercialLead.scope, "national");
  assert.equal(c.commercialLead.key, "all");
  assert.equal(c.commercialLead.standIn.key, "office");
  assert.match(text(c), /commercial rents index for Canada (rose|fell|was unchanged)/);
  const own = rules.context(dataMod.asOf(loaded, "2015-01-01"), { city: "winnipeg", date: "2015-01-01", type: "all" });
  assert.equal(own.commercialLead.standIn.scope, "local");
});

test("a province stands in for a city with no commercial rents index", () => {
  const c = rules.context(dataMod.asOf(forCity("regina"), "2026-12-01"), { city: "regina", date: "2026-12-01", type: "all" });
  assert.equal(c.cityLabel, "Regina");
  assert.equal(c.commercial[0].geo, "Saskatchewan");
  assert.equal(c.commercial[0].fallback, true);
  assert.match(text(c), /index for Saskatchewan \(Statistics Canada publishes no index for Regina\)/);
  const w = rules.context(dataMod.asOf(forCity("winnipeg"), "2026-12-01"), { city: "winnipeg", date: "2026-12-01", type: "office" });
  assert.equal(w.commercialLead.scope, "national");
  assert.equal(w.commercialLead.key, "office");
  assert.equal(w.rental.extras.length, 1);
  assert.match(w.rental.extras[0].label, /^Brandon/);
});

test("construction is compared with the composite only for the same quarter", () => {
  const loaded = forCity("winnipeg");
  const q = (dates, values) => ({ frequency: "quarterly", source: "bcpi", dates, values, available: dates });
  loaded.national = { ...loaded.national, bcpi: { ...loaded.national.bcpi, nonres: q(["2025-06-30", "2026-06-30"], [100, 103]) } };
  const c = rules.context(dataMod.asOf(loaded, "2026-12-01"), { city: "winnipeg", date: "2026-12-01", type: "all" });
  const row = c.construction.find((r) => r.key === "nonres");
  assert.equal(row.date, "2026-09-30");
  assert.equal(row.compositeDate, "2026-06-30");
  assert.equal(row.compositeChange12, null);
});

test("the committed data withholds table 10-10-0122-01 and nothing on the page names it", () => {
  const loaded = forCity("winnipeg");
  for (const date of ["2017-03-01", "2024-05-01", "2026-11-01", "2026-12-01"]) {
    const c = rules.context(dataMod.asOf(loaded, date), { city: "winnipeg", date, type: "all" });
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
    target: { changes: [] }, slos: {}, national: {}, city: {},
  };
  const c = rules.context(data, { city: "winnipeg", date: "2026-12-01", type: "all" });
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
    rates: {}, target: { changes: [] }, slos, national: {}, city: {},
  };
  const ctx = rules.context(data, { city: "winnipeg", date: "2026-01-01", type: "all" });
  assert.equal(ctx.slos.streak, 1);
  assert.doesNotMatch(rules.summary(ctx).join(" "), /straight quarter/);
});

test("summary sources list only sources with a sentence", () => {
  const only = ctx({ policy: null, goc10: null, slos: null, constructionLead: null, rental: null, commercialLead: null });
  assert.deepEqual(rules.summarySources(only), ["permits"]);
});

test("every collection is cut to what was published by the effective date", () => {
  const future = (s) => ({ ...s, dates: [...s.dates, "2099-01-31"], values: [...s.values, 1], available: [...(s.available || s.dates), "2099-02-01"] });
  const loaded = forCity("winnipeg");
  let n = 0;
  for (const [, s] of dataMod.eachSeries(loaded)) { Object.assign(s, future(s)); n += 1; }
  assert.ok(n > 30);
  const view = dataMod.asOf(loaded, "2026-12-01");
  for (const [path, s] of dataMod.eachSeries(view)) {
    assert.ok(s.dates.every((d) => d <= "2026-12-01"), path);
    assert.ok(s.available.every((d) => d <= "2026-12-01"), path);
  }
  assert.ok(view.national.crspi.all.dates.length > 0);
  assert.ok(view.city.permits.total.dates.length > 0);
});

test("only the newest city request is applied", async () => {
  const run = dataMod.latestWins();
  let release;
  const slow = run(() => new Promise((r) => { release = r; }));
  const fast = run(async () => "regina");
  release("calgary");
  assert.deepEqual(await fast, { status: "ok", value: "regina" });
  assert.deepEqual(await slow, { status: "stale" });
  const failed = await run(async () => { throw new Error("404"); });
  assert.equal(failed.status, "error");
});

test("a failed city load is retried on the next request", async () => {
  let calls = 0;
  const get = dataMod.cityCache(async () => { calls += 1; if (calls === 1) throw new Error("offline"); return { ok: true }; });
  await assert.rejects(get("2026-12", "regina"));
  assert.deepEqual(await get("2026-12", "regina"), { ok: true });
  await get("2026-12", "regina");
  assert.equal(calls, 2);
});
