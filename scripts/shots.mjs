// Pictures of the themes, taken from the app itself in example mode (`npm run dev` in the APP checkout) with
// headless Chrome. No dependencies. Only what is missing is taken: the file name carries the content.
//   node scripts/shots.mjs <out> [--dir themes] [--review] [id…]
// --review: every screen a reviewer needs, in full size. Without it, only the pictures of the gallery.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { canonical, hashOf, readAll } from "./store.mjs";

const args = process.argv.slice(2);
const review = args.includes("--review");
const at = args.indexOf("--dir");
const dir = resolve(at >= 0 ? args[at + 1] : "themes");
const [out, ...ids] = args.filter((a, i) => a !== "--review" && i !== at && (at < 0 || i !== at + 1));
const APP = resolve(process.env.APP || "app");
const PORT = Number(process.env.PORT || 1420);
const CDP = 9379;
const SCREENS = review
  ? { home: "tela=inicio", tiers: "tela=tiers", match: "tela=partida&aba=summary", board: "tela=partida&aba=scoreboard", settings: "tela=inicio&dialogo=config", bans: "fase=bans", picks: "fase=picks", build: "fase=build", grid: "fase=build&layout=grid", overlay: "overlay=1&edit=0&feiticos=1", loading: "overlay=1&edit=0&carregando=1", mayhem: "overlay=1&edit=0&modo=mayhem&ofertas=1" }
  : { home: "tela=inicio", tiers: "tela=tiers", match: "tela=partida&aba=summary" };
const CHROME = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, what, ms = 60000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(300)) {
    const x = await f().catch(() => null);
    if (x) return x;
  }
  throw new Error(`timeout: ${what}`);
}

mkdirSync(out, { recursive: true });
const todo = readAll(dir).filter((x) => x.theme && !x.errors.length && (!ids.length || ids.includes(x.id))).map((x) => {
  const text = canonical(x.theme);
  const hash = hashOf(text);
  return { ...x, text, file: (k) => join(out, `${x.id}.${hash}.${k}.webp`) };
}).filter((x) => Object.keys(SCREENS).some((k) => !existsSync(x.file(k))));
console.log(`${todo.length} themes to picture`);
if (!todo.length) process.exit(0);

const vite = spawn(process.execPath, [join(APP, "node_modules/vite/bin/vite.js"), "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: APP, stdio: "ignore" });
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "lc-shots-"))}`, "--no-first-run", "--hide-scrollbars", "--lang=en-US", "about:blank"], { stdio: "ignore" });
let failed = 0;
try {
  await until(() => fetch(`http://127.0.0.1:${PORT}/`).then((r) => r.ok), "app in example mode");
  const page = await until(() => fetch(`http://127.0.0.1:${CDP}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")), "Chrome");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, no) => ((ws.onopen = r), (ws.onerror = no)));
  let n = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    pending.get(m.id)?.(m.result ?? {});
    pending.delete(m.id);
  };
  const call = (method, params = {}) => new Promise((r) => (pending.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
  const evaluate = async (expression) => (await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await call("Page.enable");
  // The first load compiles the app and takes longer.
  await call("Page.navigate", { url: `http://127.0.0.1:${PORT}/?tela=inicio&lang=en_US` });
  await wait(12000);
  for (const t of todo) {
    const { identifier } = await call("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("lc-mock-themes", ${JSON.stringify(JSON.stringify({ [t.id]: JSON.parse(t.text) }))})}catch{}` });
    for (const [k, q] of Object.entries(SCREENS)) {
      const overlay = q.startsWith("overlay");
      const [width, height] = overlay ? [1920, 1080] : t.theme.app.window ?? [720, 636];
      await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await call("Page.navigate", { url: `http://127.0.0.1:${PORT}/?${q}&lang=en_US&tema=${t.id}` });
      // Example data on screen and icons loaded.
      await until(() => evaluate("document.readyState==='complete' && document.body.innerText.trim().length>20 && [...document.images].every(i=>i.complete) && document.fonts.ready.then(()=>true)"), `${t.id} ${k}`, 25000).catch((e) => console.log(e.message));
      await wait(900);
      const accent = await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--gold')");
      if (!overlay && accent?.trim() !== t.theme.colors.accent) {
        failed++;
        console.log(`${t.id} ${k}: the theme was not applied (${accent})`);
      }
      const scale = review ? 1 : Math.min(1, 640 / width);
      const { data } = await call("Page.captureScreenshot", { format: "webp", quality: 82, clip: { x: 0, y: 0, width, height, scale } });
      writeFileSync(t.file(k), Buffer.from(data, "base64"));
    }
    await call("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    console.log(`ok ${t.id}`);
  }
  await Promise.race([call("Browser.close"), wait(2000)]);
} finally {
  vite.kill();
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(chrome.pid), "/t", "/f"], { stdio: "ignore" });
  else chrome.kill();
}
process.exit(failed ? 1 : 0);
