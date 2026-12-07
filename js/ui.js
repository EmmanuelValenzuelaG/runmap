import {
  esc,
  types
} from './utils.js';
const paths = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2.5m0 2.5h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/>',
  map: '<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0z"/><circle cx="12" cy="10" r="2.4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  filter: '<path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  route: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M5 16v-3a3 3 0 0 1 3-3h7a3 3 0 0 0 3-3"/>',
  level: '<path d="M5 19v-3m6 3V10m6 9V5" stroke-width="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  trail: '<path d="m2 19 7-11 4 6 3-10 7 15z"/>',
  run: '<circle cx="16" cy="4" r="1.4"/><path d="m4 10 5-1 3-3 4 5 4 1m-8-4-3 6 5 3-1 5m-4-8-3 5H2"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  next: '<path d="m10 5 7 7-7 7"/>',
  flag: '<path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>'
};
export function icon(name, size = 18) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] || paths.run) + '</svg>'
}
export const typeIcons = ['run', 'trail', 'clock', 'route', 'run', 'flag', 'compass', 'route'];
export const typeNames = ['Running en ruta', 'Trail', 'Intervalos', 'Fondo largo', 'Recuperación', 'Competencia', 'Ciclismo', 'Caminata'];
export function safeImage(url) {
  if (/^assets\/event-[1-6]\.jpg$/.test(url)) return url;
  try {
    let u = new URL(url);
    if (['https:', 'http:'].includes(u.protocol)) return u.href
  } catch {}
  return 'assets/hero.jpg'
}
export function card(e) {
  const i = types.indexOf(e.type),
    d = new Date(e.date + 'T12:00:00'),
    n = v => Number(v).toLocaleString('es', {
      maximumFractionDigits: 1
    });
  const month = d.toLocaleString('es', { month: 'short' }).replace('.', ''),
    weekday = d.toLocaleString('es', { weekday: 'short' }).replace('.', '');
  return `<a class="event-card t${i}" href="#/evento/${encodeURIComponent(e.id)}"><div class="bib"><time datetime="${esc(e.date)}"><b>${String(d.getDate()).padStart(2,'0')}</b><small>${esc(month)}<br>${esc(weekday)}</small></time><span class="type">${icon(typeIcons[i],15)}${esc(typeNames[i]||e.type)}</span></div><div class="cover"><img src="${esc(safeImage(e.image))}" alt="" loading="lazy"><span class="price">${e.price?esc(new Intl.NumberFormat('es',{style:'currency',currency:e.currency||'USD'}).format(e.price)):'Gratis'}</span></div><div class="card-body"><h3>${esc(e.title)}</h3><div class="location">${icon('pin',15)}${esc(e.city)}, ${esc(e.country)}</div><div class="card-data"><span><b>${n(e.distance)}</b> km</span><span><b>${esc(e.start)}</b> h</span><span class="lvl">${esc(e.level)}</span></div></div><span class="card-go" aria-hidden="true">${icon('next',18)}</span></a>`;
}
