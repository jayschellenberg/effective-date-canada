// Home page controller: market conditions for one city as of an effective
// date. Every value shown, and every number in the summary, comes from one
// rules.context() object, so the two cannot disagree. Both read app.view:
// the loaded data cut to the figures published by the effective date.

import * as format from "./format.js";
import * as state from "./state.js";
import * as data from "./data.js";
import * as series from "./series.js";
import * as rules from "./rules.js";
import * as cite from "./cite.js";
import * as timeseries from "./charts/timeseries.js";
import * as coverage from "./coverage.js";

const $ = (id) => document.getElementById(id);
const NA = "Not published";
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const { monthName, quarterLabel } = rules;

// ---------- Number text, guarded so nothing reads NaN or null ----------

const pctOf = (v, digits = 2) => (isNum(v) ? format.pct(v / 100, digits) : NA);
const signedBp = (c) => {
  if (!isNum(c)) return NA;
  const text = format.bp(c);
  return Math.round(c * 100) > 0 ? `+${text}` : text;
};
const signedPct = (r, digits = 1) => {
  if (!isNum(r)) return NA;
  const text = format.pct(r, digits);
  return r > 0 && text !== format.pct(0, digits) ? `+${text}` : text;
};
const signedPts = (c, digits = 1) => {
  if (!isNum(c)) return NA;
  const text = c.toFixed(digits);
  return c > 0 && Number(text) !== 0 ? `+${text}` : text.replace(/^-0(\.0+)?$/, "0.0");
};
const millions = (x) => (isNum(x) ? `${format.money(x / 1e6, 1)}M` : NA);

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function tableRows(tbody, rows) {
  tbody.replaceChildren(...rows.map(({ cells, selected }) => {
    const tr = el("tr", selected ? { class: "is-selected" } : {});
    cells.forEach((c, i) => tr.append(i === 0 ? el("th", { scope: "row" }, c) : el("td", { class: "num" }, c)));
    return tr;
  }));
}

// ---------- State ----------

const app = {
  versions: [],
  built: null,
  v: null,
  national: null, // the loaded version's national files, manifest included
  data: null, // national files plus the shown city (data.combine)
  view: null, // data cut to the effective date (data.asOf)
  sel: null, // {city, date, type}
};
const cityFile = data.cityCache();
const latest = data.latestWins();

const citiesOf = (national) => (national && national.manifest.cities) || [];
const rangeOf = (national) => ({ earliest: state.EARLIEST, latest: state.firstOfMonth(national.manifest.generated) });

// ---------- Controls ----------

function fillControls() {
  $("city-select").replaceChildren(...citiesOf(app.national).map((c) => el("option", { value: c.slug }, c.label)));
  $("type-select").replaceChildren(...state.TYPES.map((t) => el("option", { value: t.slug }, t.label)));
  const { earliest, latest: last } = rangeOf(app.national);
  $("date-select").replaceChildren(...state.dateGroups(earliest, last).map((g) => {
    const group = el("optgroup", { label: g.year });
    group.append(...g.dates.map((d) => el("option", { value: d }, format.longDate(d))));
    return group;
  }));
}

function syncControls(ctx) {
  $("city-select").value = app.sel.city;
  $("type-select").value = app.sel.type;
  $("date-select").value = app.sel.date;
  $("city-print").textContent = ctx.cityLabel;
  $("type-print").textContent = state.typeLabel(app.sel.type);
  $("date-print").textContent = format.longDate(app.sel.date);
}

function showNote(text, latestLink) {
  const note = $("state-note");
  if (!text) {
    note.hidden = true;
    note.replaceChildren();
    return;
  }
  note.replaceChildren(document.createTextNode(text));
  if (latestLink) {
    note.append(" ", el("a", { href: state.write({ ...app.sel, v: app.versions[0] }) }, "Open the latest data."));
  }
  note.hidden = false;
}

function setNote(id, text) {
  const node = $(id);
  node.textContent = text || "";
  node.hidden = !text;
}

function setBusy(busy) {
  document.body.classList.toggle("is-switching", busy);
  $("selector").setAttribute("aria-busy", busy ? "true" : "false");
}

// ---------- Sections ----------

function renderHead(ctx) {
  $("page-title").textContent = `${ctx.cityLabel} market conditions`;
  $("page-asof").textContent = `As of ${format.longDate(ctx.cutoff)}, ${ctx.typeLabel.toLowerCase()}. Every figure is for a period first released on or before that date, shown at today's revised values.`;
}

function tile(label, value, sub, when) {
  const box = el("div", { class: "tile" });
  box.append(el("p", { class: "tile-label" }, label), el("p", { class: "tile-value" }, value));
  if (sub) box.append(el("p", { class: "tile-sub" }, sub));
  if (when) box.append(el("p", { class: "tile-when" }, when));
  return box;
}

