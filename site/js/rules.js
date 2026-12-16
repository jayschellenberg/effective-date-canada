// Every rule behind the written summary, in one file.
// The methodology page lists RULES. The sections on the page and the summary
// both read the values built by context(), so a figure in a sentence is the
// same figure shown below it.

import * as format from "./format.js";
import * as series from "./series.js";
import { typeLabel } from "./state.js";

// Changes smaller than this, in rounded basis points, are "unchanged".
export const MOVE_BP = 5;
// A 12-month change at least this large, in basis points, is "sharply".
export const SHARP_BP = 100;
// A run of the same Senior Loan Officer Survey direction this long gets a streak sentence.
export const STREAK_QUARTERS = 3;
// A balance of opinion this close to zero reads as "little net change".
export const FLAT_BALANCE = 2.5;
// Building permits are summed over this many months, all of which must be published.
export const PERMIT_MONTHS = 12;
// An auction's 12-month change needs an auction of the same term no more than
// this many days before the date a year earlier.
export const AUCTION_WINDOW_DAYS = 45;

export const RULES = [
  `Direction words: "up" or "down" when a change rounds to ${MOVE_BP} basis points or more, otherwise "unchanged".`,
  `"Sharply" when a 12-month change is ${SHARP_BP} basis points or more.`,
  `The lending sentence says "little net change" when the balance of opinion is within ${FLAT_BALANCE} points of zero; ${FLAT_BALANCE} or more either way is net tightening or easing.`,
  `A streak sentence ("for the third straight quarter") when the Senior Loan Officer Survey shows net tightening, or net easing, by that same test for ${STREAK_QUARTERS} or more quarters in a row. A quarter of little net change ends a streak.`,
  `Government of Canada auction yields are the average yield at the latest auction of each term on or before the effective date, shown with the auction date. The 12-month change compares it with the latest auction of that term on or before the same date a year earlier, and is left out when that auction was more than ${AUCTION_WINDOW_DAYS} days before it.`,
  `Building permit values are summed over the ${PERMIT_MONTHS} months ending with the latest published month, and compared with the ${PERMIT_MONTHS} months before. A window with a missing month is not reported.`,
  "A city's construction price change is compared with the 15-CMA composite only for the same quarter, and the two-bedroom rent is quoted with the vacancy rate only from the same October survey.",
  "Commercial rents use the city's index where Statistics Canada publishes one, and otherwise the province's, named as such. With office, retail or industrial selected, the national index for that building type leads; Statistics Canada does not publish building types by city.",
  "Every figure is the latest one published on or before the effective date, by the release rules on this page, at its current revised value.",
  "Every number in the summary is read from the same values the sections show.",
];

// Which series leads each section for each property type.
export const BCPI_FOR_TYPE = {
  all: "nonres",
  multifamily: "highrise",
  office: "office",
  retail: "shopping",
  industrial: "warehouse",
  institutional: "school",
};

export const BCPI_LABELS = {
  nonres: "Non-residential buildings",
  highrise: "High-rise apartment",
  lowrise: "Low-rise apartment",
  office: "Office building",
  shopping: "Shopping centre",
  warehouse: "Warehouse",
  factory: "Factory",
  school: "School",
};

// Plural nouns for the construction sentence.
export const BCPI_PLURAL = {
  nonres: "non-residential buildings",
  highrise: "high-rise apartment buildings",
  lowrise: "low-rise apartment buildings",
  office: "office buildings",
  shopping: "shopping centres",
  warehouse: "warehouses",
  factory: "factories",
  school: "schools",
};

// The commercial rents index line that leads for each property type. Building
// types exist only for Canada as a whole; other types use the city's index.
export const CRSPI_FOR_TYPE = {
  office: "office",
  retail: "retail",
  industrial: "industrial",
};

export const CRSPI_LABELS = {
  all: "All building types",
  office: "Office",
  retail: "Retail",
  industrial: "Industrial",
};

export const PERMITS_FOR_TYPE = {
  all: "total",
  multifamily: "res",
  office: "commercial",
  retail: "commercial",
  industrial: "industrial",
  institutional: "institutional",
};

