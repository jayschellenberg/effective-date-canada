// Expense benchmarks page logic (decision 0015).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as bench from "../js/bench.js";

const ITEMS = bench.ITEM_ROWS.map((r) => r.key);
const AVAILABLE = { 2016: "2018-05-04", 2020: "2022-01-30", 2023: "2025-06-17", 2024: "2025-12-19" };
const OPTS = {
  industries: [{ slug: "hotels" }, { slug: "bowling" }],
  geos: { "00": "Canada", 46: "Manitoba", 48: "Alberta" },
  statuses: { 3: "All businesses", 2: "Incorporated businesses", 1: "Unincorporated businesses" },
  cities: [{ slug: "winnipeg", province: "Manitoba" }, { slug: "calgary", province: "Alberta" }],
  available: AVAILABLE,
  latest: "2026-12-01",
};

function stored(over = {}) {
  const i = ITEMS.map((k) => [k === "total" ? 91.1 : k === "profit" ? 8.9 : k === "rent" ? 8.9 : 1.0, 1, 2, 3, 4, "B", 50.0]);
  return { n: 21, b: [30, 49, 248, 981, 5000], r: [744.5, 44.6, 151.6, 654.4, 2127.4], q: "B", i, ...over };
}

test("unpack names the items and keeps suppressed cells null", () => {
  const s = stored();
  s.i[ITEMS.indexOf("rent")] = [8.9, null, 3.5, 14.1, 7.9, "C", 42.9];
  const row = bench.unpack(s, ITEMS);
  assert.deepEqual(row.items.rent, { values: [8.9, null, 3.5, 14.1, 7.9], grade: "C", reporting: 42.9 });
  assert.equal(row.n, 21);
  assert.equal(bench.unpack({}, ITEMS), null);
});

test("row state tells suppressed from absent", () => {
  const file = { 2024: { 46: { 3: stored(), 2: {} } } };
  assert.equal(bench.rowState(file, "2024", "46", "3"), "value");
  assert.equal(bench.rowState(file, "2024", "46", "2"), "suppressed");
  assert.equal(bench.rowState(file, "2024", "46", "1"), "absent");
  assert.equal(bench.rowState(file, "2023", "46", "3"), "absent");
});

test("a data year is offered only from its proven release date", () => {
  assert.deepEqual(bench.releasedBy(AVAILABLE, "2025-12-01"), ["2023", "2020", "2016"]);
  assert.deepEqual(bench.releasedBy(AVAILABLE, "2026-01-01"), ["2024", "2023", "2020", "2016"]);
  assert.deepEqual(bench.releasedBy(AVAILABLE, "2018-05-01"), []);
  assert.equal(bench.firstDateFrom("2018-05-04"), "2018-06-01");
  assert.equal(bench.firstDateFrom("2025-12-19"), "2026-01-01");
  assert.equal(bench.firstDateFrom("2026-03-01"), "2026-03-01");
});

test("the data's age is in months, then half years", () => {
  assert.equal(bench.monthsAfterYear("2024", "2026-12-01"), 23);
  assert.equal(bench.ageWords(bench.monthsAfterYear("2024", "2026-01-01")), "12 months");
  assert.equal(bench.ageWords(1), "1 month");
  assert.equal(bench.ageWords(23), "about 2 years");
  assert.equal(bench.ageWords(30), "about 2 and a half years");
});

test("a subject's revenue picks its size group, and only inside $30K to $5M", () => {
  const b = [30, 49, 248, 981, 5000];
  assert.deepEqual(bench.groupFor(40000, b), { group: 1 });
  assert.deepEqual(bench.groupFor(49000, b), { group: 2 });
  assert.deepEqual(bench.groupFor(750000, b), { group: 3 });
  assert.deepEqual(bench.groupFor(5000000, b), { group: 4 });
  assert.deepEqual(bench.groupFor(6000000, b), { outside: true });
  assert.deepEqual(bench.groupFor(20000, b), { outside: true });
  assert.equal(bench.groupFor(750000, [30, null, 248, 981, 5000]), null);
});

test("revenue ranges read in thousands and millions", () => {
  assert.equal(bench.rangeWords(30, 49), "$30K to $49K");
  assert.equal(bench.rangeWords(981, 5000), "$981K to $5M");
  assert.equal(bench.rangeWords(1250, 5000), "$1.25M to $5M");
  assert.equal(bench.pctText(null), "x");
  assert.equal(bench.thousands(744.5), "$744,500");
});

test("the URL picks the newest year released by the date", () => {
  const r = bench.read("?industry=bowling&geo=46&date=2025-12-01", OPTS);
  assert.deepEqual([r.industry, r.geo, r.status, r.date, r.year, r.note], ["bowling", "46", "3", "2025-12-01", "2023", null]);
  assert.equal(bench.read("", OPTS).year, "2024");
  assert.equal(bench.read("?date=2026-12-01&year=2020", OPTS).year, "2020");
});

test("a year not yet released by the date is refused", () => {
  const r = bench.read("?date=2025-12-01&year=2024", OPTS);
  assert.equal(r.year, "2023");
  assert.match(r.note, /2024 data had not been released by December 1, 2025/);
});

test("a city link opens its province; an early date moves to the first release", () => {
  const r = bench.read("?city=calgary&date=2012-03-01", OPTS);
  assert.equal(r.geo, "48");
  assert.equal(r.date, "2018-06-01");
  assert.equal(r.year, "2016");
  assert.match(r.note, /start with 2016 data/);
  assert.equal(bench.read("?city=nowhere", OPTS).geo, "00");
});

