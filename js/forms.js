import {
  store
} from './store.js';
import {
  loadMap, disposeMapWhenRemoved,
  searchPlaces
} from './map.js';
import {
  esc,
  types,
  levels,
  routeKm,
  toast
} from './utils.js';

const E = value => esc(String(value ?? ''));
const selected = (a, b) => a === b ? ' selected' : '';
const checked = flag => flag ? ' checked' : '';
const options = (items, current) => items.map(i => {
  const v = typeof i === 'string' ? i : (i.value ?? i.id ?? i.label);
  return `<option value="${E(v)}"${selected(v,current)}>${E(typeof i === 'string' ? i : (i.label ?? i.name ?? v))}</option>`;
}).join('');
const field = (name, label, kind = 'text', value = '', attrs = '') =>
  `<label class="rm-field"><span>${label}</span><input name="${name}" type="${kind}" value="${E(value)}" ${attrs}></label>`;
const selectField = (name, label, items, val) =>
  `<label class="rm-field"><span>${label}</span><select name="${name}">${options(items,val)}</select></label>`;
const textArea = (name, label, val, attrs = '') =>
  `<label class="rm-field"><span>${label}</span><textarea name="${name}" rows="3" ${attrs}>${E(val)}</textarea></label>`;
const tick = (name, label, val) =>
  `<label class="rm-tick"><input type="checkbox" name="${name}"${checked(val)}> ${label}</label>`;
const errorBox = '<p class="rm-error" role="alert" hidden></p>';
const showError = (form, err) => {
  const el = form.querySelector('.rm-error');
  el.textContent = err?.message || String(err);
  el.hidden = false;
  el.scrollIntoView({
    block: 'nearest'
  });
};

function go(path) {
  location.hash = '/' + path;
}

