// Home page controller: Winnipeg market conditions as of a chosen month.
// Every value shown, and every number in the summary, comes from one
// rules.context() object, so the two cannot disagree. Both read app.view:
// the loaded version cut to the figures published by the effective date.

import * as format from "./format.js";
import * as state from "./state.js";
import * as data from "./data.js";
import * as series from "./series.js";
import * as rules from "./rules.js";
import * as cite from "./cite.js";
import * as timeseries from "./charts/timeseries.js";

const $ = (id) => document.getElementById(id);
const NA = "Not published";
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const EARLIEST = "2016-12";

const MONTH_NAME = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
const monthName = (iso) => MONTH_NAME.format(new Date(`${iso.slice(0, 7)}-01T00:00:00Z`));
const quarterLabel = (iso) => `Q${Math.ceil(Number(iso.slice(5, 7)) / 3)} ${iso.slice(0, 4)}`;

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

const app = { versions: [], data: null, view: null, v: null, sel: null };

function range() {
  const m = app.data.manifest;
  const latest = (m.generated || "").slice(0, 7);
  return { earliest: EARLIEST, latest, default: state.completeMonth(m.generated) };
}

function monthsBetween(first, last) {
  const out = [];
  for (let m = first; m <= last; m = series.shiftMonths(`${m}-01`, 1).slice(0, 7)) out.push(m);
  return out;
}

// ---------- Controls ----------

function fillControls() {
  $("type-select").replaceChildren(...state.TYPES.map((t) => el("option", { value: t.slug }, t.label)));
  const { earliest, latest } = range();
  $("date-select").replaceChildren(...monthsBetween(earliest, latest).reverse()
    .map((m) => el("option", { value: m }, format.monthEnd(m))));
}

// Fit a select to its chosen option, so the sentence reads without a gap.
function fitSelect(select) {
  const option = select.options[select.selectedIndex];
  if (!option) return;
  const probe = document.createElement("span");
  const style = getComputedStyle(select);
  probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
  for (const k of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing"]) probe.style[k] = style[k];
  probe.textContent = option.textContent;
  document.body.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  select.style.width = `calc(${Math.ceil(width) + 2}px + 0.8em)`;
}

function syncControls() {
  $("type-select").value = app.sel.type;
  $("date-select").value = app.sel.date;
  fitSelect($("type-select"));
  fitSelect($("date-select"));
  $("type-print").textContent = state.typeLabel(app.sel.type).toLowerCase();
  $("date-print").textContent = format.monthEnd(app.sel.date);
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
    note.append(" ", el("a", { href: `?date=${app.sel.date}&type=${app.sel.type}` }, "Open the latest data."));
  }
  note.hidden = false;
}

// ---------- Sections ----------

function renderMeta(ctx) {
  const meta = $("selector-meta");
  const through = app.data.manifest.data_through || {};
  if (ctx.monthEnd > (app.data.manifest.generated || ctx.monthEnd)) {
    const parts = [
      through.boc ? `Bank of Canada rates through ${format.longDate(through.boc)}` : null,
      through.fin ? `bond yields through ${format.longDate(through.fin)}` : null,
      through.auction ? `bond and bill auctions through ${format.longDate(through.auction)}` : null,
      through.permits ? `permits through ${monthName(through.permits)}` : null,
    ].filter(Boolean);
    meta.replaceChildren(el("span", { class: "prelim" }, "Preliminary"), " ",
      `${monthName(ctx.month)} is not over. Figures are the latest published${parts.length ? `: ${parts.join(", ")}` : ""}.`);
    meta.hidden = false;
  } else {
    meta.replaceChildren();
    meta.hidden = true;
  }
}

