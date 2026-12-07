import {
  esc,
  types,
  toast
} from './utils.js';
import {
  icon,
  typeIcons
} from './ui.js';
let library;

function script(url) {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = url;
    el.onload = resolve;
    el.onerror = () => reject(new Error('No se pudo cargar el mapa.'));
    document.head.append(el)
  })
}
export async function loadMap() {
  if (!library) library = (async () => {
    if (!window.L) await script('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js');
    if (!window.L.markerClusterGroup) await script('https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js').catch(() => {});
    return window.L
  })().catch(e => {
    library = null;
    throw e
  });
  return Promise.race([library, new Promise((_, reject) => setTimeout(() => reject(new Error('El servicio de mapas no responde.')), 6500))]);
}
export function baseTiles(L) {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'rm-tiles',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
}
const cache = new Map();
let lastQuery = 0;
export async function searchPlaces(text) {
  const q = text.trim();
  if (q.length < 3) throw new Error('Escribe al menos tres caracteres.');
  const key = q.toLocaleLowerCase();
  if (cache.has(key)) return cache.get(key);
  if (Date.now() - lastQuery < 1100) throw new Error('Espera un momento antes de volver a buscar.');
  lastQuery = Date.now();
  const url = new URL(document.querySelector('meta[name="geocoder"]')?.content || 'https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: '5',
    'accept-language': 'es'
  });
  const response = await fetch(url, {
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('No se pudo consultar el buscador de lugares.');
  const places = (await response.json()).filter(p => Number.isFinite(+p.lat) && Number.isFinite(+p.lon));
  cache.set(key, places);
  return places;
}
export function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Tu navegador no ofrece geolocalización.'));
    navigator.geolocation.getCurrentPosition(p => resolve([p.coords.latitude, p.coords.longitude]), () => reject(new Error('No se pudo obtener tu ubicación. Revisa el permiso del navegador.')), {
      timeout: 12000,
      maximumAge: 120000
    })
  })
}
const activeMaps = new Map();
export function removeMapsWithin(root) {
  for (const [node, dispose] of activeMaps) if (root.contains(node)) dispose();
}
export function disposeMapWhenRemoved(map, node) {
  function dispose() {
    if (!activeMaps.delete(node)) return;
    observer.disconnect();
    map.remove();
  }
  activeMaps.set(node, dispose);
  const observer = new MutationObserver(() => {
    if (!node.isConnected) dispose();
  });
  observer.observe(document.body, { childList:true, subtree:true });
}

export async function drawMap(container, events) {
  removeMapsWithin(container);
  container.innerHTML = `<section class="map-box"><div class="map-tools"><form class="place-form"><label class="searchbox">${icon('search')}<input required minlength="3" aria-label="Lugar o dirección" placeholder="Buscar un lugar o dirección"></label><button>Buscar</button></form><button type="button" class="locate">${icon('target')} Mi ubicación</button></div><div class="place-results" aria-live="polite"></div><div class="map-canvas" role="region" aria-label="Mapa de los eventos">Cargando mapa…</div></section>`;
  const canvas = container.querySelector('.map-canvas');
  try {
    const L = await loadMap();
    if (!canvas.isConnected) return;
    canvas.textContent = '';
    const map = L.map(canvas, {
      scrollWheelZoom: false
    }).setView([-14, -65], 3);
    disposeMapWhenRemoved(map, canvas);
    baseTiles(L).addTo(map);
    const group = L.markerClusterGroup ? L.markerClusterGroup({
      iconCreateFunction: c => L.divIcon({
        html: '<b>' + c.getChildCount() + '</b>',
        className: 'cluster',
        iconSize: [36, 36]
      })
    }) : L.layerGroup();
    for (const e of events) {
      const i = types.indexOf(e.type);
      const marker = L.marker(e.point, {
        title: e.title,
        icon: L.divIcon({
          className: 'map-pin t' + i,
          html: icon(typeIcons[i], 20),
          iconSize: [34, 34]
        })
      });
      marker.bindPopup('<strong>' + esc(e.title) + '</strong><br>' + esc(e.type) + ' · ' + esc(e.city) + '<br><a href="#/evento/' + encodeURIComponent(e.id) + '">Ver evento</a>');
      group.addLayer(marker)
    }
    group.addTo(map);
    if (events.length) map.fitBounds(events.map(e => e.point), {
      padding: [30, 30],
      maxZoom: 14
    });
    let selected;

    function focus(point, label) {
      if (selected) selected.remove();
      selected = L.circleMarker(point, {
        radius: 9,
        color: '#2e3bff',
        fillOpacity: .8
      }).addTo(map);
      const tip = document.createElement('span');
      tip.textContent = label;
      selected.bindPopup(tip).openPopup();
      map.setView(point, 13)
    }
    container.querySelector('.locate').onclick = async () => {
      try {
        focus(await locate(), 'Mi ubicación')
      } catch (e) {
        toast(e.message)
      }
    };
    container.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const out = container.querySelector('.place-results');
      out.textContent = 'Buscando…';
      try {
        const places = await searchPlaces(ev.target.querySelector('input').value);
        out.replaceChildren();
        for (const p of places) {
          const b = document.createElement('button');
          b.textContent = p.display_name;
          b.onclick = () => {
            focus([+p.lat, +p.lon], p.display_name);
            out.replaceChildren()
          };
          out.append(b)
        }
        if (!places.length) out.textContent = 'No se encontraron lugares.'
      } catch {
        out.textContent = 'Búsqueda no disponible. Inténtalo de nuevo.'
      }
    };
  } catch {
    canvas.innerHTML = '<div><strong>Mapa sin conexión</strong><p>Comprueba tu conexión para cargar la cartografía.</p><a href="#/">Ver lista de eventos</a></div>';
    container.querySelectorAll('.map-tools button,.map-tools input').forEach(b => b.disabled = true)
  }
}
