/*
  Story of Dhaka: pages built from the book facts (story, timeline, legends, sources)
  and the "From the books" section in each site panel.
  Data comes from stories.js (made by processing/build_stories.py).
*/

const KIND_LABEL = { fact: "History", timeline: "History", legend: "Legend", arch: "Architecture" };
const PAGES = {
  story: "Story of Dhaka",
  timeline: "Timeline",
  legends: "People",
  sources: "Sources",
};
const siteById = new Map(sites.map((s, i) => [s.id, i]));

function bnNum(n) {
  return String(n).replace(/\d/g, (d) => "0123456789"[d]);
}
function cite(src) {
  const b = BOOKS[src[0]];
  return `${b.title}, p. ${src[1] ? bnNum(src[1]) : "?"}`;
}
function eraOfYear(y) {
  if (y < 1608) return ERA_STYLE[0];
  if (y < 1765) return ERA_STYLE[1];
  if (y < 1947) return ERA_STYLE[2];
  if (y < 1971) return ERA_STYLE[3];
  return ERA_STYLE[4];
}
function siteChip(id) {
  const i = siteById.get(id);
  if (i === undefined) return "";
  const s = sites[i];
  return `<a class="site-chip" href="#${s.order}" style="--c:${ERA_COLORS[s.era] || "#8a8178"}">
    <span class="sc-no">${bnNum(s.order)}</span>${s.name}</a>`;
}
function factHtml(it, withSite) {
  const year = it.y ? `<span class="bf-year">${bnNum(it.y)}</span>` : "";
  const site = withSite && it.site ? siteChip(it.site) : "";
  return `<li class="bf bf-${it.k}">
      <div class="bf-head"><span class="bf-kind">${KIND_LABEL[it.k] || "Fact"}</span>${year}</div>
      <p>${it.t}</p>
      <div class="bf-foot">${site}<cite>${cite(it.s)}</cite></div>
    </li>`;
}

// ---- "From the books" in the site panel ----
const BOOK_PREVIEW = 3;
function bookHtml(site) {
  const items = SITE_BOOK[String(site.id)];
  if (!items || !items.length) {
    return `<section class="book-facts empty"><h3>From the books</h3>
      <p class="bf-none">The four books have no separate account of this site. For the history of the whole city, see <a href="#story">Story of Dhaka</a>.</p></section>`;
  }
  const more = items.length > BOOK_PREVIEW;
  return `<section class="book-facts">
      <h3>From the books <span class="bf-count">${bnNum(items.length)} facts</span></h3>
      <ul class="bf-list${more ? " collapsed" : ""}">${items.map((it) => factHtml(it, false)).join("")}</ul>
      ${more ? `<button class="bf-more" type="button" data-more="Show ${bnNum(items.length - BOOK_PREVIEW)} more facts">Show ${bnNum(items.length - BOOK_PREVIEW)} more facts</button>` : ""}
    </section>`;
}
panelContent.addEventListener("click", (e) => {
  const btn = e.target.closest(".bf-more");
  if (!btn) return;
  const collapsed = btn.previousElementSibling.classList.toggle("collapsed");
  btn.textContent = collapsed ? btn.dataset.more : "Show fewer";
});

// ---- reading pages ----
const reader = document.getElementById("reader");
const readerBody = document.getElementById("reader-body");
const navLinks = [...document.querySelectorAll(".topnav a")];

function storyPage() {
  const toc = CHAPTERS.map((c, n) => `<a href="#story-${c.id}"><span>${bnNum(n + 1)}</span>${c.title}</a>`).join("");
  const chapters = CHAPTERS.map((c, n) => `
    <article class="chapter" id="ch-${c.id}">
      <div class="ch-no">Chapter ${bnNum(n + 1)}</div>
      <h2>${c.title}</h2>
      <p class="ch-intro">${c.intro}</p>
      <ul class="bf-list">${c.items.map((it) => factHtml(it, false)).join("")}</ul>
      ${c.sites.length ? `<div class="ch-sites"><h4>Sites from this chapter on the map</h4>${c.sites.map(siteChip).join("")}</div>` : ""}
    </article>`).join("");
  return `<header class="page-head">
      <div class="kicker">From four books</div>
      <h1>Story of Dhaka</h1>
      <p>The history of Dhaka in eight chapters, based on the books of Ahmad Hasan Dani, Muntassir Mamoon and Nazir Hossain. Each chapter ends with its sites on the map: click one to go there.</p>
      <nav class="toc">${toc}</nav>
    </header>${chapters}`;
}