function renderSummary(ctx) {
  $("summary").replaceChildren(el("p", {}, rules.summary(ctx).join(" ")));
  cite.fillSourceLine($("summary-source"), app.data.manifest, ctx.refs, rules.summarySources(ctx));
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
  $("rates-dek").textContent = `Rates for the 24 months ending ${format.longDate(ctx.asOf)}. The policy rate, CORRA and prime are daily or weekly.${yieldNote} Ticks along the top mark each change in the policy rate, in basis points.`;

  tableRows($("rates-table").querySelector("tbody"), ctx.rates.map((r) => ({
    cells: [
      r.label,
      r.date ? format.longDate(r.key === "policy" ? ctx.asOf : r.date) : NA,
      pctOf(r.value),
      signedBp(r.change12),
    ],
  })));

  // Without the Government of Canada yields (withheld, decision 0009), the
  // 10-year auctions are drawn as dots, or prime and the policy rate take the
  // two strong tones.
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
    end: ctx.asOf,
    months: 24,
    annotations: policyAnnotations(target),
    marker: ctx.asOf,
    yFormat: (v) => `${v}%`,
    zero: true,
    label: `Line chart of Canadian rates for the 24 months ending ${format.longDate(ctx.asOf)}.${said.length ? ` On that date ${said.join(" and ")}.` : ""}`,
  });
  cite.fillSourceLine($("rates-source"), app.data.manifest, ctx.refs, ["boc", "auction", "fin"]);
}

function renderLending(ctx) {
  const own = ctx.slos;
  const v = own.value;
  $("lending-title").textContent = !isNum(v)
    ? "No Senior Loan Officer Survey was published by this date"
    : own.direction === 0 ? `Lenders reported little net change in business lending conditions in ${rules.quarterName(own.date)}`
      : `Lenders reported net ${own.direction > 0 ? "tightening" : "easing"} of business lending conditions in ${rules.quarterName(own.date)}`;
  $("lending-dek").textContent = "Bank of Canada Senior Loan Officer Survey, the latest survey released on or before the effective date. The balance of opinion is the weighted share of institutions reporting tighter conditions less the share reporting easier ones; a positive number is net tightening. It covers business lending in general (small business, commercial and corporate), not commercial real estate alone.";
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
    start: "2016-01-01",
    end: ctx.monthEnd,
    yFormat: (x) => `${x}`,
    zero: true,
    height: 280,
    label: `Line chart of the Senior Loan Officer Survey balance of opinion on business lending conditions, quarterly from 2016 to ${format.longDate(ctx.monthEnd)}.${isNum(v) ? ` The latest overall balance is ${v.toFixed(1)}.` : ""}`,
  });
  cite.fillSourceLine($("lending-source"), app.data.manifest, ctx.refs, ["slos"]);
}

function renderConstruction(ctx) {
  const lead = ctx.constructionLead;
  const what = `Winnipeg construction prices for new ${rules.BCPI_PLURAL[lead.key]}`;
  $("construction-title").textContent = isNum(lead.change12) && lead.date
    ? `${what} ${rules.ratioWords(lead.change12)} in the 12 months to ${quarterLabel(lead.date)}`
    : `${what}: no 12-month change published by this date`;
  const start = series.shiftMonths(ctx.monthEnd, -60);
  $("construction-dek").textContent = `Statistics Canada building construction price indexes for the Winnipeg census metropolitan area, quarterly, all trade divisions combined. The chart rebases each index to 100 at its first value on or after ${format.longDate(start)}. The last column compares the same building type across the 15-CMA composite.`;

  tableRows($("construction-table").querySelector("tbody"), ctx.construction.map((r) => ({
    selected: r.key === lead.key,
    cells: [
      r.label,
      r.date ? quarterLabel(r.date) : NA,
      isNum(r.value) ? r.value.toFixed(1) : NA,
      signedPct(r.change12),
      signedPct(r.compositeChange12),
    ],
  })));

  const { bcpi } = app.view;
  const shown = ["nonres", "highrise", "office", "shopping", "warehouse", "school"];
  if (!shown.includes(lead.key)) shown.push(lead.key);
  const rebased = shown.map((k) => {
    const pts = series.between(bcpi[`wpg_${k}`], start, ctx.monthEnd);
    const base = (pts.find((p) => isNum(p.value)) || {}).value;
    return {
      key: k,
      label: rules.BCPI_LABELS[k],
      short: rules.BCPI_LABELS[k].replace(" building", "").replace("Non-residential buildings", "Non-res"),
      tone: k === lead.key ? "accent" : "muted",
      sample: "points",
      dates: pts.map((p) => p.date),
      values: pts.map((p) => (isNum(p.value) && isNum(base) ? (p.value / base) * 100 : null)),
      valueFormat: (x) => x.toFixed(1),
    };
  });
  timeseries.draw($("construction-chart"), {
    series: rebased,
    end: ctx.monthEnd,
    months: 60,
    yFormat: (x) => `${x}`,
    height: 300,
    label: `Line chart of Winnipeg building construction price indexes, rebased to 100, for the five years ending ${format.longDate(ctx.monthEnd)}. ${lead.label}${isNum(lead.change12) ? ` changed ${signedPct(lead.change12)} over 12 months` : " has no 12-month change"}.`,
  });
  cite.fillSourceLine($("construction-source"), app.data.manifest, ctx.refs, ["bcpi"]);
}

