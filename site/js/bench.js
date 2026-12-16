// Expense benchmarks (decision 0015): pure functions for the benchmarks page.
// Figures are ISED's Financial Performance Data as published: each expense
// item as a percent of revenue for businesses with $30,000 to $5 million of
// revenue, by industry, province and incorporation status. Nothing here
// derives a figure ISED suppressed.
//
// A stored row (benchmarks/<industry>.json, by year, province code and
// status) is {n, b, r, q, i}: business count, the size-group revenue bounds
// ($ thousands), average revenue ($ thousands, whole industry then the four
// groups), the revenue grade, and the expense items in index.items order,
// each [whole, g1, g2, g3, g4, grade, % reporting]. null is a suppressed
// cell; {} is a row with nothing published.

import * as format from "./format.js";
import { dateGroups } from "./state.js";

export const DEFAULT_INDUSTRY = "hotels";
export const DEFAULT_GEO = "00";
export const DEFAULT_STATUS = "3";

export const GROUPS = ["Whole industry", "Bottom quartile", "Lower middle", "Upper middle", "Top quartile"];

// Display rows: key, label, nesting level. Labels follow decision 0015:
// ISED's rent covers machinery and equipment as well as property.
export const ITEM_ROWS = [
  { key: "cos", label: "Cost of sales (direct expenses)", level: 0 },
  { key: "wages", label: "Wages and benefits", level: 1 },
  { key: "purchases", label: "Purchases, materials and subcontracts", level: 1 },
  { key: "open_inv", label: "Opening inventory", level: 1 },
  { key: "close_inv", label: "Closing inventory (deducted)", level: 1 },
  { key: "opex", label: "Operating expenses (indirect)", level: 0 },
  { key: "labour", label: "Labour and commissions", level: 1 },
  { key: "amort", label: "Amortization and depletion", level: 1 },
  { key: "repairs", label: "Repairs and maintenance", level: 1 },
  { key: "utilities", label: "Utilities and telephone", level: 1 },
  { key: "rent", label: "Rent (land, buildings, machinery and equipment)", level: 1 },
  { key: "interest", label: "Interest and bank charges", level: 1 },
  { key: "fees", label: "Professional and business fees", level: 1 },
  { key: "advertising", label: "Advertising and promotion", level: 1 },
  { key: "delivery", label: "Delivery, shipping and warehouse", level: 1 },
  { key: "insurance", label: "Insurance", level: 1 },
  { key: "other", label: "Other expenses", level: 1 },
  { key: "total", label: "Total expenses", level: 0 },
  { key: "profit", label: "Net profit (loss)", level: 0 },
];
const LABEL = Object.fromEntries(ITEM_ROWS.map((r) => [r.key, r.label]));
// Items named in the summary's "largest items": the detail lines.
const DETAIL = ["wages", "purchases", "labour", "amort", "repairs", "utilities", "rent", "interest", "fees",
  "advertising", "delivery", "insurance", "other"];

export const GRADES = { A: "excellent", B: "very good", C: "good", D: "acceptable", E: "use with caution" };

const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const FIRST = /^(\d{4})-(0[1-9]|1[0-2])-01$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const shown = (raw) => String(raw).slice(0, 24);

// ---------- Rows ----------

// The readable form of a stored row, or null when nothing was published.
export function unpack(stored, items) {
  if (!stored || stored.n === undefined && !stored.i) return null;
  const out = { n: stored.n ?? null, bounds: stored.b || null, rev: stored.r || null, q: stored.q ?? null, items: {} };
  (stored.i || []).forEach((vals, k) => {
    out.items[items[k]] = { values: vals.slice(0, 5), grade: vals[5] ?? null, reporting: vals[6] ?? null };
  });
  return out;
}

// What the file holds for one view: "value", "suppressed" (a row with
// nothing published) or "absent" (no row in ISED's file).
export function rowState(file, year, geo, status) {
  const stored = ((file || {})[year] || {})[geo];
  if (!stored || !Object.hasOwn(stored, status)) return "absent";
  return Object.keys(stored[status]).length ? "value" : "suppressed";
}

// ---------- Years and dates ----------

// The data years released on or before cutoff, newest first.
export function releasedBy(available, cutoff) {
  return Object.keys(available || {}).filter((y) => available[y] <= cutoff).sort().reverse();
}

// The first of the month on or after an ISO date: the first effective date
// on which a release dated `iso` is shown.
export function firstDateFrom(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  if (d === 1) return iso;
  const next = m === 12 ? [y + 1, 1] : [y, m + 1];
  return `${next[0]}-${String(next[1]).padStart(2, "0")}-01`;
}

// Whole months from the end of a data year to a date: the data's age.
export function monthsAfterYear(year, iso) {
  const [y, m] = iso.split("-").map(Number);
  return (y - Number(year) - 1) * 12 + m - 1;
}