function signin(root) {
  if (/^#\/(crear|editar\/[^/?#]+)$/.test(location.hash)) sessionStorage.setItem('runmap.afterLogin', location.hash);
  root.innerHTML = '<section class="rm-wrap rm-account"><h1>Ingresa a RunMap</h1><p>Inicia sesión para continuar.</p><a class="rm-primary" href="#/ingresar">Ingresar</a> <a class="rm-link" href="#/registro">Crear cuenta</a></section>';
}
const miniCard = (event, action, label, extra = '') => `<article class="rm-mini"><div><span>${E(event.city)} · ${E(event.date)}</span><h3><a href="#/evento/${encodeURIComponent(event.id)}">${E(event.title)}</a></h3>${extra}</div><a class="rm-link" href="#/${action}/${encodeURIComponent(event.id)}">${label}</a></article>`;

export async function renderAccount(root, mode) {
  if (mode === 'perfil' || mode === 'profile') {
    const user = await store.me();
    if (!user) return signin(root);
    const [events, mine] = await Promise.all([store.events(), store.mine()]);
    const own = mine?.organized ?? events.filter(e => e.ownerId === user.id);
    const regs = Array.isArray(mine) ? mine : (mine?.registrations ?? mine?.registered ?? []);
    const registered = await Promise.all(regs.map(async r => {
      const event = r.event || (r.title ? r : await store.event(r.eventId));
      if (!event) return '';
      return miniCard(event, 'evento', 'Ver evento', `<small>${r.status === 'waiting' ? 'Lista de espera' : 'Inscripción confirmada'}</small>`);
    }));
    root.innerHTML = `<section class="rm-wrap"><div class="rm-intro"><div><p class="rm-kicker">Mi perfil</p><h1>${E(user.name)}</h1><p>${[user.city,user.level,user.pace].filter(Boolean).map(E).join(' · ')}</p><p>${E(user.email)}</p></div><button type="button" class="rm-secondary" data-logout>Cerrar sesión</button></div><div class="rm-section"><h2>Eventos que organizo</h2>${own.map(e=>miniCard(e,'panel','Administrar')).join('') || '<p>Aún no has creado eventos.</p>'}<a href="#/crear" class="rm-primary">Crear evento</a></div><div class="rm-section"><h2>Mis inscripciones</h2>${registered.join('') || '<p>Aún no tienes inscripciones.</p>'}</div></section>`;
    root.querySelector('[data-logout]').onclick = async () => {
      await store.logout();
      go('');
    };
    return;
  }
  const register = mode === 'register' || mode === 'registro';
  root.innerHTML = `<section class="rm-wrap rm-account"><h1>${register ? 'Crear cuenta' : 'Ingresar'}</h1><form class="rm-stack">${register ? field('name','Nombre completo','text','','required autocomplete="name" maxlength="120"') : ''}${field('email','Correo electrónico','email','','required autocomplete="email"')}${field('password','Contraseña','password','',register ? 'required minlength="6" autocomplete="new-password"' : 'required autocomplete="current-password"')}${register ? field('city','Ciudad') + selectField('level','Nivel de running',['',...levels],'') + field('pace','Ritmo habitual (min/km)','text','','placeholder="5:30"') : ''}${errorBox}<button class="rm-primary">${register ? 'Crear cuenta' : 'Ingresar'}</button></form><p>${register ? '¿Ya tienes una cuenta? <a class="rm-link" href="#/ingresar">Ingresar</a>' : '¿Primera vez en RunMap? <a class="rm-link" href="#/registro">Crear cuenta</a>'}</p></section>`;
  const form = root.querySelector('form');
  form.onsubmit = async ev => {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      if (register) await store.register(data);
      else await store.login(data.email, data.password);
      const next = sessionStorage.getItem('runmap.afterLogin');
      sessionStorage.removeItem('runmap.afterLogin');
      if (next && /^#\/(crear|(?:evento|editar)\/[^/?#]+)$/.test(next)) location.hash = next;
      else go('perfil');
    } catch (err) {
      showError(form, err);
    } finally {
      button.disabled = false;
    }
  };
}

const presets = [
  ['name', 'Nombre completo', 'text'],
  ['email', 'Correo electrónico', 'email'],
  ['phone', 'Teléfono', 'tel'],
  ['birth', 'Fecha de nacimiento', 'date'],
  ['gender', 'Género', 'select', ['Femenino', 'Masculino', 'No binario', 'Prefiero no responder']],
  ['shirt', 'Talla de polera', 'select', ['XS', 'S', 'M', 'L', 'XL', 'XXL']],
  ['emergency', 'Contacto de emergencia', 'text'],
  ['medical', 'Condiciones médicas', 'text'],
  ['club', 'Club', 'text'],
  ['time', 'Tiempo estimado', 'text']
];
const fieldTypes = [
  ['text', 'Texto'],
  ['number', 'Número'],
  ['select', 'Selección'],
  ['checkbox', 'Casilla'],
  ['date', 'Fecha'],
  ['email', 'Correo electrónico'],
  ['tel', 'Teléfono']
].map(([value, label]) => ({
  value,
  label
}));
const section = (title, body) => `<fieldset class="rm-section"><legend>${title}</legend>${body}</fieldset>`;
const grid = (...fields) => `<div class="rm-grid">${fields.join('')}</div>`;

function builder(container, fields) {
  const draw = () => {
    container.innerHTML = `<div class="rm-fields-list">${fields.map((f,i)=>`<div class="rm-builder-row" data-row="${i}">${grid(field('label','Etiqueta','text',f.label,'required maxlength="120"'),selectField('questionType','Tipo de respuesta',fieldTypes,f.type))}${f.type === 'select' ? field('options','Opciones separadas por comas','text',(f.options||[]).join(', '),'required') : ''}<div class="rm-actions">${tick('required','Obligatorio',f.required)}<button type="button" data-remove="${i}" class="rm-text">Quitar campo</button></div></div>`).join('')}</div><div class="rm-add"><label class="rm-field"><span>Añadir pregunta</span><select data-preset>${options(presets.filter(([id])=>!fields.some(f=>f.id===id)).map(([value,label])=>({value,label})).concat([{value:'custom',label:'Campo personalizado'}]))}</select></label><button type="button" class="rm-secondary" data-add>Añadir campo</button></div>`;
  };
  container.addEventListener('input', ev => {
    const row = ev.target.closest('[data-row]');
    if (!row) return;
    const f = fields[Number(row.dataset.row)],
      input = ev.target;
    if (input.name === 'options') f.options = input.value.split(',').map(s => s.trim()).filter(Boolean);
    else if (input.name === 'required') f.required = input.checked;
    else if (input.name === 'label') f.label = input.value;
    else if (input.name === 'questionType') {
      f.type = input.value;
      if (f.type !== 'select') f.options = [];
      draw();
    }
  });
  container.addEventListener('click', ev => {
    if (ev.target.matches('[data-remove]')) {
      fields.splice(Number(ev.target.dataset.remove), 1);
      draw();
    }
    if (ev.target.matches('[data-add]')) {
      const id = container.querySelector('[data-preset]').value;
      const preset = presets.find(p => p[0] === id);
      fields.push(preset ? {
        id,
        label: preset[1],
        type: preset[2],
        options: preset[3] || [],
        required: false
      } : {
        id: 'q-' + crypto.randomUUID(),
        label: '',
        type: 'text',
        required: false,
        options: []
      });
      draw();
      container.querySelector('.rm-builder-row:last-child [name=label]').focus();
    }
  });
  draw();
}

const coordinate = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && Math.abs(value[0]) <= 90 && Math.abs(value[1]) <= 180;

function setupMap(form, state) {
  const node = form.querySelector('[data-map]'),
    distance = form.elements.distance;
  const msg = form.querySelector('[data-map-msg]');
  let map, layer;
  const draw = (recalculate = true) => {
    if (layer) {
      layer.clearLayers();
      if (state.point) L.circleMarker(state.point, {
        radius: 8,
        color: '#fff',
        weight: 3,
        fillColor: '#e4572d',
        fillOpacity: 1
      }).addTo(layer).bindTooltip('Punto de encuentro');
      if (state.route.length) {
        L.polyline(state.route, {
          color: '#16764c',
          weight: 4
        }).addTo(layer);
        state.route.forEach(p => L.circleMarker(p, {
          radius: 3,
          color: '#16764c',
          fillOpacity: 1
        }).addTo(layer));
      }
    }
    form.querySelector('[data-summary]').textContent = (state.point ? 'Encuentro en ' + state.point.map(v => v.toFixed(5)).join(', ') : 'Sin punto de encuentro') + ' · ' + state.route.length + ' puntos de ruta';
    if (recalculate) distance.value = Number(routeKm(state.route) || 0).toFixed(2);
  };
  const add = p => {
    if (!coordinate(p)) {
      msg.textContent = 'Revisa la latitud y la longitud.';
      return;
    }
    msg.textContent = '';
    if (form.elements.mapmode.value === 'point') state.point = p;
    else state.route.push(p);
    draw(form.elements.mapmode.value === 'route');
  };
  let L;
  async function mountMap() {
    try {
      L = window.L || await loadMap();
    } catch {
      node.hidden = true;
      msg.textContent = 'Puedes ingresar las coordenadas manualmente.';
      form.querySelector('.rm-coords').open = true;
      return;
    }
    if (!node.isConnected) return;
    map = L.map(node, {
      scrollWheelZoom: false
    }).setView(state.point ?? state.route[0] ?? [-33.4489, -70.6693], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    if (state.route.length > 1) map.fitBounds(L.latLngBounds(state.route), {
      padding: [20, 20]
    });
    map.on('click', e => add([e.latlng.lat, e.latlng.lng]));
    draw(false);
    disposeMapWhenRemoved(map, node);
  }
  mountMap();
  draw(false);
  form.querySelector('[data-coordinate]').onclick = () => {
    const lat = form.elements.latitude.value,
      lng = form.elements.longitude.value;
    if (!lat.trim() || !lng.trim()) {
      msg.textContent = 'Ingresa ambas coordenadas.';
      return;
    }
    const p = [Number(lat), Number(lng)];
    add(p);
    if (coordinate(p)) map?.panTo(p);
  };
  form.querySelector('[data-undo]').onclick = () => {
    if (state.route.length) {
      state.route.pop();
      draw();
    }
  };
  form.querySelector('[data-close]').onclick = () => {
    if (state.route.length < 3) {
      msg.textContent = 'Agrega al menos tres puntos para cerrar el circuito.';
      return;
    }
    if (String(state.route[0]) !== String(state.route.at(-1))) {
      state.route.push([...state.route[0]]);
      draw();
    }
  };
  const search = form.querySelector('[data-search]');
  const results = form.querySelector('[data-results]');
  search.onclick = async () => {
    const query = form.elements.addressSearch.value.trim();
    results.replaceChildren();
    if (!query) {
      msg.textContent = 'Escribe una dirección para buscar.';
      return;
    }
    search.disabled = true;
    msg.textContent = 'Buscando dirección…';
    try {
      const items = await searchPlaces(query);
      msg.textContent = items.length ? 'Selecciona una dirección para marcar el encuentro.' : 'No se encontraron direcciones.';
      items.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rm-result';
        btn.textContent = item.display_name;
        btn.onclick = () => {
          const p = [Number(item.lat), Number(item.lon)];
          if (!coordinate(p)) return;
          state.point = p;
          form.elements.meeting.value = item.display_name;
          map?.setView(p, 15);
          draw(false);
          results.replaceChildren();
          msg.textContent = 'Punto de encuentro actualizado.';
        };
        results.append(btn);
      });
    } catch {
      msg.textContent = 'La búsqueda no está disponible. Puedes marcar el mapa o ingresar coordenadas.';
    } finally {
      search.disabled = false;
    }
  };
  form.elements.addressSearch.onkeydown = ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      search.click();
    }
  };
}