export const PERMIT_LABELS = {
  total: "All building permits",
  res: "Residential",
  nonres: "Non-residential",
  commercial: "Commercial",
  industrial: "Industrial",
  institutional: "Institutional and governmental",
};

const ORDINAL_WORDS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// Percentage points to whole basis points, as the tables show them.
export function roundedBp(changePoints) {
  return Math.round(changePoints * 100);
}

// "up 18 basis points from a year earlier", "unchanged from a year earlier",
// "down sharply from a year earlier, by 125 basis points".
export function moveWords(changePoints) {
  const bp = roundedBp(changePoints);
  const size = Math.abs(bp);
  if (size < MOVE_BP) return "unchanged from a year earlier";
  const dir = bp > 0 ? "up" : "down";
  if (size >= SHARP_BP) return `${dir} sharply from a year earlier, by ${size} basis points`;
  return `${dir} ${size} basis points from a year earlier`;
}

// "rose 3.1%", "fell 0.4%", "were unchanged".
export function ratioWords(r, verbs = ["rose", "fell", "were unchanged"]) {
  if (Math.abs(r) < 0.0005) return verbs[2];
  return r > 0 ? `${verbs[0]} ${format.pct(r, 1)}` : `${verbs[1]} ${format.pct(-r, 1)}`;
}

const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
// "September 2026" for any date in that month.
export const monthName = (iso) => MONTH_YEAR.format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));

// "Q3 2026" for a quarter-end date.
export const quarterLabel = (iso) => `Q${Math.ceil(Number(iso.slice(5, 7)) / 3)} ${iso.slice(0, 4)}`;

// "the third quarter of 2026" for a quarter-end date.
export function quarterName(iso) {
  const q = Math.ceil(Number(iso.slice(5, 7)) / 3);
  return `the ${ORDINAL_WORDS[q]} quarter of ${iso.slice(0, 4)}`;
}

// Net direction of a balance of opinion: 1 tightening, -1 easing, 0 little
// net change. The sentence, the table and the streak all use this.
export function slosDirection(v) {
  if (!isNum(v)) return 0;
  if (v >= FLAT_BALANCE) return 1;
  if (v <= -FLAT_BALANCE) return -1;
  return 0;
}

function streakWord(n) {
  return ORDINAL_WORDS[n] || format.ordinal(n);
}

function slosSentence(s) {
  if (!s || !isNum(s.value)) return null;
  const v = s.value;
  const when = quarterName(s.date);
  const direction = slosDirection(v);
  if (direction === 0) {
    return `The Bank of Canada's Senior Loan Officer Survey for ${when} showed little net change in business lending conditions (balance of opinion ${v.toFixed(1)}).`;
  }
  const dir = direction > 0 ? "tightening" : "easing";
  if (isNum(s.streak) && s.streak >= STREAK_QUARTERS) {
    const atLeast = s.streakAtStart ? "at least " : "";
    return `Lenders reported net ${dir} of business lending conditions for ${atLeast}the ${streakWord(s.streak)} straight quarter in the Bank of Canada's Senior Loan Officer Survey for ${when} (balance of opinion ${v.toFixed(1)}).`;
  }
  return `Lenders reported net ${dir} of business lending conditions in the Bank of Canada's Senior Loan Officer Survey for ${when} (balance of opinion ${v.toFixed(1)}).`;
}

export const bigMoney = (x) => (Math.abs(x) >= 1e9
  ? `${format.money(x / 1e9, 2)} billion`
  : `${format.money(x / 1e6, 1)} million`);

