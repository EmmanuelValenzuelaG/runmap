import {
  esc,
  toast,
  instant,
  km
} from './utils.js';
import {
  store
} from './store.js';
import {
  loadMap, disposeMapWhenRemoved
} from './map.js';

const h = value => esc(String(value ?? ''));
const routeTo = (page, id) => '#/' + page + '/' + encodeURIComponent(id);
const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;

function cover(value) {
  if (!value) return '';
  if (/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(value)) return value;
  try {
    const url = new URL(value, document.baseURI);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function localDay(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  return ['year', 'month', 'day'].map(kind => parts.find(part => part.type === kind).value).join('-');
}

function dateLabel(e) {
  return new Intl.DateTimeFormat('es', {
    timeZone: e.timezone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(instant(e.date, e.start, e.timezone));
}

function mount(root) {
  const view = document.createElement('div');
  view.className = 'rd';
  view.innerHTML = '<p role="status">Cargando evento…</p>';
  root.replaceChildren(view);
  return view;
}

function message(view, title, detail, link = '#/', label = 'Explorar eventos') {
  view.innerHTML = '<section class="rd-card"><h1>' + h(title) + '</h1><p>' + h(detail) + '</p><a class="rd-btn" href="' + h(link) + '">' + h(label) + '</a></section>';
}

function capacity(e, stats) {
  if (Number(e.capacity) <= 0 || !e.capacity) return '<strong>Cupos ilimitados</strong>';
  const free = Math.max(0, e.capacity - stats.confirmed);
  return '<strong>' + free + ' de ' + h(e.capacity) + ' cupos disponibles</strong><progress max="' + h(e.capacity) + '" value="' + h(stats.confirmed) + '" aria-label="Cupos ocupados"></progress>';
}

function price(e) {
  if (!(Number(e.price) > 0)) return 'Gratis';
  try {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: e.currency || 'CLP'
    }).format(e.price);
  } catch {
    return h(e.price) + ' ' + h(e.currency);
  }
}

function choices(field) {
  return Array.isArray(field.options) ? field.options.map(String) : String(field.options || '').split(',').map(s => s.trim()).filter(Boolean);
}

function fieldHtml(f, i) {
  const name = 'q' + i;
  const label = h(f.label) + (f.required ? ' *' : '');
  const attr = 'name="' + name + '" ' + (f.required ? 'required' : '');
  if (['checkbox', 'boolean', 'consent'].includes(f.type) && !choices(f).length) return '<label class="rd-check"><input type="checkbox" ' + attr + '>' + label + '</label>';
  if (['multiselect', 'multi', 'checkboxes', 'checkbox'].includes(f.type)) return '<fieldset><legend>' + label + '</legend>' + choices(f).map(o => '<label class="rd-check"><input type="checkbox" name="' + name + '" value="' + h(o) + '">' + h(o) + '</label>').join('') + '</fieldset>';
  let input;
  if (choices(f).length || ['select', 'choice', 'radio'].includes(f.type)) input = '<select ' + attr + '><option value="">Selecciona una opción</option>' + choices(f).map(o => '<option>' + h(o) + '</option>').join('') + '</select>';
  else if (['textarea', 'longtext'].includes(f.type)) input = '<textarea maxlength="4000" ' + attr + '></textarea>';
  else input = '<input maxlength="1000" type="' + (['email', 'tel', 'number', 'date', 'time', 'url'].includes(f.type) ? f.type : 'text') + '" ' + attr + '>';
  return '<label>' + label + input + '</label>';
}

function signup(e, user, existing, stats) {
  const full = Number(e.capacity) > 0 && stats.confirmed >= e.capacity;
  const closed = instant(e.date, e.start, e.timezone).getTime() <= Date.now();
  if (existing) return '<p class="rd-status">' + (existing.status === 'waiting' ? 'Estás en lista de espera' : 'Tu inscripción está confirmada') + '</p><a href="#/perfil">Ver mi inscripción →</a>';
  if (closed) return '<p>Las inscripciones están cerradas.</p>';
  if (full && !e.waitlist) return '<p>Los cupos están agotados.</p>';
  if (!user) return '<a class="rd-btn" data-return href="#/ingresar">Ingresa para inscribirte</a>';
  return '<form class="rd-form" data-enroll>' + (e.fields || []).map(fieldHtml).join('') +
    (e.waiver ? '<label class="rd-check"><input name="waiver" type="checkbox" required><span>' + h(typeof e.waiver === 'string' ? e.waiver : 'Acepto el deslinde de responsabilidad del evento.') + '</span></label>' : '') +
    '<button class="rd-btn">' + (full ? 'Unirme a la lista de espera' : 'Inscribirme') + '</button><p role="alert" class="rd-error"></p></form>';
}

function countdown(node, start) {
  function update() {
    const seconds = Math.ceil((start - Date.now()) / 1000);
    if (seconds <= 0) {
      node.textContent = 'El evento ya comenzó';
      return;
    }
    const days = Math.floor(seconds / 86400),
      hours = Math.floor(seconds % 86400 / 3600),
      minutes = Math.floor(seconds % 3600 / 60);
    node.textContent = 'Faltan ' + days + ' d · ' + hours + ' h · ' + minutes + ' min';
    if (node.isConnected) setTimeout(update, Math.min(60000, seconds * 1000));
  }
  update();
}

async function mapRoute(node, e, path) {
  const point = validPoint(e.point) ? e.point : path[0];
  if (!point) {
    node.textContent = 'Ubicación pendiente.';
    return;
  }
  let L;
  try {
    L = await loadMap();
  } catch {
    node.textContent = 'El mapa no está disponible en este momento.';
    return;
  }
  if (!node.isConnected) return;
  node.textContent = '';
  const map = L.map(node, {
    scrollWheelZoom: false
  }).setView(point, 14);
  disposeMapWhenRemoved(map, node);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const points = [point, ...path];
  if (path.length > 1) L.polyline(path, {
    color: '#146148',
    weight: 5
  }).addTo(map);
  L.circleMarker(point, {
    color: '#fff',
    weight: 3,
    fillColor: '#164b37',
    fillOpacity: 1,
    radius: 9
  }).addTo(map).bindTooltip('Punto de encuentro');
  if (points.length > 1) map.fitBounds(points, {
    padding: [28, 28],
    maxZoom: 16
  });
}

async function getJSON(url) {
  const control = new AbortController();
  const timeout = setTimeout(() => control.abort(), 12000);
  try {
    const response = await fetch(url, {
      signal: control.signal
    });
    if (!response.ok) throw Error();
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function elevation(node, path) {
  if (path.length < 2) {
    node.textContent = 'Aún no hay un trazado para calcular la elevación.';
    return;
  }
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1] + km(path[i - 1], path[i]));
  }
  if (!lengths.at(-1)) {
    node.textContent = 'El trazado tiene un único punto.';
    return;
  }
  const n = 40,
    samples = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const dist = lengths.at(-1) * i / (n - 1);
    while (j < path.length - 1 && lengths[j] < dist) j++;
    const fraction = (dist - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    samples.push(path[j].map((x, k) => path[j - 1][k] + fraction * (x - path[j - 1][k])));
  }
  try {
    const params = new URLSearchParams({
      latitude: samples.map(p => p[0].toFixed(5)).join(','),
      longitude: samples.map(p => p[1].toFixed(5)).join(',')
    });
    const {
      elevation: z
    } = await getJSON('https://api.open-meteo.com/v1/elevation?' + params);
    if (z?.length !== n || !z.every(Number.isFinite)) throw Error();
    const low = Math.min(...z),
      high = Math.max(...z);
    const points = z.map((v, i) => (i * 400 / (n - 1)).toFixed(1) + ',' + (75 - (v - low) * 65 / (high - low || 1)).toFixed(1)).join(' ');
    const gain = Math.round(z.slice(1).reduce((a, v, i) => a + Math.max(0, v - z[i]), 0));
    node.innerHTML = '<svg viewBox="0 0 400 82" preserveAspectRatio="none" role="img" aria-label="Perfil de elevación del recorrido"><polygon points="0,82 ' + points + ' 400,82" fill="#99b98e" opacity=".35"/><polyline points="' + points + '" fill="none" stroke="#548958" stroke-width="2"/></svg><div class="rd-line"><span>' + Math.round(low) + '–' + Math.round(high) + ' m</span><strong>↗ ' + gain + ' m acumulados</strong></div><small>Elevación estimada · Open-Meteo</small>';
  } catch {
    node.textContent = 'La elevación no está disponible en este momento.';
  }
}

async function forecast(node, e) {
  if (!validPoint(e.point)) {
    node.textContent = 'Agrega un punto de encuentro para ver el pronóstico.';
    return;
  }
  const today = localDay(new Date(), e.timezone);
  const days = (Date.parse(e.date) - Date.parse(today)) / 86400000;
  if (days < 0 || days > 15) {
    node.textContent = days < 0 ? 'El evento ya pasó.' : 'El pronóstico se publica hasta 15 días antes del evento.';
    return;
  }
  try {
    const params = new URLSearchParams({
      latitude: e.point[0],
      longitude: e.point[1],
      timezone: e.timezone,
      start_date: e.date,
      end_date: e.date,
      hourly: 'temperature_2m,precipitation_probability,wind_speed_10m'
    });
    const {
      hourly: w
    } = await getJSON('https://api.open-meteo.com/v1/forecast?' + params);
    const i = w.time.indexOf(e.date + 'T' + e.start.slice(0, 2) + ':00');
    if (i < 0 || !Number.isFinite(w.temperature_2m[i])) throw Error();
    node.innerHTML = '<strong class="rd-temp">' + Math.round(w.temperature_2m[i]) + ' °C</strong><p>' + [Number.isFinite(w.precipitation_probability[i]) ? 'Lluvia ' + w.precipitation_probability[i] + '%' : '', Number.isFinite(w.wind_speed_10m[i]) ? 'Viento ' + Math.round(w.wind_speed_10m[i]) + ' km/h' : ''].filter(Boolean).join(' · ') + '</p><small>A la hora de salida · Open-Meteo</small>';
  } catch {
    node.textContent = 'El pronóstico no está disponible en este momento.';
  }
}

function download(data, type, name) {
  const url = URL.createObjectURL(new Blob([data], {
    type
  }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function ical(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, c => '\\' + c);
}

function stamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function calendar(e) {
  const start = instant(e.date, e.start, e.timezone);
  let end = e.end ? instant(e.date, e.end, e.timezone) : new Date(start.getTime() + 3600000);
  if (end < start) end = new Date(end.getTime() + 86400000);
  const location = [e.meeting, e.city, e.country].filter(Boolean).join(', ');
  const dates = stamp(start) + '/' + stamp(end);
  const google = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates,
    details: e.description || '',
    location,
    ctz: e.timezone
  });
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RunMap//Eventos//ES', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + ical(e.id) + '@runmap', 'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(end), 'SUMMARY:' + ical(e.title), 'DESCRIPTION:' + ical(e.description), 'LOCATION:' + ical(location), 'END:VEVENT', 'END:VCALENDAR'];
  const encoder = new TextEncoder();
  const content = lines.map(line => {
    let bytes = 0,
      output = '';
    for (const ch of line) {
      const size = encoder.encode(ch).length;
      if (bytes + size > 75) {
        output += '\r\n ';
        bytes = 1;
      }
      output += ch;
      bytes += size;
    }
    return output;
  }).join('\r\n') + '\r\n';
  return {
    google,
    content
  };
}

export async function renderDetail(root, id) {
  const view = mount(root);
  try {
    const [e, user] = await Promise.all([store.event(id), store.me()]);
    if (!e) {
      message(view, 'Evento no disponible', 'Comprueba el enlace del evento.');
      return;
    }
    const [stats, mine] = await Promise.all([store.stats(id), user ? store.mine() : []]);
    const existing = mine.find(r => r.eventId === id && ['confirmed', 'waiting'].includes(r.status));
    const organizer = user?.id === e.ownerId;
    const img = cover(e.image);
    const cal = calendar(e);
    const path = (e.route || []).filter(validPoint);
    const shareUrl = new URL(routeTo('evento', id), location.href).href;
    const directions = validPoint(e.point) ? e.point.join(',') : [e.meeting, e.city, e.country].filter(Boolean).join(', ');
    const recurring = ({
      weekly: 'Semanal',
      daily: 'Diaria',
      monthly: 'Mensual',
      biweekly: 'Cada dos semanas',
      semanal: 'Semanal',
      mensual: 'Mensual'
    })[e.recurrence];
    view.innerHTML = `
      <a class="rd-back" href="#/">← Explorar eventos</a>
      <header class="rd-hero">
        ${img ? '<img class="rd-cover" src="'+h(img)+'" alt="">' : ''}
        <div class="rd-hero-text"><div class="rd-tags">${[e.type,e.level,e.private?'Privado':''].filter(Boolean).map(s=>'<span>'+h(s)+'</span>').join('')}</div>
        <h1>${h(e.title)}</h1><p>${h([e.city,e.country].filter(Boolean).join(', '))}</p></div>
      </header>
      <div class="rd-columns"><div class="rd-stack">
      <section class="rd-card"><h2>Sobre el evento</h2><p class="rd-prose">${h(e.description || 'El organizador aún no ha añadido una descripción.')}</p>
      <dl class="rd-facts">${[['Distancia',e.distance ? Number(e.distance).toLocaleString('es-CL',{maximumFractionDigits:2})+' km' : 'Por definir'],['Ritmo',e.pace ? e.pace+' min/km' : 'Libre'],['Nivel',e.level || 'Todos']].map(([k,v])=>'<div><dt>'+h(k)+'</dt><dd>'+h(v)+'</dd></div>').join('')}</dl>
      ${e.equipment ? '<h3>Qué llevar</h3><p class="rd-prose">'+h(e.equipment)+'</p>' : ''}
      ${e.contact ? '<h3>Contacto</h3><p>'+h(e.contact)+'</p>' : ''}</section>
      <section class="rd-card"><h2>Recorrido</h2><p>${h(e.meeting || e.city || 'Punto de encuentro por definir')}</p><div class="rd-map" data-map role="region" aria-label="Mapa del recorrido">Cargando mapa…</div>
      ${directions ? '<a class="rd-link" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&amp;destination='+h(encodeURIComponent(directions))+'">Cómo llegar ↗</a>' : ''}
      <h3>Perfil de elevación</h3><div class="rd-elevation" data-elevation>Consultando elevación…</div></section>
      <section class="rd-card"><h2>Pronóstico</h2><div data-weather>Consultando el tiempo…</div></section>
      </div><aside class="rd-stack">
      <section class="rd-card rd-sign"><div class="rd-line"><h2>Inscripción</h2><strong class="rd-price">${price(e)}</strong></div>
      <p class="rd-date">${h(dateLabel(e))}</p><p>${h(e.start)}${e.end?' – '+h(e.end):''} · ${h(e.timezone)}</p>
      ${recurring ? '<p>'+h(recurring)+(e.until ? ' · hasta '+h(e.until) : '')+'</p>' : ''}
      <p class="rd-countdown" data-countdown></p><div class="rd-cap">${capacity(e,stats)}</div>
      ${signup(e,user,existing,stats)}</section>
      ${organizer ? '<section class="rd-card"><h2>Organización</h2><div class="rd-links"><a href="'+routeTo('panel',id)+'">Panel del evento →</a><a href="'+routeTo('editar',id)+'">Editar evento</a></div></section>' : ''}
      <section class="rd-card"><h2>Calendario</h2><div class="rd-links"><a target="_blank" rel="noopener noreferrer" href="${h(cal.google)}">Google Calendar ↗</a><button type="button" data-ics>Descargar .ics</button></div></section>
      <section class="rd-card"><h2>Compartir</h2><div class="rd-links">${navigator.share?'<button type="button" data-share>Compartir evento</button>':''}<button type="button" data-copy>Copiar enlace</button><a target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${h(encodeURIComponent(e.title+' '+shareUrl))}">WhatsApp ↗</a></div></section>
      </aside></div>`;
    view.querySelector('[data-ics]').onclick = () => download(cal.content, 'text/calendar;charset=utf-8', 'evento.ics');
    view.querySelector('[data-copy]').onclick = async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast('Enlace copiado');
      } catch {
        window.prompt('Copia el enlace del evento', shareUrl);
      }
    };
    const share = view.querySelector('[data-share]');
    if (share) share.onclick = () => navigator.share({
      title: e.title,
      url: shareUrl
    }).catch(err => {
      if (err.name !== 'AbortError') toast('No se pudo compartir el evento');
    });
    const form = view.querySelector('[data-enroll]');
    const login = view.querySelector('[data-return]');
    if (login) login.onclick = () => sessionStorage.setItem('runmap.afterLogin', routeTo('evento', id));
    if (form) {
      for (const [i, field] of(e.fields || []).entries()) {
        if (['name', 'email'].includes(field.id) && ['email', 'text'].includes(field.type)) {
          form.elements.namedItem('q' + i).value = user[field.id] || '';
        }
      }
    }
    if (form) form.onsubmit = async ev => {
      ev.preventDefault();
      const data = new FormData(form),
        answers = Object.create(null),
        error = form.querySelector('[role=alert]'),
        button = form.querySelector('button');
      for (const [i, f] of(e.fields || []).entries()) {
        const inputs = form.querySelectorAll('[name="q' + i + '"]');
        if (['multiselect', 'multi', 'checkboxes', 'checkbox'].includes(f.type) && choices(f).length) answers[f.id] = data.getAll('q' + i);
        else if (inputs[0]?.type === 'checkbox') answers[f.id] = inputs[0].checked;
        else answers[f.id] = String(data.get('q' + i) || '').trim();
        if (f.required && (!answers[f.id] || Array.isArray(answers[f.id]) && !answers[f.id].length)) {
          error.textContent = 'Completa el campo «' + f.label + '».';
          inputs[0]?.focus();
          return;
        }
      }
      if (e.waiver) answers.waiver = data.has('waiver');
      button.disabled = true;
      error.textContent = '';
      try {
        const reg = await store.enroll(id, answers);
        toast(reg.status === 'waiting' ? 'Te sumaste a la lista de espera' : 'Inscripción confirmada');
        if (view.isConnected) await renderDetail(root, id);
      } catch (err) {
        error.textContent = err.message || 'No pudimos completar la inscripción.';
        button.disabled = false;
      }
    };
    countdown(view.querySelector('[data-countdown]'), instant(e.date, e.start, e.timezone).getTime());
    void mapRoute(view.querySelector('[data-map]'), e, path).catch(() => {
      view.querySelector('[data-map]').textContent = 'Mapa no disponible.';
    });
    void elevation(view.querySelector('[data-elevation]'), path);
    void forecast(view.querySelector('[data-weather]'), e);
  } catch (err) {
    message(view, 'No se pudo cargar el evento', err.message);
  }
}

