// The gate of a theme pull request: with everything fine, it is merged with no one looking.
//   node scripts/gate.mjs check   → work/report.txt, work/theme/<id>.json; output: verdict=ok|fail|skip, id
//   node scripts/gate.mjs merge   → checks again, reserves the id for its author, merges and publishes
//   node scripts/gate.mjs report  → comments work/report.txt in the pull request
// Nothing of the pull request is checked out or run: its only file comes from the API, as data, and the
// merge only happens if the head is still the commit that was checked.
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { GH_TOKEN, GITHUB_REPOSITORY: REPO, PR, HEAD_SHA, GITHUB_OUTPUT } = process.env;
const FILE = /^themes\/([a-z0-9][a-z0-9-]{0,39})\.json$/;
const MAX_BLOB = 300_000;
/** New themes per person: in 24 hours, and in total. */
export const MAX_DAY = 5;
export const MAX_TOTAL = 40;
const DAY = 24 * 3600 * 1000;

async function api(path, { method = "GET", body, ok = [200, 201, 204] } = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    method, body: body && JSON.stringify(body),
    headers: { authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "lobby-companion-themes" },
  });
  if (!ok.includes(r.status)) throw new Error(`${method} ${path}: ${r.status}`);
  const text = await r.text();
  return { status: r.status, json: text ? JSON.parse(text) : null };
}

/** Who may do what. `owners`: { id: { user, login, at, author } }; a removed theme keeps its owner. */
export function ownerErrors({ id, status, user, author, owners, blocked, now, limits = true }) {
  const errors = [];
  const mine = owners[id];
  if (blocked.includes(user)) errors.push("this account cannot publish themes here");
  if (status === "added") {
    if (mine && mine.user !== user) errors.push(`the id "${id}" belongs to another person: use another one`);
    const others = Object.values(owners).filter((o) => o.user === user);
    if (!mine && limits && others.filter((o) => now - Date.parse(o.at) < DAY).length >= MAX_DAY) errors.push(`at most ${MAX_DAY} new themes per day: try again tomorrow`);
    if (!mine && limits && others.length >= MAX_TOTAL) errors.push(`at most ${MAX_TOTAL} themes per person`);
  } else if (!mine || mine.user !== user) errors.push(`only the person who published "${id}" can change or remove it`);
  if (author) {
    const same = author.trim().toLowerCase();
    if (Object.values(owners).some((o) => o.user !== user && (o.author ?? "").trim().toLowerCase() === same)) errors.push(`the author name "${author}" is already used by another person`);
  }
  return errors;
}

/** Who may change `path` by `.github/CODEOWNERS` (`@login`s; the last matching line wins, as on GitHub),
 *  or null when the file has no code owners. Patterns: `/path/from/root`, `dir/`, `name`, with `*`. */
