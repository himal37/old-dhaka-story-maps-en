/*
  City growth: from the river to the roads, and along the roads to the buildings. A story in steps, captions on the right.
  Data from growth.js (made by processing/build_growth.py).
*/

const GX_SPEED = { fly: 2.8, line: 2600, item: 2000, walkMin: 1200, walkMax: 3600, walkPerPx: 4, readMin: 9000, readPerChar: 50, readMax: 26000 };
let gxMap = null, gxStep = 0, gxPlaying = false, gxToken = 0;
let gxByKey = new Map(), gxLineLayers = {}, gxRoutes = [], gxRoadLabels = [], gxRiverLabels = [];

const gxSleep = (ms) => new Promise((r) => setTimeout(r, ms));
// waiting holds while paused; moving to another step cancels the old sequence
async function gxWait(ms, token) {
  let t = 0;
  while (t < ms) {
    await gxSleep(100);
    if (token !== gxToken) throw "stop";
    if (currentPage !== "growth" || !document.getElementById("gx-map")) { gxPlaying = false; gxToken++; throw "stop"; }
    if (gxPlaying) t += 100;
  }
}

function gxItemInfo(it) {
  const tlText = it.tl.length ? TIMELINE[it.tl[0]] : null;
  if (it.site) {
    const s = sites[siteById.get(it.site)];
    return { name: s.name, ll: s.coords, cat: s.category, order: s.order,
      text: tlText ? tlText.t : s.description, src: tlText ? tlText.s : null };
  }
  return { name: it.name, ll: it.ll, cat: "", order: null, text: tlText ? tlText.t : "", src: tlText ? tlText.s : null, osm: it.osm };
}

function growthPage() {
  const dots = GROWTH.story.map((st, i) => `<button class="gx-sdot" data-gx-step="${i}" title="${st.years}: ${st.title}"></button>`).join("");
  return `<header class="page-head gx-head">
      <div class="kicker">From the river to the roads, along the roads to the buildings</div>
      <h1>How Dhaka grew</h1>
      <p>The story of how Dhaka grew, in ${bnNum(GROWTH.story.length)} steps starting from the bank of the Buriganga. At each step the map moves to the area, the river or road is drawn, then the buildings appear one by one; the panel on the right tells what happened.</p>
    </header>
    <div class="gx-stage">
      <div class="gx-wrap">
        <div id="gx-map" class="gx-map"></div>
        <div class="gx-year" id="gx-year"></div>
        <div class="gx-views">
          <button data-gx-view="all">Whole area</button><button data-gx-view="old">Old Dhaka</button>
        </div>
        <button class="gx-start" id="gx-start">▶ Start the story</button>
      </div>
      <aside class="gx-side" id="gx-side">
        <div class="gx-side-top"><span id="gx-stepno"></span><span class="gx-years" id="gx-years"></span></div>
        <h2 id="gx-title"></h2>
        <p class="gx-text" id="gx-text"></p>
        <ol class="gx-list" id="gx-list"></ol>
        <div class="gx-cite" id="gx-cite"></div>
        <div class="gx-nav">
          <button data-gx-move="-1" aria-label="Previous step">‹</button>
          <button id="gx-play" class="gx-play" aria-label="Play">▶</button>
          <button data-gx-move="1" aria-label="Next step">›</button>
        </div>
        <div class="gx-sdots">${dots}</div>
      </aside>
    </div>`;
}

function gxPopup(it, info) {
  const link = info.order
    ? `<a class="gx-open" href="#${info.order}">Open on the map →</a>`
    : `<a class="gx-open" href="https://www.openstreetmap.org/${info.osm}" target="_blank" rel="noopener">View on OpenStreetMap ↗</a>`;
  const text = info.text.length > 320 ? info.text.slice(0, 300).replace(/\s+\S*$/, "") + " …" : info.text;
  return `<div class="gx-pop">
      <div class="gx-pop-y" style="color:${eraOfYear(it.y)[1]}">${it.approx ? "approx. " : ""}${bnNum(it.y)}</div>
      <strong>${info.name}</strong>${info.cat ? `<div class="gx-pop-cat">${info.cat}</div>` : ""}
      <p>${text}</p>
      ${info.src ? `<cite>${cite(info.src)}</cite>` : ""}
      ${link}
    </div>`;
}

