"use strict";
const $ = id => document.getElementById(id);
const ICONS = {
  snack: "🍿", chocolate: "🍫", candy: "🍬", "snack-cakes": "🧁", chips: "🥔", cookies: "🍪", cereal: "🥣",
  drink: "🥤", carbonated: "🥤", "non-carbonated": "🧃", alcohol: "🍺", fruit: "🍑", cheese: "🧀", vegetables: "🥦", spice: "🌿",
  dessert: "🍮", "baked-goods": "🥐", pie: "🥧", "ice-cream": "🍦", pudding: "🍮",
  meal: "🍽️", vegetarian: "🧀", seafood: "🐟", egg: "🍳", "frozen-dinners": "🥟", pork: "🥓", beef: "🥩", chicken: "🍗", "lamb-goat": "🍖", duck: "🦆", turkey: "🦃",
  ingredient: "🛒", "canned-tuna": "🐟", sauce: "🥫", "hot-sauce": "🌶️", "deli-meat": "🥓", side: "🍟", restaurants: "🍴", "protein-powder": "💪",
};
const { compare } = new Intl.Collator("en", { numeric: true });
let D, on = new Set();

const NAMES = { "non-carbonated": "non-carbonated", "lamb-goat": "lamb & goat", chips: "chips, crackers & popcorn", pudding: "pudding, jello & yogurt" };
const label = t => NAMES[t] || t.replace(/-/g, " ");
const title = t => label(t)[0].toUpperCase() + label(t).slice(1);
const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ'’]/g, "")
  .replace(/(^|[^\p{L}\p{N}])(\p{L})&(?=\p{L})/gu, "$1$2_")  // "m&m" stays one word
  .replace(/[^\p{L}\p{N}_]+/gu, " ").trim();

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null));
  return e;
}

/* ---------- search: every word must occur literally (ignoring case, accents and punctuation) */
const search = (list, words, where) => list.filter(c => words.every(w => c[where].includes(w)));

/* ---------- drawing */
// Phones get only the lines that match the search, as text. Same condition as in style.css.
const PHONE = matchMedia("(max-width: 699px), (pointer: coarse) and (max-height: 500px)");
function picture(c) {
  if (!c.p) {
    const icon = [...c.g].reverse().find(t => ICONS[t]) || "meal";
    const tile = el("div", { className: "ph", ariaHidden: "true" }, ICONS[icon]);
    tile.style.setProperty("--h", [...icon].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7));
    return tile;
  }
  return el("img", { className: c.f ? "pic photo" : "pic", alt: "", loading: "lazy", decoding: "async", src: "img/" + c.p });
}
function changed() { draw(); scrollTo(0, 0); }
function chip(t, n, click) {
  const b = el("button", { className: "chip", ariaPressed: String(on.has(t)) }, title(t) + " ", el("span", {}, n));
  b.onclick = click;
  return b;
}
/* Filter: one category, any of its sub-categories, any labels */
const isCat = t => t in D.categories;
const category = () => [...on].find(isCat);
function toggleCat(t) {
  const was = on.has(t);
  on = new Set([...on].filter(x => D.labels.includes(x)));
  if (!was) on.add(t);
  changed();
}
function toggle(t) { on.has(t) ? on.delete(t) : on.add(t); changed(); }
function strip(id, chips) {
  const x = $(id).scrollLeft;
  $(id).replaceChildren(...chips);
  $(id).hidden = !chips.length;
  $(id).scrollLeft = x;
}
function drawChips() {
  const count = t => D.cards.filter(c => c.g.includes(t)).length;
  // A category with only diet foods (protein powder) is found under Diet instead
  const own = t => on.has(t) || D.cards.some(c => c.g.includes(t) && !c.g.includes("diet"));
  strip("cats", [...Object.keys(D.categories).filter(own).map(t => chip(t, count(t), () => toggleCat(t))),
    ...D.labels.filter(count).map(t => chip(t, count(t), () => toggle(t)))]);
  const cat = category();
  const here = D.cards.filter(c => c.g.includes(cat) && [...on].every(t => c.g.includes(t)));
  strip("subs", (D.categories[cat] || []).map(t => [t, here.filter(c => c.g.includes(t)).length])
    .filter(([t, n]) => n || on.has(t)).map(([t, n]) => chip(t, n, () => toggle(t))));
}