export async function renderEditor(root, id) {
  const user = await store.me();
  if (!user) return signin(root);
  const e = id ? await store.event(id) : {};
  if (!e || (id && e.ownerId !== user.id)) {
    root.innerHTML = '<section class="rm-wrap"><h1>Evento no disponible</h1><a class="rm-link" href="#/perfil">Volver a mi perfil</a></section>';
    return;
  }
  const state = {
    point: coordinate(e.point) ? [...e.point] : null,
    route: (e.route || []).filter(coordinate).map(p => [...p])
  };
  const fields = structuredClone(e.fields ?? presets.slice(0, 2).map(([id, label, type]) => ({
    id,
    label,
    type,
    required: true,
    options: []
  })));
  const frequencies = [
    ['none', 'Sin repetición'],
    ['weekly', 'Semanal'],
    ['biweekly', 'Quincenal'],
    ['monthly', 'Mensual']
  ].map(([value, label]) => ({
    value,
    label
  }));
  root.innerHTML = `<section class="rm-wrap rm-editor"><a class="rm-link" href="#/perfil">← Mi perfil</a><h1>${id ? 'Editar evento' : 'Crear evento'}</h1><form class="rm-stack">
    ${section('Datos del evento',field('title','Nombre del evento','text',e.title,'required maxlength="160"')+textArea('description','Descripción',e.description,'required')+grid(field('city','Ciudad','text',e.city,'required'),field('country','País','text',e.country ?? 'Chile','required'),selectField('type','Tipo de evento',types,e.type),selectField('level','Nivel',levels,e.level))+field('image','URL de la imagen de portada','url',e.image))}
    ${section('Fecha y horario',grid(field('date','Fecha','date',e.date,'required'),field('start','Hora de inicio','time',e.start,'required'),field('end','Hora de término','time',e.end),field('timezone','Zona horaria','text',e.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,'required'),selectField('recurrence','Repetición',frequencies,e.recurrence || 'none'),field('until','Repetir hasta','date',e.until)))}
    ${section('Punto de encuentro y ruta',field('meeting','Lugar o dirección del encuentro','text',e.meeting,'required')+'<div class="rm-add">'+field('addressSearch','Buscar en el mapa','search','','placeholder="Dirección, ciudad"')+'<button type="button" class="rm-secondary" data-search>Buscar dirección</button></div><div data-results></div>'+selectField('mapmode','Al seleccionar un punto',[{value:'point',label:'Marcar punto de encuentro'},{value:'route',label:'Añadir punto a la ruta'}],'point')+'<div data-map class="rm-map"></div><p data-summary></p><div class="rm-actions"><button type="button" class="rm-secondary" data-undo>Deshacer último punto</button><button type="button" class="rm-secondary" data-close>Cerrar circuito</button></div><details class="rm-coords"><summary>Ingresar coordenadas manualmente</summary>'+grid(field('latitude','Latitud','number','','step="any" min="-90" max="90"'),field('longitude','Longitud','number','','step="any" min="-180" max="180"'))+'<button type="button" class="rm-secondary" data-coordinate>Agregar punto</button></details><p data-map-msg aria-live="polite"></p>'+grid(field('distance','Distancia (km)','number',e.distance,'min="0" step="any"'),field('pace','Ritmo (min/km)','text',e.pace,'placeholder="5:30"')))}
    ${section('Participación',grid(field('capacity','Cupos disponibles','number',e.capacity ?? 30,'required min="1" step="1"'),field('price','Precio (0 para gratuito)','number',e.price ?? 0,'min="0" step="0.01"'),field('currency','Moneda','text',e.currency || 'CLP','required minlength="3" maxlength="3" pattern="[A-Za-z]{3}"'))+tick('waitlist','Activar lista de espera',e.waitlist ?? true)+tick('private','Evento privado, accesible mediante enlace',e.private)+textArea('equipment','Equipamiento recomendado',e.equipment)+field('contact','Contacto del organizador','text',e.contact || user.email))}
    ${section('Formulario de inscripción','<div data-builder></div>'+textArea('waiver','Texto de aceptación de responsabilidad',typeof e.waiver === 'string' ? e.waiver : 'Declaro que participaré bajo mi responsabilidad y acepto las condiciones del evento.'))}
    ${errorBox}<div class="rm-actions"><button class="rm-primary" type="submit">${id ? 'Guardar cambios' : 'Crear evento'}</button><a href="#/perfil" class="rm-link">Cancelar</a>${id ? '<button type="button" data-delete class="rm-danger">Eliminar evento</button>' : ''}</div></form></section>`;
  const form = root.querySelector('form'),
    els = form.elements;
  const syncUntil = () => {
    els.until.closest('label').hidden = els.recurrence.value === 'none';
    els.until.disabled = els.recurrence.value === 'none';
    els.until.required = !els.until.disabled;
    els.until.min = els.date.value;
  };
  syncUntil();
  els.recurrence.onchange = syncUntil;
  els.date.onchange = syncUntil;
  builder(form.querySelector('[data-builder]'), fields);
  setupMap(form, state);
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (!state.point) return showError(form, 'Marca el punto de encuentro en el mapa o ingresa sus coordenadas.');
    if (els.end.value && els.end.value <= els.start.value) return showError(form, 'La hora de término debe ser posterior al inicio.');
    const record = {
      ...e,
      ownerId: user.id,
      fields,
      point: state.point,
      route: state.route
    };
    for (const k of ['title', 'description', 'city', 'country', 'type', 'level', 'date', 'start', 'end', 'timezone', 'recurrence', 'meeting', 'pace', 'equipment', 'contact', 'currency', 'image', 'waiver']) record[k] = els[k].value.trim();
    record.until = els.until.disabled ? '' : els.until.value;
    for (const k of ['distance', 'capacity', 'price']) record[k] = Number(els[k].value) || 0;
    record.private = els.private.checked;
    record.waitlist = els.waitlist.checked;
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const saved = await store.saveEvent(record);
      toast('Evento guardado');
      go('evento/' + encodeURIComponent(saved.id));
    } catch (err) {
      showError(form, err);
    } finally {
      btn.disabled = false;
    }
  };
  if (id) form.querySelector('[data-delete]').onclick = async () => {
    if (!confirm('¿Eliminar este evento y sus inscripciones? Esta acción es definitiva.')) return;
    try {
      await store.deleteEvent(id);
      toast('Evento eliminado');
      go('perfil');
    } catch (err) {
      showError(form, err);
    }
  };
}