function renderRental(ctx) {
  const { vacancy, rentWpg, rentBrandon } = ctx.rental;
  $("rental-title").textContent = isNum(vacancy.value)
    ? `Winnipeg's apartment vacancy rate was ${pctOf(vacancy.value, 1)} in October ${vacancy.date.slice(0, 4)}`
    : "No CMHC vacancy rate was published by this date";
  $("rental-dek").textContent = "CMHC Rental Market Survey, conducted each October, as loaded into Statistics Canada's tables (from late November to as late as June of the next year). Privately initiated apartment structures of six units and over. The latest survey in those tables on or before the effective date is shown.";
  tableRows($("rental-table").querySelector("tbody"), [
    { cells: ["Winnipeg CMA vacancy rate", vacancy.date ? `October ${vacancy.date.slice(0, 4)}` : NA, pctOf(vacancy.value, 1), isNum(vacancy.change12) ? `${signedPts(vacancy.change12)} pts` : NA] },
    { cells: ["Winnipeg two-bedroom average rent", rentWpg.date ? `October ${rentWpg.date.slice(0, 4)}` : NA, isNum(rentWpg.value) ? format.money(rentWpg.value) : NA, signedPct(rentWpg.change12)] },
    { cells: ["Brandon two-bedroom average rent", rentBrandon.date ? `October ${rentBrandon.date.slice(0, 4)}` : NA, isNum(rentBrandon.value) ? format.money(rentBrandon.value) : NA, signedPct(rentBrandon.change12)] },
  ]);
  const { rental } = app.view;
  timeseries.draw($("rental-chart"), {
    series: [{ ...rental.wpg_vacancy, key: "vac", label: "Winnipeg vacancy", short: "Vacancy", tone: "accent", sample: "points", valueFormat: (x) => `${x.toFixed(1)}%` }],
    start: "2010-01-01",
    end: ctx.monthEnd,
    yFormat: (x) => `${x}%`,
    zero: true,
    height: 240,
    label: `Line chart of the Winnipeg apartment vacancy rate from each October survey since 2010.${isNum(vacancy.value) ? ` The latest shown is ${pctOf(vacancy.value, 1)}.` : ""}`,
  });
  cite.fillSourceLine($("rental-source"), app.data.manifest, ctx.refs, ["cmhc"]);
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
  const noun = rules.permitNoun(lead.key);
  $("permits-title").textContent = isNum(lead.sum)
    ? `The value of ${noun} issued in Winnipeg totalled ${rules.bigMoney(lead.sum)} in the 12 months to ${monthName(lead.through)}${isNum(lead.change) ? `, ${lead.change >= 0 ? "up" : "down"} ${format.pct(Math.abs(lead.change), 1)}` : ""}`
    : `No 12-month total of Winnipeg ${noun} was published by this date`;
  $("permits-dek").textContent = "Value of building permits issued in the Winnipeg census metropolitan area, current dollars, not seasonally adjusted, all types of work. Twelve-month totals smooth out large single projects. Statistics Canada's monthly permit table starts in January 2018, so the first 12-month total is for December 2018.";
  tableRows($("permits-table").querySelector("tbody"), ctx.permits.map((r) => ({
    selected: r.key === lead.key,
    cells: [r.label, r.through ? monthName(r.through) : NA, millions(r.sum), millions(r.prior), signedPct(r.change)],
  })));
  const { permits } = app.view;
  const keys = ["res", "commercial", "industrial", "institutional"];
  timeseries.draw($("permits-chart"), {
    series: keys.map((k) => ({
      ...rollingSeries(permits[`wpg_${k}`], ctx.monthEnd, 60),
      key: k,
      label: rules.PERMIT_LABELS[k],
      short: rules.PERMIT_LABELS[k].replace(" and governmental", ""),
      tone: k === lead.key ? "accent" : "muted",
      sample: "points",
      valueFormat: (x) => `${format.money(x, 0)}M`,
    })),
    end: ctx.monthEnd,
    months: 60,
    yFormat: (x) => `$${x}M`,
    zero: true,
    height: 280,
    label: `Line chart of 12-month totals of Winnipeg building permit values by category, in millions of dollars, for the five years ending ${format.longDate(ctx.monthEnd)}.`,
  });
  cite.fillSourceLine($("permits-source"), app.data.manifest, ctx.refs, ["permits"]);
}

