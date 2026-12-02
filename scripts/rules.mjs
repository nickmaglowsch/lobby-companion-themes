// Rules that replace a human review: nobody reads a theme before it is in the store, so what a robot
// cannot judge (pictures, sentences inside the look) stays out. Sharing it by code still works.
// woff2 fonts are accepted (decision of the maintainer, 2026-12-02): the store's themes and the app's
// own use them for the titles; the app's validator already checks the format.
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
  return errors;
}
