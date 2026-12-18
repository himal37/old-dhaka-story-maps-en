# Dhaka Heritage Map

An interactive web map of 80 historic buildings and heritage sites in Dhaka, Bangladesh, built as an urban planning portfolio project. (A Bangla edition of the same site also exists.)

## What it shows

- **Map:** every site coloured by era, with a focus view showing nearby heritage within 1 km and walking links along real streets, coloured by street width in feet.
- **Planning indicators:** fire risk (fire-station reach along the road network, how fast a fire could spread, hazardous uses, water sources) and development pressure around each site, shown only as area summaries.
- **Story of Dhaka:** eight chapters on the city's history, from the origin of its name to the modern city, linked to the sites on the map.
- **Timeline and Legends:** dated events and folk stories, each tied to the map.
- **3D view:** building height and density around each heritage site as 50 m grid columns (cell averages only; cells with fewer than 5 buildings removed), built with MapLibre.
- **From the books:** facts for each site, with book and page references.

## Methods in brief

- **Surroundings:** a 1 km circle around every site, from the DAP physical feature survey (buildings, roads, bridges, footpaths, water bodies, fire stations). The survey is private, so only per-site summaries are published.
- **Fire risk:** four parts, each scored 0–100 across the 80 sites and averaged:
  1. *Reach*: drive from the nearest of 27 fire stations along roads at least 20 ft (6 m) wide, then the distance along lanes to the site; share of buildings more than 100 m from a wide road; share of lanes under 10 ft.
  2. *Spread*: building ground coverage within 1 km and within 100 m; share of katcha and semi-pucca structures.
  3. *Hazard*: share of factories, godowns, plastics, chemical and fuel buildings; petrol/CNG stations, gas and power sub-stations and oil depots within 1 km.
  4. *Water*: distance to the nearest pond, lake, canal or river; share of buildings with no water within 200 m.

  Distances are measured along the road network on a 5 m grid. The 20 ft, 100 m and 200 m thresholds are assumptions to be checked against Fire Service and Civil Defence / BNBC guidance.
- **Development pressure:** average floors, share of buildings of 6+ floors and share built in the last 10 years.

## Sources

The history text is original writing in our own words, based on these Bangla books (page numbers are cited for every fact; the English text is our translation of our own notes):

- Ahmad Hasan Dani, *Kaler Sakshi Dhaka* (Bangla translation by Abu Jafar of *Dacca: A Record of Its Changing Fortunes*, 1956)
- Muntassir Mamoon, *Dhaka Samagra*, volumes 1 and 2
- Nazir Hossain, *Kingbodontir Dhaka*

No passages are copied from the books.

Photos come from Wikimedia Commons under free licences (Public domain, CC0, CC BY, CC BY-SA). Each photo is credited in the site panel and on the Sources page.

Map data © OpenStreetMap contributors. Built with Leaflet and MapLibre GL.

## Running it

It is a static site with no build step. Open `index.html` through any web server, or host it with GitHub Pages: **Settings → Pages → Branch: main, / (root)**.