// Headline tiles, each a figure from the sections below. Returns the
// sources they use, for the summary's source line.
function renderTiles(ctx) {
  const p = ctx.policy;
  const m = ctx.mortgage5;
  const c = ctx.constructionLead;
  const v = ctx.rental.vacancy;
  const cr = ctx.commercialLead;
  const pm = ctx.permitLead;
  const shown = [];
  const tiles = [];
  const add = (source, node) => { shown.push(source); tiles.push(node); };
  if (isNum(p.value)) {
    add("boc", tile("Policy rate", pctOf(p.value), isNum(p.change12) ? `${signedBp(p.change12)} on a year earlier` : null, format.longDate(ctx.asOf)));
  }
  if (m && isNum(m.value)) {
    add("boc", tile("5-year posted mortgage", pctOf(m.value), isNum(m.change12) ? `${signedBp(m.change12)} on a year earlier` : null, format.longDate(m.date)));
  }
  if (c && isNum(c.change12)) {
    const scope = c.scope === "composite" ? ", 15-CMA composite" : "";
    add("bcpi", tile(`Construction cost, ${rules.BCPI_LABELS[c.key].toLowerCase()}${scope}`, signedPct(c.change12), "12-month change", quarterLabel(c.date)));
  }
  if (v && isNum(v.value)) {
    add("cmhc", tile("Apartment vacancy", pctOf(v.value, 1), isNum(v.change12) ? `${signedPts(v.change12)} pts on a year earlier` : null, `October ${v.date.slice(0, 4)} survey`));
  }
  if (cr && isNum(cr.change12)) {
    const where = cr.scope === "national" ? (cr.key === "all" ? "Canada" : `Canada, ${cr.key}`) : cr.fallback ? `${cr.geo} (province)` : cr.geo;
    add("crspi", tile(`Commercial rents, ${where}`, signedPct(cr.change12), "12-month change", monthName(cr.date)));
  }
  if (pm && isNum(pm.sum)) {
    const total = rules.bigMoney(pm.sum).replace(" billion", "B").replace(" million", "M");
    add("permits", tile(pm.key === "total" ? "Building permits" : `Permits, ${rules.PERMIT_LABELS[pm.key].toLowerCase()}`, total, isNum(pm.change) ? `${signedPct(pm.change)} on the prior year` : null, `12 months to ${monthName(pm.through)}`));
  }
  $("tiles").replaceChildren(...tiles);
  $("tiles").hidden = tiles.length === 0;
  return shown;
}

const SOURCE_ORDER = ["boc", "fin", "auction", "slos", "bcpi", "cmhc", "crspi", "permits"];

function renderSummary(ctx, tileSources) {
  $("summary").replaceChildren(el("p", {}, rules.summary(ctx).join(" ")));
  const keys = [...new Set([...tileSources, ...rules.summarySources(ctx)])]
    .sort((a, b) => SOURCE_ORDER.indexOf(a) - SOURCE_ORDER.indexOf(b));
  cite.fillSourceLine($("summary-source"), app.data.manifest, ctx.refs, keys, rentNotes(ctx),
    permitSeries(ctx, 24));
  cite.fillDataLinks($("summary-data"), app.data.manifest, SOURCE_ORDER);
  setNote("summary-later", notYet(ctx));
}

// The stored series a headline figure comes from, before the cut to the
// effective date, so its first publication date can be found.
function leadRentSeries(lead) {
  return lead.scope === "national" ? (app.data.national.crspi || {})[lead.key] : (app.data.city.crspi || {}).all;
}

function notYet(ctx) {
  const c = ctx.constructionLead;
  const cr = ctx.commercialLead;
  const pm = ctx.permitLead;
  const v = ctx.rental.vacancy;
  return coverage.notYetSentence([
    {
      name: c.scope === "composite" ? `the ${ctx.cityLabel} construction index` : "the construction 12-month change",
      has: c.scope === "city" && isNum(c.change12),
      series: (app.data.city.bcpi || {})[c.key],
      kind: "change12",
    },
    { name: "the CMHC vacancy rate", has: isNum(v && v.value), series: (app.data.city.rental || {}).vacancy, kind: "level" },
    {
      name: cr.standIn ? `the commercial rents index for ${rentWhere(cr.standIn, ctx.cityLabel)}` : "the commercial rents 12-month change",
      has: !cr.standIn && isNum(cr.change12),
      series: leadRentSeries(cr.standIn || cr),
      kind: "change12",
    },
    { name: "the 12-month building permit total", has: isNum(pm && pm.sum), series: (app.data.city.permits || {})[pm.key], kind: "sum12" },
  ], ctx.cutoff);
}