// The written summary as [{text, source}], source being the manifest key of
// the figures in the sentence. summary() gives the sentences alone.
export function summaryParts(ctx) {
  const out = [];
  const add = (text, source) => out.push({ text, source });
  const pct = (v) => format.pct(v / 100);

  const p = ctx.policy;
  if (p && isNum(p.value)) {
    const corra = isNum(ctx.corra) ? `, and CORRA was ${pct(ctx.corra)}` : "";
    add(isNum(p.change12)
      ? `On ${format.longDate(ctx.asOf)}, the Bank of Canada's target for the overnight rate was ${pct(p.value)}, ${moveWords(p.change12)}${corra}.`
      : `On ${format.longDate(ctx.asOf)}, the Bank of Canada's target for the overnight rate was ${pct(p.value)}${corra}.`, "boc");
  }

  const g = ctx.goc10;
  const a = ctx.auc10;
  if (g && isNum(g.value) && g.date) {
    const five = ctx.goc5 && isNum(ctx.goc5.value) ? ` The 5-year yield was ${pct(ctx.goc5.value)}.` : "";
    add((isNum(g.change12)
      ? `The 10-year Government of Canada benchmark bond yield was ${pct(g.value)} on ${format.longDate(g.date)}, ${moveWords(g.change12)}.`
      : `The 10-year Government of Canada benchmark bond yield was ${pct(g.value)} on ${format.longDate(g.date)}.`) + five, "fin");
  } else if (a && isNum(a.value) && a.date) {
    // Used only without a benchmark yield (decisions 0009 and 0010).
    const lead = `The latest 10-year Government of Canada bond auction, on ${format.longDate(a.date)}, averaged a yield of ${pct(a.value)}`;
    add(isNum(a.change12)
      ? `${lead}, ${moveWords(a.change12).replace("a year earlier", "the auction a year earlier")}.`
      : `${lead}.`, "auction");
  }

  const sl = slosSentence(ctx.slos);
  if (sl) add(sl, "slos");

  const place = ctx.cityLabel || "the city";
  const c = ctx.constructionLead;
  if (c && isNum(c.change12) && c.date) {
    add(c.scope === "composite"
      ? `Statistics Canada published no ${place} construction price index for new ${BCPI_PLURAL[c.key]} by this date; across its 15-city composite, prices ${ratioWords(c.change12)} in the 12 months to the end of ${quarterName(c.date)}.`
      : `${place} construction prices for new ${BCPI_PLURAL[c.key]} ${ratioWords(c.change12)} in the 12 months to the end of ${quarterName(c.date)}.`, "bcpi");
  }

  const v = ctx.rental && ctx.rental.vacancy;
  if (v && isNum(v.value) && v.date) {
    const rent = ctx.rental.rent;
    // Quote the rent only from the same October survey as the vacancy rate.
    const rentText = rent && isNum(rent.value) && rent.date && rent.date.slice(0, 4) === v.date.slice(0, 4)
      ? ` The average two-bedroom rent was ${format.money(rent.value)} a month.` : "";
    const move = isNum(v.change12)
      ? (Math.abs(roundedBp(v.change12)) < 5 ? ", unchanged from a year earlier" : `, ${v.change12 > 0 ? "up" : "down"} from ${format.pct((v.value - v.change12) / 100, 1)} a year earlier`)
      : "";
    add(`CMHC's October ${v.date.slice(0, 4)} Rental Market Survey put the ${place} apartment vacancy rate at ${format.pct(v.value / 100, 1)}${move}.${rentText}`, "cmhc");
  }

  const cr = ctx.commercialLead;
  if (cr && isNum(cr.change12) && cr.date) {
    add(`Statistics Canada's commercial rents index for ${crspiPlace(cr, place)} ${ratioWords(cr.change12, ["rose", "fell", "was unchanged"])} in the 12 months to ${monthName(cr.date)}.`, "crspi");
  }

  const pm = ctx.permitLead;
  if (pm && isNum(pm.sum) && pm.through) {
    const change = isNum(pm.change) ? `, ${pm.change >= 0 ? "up" : "down"} ${format.pct(Math.abs(pm.change), 1)} from the prior 12 months` : "";
    add(`The value of ${permitNoun(pm.key)} issued in ${place} totalled ${bigMoney(pm.sum)} in the 12 months to ${format.longDate(pm.through)}${change}.`, "permits");
  }
  return out;
}

export function summary(ctx) {
  return summaryParts(ctx).map((p) => p.text);
}

// The sources cited under the summary: those with a sentence, in order.
export function summarySources(ctx) {
  return [...new Set(summaryParts(ctx).map((p) => p.source))];
}

