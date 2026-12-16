// Why a chart is short, and when a missing headline figure first appears.
// Pure functions of the series, so the tests can run them without a page.
//
// Three different dates matter and are kept apart:
// - table start: the first reference period in the source table (series.first);
// - loaded start: the first observation this site holds (series.dates[0]);
// - availability: the day a figure counts as published (series.available);
// - first release: when Statistics Canada first published the series at all
//   (series.introduced, decision 0014). No value is available before it.

import * as format from "./format.js";
import { shiftMonths } from "./series.js";

const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const DAY = 86_400_000;
const days = (a, b) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY;

// How late a line's first point may sit after the window start before it
// counts as short, by sampling: one period plus a little.
const SLACK = { daily: 10, weekly: 10, monthly: 40, quarterly: 100, annual: 370 };

export const quarterLabel = (iso) => `Q${Math.ceil(Number(iso.slice(5, 7)) / 3)} ${iso.slice(0, 4)}`;
export const monthLabel = (iso) => format.longDate(iso).replace(/ \d{1,2},/, "");
export const surveyLabel = (iso) => `October ${iso.slice(0, 4)}`;

// The first date in [start, end] that carries a number.
export function firstPlotted(line, start, end) {
  const dates = (line && line.dates) || [];
  const values = (line && line.values) || [];
  for (let i = 0; i < dates.length; i += 1) {
    if (dates[i] >= start && dates[i] <= end && isNum(values[i])) return dates[i];
  }
  return null;
}

// One sentence per reason a line starts after the chart's window start.
// Each line: { label, what, plotted: {dates, values}, raw (the stored series,
// with first and dates), frequency, fmt, derivedMonths (11 for a 12-month
// total), derivedWords }. Lines that give the same sentence are merged.
export function chartNote(lines, start, end) {
  const sentences = [];
  for (const line of lines) {
    if (!line || !line.raw) continue;
    const slack = SLACK[line.frequency] ?? 40;
    const plottedFirst = firstPlotted(line.plotted || line.raw, start, end);
    if (plottedFirst && days(start, plottedFirst) <= slack) continue;
    const fmt = line.fmt || format.longDate;
    const at = line.fmt ? "in" : "on";
    const tableFirst = line.raw.first || null;
    const loadedFirst = (line.raw.dates || [])[0] || null;
    const derived = line.derivedMonths
      ? (from) => `, so ${line.derivedWords} ${fmt(shiftMonths(from, line.derivedMonths))}` : () => "";
    let text;
    if (line.raw.introduced && line.raw.introduced > end && tableFirst) {
      text = `${line.what} was first published on ${format.longDate(line.raw.introduced)}, back to ${fmt(tableFirst)}${derived(tableFirst)}.`;
    } else if (tableFirst && (!loadedFirst || loadedFirst <= tableFirst)) {
      text = `${line.what} starts ${at} ${fmt(tableFirst)}${derived(tableFirst)}.`;
    } else if (loadedFirst) {
      const older = tableFirst ? `; Statistics Canada's table goes back to ${fmt(tableFirst)}` : "";
      text = `This site's ${line.label} data starts ${at} ${fmt(loadedFirst)}${derived(loadedFirst)}${older}.`;
    } else {
      continue;
    }
    if (!sentences.includes(text)) sentences.push(text);
  }
  return sentences.join(" ");
}

// The first-of-month effective date on or after an availability date: the
// first date the page can show a figure published that day.
export function firstShownDate(available) {
  if (!available) return null;
  if (available.endsWith("-01")) return available;
  return `${shiftMonths(`${available.slice(0, 7)}-01`, 1)}`;
}

// When the first value of a derived figure counts as published: the latest
// availability of every observation it uses. kind "level": the first
// observation; "change12": the first observation with one 12 months earlier;
// "sum12": the twelfth consecutive month.
export function firstAvailable(s, kind) {
  if (!s || !s.dates || !s.dates.length) return null;
  const avail = s.available || s.dates;
  const ok = (i) => isNum(s.values[i]);
  const latestOf = (...is) => is.map((i) => avail[i]).sort().pop();
  if (kind === "level") {
    const i = s.dates.findIndex((_, j) => ok(j));
    return i < 0 ? null : avail[i];
  }
  if (kind === "change12") {
    const byMonth = new Map(s.dates.map((d, j) => [d.slice(0, 7), j]));
    for (let i = 0; i < s.dates.length; i += 1) {
      const prior = byMonth.get(`${Number(s.dates[i].slice(0, 4)) - 1}${s.dates[i].slice(4, 7)}`);
      if (ok(i) && prior !== undefined && ok(prior)) return latestOf(i, prior);
    }
    return null;
  }
  if (kind === "sum12") {
    let run = 0;
    for (let i = 0; i < s.dates.length; i += 1) {
      const gap = i > 0 ? days(s.dates[i - 1], s.dates[i]) : 0;
      run = ok(i) && gap <= 31 ? run + 1 : ok(i) ? 1 : 0;
      if (run >= 12) return latestOf(...Array.from({ length: 12 }, (_, k) => i - k));
    }
    return null;
  }
  return null;
}

// Headline figures that have no value on the effective date only because
// they are first published later. items: [{ name, has (bool), series, kind }].
// Returns "" or one sentence naming each with the first date that shows it.
export function notYetSentence(items, cutoff) {
  const later = items
    .filter((it) => !it.has)
    .map((it) => ({ ...it, shown: firstShownDate(firstAvailable(it.series, it.kind)) }))
    .filter((it) => it.shown && it.shown > cutoff);
  if (!later.length) return "";
  const parts = later.map((it) => `${it.name} (from ${format.longDate(it.shown)})`);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `Not yet published on ${format.longDate(cutoff)}: ${list}.`;
}