function policyAnnotations(target) {
  const out = [];
  const changes = (target && target.changes) || [];
  for (let i = 1; i < changes.length; i += 1) {
    const bp = Math.round((changes[i].rate - changes[i - 1].rate) * 100);
    if (bp !== 0) out.push({ date: changes[i].date, kind: "fomc", label: `${bp > 0 ? "+" : ""}${bp}` });
  }
  return out;
}

const RATE_NAMES = {
  policy: "policy rate", prime: "prime rate", mortgage_5y: "5-year posted mortgage rate",
  goc_10y: "10-year Government of Canada yield", goc_5y: "5-year Government of Canada yield", auc_10y: "10-year bond auction",
};

function renderRates(ctx) {
  const { rates, target } = app.view;
  const p = ctx.policy;
  $("rates-title").textContent = isNum(p.value)
    ? `The Bank of Canada's policy rate stood at ${pctOf(p.value)}, ${isNum(p.change12) ? rules.moveWords(p.change12) : "with no year-earlier value"}`
    : "Rates on the effective date";
  // Benchmark yields lead when they have a value; otherwise the 10-year
  // auction does (decisions 0009 and 0010). The summary uses the same test.
  const hasGoc = isNum(ctx.goc10?.value) || isNum(ctx.goc5?.value);
  const auc = ctx.auc10;
  const hasAuc = !hasGoc && Boolean(rates.auc_10y) && isNum(auc?.value);
  const yieldNote = hasGoc ? " Government of Canada yields are last-Wednesday monthly values."
    : hasAuc ? " Dots are 10-year Government of Canada bond auctions, at the average yield on each auction date." : "";
  $("rates-dek").textContent = `National rates for the 24 months to ${format.longDate(ctx.cutoff)}. The policy rate, CORRA and prime are daily or weekly.${yieldNote} Ticks along the top mark each change in the policy rate, in basis points.`;

  tableRows($("rates-table").querySelector("tbody"), ctx.rates.map((r) => ({
    cells: [
      r.label,
      r.date ? format.longDate(r.key === "policy" ? ctx.asOf : r.date) : NA,
      pctOf(r.value),
      signedBp(r.change12),
    ],
  })));

  // Without the Government of Canada yields (withheld, decision 0009), the
  // 10-year auctions are drawn as dots, or the posted mortgage rate, prime
  // and the policy rate are drawn.
  const lines = (hasGoc ? [
    { ...rates.goc_10y, key: "goc_10y", label: "10-year GoC", short: "10-yr", tone: "accent", sample: "points" },
    { ...rates.goc_5y, key: "goc_5y", label: "5-year GoC", short: "5-yr", tone: "ink", sample: "points" },
    { ...rates.prime, key: "prime", label: "Prime", short: "Prime", tone: "muted", sample: "daily" },
    { ...rates.policy, key: "policy", label: "Policy rate", short: "Policy", tone: "faint", sample: "daily" },
  ] : hasAuc ? [
    { ...rates.auc_10y, key: "auc_10y", label: "10-year auction", short: "10-yr auc.", tone: "accent", sample: "dots", valueFormat: (v) => `${v.toFixed(2)}%` },
    { ...rates.prime, key: "prime", label: "Prime", short: "Prime", tone: "ink", sample: "daily" },
    { ...rates.policy, key: "policy", label: "Policy rate", short: "Policy", tone: "muted", sample: "daily" },
  ] : [
    { ...rates.mortgage_5y, key: "mortgage_5y", label: "5-yr posted mortgage", short: "Mortgage", tone: "compare", sample: "daily" },
    { ...rates.prime, key: "prime", label: "Prime", short: "Prime", tone: "accent", sample: "daily" },
    { ...rates.policy, key: "policy", label: "Policy rate", short: "Policy", tone: "ink", sample: "daily" },
  ]).filter((l) => rates[l.key]);
  const said = [
    isNum(ctx.goc10?.value) ? `the 10-year Government of Canada yield was ${pctOf(ctx.goc10.value)}`
      : hasAuc ? `the latest 10-year Government of Canada bond auction, on ${format.longDate(auc.date)}, had averaged ${pctOf(auc.value)}` : null,
    isNum(p.value) ? `the policy rate was ${pctOf(p.value)}` : null,
  ].filter(Boolean);
  timeseries.draw($("rates-chart"), {
    series: lines,
    end: ctx.cutoff,
    months: 24,
    annotations: policyAnnotations(target),
    marker: ctx.cutoff,
    yFormat: (v) => `${v}%`,
    zero: true,
    label: `Line chart of Canadian rates for the 24 months to ${format.longDate(ctx.cutoff)}.${said.length ? ` On that date ${said.join(" and ")}.` : ""}`,
  });
  cite.fillSourceLine($("rates-source"), app.data.manifest, ctx.refs, ["boc", "auction", "fin"]);
  cite.fillDataLinks($("rates-data"), app.data.manifest, ["boc", "auction", "fin"]);
  setNote("rates-note", coverage.chartNote(lines.map((l) => ({
    label: RATE_NAMES[l.key] || l.label,
    what: `The Bank of Canada's ${RATE_NAMES[l.key] || l.label} series`,
    raw: app.data.rates[l.key],
    plotted: l,
    frequency: "daily",
  })), series.shiftMonths(ctx.cutoff, -24), ctx.cutoff));
}

