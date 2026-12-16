// Loads the version list and one data version's files for one city.
// data/latest.json names the newest version and when it was built.
//
// A version folder holds the national files (manifest, rates, target, slos,
// national) and one file per city (city/<slug>.json). The page loads the
// national files once per version and one city file per city shown.

import { changesBy, publishedBy } from "./series.js";

const BASE = "data/";

async function getJson(path, built, init) {
  // ?r= changes whenever a version is rebuilt, so a browser never mixes a
  // cached old file with new ones.
  const url = built ? `${BASE}${path}?r=${encodeURIComponent(built)}` : BASE + path;
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json();
}

// The version list, newest first, and the build stamp. Not cached, so a
// refresh shows up at once.
export async function versions() {
  const pointer = await getJson("latest.json", null, { cache: "no-cache" });
  return { versions: pointer.versions || [], built: pointer.built || null };
}

export const NATIONAL_FILES = ["manifest", "rates", "target", "slos", "national"];

// The national files of version v, as {name: json}.
export async function loadNational(v, built) {
  const parts = await Promise.all(NATIONAL_FILES.map((n) => getJson(`v/${v}/${n}.json`, built)));
  return Object.fromEntries(NATIONAL_FILES.map((n, i) => [n, parts[i]]));
}

// One city's file of version v: {bcpi, rental, permits, crspi}.
export async function loadCity(v, slug, built) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Bad city ${slug}`);
  return getJson(`v/${v}/city/${slug}.json`, built);
}

// The page's data: national files plus one city, in one structure.
export function combine(national, slug, cityFile) {
  return { ...national, citySlug: slug, city: cityFile };
}

// Every series in the combined data, as [path, series]: rates/<k>, slos/<k>,
// national/<group>/<k>, city/<group>/<k>. The target changes are not series.
export function* eachSeries(data) {
  for (const stem of ["rates", "slos"]) {
    for (const [k, s] of Object.entries(data[stem] || {})) yield [`${stem}/${k}`, s];
  }
  for (const top of ["national", "city"]) {
    for (const [group, members] of Object.entries(data[top] || {})) {
      for (const [k, s] of Object.entries(members || {})) yield [`${top}/${group}/${k}`, s];
    }
  }
}

const mapGroups = (groups, fn) => Object.fromEntries(Object.entries(groups || {})
  .map(([g, members]) => [g, Object.fromEntries(Object.entries(members || {}).map(([k, s]) => [k, fn(s)]))]));

// The data as it stood on cutoff: every series in every collection cut to
// the points published by then (series.publishedBy) and the policy changes
// announced by then. The manifest is passed through.
export function asOf(loaded, cutoff) {
  const cut = (s) => publishedBy(s, cutoff);
  const out = { ...loaded };
  for (const stem of ["rates", "slos"]) {
    out[stem] = Object.fromEntries(Object.entries(loaded[stem] || {}).map(([k, s]) => [k, cut(s)]));
  }
  out.national = mapGroups(loaded.national, cut);
  out.city = mapGroups(loaded.city, cut);
  out.target = changesBy(loaded.target, cutoff);
  return out;
}

// City files by version and slug. A failed load is forgotten, so the next
// request tries again.
export function cityCache(loader = loadCity) {
  const cache = new Map();
  return (v, slug, built) => {
    const key = `${v}/${slug}`;
    if (!cache.has(key)) {
      const p = loader(v, slug, built);
      cache.set(key, p);
      p.catch(() => cache.delete(key));
    }
    return cache.get(key);
  };
}

// Run tasks so that only the newest one's result counts. Each call resolves
// {status: "ok", value}, {status: "error", error}, or {status: "stale"} when
// a later call started before it finished.
export function latestWins() {
  let token = 0;
  return async (task) => {
    token += 1;
    const mine = token;
    try {
      const value = await task();
      return mine === token ? { status: "ok", value } : { status: "stale" };
    } catch (error) {
      return mine === token ? { status: "error", error } : { status: "stale" };
    }
  };
}
