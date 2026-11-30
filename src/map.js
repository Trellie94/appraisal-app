// ---------- Map view: Leaflet + OpenStreetMap ----------
// Each development can carry lat / lng. The home page shows them as pins; the development window sets the pin.
let listMode = 'board', query = '', openPin = null, mainMap = null, pick = null;
try { if (localStorage.getItem('appraisal-list-mode') === 'map') listMode = 'map'; } catch (e) {}
const hasMap = () => typeof L !== 'undefined';
const placed = d => typeof d.lat === 'number' && typeof d.lng === 'number' && isFinite(d.lat) && isFinite(d.lng);
const searchText = d => ((d.name || '') + ' ' + (d.address || '')).toLowerCase();
const matches = d => !query || searchText(d).includes(query);
const devName = d => d.name || 'Untitled Development';
const short = (c, v) => { const a = Math.abs(v); return `${v < 0 ? '-' : ''}${esc(c)} ${a >= 1e6 ? fmtN(a / 1e6, 2) + 'm' : a >= 1e4 ? fmtN(a / 1e3, 0) + 'k' : fmtN(a)}`; };

// Headline figures come from the latest (last added) appraisal of a development.
function headline(d) {
  const a = d.appraisals[d.appraisals.length - 1]; if (!a) return null;
  try { return { a, c: Engine.compute(a) }; } catch (e) { return null; }
}
function statsHtml(d) {
  const h = headline(d); if (!h) return '<div class="small muted nostats">No appraisal yet</div>';
  const { a, c } = h, cell = (l, v, neg) => `<div><span>${l}</span><b class="${neg ? 'neg' : ''}">${v}</b></div>`;
  return `<div class="stats">${cell('GDV', short(a.currency, c.gdv))}${cell('Profit', short(a.currency, c.profit), c.profit < 0)}
    ${cell('On cost', fmtN(c.profitOnCost, 1) + '%', c.profit < 0)}${cell('ROE', c.roe == null ? 'n/a' : fmtN(c.roe, 0) + '%', c.profit < 0)}</div>`;
}
function popupHtml(d) {
  return `<div class="pop"><h3>${esc(devName(d))}</h3><div class="small muted">${esc(d.address)}</div>${statsHtml(d)}
    ${d.appraisals.length > 1 ? '<div class="small muted">Figures from the latest appraisal.</div>' : ''}
    <div class="aps">${d.appraisals.map(a => `<button class="link" data-act="openAp" data-dev="${d.id}" data-id="${a.id}">${esc(a.title)} &rarr;</button>`).join('')
      || `<button class="link" data-act="addAppraisal" data-id="${d.id}">+ Add appraisal</button>`}</div>
    <button class="link small" data-act="openDev" data-id="${d.id}">Site details</button></div>`;
}

const tiles = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
const pinIcon = () => L.divIcon({ className: 'pin', iconSize: [26, 36], iconAnchor: [13, 36], popupAnchor: [0, -32],
  html: '<svg viewBox="0 0 26 36" width="26" height="36"><path d="M13 0C5.8 0 0 5.8 0 13c0 9.4 13 23 13 23s13-13.6 13-23C26 5.8 20.2 0 13 0z" fill="#0f766e" stroke="#fff" stroke-width="1.5"/><circle cx="13" cy="13" r="4.5" fill="#fff"/></svg>' });
const CAPE = [[-34.2, 18.3], [-33.75, 18.9]]; // Cape Town suburbs: Cape Peninsula to Melkbosstrand, Atlantic seaboard to Somerset West
const START = { at: [-33.96, 18.6], zoom: 10 }; // Cape Town, where the pin-placement map starts for a site with no pin
let goCape = false;
const GEO_BOX = '18.2,-33.4,19.15,-34.45'; // address lookup area (west,north,east,south): Cape Town metro out to Paarl, Stellenbosch and Gordon's Bay