function renderLending(ctx) {
  const own = ctx.slos;
  const v = own.value;
  $("lending-title").textContent = !isNum(v)
    ? "No Senior Loan Officer Survey was published by this date"
    : own.direction === 0 ? `Lenders reported little net change in business lending conditions in ${rules.quarterName(own.date)}`
      : `Lenders reported net ${own.direction > 0 ? "tightening" : "easing"} of business lending conditions in ${rules.quarterName(own.date)}`;
  $("lending-dek").textContent = "Bank of Canada Senior Loan Officer Survey, national, the latest survey released on or before the effective date. The balance of opinion is the weighted share of institutions reporting tighter conditions less the share reporting easier ones; a positive number is net tightening. It covers business lending in general (small business, commercial and corporate), not commercial real estate alone.";
  tableRows($("lending-table").querySelector("tbody"), ctx.lending.map((r) => ({
    selected: r.key === "bus_overall",
    cells: [
      r.label,
      r.date ? quarterLabel(r.date) : NA,
      isNum(r.value) ? r.value.toFixed(1) : NA,
      isNum(r.value) && r.streak > 0 && r.direction !== 0
        ? `${r.streakAtStart ? "At least " : ""}${r.streak} ${r.streak === 1 ? "quarter" : "quarters"} ${r.direction > 0 ? "tightening" : "easing"}`
        : isNum(r.value) ? "Little net change" : NA,
    ],
  })));
  const { slos } = app.view;
  timeseries.draw($("lending-chart"), {
    series: [
      { ...slos.bus_overall, key: "o", label: "Overall", short: "Overall", tone: "accent", sample: "points", valueFormat: (x) => x.toFixed(1) },
      { ...slos.bus_price, key: "p", label: "Price", short: "Price", tone: "muted", sample: "points", valueFormat: (x) => x.toFixed(1) },
      { ...slos.bus_nonprice, key: "n", label: "Non-price", short: "Non-price", tone: "faint", sample: "points", valueFormat: (x) => x.toFixed(1) },
    ],
    end: ctx.cutoff,
    months: LENDING_MONTHS,
    marker: ctx.cutoff,
    yFormat: (x) => `${x}`,
    zero: true,
    height: 280,
    label: `Line chart of the Senior Loan Officer Survey balance of opinion on business lending conditions, quarterly, for the ten years to ${format.longDate(ctx.cutoff)}.${isNum(v) ? ` The latest overall balance is ${v.toFixed(1)}.` : ""}`,
  });
  cite.fillSourceLine($("lending-source"), app.data.manifest, ctx.refs, ["slos"]);
  cite.fillDataLinks($("lending-data"), app.data.manifest, ["slos"]);
  setNote("lending-note", coverage.chartNote(["bus_overall", "bus_price", "bus_nonprice"].map((k) => ({
    label: "Senior Loan Officer Survey", raw: app.data.slos[k], plotted: slos[k], frequency: "quarterly", fmt: quarterLabel,
  })), series.shiftMonths(ctx.cutoff, -LENDING_MONTHS), ctx.cutoff));
}

// Rolling chart windows (decision 0014). Construction, commercial rents and
// permits show five years; rates two.
const LENDING_MONTHS = 120;
const RENTAL_MONTHS = 180;

