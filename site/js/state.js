// URL state for the home page: ?city=<slug>&date=YYYY-MM-01&type=<slug>&v=YYYY-MM.
// Pure functions. The controller reads location.search and writes history.
// Effective dates are the first of a month (decision 0013): "as of December 1,
// 2026" shows every figure published on or before December 1.

export const TYPES = [
  { slug: "all", label: "All property types" },
  { slug: "multifamily", label: "Multifamily" },
  { slug: "office", label: "Office" },
  { slug: "retail", label: "Retail" },
  { slug: "industrial", label: "Industrial" },
  { slug: "institutional", label: "Institutional" },
];

export const DEFAULT_CITY = "winnipeg";
// The first selectable effective date (decision 0014).
export const EARLIEST = "2010-01-01";

const FIRST = /^(\d{4})-(0[1-9]|1[0-2])-01$/;
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DAY = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}$/;
const MONTH_NAME = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
const firstName = (iso) => MONTH_NAME.format(new Date(`${iso}T00:00:00Z`));

export function typeLabel(slug) {
  return (TYPES.find((t) => t.slug === slug) || TYPES[0]).label;
}

// Keep echoed user text short, so a long or odd parameter cannot fill the note.
function shown(raw) {
  return String(raw).slice(0, 24);
}

// Pick the data version. `versions` is newest first.
export function resolveVersion(v, versions) {
  const latest = versions[0];
  if (!v) return { v: latest, note: null };
  if (!versions.includes(v)) {
    return { v: latest, note: `Version ${shown(v)} not found. Showing the latest data.` };
  }
  if (v !== latest) {
    return { v, note: `This link shows data version ${v}. A newer version, ${latest}, is available.` };
  }
  return { v, note: null };
}

// The first of the month a data version was generated: its latest
// selectable date. firstOfMonth("2026-12-16") is "2026-12-01".
export function firstOfMonth(generated) {
  const match = /^(\d{4})-(\d{2})/.exec(generated || "");
  return match ? `${match[1]}-${match[2]}-01` : null;
}

// Every selectable date from first to last, newest first.
export function dateOptions(first, last) {
  const out = [];
  let [y, m] = first.split("-").map(Number);
  const [ly, lm] = last.split("-").map(Number);
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}-01`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out.reverse();
}

// dateOptions grouped by year, newest year first: [{year, dates}].
export function dateGroups(first, last) {
  const groups = [];
  for (const d of dateOptions(first, last)) {
    const year = d.slice(0, 4);
    if (!groups.length || groups[groups.length - 1].year !== year) groups.push({ year, dates: [] });
    groups[groups.length - 1].dates.push(d);
  }
  return groups;
}

// Read the query string. `range` gives the first and last selectable dates
// (both the first of a month); a missing or bad date falls back to range.latest.
// `cities` lists the slugs the data version carries.
export function read(search, versions, range = {}, cities = [DEFAULT_CITY]) {
  const params = new URLSearchParams(search || "");
  const notes = [];

  const version = resolveVersion(params.get("v"), versions);
  if (version.note) notes.push(version.note);

  const rawCity = params.get("city");
  let city = cities.includes(DEFAULT_CITY) ? DEFAULT_CITY : cities[0];
  if (rawCity) {
    if (cities.includes(rawCity)) city = rawCity;
    else notes.push(`City ${shown(rawCity)} not found. Showing Winnipeg.`);
  }

  const earliest = range.earliest ?? EARLIEST;
  const latest = range.latest ?? null;
  let date = latest;
  let rawDate = params.get("date");
  if (rawDate && MONTH.test(rawDate)) {
    // A bare month is read as its first day.
    notes.push(`Date ${shown(rawDate)} is read as ${firstName(`${rawDate}-01`)}.`);
    rawDate = `${rawDate}-01`;
  }
  if (rawDate) {
    const inRange = FIRST.test(rawDate) && rawDate >= earliest && (!latest || rawDate <= latest);
    if (inRange) date = rawDate;
    else if (DAY.test(rawDate) && !FIRST.test(rawDate)) {
      notes.push(`Effective dates are the first of a month; ${shown(rawDate)} is not. Showing the latest date.`);
    } else {
      notes.push(`Date ${shown(rawDate)} is outside the data. Showing the latest date.`);
    }
  }

  const rawType = params.get("type");
  let type = "all";
  if (rawType) {
    if (TYPES.some((t) => t.slug === rawType)) type = rawType;
    else notes.push(`Property type ${shown(rawType)} not found. Showing all types.`);
  }

  return { city, date, type, v: version.v, note: notes.length ? notes.join(" ") : null };
}

export function write({ city, date, type, v }) {
  return `?city=${city}&date=${date}&type=${type}&v=${v}`;
}