function growthAfterRender() {
  if (gxMap) { gxMap.remove(); gxMap = null; }
  gxToken++;
  gxPlaying = false;
  gxMap = L.map("gx-map", { zoomControl: true, scrollWheelZoom: false, fadeAnimation: false });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18, className: "gx-tiles",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(gxMap);
  gxMap.createPane("gx-names").style.zIndex = 610;   // street and river names, above the building markers
  gxMap.on("zoomend", () => {
    const z = gxMap.getZoom(), el = gxMap.getContainer();
    el.classList.toggle("gx-far", z < 13);
    el.classList.toggle("gx-very-far", z < 12);
  });
  gxByKey = new Map();
  GROWTH.items.forEach((it) => {
    const info = gxItemInfo(it);
    const color = eraOfYear(it.y)[1];
    const marker = L.marker(info.ll, {
      icon: L.divIcon({ className: "gx-ico", html: `<span class="gx-dot${it.approx ? " approx" : ""}" style="--c:${color}"></span>`, iconSize: [16, 16] }),
      keyboard: false,
    }).bindPopup(() => gxPopup(it, info), { maxWidth: 300 });
    marker.bindTooltip(info.name, { permanent: true, direction: "right", offset: [9, 0], className: "gx-label" });
    gxByKey.set(it.key, { it, info, marker, on: false });
  });
  gxLineLayers = {};
  Object.entries(GROWTH.lines).forEach(([k, polys]) => {
    gxLineLayers[k] = L.polyline(polys, { className: `gx-line gx-line-${k === "river" ? "river" : "road"}`, interactive: false, smoothFactor: 1 });
  });
  // the river name is always shown
  gxRiverLabels = (GROWTH.riverLabels || []).map((r) => ({ a: r.a, m: gxNameMarker(r, "gx-river-lbl").addTo(gxMap) }));
  // each step's walking route (from one place to the next) and the street names along it
  gxRoutes = GROWTH.story.map((st) => st.legs.map((ln) => ln && L.polyline(ln, { className: "gx-route", interactive: false, smoothFactor: 1 })));
  gxRoadLabels = GROWTH.story.map((st) => st.labels.map((lb, idx) => ({ leg: lb.leg, idx, a: lb.a, m: gxNameMarker(lb, "gx-road-lbl") })));
  gxMap.on("zoomend moveend", gxDeclutter);
  gxGo(0, false);
  setTimeout(() => gxMap && gxMap.invalidateSize(), 60);
}

// a name on a line, tilted along the line
function gxNameMarker(lb, cls) {
  return L.marker(lb.ll, {
    pane: "gx-names", interactive: false, keyboard: false,
    icon: L.divIcon({ className: `gx-name ${cls}`, html: `<span style="--a:${lb.a}deg">${lb.n}</span>`, iconSize: [0, 0] }),
  });
}
// do two tilted rectangles touch (separating axis test); a = clockwise turn in radians
function gxOverlap(A, B) {
  const dx = B.cx - A.cx, dy = B.cy - A.cy;
  const half = (R, ux, uy) => R.w * Math.abs(Math.cos(R.a) * ux + Math.sin(R.a) * uy) + R.h * Math.abs(-Math.sin(R.a) * ux + Math.cos(R.a) * uy);
  return [A.a, A.a + Math.PI / 2, B.a, B.a + Math.PI / 2].every((t) => {
    const ux = Math.cos(t), uy = Math.sin(t);
    return Math.abs(dx * ux + dy * uy) <= half(A, ux, uy) + half(B, ux, uy);
  });
}
// hide a street name that falls on another name or a building name: building names, dots and the river first, then streets in walking order
function gxDeclutter() {
  if (!gxMap || !gxRoadLabels[gxStep]) return;
  const box = gxMap.getContainer().getBoundingClientRect();
  const taken = [];
  const flat = (r, pad) => ({ cx: r.left + r.width / 2 - box.left, cy: r.top + r.height / 2 - box.top, w: r.width / 2 + pad, h: r.height / 2 + pad, a: 0 });
  const tilted = (l, pad) => {
    const sp = l.m.getElement() && l.m.getElement().querySelector("span");
    if (!sp) return null;
    const p = gxMap.latLngToContainerPoint(l.m.getLatLng());
    return { cx: p.x, cy: p.y, w: sp.offsetWidth / 2 + pad, h: sp.offsetHeight / 2 + pad, a: (l.a * Math.PI) / 180 };
  };
  gxMap.getContainer().querySelectorAll(".leaflet-tooltip.gx-label, .gx-ico").forEach((e) => taken.push(flat(e.getBoundingClientRect(), 2)));
  gxRiverLabels.forEach((l) => { const r = tilted(l, 2); if (r && getComputedStyle(l.m.getElement()).display !== "none") taken.push(r); });
  gxRoadLabels[gxStep].filter((l) => l.m._map).sort((x, y) => x.leg - y.leg || x.idx - y.idx).forEach((l) => {
    const el = l.m.getElement();
    const r = tilted(l, 3);
    if (!r) return;
    const hit = taken.some((t) => gxOverlap(r, t));
    el.classList.toggle("gx-hide", hit);
    if (!hit) taken.push(r);
  });
}

