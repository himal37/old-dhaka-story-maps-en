/*
  3D view: building height and density around the heritage sites.
  Data comes from grid3d.js: 50 m cell averages only, no single building.
  MapLibre and grid3d.js load only when this tab opens, so the main map stays light.
*/
(function () {
  const section = document.getElementById("view3d");
  let map3d = null, loading = null, popup = null, mode = "floors";

  const MODES = {
    floors: { label: "Average floors", idx: 4,
      stops: [[1, "#f1e4c3"], [3, "#e3b04b"], [5, "#d27a3e"], [7, "#c8553d"], [10, "#7a1f2b"]],
      legend: ["1–2", "3–4", "5–6", "7–9", "10+"] },
    far: { label: "Floor area ratio (FAR)", idx: 5,
      stops: [[0, "#f1e4c3"], [1, "#e3b04b"], [2, "#d27a3e"], [3, "#c8553d"], [4.5, "#7a1f2b"]],
      legend: ["under 1", "1–2", "2–3", "3–4.5", "4.5+"] },
    newer: { label: "Built in the last 10 years", idx: 7,
      stops: [[0, "#e8e1d3"], [0.1, "#e3b04b"], [0.25, "#d27a3e"], [0.4, "#c8553d"], [0.6, "#7a1f2b"]],
      legend: ["under 10%", "10–25%", "25–40%", "40–60%", "60%+"] },
  };
  const bn = (n) => String(n).replace(/\d/g, (d) => "0123456789"[d]);

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = fail;
      document.head.appendChild(s);
    });
  }
  function loadCss(href) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = href;
    document.head.appendChild(l);
  }

  function colorExpr() {
    const m = MODES[mode];
    const e = ["step", ["get", "v"], m.stops[0][1]];
    m.stops.slice(1).forEach(([v, c]) => e.push(v, c));
    return e;
  }

  function cellsGeojson() {
    const idx = MODES[mode].idx;
    return {
      type: "FeatureCollection",
      features: GRID3D.cells.map((c) => ({
        type: "Feature",
        properties: { h: c[4] * 3, v: c[idx], f: c[4], far: c[5], cov: c[6], nw: c[7] },
        geometry: { type: "Polygon", coordinates: [[[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]], [c[0], c[1]]]] },
      })),
    };
  }

  function sitesGeojson() {
    return {
      type: "FeatureCollection",
      features: sites.map((s) => {
        const [lat, lon] = s.coords;
        const dx = 9 / (111320 * Math.cos((lat * Math.PI) / 180)), dy = 9 / 110540;
        return {
          type: "Feature",
          properties: { order: s.order, name: s.name, color: ERA_COLORS[s.era] || "#8a8178" },
          geometry: { type: "Polygon", coordinates: [[[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy], [lon - dx, lat + dy], [lon - dx, lat - dy]]] },
        };
      }),
    };
  }

  function ring(lon, lat, r = 1000) {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * 2 * Math.PI;
      pts.push([lon + (r * Math.cos(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (r * Math.sin(a)) / 110540]);
    }
    return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts } };
  }

  function legendHtml() {
    const m = MODES[mode];
    return m.stops.map(([, c], i) => `<span><i style="background:${c}"></i>${m.legend[i]}</span>`).join("");
  }

  function panelHtml() {
    const opts = sites.slice().sort((a, b) => a.order - b.order)
      .map((s) => `<option value="${s.order}">${bn(s.order)}. ${s.name}</option>`).join("");
    return `
      <h2>Height pressure around heritage</h2>
      <p>Each column is a 50 × 50 m cell. Its height is the average number of floors of the buildings in that cell (3 m per floor). The tall gold-and-red markers are the heritage sites: you can see at a glance how tall and dense their surroundings have become.</p>
      <label>Colour by
        <select id="v3-mode">${Object.entries(MODES).map(([k, m]) => `<option value="${k}"${k === mode ? " selected" : ""}>${m.label}</option>`).join("")}</select>
      </label>
      <div class="v3-legend" id="v3-legend">${legendHtml()}</div>
      <label>Go to a site
        <select id="v3-site"><option value="">— choose a site —</option>${opts}</select>
      </label>
      <p class="v3-note">To rotate: right-click or Ctrl-drag. On a phone, rotate and tilt with two fingers.</p>
      <p class="v3-note">Privacy: only 50 m cell averages are shown, and only within 1 km of the sites. Cells with fewer than 5 buildings are left out. No single building's shape or data is here.</p>
      <p class="v3-note">Source: our own calculation from the building survey; basemap © OpenStreetMap.</p>`;
  }

  function flyToSite(order) {
    const s = sites.find((x) => x.order === order);
    if (!s || !map3d) return;
    const [lat, lon] = s.coords;
    map3d.getSource("ring").setData({ type: "FeatureCollection", features: [ring(lon, lat)] });
    map3d.flyTo({ center: [lon, lat], zoom: 15.6, pitch: 60, bearing: -25, duration: REDUCED_MOTION ? 0 : 2200 });
  }

  function build() {
    const panel = section.querySelector(".v3-panel");
    panel.innerHTML = panelHtml();
    map3d = new maplibregl.Map({
      container: "map3d",
      style: {
        version: 8,
        sources: {
          osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19,
            attribution: "© OpenStreetMap contributors" },
        },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#ebe5d9" } },
          { id: "osm", type: "raster", source: "osm",
            paint: { "raster-saturation": -0.7, "raster-brightness-max": 0.95, "raster-contrast": -0.15, "raster-opacity": 0.85 } },
        ],
      },
      center: [90.3985, 23.7175], zoom: 14.6, pitch: 58, bearing: -20, maxPitch: 75,
    });
    map3d.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

    map3d.on("load", () => {
      map3d.addSource("cells", { type: "geojson", data: cellsGeojson() });
      map3d.addLayer({ id: "cells", type: "fill-extrusion", source: "cells",
        paint: { "fill-extrusion-color": colorExpr(), "fill-extrusion-height": ["get", "h"],
          "fill-extrusion-opacity": 0.88, "fill-extrusion-vertical-gradient": true } });
      map3d.addSource("sites", { type: "geojson", data: sitesGeojson() });
      map3d.addLayer({ id: "sites", type: "fill-extrusion", source: "sites",
        paint: { "fill-extrusion-color": "#c8a464", "fill-extrusion-height": 70, "fill-extrusion-opacity": 0.95 } });
      map3d.addLayer({ id: "sites-cap", type: "fill-extrusion", source: "sites",
        paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-base": 70, "fill-extrusion-height": 80 } });
      map3d.addSource("ring", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map3d.addLayer({ id: "ring", type: "line", source: "ring",
        paint: { "line-color": "#16212b", "line-width": 2, "line-dasharray": [2, 2] } });

      popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "v3-pop", maxWidth: "260px" });
      map3d.on("mousemove", "cells", (e) => {
        const p = e.features[0].properties;
        map3d.getCanvas().style.cursor = "pointer";
        popup.setLngLat(e.lngLat).setHTML(
          `<b>50 m cell average</b><br>Average floors: ${bn(p.f)}<br>FAR: ${bn(p.far)}<br>Ground coverage: ${bn(Math.round(p.cov * 100))}%<br>Built in last 10 years: ${bn(Math.round(p.nw * 100))}%`).addTo(map3d);
      });
      map3d.on("mouseleave", "cells", () => { map3d.getCanvas().style.cursor = ""; popup.remove(); });
      map3d.on("click", "sites", (e) => {
        const p = e.features[0].properties;
        new maplibregl.Popup({ className: "v3-pop" }).setLngLat(e.lngLat)
          .setHTML(`<b>${bn(p.order)}. ${p.name}</b><br><a href="#${p.order}">See details on the map →</a>`).addTo(map3d);
      });
      map3d.on("mouseenter", "sites", () => { map3d.getCanvas().style.cursor = "pointer"; });

    });

    panel.addEventListener("change", (e) => {
      if (e.target.id === "v3-mode") {
        mode = e.target.value;
        map3d.getSource("cells").setData(cellsGeojson());
        map3d.setPaintProperty("cells", "fill-extrusion-color", colorExpr());
        panel.querySelector("#v3-legend").innerHTML = legendHtml();
      }
      if (e.target.id === "v3-site" && e.target.value) flyToSite(Number(e.target.value));
    });
  }

  window.show3D = function () {
    section.classList.remove("hidden");
    if (map3d) { map3d.resize(); return; }
    if (!loading) {
      section.querySelector(".v3-panel").innerHTML = `<h2>Loading the 3D view…</h2>`;
      loadCss("https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css");
      loading = Promise.all([loadScript("https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"), loadScript("grid3d.js")])
        .then(build)
        .catch(() => { section.querySelector(".v3-panel").innerHTML = `<h2>The 3D view could not load</h2><p>Check your internet connection and open the page again.</p>`; loading = null; });
    }
  };
  window.hide3D = function () { section.classList.add("hidden"); };
})();
