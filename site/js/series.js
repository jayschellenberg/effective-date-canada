// Reading series files: {dates: [...ISO], values: [...number|null],
// available?: [...ISO], frequency?}. `dates` are reference dates; `available`
// is the date each value is deemed published (see docs/methodology.md).
// Dates sort as strings, so comparisons are plain string comparisons.
//
// The page never reads a raw series. It reads publishedBy(s, cutoff): the
// points published on or before the effective date. Every helper below then
// works on that view, so nothing shown can come from a later release.

// Index of the last date on or before isoDate, or -1.
function lastIndexOnOrBefore(dates, isoDate) {
  let lo = 0;
  let hi = dates.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] <= isoDate) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

// Index of the last published value on or before isoDate, or -1.
function valueIndex(s, isoDate) {
  if (!s || !s.dates || !s.values) return -1;
  let i = lastIndexOnOrBefore(s.dates, isoDate);
  while (i >= 0 && (s.values[i] === null || s.values[i] === undefined)) i -= 1;
  return i;
}

// The last value on or before the date. null before the series starts.
export function valueOn(s, isoDate) {
  const i = valueIndex(s, isoDate);
  return i < 0 ? null : s.values[i];
}

// The date of the value valueOn would return.
export function dateOn(s, isoDate) {
  const i = valueIndex(s, isoDate);
  return i < 0 ? null : s.dates[i];
}

function daysIn(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// Move an ISO date by whole months, clamping the day to the month end.
export function shiftMonths(isoDate, months) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const day = Math.min(d, daysIn(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// "2026-11" to "2026-11-30".
export function monthEndIso(month) {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(daysIn(y, m)).padStart(2, "0")}`;
}

// The points of s published on or before cutoff: those whose `available`
// date (or, without one, whose own date) is on or before it. Points are
// checked one by one; publication order is not assumed to follow dates.
export function publishedBy(s, cutoff) {
  if (!s || !s.dates) return s;
  const avail = s.available || s.dates;
  const keep = [];
  for (let i = 0; i < s.dates.length; i += 1) {
    if (s.dates[i] <= cutoff && avail[i] <= cutoff) keep.push(i);
  }
  const { available: _drop, ...rest } = s;
  return {
    ...rest,
    dates: keep.map((i) => s.dates[i]),
    values: keep.map((i) => s.values[i]),
    available: keep.map((i) => avail[i]),
  };
}

// Policy rate changes announced on or before cutoff.
export function changesBy(target, cutoff) {
  const changes = (target && target.changes) || [];
  return { ...target, changes: changes.filter((c) => (c.available || c.date) <= cutoff) };
}

// Monthly, quarterly and annual values are compared by reference period.
const PERIODIC = new Set(["monthly", "quarterly", "annual"]);

// The value `months` before the value dated `at`. Periodic series match the
// same reference month (the August yield, taken on its last Wednesday, is
// compared with the previous August's, whatever day that fell on); daily and
// weekly series take the last value on or before the same date.
export function priorValue(s, at, months) {
  const then = shiftMonths(at, -months);
  if (s && PERIODIC.has(s.frequency)) {
    const month = then.slice(0, 7);
    const i = s.dates.findIndex((d) => d.slice(0, 7) === month);
    const v = i < 0 ? null : s.values[i];
    return v === undefined ? null : v;
  }
  return valueOn(s, then);
}

// Value on the date less the value `months` earlier, in the series' units.
// Anchored on the date of the value used, so a quarterly value for September
// 30 is compared with the prior September.
export function change(s, isoDate, months) {
  const at = dateOn(s, isoDate);
  if (at === null) return null;
  const now = valueOn(s, at);
  const then = priorValue(s, at, months);
  return then === null ? null : now - then;
}

// For irregular series such as auctions: the value on the date less the last
// value on or before `months` earlier, with the date of that earlier value.
// When the earlier value is more than windowDays before its target date the
// change is null, so a gap in the series is never read as a 12-month move.
export function gappedChange(s, isoDate, months, windowDays) {
  const at = dateOn(s, isoDate);
  if (at === null) return { change: null, priorDate: null };
  const target = shiftMonths(at, -months);
  const priorDate = dateOn(s, target);
  if (priorDate === null) return { change: null, priorDate: null };
  const gap = (Date.parse(`${target}T00:00:00Z`) - Date.parse(`${priorDate}T00:00:00Z`)) / 86_400_000;
  if (gap > windowDays) return { change: null, priorDate };
  return { change: valueOn(s, at) - valueOn(s, priorDate), priorDate };
}

// Ratio change: 0.031 for a 3.1% rise. For index series.
export function ratioChange(s, isoDate, months) {
  const at = dateOn(s, isoDate);
  if (at === null) return null;
  const now = valueOn(s, at);
  const then = priorValue(s, at, months);
  return then === null || then === 0 ? null : now / then - 1;
}

// How many observations in a row, ending at the last one on or before the
// date, satisfy the predicate. A missing value ends the run.
export function streak(s, isoDate, predicate) {
  if (!s || !s.dates) return 0;
  let i = lastIndexOnOrBefore(s.dates, isoDate);
  let n = 0;
  while (i >= 0) {
    const v = s.values[i];
    if (v === null || v === undefined || !predicate(v)) break;
    n += 1;
    i -= 1;
  }
  return n;
}

// True when a run of n observations ending on or before the date reaches
// the first published observation, so the real run may be longer.
export function streakAtStart(s, isoDate, n) {
  if (!s || !s.dates || n <= 0) return false;
  return lastIndexOnOrBefore(s.dates, isoDate) - n + 1 === 0;
}

// Observations with dates in [start, end], as {date, value}.
export function between(s, start, end) {
  if (!s || !s.dates) return [];
  const out = [];
  const last = lastIndexOnOrBefore(s.dates, end);
  for (let i = last; i >= 0 && s.dates[i] >= start; i -= 1) {
    out.push({ date: s.dates[i], value: s.values[i] });
  }
  return out.reverse();
}
