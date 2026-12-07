import {removeMapsWithin} from './map.js';
import {
  store
} from './store.js';
import {
  esc
} from './utils.js';
import {
  icon
} from './ui.js';
import {
  renderExplore
} from './explore.js';
import {
  renderAccount,
  renderEditor
} from './forms.js';
import {
  renderDetail,
  renderPanel
} from './detail.js';

const main = document.querySelector('main');

function information(root) {
  root.innerHTML = '<article class="info"><div class="overline"><i></i> GUÍA RUNMAP</div><h1>Cómo funciona</h1><h2>Encuentra tu próximo grupo</h2><p>Explora los eventos en la lista, el mapa o el calendario. Filtra por ciudad, nivel o distancia y abre una ficha para conocer la ruta, el horario local y los cupos.</p><h2>Inscríbete para correr</h2><p>Crea una cuenta, completa el formulario del evento y revisa tu plaza en Mi perfil. Si se completó el cupo, puedes entrar en la lista de espera cuando el organizador la habilite.</p><h2>Organiza una salida</h2><p>En Crear evento, señala el punto de encuentro, dibuja la ruta y elige qué datos necesitas. Desde tu perfil podrás gestionar las inscripciones y registrar la asistencia.</p><h2>Preguntas frecuentes</h2><details><summary>¿Dónde se guardan mis datos?</summary><p>Esta versión guarda los datos en este navegador. Borrar el almacenamiento del sitio elimina tus eventos, cuentas e inscripciones. Usa datos de prueba al explorar los formularios.</p></details><details><summary>¿Cómo comparto un evento privado?</summary><p>Abre su ficha y copia el enlace. Los eventos privados quedan fuera del listado público. En esta versión local, un enlace a un evento creado por ti solo funciona donde esté guardado ese evento.</p></details><details><summary>¿Cuándo aparece el pronóstico?</summary><p>Cuando la fecha esté dentro del período disponible en Open-Meteo, la ficha mostrará el pronóstico para el punto de encuentro.</p></details><details><summary>¿Cómo pago un evento con precio?</summary><p>Consulta el contacto del organizador en la ficha para acordar el pago.</p></details></article>';
}

function missing(root) {
  root.innerHTML = '<section class="info"><div class="overline">404</div><h1>Ruta no encontrada</h1><p>Comprueba el enlace o vuelve al explorador de eventos.</p><a href="#/">Explorar eventos</a></section>'
}
let visit = 0;
async function route() {
  const seq = ++visit;
  const path = location.hash.slice(1) || '/';
  const parts = path.split('/');
  const page = parts[1] || '';
  const root = document.createElement('div');
  removeMapsWithin(main);
  main.replaceChildren(root);
  try {
    const me = await store.me();
    if (seq !== visit) return;
    document.querySelector('#nav').innerHTML = [
      ['', 'Explorar', 'compass'],
      ['calendario', 'Calendario', 'calendar'],
      ['como-funciona', 'Cómo funciona', 'help']
    ].map(([p, t, i]) => `<a href="#/${p}" class="${page===p||!p&&page==='mapa'?'active':''}">${icon(i,16)}${t}</a>`).join('');
    document.querySelector('#actions').innerHTML = `<a class="create-link" href="#/crear">${icon('plus',17)} Crear evento</a><a class="login-link" href="#/${me?'perfil':'ingresar'}">${icon('user',17)} ${me?'Mi perfil':'Ingresar'}</a>`;
    const titles = {
      '': 'Explorar eventos',
      mapa: 'Mapa',
      calendario: 'Calendario',
      crear: 'Crear evento',
      editar: 'Editar evento',
      ingresar: 'Ingresar',
      registro: 'Registro',
      perfil: 'Mi perfil',
      evento: 'Detalle del evento',
      panel: 'Panel del organizador',
      'como-funciona': 'Cómo funciona'
    };
    document.title = (titles[page] || 'Ruta no encontrada') + ' · RunMap';
    if (!path.startsWith('/') || parts.length > 3 || (parts.length === 3 && !['evento', 'editar', 'panel'].includes(page))) missing(root);
    else if (['', 'mapa', 'calendario'].includes(page)) await renderExplore(root, {
      '': 'list',
      mapa: 'map',
      calendario: 'calendar'
    } [page]);
    else if (['perfil', 'ingresar', 'registro'].includes(page)) await renderAccount(root, {
      perfil: 'profile',
      ingresar: 'login',
      registro: 'register'
    } [page]);
    else if (page === 'crear' || page === 'editar' && parts[2]) await renderEditor(root, parts[2]);
    else if (page === 'evento' && parts[2]) await renderDetail(root, parts[2]);
    else if (page === 'panel' && parts[2]) await renderPanel(root, parts[2]);
    else if (page === 'como-funciona') information(root);
    else missing(root);
  } catch (error) {
    root.innerHTML = '<section class="info"><h1>No se pudo abrir esta vista</h1><p>' + esc(error.message) + '</p><a href="#/">Volver a los eventos</a></section>'
  }
}
window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  route()
});
document.querySelector('.skip').onclick = e => {
  e.preventDefault();
  main.focus()
};
window.addEventListener('storage', () => {
  if (!document.querySelector('main form')) route()
});
route();
