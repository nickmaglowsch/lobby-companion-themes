// Rules that replace a human review: nobody reads a theme before it is in the store, so what a robot
// cannot judge (pictures, sentences inside the look) stays out. Sharing it by code still works.
// woff2 fonts are accepted (decision of the maintainer, 2026-12-02): the store's themes and the app's
// own use them for the titles; the app's validator already checks the format.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const S = await import(pathToFileURL(join(resolve(process.env.APP || join(ROOT, "app")), "src/lib/theme/schema.ts")).href);

const LINK = /https?:|www\.|discord|\b[a-z0-9-]{2,}\.(?:com|net|org|gg|io|br|me|ly|xyz|app|dev|tv|link|ru|co|to|cc|gl|info|shop|site|online|club|top|live)\b/i;
/** Letters a theme may write by itself in CSS strings (font names, arrows, small marks). */
const MAX_CSS_LETTERS = 60;
/** Letters of all the overlay widgets together. */
const MAX_WIDGET_LETTERS = 80;

const letters = (s) => [...s].filter((c) => /\p{L}/u.test(c)).length;

/** Text of the quoted strings of a style sheet, without the ones of attribute selectors. The validator
 *  already refused backslashes and unbalanced quotes, so reading it in order is enough. */
function cssStrings(css) {
  let out = "";
  let depth = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 1;
    } else if (c === "[") depth++;
    else if (c === "]") depth = Math.max(0, depth - 1);
    // A bracket never crosses a rule: one left open does not hide what comes next.
    else if (c === "{" || c === "}" || c === ";") depth = 0;
    else if (c === "\"" || c === "'") {
      const end = css.indexOf(c, i + 1);
      const text = css.slice(i + 1, end < 0 ? css.length : end);
      if (!depth || text.length > 40) out += ` ${text}`;
      i = end < 0 ? css.length : end;
    }
  }
  return out;
}

/** A style sheet without comments and with every string emptied (`""`): what is left is what the
 *  browser reads as properties and selectors. */
function bareCss(css) {
  let out = "";
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 1;
      out += " ";
    } else if (c === "\"" || c === "'") {
      const end = css.indexOf(c, i + 1);
      i = end < 0 ? css.length : end;
      out += "\"\"";
    } else out += c;
  }
  return out;
}

// ----- Values that become CSS variables (the line `:root{…}` of the app) -----

/** A font stack: families separated by commas, each a name (letters, digits, spaces, "_" and "-") or a
 *  name in double or single quotes with no quote inside. */
const FAMILY = /^(?:"[^"']+"|'[^"']+'|[\p{L}\p{N}_-][\p{L}\p{N} _-]*)$/u;
export const fontStackOk = (v) => typeof v === "string" && v.split(",").every((f) => FAMILY.test(f.trim()));

/** Why a value cannot stand alone as a CSS variable (null = it can): every quote closed, and ";", "{"
 *  and "}" only inside quotes. */
export function varValueProblem(v) {
  if (typeof v !== "string") return null;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (c === "\"" || c === "'") {
      const end = v.indexOf(c, i + 1);
      if (end < 0) return "has a quote that is not closed";
      i = end;
    } else if (c === ";" || c === "{" || c === "}") return `has "${c}" outside quotes`;
  }
  return null;
}

/** Every group of values of a theme with the fields that describe it: [path, fields, values]. */
function sections(t) {
  return [
    ...Object.entries(S.SPEC).map(([k, spec]) => [k, spec, t[k]]),
    ["overlay.style", S.OVERLAY_STYLE, t.overlay.style],
    ...Object.entries(S.WIDGETS ?? {}).map(([k, spec]) => [`overlay.widgets.${k}`, spec, t.overlay.widgets?.[k]]),
    ...t.overlay.custom.map((c) => [`overlay.custom.${c.id}.style`, S.CUSTOM_LOOK ?? {}, c.style]),
  ].filter(([, , values]) => values && typeof values === "object");
}

// ----- The parts of the app that themes cannot change (`data-lc-safe`: window buttons, confirmations,
// credits). Their selectors are out of reach, but inherited properties and variables are not. -----

/** Inherited properties that would reach them from an ancestor. Compared without vendor prefix. */
const RESERVED_PROPS = ["visibility", "content-visibility", "text-fill-color", "pointer-events", "text-indent"];
/** Variables they read (WindowControls, the overlay's credits). */
const RESERVED_VARS = ["--caption-h", "--caption-w", "--rail", "--text", "--muted", "--k", "--o-text", "--o-muted"];
/** Colors they are drawn with: never (almost) see-through. Empty = inherits another one. */
const SOLID = ["colors.text", "colors.muted", "overlay.style.text", "overlay.style.muted"];
const MIN_ALPHA = 0.6;

/** Opacity of a color the validator accepted (1 when it has none), or NaN when it cannot be read. */
export function alphaOf(c) {
  const s = c.trim().toLowerCase();
  if (s === "transparent") return 0;
  const hex = /^#([0-9a-f]+)$/.exec(s)?.[1];
  if (hex) return hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1;
  const args = /\(([^)]*)\)$/.exec(s)?.[1];
  if (args === undefined) return NaN;
  const a = args.includes("/") ? args.split("/")[1].trim() : args.split(",")[3]?.trim();
  if (a === undefined) return 1;
  if (!/^(?:\d+\.?\d*|\.\d+)%?$/.test(a)) return NaN;
  return a.endsWith("%") ? parseFloat(a) / 100 : parseFloat(a);
}

