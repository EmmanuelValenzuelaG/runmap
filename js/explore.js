import {
  store
} from './store.js';
import {
  types,
  levels,
  esc,
  km,
  toast,
  instant
} from './utils.js';
import {
  icon,
  card
} from './ui.js';
import {
  drawMap,
  locate
} from './map.js';
const blank = {
  text: '',
  type: '',
  level: '',
  startDate: '',
  endDate: '',
  minKm: '',
  maxKm: '',
  price: '',
  radius: '',
  order: 'date'
};
let filters = {
    ...blank
  },
  position = null,
  month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function matches(e) {
  const f = filters;
  return (!f.text || fold([e.title, e.description, e.city, e.city === 'Ciudad de México' ? 'CDMX' : '', e.country, e.meeting, e.type].join(' ')).includes(fold(f.text))) && (!f.type || e.type === f.type) && (!f.level || e.level === f.level) && (!f.startDate || e.date >= f.startDate) && (!f.endDate || e.date <= f.endDate) && (!f.minKm || e.distance >= +f.minKm) && (!f.maxKm || e.distance <= +f.maxKm) && (!f.price || (f.price === 'free' ? e.price === 0 : e.price > 0)) && (!f.radius || position && km(position, e.point) <= +f.radius)
}
const opt = (v, label, selected) => `<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(label)}</option>`;

function dialog(root, field) {
  const d = document.createElement('dialog');
  d.className = 'filter-dialog';
  d.innerHTML = `<form><div class="dialog-head"><h2>Filtrar eventos</h2><button type="button" class="close" aria-label="Cerrar">×</button></div><div class="fields"><label>Desde<input type="date" name="startDate" value="${esc(filters.startDate)}"></label><label>Hasta<input type="date" name="endDate" value="${esc(filters.endDate)}"></label><label>Distancia mínima (km)<input type="number" min="0" step="any" name="minKm" value="${esc(filters.minKm)}"></label><label>Distancia máxima (km)<input type="number" min="0" step="any" name="maxKm" value="${esc(filters.maxKm)}"></label><label>Precio<select name="price">${[['','Cualquier precio'],['free','Gratis'],['paid','De pago']].map(([v,t])=>opt(v,t,filters.price)).join('')}</select></label><label>Cerca de mí (radio en km)<input placeholder="Sin límite" min="0.1" step="any" type="number" name="radius" value="${esc(filters.radius)}"></label></div><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="clear">Limpiar filtros</button><button class="primary">Aplicar filtros</button></div></form>`;
  root.append(d);
  d.showModal();
  if (field) d.querySelector('[name=startDate]').focus();
  d.onclose = () => d.remove();
  d.querySelector('.close').onclick = () => d.close();
  d.querySelector('.clear').onclick = () => {
    filters = {
      ...blank
    };
    d.close();
    renderExplore(root, modeFromHash())
  };
  d.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    try {
      if (f.endDate && f.startDate > f.endDate) throw Error('Revisa el orden de las fechas.');
      if (f.maxKm && +f.minKm > +f.maxKm) throw Error('Revisa el rango de distancias.');
      if (f.radius && !position) position = await locate();
      Object.assign(filters, f);
      d.close();
      renderExplore(root, modeFromHash())
    } catch (e) {
      d.querySelector('.form-error').textContent = e.message
    }
  }
}
const modeFromHash = () => location.hash === '#/mapa' ? 'map' : location.hash === '#/calendario' ? 'calendar' : 'list';