let timelineEra = "all";
let timelineView = "bar";   // "bar": one event at a time along the bar; "list": the full list
let tlIndex = 0;
let tlTimer = null;
const tlEraName = (y) => eraOfYear(y)[0].replace(/\s*\(.*\)/, "");

function timelineList() {
  const eras = ERA_STYLE.slice(0, 5);
  const chips = [`<button data-era="all" class="${timelineEra === "all" ? "on" : ""}">All</button>`]
    .concat(eras.map(([name, color]) => `<button data-era="${name}" style="--c:${color}" class="${timelineEra === name ? "on" : ""}">${name.replace(/\s*\(.*\)/, "")}</button>`))
    .join("");
  const rows = TIMELINE.filter((it) => timelineEra === "all" || eraOfYear(it.y)[0] === timelineEra)
    .map((it) => {
      const [, color] = eraOfYear(it.y);
      return `<li style="--c:${color}">
        <div class="tl-year">${bnNum(it.y)}</div>
        <div class="tl-card"><p>${it.t}</p><div class="bf-foot">${it.site ? siteChip(it.site) : ""}<cite>${cite(it.s)}</cite></div></div>
      </li>`;
    }).join("");
  return `<div class="era-chips">${chips}</div><ol class="timeline">${rows}</ol>`;
}

// time bar: one dot per event in its era colour; click a dot, drag, or use the arrow keys or buttons to move between events
function timelineBar() {
  const N = TIMELINE.length;
  const bands = [];
  TIMELINE.forEach((it, i) => {
    const [name, color] = eraOfYear(it.y);
    const last = bands[bands.length - 1];
    if (last && last.name === name) last.n++;
    else bands.push({ name, color, n: 1, first: i, y: it.y });
  });
  const bandHtml = bands.map((b) => `<div class="tlx-band" style="flex:${b.n};--c:${b.color}" title="${b.name}">
      ${b.n >= 4 ? `<span>${b.name.replace(/\s*\(.*\)/, "")}</span>` : ""}</div>`).join("");
  const dots = TIMELINE.map((it, i) => `<button class="tlx-dot" data-tl="${i}" style="left:${((i + 0.5) / N) * 100}%;--c:${eraOfYear(it.y)[1]}" aria-label="${bnNum(it.y)}"></button>`).join("");
  const ticks = bands.map((b) => `<span style="left:${((b.first + 0.5) / N) * 100}%">${bnNum(b.y)}</span>`).join("");
  const jumps = bands.map((b) => `<button data-tl="${b.first}" style="--c:${b.color}">${b.name.replace(/\s*\(.*\)/, "")}</button>`).join("");
  return `<div class="era-chips tlx-jumps">${jumps}</div>
    <div class="tlx-track" id="tlx-track">
      <div class="tlx-bands">${bandHtml}</div>
      <div class="tlx-dots">${dots}<div class="tlx-thumb" id="tlx-thumb"></div></div>
      <div class="tlx-ticks">${ticks}</div>
    </div>
    <div class="tlx-stage">
      <button class="tlx-step" data-step="-1" id="tlx-prev" aria-label="Previous event">‹</button>
      <article class="tlx-card" id="tlx-card"></article>
      <button class="tlx-step" data-step="1" id="tlx-next" aria-label="Next event">›</button>
    </div>
    <div class="tlx-ctrl">
      <button id="tlx-play" data-play>▶ Play</button>
      <span class="tlx-hint">Use ← →, click a dot or drag along the bar</span>
    </div>`;
}

function tlCardHtml(i) {
  const it = TIMELINE[i];
  const [, color] = eraOfYear(it.y);
  const byKey = tlPeopleByKey();
  const people = ((typeof EVENT_PEOPLE !== "undefined" && EVENT_PEOPLE[i]) || []).map((k) => byKey.get(k)).filter(Boolean);
  const faces = people.map((p) => p.img
    ? `<a class="tlx-face" href="#legends-p_${p.key}"><img src="${p.img.src}" alt="${p.name}"><span>${p.name}</span></a>`
    : `<a class="tlx-name" href="#legends-p_${p.key}">${p.name}</a>`).join("");
  return `<div class="tlx-when" style="--c:${color}">
      <span class="tlx-year">${bnNum(it.y)}</span>
      <span class="tlx-era">${tlEraName(it.y)}</span>
      <span class="tlx-pos">${bnNum(i + 1)} / ${bnNum(TIMELINE.length)}</span>
    </div>
    <div class="tlx-main${people.some((p) => p.img) ? " has-faces" : ""}">
      <p class="tlx-text">${it.t}</p>
      ${faces ? `<div class="tlx-people">${faces}</div>` : ""}
    </div>
    <div class="bf-foot">${it.site ? siteChip(it.site) : ""}<cite>${cite(it.s)}</cite></div>`;
}