function csvCell(value) {
  let text = Array.isArray(value) ? value.join(', ') : String(value ?? '');
  if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export async function renderPanel(root, id) {
  const view = mount(root);
  try {
    const [user, e] = await Promise.all([store.me(), store.event(id)]);
    if (!user) {
      message(view, 'Panel del evento', 'Ingresa para gestionar las inscripciones.', '#/ingresar', 'Ingresar');
      return;
    }
    if (!e || e.ownerId !== user.id) {
      message(view, 'Panel no disponible', 'Este panel es exclusivo del organizador.');
      return;
    }
    let rows = await store.registrations(id);
    const fields = e.fields || [];
    view.innerHTML = `<a class="rd-back" href="${routeTo('evento',id)}">← Volver al evento</a>
      <header class="rd-panel-head"><div><p>Panel del organizador</p><h1>${h(e.title)}</h1></div><a class="rd-outline" href="${routeTo('editar',id)}">Editar evento</a></header>
      <div class="rd-metrics" data-metrics></div><section class="rd-card"><div class="rd-line"><h2>Inscripciones</h2><button class="rd-outline" type="button" data-export>Exportar CSV</button></div>
      <div class="rd-filters"><label>Buscar participante<input type="search" placeholder="Nombre o correo" data-search></label><label>Estado<select data-filter><option value="">Todos</option><option value="confirmed">Confirmados</option><option value="waiting">Lista de espera</option><option value="checked">Con asistencia</option></select></label></div>
      <div data-rows></div><p role="alert" class="rd-error"></p></section>`;
    const list = view.querySelector('[data-rows]'),
      search = view.querySelector('[data-search]'),
      filter = view.querySelector('[data-filter]');
    const status = r => r.status === 'waiting' ? 'En espera' : r.status === 'confirmed' ? 'Confirmada' : 'Cancelada';
    const today = () => localDay(new Date(), e.timezone) === e.date;
    const present = r => r.checkedIn ? 'Sí' : 'No';

    function draw() {
      const confirmed = rows.filter(r => r.status === 'confirmed').length;
      view.querySelector('[data-metrics]').innerHTML = [
        ['Confirmados', confirmed],
        ['Cupos disponibles', Math.max(0, e.capacity - confirmed)],
        ['Ocupación', e.capacity ? Math.round(confirmed / e.capacity * 100) + ' %' : '—'],
        ['En espera', rows.filter(r => r.status === 'waiting').length],
        ['Asistieron', rows.filter(r => r.status === 'confirmed' && r.checkedIn).length]
      ].map(([k, v]) => '<div><strong>' + v + '</strong><span>' + k + '</span></div>').join('');
      const results = rows.filter(r => (!filter.value || (filter.value === 'checked' ? r.checkedIn : r.status === filter.value)) && [r.name, r.email].join(' ').toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()));
      if (!results.length) {
        list.innerHTML = '<p>' + (rows.length ? 'No hay coincidencias.' : 'Todavía no hay participantes inscritos.') + '</p>';
        return;
      }
      list.innerHTML = results.map(r => {
        const action = (kind, label) => '<button type="button" class="rd-outline" data-action="' + kind + '">' + label + '</button>';
        let actions = '';
        if (r.status === 'confirmed' && !r.checkedIn && today()) actions += action('checkin', 'Marcar asistencia');
        if (r.status === 'waiting' && (!(Number(e.capacity) > 0) || confirmed < e.capacity)) actions += action('promote', 'Confirmar cupo');
        if (['waiting', 'confirmed'].includes(r.status)) actions += action('cancel', 'Cancelar inscripción');
        const answers = fields.map(f => [f.label, r.answers?.[f.id]]).filter(([, v]) => v !== undefined && v !== '');
        return '<article class="rd-participant" data-reg="' + h(r.id) + '"><div><strong>' + h(r.name || r.email) + '</strong><p>' + h(r.email) + '</p><small>' + status(r) + (r.checkedIn ? ' · Asistió' : '') + '</small></div><div class="rd-actions">' + actions + '</div>' +
          (answers.length ? '<details><summary>Respuestas</summary><dl>' + answers.map(([k, v]) => '<dt>' + h(k) + '</dt><dd>' + h(Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : v) + '</dd>').join('') + '</dl></details>' : '') + '</article>';
      }).join('');
    }
    search.oninput = draw;
    filter.onchange = draw;
    list.onclick = async ev => {
      const btn = ev.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action,
        rid = btn.closest('[data-reg]').dataset.reg;
      if (action === 'cancel' && !confirm('¿Cancelar la inscripción de esta persona?')) return;
      const error = view.querySelector('[role=alert]');
      error.textContent = '';
      btn.disabled = true;
      try {
        if (action === 'checkin' && !today()) throw new Error('La asistencia se registra el día del evento.');
        await store.manage(id, rid, action);
        rows = await store.registrations(id);
        draw();
        toast('Inscripciones actualizadas');
      } catch (err) {
        error.textContent = err.message || 'No se pudo actualizar la inscripción.';
        btn.disabled = false;
      }
    };
    view.querySelector('[data-export]').onclick = () => {
      const csv = [
        ['Nombre', 'Correo', 'Estado', 'Asistió', ...fields.map(f => f.label), ...(e.waiver ? ['Aceptó el deslinde'] : [])], ...rows.map(r => [r.name, r.email, status(r), present(r), ...fields.map(f => r.answers?.[f.id]), ...(e.waiver ? [r.answers?.waiver ? 'Sí' : 'No'] : [])])
      ].map(row => row.map(csvCell).join(',')).join('\r\n');
      download('\uFEFF' + csv, 'text/csv;charset=utf-8', 'inscripciones.csv');
    };
    draw();
  } catch (err) {
    message(view, 'No se pudo cargar el panel', err.message);
  }
}