function gxRouteState(i, state) {
  gxRoutes[i].forEach((ln) => {
    if (!ln) return;
    if (!state) { ln.remove(); return; }
    ln.addTo(gxMap);
    const el = ln.getElement();
    if (el) { el.classList.toggle("old", state === "old"); el.style.transition = "none"; el.style.strokeDasharray = ""; el.style.strokeDashoffset = ""; }
  });
  gxRoadLabels[i].forEach((l) => (state === "now" ? l.m.addTo(gxMap) : l.m.remove()));
}

// show everything before step i dimmed, hide everything from step i on
function gxBaseState(i) {
  GROWTH.story.forEach((_, k) => gxRouteState(k, k < i ? "old" : null));
  const before = new Set(GROWTH.story.slice(0, i).flatMap((s) => s.items));
  gxByKey.forEach((g, k) => gxShowItem(g, before.has(k) ? "old" : null));
  const linesBefore = new Set(GROWTH.story.slice(0, i).flatMap((s) => s.lines));
  Object.entries(gxLineLayers).forEach(([k, layer]) => {
    if (linesBefore.has(k)) { layer.addTo(gxMap); layer.getElement && gxLineClass(layer, "old"); }
    else layer.remove();
  });
}
function gxLineClass(layer, state) {
  const el = layer.getElement();
  if (!el) return;
  el.classList.toggle("now", state === "now");
  el.style.transition = "none";
  el.style.strokeDasharray = "";
  el.style.strokeDashoffset = "";
}
function gxShowItem(g, state) {
  if (!state) {
    if (g.on) { g.marker.remove(); g.on = false; }
    return;
  }
  if (!g.on) { g.marker.addTo(gxMap); g.on = true; }
  const el = g.marker.getElement();
  if (el) el.classList.toggle("gx-old", state === "old");
  const tip = g.marker.getTooltip();
  if (state === "now") g.marker.openTooltip(); else if (tip) g.marker.closeTooltip();
}