let tlPeopleMap = null;
function tlPeopleByKey() {
  if (!tlPeopleMap) tlPeopleMap = new Map(typeof PEOPLE_GROUPS === "undefined" ? [] : PEOPLE_GROUPS.flatMap((g) => g.people).map((p) => [p.key, p]));
  return tlPeopleMap;
}

function tlShow(i, dir) {
  const N = TIMELINE.length;
  tlIndex = Math.max(0, Math.min(N - 1, i));
  const card = document.getElementById("tlx-card");
  if (!card) return;
  card.innerHTML = tlCardHtml(tlIndex);
  card.style.setProperty("--c", eraOfYear(TIMELINE[tlIndex].y)[1]);
  if (!REDUCED_MOTION && dir) {
    card.classList.remove("in-l", "in-r");
    void card.offsetWidth;
    card.classList.add(dir > 0 ? "in-r" : "in-l");
  }
  const thumb = document.getElementById("tlx-thumb");
  thumb.style.left = `${((tlIndex + 0.5) / N) * 100}%`;
  thumb.style.setProperty("--c", eraOfYear(TIMELINE[tlIndex].y)[1]);
  readerBody.querySelectorAll(".tlx-dot").forEach((d, k) => d.classList.toggle("on", k === tlIndex));
  const era = eraOfYear(TIMELINE[tlIndex].y)[0];
  readerBody.querySelectorAll(".tlx-jumps button").forEach((b) => b.classList.toggle("on", eraOfYear(TIMELINE[+b.dataset.tl].y)[0] === era));
  const prev = document.getElementById("tlx-prev"), next = document.getElementById("tlx-next");
  prev.disabled = tlIndex === 0;
  next.disabled = tlIndex === N - 1;
  prev.dataset.y = tlIndex > 0 ? bnNum(TIMELINE[tlIndex - 1].y) : "";
  next.dataset.y = tlIndex < N - 1 ? bnNum(TIMELINE[tlIndex + 1].y) : "";
}

function tlStop() {
  if (tlTimer) clearInterval(tlTimer);
  tlTimer = null;
  const b = document.getElementById("tlx-play");
  if (b) { b.textContent = "▶ Play"; b.classList.remove("on"); }
}
function tlPlay() {
  if (tlTimer) return tlStop();
  if (tlIndex >= TIMELINE.length - 1) tlShow(0, 1);
  const b = document.getElementById("tlx-play");
  b.textContent = "❚❚ Pause";
  b.classList.add("on");
  tlTimer = setInterval(() => {
    if (currentPage !== "timeline" || !document.getElementById("tlx-card")) return tlStop();
    if (tlIndex >= TIMELINE.length - 1) return tlStop();
    tlShow(tlIndex + 1, 1);
  }, 6500);
}

function timelinePage() {
  tlStop();
  const toggle = timelineView === "bar"
    ? `<button class="tlx-view" data-view="list">☰ Show all events as a list</button>`
    : `<button class="tlx-view" data-view="bar">◉ One event at a time</button>`;
  return `<header class="page-head">
      <div class="kicker">Year by year</div>
      <h1>Timeline</h1>
      <p>From a seventh-century gold coin to Dhaka University; each event is coloured to match the era colours on the map.</p>
      ${toggle}
    </header>
    ${timelineView === "bar" ? timelineBar() : timelineList()}`;
}

function tlAfterRender() {
  if (currentPage !== "timeline" || timelineView !== "bar" || !document.getElementById("tlx-card")) return;
  tlShow(tlIndex, 0);
  const track = document.getElementById("tlx-track");
  const at = (e) => {
    const r = track.getBoundingClientRect();
    return Math.floor(((e.clientX - r.left) / r.width) * TIMELINE.length);
  };
  let dragging = false;
  track.addEventListener("pointerdown", (e) => {
    dragging = true;
    track.setPointerCapture(e.pointerId);
    tlStop();
    const i = at(e);
    if (i !== tlIndex) tlShow(i, i > tlIndex ? 1 : -1);
  });
  track.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const i = Math.max(0, Math.min(TIMELINE.length - 1, at(e)));
    if (i !== tlIndex) tlShow(i, 0);
  });
  const end = () => { dragging = false; };
  track.addEventListener("pointerup", end);
  track.addEventListener("pointercancel", end);
}