function renderConstruction(ctx) {
  const lead = ctx.constructionLead;
  const city = ctx.cityLabel;
  const composite = lead.scope === "composite";
  const what = composite
    ? `Construction prices for new ${rules.BCPI_PLURAL[lead.key]} across the 15-CMA composite`
    : `${city} construction prices for new ${rules.BCPI_PLURAL[lead.key]}`;
  $("construction-title").textContent = !composite && lead.startsAfter && !lead.date
    ? `${city} construction prices: no index published by this date`
    : isNum(lead.change12) && lead.date
      ? `${what} ${rules.ratioWords(lead.change12)} in the 12 months to ${quarterLabel(lead.date)}`
      : `${what}: no 12-month change published by this date`;
  const start = series.shiftMonths(ctx.cutoff, -60);
  const standIn = composite
    ? ` Statistics Canada had published no ${city} index for this building type by this date, so the 15-CMA composite leads; the city's own index takes over once it has a 12-month change.`
    : "";
  $("construction-dek").textContent = `Statistics Canada building construction price indexes for the ${city} census metropolitan area, quarterly, all trade divisions combined. The chart rebases each index to 100 at its first value on or after ${format.longDate(start)}. The last column compares the same building type across the 15-CMA composite, for the same quarter.${standIn}`;

  tableRows($("construction-table").querySelector("tbody"), ctx.construction.map((r) => ({
    selected: !composite && r.key === lead.key,
    cells: [
      r.label,
      r.date ? quarterLabel(r.date) : NA,
      isNum(r.value) ? r.value.toFixed(1) : NA,
      signedPct(r.change12),
      r.date && r.compositeDate && r.compositeDate !== r.date ? `${quarterLabel(r.compositeDate)} only` : signedPct(r.compositeChange12),
    ],
  })));

  const bcpi = app.view.city.bcpi || {};
  const cma = app.view.national.bcpi || {};
  const shown = ["nonres", "highrise", "office", "shopping", "warehouse", "school"];
  if (!shown.includes(lead.key)) shown.push(lead.key);
  const keys = composite ? [...shown, "cma"] : shown;
  const rebased = keys.map((k) => {
    const s = k === "cma" ? cma[lead.key] : bcpi[k];
    const pts = series.between(s, start, ctx.cutoff);
    const base = (pts.find((p) => isNum(p.value)) || {}).value;
    const label = k === "cma" ? `15-CMA composite, ${rules.BCPI_LABELS[lead.key].toLowerCase()}` : rules.BCPI_LABELS[k];
    return {
      key: k,
      label,
      short: k === "cma" ? "15-CMA" : label.replace(" building", "").replace("Non-residential buildings", "Non-res"),
      tone: (composite ? k === "cma" : k === lead.key) ? "accent" : "faint",
      sample: "points",
      dates: pts.map((p) => p.date),
      values: pts.map((p) => (isNum(p.value) && isNum(base) ? (p.value / base) * 100 : null)),
      valueFormat: (x) => x.toFixed(1),
    };
  });
  timeseries.draw($("construction-chart"), {
    series: rebased,
    end: ctx.cutoff,
    months: 60,
    marker: ctx.cutoff,
    yFormat: (x) => `${x}`,
    height: 300,
    label: `Line chart of ${city} building construction price indexes, rebased to 100, for the five years to ${format.longDate(ctx.cutoff)}. ${lead.label}${isNum(lead.change12) ? ` changed ${signedPct(lead.change12)} over 12 months` : " has no 12-month change"}.`,
  });
  cite.fillSourceLine($("construction-source"), app.data.manifest, ctx.refs, ["bcpi"]);
  cite.fillDataLinks($("construction-data"), app.data.manifest, ["bcpi"]);
  setNote("construction-note", coverage.chartNote(rebased.map((l) => ({
    label: l.key === "cma" ? "15-CMA composite construction price" : `${city} construction price`,
    what: l.key === "cma" ? "Statistics Canada's 15-CMA composite index" : `Statistics Canada's construction price index for ${city}`,
    raw: l.key === "cma" ? (app.data.national.bcpi || {})[lead.key] : (app.data.city.bcpi || {})[l.key],
    plotted: l,
    frequency: "quarterly",
    fmt: quarterLabel,
  })), start, ctx.cutoff));
}

