// Source lines, links to the source data, and the copy-link and print buttons.

import * as format from "./format.js";
import { write } from "./state.js";

// SITE_URL must end with a slash.
export const SITE_URL = "https://jayschellenberg.github.io/effective-date-canada/";
export const BYLINE = "Jason Schellenberg";

// The permanent link to a view: city, date, type and data version.
export function viewUrl({ city, date, type, v }) {
  return `${SITE_URL}${write({ city, date, type, v })}`;
}

// The line printed under the page title, so a printed or saved page names
// its data version and link.
export function printLine(sel) {
  const by = BYLINE ? ` Compiled by ${BYLINE}.` : "";
  return `Data version ${sel.v}.${by} ${viewUrl(sel)}`;
}

const quarter = (iso) => `Q${Math.ceil(Number(iso.slice(5, 7)) / 3)} ${iso.slice(0, 4)}`;
const monthYear = (iso) => format.longDate(iso).replace(/ \d{1,2},/, "");

// The reference date of the latest figure shown, worded for each source.
export const REF_WORDS = {
  boc: (iso) => `Latest daily or weekly value used: ${format.longDate(iso)}`,
  fin: (iso) => `Latest last-Wednesday value used: ${format.longDate(iso)}`,
  auction: (iso) => `Latest auction used: ${format.longDate(iso)}`,
  slos: (iso) => `Latest survey used: ${quarter(iso)}`,
  bcpi: (iso) => `Latest quarter used: ${quarter(iso)}`,
  cmhc: (iso) => `Latest survey used: October ${iso.slice(0, 4)}`,
  crspi: (iso) => `Latest month used: ${monthYear(iso)}`,
  permits: (iso) => `Latest month used: ${monthYear(iso)}`,
};

// One line per source key that has a figure on the page:
// "<Source: publisher | Adapted from publisher>, <series>. <reference date>.
// Retrieved <generated>.[ <note>]" The note is a licensor's no-endorsement
// sentence that must stay with the credit (CMHC, decision 0011). refs maps a
// key to the reference date of the latest figure shown
// (rules.context().refs); keys without one are left out. notes maps a key to
// a sentence placed after the series name, such as the province whose
// commercial rents index stands in for a city's.
//
// series maps a key to a replacement for the series name, such as the
// permit tables a chart actually uses (permitSeries).
export function sourceLines(manifest, refs, keys, notes = {}, series = {}) {
  const sources = manifest.sources || {};
  const retrieved = manifest.generated ? ` Retrieved ${format.longDate(manifest.generated)}.` : "";
  return keys
    .filter((k) => sources[k] && refs && refs[k])
    .map((k) => {
      const s = sources[k];
      const lead = s.publisher.startsWith("Adapted from") ? s.publisher : `Source: ${s.publisher}`;
      const ref = (REF_WORDS[k] || ((iso) => `Latest figure used: ${format.longDate(iso)}`))(refs[k]);
      const note = s.note ? ` ${s.note}` : "";
      const geo = notes[k] ? ` ${notes[k]}` : "";
      return `${lead}, ${series[k] || s.series}.${geo} ${ref}.${retrieved}${note}`;
    });
}

// Fill a .source-line element, one source per line.
export function fillSourceLine(el, manifest, refs, keys, notes, series) {
  el.replaceChildren(...sourceLines(manifest, refs, keys, notes, series).map((text) => {
    const span = document.createElement("span");
    span.className = "source-entry";
    span.textContent = text;
    return span;
  }));
}

// The permit tables a span of months draws on, oldest first, from a permit
// series' segments ({table, from, to}; decision 0014).
export function permitTables(segments, start, end) {
  return (segments || []).filter((g) => g.from <= end && g.to >= start).map((g) => g.table);
}

// The permit series name for those tables; null keeps the manifest's.
export function permitSeries(tables) {
  if (!tables.length) return null;
  const list = tables.length === 1 ? `table ${tables[0]}`
    : `tables ${tables.slice(0, -1).join(", ")} and ${tables.at(-1)}`;
  return `Building permits (${list})`;
}

// Links to the publisher's own table or page for each source key, so a
// reader can fetch the data themselves. Shown whether or not the page has a
// figure from the source on this date. Only sources in the published
// manifest are linked, so a withheld source never appears. A source's links
// come from manifest.sources[k].links, or its single url.
export function dataLinks(manifest, keys) {
  const sources = manifest.sources || {};
  const out = [];
  const seen = new Set();
  for (const k of keys) {
    const s = sources[k];
    if (!s) continue;
    const links = Array.isArray(s.links) && s.links.length ? s.links : s.url ? [{ label: s.series, url: s.url }] : [];
    for (const l of links) {
      if (!l || !l.url || seen.has(l.url)) continue;
      seen.add(l.url);
      out.push({ label: l.label, url: l.url });
    }
  }
  return out;
}

export function fillDataLinks(el, manifest, keys) {
  const links = dataLinks(manifest, keys);
  el.replaceChildren();
  if (!links.length) { el.hidden = true; return; }
  el.append(document.createTextNode("Source data: "));
  links.forEach((l, i) => {
    if (i) el.append(document.createTextNode(" · "));
    const a = document.createElement("a");
    a.href = l.url;
    a.textContent = l.label;
    a.rel = "external";
    el.append(a);
  });
  el.hidden = false;
}

// Wire the copy-link and print buttons once. getUrl returns the link to the
// view on screen. If the clipboard is refused, the link is shown to copy.
export function mount({ getUrl, copyButton, printButton, statusEl }) {
  let timer = null;
  copyButton.addEventListener("click", async () => {
    const url = getUrl();
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(url);
      statusEl.textContent = "Link copied.";
      timer = setTimeout(() => { statusEl.textContent = ""; }, 4000);
    } catch {
      statusEl.textContent = `Copy this link: ${url}`;
    }
  });
  printButton.addEventListener("click", () => window.print());
}