/** Problems of the values and the own CSS of a theme that could reach the protected parts. */
export function safeErrors(t) {
  const errors = [];
  for (const [path, spec, values] of sections(t)) {
    for (const [k, f] of Object.entries(spec)) {
      const v = values[k];
      if (f.kind === "font" && v !== undefined && !fontStackOk(v)) {
        errors.push(`"${path}.${k}" is not a well-formed font stack: font names separated by commas, each one plain or in quotes with no quote inside`);
        continue;
      }
      const p = varValueProblem(v);
      if (p) errors.push(`"${path}.${k}" ${p}`);
      if (SOLID.includes(`${path}.${k}`) && typeof v === "string" && v.trim() && !(alphaOf(v) >= MIN_ALPHA)) {
        errors.push(`"${path}.${k}" must be at least ${MIN_ALPHA * 100}% opaque`);
      }
    }
  }
  for (const k of ["css", "overlayCss"]) {
    const bare = bareCss(t[k] ?? "");
    for (const m of bare.matchAll(/(?:^|[{};(\s])(-?[a-z][\w-]*)\s*:/gi)) {
      const prop = m[1].toLowerCase();
      if (RESERVED_PROPS.includes(prop.replace(/^-[a-z]+-/, ""))) errors.push(`"${k}" may not set ${prop}: it would reach the parts of the app that themes cannot change`);
    }
    for (const m of bare.matchAll(/(?:^|[{};(\s])(--[\w-]+)\s*:/g)) {
      if (RESERVED_VARS.includes(m[1])) errors.push(`"${k}" may not set ${m[1]}: the parts of the app that themes cannot change use it (set the theme's fields instead)`);
    }
  }
  return [...new Set(errors)];
}

function nodeTexts(n) {
  return [...(n.text ? [n.text] : []), ...(n.children ?? []).flatMap(nodeTexts)];
}

/** Problems of a theme that passed the app's validator. */
export function autoErrors(t) {
  const errors = [];
  for (const k of ["name", "author", "description"]) if (LINK.test(t[k]) || t[k].includes("@")) errors.push(`"${k}" may not have links, sites or contacts`);
  for (const [k, a] of Object.entries(t.assets)) {
    if (a.startsWith("data:font/woff2;base64,")) continue;
    if (!a.startsWith("<svg")) errors.push(`asset "${k}": only SVG drawings and woff2 fonts are accepted in the store (no pictures)`);
    else {
      if (/<\s*(?:[\w-]+:)?(?:text|tspan|textpath|title|desc|animate\w*|set)\b/i.test(a)) errors.push(`asset "${k}": the SVG may not have text or animation`);
      // Entities can spell a tag or a text; a drawing does not need them. `data:` would embed a picture.
      if (/&|<!|\bdata:/i.test(a)) errors.push(`asset "${k}": the SVG may not have entities, comments or embedded files`);
      if (/\bcontent\s*:/i.test(a)) errors.push(`asset "${k}": the SVG may not have CSS content`);
    }
  }
  for (const k of ["css", "overlayCss"]) {
    if (/https?:|www\./i.test(t[k])) errors.push(`"${k}" may not have links`);
    if (letters(cssStrings(t[k])) > MAX_CSS_LETTERS) errors.push(`"${k}" writes too much text on the screen`);
  }
  let written = 0;
  for (const c of t.overlay.custom) {
    // What is in braces is the app's own data.
    const own = nodeTexts(c.node).join(" ").replace(/\{[\w.]+\}/g, " ");
    if (LINK.test(own) || own.includes("@")) errors.push(`widget "${c.id}" may not have links, sites or contacts`);
    written += letters(own);
  }
  if (written > MAX_WIDGET_LETTERS) errors.push("the overlay widgets write too much text");
  errors.push(...safeErrors(t));
  return errors;
}