function renderRental(ctx) {
  const { vacancy, rent, extras } = ctx.rental;
  const city = ctx.cityLabel;
  $("rental-title").textContent = isNum(vacancy.value)
    ? `${city}'s apartment vacancy rate was ${pctOf(vacancy.value, 1)} in October ${vacancy.date.slice(0, 4)}`
    : "No CMHC vacancy rate was published by this date";
  $("rental-dek").textContent = "CMHC Rental Market Survey, conducted each October, as loaded into Statistics Canada's tables (from late November to as late as June of the next year). Privately initiated apartment structures of six units and over. The latest survey in those tables on or before the effective date is shown.";
  const survey = (r) => (r.date ? `October ${r.date.slice(0, 4)}` : NA);
  const rentCells = (r) => [r.label, survey(r), isNum(r.value) ? format.money(r.value) : NA, signedPct(r.change12)];
  tableRows($("rental-table").querySelector("tbody"), [
    { cells: [`${city} CMA vacancy rate`, survey(vacancy), pctOf(vacancy.value, 1), isNum(vacancy.change12) ? `${signedPts(vacancy.change12)} pts` : NA] },
    { cells: rentCells(rent) },
    ...extras.map((r) => ({ cells: rentCells(r) })),
  ]);
  const rental = app.view.city.rental || {};
  timeseries.draw($("rental-chart"), {
    series: [{ ...rental.vacancy, key: "vac", label: `${city} vacancy`, short: "Vacancy", tone: "accent", sample: "points", valueFormat: (x) => `${x.toFixed(1)}%` }],
    end: ctx.cutoff,
    months: RENTAL_MONTHS,
    marker: ctx.cutoff,
    yFormat: (x) => `${x}%`,
    zero: true,
    height: 240,
    label: `Line chart of the ${city} apartment vacancy rate from each October survey in the 15 years to ${format.longDate(ctx.cutoff)}.${isNum(vacancy.value) ? ` The latest shown is ${pctOf(vacancy.value, 1)}.` : ""}`,
  });
  cite.fillSourceLine($("rental-source"), app.data.manifest, ctx.refs, ["cmhc"]);
  cite.fillDataLinks($("rental-data"), app.data.manifest, ["cmhc"]);
  setNote("rental-note", coverage.chartNote([{
    label: `${city} vacancy`,
    what: `CMHC's vacancy series for ${city}`,
    raw: (app.data.city.rental || {}).vacancy,
    plotted: rental.vacancy,
    frequency: "annual",
    fmt: coverage.surveyLabel,
  }], series.shiftMonths(ctx.cutoff, -RENTAL_MONTHS), ctx.cutoff));
}

// The source-line note for a province's commercial rents index.
function rentNotes(ctx) {
  const local = ctx.commercial[0];
  return local.fallback && local.date
    ? { crspi: `${local.geo} index; Statistics Canada publishes none for ${ctx.cityLabel}.` }
    : {};
}

function rentWhere(row, city) {
  if (row.scope === "national") return row.key === "all" ? "Canada" : `${row.key} space in Canada`;
  return row.fallback ? `${row.geo} as a whole` : row.geo || city;
}

function renderCommercial(ctx) {
  const lead = ctx.commercialLead;
  const local = ctx.commercial[0];
  const city = ctx.cityLabel;
  const where = rentWhere(lead, city);
  const standIn = lead.standIn
    ? ` No 12-month change was published for ${rentWhere(lead.standIn, city)} by this date, so Canada's all-types index leads.`
    : "";
  $("commercial-title").textContent = lead.startsAfter && !lead.date
    ? `Commercial rents for ${where}: no index published by this date`
    : isNum(lead.change12) && lead.date
      ? `Commercial rents for ${where} ${rules.ratioWords(lead.change12)} in the 12 months to ${monthName(lead.date)}`
      : `Commercial rents for ${where}: no 12-month change published by this date`;
  const fallback = !local.fallback ? ""
    : local.date ? ` Statistics Canada publishes no index for ${city}, so the ${local.geo} index is shown.`
      : ` Statistics Canada publishes no index for ${city}; the ${local.geo} index stands in once published.`;
  $("commercial-dek").textContent = `Statistics Canada's commercial rents services price index tracks the rent for the same office, retail and industrial space over time (2019 = 100), monthly. Each quarter comes out about two months after it ends and is revised in the next release; for past dates a quarter shows from its revised release, five to seven months after the month. City indexes cover all building types; building types are published for Canada only, so with office, retail or industrial selected the national line for that type leads.${fallback}${standIn}`;
  tableRows($("commercial-table").querySelector("tbody"), ctx.commercial.map((r) => ({
    selected: r.key === lead.key && r.scope === lead.scope,
    cells: [r.label, r.date ? monthName(r.date) : NA, isNum(r.value) ? r.value.toFixed(1) : NA, signedPct(r.change12)],
  })));
  const own = (app.view.city.crspi || {}).all;
  const nat = app.view.national.crspi || {};
  const lines = [
    { ...own, key: "local", label: local.geo, short: local.geo, tone: lead === local ? "accent" : "compare", sample: "points" },
    { ...nat.all, key: "canada", label: "Canada", short: "Canada", tone: "faint", sample: "points" },
  ];
  const typed = lead.standIn || lead;
  if (typed.scope === "national" && typed.key !== "all") {
    lines.push({ ...nat[typed.key], key: typed.key, label: `Canada, ${typed.key}`, short: typed.key, tone: lead.standIn ? "compare" : "accent", sample: "points" });
  }
  if (lead.standIn) lines[1].tone = "accent";
  timeseries.draw($("commercial-chart"), {
    series: lines.map((l) => ({ ...l, valueFormat: (x) => x.toFixed(1) })),
    end: ctx.cutoff,
    months: 60,
    marker: ctx.cutoff,
    yFormat: (x) => `${x}`,
    height: 280,
    label: `Line chart of Statistics Canada's commercial rents index for ${local.geo} and Canada, 2019 = 100, for the five years to ${format.longDate(ctx.cutoff)}.`,
  });
  cite.fillSourceLine($("commercial-source"), app.data.manifest, ctx.refs, ["crspi"], rentNotes(ctx));
  cite.fillDataLinks($("commercial-data"), app.data.manifest, ["crspi"]);
  const rawRent = { local: (app.data.city.crspi || {}).all, canada: (app.data.national.crspi || {}).all };
  setNote("commercial-note", coverage.chartNote(lines.map((l) => {
    const raw = rawRent[l.key] || (app.data.national.crspi || {})[l.key];
    const place = l.key === "local" ? local.geo : l.key === "canada" ? "Canada" : `${l.key} space in Canada`;
    return { label: `${place} commercial rents`, what: `Statistics Canada's commercial rents index for ${place}`, raw, plotted: l, frequency: "monthly", fmt: monthName };
  }), series.shiftMonths(ctx.cutoff, -60), ctx.cutoff));
}