document.addEventListener("keydown", (e) => {
  if (currentPage !== "timeline" || timelineView !== "bar" || !document.getElementById("tlx-card")) return;
  if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    tlStop();
    const d = e.key === "ArrowRight" ? 1 : -1;
    tlShow(tlIndex + d, d);
  }
});

// ---- people of Dhaka: everyone in the timeline and legends, by era ----
function personCard(p) {
  const pic = p.img
    ? `<figure class="pp-pic"><img src="${p.img.src}" alt="${p.name}" loading="lazy">
        <figcaption>${p.img.cap} · <a href="${p.img.page}" target="_blank" rel="noopener">${p.img.by}</a>, ${p.img.lic}</figcaption></figure>`
    : "";
  const chips = (p.sites || []).map((id) => siteChip(id)).join("");
  return `<article class="person${p.img ? "" : " no-pic"}" id="ch-p_${p.key}">
      ${pic}
      <div class="pp-body">
        <h3>${p.name}</h3>
        <div class="pp-life">${p.life}${p.role ? ` · ${p.role}` : ""}</div>
        <p>${p.bio}</p>
        ${chips ? `<div class="pp-site">${chips}</div>` : ""}
      </div>
    </article>`;
}

function legendsPage() {
  if (typeof PEOPLE_GROUPS === "undefined") return "";
  const total = PEOPLE_GROUPS.reduce((n, g) => n + g.people.length, 0);
  const nav = PEOPLE_GROUPS.map((g) =>
    `<button class="pp-jump" onclick="document.getElementById('pg-${g.key}').scrollIntoView({behavior:'smooth'})">${g.title} <span>${bnNum(g.people.length)}</span></button>`).join("");
  const groups = PEOPLE_GROUPS.map((g) => `
    <section class="people-sec" id="pg-${g.key}">
      <h2>${g.title} <small>${g.sub}</small></h2>
      <div class="people-grid">${g.people.map(personCard).join("")}</div>
    </section>`).join("");
  return `<header class="page-head">
      <div class="kicker">The people in Dhaka's story</div>
      <h1>People of Dhaka</h1>
      <p>Everyone named in the timeline and the legends: sultans, governors, saints, nawabs, merchants, travellers and ordinary people, ${bnNum(total)} in all. The short bios are based on the books and accepted history; a picture is shown only where a real picture of the person exists.</p>
      <div class="pp-nav">${nav}</div>
    </header>${groups}`;
}

function sourcesPage() {
  const books = Object.entries(BOOKS).map(([k, b]) => {
    const n = Object.values(SITE_BOOK).flat().concat(CHAPTERS.flatMap((c) => c.items)).filter((it) => it.s[0] === k).length;
    return `<li><strong>${b.title}</strong> — ${b.author}${b.note ? `<br><span class="src-note">${b.note}</span>` : ""}<span class="src-n">${bnNum(n)} facts</span></li>`;
  }).join("");
  const credits = typeof PHOTO_CREDITS !== "undefined" && PHOTO_CREDITS.length
    ? `<h2>Photo credits</h2><p>All photos are from Wikimedia Commons, under free licences.</p><ul class="credits">${PHOTO_CREDITS.map((c) =>
      `<li>${c.site ? siteChip(c.site) : ""} <a href="${c.page}" target="_blank" rel="noopener">${c.file.replace(/^File:/, "")}</a> — ${c.artist || "Unknown"}, ${c.license}</li>`).join("")}</ul>`
    : "";
  const peoplePics = typeof PEOPLE_GROUPS !== "undefined" ? PEOPLE_GROUPS.flatMap((g) => g.people).filter((p) => p.img) : [];
  const peopleCredits = peoplePics.length
    ? `<h2>Pictures of people</h2><ul class="credits">${peoplePics.map((p) =>
      `<li><strong>${p.name}</strong> (${p.img.cap}) — <a href="${p.img.page}" target="_blank" rel="noopener">${p.img.by}</a>, ${p.img.lic}</li>`).join("")}</ul>`
    : "";
  return `<header class="page-head">
      <div class="kicker">Where we learned it</div>
      <h1>Sources</h1>
    </header>
    <section class="sources">
      <div class="use-notice">
        <strong>For education only.</strong> This website is a non-commercial, educational project. It is not sold and earns no money.
        If you own a photo, text or other media used here and have any concern about it, please email
        <a href="mailto:rhhimal37@gmail.com">rhhimal37@gmail.com</a> and we will remove it.
      </div>
      <h2>Books</h2>
      <ul class="books">${books}</ul>
      <p>The text on this website is summarised from the books above (all in Bangla) and translated into English. No passage is copied; each fact gives the book and printed page so that readers can find the details in the original. Page numbers follow the editions used.</p>
      <p>The full story is in the books, with thanks to their authors.</p>
      <h2>About the map, analysis and data</h2>
      <ul class="about-notes">
        <li><strong>Book facts:</strong> Summarised from the books (originally in Bangla); each gives its book and page.</li>
        <li><strong>City growth:</strong> Heritage sites use this map's own points; the other places (such as the Pagla bridge, Narinda bridge and the University of Dhaka) were found on OpenStreetMap, a few as the approximate centre of a neighbourhood. The river line and the walk from one building to the next follow today's OpenStreetMap streets; the walking routes were worked out with the FOSSGIS OSRM router. These are today's streets, not the exact Mughal-era paths. Where the walk would have to cross a river or the whole city, no route is drawn. Heritage whose date is known only to the century sits at the middle of that century, marked “approx.”.</li>
        <li><strong>Nearby analysis:</strong> DAP physical feature survey (private data): buildings, roads, bridges, footpaths, water bodies, fire stations and other facilities, in a 1 km circle around each site. Only summaries are shown; no single building's data is published. Sub-indices and the overall index run 0–100, relative across the 80 sites; higher means more risk. The 20 ft engine road, 100 m hose reach and 200 m water distance are assumptions of this analysis.</li>
        <li><strong>3D view:</strong> Only 50 m cell averages are shown, and only within 1 km of the sites. Cells with fewer than 5 buildings are left out. No single building's shape or data is here. Calculated from the building survey; basemap © OpenStreetMap.</li>
      </ul>
      ${credits}
      ${peopleCredits}
    </section>`;
}

