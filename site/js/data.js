// Loads the version list and one data version's files.
// data/latest.json names the newest version; each version folder is frozen.

import { changesBy, publishedBy } from "./series.js";

const BASE = "data/";

async function getJson(path, init) {
  const res = await fetch(BASE + path, init);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json();
}

// The version list, newest first. Not cached, so a refresh shows up at once.
export async function versions() {
  const pointer = await getJson("latest.json", { cache: "no-cache" });
  return pointer.versions || [];
}

export const CONDITIONS_FILES = ["manifest", "rates", "target", "slos", "bcpi", "rental", "permits"];

// Load the named files of version v, as {name: json}.
export async function load(v, names = CONDITIONS_FILES) {
  const parts = await Promise.all(names.map((n) => getJson(`v/${v}/${n}.json`)));
  return Object.fromEntries(names.map((n, i) => [n, parts[i]]));
}

const SERIES_FILES = ["rates", "slos", "bcpi", "rental", "permits"];

// The loaded version as it stood on cutoff: every series cut to the points
// published by then (series.publishedBy) and the policy changes announced by
// then. The manifest is passed through.
export function asOf(loaded, cutoff) {
  const out = { ...loaded };
  for (const stem of SERIES_FILES) {
    const files = loaded[stem] || {};
    out[stem] = Object.fromEntries(Object.entries(files).map(([k, s]) => [k, publishedBy(s, cutoff)]));
  }
  out.target = changesBy(loaded.target, cutoff);
  return out;
}