function gxPanel(i) {
  const st = GROWTH.story[i];
  document.getElementById("gx-stepno").textContent = `Step ${bnNum(i + 1)} / ${bnNum(GROWTH.story.length)}`;
  document.getElementById("gx-years").textContent = st.years;
  document.getElementById("gx-year").textContent = st.years;
  document.getElementById("gx-title").textContent = st.title;
  document.getElementById("gx-text").textContent = st.text;
  document.getElementById("gx-list").innerHTML = "";
  const byBook = new Map();
  st.tl.forEach((t) => { const [bk, pg] = TIMELINE[t].s; if (!byBook.has(bk)) byBook.set(bk, []); if (!byBook.get(bk).includes(pg)) byBook.get(bk).push(pg); });
  const books = [...byBook].map(([bk, pgs]) => cite([bk, pgs[0]]) + pgs.slice(1).map((x) => `, ${bnNum(x)}`).join(""));
  document.getElementById("gx-cite").textContent = books.length ? `Sources: ${books.join("; ")}` : "";
  readerBody.querySelectorAll(".gx-sdot").forEach((d, k) => { d.classList.toggle("on", k === i); d.classList.toggle("done", k < i); });
  const side = document.getElementById("gx-side");
  side.classList.remove("gx-in"); void side.offsetWidth; side.classList.add("gx-in");
}
function gxListAdd(g, now) {
  const list = document.getElementById("gx-list");
  list.querySelectorAll("li.now").forEach((li) => li.classList.remove("now"));
  list.insertAdjacentHTML("beforeend", `<li class="${now ? "now" : ""}"><button data-gx-key="${g.it.key}">
      <span style="color:${eraOfYear(g.it.y)[1]}">${g.it.approx ? "~" : ""}${bnNum(g.it.y)}</span>${g.info.name}</button></li>`);
}

function gxFitStep(i, animate) {
  const st = GROWTH.story[i];
  const pts = st.items.map((k) => gxByKey.get(k).info.ll);
  // the river is long: only the river step frames it, the others frame buildings and roads
  st.lines.filter((k) => k !== "river" || st.key === "river").forEach((k) => GROWTH.lines[k].forEach((p) => p.forEach((ll) => pts.push(ll))));
  st.legs.forEach((ln) => ln && ln.forEach((ll) => pts.push(ll)));
  gxMap.invalidateSize();
  const b = L.latLngBounds(pts);
  const opts = { padding: [40, 40], maxZoom: 16 };
  if (animate && !REDUCED_MOTION) gxMap.flyToBounds(b, { ...opts, duration: GX_SPEED.fly });
  else gxMap.fitBounds(b, opts);
}

async function gxRun(i, animate) {
  const token = ++gxToken;
  gxStep = i;
  const st = GROWTH.story[i];
  gxBaseState(i);
  gxPanel(i);
  gxFitStep(i, animate);
  try {
    if (!animate) {
      gxRouteState(i, "now");
      st.lines.forEach((k) => { gxLineLayers[k].addTo(gxMap); gxLineClass(gxLineLayers[k], "now"); });
      st.items.forEach((k) => { const g = gxByKey.get(k); gxShowItem(g, "now"); gxListAdd(g, false); });
      gxMap.once("moveend", gxDeclutter);
      gxDeclutter();
      return;
    }
    await gxWait(GX_SPEED.fly * 1000 + 200, token);
    // draw the river or road slowly
    for (const k of st.lines) {
      const layer = gxLineLayers[k];
      layer.addTo(gxMap);
      gxLineClass(layer, "now");
      const el = layer.getElement();
      if (el && el.getTotalLength && !REDUCED_MOTION) {
        const len = el.getTotalLength();
        el.style.strokeDasharray = `${len}`;
        el.style.strokeDashoffset = `${len}`;
        void el.getBoundingClientRect();
        el.style.transition = `stroke-dashoffset ${GX_SPEED.line}ms ease-in-out`;
        el.style.strokeDashoffset = "0";
      }
    }
    if (st.lines.length) await gxWait(GX_SPEED.line + 200, token);
    Object.values(gxLineLayers).forEach((l) => { const el = l.getElement && l.getElement(); if (el) { el.style.strokeDasharray = ""; el.style.transition = ""; } });
    // walk along the streets from the last place to the next building
    for (const [j, k] of st.items.entries()) {
      const g = gxByKey.get(k);
      const ln = gxRoutes[i][j];
      if (ln) {
        ln.addTo(gxMap);
        const el = ln.getElement();
        let dur = 0;
        if (el && el.getTotalLength && !REDUCED_MOTION) {
          const len = el.getTotalLength();
          dur = Math.min(GX_SPEED.walkMax, Math.max(GX_SPEED.walkMin, len * GX_SPEED.walkPerPx));
          el.style.strokeDasharray = `${len}`;
          el.style.strokeDashoffset = `${len}`;
          void el.getBoundingClientRect();
          el.style.transition = `stroke-dashoffset ${dur}ms linear`;
          el.style.strokeDashoffset = "0";
        }
        gxRoadLabels[i].filter((l) => l.leg === j).forEach((l) => {
          l.m.addTo(gxMap);
          const e2 = l.m.getElement();
          if (e2 && !REDUCED_MOTION) { e2.classList.remove("gx-in"); void e2.offsetWidth; e2.classList.add("gx-in"); }
        });
        gxDeclutter();
        await gxWait(dur + 150, token);
        if (el) { el.style.transition = ""; el.style.strokeDasharray = ""; }
      }
      gxShowItem(g, "now");
      const el = g.marker.getElement();
      if (el && !REDUCED_MOTION) { el.classList.remove("gx-new"); void el.offsetWidth; el.classList.add("gx-new"); }
      gxListAdd(g, true);
      gxDeclutter();
      await gxWait(GX_SPEED.item, token);
    }
    document.querySelectorAll("#gx-list li.now").forEach((li) => li.classList.remove("now"));
    const read = Math.min(GX_SPEED.readMax, Math.max(GX_SPEED.readMin, st.text.length * GX_SPEED.readPerChar));
    await gxWait(read, token);
    if (i < GROWTH.story.length - 1) gxRun(i + 1, true);
    else { gxSetPlaying(false); gxFit("all"); }
  } catch (e) {
    if (e !== "stop") throw e;
  }
}