export function ageWords(months) {
  if (months < 1) return "less than a month";
  if (months < 18) return `${months} month${months === 1 ? "" : "s"}`;
  // Nearest half year: 23 months is "about 2 years", 30 "about 2 and a half years".
  const halves = Math.round(months / 6);
  const years = Math.floor(halves / 2);
  return `about ${years}${halves % 2 ? " and a half" : ""} years`;
}

// ---------- Size groups ----------

// Which size group a revenue (in dollars) falls in, from a row's bounds
// ($ thousands): 1 to 4, or null when the bounds are not published. Values
// outside $30,000 to $5 million are not placed: {outside: true}.
export function groupFor(dollars, bounds, range = [30, 5000]) {
  if (!isNum(dollars)) return null;
  const k = dollars / 1000;
  if (k < range[0] || k > range[1]) return { outside: true };
  if (!bounds || bounds.some((x) => !isNum(x))) return null;
  for (let g = 0; g < 4; g += 1) {
    if (k < bounds[g + 1] || g === 3) return { group: g + 1 };
  }
  return null;
}

// "$30K to $49K", from bounds in $ thousands.
export function rangeWords(lo, hi) {
  // Bounds are whole $ thousands, so three decimals show a cutoff exactly
  // ($1.879M, not a rounded $1.88M that a subject could fall either side of).
  const k = (x) => (x >= 1000 ? `$${(x / 1000).toFixed(3).replace(/\.?0+$/, "")}M` : `$${x}K`);
  return isNum(lo) && isNum(hi) ? `${k(lo)} to ${k(hi)}` : "Range not published";
}

export const pctText = (x) => (isNum(x) ? format.pct(x / 100, 1) : "x");
export const thousands = (x) => (isNum(x) ? format.money(x * 1000) : "x");

// A subject's revenue as typed: "$750,000", "750 000" or "750000". A comma
// followed by one or two final digits is a decimal comma ("40 000,00"), so it
// is not read as a thousands separator. null when it is not a number.
export function parseDollars(raw) {
  let s = String(raw || "").replace(/[$\s  ]/g, "");
  if (!s) return null;
  if (/,\d{1,2}$/.test(s) && !s.includes(".")) s = s.replace(/,(\d{1,2})$/, ".$1");
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(s)) return null;
  const x = Number(s.replace(/,/g, ""));
  return Number.isFinite(x) && x >= 0 ? x : null;
}

// Size groups (1-4) whose published average revenue is outside the group's
// published range, as ISED published both (benchmarks.outside_ranges).
export function outsideRanges(row) {
  const b = row.bounds || [];
  const r = row.rev || [];
  return [1, 2, 3, 4].filter((g) => isNum(b[g - 1]) && isNum(b[g]) && isNum(r[g]) && (r[g] < b[g - 1] || r[g] > b[g]));
}

export function outsideWords(row, groups) {
  const parts = groups.map((g) => `the ${GROUPS[g].toLowerCase()} group's average (${thousands(row.rev[g])}) is outside its range (${rangeWords(row.bounds[g - 1], row.bounds[g])})`);
  return `As ISED published them, ${parts.join(", and ")}; place a subject near a cutoff with care.`;
}

// ---------- URL state ----------

// Read ?industry=&geo=&status=&year=&date=&v= (city= is read as its
// province, for links from the market conditions page). opts: industries,
// geos (code -> name), statuses, cities [{slug, label, province}],
// available {year: date}, latest (first of the month of the version).
export function read(search, opts) {
  const p = new URLSearchParams(search || "");
  const notes = [];
  const slugs = opts.industries.map((i) => i.slug);
  let industry = slugs.includes(DEFAULT_INDUSTRY) ? DEFAULT_INDUSTRY : slugs[0];
  const rawIndustry = p.get("industry");
  if (rawIndustry) {
    if (slugs.includes(rawIndustry)) industry = rawIndustry;
    else notes.push(`Industry ${shown(rawIndustry)} not found.`);
  }

  let geo = DEFAULT_GEO;
  const rawGeo = p.get("geo");
  const rawCity = p.get("city");
  if (rawGeo) {
    if (Object.hasOwn(opts.geos, rawGeo)) geo = rawGeo;
    else notes.push(`Province ${shown(rawGeo)} not found. Showing Canada.`);
  } else if (rawCity) {
    const city = (opts.cities || []).find((c) => c.slug === rawCity);
    const code = city && Object.keys(opts.geos).find((g) => opts.geos[g] === city.province);
    if (code) geo = code;
  }

  let status = DEFAULT_STATUS;
  const rawStatus = p.get("status");
  if (rawStatus) {
    if (Object.hasOwn(opts.statuses, rawStatus)) status = rawStatus;
    else notes.push(`Business type ${shown(rawStatus)} not found. Showing all businesses.`);
  }

  const range = dateRange(opts.available, opts.latest);
  let date = range.latest;
  let rawDate = p.get("date");
  if (rawDate && MONTH.test(rawDate)) {
    // A bare month is read as its first day, as on the market conditions page.
    notes.push(`Date ${shown(rawDate)} is read as ${format.longDate(`${rawDate}-01`)}.`);
    rawDate = `${rawDate}-01`;
  }
  if (rawDate) {
    if (FIRST.test(rawDate) && rawDate >= range.earliest && rawDate <= range.latest) date = rawDate;
    else if (FIRST.test(rawDate) && rawDate < range.earliest) {
      date = range.earliest;
      notes.push(`Benchmarks start with ${range.firstYear} data, first released in ${format.longDate(opts.available[range.firstYear]).replace(/ \d+,/, "")}. Showing ${format.longDate(date)}.`);
    } else notes.push(`Date ${shown(rawDate)} is outside the data. Showing the latest date.`);
  }

  const years = releasedBy(opts.available, date);
  let year = years[0];
  const rawYear = p.get("year");
  if (rawYear) {
    if (years.includes(rawYear)) year = rawYear;
    else notes.push(`${shown(rawYear)} data had not been released by ${format.longDate(date)}. Showing ${year} data.`);
  }
  return { industry, geo, status, date, year, note: notes.length ? notes.join(" ") : null };
}