function renderCite() {
  $("cite-text").textContent = cite.line({ date: app.sel.date, type: app.sel.type, v: app.v });
}

function render() {
  app.view = data.asOf(app.data, series.monthEndIso(app.sel.date));
  const ctx = rules.context(app.view, app.sel);
  syncControls();
  renderMeta(ctx);
  renderSummary(ctx);
  renderRates(ctx);
  renderLending(ctx);
  renderConstruction(ctx);
  renderRental(ctx);
  renderPermits(ctx);
  renderCite();
  document.title = `Effective Date Canada, Winnipeg: ${state.typeLabel(ctx.type)} as of ${format.monthEnd(ctx.month)}`;
}

// ---------- Wiring ----------

async function applySearch(search) {
  const versionChoice = state.resolveVersion(new URLSearchParams(search).get("v"), app.versions);
  if (!app.data || versionChoice.v !== app.v) {
    app.data = await data.load(versionChoice.v);
    app.v = versionChoice.v;
    fillControls();
  }
  const read = state.read(search, app.versions, range());
  app.sel = { date: read.date, type: read.type };
  showNote(read.note, versionChoice.note && versionChoice.v !== app.versions[0]);
  render();
}

function navigate() {
  const next = state.write({ date: app.sel.date, type: app.sel.type, v: app.v });
  if (next !== location.search) history.pushState(null, "", next);
  render();
}

async function start() {
  const status = $("load-status");
  try {
    app.versions = await data.versions();
    await applySearch(location.search);
    history.replaceState(null, "", state.write({ date: app.sel.date, type: app.sel.type, v: app.v }));
    document.body.classList.remove("is-loading");
    status.textContent = "";
  } catch (err) {
    status.textContent = "The data did not load. Reload the page to try again.";
    console.error(err);
    return;
  }
  $("type-select").addEventListener("change", (e) => { app.sel.type = e.target.value; navigate(); });
  $("date-select").addEventListener("change", (e) => { app.sel.date = e.target.value; navigate(); });
  window.addEventListener("popstate", () => { applySearch(location.search); });
  const refit = () => { fitSelect($("type-select")); fitSelect($("date-select")); };
  document.fonts.ready.then(refit);
  window.addEventListener("resize", refit);
  cite.mount({ textEl: $("cite-text"), copyButton: $("cite-copy"), printButton: $("print"), statusEl: $("cite-status") });
}

start();
