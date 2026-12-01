// Gallery of the catalog. Names and descriptions come from other people: only ever set as text.
const grid = document.getElementById("grid");
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

function card(t) {
  const pic = el("div", { className: "pic" });
  const art = el("article", {}, pic);
  if (t.image) {
    const url = (k) => t.image.replace(/home\.webp$/, `${k}.webp`);
    const img = el("img", { src: url("home"), alt: `${t.name}: home`, loading: "lazy" });
    pic.append(img);
    const bar = el("div", { className: "thumbs" });
    for (const [k, label] of [["home", "Home"], ["tiers", "Tier list"], ["match", "Post-game"]]) {
      const b = el("button", { type: "button", textContent: label });
      b.setAttribute("aria-pressed", String(k === "home"));
      b.onclick = () => {
        img.src = url(k);
        img.alt = `${t.name}: ${label}`;
        for (const x of bar.children) x.setAttribute("aria-pressed", String(x === b));
      };
      bar.append(b);
    }
    art.append(bar);
  }
  const txt = el("div", { className: "txt" }, el("h2", { textContent: t.name }), el("small", { textContent: [`by ${t.author}`, t.updated, t.css ? "CSS" : ""].filter(Boolean).join(" · ") }), el("p", { textContent: t.description }));
  txt.append(el("a", { href: t.file, textContent: "JSON", download: `${t.id}.json` }));
  art.append(txt);
  return art;
}

fetch("index.json").then((r) => r.json()).then(({ themes }) => {
  const draw = (q) => grid.replaceChildren(...themes.filter((t) => `${t.name} ${t.author} ${t.description}`.toLowerCase().includes(q)).map(card));
  themes.sort((a, b) => b.added.localeCompare(a.added) || a.name.localeCompare(b.name));
  document.getElementById("q").oninput = (e) => draw(e.target.value.trim().toLowerCase());
  draw("");
}).catch(() => (grid.textContent = "Could not load the themes."));