export function write({ industry, geo, status, date, year, v }, latestYear) {
  const y = year && year !== latestYear ? `&year=${year}` : "";
  return `?industry=${industry}&geo=${geo}&status=${status}&date=${date}${y}&v=${v}`;
}

// Selectable effective dates: from the first of the month the first data
// year was released to the version's month.
export function dateRange(available, latest) {
  const firstYear = Object.keys(available).sort()[0];
  return { earliest: firstDateFrom(available[firstYear]), latest, firstYear };
}

export function dateChoices(available, latest) {
  const r = dateRange(available, latest);
  return dateGroups(r.earliest, r.latest);
}

// ---------- Summary ----------

const listWords = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// Rule-written sentences about one row (decision 0004). ctx: {row, year,
// industryLabel, geoName, statusLabel}. Every number comes from the row.
export function summary(ctx) {
  const { row, year } = ctx;
  const out = [];
  const who = ctx.status === "3" ? "" : ` ${lower(ctx.statusLabel)}`.replace(" businesses", "");
  const where = ctx.geo === "00" ? "in Canada" : `in ${ctx.geoName}`;
  const plural = lower(ctx.industryLabel);
  if (isNum(row.n)) {
    out.push(`ISED's ${year} figures cover ${row.n.toLocaleString("en-CA")}${who} ${plural} ${where} with $30,000 to $5 million of revenue.`);
  } else {
    out.push(`ISED's ${year} figures cover${who} ${plural} ${where} with $30,000 to $5 million of revenue; the number of businesses is not published.`);
  }
  if (isNum((row.rev || [])[0])) out.push(`Their average revenue was ${thousands(row.rev[0])}.`);
  const it = row.items;
  const total = (it.total || {}).values?.[0];
  const profit = (it.profit || {}).values?.[0];
  if (isNum(total) && isNum(profit)) {
    out.push(`On average, total expenses were ${pctText(total)} of revenue, leaving ${profit < 0 ? "a net loss" : "net profit"} of ${pctText(Math.abs(profit))}.`);
  } else if (isNum(total)) {
    out.push(`On average, total expenses were ${pctText(total)} of revenue.`);
  }
  const largest = DETAIL.filter((k) => it[k] && isNum(it[k].values[0]))
    .sort((a, b) => it[b].values[0] - it[a].values[0]).slice(0, 3);
  if (largest.length) {
    out.push(`The largest expense items were ${listWords(largest.map((k) => `${lower(LABEL[k])} (${pctText(it[k].values[0])})`))}.`);
  }
  const rent = it.rent && it.rent.values[0];
  if (isNum(rent) && isNum(it.rent.reporting)) {
    out.push(`Rent averaged ${pctText(rent)} of revenue, but only ${pctText(it.rent.reporting)} of businesses reported any; the average includes those that paid none.`);
  }
  const weak = ITEM_ROWS.filter((r) => it[r.key] && it[r.key].grade === "E").map((r) => lower(r.label));
  if (weak.length > 3) {
    out.push(`ISED grades ${weak.length} of the ${ITEM_ROWS.length} items E, use with caution; the table marks them.`);
  } else if (weak.length) {
    out.push(`ISED grades ${weak.length === 1 ? "one item" : `${weak.length} items`} E, use with caution: ${listWords(weak)}.`);
  }
  return out;
}
