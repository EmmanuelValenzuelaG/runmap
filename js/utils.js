export const types = ['Running en ruta', 'Trail', 'Entrenamiento por intervalos', 'Fondo largo', 'Recuperación', 'Carrera/competencia', 'Ciclismo', 'Caminata'];
export const levels = ['Principiante', 'Intermedio', 'Avanzado'];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

export function km([latA, lngA], [latB, lngB]) {
  const rad = Math.PI / 180;
  const a = Math.sin((latB - latA) * rad / 2) ** 2 +
    Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin((lngB - lngA) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function routeKm(route = []) {
  return route.reduce((sum, point, i) => i ? sum + km(route[i - 1], point) : sum, 0);
}

export function instant(date, time, timezone) {
  const target = Date.parse(date + 'T' + time + 'Z');
  if (!Number.isFinite(target)) return new Date(NaN);
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  let guess = target;
  for (let i = 0; i < 5; i++) {
    const parts = Object.fromEntries(format.formatToParts(guess).map(p => [p.type, p.value]));
    const local = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    if (target === local) return new Date(guess);
    guess += target - local;
  }
  return new Date(NaN);
}

export function toast(message) {
  let notice = document.getElementById('runmap-toast');
  if (!notice) {
    notice = document.createElement('div');
    notice.id = 'runmap-toast';
    notice.className = 'toast';
    notice.setAttribute('role', 'status');
    notice.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10000;padding:12px 20px;background:#163d32;color:#fff;border-radius:12px;box-shadow:0 3px 18px #0002;max-width:90vw;width:max-content;pointer-events:none';
    document.body.append(notice);
  }
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    notice.hidden = true;
  }, 3200);
}
