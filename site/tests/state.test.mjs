import { test } from "node:test";
import assert from "node:assert/strict";
import * as state from "../js/state.js";

const VERSIONS = ["2026-12", "2026-11"];
const RANGE = { earliest: "2017-01-01", latest: "2026-12-01" };
const CITIES = ["victoria", "winnipeg", "regina"];

test("state.read reads city, date, type and version", () => {
  const got = state.read("?city=regina&date=2026-11-01&type=office&v=2026-12", VERSIONS, RANGE, CITIES);
  assert.deepEqual(got, { city: "regina", date: "2026-11-01", type: "office", v: "2026-12", note: null });
});

test("state.read defaults to Winnipeg, the latest date, all types, latest version", () => {
  const got = state.read("", VERSIONS, RANGE, CITIES);
  assert.deepEqual(got, { city: "winnipeg", date: "2026-12-01", type: "all", v: "2026-12", note: null });
});

test("dates run from January 1, 2017 to the first of the build month", () => {
  assert.equal(state.read("?date=2017-01-01", VERSIONS, RANGE, CITIES).date, "2017-01-01");
  assert.equal(state.read("?date=2026-12-01", VERSIONS, RANGE, CITIES).date, "2026-12-01");
  const early = state.read("?date=2016-12-01", VERSIONS, RANGE, CITIES);
  assert.equal(early.date, "2026-12-01");
  assert.match(early.note, /Date 2016-12-01 is outside the data/);
  assert.equal(state.read("?date=2027-01-01", VERSIONS, RANGE, CITIES).date, "2026-12-01");
});

test("a bare month is read as its first day, with a note", () => {
  const got = state.read("?date=2026-11&type=office", VERSIONS, RANGE, CITIES);
  assert.equal(got.date, "2026-11-01");
  assert.equal(got.note, "Date 2026-11 is read as November 1, 2026.");
  // The 2016-12 month normalises to a date before the range.
  assert.equal(state.read("?date=2016-12", VERSIONS, RANGE, CITIES).date, "2026-12-01");
  assert.equal(state.read("?date=2017-01", VERSIONS, RANGE, CITIES).date, "2017-01-01");
});

test("a day other than the first is refused", () => {
  const got = state.read("?date=2026-11-30", VERSIONS, RANGE, CITIES);
  assert.equal(got.date, "2026-12-01");
  assert.match(got.note, /Effective dates are the first of a month; 2026-11-30 is not/);
});

test("state.read falls back on a bad city or type with a note", () => {
  const got = state.read("?city=atlantis&type=castle", VERSIONS, RANGE, CITIES);
  assert.equal(got.city, "winnipeg");
  assert.equal(got.type, "all");
  assert.match(got.note, /City atlantis not found\. Showing Winnipeg\./);
  assert.match(got.note, /Property type castle not found/);
});

test("firstOfMonth and dateOptions", () => {
  assert.equal(state.firstOfMonth("2026-12-16"), "2026-12-01");
  assert.equal(state.firstOfMonth(null), null);
  const opts = state.dateOptions("2025-11-01", "2026-02-01");
  assert.deepEqual(opts, ["2026-02-01", "2026-01-01", "2025-12-01", "2025-11-01"]);
  assert.equal(state.dateOptions(state.EARLIEST, "2026-12-01").length, 204);
  const groups = state.dateGroups("2025-11-01", "2026-02-01");
  assert.deepEqual(groups, [{ year: "2026", dates: ["2026-02-01", "2026-01-01"] },
    { year: "2025", dates: ["2025-12-01", "2025-11-01"] }]);
});

test("resolveVersion falls back with note", () => {
  assert.deepEqual(state.resolveVersion("2019-01", VERSIONS), {
    v: "2026-12",
    note: "Version 2019-01 not found. Showing the latest data.",
  });
  assert.deepEqual(state.resolveVersion(null, VERSIONS), { v: "2026-12", note: null });
  assert.deepEqual(state.resolveVersion("2026-12", VERSIONS), { v: "2026-12", note: null });
});

test("resolveVersion notes a newer version", () => {
  const got = state.resolveVersion("2026-11", VERSIONS);
  assert.equal(got.v, "2026-11");
  assert.equal(got.note, "This link shows data version 2026-11. A newer version, 2026-12, is available.");
});

test("state.write puts city, date, type and version in the query, and read gives them back", () => {
  const sel = { city: "regina", date: "2026-11-01", type: "office", v: "2026-12" };
  const url = state.write(sel);
  assert.equal(url, "?city=regina&date=2026-11-01&type=office&v=2026-12");
  assert.deepEqual(state.read(url, VERSIONS, RANGE, CITIES), { ...sel, note: null });
});