function grid(cards) {
  return el("div", { className: "cards" }, ...cards.map(c => {
    const b = el("button", { className: "card" }, picture(c), el("b", {}, c.n));
    b.onclick = () => detail(c);
    return b;
  }));
}
const heading = (tag, text, n) => el(tag, {}, text + " ", el("span", { className: "muted" }, n));
/* Collapsed headings are remembered on this device. A search or filter starts with everything open, so it hides no results. */
const FOLDED = "food-folded";
let folded = new Set();
try { folded = new Set(JSON.parse(localStorage.getItem(FOLDED)) || []); } catch (e) { /* no storage */ }
const filtered = () => on.size > 0 || norm($("q").value) !== "";
function keepFold(box, key) {
  box.open = filtered() || !folded.has(key);
  box.ontoggle = () => {
    if (filtered() || !box.isConnected) return;
    box.open ? folded.delete(key) : folded.add(key);
    try { localStorage.setItem(FOLDED, JSON.stringify([...folded])); } catch (e) { /* no storage */ }
  };
  const head = box.querySelector("summary");
  head.onclick = e => {
    if (!box.open || head.getBoundingClientRect().top - box.getBoundingClientRect().top < 2) return;
    e.preventDefault();  // folded while its heading is stuck: go to where the heading now is
    box.open = false;
    box.scrollIntoView();
  };
  return box;
}
const fold = (key, head, ...content) => keepFold(el("details", {}, el("summary", {}, head), ...content), key);
/* A big heading with smaller ones below it; a food is under each of its tags. Foods with none of the `subs` come last. */
function section(name, cards, subs) {
  const groups = subs.map(t => [title(t), cards.filter(c => c.g.includes(t))]);
  const other = cards.filter(c => !subs.some(t => c.g.includes(t)));
  if (other.length) groups.push([other.length < cards.length ? "Other" : "", other]);
  return fold(name, heading("h2", name, cards.length), ...groups.filter(([, list]) => list.length)
    .map(([t, list]) => t ? fold(name + "/" + t, heading("h3", t, list.length), grid(list)) : grid(list)));
}
function sections(cards) {
  const cats = Object.keys(D.categories), cat = category();
  const subs = cat ? D.categories[cat].filter(t => on.has(t)) : [];
  if (subs.length) return [section([cat, ...subs].map((t, i) => i ? label(t) : title(t)).join(" › "), cards, [])];
  // Without a filter, diet foods are only under Diet
  const listed = on.size ? cards : cards.filter(c => !c.g.includes("diet"));
  const out = (cat ? [cat] : cats).map(t => section(title(t), listed.filter(c => c.g.includes(t)), D.categories[t]));
  if (!on.size) for (const t of D.labels) out.push(section(title(t), cards.filter(c => c.g.includes(t)), cats));
  return out.filter(s => s.children.length > 1);
}
/* The line as written in favorites.txt; a restaurant's food with the restaurant in front */
function lineText(c) {
  if (!c.o) return c.n;
  if (!c.g.includes("restaurants")) return c.o;
  return norm(c.n).endsWith(norm(c.o)) ? c.n : `${c.n} – ${c.o}`;
}
function drawPhone(words) {
  const found = words.length ? search(D.cards, words, "line").map(lineText).sort(compare) : [];
  $("cards").replaceChildren(...found.map(text => el("p", { className: "line" }, text)));
  $("count").hidden = !words.length || found.length > 0;
  $("count").textContent = "No favorites match.";
  history.replaceState(null, "", "#" + (words.length ? new URLSearchParams({ q: $("q").value.trim() }) : ""));
}
function draw() {
  const words = norm($("q").value).split(" ").filter(Boolean);
  if (PHONE.matches) return drawPhone(words);
  const cards = search(D.cards.filter(c => [...on].every(t => c.g.includes(t))), words, "all");
  $("cards").replaceChildren(...sections(cards));
  drawChips();
  $("count").hidden = !filtered();
  $("count").replaceChildren(cards.length ? `${cards.length} favorite${cards.length === 1 ? "" : "s"}` : "No favorites match.");
  if (filtered()) {
    const b = el("button", { className: "chip" }, "Clear");
    b.style.marginLeft = ".6rem";
    b.onclick = () => { $("q").value = ""; on.clear(); changed(); };
    $("count").append(b);
  }
  const p = new URLSearchParams();
  if ($("q").value.trim()) p.set("q", $("q").value.trim());
  if (on.size) p.set("tags", [...on].join(","));
  history.replaceState(null, "", "#" + p);
}
function show(t) {
  $("detail").close();
  $("q").value = "";
  on = new Set([t]);
  changed();
}
function detail(c) {
  const box = el("div", { className: "in" }, el("h2", { id: "dname" }, c.n));
  if (c.h) box.append(el("div", { className: "muted" }, c.h));
  if (c.o) box.append(el("p", {}, c.o));
  box.append(el("div", { className: "chips" }, ...c.g.filter(t => isCat(t) || D.labels.includes(t)).map(t => {  // sub-categories only appear once their category is chosen
    const b = el("button", { className: "chip" }, title(t));
    b.onclick = () => show(t);
    return b;
  })));
  const close = el("button", {}, "Close");
  close.onclick = () => $("detail").close();
  box.append(close);
  $("detail").replaceChildren(picture(c), box);
  $("detail").showModal();
  close.focus();
}

async function start() {
  try {
    D = await (await fetch("data.json")).json();
  } catch (e) {
    $("count").textContent = "Couldn't load the list. Check your connection and reload.";
    return;
  }
  D.cards.sort((a, b) => compare(a.n, b.n));
  for (const c of D.cards) {
    c.line = norm([c.n, c.o].filter(Boolean).join(" "));
    c.all = norm([c.line, c.h, ...c.g.map(label)].filter(Boolean).join(" "));
  }
  const p = new URLSearchParams(location.hash.slice(1));
  $("q").value = PHONE.matches ? "" : p.get("q") || "";  // phones always open with an empty search
  const tags = (p.get("tags") || "").split(","), cat = tags.find(isCat);
  on = new Set(tags.filter(t => t === cat || D.labels.includes(t) || (cat && D.categories[cat].includes(t))));
  let wait;
  $("q").oninput = () => { clearTimeout(wait); wait = setTimeout(changed, 120); };
  $("q").onkeydown = e => { if (e.key === "Enter") $("q").blur(); };  // hides the phone keyboard
  $("detail").onclick = e => { if (e.target === $("detail")) $("detail").close(); };
  PHONE.onchange = draw;
  // Leaving the app on a phone clears the search, so it's empty on return
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || !PHONE.matches) return;
    clearTimeout(wait);
    $("q").value = "";
    changed();
  });
  draw();
}
start();
if (PHONE.matches && "caches" in window) caches.delete("photos").catch(() => {});  // saved by earlier versions of the page
if ("serviceWorker" in navigator) {
  // The page opens from the saved copy; once a newer one is saved, show it. Not while typing or reading
  // results: then when you come back to the page.
  const hadOne = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadOne) return;
    if (document.hidden || (!filtered() && document.activeElement !== $("q"))) return location.reload();
    document.addEventListener("visibilitychange", () => location.reload(), { once: true });
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => {
    document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