// The chart's five years of 12-month totals reach back six years of months.
const PERMIT_CHART_MONTHS = 72;

// The permit tables the figures for the months before the cutoff use, for
// the source line: {permits: "Building permits (tables ...)"} or {}.
function permitSeries(ctx, months) {
  const s = (app.data.city.permits || {})[ctx.permitLead.key];
  const text = cite.permitSeries(cite.permitTables(s && s.segments, series.shiftMonths(ctx.cutoff, -months), ctx.cutoff));
  return text ? { permits: text } : {};
}

function rollingSeries(s, end, months) {
  const start = series.shiftMonths(end, -months);
  const pts = series.between(s, start, end);
  return {
    dates: pts.map((p) => p.date),
    values: pts.map((p) => { const r = rules.rollingSum(s, p.date); return r && isNum(r.sum) ? r.sum / 1e6 : null; }),
  };
}

function renderPermits(ctx) {
  const lead = ctx.permitLead;
  const city = ctx.cityLabel;
  const noun = rules.permitNoun(lead.key);
  $("permits-title").textContent = isNum(lead.sum)
    ? `The value of ${noun} issued in ${city} totalled ${rules.bigMoney(lead.sum)} in the 12 months to ${monthName(lead.through)}${isNum(lead.change) ? `, ${lead.change >= 0 ? "up" : "down"} ${format.pct(Math.abs(lead.change), 1)}` : ""}`
    : `No 12-month total of ${city} ${noun} was published by this date`;
  $("permits-dek").textContent = `Value of building permits issued in the ${city} census metropolitan area, current dollars, not seasonally adjusted, all types of work. Twelve-month totals smooth out large single projects.`;
  tableRows($("permits-table").querySelector("tbody"), ctx.permits.map((r) => ({
    selected: r.key === lead.key,
    cells: [r.label, r.through ? monthName(r.through) : NA, millions(r.sum), millions(r.prior), signedPct(r.change)],
  })));
  const permits = app.view.city.permits || {};
  // The lead line is always drawn, in the accent; the total and
  // non-residential lines join the four categories only when they lead.
  const keys = ["res", "commercial", "industrial", "institutional"];
  if (!keys.includes(lead.key)) keys.unshift(lead.key);
  const permitLines = keys.map((k) => ({
      ...rollingSeries(permits[k], ctx.cutoff, 60),
      key: k,
      label: rules.PERMIT_LABELS[k],
      short: rules.PERMIT_LABELS[k].replace(" and governmental", "").replace("All building permits", "All"),
      tone: k === lead.key ? "accent" : "faint",
      sample: "points",
      valueFormat: (x) => `${format.money(x, 0)}M`,
    }));
  timeseries.draw($("permits-chart"), {
    series: permitLines,
    end: ctx.cutoff,
    months: 60,
    marker: ctx.cutoff,
    yFormat: (x) => `${format.money(x, 0)}M`,
    zero: true,
    height: 280,
    label: `Line chart of 12-month totals of ${city} building permit values by category, in millions of dollars, for the five years to ${format.longDate(ctx.cutoff)}.`,
  });
  cite.fillSourceLine($("permits-source"), app.data.manifest, ctx.refs, ["permits"], {},
    permitSeries(ctx, PERMIT_CHART_MONTHS));
  cite.fillDataLinks($("permits-data"), app.data.manifest, ["permits"]);
  setNote("permits-note", coverage.chartNote(permitLines.map((l) => ({
    label: `${city} permit`,
    what: "Statistics Canada's monthly permit table",
    raw: (app.data.city.permits || {})[l.key],
    plotted: l,
    frequency: "monthly",
    fmt: monthName,
    derivedMonths: 11,
    derivedWords: "the first 12-month total is for",
  })), series.shiftMonths(ctx.cutoff, -60), ctx.cutoff));
}