// Where a commercial rents line is from, in words: "Winnipeg", "Saskatchewan
// (Statistics Canada publishes no index for Regina)", "office space in Canada".
export function crspiPlace(row, cityLabel) {
  if (!row) return cityLabel;
  if (row.scope === "national") return row.key === "all" ? "Canada" : `${row.key} space in Canada`;
  if (row.fallback) return `${row.geo} (Statistics Canada publishes no index for ${cityLabel})`;
  return row.geo || cityLabel;
}

// "building permits", "commercial building permits".
export function permitNoun(key) {
  return key === "total" ? "building permits" : `${PERMIT_LABELS[key].toLowerCase()} building permits`;
}

// ---------- Building the values every section and the summary share ----------

const FIN_ROWS = [
  ["tbill_3m", "3-month Treasury bill"],
  ["goc_2y", "2-year Government of Canada"],
  ["goc_5y", "5-year Government of Canada"],
  ["goc_10y", "10-year Government of Canada"],
  ["goc_long", "Long-term Government of Canada"],
];

// Government of Canada auction yields (decision 0010), shown only when the
// data version carries them.
const AUCTION_ROWS = [
  ["auc_tbill_3m", "3-month Treasury bill auction"],
  ["auc_2y", "2-year Government of Canada bond auction"],
  ["auc_5y", "5-year Government of Canada bond auction"],
  ["auc_10y", "10-year Government of Canada bond auction"],
];

function auctionRow(key, label, s, at) {
  const { change, priorDate } = series.gappedChange(s, at, 12, AUCTION_WINDOW_DAYS);
  return {
    key,
    label,
    value: series.valueOn(s, at),
    date: series.dateOn(s, at),
    change12: change,
    priorDate,
  };
}

function rateRow(key, label, s, at) {
  return {
    key,
    label,
    value: series.valueOn(s, at),
    date: series.dateOn(s, at),
    change12: series.change(s, at, 12),
  };
}

export function targetOn(target, isoDate) {
  const changes = (target && target.changes) || [];
  let found = null;
  for (const c of changes) {
    if (c.date <= isoDate) found = c;
    else break;
  }
  return found;
}

// Sum of the n monthly values ending at the last published month on or
// before the date, and the n months before that. null when any is missing.
export function rollingSum(s, isoDate, n = PERMIT_MONTHS) {
  const through = series.dateOn(s, isoDate);
  if (!through) return null;
  const start = series.shiftMonths(through, -(n - 1)).slice(0, 7);
  const pts = series.between(s, `${start}-01`, through);
  const sum = pts.length === n && pts.every((p) => isNum(p.value)) ? pts.reduce((a, p) => a + p.value, 0) : null;
  const priorEnd = series.monthEndIso(series.shiftMonths(`${start}-01`, -1).slice(0, 7));
  const priorStart = series.shiftMonths(`${start}-01`, -n).slice(0, 7);
  const prior = series.between(s, `${priorStart}-01`, priorEnd);
  const priorSum = prior.length === n && prior.every((p) => isNum(p.value)) ? prior.reduce((a, p) => a + p.value, 0) : null;
  return {
    through,
    sum,
    prior: priorSum,
    change: isNum(sum) && isNum(priorSum) && priorSum !== 0 ? sum / priorSum - 1 : null,
  };
}

const minDate = (a, b) => (a && b ? (a < b ? a : b) : a || b);

const NO_ROLL = { through: null, sum: null, prior: null, change: null };

// The city record from the manifest, or a bare one from the slug.
export function cityInfo(manifest, slug) {
  const found = ((manifest && manifest.cities) || []).find((c) => c.slug === slug);
  return found || { slug, label: slug, province: "", crspi_fallback: false };
}

// The first reference date Statistics Canada publishes for a series, when it
// is later than the cutoff: the exhibit says the index starts then.
export function startsAfter(s, cutoff) {
  return s && s.first && s.first > cutoff ? s.first : null;
}

