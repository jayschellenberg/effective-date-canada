// The home page's caching and table markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const docsPy = readFileSync(new URL("../../pipeline/ed/docs.py", import.meta.url), "utf8");

function modules(dir = "js") {
  return readdirSync(new URL(`../${dir}/`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? modules(`${dir}/${e.name}`) : e.name.endsWith(".js") ? [`${dir}/${e.name}`] : []);
}

test("every module is in the import map at the page's one revision", () => {
  const revisions = new Set([...html.matchAll(/\?r=([\w-]+)/g)].map((m) => m[1]));
  assert.equal(revisions.size, 1, [...revisions].join(", "));
  const [rev] = revisions;
  assert.match(docsPy, new RegExp(`REVISION = "${rev}"`));
  const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
  const want = modules().sort();
  assert.deepEqual(Object.keys(map).sort(), want.map((m) => `./${m}`));
  for (const m of want) assert.equal(map[`./${m}`], `./${m}?r=${rev}`);
});

test("every data table sits in a labelled scroll region", () => {
  const tables = [...html.matchAll(/<table class="data-table" id="([a-z]+-table)">/g)].map((m) => m[1]);
  assert.equal(tables.length, 6);
  for (const id of tables) {
    assert.match(html, new RegExp(`<div class="table-scroll" role="region" tabindex="0" aria-labelledby="${id}-caption">\\s*<table class="data-table" id="${id}">\\s*<caption[^>]*id="${id}-caption"`), id);
  }
});