function renderPrintLine() {
  $("version-print").textContent = cite.printLine({ ...app.sel, v: app.v });
}

function render() {
  app.view = data.asOf(app.data, app.sel.date);
  const ctx = rules.context(app.view, app.sel);
  syncControls(ctx);
  renderHead(ctx);
  renderSummary(ctx, renderTiles(ctx));
  renderRates(ctx);
  renderLending(ctx);
  renderConstruction(ctx);
  renderRental(ctx);
  renderCommercial(ctx);
  renderPermits(ctx);
  renderPrintLine();
  // The benchmarks page opens on this city's province and date.
  $("nav-benchmarks").href = `benchmarks.html?city=${app.sel.city}&date=${app.sel.date}&v=${app.v}`;
  document.title = `${ctx.cityLabel} market conditions as of ${format.longDate(ctx.cutoff)} | Effective Date Canada`;
}

// ---------- Loading and navigation ----------

// Load what a selection needs, then show it. Only the newest request counts:
// a slow response for a city the reader has since left is dropped. On
// failure the page keeps what it shows and says so. Resolves true when the
// selection was shown.
async function show(next, national, note) {
  setBusy(true);
  const result = await latest(() => cityFile(next.v, next.city, app.built));
  if (result.status === "stale") return false;
  setBusy(false);
  if (result.status === "error") {
    console.error(result.error);
    if (!app.data) throw result.error;
    const label = (citiesOf(national).find((c) => c.slug === next.city) || {}).label || next.city;
    showNote(`The data for ${label} did not load. Still showing ${rules.cityInfo(app.data.manifest, app.sel.city).label}. Try again in a moment.`);
    syncControls(rules.context(app.view, app.sel));
    return false;
  }
  const versionChanged = national !== app.national;
  app.national = national;
  app.v = next.v;
  if (versionChanged) fillControls();
  app.data = data.combine(national, next.city, result.value);
  app.sel = { city: next.city, date: next.date, type: next.type };
  showNote(note ? note.text : null, note && note.link);
  render();
  return true;
}

const nationalCache = new Map();
function nationalFor(v) {
  if (!nationalCache.has(v)) {
    const p = data.loadNational(v, app.built);
    nationalCache.set(v, p);
    p.catch(() => nationalCache.delete(v));
  }
  return nationalCache.get(v);
}

// Show what a query string asks for. The version's city list and date range
// come from its manifest, so its national files load first.
async function applySearch(search) {
  const choice = state.resolveVersion(new URLSearchParams(search).get("v"), app.versions);
  const national = await nationalFor(choice.v);
  const read = state.read(search, app.versions, rangeOf(national), citiesOf(national).map((c) => c.slug));
  const next = { city: read.city, date: read.date, type: read.type, v: read.v };
  return show(next, national, { text: read.note, link: Boolean(choice.note) && choice.v !== app.versions[0] });
}

// A control changed: show the new selection, then record it in history.
async function choose(change) {
  const next = { ...app.sel, ...change, v: app.v };
  if (await show(next, app.national, null)) {
    const url = state.write({ ...app.sel, v: app.v });
    if (url !== location.search) history.pushState(null, "", url);
  }
}

async function start() {
  const status = $("load-status");
  try {
    const list = await data.versions();
    app.versions = list.versions;
    app.built = list.built;
    if (!(await applySearch(location.search))) throw new Error("The first view did not load.");
    history.replaceState(null, "", state.write({ ...app.sel, v: app.v }));
    document.body.classList.remove("is-loading");
    status.textContent = "";
  } catch (err) {
    status.textContent = "The data did not load. Reload the page to try again.";
    console.error(err);
    return;
  }
  $("city-select").addEventListener("change", (e) => { choose({ city: e.target.value }); });
  $("type-select").addEventListener("change", (e) => { choose({ type: e.target.value }); });
  $("date-select").addEventListener("change", (e) => { choose({ date: e.target.value }); });
  window.addEventListener("popstate", () => {
    applySearch(location.search).catch((err) => {
      console.error(err);
      showNote("That page did not load. Reload to try again.");
    });
  });
  cite.mount({ getUrl: () => cite.viewUrl({ ...app.sel, v: app.v }), copyButton: $("copy-link"), printButton: $("print"), statusEl: $("action-status") });
}

start();
