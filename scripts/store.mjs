// Checks the themes and builds the catalog the app downloads. Themes are only ever read as data.
//   node scripts/store.mjs check [--dir themes] [id…]     rules for a theme to be accepted
//   node scripts/store.mjs build <out> [--shots <dir>]    out/index.json + out/themes/<id>.<hash>.json
// The rules of a theme come from the app itself: APP points to a checkout of lobby-companion (default: ./app).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = resolve(process.env.APP || join(ROOT, "app"));
const S = await import(pathToFileURL(join(APP, "src/lib/theme/schema.ts")).href);

const MAX_FILE = 300_000;
/** Themes that come with the app: the app refuses a file with these names. */
const RESERVED = ["hextec", "voltagem"];
/** Control, invisible and text-direction characters: they disguise a name. */
const HIDDEN = [[0, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff]];
const hidden = (text) => [...text].some((c) => HIDDEN.some(([a, b]) => c.codePointAt(0) >= a && c.codePointAt(0) <= b));

export const canonical = (theme) => JSON.stringify(S.compact(theme));
export const hashOf = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

/** Reads one file: { theme, errors, notes }. */
export function readTheme(dir, file) {
  const errors = [];
  const notes = [];
  const path = join(dir, file);
  const id = file.replace(/\.json$/, "");
  if (!file.endsWith(".json") || !S.ID.test(id)) return { id, errors: ["the file name must be <id>.json, with a-z, 0-9 and -"], notes };
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/.test(id)) errors.push("Windows does not allow this file name");
  if (RESERVED.includes(id)) errors.push("this id belongs to a theme that comes with the app");
  if (!lstatSync(path).isFile()) return { id, errors: ["not a regular file"], notes };
  if (lstatSync(path).size > MAX_FILE) return { id, errors: [`larger than ${MAX_FILE / 1000} KB`], notes };
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    return { id, errors: [`not valid JSON: ${e.message}`], notes };
  }
  const r = S.normalize(raw);
  errors.push(...r.errors, ...r.warnings);
  const t = r.theme;
  if (!t) return { id, errors: errors.length ? errors : ["not a theme"], notes };
  if (t.id !== id) errors.push(`"id" is ${t.id}: it must be the file name (${id})`);
  if (!t.author.trim()) errors.push("\"author\" is missing: who made it?");
  if (t.description.trim().length < 10) errors.push("\"description\" is missing or too short");
  for (const k of ["name", "author", "description"]) if (hidden(t[k])) errors.push(`"${k}" has invisible characters`);
  errors.push(...S.contrastNotes(t));
  if (t.css) notes.push("has window CSS: read it");
  if (t.overlayCss) notes.push("has overlay CSS: read it");
  for (const [k, a] of Object.entries(t.assets)) notes.push(`asset "${k}": ${S.isFont(a) ? "font (check its license)" : a.startsWith("<svg") ? "SVG" : "image"}, ${Math.ceil(a.length / 1000)} KB`);
  if (t.overlay.custom.length) notes.push(`custom overlay widgets: ${t.overlay.custom.map((c) => c.id).join(", ")}`);
  return { id, theme: t, errors, notes };
}

export const listFiles = (dir) => readdirSync(dir).sort();

/** Reads everything; names repeated between themes are errors. */
export function readAll(dir) {
  const all = listFiles(dir).map((f) => readTheme(dir, f));
  const names = new Map(["hextec", "voltagem"].map((n) => [n, n]));
  for (const x of all) {
    const name = x.theme?.name.trim().toLowerCase();
    if (!name) continue;
    if (names.has(name)) x.errors.push(`the name "${x.theme.name}" is already used by ${names.get(name)}`);
    else names.set(name, x.id);
  }
  return all;
}

function dates(id) {
  try {
    const log = execFileSync("git", ["log", "--format=%cI", "--", `themes/${id}.json`], { cwd: ROOT, encoding: "utf8" }).trim().split("\n").filter(Boolean);
    return { added: (log.at(-1) ?? "").slice(0, 10), updated: (log[0] ?? "").slice(0, 10) };
  } catch {
    return { added: "", updated: "" };
  }
}

function build(out, shots) {
  const read = readAll(join(ROOT, "themes"));
  // One bad theme (two with the same name merged at once, a rule of a newer app) must not stop the others.
  for (const x of read) if (x.errors.length) console.log(`::warning::left out of the store: ${x.id}`);
  const all = read.filter((x) => !x.errors.length);
  if (!all.length) process.exit(1);
  mkdirSync(join(out, "themes"), { recursive: true });
  const themes = all.map(({ id, theme: t }) => {
    const text = canonical(t);
    const hash = hashOf(text);
    // The name carries the content: an old catalog never points to a new file.
    const file = `themes/${id}.${hash}.json`;
    writeFileSync(join(out, file), text);
    const image = `shots/${id}.${hash}.home.webp`;
    return {
      id, name: t.name, author: t.author, description: t.description, scheme: t.app.scheme,
      colors: ["bg", "panel", "accent", "good", "bad"].map((k) => t.colors[k]),
      css: !!(t.css || t.overlayCss), file, hash, bytes: Buffer.byteLength(text),
      image: shots && existsSync(join(shots, image.slice("shots/".length))) ? image : "",
      ...dates(id),
    };
  });
  writeFileSync(join(out, "index.json"), JSON.stringify({ format: "lobby-companion-store/1", themes }));
  console.log(`catalog: ${themes.length} themes, ${themes.filter((t) => t.image).length} with a picture`);
}

function check(args) {
  const at = args.indexOf("--dir");
  const dir = at >= 0 ? resolve(args[at + 1]) : join(ROOT, "themes");
  const ids = args.filter((a, i) => i !== at && (at < 0 || i !== at + 1));
  const all = readAll(dir);
  let failed = false;
  for (const x of all) {
    if (ids.length && !ids.includes(x.id) && !x.errors.length) continue;
    if (x.errors.length) failed = true;
    console.log(`${x.errors.length ? "FAIL" : "ok  "} ${x.id}${x.theme ? ` (${JSON.stringify(x.theme.name)})` : ""}`);
    for (const e of x.errors) console.log(`     - ${e}`);
    for (const n of x.notes) console.log(`     · ${n}`);
  }
  for (const id of ids) if (!all.some((x) => x.id === id)) console.log(`     ${id}: removed`);
  if (failed) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "check") check(args);
  else if (cmd === "build" && args[0]) build(resolve(args[0]), args[1] === "--shots" ? resolve(args[2]) : "");
  else {
    console.error("usage: node scripts/store.mjs check [--dir themes] [id…] | build <out> [--shots <dir>]");
    process.exit(2);
  }
}