export function codeOwners(text, path) {
  const rx = (pat) => {
    const anchored = pat.startsWith("/") || pat.slice(0, -1).includes("/");
    const body = pat.replace(/^\//, "").split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*");
    return new RegExp(`${anchored ? "^" : "(^|/)"}${body}${pat.endsWith("/") ? "" : "(/|$)"}`);
  };
  let owners = null;
  for (const line of text.split(/\r?\n/)) {
    const [pat, ...who] = line.replace(/#.*/, "").trim().split(/\s+/);
    if (pat && rx(pat).test(path)) owners = who;
  }
  return owners;
}

/** The themes of the app itself (in CODEOWNERS) only change by its code owners. */
export function guardErrors({ id, login, codeowners }) {
  const who = codeOwners(codeowners, `themes/${id}.json`);
  if (!who) return [];
  return who.some((o) => o.toLowerCase() === `@${login}`.toLowerCase()) ? [] : [`"${id}" is a theme of the app: only its code owners can change or remove it`];
}

/** The one file a theme pull request changes, or why it is not one. */
export function pickFile(files) {
  const other = files.filter((f) => !FILE.test(f.filename));
  if (other.length || files.length !== 1) return { errors: [`change exactly one file, themes/<id>.json (this pull request changes ${files.length})`], foreign: other.length > 0 };
  const [f] = files;
  if (!["added", "modified", "removed"].includes(f.status)) return { errors: ["renaming is not accepted: remove one theme and add the other in separate pull requests"], foreign: false };
  return { errors: [], id: FILE.exec(f.filename)[1], status: f.status, blob: f.sha };
}

async function inspect() {
  const { json: pr } = await api(`pulls/${PR}`);
  const skip = (why) => ({ verdict: "skip", lines: [why] });
  if (pr.state !== "open" || pr.draft || pr.base.ref !== "main") return skip("not an open pull request to main");
  if (pr.head.sha !== HEAD_SHA) return skip("there is a newer commit");
  const { json: files } = await api(`pulls/${PR}/files?per_page=10`);
  const file = pickFile(files);
  const user = pr.user.id;
  if (file.foreign && pr.author_association === "OWNER") return skip("maintainer's change, not a theme");
  if (file.errors.length) return { verdict: "fail", lines: file.errors };
  const { id, status } = file;
  const { readTheme, readAll, canonical } = await import("./store.mjs");
  const { autoErrors } = await import("./rules.mjs");
  const owners = JSON.parse(readFileSync(join(ROOT, "owners.json"), "utf8"));
  const blocked = JSON.parse(readFileSync(join(ROOT, "blocked.json"), "utf8"));
  // The limits are against spam: they do not count for the owner of the repository.
  const limits = pr.author_association !== "OWNER";
  const errors = [];
  let theme = null;
  let raw = null;
  if (status !== "removed") {
    const { json: blob } = await api(`git/blobs/${file.blob}`);
    if (blob.size > MAX_BLOB) return { verdict: "fail", lines: [`larger than ${MAX_BLOB / 1000} KB`] };
    raw = Buffer.from(blob.content, "base64");
    // The themes as they will be after the merge.
    const dir = mkdtempSync(join(tmpdir(), "themes-"));
    cpSync(join(ROOT, "themes"), dir, { recursive: true });
    writeFileSync(join(dir, `${id}.json`), raw);
    const mine = readAll(dir).find((x) => x.id === id) ?? readTheme(dir, `${id}.json`);
    rmSync(dir, { recursive: true, force: true });
    theme = mine.theme ?? null;
    errors.push(...mine.errors, ...(theme ? autoErrors(theme) : []));
    if (theme && !errors.length && Buffer.byteLength(canonical(theme)) > MAX_BLOB) errors.push(`larger than ${MAX_BLOB / 1000} KB`);
  }
  errors.push(...ownerErrors({ id, status, user, author: theme?.author, owners, blocked, limits, now: Date.now() }));
  const guard = join(ROOT, ".github", "CODEOWNERS");
  errors.push(...guardErrors({ id, login: pr.user.login, codeowners: existsSync(guard) ? readFileSync(guard, "utf8") : "" }));
  return { limits, verdict: errors.length ? "fail" : "ok", lines: errors, id, status, raw, user, login: pr.user.login, author: theme?.author ?? "" };
}

const work = join(process.cwd(), "work");
function save(r) {
  mkdirSync(join(work, "theme"), { recursive: true });
  const title = r.verdict === "ok" ? `${r.id}: every check passed` : r.verdict === "skip" ? "nothing to do" : "this theme cannot be merged yet";
  const text = `${title}\n${r.lines.map((l) => `- ${l}`).join("\n")}\n`;
  writeFileSync(join(work, "report.txt"), text);
  console.log(text);
  if (r.verdict === "ok" && r.raw) writeFileSync(join(work, "theme", `${r.id}.json`), r.raw);
  // Only fixed words and an id that already passed the regular expression.
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `verdict=${r.verdict}\nid=${r.id ?? ""}\npicture=${r.verdict === "ok" && !!r.raw}\n`);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Writes the owner before merging: a theme in the store always has one. */
async function reserve(r) {
  for (let n = 0; ; n++) {
    const { json: f } = await api("contents/owners.json?ref=main");
    const owners = JSON.parse(Buffer.from(f.content, "base64").toString("utf8"));
    const cur = owners[r.id];
    if (cur && cur.user !== r.user) throw new Error("the id was taken meanwhile");
    if (cur && (!r.author || cur.author === r.author)) return;
    // Someone may have taken the author name while the pictures were being made.
    const clash = ownerErrors({ ...r, owners, blocked: [], now: Date.now() });
    if (clash.length) throw new Error(clash.join("; "));
    owners[r.id] = { user: r.user, login: r.login, at: cur?.at ?? new Date().toISOString(), author: r.author };
    const sorted = Object.fromEntries(Object.entries(owners).sort(([a], [b]) => (a < b ? -1 : 1)));
    const content = Buffer.from(`${JSON.stringify(sorted, null, 2)}\n`).toString("base64");
    const { status } = await api("contents/owners.json", { method: "PUT", ok: [200, 201, 409, 422], body: { message: `Owner of ${r.id}`, content, sha: f.sha, branch: "main" } });
    if (status < 300) return;
    if (n > 5) throw new Error("could not write owners.json");
    await wait(1000 * (n + 1));
  }
}

async function merge() {
  const r = await inspect();
  if (r.verdict !== "ok") return save(r), process.exit(r.verdict === "skip" ? 0 : 1);
  await reserve(r);
  for (let n = 0; ; n++) {
    const { status, json } = await api(`pulls/${PR}/merge`, { method: "PUT", ok: [200, 405, 409], body: { sha: HEAD_SHA, merge_method: "squash", commit_title: `${r.status === "removed" ? "Remove" : r.status === "added" ? "Add" : "Update"} ${r.id} (#${PR})`, commit_message: "" } });
    if (status === 200) break;
    if (n > 5) throw new Error(`could not merge: ${json?.message ?? status}`);
    await wait(2000 * (n + 1));
  }
  // A merge made by the workflow's own token does not start the publish workflow by itself.
  await api("actions/workflows/publish.yml/dispatches", { method: "POST", body: { ref: "main" } });
  mkdirSync(work, { recursive: true });
  writeFileSync(join(work, "report.txt"), r.status === "removed" ? `${r.id}: removed. It leaves the store in a few minutes.\n` : `${r.id}: merged. It shows up in the store in a few minutes.\n`);
  console.log(`merged ${r.id}`);
}

/** The report has text from the pull request: no mentions, no markup. */
const quiet = (s) => s.replace(/[`<>@#]/g, " ").slice(0, 3000);
async function report() {
  const f = join(work, "report.txt");
  const text = existsSync(f) ? readFileSync(f, "utf8") : "The theme could not be checked. A new commit tries again.";
  await api(`issues/${PR}/comments`, { method: "POST", body: { body: `\`\`\`\n${quiet(text)}\n\`\`\`` } });
}

if (process.argv[1] && process.argv[1].endsWith("gate.mjs")) {
  const cmd = process.argv[2];
  if (cmd === "check") {
    const r = await inspect();
    save(r);
    process.exitCode = r.verdict === "fail" ? 1 : 0;
  } else if (cmd === "merge") await merge();
  else if (cmd === "report") await report();
  else process.exitCode = 2;
}