// Suburb outlines: City of Cape Town Official Planning Suburbs, prepared by tools/suburbs.py.
// The file is only fetched the first time the layer is switched on.
const SUBURB_STYLE = { color: '#475569', weight: 1, opacity: 0.8, fillColor: '#0f766e', fillOpacity: 0.03 };
const haText = ha => ha >= 100 ? fmtN(ha / 100, 2) + ' km²' : fmtN(ha, 1) + ' ha';
function suburbLayer() {
  const layer = L.geoJSON(null, { renderer: L.canvas({ padding: 0.3 }), style: SUBURB_STYLE, attribution: 'Suburbs: City of Cape Town',
    onEachFeature: (f, l) => {
      l.bindTooltip(`<b>${esc(f.properties.n)}</b><br>${haText(f.properties.ha)}`, { sticky: true, direction: 'top', opacity: 0.95 });
      l.on('mouseover', () => l.setStyle({ weight: 2.5, color: '#0f766e', fillOpacity: 0.15 }));
      l.on('mouseout', () => layer.resetStyle(l));
    } });
  let asked = false;
  layer.on('add', () => {
    if (asked) return; asked = true;
    fetch('/data/suburbs.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => layer.addData(d))
      .catch(() => { asked = false; box = { msg: 'The suburb outlines could not be loaded. Switch the layer off and on to try again.' }; render(); });
  });
  return layer;
}

function ensureMain() {
  if (mainMap) return mainMap;
  const el = document.createElement('div'); el.className = 'mapbox';
  const map = L.map(el).setView(START.at, START.zoom);
  tiles().addTo(map);
  const sites = L.layerGroup().addTo(map);
  const suburbs = suburbLayer();
  // Layer control: later overlays (e.g. price per m² by suburb) are added here.
  L.control.layers(null, { 'Appraised sites': sites, 'Suburbs': suburbs }, { collapsed: false }).addTo(map);
  mainMap = { el, map, sites, suburbs, fitted: false, busy: false };
  map.on('overlayadd overlayremove', e => { if (e.layer === suburbs) { try { localStorage.setItem('appraisal-suburbs', e.type === 'overlayadd' ? '1' : ''); } catch (x) {} } });
  let on = false; try { on = !!localStorage.getItem('appraisal-suburbs'); } catch (x) {}
  if (on) suburbs.addTo(map);
  map.on('popupclose', () => { if (!mainMap.busy) openPin = null; });
  return mainMap;
}
function syncPins(refit) {
  const m = mainMap; if (!m || !DB) return;
  const list = DB.developments.filter(d => placed(d) && matches(d));
  m.busy = true; m.sites.clearLayers();
  list.forEach(d => {
    const mk = L.marker([d.lat, d.lng], { icon: pinIcon(), title: devName(d) }).bindPopup(popupHtml(d), { minWidth: 250, maxWidth: 300, autoPan: openPin !== d.id });
    mk.on('popupopen', () => { openPin = d.id; });
    mk.addTo(m.sites);
    if (openPin === d.id && m.map.hasLayer(m.sites)) mk.openPopup();
  });
  m.busy = false;
  if (list.length && refit) m.map.fitBounds(L.latLngBounds(list.map(d => [d.lat, d.lng])).pad(0.25), { maxZoom: 15 });
}

function setLoc(id, lat, lng, recentre) {
  const d = dev(id); if (!d) return;
  d.lat = Math.round(lat * 1e6) / 1e6; d.lng = Math.round(lng * 1e6) / 1e6;
  if (pick && recentre) pick.recentre = true;
  save(); render();
}
function mountPick(slot, d) {
  if (!pick || pick.id !== d.id) {
    if (pick) pick.map.remove();
    const el = document.createElement('div'); el.className = 'mapbox pickmap';
    const map = L.map(el); tiles().addTo(map);
    pick = { id: d.id, el, map, marker: null, viewSet: false, recentre: false };
    map.on('click', e => { if (modal) modal.geo = ''; setLoc(d.id, e.latlng.lat, e.latlng.lng); });
  }
  slot.replaceWith(pick.el); pick.map.invalidateSize();
  if (placed(d)) {
    if (!pick.marker) {
      pick.marker = L.marker([d.lat, d.lng], { icon: pinIcon(), draggable: true }).addTo(pick.map);
      pick.marker.on('dragend', () => { const p = pick.marker.getLatLng(); if (modal) modal.geo = ''; setLoc(pick.id, p.lat, p.lng); });
    } else pick.marker.setLatLng([d.lat, d.lng]);
  } else if (pick.marker) { pick.marker.remove(); pick.marker = null; }
  if (!pick.viewSet || pick.recentre) {
    if (placed(d)) pick.map.setView([d.lat, d.lng], 16);
    else if (mainMap && mainMap.fitted) pick.map.setView(mainMap.map.getCenter(), mainMap.map.getZoom());
    else pick.map.setView(START.at, START.zoom);
    pick.viewSet = true; pick.recentre = false;
  }
}
// Called after every render: puts the long-lived map elements back into the fresh page.
function mountMaps() {
  if (!hasMap()) return;
  const slot = document.getElementById('mapslot');
  if (slot) { const m = ensureMain(); slot.replaceWith(m.el); m.map.invalidateSize(); syncPins();
    // The map always opens on Cape Town; "Show all sites" gives the wider view.
    if (goCape || !m.fitted) { if (goCape) m.map.closePopup(); m.map.fitBounds(CAPE); m.fitted = true; } }
  goCape = false;
  const ps = document.getElementById('pickslot');
  if (ps && modal && modal.type === 'dev' && dev(modal.id)) mountPick(ps, dev(modal.id));
  else if (pick) { pick.map.remove(); pick = null; }
}
async function findOnMap(id) {
  const d = dev(id); if (!d || !modal) return;
  if (!(d.address || '').trim()) { modal.geo = 'Enter the site address first.'; return render(); }
  modal.geo = 'Searching…'; render();
  let hit = null, msg;
  try {
    // Look in and around Cape Town first, then the rest of South Africa, then anywhere.
    const base = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(d.address);
    const tries = [['', base + '&countrycodes=za&viewbox=' + GEO_BOX + '&bounded=1'], ['Outside the Cape Town area. ', base + '&countrycodes=za'], ['Outside South Africa. ', base]];
    let note = '';
    for (const [n, url] of tries) {
      if (url !== tries[0][1]) await new Promise(ok => setTimeout(ok, 1100)); // the lookup service allows one request a second
      const j = await (await fetch(url)).json();
      if (Array.isArray(j) && j[0]) { hit = j[0]; note = n; break; }
    }
    msg = hit ? note + 'Found: ' + hit.display_name + '. Drag the pin to the exact site.' : 'No match for that address. Click the map to place the pin by hand.';
  } catch (e) { msg = 'Address lookup is unavailable. Click the map to place the pin by hand.'; }
  if (!modal || modal.id !== id) return;
  modal.geo = msg;
  if (hit && isFinite(+hit.lat) && isFinite(+hit.lon)) setLoc(id, +hit.lat, +hit.lon, true); else render();
}

function locationBlock(d) {
  if (!hasMap()) return '<p class="small muted">The map library did not load, so the pin cannot be set right now.</p>';
  const msg = (modal && modal.geo) || (placed(d) ? 'Pin set. Drag it, or click the map, to move it.' : 'No pin yet. Look up the address or click the map.');
  return `<div class="row gap small locrow"><button class="btn sm" data-act="findOnMap" data-id="${d.id}">Find on map</button><span class="muted grow">${esc(msg)}</span>
      ${placed(d) ? `<button class="link danger" data-act="clearLoc" data-id="${d.id}">Remove pin</button>` : ''}</div>
    <div id="pickslot" class="mapbox pickmap"></div>`;
}
function viewMap() {
  if (!hasMap()) return '<p class="muted" style="margin-top:20px">The map library did not load. Check the connection and reload the page.</p>';
  const un = DB.developments.filter(d => !placed(d)), n = DB.developments.length - un.length;
  return `<div id="mapslot" class="mapbox"></div>
    <div class="row gap small wrapr" style="margin-top:10px"><span class="muted">${n} of ${DB.developments.length} development${DB.developments.length === 1 ? '' : 's'} on the map.</span>
      ${n ? '<button class="link" data-act="fitAll">Show all sites</button>' : ''}</div>
    ${un.length ? `<div class="row gap small wrapr unplaced"><span class="muted">Not yet placed:</span>${un.map(d =>
      `<button class="chip" data-act="openDev" data-id="${d.id}" data-search="${esc(searchText(d))}" ${matches(d) ? '' : 'style="display:none"'}>${esc(devName(d))}</button>`).join('')}</div>` : ''}`;
}