function calendar(root, events, refresh) {
  const year = month.getFullYear(),
    m = month.getMonth(),
    offset = (month.getDay() + 6) % 7,
    days = new Date(year, m + 1, 0).getDate();
  const now = new Date(), todayKey = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  let cells = '';
  for (let i = 0; i < Math.ceil((offset + days) / 7) * 7; i++) {
    const day = i - offset + 1,
      date = [year, String(m + 1).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
    cells += day < 1 || day > days ? '<div class="cal-empty"></div>' : `<div class="cal-day${date===todayKey?' today':''}"><span>${day}</span>${events.filter(e=>e.date===date).map(e=>`<a class="t${types.indexOf(e.type)}" href="#/evento/${encodeURIComponent(e.id)}">${esc(e.start)} · ${esc(e.title)}</a>`).join('')}</div>`;
  }
  root.innerHTML = `<section class="calendar"><div class="month"><button aria-label="Mes anterior">${icon('back')}</button><h2>${month.toLocaleDateString('es',{month:'long',year:'numeric'})}</h2><button aria-label="Mes siguiente">${icon('next')}</button></div><div class="cal-grid">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(v=>'<b>'+v+'</b>').join('')}${cells}</div></section>`;
  root.querySelectorAll('button').forEach((b, i) => b.onclick = () => {
    month = new Date(year, m + (i ? 1 : -1), 1);
    refresh()
  })
}
export async function renderExplore(root, mode) {
  const events = await store.events();
  if (!root.isConnected) return;
  const cities = [...new Set(events.map(e => e.city))],
    totalKm = Math.round(events.reduce((t, e) => t + (+e.distance || 0), 0)),
    next = [...events].sort((a, b) => instant(a.date, a.start, a.timezone) - instant(b.date, b.start, b.timezone)).find(e => instant(e.date, e.start, e.timezone) > Date.now()),
    ticker = events.map(e => `<span>${esc(e.city)}</span><i>${esc(e.title)}</i>`).join('');
  root.innerHTML = (mode === 'list' ? `<section class="hero"><svg class="lanes" viewBox="0 0 800 600" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="3">${[0,1,2,3,4,5,6,7].map(k=>{const r=150+k*78;return `<path d="M${830-r} 640 A${r} ${r} 0 0 1 830 ${640-r}" opacity="${(.7-k*.06).toFixed(2)}"/>`}).join('')}</g><g fill="#fff" font-family="Big Shoulders Display,sans-serif" font-weight="900" font-size="34" text-anchor="middle" opacity=".85">${[1,2,3,4].map(k=>`<text x="${830-(150+k*78)+39}" y="590">${k}</text>`).join('')}</g></svg><div class="hero-copy"><div class="hero-kicker">Comunidad de running · temporada ${new Date().getFullYear()}</div><h1>Corre con<br><em>tu gente.</em></h1><p>Encuentra salidas, entrenamientos y carreras cerca de ti, o arma la tuya con ruta, horario y formulario propio.</p><div class="hero-cta"><a class="hero-button" href="#/mapa">${icon('map',18)} Explorar el mapa</a><a class="hero-ghost" href="#/crear">${icon('plus',18)} Organizar evento</a></div><dl class="hero-stats"><div><dt>Eventos</dt><dd>${events.length}</dd></div><div><dt>Ciudades</dt><dd>${cities.length}</dd></div><div><dt>Km de rutas</dt><dd>${totalKm}</dd></div></dl></div><figure class="hero-photo"><img src="assets/hero.jpg" alt="Corredor en un sendero de montaña"><figcaption>${icon('pin',14)} Cordillera de los Andes</figcaption>${next?`<a class="hero-next" href="#/evento/${encodeURIComponent(next.id)}"><small>Próxima salida</small><b>${esc(next.title)}</b><span>${esc(new Date(next.date+'T12:00:00').toLocaleDateString('es',{weekday:'short',day:'numeric',month:'short'}))} · ${esc(next.start)} · ${esc(next.city)}</span></a>`:''}</figure></section><div class="ticker" aria-hidden="true"><div class="ticker-track">${ticker}${ticker}</div></div>` : '') + `<section class="explore" id="eventos"><div class="section-head"><div><div class="overline">Explorador</div><h2>${mode==='calendar'?'Calendario de eventos':mode==='map'?'Mapa de eventos':'Próximos eventos'}</h2></div><div class="view-switch" aria-label="Vista de eventos">${[['list','grid','Lista','#/'],['map','map','Mapa','#/mapa'],['calendar','calendar','Calendario','#/calendario']].map(([v,i,t,h])=>`<a href="${h}" class="${v===mode?'active':''}" ${v===mode?'aria-current="page"':''}>${icon(i,16)} ${t}</a>`).join('')}</div></div><div class="filters"><label class="searchbox">${icon('search')}<input name="text" type="search" aria-label="Buscar eventos" placeholder="Buscar evento o ciudad…" value="${esc(filters.text)}"></label><label class="select-filter">${icon('run')}<select aria-label="Tipo de actividad" name="type">${opt('','Tipo de actividad',filters.type)+types.map(t=>opt(t,t,filters.type)).join('')}</select></label><label class="select-filter">${icon('level')}<select aria-label="Nivel" name="level">${opt('','Todos los niveles',filters.level)+levels.map(t=>opt(t,t,filters.level)).join('')}</select></label><button class="dates">${icon('calendar')} Fechas</button><button class="extra">${icon('filter')} Más filtros</button></div><div class="results-line"><span class="count" role="status"></span><label>Ordenar por <select name="order" aria-label="Ordenar eventos">${opt('date','Fecha',filters.order)+opt('near','Cercanía',filters.order)}</select></label></div><div class="results"></div></section>`;
  const refresh = () => {
    const arr = events.filter(matches).sort((a, b) => filters.order === 'near' && position ? km(position, a.point) - km(position, b.point) : instant(a.date, a.start, a.timezone) - instant(b.date, b.start, b.timezone));
    root.querySelector('.count').textContent = arr.length + (arr.length === 1 ? ' evento disponible' : ' eventos disponibles');
    const out = root.querySelector('.results');
    if (mode === 'map') drawMap(out, arr);
    else if (mode === 'calendar') calendar(out, arr, refresh);
    else out.innerHTML = arr.length ? '<div class="cards">' + arr.map(card).join('') + '</div>' : '<div class="empty"><h3>No encontramos eventos</h3><p>Prueba con otra ciudad o ajusta los filtros.</p><button>Limpiar filtros</button></div>';
    out.querySelector('.empty button')?.addEventListener('click', () => {
      filters = {
        ...blank
      };
      renderExplore(root, mode)
    });
    const active = Object.keys(blank).filter(k => !['text', 'level', 'type', 'order'].includes(k) && filters[k]).length;
    root.querySelector('.extra').innerHTML = icon('filter') + ' Más filtros' + (active ? ' (' + active + ')' : '');
  };
  root.querySelector('.dates').onclick = () => dialog(root, true);
  root.querySelector('.extra').onclick = () => dialog(root, false);
  root.querySelector('[name=text]').oninput = e => {
    filters.text = e.target.value;
    refresh()
  };
  for (const name of ['type', 'level', 'order']) root.querySelector('[name=' + name + ']').onchange = async e => {
    const el = e.target;
    try {
      if (el.value === 'near' && !position) position = await locate();
      filters[name] = el.value;
      refresh()
    } catch (err) {
      toast(err.message);
      el.value = filters[name]
    }
  };
  refresh()
}
