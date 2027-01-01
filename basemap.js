// Basemap: OpenFreeMap vector tiles (OpenStreetMap data, free, no key), drawn in
// our own old-paper palette instead of tinting a raster map with a CSS filter.
// Falls back to plain OpenStreetMap tiles if MapLibre or the style cannot load.

const BASEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const BASEMAP_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

// colours by layer id (first matching rule wins)
const PAPER = {
  ink: "#5b4630", halo: "#f3e8cd", water: "#a9c1b9", waterInk: "#4d6a66",
  rules: [
    [/^background$/, { "background-color": "#eee2c6" }],
    [/^water$/, { "fill-color": "#a9c1b9" }],
    [/^waterway/, { "line-color": "#9db7af" }],
    [/^park$/, { "fill-color": "#d8d7ad" }],
    [/^landcover_wood/, { "fill-color": "#d3d2a4" }],
    [/^landuse_residential/, { "fill-color": "#e9dcbe" }],
    [/^building/, { "fill-color": "#e1cfa8", "fill-outline-color": "#cbb68c" }],
    [/^road_(area_)?pier/, { "line-color": "#eee2c6", "fill-color": "#eee2c6" }],
    [/motorway.*casing/, { "line-color": "#bf9c66" }],
    [/motorway.*inner/, { "line-color": "#f2dcaa" }],
    [/motorway_subtle/, { "line-color": "#e2cfa4" }],
    [/major_casing/, { "line-color": "#cdb38a" }],
    [/major_inner/, { "line-color": "#fbf3df" }],
    [/major_subtle/, { "line-color": "#e5d5b2" }],
    [/^highway_minor/, { "line-color": "#f7efda" }],
    [/^highway_path/, { "line-color": "#e6d6b2" }],
    [/^tunnel.*casing/, { "line-color": "#d8c6a2" }],
    [/^tunnel.*inner/, { "line-color": "#efe4cc" }],
    [/^aeroway/, { "line-color": "#e8dcc0", "fill-color": "#ebe0c6" }],
    [/^railway.*dashline/, { "line-color": "#eee2c6" }],
    [/^railway/, { "line-color": "#b9a584" }],
    [/^boundary/, { "line-color": "#b09674" }]
  ]
};

function paintHeritageStyle(style) {
  style.layers.forEach((layer) => {
    const paint = (layer.paint = layer.paint || {});
    if (layer.type === "symbol") {
      const isWater = /water/.test(layer.id);
      paint["text-color"] = isWater ? PAPER.waterInk : PAPER.ink;
      paint["text-halo-color"] = PAPER.halo;
      return;
    }
    const rule = PAPER.rules.find(([re]) => re.test(layer.id));
    if (!rule) return;
    for (const [key, value] of Object.entries(rule[1])) {
      const kind = key.split("-")[0];
      if (kind === layer.type || (kind === "background" && layer.type === "background")) paint[key] = value;
    }
  });
  return style;
}

let heritageStylePromise = null;
function heritageStyle() {
  if (!heritageStylePromise) {
    heritageStylePromise = fetch(BASEMAP_STYLE_URL)
      .then((r) => { if (!r.ok) throw new Error("style"); return r.json(); })
      .then(paintHeritageStyle);
  }
  return heritageStylePromise;
}

// adds the basemap to a Leaflet map; options: { maxZoom, className }
function addHeritageBasemap(leafletMap, options = {}) {
  const fallback = () =>
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: options.maxZoom || 19, className: options.className,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(leafletMap);
  if (!window.maplibregl || !L.maplibreGL) return fallback();
  heritageStyle()
    .then((style) => {
      L.maplibreGL({ style, attribution: BASEMAP_ATTRIBUTION, className: options.className }).addTo(leafletMap);
    })
    .catch(fallback);
}
