/*
  Story of Dhaka: pages built from the book facts (story, timeline, legends, sources)
  and the "From the books" section in each site panel.
  Data comes from stories.js (made by processing/build_stories.py).
*/

const KIND_LABEL = { fact: "History", timeline: "History", legend: "Legend", arch: "Architecture" };
const PAGES = {
  story: "Story of Dhaka",
  timeline: "Timeline",
  legends: "Legends",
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
      <p class="bf-none">The four books we read have no separate account of this site. For the history of the whole city, see <a href="#story">Story of Dhaka</a>.</p></section>`;
  }
  const more = items.length > BOOK_PREVIEW;
  return `<section class="book-facts">
      <h3>From the books <span class="bf-count">${bnNum(items.length)} facts</span></h3>
      <ul class="bf-list${more ? " collapsed" : ""}">${items.map((it) => factHtml(it, false)).join("")}</ul>
      ${more ? `<button class="bf-more" type="button" data-more="Show ${bnNum(items.length - BOOK_PREVIEW)} more facts">Show ${bnNum(items.length - BOOK_PREVIEW)} more facts</button>` : ""}
      <p class="bf-note">These facts are written in our own words from reading the books (originally in Bangla); each gives its book and page.</p>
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
      <p>A capital for four centuries, the city of muslin, a meeting place of many peoples. We have told the city's story in our own words from the books of Ahmad Hasan Dani, Muntassir Mamoon and Nazir Hossain. Each chapter ends with its sites on the map: click one to go there.</p>
      <nav class="toc">${toc}</nav>
    </header>${chapters}`;
}

let timelineEra = "all";
function timelinePage() {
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
  return `<header class="page-head">
      <div class="kicker">Year by year</div>
      <h1>Timeline</h1>
      <p>From a seventh-century gold coin to Dhaka University; each event is coloured to match the era colours on the map.</p>
      <div class="era-chips">${chips}</div>
    </header>
    <ol class="timeline">${rows}</ol>`;
}

function legendsPage() {
  const cards = LEGENDS.map((it) => `
    <article class="legend-card">
      <h3>${it.title}</h3>
      <p>${it.t}</p>
      <div class="bf-foot">${it.site ? siteChip(it.site) : ""}<cite>${cite(it.s)}</cite></div>
    </article>`).join("");
  return `<header class="page-head">
      <div class="kicker">Told by the people</div>
      <h1>Legends</h1>
      <p>Dhaka's stone and brick are wrapped in stories: a hall seen in a dream, a weeping princess, a city measured by the sound of drums. They are not history, but they are the history of the city's imagination; what historians said about each is given alongside.</p>
    </header>
    <div class="legend-grid">${cards}</div>`;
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
  return `<header class="page-head">
      <div class="kicker">Where we learned it</div>
      <h1>Sources</h1>
    </header>
    <section class="sources">
      <h2>Books</h2>
      <ul class="books">${books}</ul>
      <p>Everything on this website is written in our own words from facts found in the books above (all in Bangla; the English text is our translation of our own notes). No passage is copied from the books; each fact gives the book and printed page so that interested readers can find the details in the original. Page numbers follow the editions we used.</p>
      <p>Our thanks to the authors: they showed the way to love Dhaka. Buy and read the books for the full story.</p>
      ${credits}
    </section>`;
}

const RENDER = { story: storyPage, timeline: timelinePage, legends: legendsPage, sources: sourcesPage };
let currentPage = null;

function showPage(name, anchor) {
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
  readerBody.innerHTML = RENDER[name]();
  reader.classList.remove("hidden");
  const target = anchor && document.getElementById(anchor);
  if (target) target.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "start" });
  else reader.scrollTop = 0;
}

function pageFromHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  const m = h.match(/^(story|timeline|legends|sources|three)(?:-(\w+))?$/);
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
  }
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