test("bad parameters fall back with a note", () => {
  const r = bench.read("?industry=casinos&geo=99&status=7", OPTS);
  assert.deepEqual([r.industry, r.geo, r.status], ["hotels", "00", "3"]);
  assert.match(r.note, /Industry casinos not found/);
  assert.match(r.note, /Province 99 not found/);
});

test("write leaves the year out when it is the latest", () => {
  const sel = { industry: "bowling", geo: "46", status: "3", date: "2026-12-01", year: "2024", v: "2026-12" };
  assert.equal(bench.write(sel, "2024"), "?industry=bowling&geo=46&status=3&date=2026-12-01&v=2026-12");
  assert.equal(bench.write({ ...sel, year: "2020" }, "2024"), "?industry=bowling&geo=46&status=3&date=2026-12-01&year=2020&v=2026-12");
});

test("the summary states only what the row holds", () => {
  const s = stored();
  s.i[ITEMS.indexOf("rent")] = [8.9, 1, 3.5, 14.1, 7.9, "C", 42.9];
  s.i[ITEMS.indexOf("fees")] = [1.3, 2.7, 0.8, 2.5, 1.0, "E", 76.2];
  s.i[ITEMS.indexOf("labour")] = [26.0, 9.5, 27.4, 29.6, 25.2, "B", 71.4];
  const text = bench.summary({ row: bench.unpack(s, ITEMS), year: "2024", industryLabel: "Bowling centres",
    geo: "46", geoName: "Manitoba", status: "3", statusLabel: "All businesses" }).join(" ");
  assert.match(text, /^ISED's 2024 figures cover 21 bowling centres in Manitoba with \$30,000 to \$5 million of revenue\./);
  assert.match(text, /average revenue was \$744,500/);
  assert.match(text, /total expenses were 91\.1% of revenue, leaving net profit of 8\.9%/);
  assert.match(text, /largest expense items were labour and commissions \(26\.0%\), rent/);
  assert.match(text, /only 42\.9% of businesses reported any/);
  assert.match(text, /grades one item E, use with caution: professional and business fees\./);
});

test("many weak items are counted, not listed", () => {
  const s = stored();
  s.i = s.i.map((v, k) => (k < 6 ? [...v.slice(0, 5), "E", v[6]] : v));
  const text = bench.summary({ row: bench.unpack(s, ITEMS), year: "2024", industryLabel: "Hotels",
    geo: "46", geoName: "Manitoba", status: "3", statusLabel: "All businesses" }).join(" ");
  assert.match(text, /ISED grades 6 of the 19 items E, use with caution; the table marks them\./);
});

test("a loss and a suppressed count are worded as such", () => {
  const s = stored({ n: null });
  s.i[ITEMS.indexOf("profit")] = [-3.2, 1, 2, 3, 4, "C", 100];
  const text = bench.summary({ row: bench.unpack(s, ITEMS), year: "2020", industryLabel: "Motels",
    geo: "00", geoName: "Canada", status: "2", statusLabel: "Incorporated businesses" }).join(" ");
  assert.match(text, /cover incorporated motels in Canada .* the number of businesses is not published/);
  assert.match(text, /leaving a net loss of 3\.2%/);
});

// ---------- Review fixes (Codex, December 16, 2026) ----------

test("a bare month is read as its first day, so it cannot unlock a later year", () => {
  const r = bench.read("?date=2025-12&year=2024", OPTS);
  assert.equal(r.date, "2025-12-01");
  assert.equal(r.year, "2023");
  assert.match(r.note, /read as December 1, 2025/);
  assert.match(r.note, /2024 data had not been released/);
});

test("inherited object keys are not accepted from the URL", () => {
  const r = bench.read("?status=constructor&geo=toString", OPTS);
  assert.equal(r.status, "3");
  assert.equal(r.geo, "00");
  assert.equal(bench.rowState({ 2024: { 46: {} } }, "2024", "46", "constructor"), "absent");
});

test("cutoffs in millions are shown exactly", () => {
  assert.equal(bench.rangeWords(981, 1879), "$981K to $1.879M");
  assert.equal(bench.rangeWords(1880, 5000), "$1.88M to $5M");
});

test("subject revenue reads separators, and a decimal comma as a decimal", () => {
  assert.equal(bench.parseDollars("$750,000"), 750000);
  assert.equal(bench.parseDollars("750 000"), 750000);
  assert.equal(bench.parseDollars("40 000,00"), 40000);
  assert.equal(bench.parseDollars("1,234,567.89"), 1234567.89);
  assert.equal(bench.parseDollars("75,00,000"), null);
  assert.equal(bench.parseDollars("-5"), null);
  assert.equal(bench.parseDollars("abc"), null);
});

test("a group average outside its published range is found and worded", () => {
  const row = bench.unpack(stored({ b: [30, 129, 387, 900, 5000], r: [700, 60, 665.9, 600, 2000] }), ITEMS);
  assert.deepEqual(bench.outsideRanges(row), [2]);
  assert.match(bench.outsideWords(row, [2]), /lower middle group's average \(\$665,900\) is outside its range \(\$129K to \$387K\)/);
  assert.deepEqual(bench.outsideRanges(bench.unpack(stored(), ITEMS)), []);
});
