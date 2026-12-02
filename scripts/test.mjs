// Tests of the automatic rules: node scripts/test.mjs (APP points to a checkout of lobby-companion)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { codeOwners, guardErrors, MAX_DAY, MAX_TOTAL, ownerErrors, pickFile } from "./gate.mjs";
import { autoErrors } from "./rules.mjs";
import { readAll } from "./store.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { normalize, FORMAT } = await import(pathToFileURL(join(process.env.APP || join(ROOT, "app"), "src/lib/theme/schema.ts")).href);
const theme = (o) => normalize({ format: FORMAT, id: "x", name: "X", author: "A", description: "um tema qualquer", ...o }).theme;
const svg = (body) => ({ assets: { a: `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>` } });
const widget = (text) => ({ overlay: { custom: [{ id: "w", node: { type: "col", children: [{ type: "text", text }] } }] } });

// What is in the store passes. Exception: the club crests of these two (images, merged by the
// maintainer in PR 64, 2026-12-02); the robot keeps refusing images in any pull request.
const IMAGES = new Set(["santos", "corinthians"]);
const picture = (e) => / accepted in the store \(no pictures\)$/.test(e);
for (const x of readAll(join(ROOT, "themes"))) {
  const errors = [...x.errors, ...autoErrors(x.theme)].filter((e) => !(IMAGES.has(x.id) && picture(e)));
  assert.deepEqual([x.id, errors], [x.id, []]);
}

const font = { assets: { f: "data:font/woff2;base64,d09GMgABAAAAAA==" }, type: { headFamily: "f, serif" } };
assert.ok(Object.keys(theme(font).assets).length, "the app keeps a woff2 font");
for (const good of [{}, font, svg('<path d="M0 0"/><circle r="2" fill="url(#g)"/>'), widget("{cs.perMin} CS/min · {time}"), { css: '[data-ui="match-row"] { font-family: "Segoe UI"; } h2::before { content: "★ "; }' }]) {
  assert.deepEqual(autoErrors(theme(good)), [], JSON.stringify(good));
}
for (const bad of [
  { name: "site.com" }, { author: "me@x" }, { description: "entre em www.exemplo agora" }, { description: "discord do servidor novo" },
  { assets: { a: "data:image/png;base64,AAAA" } },
  svg("<text>oi</text>"), svg("<TSPAN>oi</TSPAN>"), svg('<svg:text xmlns:svg="http://www.w3.org/2000/svg">oi</svg:text>'), svg("<title>oi</title>"), svg("<style>a::before{content:'oi'}</style>"), svg("&#60;text&#62;"), svg('<path fill="data:image/png;base64,AA"/>'), svg("<!-- oi -->"),
  { css: `h2::before { content: "${"palavra ".repeat(12)}"; }` }, { css: `:scope { --x: "${"palavra ".repeat(12)}"; }` },
  { css: `h2::before { content: "[${"palavra ".repeat(12)}]"; }` }, { css: `h2::before { content: "/*${"palavra ".repeat(12)}*/"; }` }, { css: `[a="["] h2::before { content: "${"palavra ".repeat(12)}"; }` },
  { css: `h2::before { --x: [; } h2::after { content: "${"palavra ".repeat(12)}"; }` }, { css: `h2::before { content: ${'"palavra " '.repeat(12)}; }` },
  { overlayCss: `b::after { content: '${"palavra ".repeat(12)}'; }` },
  widget("acesse site.com"), { overlay: { custom: [1, 2].map((i) => ({ id: `w${i}`, node: { type: "text", text: "abcde ".repeat(12) } })) } }, widget("me@x"),
]) {
  const t = theme(bad);
  if (t && !(bad.assets && !Object.keys(t.assets).length)) assert.ok(autoErrors(t).length, JSON.stringify(bad));
}

// Files.
const f = (filename, status = "added") => ({ filename, status, sha: "s" });
assert.equal(pickFile([f("themes/a.json")]).id, "a");
assert.equal(pickFile([f("themes/a.json", "removed")]).status, "removed");
for (const bad of [[], [f("themes/a.json"), f("themes/b.json")], [f("themes/a.json"), f(".github/workflows/x.yml")], [f("owners.json")], [f("themes/a/b.json")], [f("themes/../owners.json")], [f("themes/A.json")], [f("themes/a.json.js")], [f("themes/a.json\n")], [f("x/themes/a.json")], [f("themes/a.json", "renamed")]]) {
  assert.ok(pickFile(bad).errors.length, JSON.stringify(bad));
}

// People.
const now = Date.parse("2026-12-10T00:00:00Z");
const base = { id: "a", status: "added", user: 1, author: "Ana", owners: {}, blocked: [], now };
const own = (user, o = {}) => ({ user, login: "x", at: "2026-12-01T00:00:00Z", author: "", ...o });
assert.deepEqual(ownerErrors(base), []);
assert.deepEqual(ownerErrors({ ...base, status: "modified", owners: { a: own(1) } }), []);
assert.deepEqual(ownerErrors({ ...base, status: "removed", owners: { a: own(1) } }), []);
assert.deepEqual(ownerErrors({ ...base, owners: { a: own(1) } }), [], "volta a publicar o que tirou");
for (const bad of [
  { status: "modified", owners: { a: own(2) } }, { status: "removed", owners: { a: own(2) } }, { status: "modified" }, { status: "removed" },
  { owners: { a: own(2) } }, { blocked: [1] }, { owners: { b: own(2, { author: " ANA " }) } },
  { owners: Object.fromEntries(Array.from({ length: MAX_DAY }, (_, i) => [`t${i}`, own(1, { at: "2026-12-09T12:00:00Z" })])) },
  { owners: Object.fromEntries(Array.from({ length: MAX_TOTAL }, (_, i) => [`t${i}`, own(1)])) },
]) assert.ok(ownerErrors({ ...base, ...bad }).length, JSON.stringify(bad).slice(0, 120));
assert.deepEqual(ownerErrors({ ...base, limits: false, owners: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`t${i}`, own(1, { at: "2026-12-09T12:00:00Z" })])) }), []);

// The app's own themes: only their code owners.
const codeowners = readFileSync(join(ROOT, ".github", "CODEOWNERS"), "utf8");
for (const id of ["hextec", "voltagem"]) {
  assert.ok(codeOwners(codeowners, `themes/${id}.json`)?.length, id);
  assert.ok(guardErrors({ id, login: "someone-else", codeowners }).length, id);
  assert.deepEqual(guardErrors({ id, login: "NickMaglowsch", codeowners }), [], id);
}
assert.deepEqual(guardErrors({ id: "aurora", login: "someone-else", codeowners }), []);
assert.deepEqual(codeOwners(["*.json @a", "themes/ @b", "/themes/x.json @c # comment"].join("\n"), "themes/x.json"), ["@c"]);
assert.deepEqual(codeOwners(["/themes/x.json @c", "themes/ @b"].join("\r\n"), "themes/x.json"), ["@b"]);
assert.deepEqual(codeOwners("/themes/x.json @c", "themes/x.jsonx"), null);
assert.deepEqual(codeOwners("x.y @a", "themes/xxy"), null);

// Every theme has an owner.
const owners = JSON.parse(readFileSync(join(ROOT, "owners.json"), "utf8"));
for (const x of readAll(join(ROOT, "themes"))) assert.ok(owners[x.id]?.user && owners[x.id].author === x.theme.author, x.id);
console.log("rules: ok");
