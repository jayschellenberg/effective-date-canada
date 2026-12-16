// The "Cite this page" line, source lines and the print button.

import * as format from "./format.js";
import { typeLabel, write } from "./state.js";

// SITE_URL must end with a slash. Set BYLINE to the author's name.
export const SITE_URL = "https://jayschellenberg.github.io/effective-date-canada/";
export const BYLINE = "Jason Schellenberg";

// "Effective Date Canada, Market conditions for office in Calgary as of
// December 1, 2026: figures published on or before that date, data version
// 2026-12. <byline>. <link>". cityLabel is the city's name; rentNote, when
// the commercial rents line is a province's, says so.
export function line({ city, cityLabel, date, type, v, rentNote }) {
  const by = BYLINE ? ` ${BYLINE}.` : "";
  const note = rentNote ? ` ${rentNote}` : "";
  return `Effective Date Canada, Market conditions for ${typeLabel(type).toLowerCase()} in ${cityLabel || city} as of ${format.longDate(date)}: figures published on or before that date, data version ${v}.${note}${by} ${SITE_URL}${write({ city, date, type, v })}`;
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
export function sourceLines(manifest, refs, keys, notes = {}) {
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
      return `${lead}, ${s.series}.${geo} ${ref}.${retrieved}${note}`;
    });
}

// Fill a .source-line element, one source per line.
export function fillSourceLine(el, manifest, refs, keys, notes) {
  el.replaceChildren(...sourceLines(manifest, refs, keys, notes).map((text) => {
    const span = document.createElement("span");
    span.className = "source-entry";
    span.textContent = text;
    return span;
  }));
}

// Wire the copy and print buttons once.
export function mount({ textEl, copyButton, printButton, statusEl }) {
  copyButton.addEventListener("click", async () => {
    const text = textEl.textContent;
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = "Copied.";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(textEl);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      statusEl.textContent = "Selected. Press Control C or Command C to copy.";
    }
    setTimeout(() => { statusEl.textContent = ""; }, 4000);
  });
  printButton.addEventListener("click", () => window.print());
}