const RENDER = { story: storyPage, timeline: timelinePage, legends: legendsPage, sources: sourcesPage };
let currentPage = null;

function showPage(name, anchor) {
  if (name && name !== "three" && !RENDER[name]) return;   // the page's file has not loaded yet (e.g. growth-ui.js)
  currentPage = name;
  navLinks.forEach((a) => a.classList.toggle("on", a.dataset.page === (name || "map")));
  document.body.classList.toggle("reading", !!name);
  if (name !== "three" && window.hide3D) window.hide3D();
  if (!name) {
    reader.classList.add("hidden");
    return;
  }
  if (name === "three") {
    reader.classList.add("hidden");
    window.show3D();
    return;
  }
  readerBody.classList.toggle("wide", name === "growth");
  readerBody.innerHTML = RENDER[name]();
  reader.classList.remove("hidden");
  if (name === "timeline") tlAfterRender();
  if (name === "growth" && window.growthAfterRender) growthAfterRender();
  const target = anchor && document.getElementById(anchor);
  if (target) target.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "start" });
  else reader.scrollTop = 0;
}

function pageFromHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  const m = h.match(/^(story|timeline|legends|growth|sources|three)(?:-(\w+))?$/);
  return m ? { name: m[1], anchor: m[2] ? `ch-${m[2]}` : null } : null;
}

window.addEventListener("hashchange", () => {
  const p = pageFromHash();
  if (p) showPage(p.name, p.anchor);
  else if (location.hash === "#map" || location.hash === "") showPage(null);
});

// opening a site closes the reading page and returns to the map
const openSiteOnMap = openSite;
openSite = function (idx) {
  if (currentPage) showPage(null);
  openSiteOnMap(idx);
  setTimeout(() => map.invalidateSize(), 50);
};

readerBody.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-era]");
  if (chip) {
    timelineEra = chip.dataset.era;
    readerBody.innerHTML = timelinePage();
    return;
  }
  const view = e.target.closest("[data-view]");
  if (view) {
    timelineView = view.dataset.view;
    readerBody.innerHTML = timelinePage();
    tlAfterRender();
    return;
  }
  const step = e.target.closest("[data-step]");
  if (step) {
    tlStop();
    const d = +step.dataset.step;
    tlShow(tlIndex + d, d);
    return;
  }
  const jump = e.target.closest(".tlx-jumps [data-tl]");
  if (jump) {
    tlStop();
    const i = +jump.dataset.tl;
    tlShow(i, i > tlIndex ? 1 : -1);
    return;
  }
  if (e.target.closest("[data-play]")) tlPlay();
});

document.getElementById("nav-map").addEventListener("click", (e) => {
  e.preventDefault();
  showPage(null);
  if (currentIndex !== null) history.replaceState(null, "", `#${sites[currentIndex].order}`);
  else history.replaceState(null, "", "#map");
});

const startPage = pageFromHash();
if (startPage) showPage(startPage.name, startPage.anchor);
if (currentIndex !== null) renderPanel(sites[currentIndex]); // add the book section to the first panel