function gxGo(i, animate) {
  i = Math.max(0, Math.min(GROWTH.story.length - 1, i));
  gxRun(i, animate && gxPlaying);
}
function gxSetPlaying(on) {
  gxPlaying = on;
  const b = document.getElementById("gx-play");
  if (b) { b.textContent = on ? "❚❚" : "▶"; b.classList.toggle("on", on); b.setAttribute("aria-label", on ? "Pause" : "Play"); }
  const s = document.getElementById("gx-start");
  if (s) s.classList.add("gone");
}
function gxFit(which) {
  if (!gxMap) return;
  if (which === "old") gxMap.setView([23.7175, 90.403], 14);
  else gxMap.fitBounds(L.latLngBounds([...gxByKey.values()].map((g) => g.info.ll)), { padding: [24, 24] });
}

readerBody.addEventListener("click", (e) => {
  if (!document.getElementById("gx-map")) return;
  if (e.target.closest("#gx-start")) { gxSetPlaying(true); return gxRun(gxStep, true); }
  if (e.target.closest("#gx-play")) {
    if (gxPlaying) return gxSetPlaying(false);
    gxSetPlaying(true);
    // if the step had finished while paused, play continues from the next step
    const done = document.querySelectorAll("#gx-list li").length === GROWTH.story[gxStep].items.length;
    if (done) return gxGo(gxStep === GROWTH.story.length - 1 ? 0 : gxStep + 1, true);
    return;
  }
  const mv = e.target.closest("[data-gx-move]");
  if (mv) return gxGo(gxStep + +mv.dataset.gxMove, true);
  const sd = e.target.closest("[data-gx-step]");
  if (sd) return gxGo(+sd.dataset.gxStep, true);
  const v = e.target.closest("[data-gx-view]");
  if (v) return gxFit(v.dataset.gxView);
  const it = e.target.closest("[data-gx-key]");
  if (it) {
    const g = gxByKey.get(it.dataset.gxKey);
    gxSetPlaying(false);
    gxMap.flyTo(g.info.ll, Math.max(gxMap.getZoom(), 16), { duration: REDUCED_MOTION ? 0 : 1 });
    gxMap.once("moveend", () => g.marker.openPopup());
  }
});

document.addEventListener("keydown", (e) => {
  if (currentPage !== "growth" || !document.getElementById("gx-map")) return;
  if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    gxGo(gxStep + (e.key === "ArrowRight" ? 1 : -1), true);
  } else if (e.key === " ") {
    e.preventDefault();
    document.getElementById("gx-play").click();
  }
});

PAGES.growth = "City growth";
RENDER.growth = growthPage;

// this file loads after the page address is read, so opening #growth directly shows the page from here
if ((pageFromHash() || {}).name === "growth") showPage("growth");
