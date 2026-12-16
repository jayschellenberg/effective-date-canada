// Benchmarks page controller (decision 0015): one industry, province and
// business type as of an effective date. The data year shown is the newest
// one ISED had released by that date (or an older one the reader picks).

import * as format from "./format.js";
import * as data from "./data.js";
import * as bench from "./bench.js";
import * as cite from "./cite.js";
import { resolveVersion } from "./state.js";

const $ = (id) => document.getElementById(id);
const BASE = "data/";

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

async function getJson(path, built) {
  const url = built ? `${BASE}${path}?r=${encodeURIComponent(built)}` : BASE + path;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json();
}

const app = {
  versions: [],
  built: null,
  v: null,
  manifest: null,
  index: null,
  file: null, // the shown industry's rows
  sel: null, // {industry, geo, status, date, year}
  pending: null, // the view asked for while its industry file loads
};
const files = new Map();
const latest = data.latestWins();

function industryFile(v, slug) {
  const key = `${v}/${slug}`;
  if (!files.has(key)) {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Bad industry ${slug}`);
    const p = getJson(`v/${v}/benchmarks/${slug}.json`, app.built);
    files.set(key, p);
    p.catch(() => files.delete(key));
  }
  return files.get(key);
}

const versionCache = new Map();
function loadVersion(v) {
  if (!versionCache.has(v)) {
    const p = Promise.all([getJson(`v/${v}/manifest.json`, app.built), getJson(`v/${v}/benchmarks/index.json`, app.built)])
      .then(([manifest, index]) => ({ manifest, index }));
    versionCache.set(v, p);
    p.catch(() => versionCache.delete(v));
  }
  return versionCache.get(v);
}

const available = (m) => (m.benchmarks || {}).available || {};
const latestDate = (m) => `${m.generated.slice(0, 7)}-01`;
const industryOf = (slug) => app.index.industries.find((i) => i.slug === slug);
const latestYear = () => bench.releasedBy(available(app.manifest), app.sel.date)[0];
const url = (sel = app.sel) => bench.write({ ...sel, v: app.v }, bench.releasedBy(available(app.manifest), sel.date)[0]);

function readOpts(m, index) {
  return { industries: index.industries, geos: index.provinces, statuses: index.statuses, cities: m.cities,
    available: available(m), latest: latestDate(m) };
}

// ---------- Controls ----------

function fillControls() {
  $("industry-select").replaceChildren(...app.index.industries.map((i) => el("option", { value: i.slug }, i.label)));
  $("geo-select").replaceChildren(...Object.entries(app.index.provinces).map(([code, name]) => el("option", { value: code }, name)));
  $("status-select").replaceChildren(...Object.entries(app.index.statuses).map(([code, name]) => el("option", { value: code }, name)));
  $("date-select").replaceChildren(...bench.dateChoices(available(app.manifest), latestDate(app.manifest)).map((g) => {
    const group = el("optgroup", { label: g.year });
    group.append(...g.dates.map((d) => el("option", { value: d }, format.longDate(d))));
    return group;
  }));
}

function syncControls() {
  const s = app.sel;
  $("industry-select").value = s.industry;
  $("geo-select").value = s.geo;
  $("status-select").value = s.status;
  $("date-select").value = s.date;
  const years = bench.releasedBy(available(app.manifest), s.date);
  $("year-select").replaceChildren(...years.map((y, i) => el("option", { value: y }, i === 0 ? `${y} (latest)` : y)));
  $("year-select").value = s.year;
  $("industry-print").textContent = industryOf(s.industry).label;
  $("geo-print").textContent = app.index.provinces[s.geo];
  $("status-print").textContent = app.index.statuses[s.status];
  $("date-print").textContent = format.longDate(s.date);
  $("year-print").textContent = s.year;
  $("version-print").textContent = `Data version ${app.v}.${cite.BYLINE ? ` Compiled by ${cite.BYLINE}.` : ""} ${cite.SITE_URL}benchmarks.html${url()}`;
}

function showNote(text) {
  const note = $("state-note");
  note.textContent = text || "";
  note.hidden = !text;
}

// ---------- Rendering ----------

function renderHead(ind) {
  const s = app.sel;
  const where = app.index.provinces[s.geo];
  $("page-title").textContent = `${ind.label}: expense benchmarks, ${where}`;
  const released = available(app.manifest)[s.year];
  const age = bench.ageWords(bench.monthsAfterYear(s.year, s.date));
  $("page-asof").textContent = `As of ${format.longDate(s.date)}: ${s.year} financial data, the year ended ${age} before that date. ${app.index.statuses[s.status]} with $30,000 to $5 million of revenue.`;
  $("release-line").textContent = `ISED had released ${s.year} data by ${format.longDate(released)}.${s.year !== latestYear() ? ` Newer data (${latestYear()}) was also out by the effective date.` : ""}`;
}

// Links to the same view with another business type or Canada, when those
// rows were published, for a view ISED suppressed or never had.
function alternatives() {
  const s = app.sel;
  const out = [];
  for (const status of ["3", "2", "1"]) {
    if (status !== s.status && bench.rowState(app.file, s.year, s.geo, status) === "value") {
      out.push({ text: `${app.index.statuses[status].toLowerCase()} in ${app.index.provinces[s.geo]}`, sel: { ...s, status } });
    }
  }
  if (s.geo !== "00" && bench.rowState(app.file, s.year, "00", s.status) === "value") {
    out.push({ text: `${app.index.statuses[s.status].toLowerCase()} in Canada`, sel: { ...s, geo: "00" } });
  }
  return out;
}

const showFigures = (on) => document.querySelectorAll(".bench-figures").forEach((s) => { s.hidden = !on; });

function renderMissing(state, ind) {
  const s = app.sel;
  const what = `${ind.label.toLowerCase()}, ${app.index.statuses[s.status].toLowerCase()}, ${app.index.provinces[s.geo]}, ${s.year}`;
  const note = $("missing-note");
  note.replaceChildren(document.createTextNode(state === "suppressed"
    ? `ISED did not publish figures for ${what}: the cells are suppressed, for confidentiality or because too few businesses reported. Nothing is estimated in their place.`
    : `ISED's ${s.year} files have no row for ${what}.`));
  const alts = alternatives();
  if (alts.length) {
    note.append(" Published instead: ");
    alts.forEach((a, i) => {
      if (i) note.append(", ");
      const link = el("a", { href: url(a.sel) }, a.text);
      link.addEventListener("click", (e) => { e.preventDefault(); choose(a.sel); });
      note.append(link);
    });
    note.append(".");
  }
  note.hidden = false;
  $("summary").replaceChildren();
  showFigures(false);
}

// The size-group header cells: label, then the group's revenue range.
function groupHeads(row, after) {
  const cells = [];
  bench.GROUPS.forEach((label, i) => {
    const th = el("th", { scope: "col", class: `num${i === 0 ? " whole" : ""}`, "data-group": String(i) });
    th.append(document.createTextNode(label));
    if (i > 0 && row.bounds) th.append(el("br"), el("span", { class: "th-sub" }, bench.rangeWords(row.bounds[i - 1], row.bounds[i])));
    cells.push(th);
    if (i === 0 && after) cells.push(after);
  });
  return cells;
}

function renderRevenue(row) {
  const table = $("revenue-table");
  const head = el("tr");
  head.append(el("th", { scope: "col" }, "Measure"), ...groupHeads(row, el("th", { scope: "col", class: "num" }, "Grade")));
  table.tHead.replaceChildren(head);
  const groups = [1, 2, 3, 4];
  const lines = [
    ["Businesses", [Number.isFinite(row.n) ? row.n.toLocaleString("en-CA") : "x", ...groups.map(() => "A quarter")], null],
    ["Average revenue", [0, ...groups].map((i) => bench.thousands((row.rev || [])[i])), row.q || "x"],
  ];
  table.tBodies[0].replaceChildren(...lines.map(([label, cells, grade]) => {
    const tr = el("tr");
    tr.append(el("th", { scope: "row" }, label));
    cells.forEach((c, i) => {
      tr.append(el("td", { class: `num${i === 0 ? " whole" : ""}`, "data-group": String(i) }, c));
      if (i === 0) {
        tr.append(el("td", { class: `num grade${grade === "E" ? " is-weak" : ""}`, title: bench.GRADES[grade] || "" }, grade || ""));
      }
    });
    return tr;
  }));
  const notes = [];
  if (row.q === "E") notes.push("Grade E: use with caution (ISED).");
  const odd = bench.outsideRanges(row);
  if (odd.length) notes.push(bench.outsideWords(row, odd));
  $("revenue-note").textContent = notes.join(" ");
  $("revenue-note").hidden = !notes.length;
}

function renderExpenses(row) {
  const table = $("expense-table");
  const tr = el("tr");
  tr.append(el("th", { scope: "col" }, "Item"), ...groupHeads(row, el("th", { scope: "col", class: "num" }, "Grade")),
    el("th", { scope: "col", class: "num" }, "% reporting"));
  table.tHead.replaceChildren(tr);
  table.tBodies[0].replaceChildren(...bench.ITEM_ROWS.map((r) => {
    const item = row.items[r.key];
    const line = el("tr", { class: `level-${r.level}${r.key === "total" || r.key === "profit" ? " is-total" : ""}` });
    line.append(el("th", { scope: "row" }, r.label));
    (item ? item.values : [null, null, null, null, null]).forEach((v, i) => {
      line.append(el("td", { class: `num${i === 0 ? " whole" : ""}`, "data-group": String(i) }, bench.pctText(v)));
      if (i === 0) {
        const grade = item && item.grade;
        line.append(el("td", { class: `num grade${grade === "E" ? " is-weak" : ""}`, title: grade ? bench.GRADES[grade] : "" }, grade || "x"));
      }
    });
    line.append(el("td", { class: "num" }, bench.pctText(item && item.reporting)));
    return line;
  }));
  const weak = bench.ITEM_ROWS.some((r) => row.items[r.key] && row.items[r.key].grade === "E");
  $("expense-note").textContent = `x: not published by ISED.${weak ? " Grade E: use with caution (ISED)." : ""} Bottom to top quartile are the four revenue-size groups; each holds a quarter of the businesses.`;
}

function renderSubject() {
  const row = app.row;
  const raw = $("subject-revenue").value;
  const out = $("subject-result");
  document.querySelectorAll(".bench-table [data-group]").forEach((c) => c.classList.remove("is-subject"));
  if (!raw.trim()) { out.textContent = ""; return; }
  const dollars = bench.parseDollars(raw);
  if (dollars === null) { out.textContent = "Enter a revenue in dollars, for example 750,000 or 750000."; return; }
  const found = row && bench.groupFor(dollars, row.bounds, app.index.range);
  if (!found) { out.textContent = "ISED did not publish the group bounds for this view."; return; }
  if (found.outside) {
    out.textContent = `${format.money(dollars)} is outside the $30,000 to $5 million that these figures cover; no group applies.`;
    return;
  }
  const g = found.group;
  document.querySelectorAll(`.bench-table [data-group="${g}"]`).forEach((c) => c.classList.add("is-subject"));
  out.textContent = `${format.money(dollars)} falls in the ${bench.GROUPS[g].toLowerCase()} (${bench.rangeWords(row.bounds[g - 1], row.bounds[g])}), highlighted below.`;
}

function renderSources(ind) {
  const s = app.sel;
  const src = app.manifest.sources.ised;
  const line = $("bench-source");
  line.replaceChildren(el("span", { class: "source-entry" },
    `${src.publisher}, Financial Performance Data (${s.year}), NAICS ${ind.codes[s.year]}. Data year ${s.year}, released by ${format.longDate(available(app.manifest)[s.year])}. Retrieved ${format.longDate(app.manifest.generated)}. Contains information licensed under the Open Government Licence - Canada.`));
  cite.fillDataLinks($("bench-data"), app.manifest, ["ised"]);
  const yearMeta = app.index.years[s.year];
  const data = $("bench-data");
  data.append(document.createTextNode(" · "), el("a", { href: yearMeta.record, rel: "external" }, `${s.year} open data record`));
}

function renderAbout(ind) {
  const s = app.sel;
  const about = $("industry-about");
  const p = el("p");
  p.append(document.createTextNode(`${ind.label} (NAICS ${ind.codes[s.year]}): ${ind.note} `),
    el("a", { href: ind.url, rel: "external" }, "Statistics Canada's definition"), document.createTextNode("."));
  about.replaceChildren(p);
  const meta = app.index.years[s.year];
  const r = $("release-about");
  r.replaceChildren(document.createTextNode(`Release dates are proven, not announced: ${s.year} data is offered from ${format.longDate(meta.available)}, the date of the first archived copy of ISED's site that lists it (`),
    el("a", { href: meta.evidence, rel: "external" }, "Internet Archive copy"),
    document.createTextNode("). ISED may have released it a little earlier, so a view never shows data before it was public."));
}

function render() {
  const s = app.sel;
  const ind = industryOf(s.industry);
  syncControls();
  renderHead(ind);
  renderAbout(ind);
  renderSources(ind);
  const state = bench.rowState(app.file, s.year, s.geo, s.status);
  if (state !== "value") {
    app.row = null;
    renderMissing(state, ind);
  } else {
    const row = bench.unpack(app.file[s.year][s.geo][s.status], app.index.items);
    app.row = row;
    $("missing-note").hidden = true;
    showFigures(true);
    $("summary").replaceChildren(el("p", {}, bench.summary({ row, year: s.year, industryLabel: ind.label,
      geo: s.geo, geoName: app.index.provinces[s.geo], status: s.status, statusLabel: app.index.statuses[s.status] }).join(" ")));
    renderRevenue(row);
    renderExpenses(row);
    renderSubject();
  }
  $("nav-conditions").href = `index.html?date=${s.date}&v=${app.v}`;
  document.title = `${ind.label} expense benchmarks, ${app.index.provinces[s.geo]}, as of ${format.longDate(s.date)} | Effective Date Canada`;
}

// ---------- Loading and navigation ----------

async function show(next, loaded, note) {
  document.body.classList.add("is-switching");
  const result = await latest(() => industryFile(next.v, next.industry));
  if (result.status === "stale") return false;
  document.body.classList.remove("is-switching");
  if (result.status === "error") {
    console.error(result.error);
    if (!app.file) throw result.error;
    showNote("That industry did not load. Try again in a moment.");
    syncControls();
    return false;
  }
  const versionChanged = loaded.manifest !== app.manifest;
  app.manifest = loaded.manifest;
  app.index = loaded.index;
  app.v = next.v;
  if (versionChanged) fillControls();
  app.file = result.value;
  const { v: _v, ...sel } = next;
  app.sel = sel;
  showNote(note);
  render();
  return true;
}

async function applySearch(search) {
  app.pending = null;
  const choice = resolveVersion(new URLSearchParams(search).get("v"), app.versions);
  const loaded = await loadVersion(choice.v);
  if (!loaded.manifest.benchmarks) throw new Error(`Version ${choice.v} has no benchmarks.`);
  const read = bench.read(search, readOpts(loaded.manifest, loaded.index));
  const note = [choice.note, read.note].filter(Boolean).join(" ") || null;
  return show({ industry: read.industry, geo: read.geo, status: read.status, date: read.date, year: read.year, v: choice.v }, loaded, note);
}

async function choose(change) {
  // Build on the last view asked for: while an industry file is still
  // loading, app.sel is the view before it, and a second change must not
  // drop the first.
  const base = app.pending || app.sel;
  const next = { ...base, ...change };
  // A new date shows the newest year released by then, unless the reader
  // picked a year that is still offered.
  const years = bench.releasedBy(available(app.manifest), next.date);
  const wasLatest = base.year === bench.releasedBy(available(app.manifest), base.date)[0];
  if (!years.includes(next.year) || ("date" in change && wasLatest)) next.year = years[0];
  app.pending = next;
  const shownNow = await show({ ...next, v: app.v }, { manifest: app.manifest, index: app.index }, null);
  if (app.pending === next) app.pending = null;
  if (shownNow) {
    const search = url();
    if (search !== location.search) history.pushState(null, "", search);
  }
}

async function start() {
  const status = $("load-status");
  try {
    const list = await data.versions();
    app.versions = list.versions;
    app.built = list.built;
    if (!(await applySearch(location.search))) throw new Error("The first view did not load.");
    history.replaceState(null, "", url());
    document.body.classList.remove("is-loading");
    status.textContent = "";
  } catch (err) {
    status.textContent = "The data did not load. Reload the page to try again.";
    console.error(err);
    return;
  }
  $("industry-select").addEventListener("change", (e) => { choose({ industry: e.target.value }); });
  $("geo-select").addEventListener("change", (e) => { choose({ geo: e.target.value }); });
  $("status-select").addEventListener("change", (e) => { choose({ status: e.target.value }); });
  $("date-select").addEventListener("change", (e) => { choose({ date: e.target.value }); });
  $("year-select").addEventListener("change", (e) => { choose({ year: e.target.value }); });
  $("subject-revenue").addEventListener("input", renderSubject);
  window.addEventListener("popstate", () => {
    applySearch(location.search).catch((err) => {
      console.error(err);
      showNote("That page did not load. Reload to try again.");
    });
  });
  cite.mount({ getUrl: () => `${cite.SITE_URL}benchmarks.html${url()}`, copyButton: $("copy-link"), printButton: $("print"), statusEl: $("action-status") });
}

start();
