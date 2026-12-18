// Heritage Trail Map — script.js
// Uses Leaflet.js + OpenStreetMap tiles (free, no API key needed).
// Walking-route distances use the public OSRM demo server (free, no key,
// but rate-limited — see README for self-hosting notes if traffic grows).

const OSRM_FOOT_URL = "https://router.project-osrm.org/route/v1/foot/";

// number formatting (kept as a function so the Bangla edition can use Bangla digits)
const BN_DIGITS = "0123456789";
function toBn(value) {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[d]);
}

document.getElementById("trail-title").textContent = TRAIL_NAME;

// ---- Fix 1: Spatially sort sites (Nearest Neighbor Algorithm) ----
function getSpatialDistance(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(toRad(b[0] - a[0]) / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(toRad(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const sites = [];
let unvisited = [...HERITAGE_SITES];
let currentSite = unvisited[0]; // Starts the trail at the first site in your data.js file
sites.push(currentSite);
unvisited = unvisited.filter(s => s.id !== currentSite.id);

while (unvisited.length > 0) {
  let nearestSite = unvisited[0];
  let minDist = Infinity;
  for (let site of unvisited) {
    let dist = getSpatialDistance(currentSite.coords, site.coords);
    if (dist < minDist) {
      minDist = dist;
      nearestSite = site;
    }
  }
  sites.push(nearestSite);
  currentSite = nearestSite;
  unvisited = unvisited.filter(s => s.id !== currentSite.id);
}

// Automatically assign map marker numbers (1, 2, 3) based on this shortest path
sites.forEach((site, index) => {
  site.order = index + 1;
});

// ---- Map setup ----
const centerLat = sites.reduce((s, p) => s + p.coords[0], 0) / sites.length;
const centerLng = sites.reduce((s, p) => s + p.coords[1], 0) / sites.length;

const map = L.map("map", { zoomControl: false }).setView([centerLat, centerLng], 14);
L.control.zoom({ position: "bottomleft", zoomInTitle: "Zoom in", zoomOutTitle: "Zoom out" }).addTo(map);

// ---- animation helpers ----
// all animation is off when the system asks for reduced motion
const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function animate(durationMs, step, done) {
  if (REDUCED_MOTION) { step(1); if (done) done(); return; }
  const start = performance.now();
  function frame(now) {
    const t = Math.min(1, (now - start) / durationMs);
    step(easeOutCubic(t));
    if (t < 1) requestAnimationFrame(frame);
    else if (done) done();
  }
  requestAnimationFrame(frame);
}

// the trail line draws itself slowly
function drawLine(line, duration = 3500) {
  const path = line.getElement && line.getElement();
  if (!path || REDUCED_MOTION || !path.animate) return;
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len}`;
  const anim = path.animate(
    [{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
    { duration, easing: "ease-in-out" }
  );
  // remove the dash when done so the line stays correct on zoom
  anim.onfinish = () => { path.style.strokeDasharray = ""; };
}

// basemap: OpenStreetMap (free, no key needed), warmed with CSS to look like old paper
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// ---- Trail path: draw a straight line immediately, then upgrade to a real
// walking route (with leg distances) once OSRM responds ----
const pathCoords = sites.map((s) => s.coords);
let trailLine = L.polyline(pathCoords, {
  color: "#22313f",
  weight: 2.5,
  opacity: 0.55,
  dashArray: "6 6",
  className: "trail-dashed" // moving dash while the route loads
}).addTo(map);

map.fitBounds(trailLine.getBounds(), { padding: [40, 40] });

// legs[i] = walking info between sites[i] and sites[i+1]
// { distanceM, durationS, geometry } — geometry is an array of [lat,lng]
const legs = new Array(sites.length - 1).fill(null);

function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function fetchWalkingRoute(a, b) {
  const url = `${OSRM_FOOT_URL}${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("OSRM request failed");
  const data = await res.json();
  if (data.code !== "Ok" || !data.routes?.length) throw new Error("No route");
  const route = data.routes[0];
  return {
    distanceM: route.distance,
    durationS: route.duration,
    // GeoJSON coords are [lng, lat] — flip for Leaflet
    geometry: route.geometry.coordinates.map(([lng, lat]) => [lat, lng])
  };
}

async function loadWalkingRoutes() {
  for (let i = 0; i < sites.length - 1; i++) {
    try {
      legs[i] = await fetchWalkingRoute(sites[i].coords, sites[i + 1].coords);
    } catch (err) {
      // Fall back to straight-line distance for this leg if routing fails
      legs[i] = {
        distanceM: haversineMeters(sites[i].coords, sites[i + 1].coords),
        durationS: null,
        geometry: null
      };
    }
    // Re-render the panel if we're currently looking at either endpoint of this leg
    if (currentIndex === i || currentIndex === i + 1) renderPanel(sites[currentIndex]);
  }

  // If every leg got a real route, redraw the trail line following actual streets
  if (legs.every((l) => l && l.geometry)) {
    const fullPath = legs.flatMap((l) => l.geometry);
    trailLine.remove();
    trailLine = L.polyline(fullPath, {
      color: "#22313f",
      weight: 2.5,
      opacity: 0.6,
      className: "trail-solid"
    }).addTo(map);
    drawLine(trailLine);
  }
}

loadWalkingRoutes();

// ---- Numbered markers ----
const markers = {};

// ---- marker design ----
// inspired by Berlin's Denkmalkarte (colour by class), EAMENA and the Kathmandu damage maps
// (risk = colour/size), and Singapore's Roots.sg (lost heritage is marked too).
let colorMode = "default";
let focusIdx = null;          // site in focus
let focusNear = new Map();     // nearby site index -> straight-line distance
const NO_DATA = "#b9ad9c";

// restrained, traditional colours by era
const ERA_STYLE = [
  ["Pre-Mughal (before 1608)", "#2f6f73"],          // Sultanate: deep teal
  ["Mughal (1608–1764)", "#b0472f"],                  // Mughal: red sandstone
  ["British colonial (1765–1947)", "#3b5b8c"],     // colonial: blue
  ["Pakistan period (1947–1971)", "#c8932b"],          // ochre
  ["Post-independence (1971–)", "#5f7d3a"],           // olive
  ["Unknown", "#8a8178"]
];
const ERA_COLORS = Object.fromEntries(ERA_STYLE);

const STATUS_STYLE = {
  "DoA protected": ["#2d6a4f", "Protected by the Department of Archaeology"],
  "RAJUK listed": ["#c9a227", "RAJUK listed heritage"],
  "No formal listing found": ["#7d8590", "No formal listing"]
};
const LOST_COLOR = "#9b2226";

// continuous ramp for indices: pale sand -> gold -> terracotta -> deep red
const RAMP = [[0, [241, 228, 195]], [35, [227, 176, 75]], [70, [200, 85, 61]], [100, [122, 31, 43]]];

function rampRgb(v) {
  for (let i = 1; i < RAMP.length; i++) {
    const [v1, c1] = RAMP[i];
    const [v0, c0] = RAMP[i - 1];
    if (v <= v1) {
      const t = (v - v0) / (v1 - v0);
      return c0.map((c, k) => Math.round(c + (c1[k] - c) * t));
    }
  }
  return RAMP[RAMP.length - 1][1];
}

function indexColor(v) {
  if (v === undefined || v === null) return NO_DATA;
  return `rgb(${rampRgb(v).join(",")})`;
}

// dark icon on light colours, white on dark
function inkFor(color) {
  const m = color.match(/\d+/g);
  let r, g, b;
  if (color.startsWith("#")) {
    r = parseInt(color.slice(1, 3), 16); g = parseInt(color.slice(3, 5), 16); b = parseInt(color.slice(5, 7), 16);
  } else [r, g, b] = m.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170 ? "#4a3020" : "#fffaf0";
}

// small icon per building type (16x16 SVG)
const GLYPHS = {
  "Mosque": '<path d="M8 2.2a.9.9 0 0 1 .9.9v.5c2.6.5 4.4 2.6 4.4 5.2V10H2.7V8.8c0-2.6 1.8-4.7 4.4-5.2v-.5a.9.9 0 0 1 .9-.9zM2 11h12v3.5H2z"/>',
  "Hindu temple / math": '<path d="M8 .8l1.6 3.4 1.6 1.2-.5 1.1 1.3 1.2V15H4V7.7l1.3-1.2-.5-1.1 1.6-1.2z"/>',
  "Church & Christian cemetery": '<path d="M7 1h2v3h3v2H9v9H7V6H4V4h3z"/>',
  "Shrine & other religious": '<path d="M2.5 15V7.5a5.5 5.5 0 0 1 11 0V15h-3V8.2a2.5 2.5 0 0 0-5 0V15z"/>',
  "Fort, gate & caravanserai": '<path d="M1.5 15V4.5h2.2v2h2v-2h4.6v2h2v-2h2.2V15H9.6v-3a1.6 1.6 0 0 0-3.2 0v3z"/>',
  "Palace & mansion": '<path d="M8 1.5c2.3 0 4.1 1.6 4.1 3.6v.4H3.9v-.4C3.9 3.1 5.7 1.5 8 1.5zM2 6.5h12v1.2H2zM3 8.6h2v4.9H3zm4 0h2v4.9H7zm4 0h2v4.9h-2zM1.5 14h13v1.5h-13z"/>',
  "Civic & institutional": '<path d="M8 1.2l6.6 3.9V6.6H1.4V5.1zM2.6 7.6h2v5.6h-2zm4.4 0h2v5.6H7zm4.4 0h2v5.6h-2zM1.4 14h13.2v1.6H1.4z"/>',
  "Memorial & monument": '<path d="M7 .8h2l1.1 11.4H5.9zM3.5 13h9v2.3h-9z"/>',
  "Tomb & mausoleum": '<path fill-rule="evenodd" d="M8 2.8c2.1 0 3.8 1.5 3.8 3.4v.6H4.2v-.6C4.2 4.3 5.9 2.8 8 2.8zM2.8 7.8h10.4V15H2.8zm3.6 2.2v5h3.2v-5a1.6 1.6 0 0 0-3.2 0z"/>',
  "Park, garden & water": '<path d="M8 1.2a4.6 4.6 0 0 1 1 9.1V15H7v-4.7a4.6 4.6 0 0 1 1-9.1z"/>',
  "Archaeological site": '<path d="M6.6 2h2.8v1.6H6.6zM3.8 8.6a4.2 4.2 0 0 1 8.4 0zM2 9.6h12v2H2zm1 2.8h10v2.4H3z"/>'
};
const glyphSvg = (site) => `<svg viewBox="0 0 16 16" aria-hidden="true">${GLYPHS[site.category] || '<circle cx="8" cy="8" r="3.5"/>'}</svg>`;

const isLost = (site) => site.status_key && site.status_key.includes("demolished");

// marker colour, size and "no data" state for each mode
function markerLook(site) {
  const st = site.setting || {};
  if (colorMode === "status") {
    const color = isLost(site) ? LOST_COLOR : STATUS_STYLE[site.status_key][0];
    return { color, scale: 1, nodata: false };
  }
  if (colorMode === "access" || colorMode === "pressure") {
    const v = colorMode === "access" ? (st.fire_index ?? st.access_index) : st.pressure_index;
    if (v === undefined || v === null) return { color: NO_DATA, scale: 0.8, nodata: true };
    return { color: indexColor(v), scale: 0.8 + (v / 100) * 0.55, nodata: false }; // bigger = higher risk
  }
  return { color: ERA_COLORS[site.era] || ERA_COLORS["Unknown"], scale: 1, nodata: false };
}

function renderLegend() {
  const box = document.getElementById("legend");
  const dot = (c, extra = "") => `<span class="legend-dot${extra}" style="--c:${c}"></span>`;
  let html = "";
  if (colorMode === "default") {
    html = ERA_STYLE.filter(([label]) => sites.some((s) => s.era === label))
      .map(([label, c]) => `<div class="legend-row">${dot(c)}${label}</div>`).join("");
  } else if (colorMode === "status") {
    html = Object.values(STATUS_STYLE).map(([c, t]) => `<div class="legend-row">${dot(c)}${t}</div>`).join("") +
      `<div class="legend-row">${dot(LOST_COLOR, " lost")}Reported demolished</div>`;
  } else {
    const stops = RAMP.map(([v, c]) => `rgb(${c.join(",")}) ${v}%`).join(",");
    html = `<div class="legend-ramp" style="background:linear-gradient(90deg,${stops})"></div>
      <div class="legend-ramp-labels"><span>Low</span><span>High</span></div>
      <div class="legend-row legend-note">Bigger circle = more ${colorMode === "access" ? "risk" : "pressure"}</div>
      <div class="legend-row">${dot(NO_DATA, " nodata")}No data</div>`;
  }
  box.innerHTML = html;
  box.classList.toggle("hidden", !html);
}

// markers appear one by one in trail order, like a wave
const WAVE_STEP_MS = 22;
let waveUntil = 0;

function playMarkerWave() {
  if (REDUCED_MOTION) return;
  waveUntil = performance.now() + 120;
}

function makeIcon(site, variant) {
  const waving = performance.now() < waveUntil;
  const look = markerLook(site);
  const classes = ["hm"];
  if (variant === "active") classes.push("active");
  if (variant === "measure-selected") classes.push("measure");
  if (waving) classes.push("pop");
  if (isLost(site)) classes.push("lost");
  if (look.nodata) classes.push("nodata");
  if (focusIdx !== null && variant !== "active") {
    classes.push(focusNear.has(sites.indexOf(site)) ? "near" : "dim");
  }
  const style = [
    `--c:${look.color}`,
    `--ink:${look.nodata ? "#9a8f82" : inkFor(look.color)}`,
    `--s:${look.scale.toFixed(2)}`,
    waving ? `--d:${site.order * WAVE_STEP_MS}ms` : ""
  ].filter(Boolean).join(";");
  return L.divIcon({
    className: "hm-wrap",
    html: `<div class="${classes.join(" ")}" style="${style}">
        <span class="hm-core">${glyphSvg(site)}</span>
        <span class="hm-num">${toBn(site.order)}</span>
      </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18]
  });
}

// marker size by zoom: small dots from far, icons and numbers close up
function updateZoomClass() {
  const z = map.getZoom();
  const el = map.getContainer();
  el.classList.toggle("z-low", z <= 12);
  el.classList.toggle("z-high", z >= 15);
}
map.on("zoomend", updateZoomClass);
updateZoomClass();

playMarkerWave(); // when the page first opens
sites.forEach((site, idx) => {
  const marker = L.marker(site.coords, { icon: makeIcon(site), riseOnHover: true })
    .addTo(map)
    .bindTooltip(site.name, { direction: "top", offset: [0, -14], className: "hm-tip" });

  marker.on("click", () => {
    if (measureMode) {
      handleMeasureClick(idx);
    } else {
      openSite(idx);
    }
  });
  markers[site.id] = marker;
});
renderLegend();

// ---- Side panel logic ----
const panel = document.getElementById("panel");
const panelContent = document.getElementById("panel-content");
const closeBtn = document.getElementById("close-panel");
const prevBtn = document.getElementById("prev-site");
const nextBtn = document.getElementById("next-site");

let currentIndex = null;

function formatDistance(m) {
  return m >= 1000 ? `${toBn((m / 1000).toFixed(1))} km` : `${toBn(Math.round(m))} m`;
}

// ---- Fix 2: Calculate duration based on distance (3km/h for dense urban areas) ----
function formatDuration(distanceM) {
  if (!distanceM) return "";
  const mins = Math.round(distanceM / 50); // 50 meters per minute
  return ` (~${toBn(mins)} min walk)`;
}

function nextStopHtml(idx) {
  if (idx >= sites.length - 1) return "";
  const leg = legs[idx];
  if (!leg) {
    return `<div class="site-distance">Calculating distance to the next site&hellip;</div>`;
  }
  return `<div class="site-distance">${formatDistance(leg.distanceM)}${formatDuration(
    leg.distanceM // Replaced durationS with distanceM
  )} to the next site &rarr; ${sites[idx + 1].name}</div>`;
}

// colour class by listing status
function statusClass(key) {
  if (key === "DoA protected") return "status-doa";
  if (key === "RAJUK listed") return "status-rajuk";
  if (key && key.includes("demolished")) return "status-lost";
  return "status-none";
}

// ---- surroundings analysis (1,000 m circle): summary numbers only ----
const pct = (v) => `${toBn(Math.round(v * 100))}%`;
const num1 = (v) => toBn(v.toFixed(1));
const metres = (v) => `${toBn(Math.round(v))} m`;
const radiusBn = (m) => `${toBn(m / 1000)} km`;

function row(label, value) {
  return value === null ? "" : `<div class="an-row"><span>${label}</span><strong>${value}</strong></div>`;
}

function indexBar(label, v) {
  if (v === undefined || v === null) return "";
  return `<div class="an-index">
      <div class="an-row"><span>${label}</span><strong>${toBn(Math.round(v))}/100</strong></div>
      <div class="bar"><div data-w="${v}" style="width:0;background:${indexColor(v)}"></div></div>
    </div>`;
}

function settingHtml(site) {
  const st = site.setting;
  if (!st) return "";
  const has = (k) => st[k] !== undefined && st[k] !== null;

  const km = (v) => `${toBn(v.toFixed(1))} km`;
  const sub = (title, body, v) => `<div class="fire-part"><h5>${title}</h5>${body}${indexBar("Sub-index", v)}</div>`;
  const fire = has("fire_index") ? `
    <h4>Fire risk <small>(1 km circle, distances measured along roads)</small></h4>
    ${indexBar("Overall fire risk index", st.fire_index)}
    ${sub("1. How easily the fire service can reach it", `
      ${row("Drive from the nearest fire station (on 20 ft+ roads)", has("engine_km") ? km(st.engine_km) : "No link by wide road")}
      ${row("From where the engine stops, along lanes to the site", has("lane_m") ? metres(st.lane_m) : null)}
      ${row("Buildings more than 100 m along lanes from a wide road", has("beyond_hose") ? pct(st.beyond_hose) : null)}
      ${row("Lanes narrower than 10 ft (3 m)", has("narrow_road_share") ? pct(st.narrow_road_share) : null)}`, st.fire_reach)}
    ${sub("2. How fast a fire could spread", `
      ${row("Land covered by buildings (1 km)", has("ground_cover") ? pct(st.ground_cover) : null)}
      ${row("Land covered by buildings (within 100 m of the site)", has("ground_cover_100") ? pct(st.ground_cover_100) : null)}
      ${row("Katcha and semi-pucca structures (share of footprint)", has("combustible") ? pct(st.combustible) : null)}`, st.fire_spread)}
    ${sub("3. Hazardous uses", `
      ${row("Factories, godowns, plastics, chemicals and fuel (share of footprint)", has("hazard_bldg") ? pct(st.hazard_bldg) : null)}
      ${row("Petrol/CNG stations, gas and power sub-stations, oil depots", has("hazard_points") ? `${toBn(st.hazard_points)}` : null)}`, st.fire_hazard)}
    ${sub("4. Water sources", `
      ${row("Nearest pond, lake, canal or river", has("water_m") ? metres(st.water_m) : null)}
      ${row("Buildings with no water body within 200 m", has("water_poor") ? pct(st.water_poor) : null)}`, st.fire_water)}
    <p class="an-note">Sub-indices and the overall index run 0–100, relative across the 80 sites; higher means more risk. The 20 ft engine road, 100 m hose reach and 200 m water distance are assumptions of this analysis.</p>` : "";

  const roads = `
    ${fire}
    <h4>Roads <small>(1 km circle)</small></h4>
    ${row("Widest road beside the site (within 30 m)", has("road_width_at_site") ? feet(st.road_width_at_site) : "No road found")}
    ${row("Straight-line distance to a road 20 ft (6 m) or wider", has("dist_wide_road_m") ? metres(st.dist_wide_road_m) : "None within 1 km")}
    ${row("Average road width", has("mean_road_width") ? feet(st.mean_road_width) : null)}`;

  let buildings;
  if (st.coverage_class === "none") {
    buildings = `
      <h4>Buildings and development pressure</h4>
      <p class="an-note">Building survey data is incomplete even within 2 km (survey coverage in 1 km: ${pct(st.coverage)}), so building figures are not shown.</p>`;
  } else {
    buildings = `
      <h4>Buildings and development pressure <small>(${radiusBn(st.building_radius_m)} circle${st.coverage_class === "partial" ? `, partial survey, coverage ${pct(st.coverage)}` : ""})</small></h4>
      ${row(`Average floors (${radiusBn(st.building_radius_m)})`, has("mean_floors_ring") ? num1(st.mean_floors_ring) : null)}
      ${row("Average floors (100 m)", has("mean_floors_100") ? num1(st.mean_floors_100) : null)}
      ${row("Buildings of 6 or more floors", has("tall_share_ring") ? pct(st.tall_share_ring) : null)}
      ${row("Buildings built in the last 10 years", has("recent_share_ring") ? pct(st.recent_share_ring) : null)}
      ${row("Katcha/semi-pucca 1–2 floors (likely to be rebuilt)", has("soft_site_share_ring") ? pct(st.soft_site_share_ring) : null)}
      ${row("Commercial, industrial and mixed use", has("nonres_share_ring") ? pct(st.nonres_share_ring) : null)}
      ${row("Gross floor area ratio (over the circle's land)", has("gross_far_ring") ? num1(st.gross_far_ring) : null)}
      ${row("Street enclosure (building height ÷ road width, 100 m)", has("enclosure_100") ? num1(st.enclosure_100) : null)}
      ${indexBar("Development pressure index", st.pressure_index)}`;
  }

  return `<section class="analysis">
      <h3>Surroundings analysis</h3>
      ${roads}
      ${buildings}
      <p class="an-source">Source: DAP physical feature survey (private data): buildings, roads, bridges, footpaths, water bodies, fire stations and other facilities, in a 1 km circle around each site. Only summaries are shown; no single building's data is published. Indices are 0–100, relative across the sites.</p>
    </section>`;
}

// ---- focus view: spotlight, nearby heritage and links along real roads ----
const FOCUS_RADIUS = 1000;   // 1 km, same as the analysis
const MAX_LINKS = 20;     // every site within 1 km (at most 20, to be safe)
const WORLD = [[-85, -180], [-85, 180], [85, 180], [85, -180]];
let focusLayers = [];
let linkLines = {};          // index -> {line, casing}
let focusReq = 0;
const linkCache = new Map(); // "a-b" -> Promise(route)
const linkInfo = new Map();  // "a-b" -> route (when found)
const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

function nearbySites(idx) {
  const c = sites[idx].coords;
  const all = sites
    .map((s, i) => ({ i, d: haversineMeters(c, s.coords) }))
    .filter((o) => o.i !== idx)
    .sort((a, b) => a.d - b.d);
  let near = all.filter((o) => o.d <= FOCUS_RADIUS);
  // if fewer than two within 1 km, the three nearest within 2.5 km
  if (near.length < 2) near = all.filter((o) => o.d <= 2500).slice(0, 3);
  return near.slice(0, MAX_LINKS);
}

function circleLatLngs(center, r, n = 72) {
  const [lat, lng] = center;
  const dLat = r / 111320;
  const dLng = r / (111320 * Math.cos((lat * Math.PI) / 180));
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = (2 * Math.PI * k) / n;
    out.push([lat + dLat * Math.sin(a), lng + dLng * Math.cos(a)]);
  }
  return out;
}

// road width classes (feet), precomputed in links.js
const WIDTH_CLASSES = {
  w: { color: "#2f6f5e", label: "20 ft or wider (fire engines can enter)" },
  m: { color: "#c8902e", label: "10–20 ft" },
  n: { color: "#b5452e", label: "Under 10 ft (narrow lane)" },
  u: { color: "#8a8178", label: "Width not surveyed" }
};
const FT = 3.28084;
const feet = (m) => `${toBn(Math.round(m * FT))} ft`;
const PRE_LINKS = typeof LINKS !== "undefined" ? LINKS : {};

function precomputed(a, b) {
  const ia = sites[a].id, ib = sites[b].id;
  const L0 = PRE_LINKS[ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`];
  if (!L0) return null;
  return {
    distanceM: L0.d,
    durationS: null,
    geometry: L0.s.flatMap(([, pts]) => pts),
    segs: L0.s,
    mean_ft: L0.mean_ft,
    min_ft: L0.min_ft,
    narrow: L0.narrow
  };
}

function widthText(r) {
  if (!r || r.mean_ft === undefined) return r && r.segs ? "Road width survey incomplete" : "";
  return `Road ~${toBn(r.mean_ft)} ft wide on average, narrowest part ~${toBn(r.min_ft)} ft`;
}

function routeBetween(a, b) {
  const key = pairKey(a, b);
  if (!linkCache.has(key)) {
    const pre = precomputed(a, b);
    if (pre) {
      linkInfo.set(key, pre);
      linkCache.set(key, Promise.resolve(pre));
      return linkCache.get(key);
    }
    const p = fetchWalkingRoute(sites[a].coords, sites[b].coords)
      .catch(() => ({ distanceM: haversineMeters(sites[a].coords, sites[b].coords), durationS: null, geometry: null }))
      .then((r) => { linkInfo.set(key, r); return r; });
    linkCache.set(key, p);
  }
  return linkCache.get(key);
}

function walkText(from, to) {
  const r = linkInfo.get(pairKey(from, to));
  if (r && r.geometry) return `${formatDistance(r.distanceM)} · ~${toBn(Math.round(r.distanceM / 50))} min walk`;
  return `${formatDistance(focusNear.get(to) || 0)} in a straight line`;
}

function clearFocus() {
  focusReq++;
  if (typeof linkTip !== "undefined") { clearTimeout(linkTipTimer); map.closeTooltip(linkTip); linkTipFor = null; }
  focusLayers.forEach((l) => l.remove());
  focusLayers = [];
  linkLines = {};
  focusIdx = null;
  focusNear = new Map();
  map.getContainer().classList.remove("focusing");
}

function focusOn(idx) {
  clearFocus();
  const req = focusReq;
  const site = sites[idx];
  focusIdx = idx;
  nearbySites(idx).forEach((o) => focusNear.set(o.i, o.d));
  map.getContainer().classList.add("focusing");

  // spotlight: the city beyond 1 km is dimmed, inside stays bright
  const mask = L.polygon([WORLD, circleLatLngs(site.coords, 1)], {
    stroke: false, fillColor: "#16212b", fillOpacity: 0.4, interactive: false, className: "focus-mask"
  }).addTo(map);
  focusLayers.push(mask);
  animate(900, (t) => mask.setLatLngs([WORLD, circleLatLngs(site.coords, Math.max(1, FOCUS_RADIUS * t))]));

  // a walking link along real roads to each nearby heritage site
  [...focusNear.keys()].forEach((j, k) => {
    routeBetween(idx, j).then((r) => {
      if (req !== focusReq) return;
      const pts = r.geometry || [site.coords, sites[j].coords];
      const casing = L.polyline(pts, { color: "#fffaf0", weight: 8, opacity: 0.95, lineCap: "round", lineJoin: "round", interactive: false }).addTo(map);
      const segs = (r.segs || [[r.geometry ? "u" : "x", pts]]).map(([cls, spts]) =>
        L.polyline(spts, {
          color: cls === "x" ? "#b8862b" : WIDTH_CLASSES[cls].color,
          weight: 4.5, opacity: 0.95, lineCap: "round", lineJoin: "round",
          dashArray: cls === "x" || cls === "u" ? "4 7" : null,
          className: "focus-link"
        }).addTo(map)
      );
      const tip = `<b>${sites[j].name}</b><br>${walkText(idx, j)}${widthText(r) ? `<br>${widthText(r)}` : ""}`;
      // one route has many coloured pieces but a single tooltip that follows the mouse
      segs.forEach((seg) => {
        seg.on("click", () => openSite(j));
        seg.on("mouseover", (e) => showLinkTip(j, tip, e.latlng));
        seg.on("mousemove", (e) => linkTip.setLatLng(e.latlng));
        seg.on("mouseout", hideLinkTip);
      });
      focusLayers.push(casing, ...segs);
      linkLines[j] = { casing, segs };
      if (r.geometry) {
        setTimeout(() => { if (req === focusReq) drawLine(casing, 1200); }, 0);
      }
      const el = document.getElementById(`nb-${j}`);
      if (el) el.innerHTML = nbDetail(idx, j);
    });
  });
}

// hovering a list item or line highlights its link and marker
// one tooltip for all links, so tooltips never pile up
const linkTip = L.tooltip({ className: "hm-tip", direction: "top", offset: [0, -10], opacity: 1 });
let linkTipTimer = null;
let linkTipFor = null;

function showLinkTip(j, html, latlng) {
  clearTimeout(linkTipTimer);
  linkTip.setLatLng(latlng);
  if (linkTipFor !== j) {
    linkTip.setContent(html);
    linkTipFor = j;
    setLinkHover(j, true);
  }
  if (!map.hasLayer(linkTip)) linkTip.openOn(map);
}

function hideLinkTip() {
  clearTimeout(linkTipTimer);
  // moving to the next piece does not make the tooltip flicker
  linkTipTimer = setTimeout(() => {
    map.closeTooltip(linkTip);
    linkTipFor = null;
    setLinkHover(null, true);
  }, 80);
}

function setLinkHover(j, fromMap = false) {
  Object.entries(linkLines).forEach(([i, { casing, segs }]) => {
    const on = Number(i) === j;
    const any = j !== null && j !== undefined;
    segs.forEach((seg) => seg.setStyle({ weight: on ? 7 : 4.5, opacity: any && !on ? 0.35 : 0.95 }));
    casing.setStyle({ weight: on ? 12 : 8, opacity: any && !on ? 0.4 : 0.95 });
    if (on && !fromMap) { casing.bringToFront(); segs.forEach((seg) => seg.bringToFront()); }
  });
  sites.forEach((s, i) => {
    const el = markers[s.id] && markers[s.id].getElement();
    const hm = el && el.querySelector(".hm");
    if (hm) hm.classList.toggle("hot", i === j);
  });
  panelContent.querySelectorAll(".nearby li").forEach((li) => li.classList.toggle("hot", Number(li.dataset.i) === j));
}

function nbDetail(from, to) {
  const r = linkInfo.get(pairKey(from, to));
  const w = r && r.mean_ft !== undefined
    ? `<span class="nb-width">road avg ${toBn(r.mean_ft)} ft · narrowest ${toBn(r.min_ft)} ft</span>`
    : "";
  return `${walkText(from, to)}${w}`;
}

function nearbyHtml(idx) {
  if (focusIdx !== idx || !focusNear.size) return "";
  const within = [...focusNear.values()].every((d) => d <= FOCUS_RADIUS);
  const items = [...focusNear.keys()].map((j) => `
      <li data-i="${j}">
        <span class="nb-dot" style="--c:${markerLook(sites[j]).color}">${glyphSvg(sites[j])}</span>
        <span class="nb-text"><span class="nb-name">${sites[j].name}</span>
        <span class="nb-dist" id="nb-${j}">${nbDetail(idx, j)}</span></span>
        <span class="nb-go">&rarr;</span>
      </li>`).join("");
  return `<section class="nearby">
      <h3>${within ? `${toBn(focusNear.size)} more heritage sites within 1 km` : "Nearby heritage sites"}</h3>
      <p class="nb-hint">The coloured lines are walking routes along real roads; the colour shows how wide the road is. Hover a name to highlight its route, click to go to that site.</p>
      <div class="width-legend">${["w", "m", "n", "u"].map((c) =>
        `<span><i style="--c:${WIDTH_CLASSES[c].color}"${c === "u" ? ' class="dash"' : ""}></i>${WIDTH_CLASSES[c].label}</span>`).join("")}</div>
      <ul>${items}</ul>
    </section>`;
}

panelContent.addEventListener("click", (e) => {
  const li = e.target.closest(".nearby li");
  if (li) openSite(Number(li.dataset.i));
});
panelContent.addEventListener("mouseover", (e) => {
  const li = e.target.closest(".nearby li");
  setLinkHover(li ? Number(li.dataset.i) : null);
});
panelContent.addEventListener("mouseleave", () => setLinkHover(null));

// clicking a thumbnail swaps the main photo
panelContent.addEventListener("click", (e) => {
  const b = e.target.closest(".ph-thumbs button");
  if (!b || currentIndex === null) return;
  const p = SITE_PHOTOS[String(sites[currentIndex].id)][Number(b.dataset.n)];
  const fig = panelContent.querySelector(".ph-main");
  fig.querySelector("img").src = p.src;
  fig.querySelector("figcaption").innerHTML = `Photo: <a href="${p.page}" target="_blank" rel="noopener">${p.by}</a> · ${p.lic} · Wikimedia Commons`;
  panelContent.querySelectorAll(".ph-thumbs button").forEach((x) => x.classList.toggle("on", x === b));
});

// 100 m and 1,000 m circles around the selected site
let rings = [];
function showRings(site) {
  rings.forEach((r) => r.remove());
  rings = [];
  if (!site) return;
  const bR = (site.setting && site.setting.coverage_class !== "none" && site.setting.building_radius_m) || 1000;
  const specs = [{ radius: 1000, color: "#c8a464", weight: 2, opacity: 0.95, fill: false }];
  if (bR > 1000) specs.push({ radius: bR, color: "#16212b", weight: 1, dashArray: "2 6", fill: false });
  specs.push({ radius: 100, color: "#16212b", weight: 1.2, fillColor: "#c8a464", fillOpacity: 0.12 });
  // the circles grow out from the centre
  specs.forEach(({ radius, ...style }) => {
    const c = L.circle(site.coords, { ...style, radius: 1, interactive: false }).addTo(map);
    rings.push(c);
    animate(900, (t) => c.setRadius(Math.max(1, radius * t)));
  });
}

function renderPanel(site) {
  const idx = sites.indexOf(site);
  // free photos from Wikimedia Commons (photos.js); no gallery when there are none
  const photos = (typeof SITE_PHOTOS !== "undefined" && SITE_PHOTOS[String(site.id)]) || [];
  const credit = (p) => `Photo: <a href="${p.page}" target="_blank" rel="noopener">${p.by}</a> · ${p.lic} · Wikimedia Commons`;
  const imagesHtml = photos.length ? `
      <figure class="ph-main"><img src="${photos[0].src}" alt="${site.name}" /><figcaption>${credit(photos[0])}</figcaption></figure>
      ${photos.length > 1 ? `<div class="ph-thumbs">${photos.map((p, n) =>
        `<button type="button" class="${n ? "" : "on"}" data-n="${n}"><img src="${p.src}" alt="" loading="lazy" /></button>`).join("")}</div>` : ""}` : "";

  panelContent.innerHTML = `
    <h2 class="site-name">${site.name}</h2>
    <div class="site-meta">${site.category} &middot; ${site.year} &middot; site ${toBn(site.order)} of ${toBn(sites.length)}</div>
    <div class="site-tags">
      <span class="tag tag-era" style="background:${ERA_COLORS[site.era] || "#8a8178"};color:#fffaf0">${site.era}</span>
      <span class="tag tag-status ${statusClass(site.status_key)}">${site.status}</span>
    </div>
    ${imagesHtml ? `<div class="site-gallery">${imagesHtml}</div>` : ""}
    <p class="site-desc">${site.description}</p>
    ${typeof bookHtml === "function" ? bookHtml(site) : ""}
    ${nextStopHtml(idx)}
    ${nearbyHtml(idx)}
    ${settingHtml(site)}
  `;

  // index bars fill from 0 for a new site, directly on redraw
  const bars = panelContent.querySelectorAll(".bar div[data-w]");
  const fill = () => bars.forEach((b) => { b.style.width = `${b.dataset.w}%`; });
  if (panelContent.classList.contains("fresh") && !REDUCED_MOTION) {
    requestAnimationFrame(() => requestAnimationFrame(fill));
  } else {
    fill();
  }
}

function highlightMarker(idx) {
  sites.forEach((s, i) => {
    markers[s.id].setIcon(makeIcon(s, i === idx ? "active" : undefined));
  });
}

let freshTimer = null;

function openSite(idx) {
  currentIndex = idx;
  const site = sites[idx];
  history.replaceState(null, "", `#${site.order}`); // shareable link

  // restart the step-by-step reveal of the panel content
  clearTimeout(freshTimer);
  panelContent.classList.remove("fresh");
  void panelContent.offsetWidth;
  panelContent.classList.add("fresh");
  freshTimer = setTimeout(() => panelContent.classList.remove("fresh"), 1000);
  panelContent.scrollTop = 0;
  panel.scrollTop = 0;

  focusOn(idx);
  renderPanel(site);
  panel.classList.remove("hidden");
  highlightMarker(idx);
  showRings(site);
  // fly smoothly to the site, at a zoom that shows the 1 km area
  const z = Math.max(map.getZoom(), 15);
  // with the panel open on the right, centre the site in the visible map
  let target = L.latLng(site.coords);
  const panelW = panel.offsetWidth;
  if (window.innerWidth > 700 && panelW) {
    target = map.unproject(map.project(target, z).add([panelW / 2, 0]), z);
  }
  if (REDUCED_MOTION) map.setView(target, z);
  else map.flyTo(target, z, { duration: 1.1 });

  prevBtn.disabled = idx === 0;
  nextBtn.disabled = idx === sites.length - 1;
}

closeBtn.addEventListener("click", () => {
  panel.classList.add("hidden");
  showRings(null);
  clearFocus();
  if (currentIndex !== null) highlightMarker(-1);
  currentIndex = null;
});

prevBtn.addEventListener("click", () => {
  if (currentIndex > 0) openSite(currentIndex - 1);
});

nextBtn.addEventListener("click", () => {
  if (currentIndex < sites.length - 1) openSite(currentIndex + 1);
});

// ---- Measure-distance mode: click any two markers to see distance between them ----
const measureToggleBtn = document.getElementById("measure-toggle");
const measureResultBox = document.getElementById("measure-result");
const measureResultText = document.getElementById("measure-result-text");
const measureClearBtn = document.getElementById("measure-clear");

let measureMode = false;
let measureSelection = []; // up to 2 site indices
let measureLine = null;
let measureRequestId = 0; // guards against out-of-order async responses

function resetMeasureMarkerIcons() {
  sites.forEach((s, i) => {
    markers[s.id].setIcon(
      makeIcon(s, measureSelection.includes(i) ? "measure-selected" : undefined)
    );
  });
}

function clearMeasurement() {
  measureSelection = [];
  if (measureLine) {
    measureLine.remove();
    measureLine = null;
  }
  measureResultBox.classList.add("hidden");
  resetMeasureMarkerIcons();
}

function setMeasureMode(on) {
  measureMode = on;
  measureToggleBtn.classList.toggle("active", on);
  measureToggleBtn.textContent = on ? "✕ Stop measuring" : "📏 Measure distance";

  if (on) {
    // Measuring and the site panel are separate modes — close the panel while measuring
    panel.classList.add("hidden");
    showRings(null);
    clearFocus();
    currentIndex = null;
  } else {
    clearMeasurement();
  }
}

async function handleMeasureClick(idx) {
  if (measureSelection.includes(idx)) return; // ignore re-click on an already-picked marker

  if (measureSelection.length === 2) {
    // Start a fresh pair
    clearMeasurement();
  }

  measureSelection.push(idx);
  resetMeasureMarkerIcons();

  if (measureSelection.length < 2) {
    measureResultText.textContent = `"${sites[idx].name}" selected — click another marker to measure the distance.`;
    measureResultBox.classList.remove("hidden");
    measureClearBtn.textContent = "Cancel";
    return;
  }

  // Two points picked — fetch the walking distance between them
  const [aIdx, bIdx] = measureSelection;
  const siteA = sites[aIdx];
  const siteB = sites[bIdx];
  const requestId = ++measureRequestId;

  measureResultText.textContent = `Calculating distance: ${siteA.name} ↔ ${siteB.name}…`;
  measureResultBox.classList.remove("hidden");
  measureClearBtn.textContent = "Clear";

  let result;
  try {
    result = await fetchWalkingRoute(siteA.coords, siteB.coords);
  } catch (err) {
    result = {
      distanceM: haversineMeters(siteA.coords, siteB.coords),
      durationS: null,
      geometry: null
    };
  }

  if (requestId !== measureRequestId) return; // a newer measurement started; discard this result

  if (measureLine) measureLine.remove();
  measureLine = L.polyline(result.geometry || [siteA.coords, siteB.coords], {
    color: "#2563eb",
    weight: 4,
    opacity: 0.85,
    dashArray: result.geometry ? null : "6 6"
  }).addTo(map);
  map.fitBounds(measureLine.getBounds(), { padding: [60, 60] });

  const label = result.geometry ? "Walking distance" : "Straight-line distance";
  measureResultText.textContent = `${label}: ${formatDistance(result.distanceM)}${formatDuration(
    result.distanceM // Replaced durationS with distanceM here as well
  )} — ${siteA.name} ↔ ${siteB.name}`;
}

measureToggleBtn.addEventListener("click", () => setMeasureMode(!measureMode));

document.getElementById("color-mode").addEventListener("change", (e) => {
  colorMode = e.target.value;
  renderLegend();
  playMarkerWave(); // markers ripple in again with the new colours
  if (measureMode) resetMeasureMarkerIcons();
  else highlightMarker(currentIndex === null ? -1 : currentIndex);
});
measureClearBtn.addEventListener("click", () => clearMeasurement());

// Open the first site by default so visitors see how it works
// #41 (or Bangla digits) in the URL opens that site, otherwise the first
function siteFromHash() {
  const raw = decodeURIComponent(location.hash.slice(1)).replace(/[\u09E6-\u09EF]/g, (d) => d.charCodeAt(0) - 0x09E6);
  const n = parseInt(raw, 10);
  const i = sites.findIndex((s) => s.order === n);
  return i >= 0 ? i : null;
}
window.addEventListener("hashchange", () => {
  const i = siteFromHash();
  if (i !== null && i !== currentIndex) openSite(i);
});
// #story, #timeline etc. are opened by stories-ui.js; the first site is still ready on the map
if (/^#(story|timeline|legends|sources|three)/.test(location.hash)) {
  const keep = location.hash;
  openSite(0);
  history.replaceState(null, "", keep);
} else {
  openSite(siteFromHash() ?? 0);
}