// The construction figure that leads: the city's own index for the type once
// it has a 12-month change on the date, otherwise the 15-CMA composite for
// the same type (decision 0014). scope says which; cityRow is the city's.
export function constructionLead(construction, composite, leadKey, cutoff) {
  const cityRow = construction.find((r) => r.key === leadKey);
  if (isNum(cityRow.change12)) return { ...cityRow, scope: "city", cityRow };
  const cma = (composite || {})[leadKey];
  const change12 = series.ratioChange(cma, cutoff, 12);
  if (!isNum(change12)) return { ...cityRow, scope: "city", cityRow };
  return {
    key: leadKey,
    label: `15-CMA composite, ${BCPI_LABELS[leadKey].toLowerCase()}`,
    value: series.valueOn(cma, cutoff),
    date: series.dateOn(cma, cutoff),
    change12,
    startsAfter: null,
    scope: "composite",
    cityRow,
  };
}

// data = data.combine(): {manifest, rates, target, slos, national, city,
// citySlug}, already cut by data.asOf. sel = {city, date, type}, date being
// the effective date (the first of a month).
export function context(data, sel) {
  const { manifest, rates, target, slos } = data;
  const national = data.national || {};
  const local = data.city || {};
  const city = cityInfo(manifest, sel.city || data.citySlug);
  const through = manifest.data_through || {};
  const cutoff = sel.date;
  // Sentences name the date of the CORRA value shown: the last business day
  // with a value on or before the effective date.
  const asOf = series.dateOn(rates.corra, cutoff) || minDate(cutoff, through.boc);

  const t = targetOn(target, cutoff);
  const tYear = targetOn(target, series.shiftMonths(cutoff, -12));
  const policy = {
    key: "policy",
    label: "Target for the overnight rate",
    value: t ? t.rate : null,
    date: t ? t.date : null,
    change12: t && tYear ? t.rate - tYear.rate : null,
  };
  const rateRows = [
    policy,
    rateRow("corra", "CORRA", rates.corra, cutoff),
    rateRow("prime", "Chartered bank prime rate", rates.prime, cutoff),
    rateRow("mortgage_5y", "5-year conventional mortgage (posted)", rates.mortgage_5y, cutoff),
    // Table 10-10-0122-01 rows appear only when the data version carries
    // them; it is withheld pending permission (decision 0009).
    ...FIN_ROWS.filter(([k]) => rates[k]).map(([k, label]) => rateRow(k, label, rates[k], cutoff)),
    // Auctions are read at asOf, the end of the rates chart, so the table,
    // the summary and the chart show the same auctions.
    ...AUCTION_ROWS.filter(([k]) => rates[k]).map(([k, label]) => auctionRow(k, label, rates[k], asOf)),
  ];
  const row = (k) => rateRows.find((r) => r.key === k) || null;

  const lending = [
    ["bus_overall", "Overall business lending conditions"],
    ["bus_price", "Price conditions"],
    ["bus_nonprice", "Non-price conditions"],
  ].map(([k, label]) => {
    const s = slos[k];
    const value = series.valueOn(s, cutoff);
    const direction = slosDirection(value);
    const streak = direction === 0 ? 0 : series.streak(s, cutoff, (v) => slosDirection(v) === direction);
    return {
      key: k,
      label,
      value,
      direction,
      date: series.dateOn(s, cutoff),
      change12: series.change(s, cutoff, 12),
      streak,
      streakAtStart: series.streakAtStart(s, cutoff, streak),
    };
  });

  const bcpi = local.bcpi || {};
  const composite = national.bcpi || {};
  const leadKey = BCPI_FOR_TYPE[sel.type] || "nonres";
  const construction = Object.keys(BCPI_LABELS).map((k) => {
    const own = bcpi[k];
    const cma = composite[k];
    const date = series.dateOn(own, cutoff);
    const cmaDate = series.dateOn(cma, cutoff);
    // Compared only for the same quarter.
    const samePeriod = Boolean(date) && date === cmaDate;
    return {
      key: k,
      label: BCPI_LABELS[k],
      value: series.valueOn(own, cutoff),
      date,
      change12: series.ratioChange(own, cutoff, 12),
      compositeChange12: samePeriod ? series.ratioChange(cma, cutoff, 12) : null,
      compositeDate: cmaDate,
      startsAfter: startsAfter(own, cutoff),
    };
  });

  const rental = local.rental || {};
  const rentRow = (k, label) => ({
    ...rateRow(k, label, rental[k], cutoff),
    change12: series.ratioChange(rental[k], cutoff, 12),
  });
  const rentalCtx = {
    vacancy: rateRow("vacancy", `${city.label} apartment vacancy rate`, rental.vacancy, cutoff),
    rent: rentRow("rent_2br", `${city.label} two-bedroom average rent`),
    // Extra rent lines a city carries (Brandon, under Winnipeg).
    extras: Object.keys(rental).filter((k) => !["vacancy", "rent_2br"].includes(k))
      .map((k) => rentRow(k, `${rental[k].label.split(" average")[0]} two-bedroom average rent`)),
  };

  const crspiRow = (s, key, scope) => ({
    key,
    scope,
    label: scope === "national" ? `Canada, ${CRSPI_LABELS[key].toLowerCase()}` : `${(s && s.geo_label) || city.label}, ${CRSPI_LABELS[key].toLowerCase()}`,
    geo: scope === "national" ? "Canada" : (s && s.geo_label) || city.label,
    fallback: Boolean(s && s.fallback),
    value: series.valueOn(s, cutoff),
    date: series.dateOn(s, cutoff),
    change12: series.ratioChange(s, cutoff, 12),
    startsAfter: startsAfter(s, cutoff),
  });
  const localRent = (local.crspi || {}).all;
  const nationalRent = national.crspi || {};
  const commercial = [
    crspiRow(localRent, "all", "local"),
    ...["all", "office", "retail", "industrial"].map((k) => crspiRow(nationalRent[k], k, "national")),
  ];
  // The lead is the selected type's index (the city's own for all types,
  // Canada's for a building type); while that has no 12-month change on the
  // date, Canada's all-types index leads instead (decision 0014).
  const crspiLeadKey = CRSPI_FOR_TYPE[sel.type];
  const wanted = crspiLeadKey
    ? commercial.find((r) => r.scope === "national" && r.key === crspiLeadKey)
    : commercial[0];
  const canadaAll = commercial.find((r) => r.scope === "national" && r.key === "all");
  const commercialLead = !isNum(wanted.change12) && isNum(canadaAll.change12)
    ? { ...canadaAll, standIn: wanted } : wanted;

  const permits = local.permits || {};
  const permitLeadKey = PERMITS_FOR_TYPE[sel.type] || "total";
  const permitRows = Object.keys(PERMIT_LABELS).map((k) => ({
    key: k,
    label: PERMIT_LABELS[k],
    ...(rollingSum(permits[k], cutoff) || NO_ROLL),
  }));

  const own = lending[0];
  const latest = (dates) => dates.filter(Boolean).sort().pop() || null;
  // The latest reference date of the figures shown, by source, for the
  // source lines. The policy rate is cited by the daily series it sits with.
  const refs = {
    boc: latest(["corra", "prime", "mortgage_5y"].map((k) => row(k).date)),
    fin: latest(rateRows.filter((r) => r.key.startsWith("goc_") || r.key === "tbill_3m").map((r) => r.date)),
    auction: latest(rateRows.filter((r) => r.key.startsWith("auc_")).map((r) => r.date)),
    slos: latest(lending.map((r) => r.date)),
    bcpi: latest(construction.map((r) => r.date)),
    cmhc: latest([rentalCtx.vacancy.date, rentalCtx.rent.date, ...rentalCtx.extras.map((r) => r.date)]),
    crspi: latest(commercial.map((r) => r.date)),
    permits: latest(permitRows.map((r) => r.through)),
  };
  return {
    refs,
    city: city.slug,
    cityLabel: city.label,
    province: city.province,
    cutoff,
    asOf,
    type: sel.type,
    typeLabel: typeLabel(sel.type),
    rates: rateRows,
    policy,
    corra: row("corra").value,
    mortgage5: row("mortgage_5y"),
    goc10: row("goc_10y"),
    goc5: row("goc_5y"),
    auc10: row("auc_10y"),
    lending,
    slos: own,
    construction,
    constructionLead: constructionLead(construction, composite, leadKey, cutoff),
    rental: rentalCtx,
    commercial,
    commercialLead,
    permits: permitRows,
    permitLead: permitRows.find((r) => r.key === permitLeadKey),
  };
}
