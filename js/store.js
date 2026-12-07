import {
  seedEvents
} from './seed.js';
import {
  instant,
  levels,
  types,
  routeKm
} from './utils.js';

const dbKey = 'runmap.database.v1';
const sessionKey = 'runmap.session.v1';
const id = () => crypto.randomUUID();
const normEmail = email => String(email || '').trim().toLowerCase();
const fail = message => {
  throw new Error(message);
};

function read() {
  const json = localStorage.getItem(dbKey);
  if (json) return JSON.parse(json);
  const data = {
    events: seedEvents(),
    registrations: [],
    users: []
  };
  localStorage.setItem(dbKey, JSON.stringify(data));
  return data;
}

async function change(fn) {
  async function commit() {
    const data = read();
    const result = fn(data);
    localStorage.setItem(dbKey, JSON.stringify(data));
    return result;
  }
  return globalThis.navigator?.locks ? navigator.locks.request(dbKey, commit) : commit();
}

function user(data, required = true) {
  const record = data.users.find(u => u.id === localStorage.getItem(sessionKey));
  if (!record && required) fail('Inicia sesión para continuar.');
  if (!record) return null;
  const {
    hash,
    salt,
    ...profile
  } = record;
  return profile;
}

function owned(data, eventId) {
  const who = user(data);
  const event = data.events.find(e => e.id === eventId);
  if (!event || event.ownerId !== who.id) fail('Solo la persona organizadora puede gestionar este evento.');
  return event;
}

function count(data, eventId) {
  const tally = {
    confirmed: 0,
    waiting: 0
  };
  for (const record of data.registrations) {
    if (record.eventId === eventId) tally[record.status]++;
  }
  return tally;
}

async function passwordHash(password, salt) {
  const bytes = new TextEncoder().encode(salt + ':' + password);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

function recurrenceKind(value) {
  const text = String(value || '').toLowerCase().trim();
  if (['', 'none', 'no', 'ninguna', 'ninguno', 'único', 'no se repite', 'sin repetición', 'una vez'].includes(text)) return '';
  if (['diaria', 'diario', 'daily'].includes(text)) return 'daily';
  if (['semanal', 'weekly'].includes(text)) return 'weekly';
  if (['quincenal', 'biweekly', 'fortnightly', 'cada dos semanas'].includes(text)) return 'biweekly';
  if (['mensual', 'monthly'].includes(text)) return 'monthly';
  fail('Selecciona una frecuencia válida.');
}

function validDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day;
}

function dates(event) {
  const kind = recurrenceKind(event.recurrence);
  const result = [event.date];
  if (!kind) return result;
  if (!validDay(event.until) || event.until < event.date) fail('Indica una fecha final válida para la repetición.');
  const original = new Date(event.date + 'T00:00:00Z');
  for (let i = 1;; i++) {
    const next = new Date(original);
    if (kind === 'monthly') {
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + i + 1, 0);
      next.setUTCDate(Math.min(next.getUTCDate(), original.getUTCDate()));
    } else {
      next.setUTCDate(next.getUTCDate() + i * ({
        daily: 1,
        weekly: 7,
        biweekly: 14
      })[kind]);
    }
    const day = next.toISOString().slice(0, 10);
    if (day > event.until) break;
    if (result.length >= 1000) fail('Acorta el período de repetición a menos de mil fechas.');
    result.push(day);
  }
  return result;
}

function validPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180;
}

function checkEvent(event) {
  if (![event.title, event.description, event.city, event.country, event.meeting].every(v => typeof v === 'string' && v.trim())) {
    fail('Completa el título, descripción, ciudad, país y punto de encuentro.');
  }
  if (!types.includes(event.type) || !levels.includes(event.level)) fail('Selecciona un tipo de actividad y nivel.');
  if (!validDay(event.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.start)) fail('Indica una fecha y hora válidas.');
  if (event.end && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(event.end) || event.end <= event.start)) fail('La hora final debe ser posterior al inicio.');
  try {
    const validTime = time => Number.isFinite(+instant(event.date, time, event.timezone));
    if (!event.timezone || !validTime(event.start) || (event.end && !validTime(event.end))) throw Error();
  } catch {
    fail('Revisa el identificador de zona horaria y las horas locales del evento.');
  }
  if (!validPoint(event.point) || !Array.isArray(event.route) || !event.route.every(validPoint)) fail('Selecciona una ubicación válida en el mapa.');
  if (!Number.isFinite(event.distance) || event.distance < 0 || !Number.isFinite(event.price) || event.price < 0) fail('Revisa la distancia y el precio.');
  if (!Number.isInteger(event.capacity) || event.capacity < 0) fail('El cupo debe ser un número entero mayor o igual a cero.');
  if (event.price > 0 && !/^[a-z]{3}$/i.test(event.currency)) fail('Escribe un código de moneda de tres letras.');
  if (event.image && !/^assets\/event-[1-6]\.jpg$/.test(event.image)) {
    let cover;
    try {
      cover = new URL(event.image);
    } catch {
      fail('Revisa la URL de portada.');
    }
    if (!['http:', 'https:'].includes(cover.protocol)) fail('La portada debe tener una URL HTTP o HTTPS.');
  }
  const keys = new Set();
  for (const field of event.fields || []) {
    if (!field.id || keys.has(field.id) || !String(field.label || '').trim()) fail('Revisa las preguntas de inscripción.');
    keys.add(field.id);
  }
}

export const store = {
  async events() {
    const data = read();
    const who = user(data, false);
    return data.events.filter(e => !e.private || e.ownerId === who?.id);
  },
  async event(eventId) {
    return read().events.find(e => e.id === eventId) || null;
  },
  async me() {
    return user(read(), false);
  },
  async register({
    name,
    email,
    password,
    city = '',
    level = '',
    pace = ''
  }) {
    name = String(name || '').trim();
    email = normEmail(email);
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Indica tu nombre y un correo válido.');
    if (typeof password !== 'string' || password.length < 6) fail('Usa al menos seis caracteres en tu contraseña.');
    const salt = id();
    const hash = await passwordHash(password, salt);
    const profile = await change(data => {
      if (data.users.some(u => u.email === email)) fail('Ya existe una cuenta con este correo.');
      const profile = {
        id: id(),
        name,
        email,
        city,
        level,
        pace
      };
      data.users.push({
        ...profile,
        salt,
        hash
      });
      return profile;
    });
    localStorage.setItem(sessionKey, profile.id);
    return profile;
  },
  async login(email, password) {
    const data = read();
    const record = data.users.find(u => u.email === normEmail(email));
    if (!record || await passwordHash(password, record.salt) !== record.hash) fail('Correo o contraseña incorrectos.');
    localStorage.setItem(sessionKey, record.id);
    return user(data);
  },
  async logout() {
    localStorage.removeItem(sessionKey);
  },
  async saveEvent(input) {
    return change(data => {
      const who = user(data);
      const old = input.id ? owned(data, input.id) : null;
      const event = {
        route: [],
        fields: [],
        distance: 0,
        price: 0,
        private: false,
        ...old,
        ...input,
        id: old?.id || id(),
        ownerId: who.id
      };
      event.capacity = Number(event.capacity);
      event.distance = event.route?.length > 1 ? Math.round(routeKm(event.route) * 100) / 100 : Number(event.distance);
      event.price = Number(event.price);
      checkEvent(event);
      const schedule = dates(event);
      for (const day of schedule.slice(1)) {
        if (!Number.isFinite(+instant(day, event.start, event.timezone)) ||
            (event.end && !Number.isFinite(+instant(day, event.end, event.timezone)))) {
          fail('El cambio de hora afecta la salida del ' + day + '. Elige otro horario.');
        }
      }
      const changedSchedule = !old || event.recurrence !== old.recurrence || event.until !== old.until;
      event.seriesId = old?.seriesId || event.id;
      if (old) {
        if (event.capacity && event.capacity < count(data, event.id).confirmed) fail('El cupo debe cubrir las inscripciones confirmadas.');
        data.events[data.events.indexOf(old)] = event;
      } else {
        data.events.push(event);
      }
      if (changedSchedule) {
        const future = data.events.filter(other => other.id !== event.id && other.seriesId === event.seriesId && other.date >= (old?.date || event.date));
        const keep = new Set(schedule.slice(1));
        const removed = new Set(future.filter(other => !keep.has(other.date)).map(other => other.id));
        if (data.registrations.some(r => removed.has(r.eventId))) fail('Una fecha que deseas quitar ya tiene participantes. Gestiona esas inscripciones primero.');
        data.events = data.events.filter(other => !removed.has(other.id));
        for (const day of keep) {
          const retained = future.find(other => other.date === day);
          if (retained) {
            retained.recurrence = event.recurrence;
            retained.until = event.until;
          } else data.events.push({
            ...event,
            id: id(),
            date: day
          });
        }
      }
      return event;
    });
  },
  async deleteEvent(eventId) {
    return change(data => {
      owned(data, eventId);
      data.events = data.events.filter(e => e.id !== eventId);
      data.registrations = data.registrations.filter(r => r.eventId !== eventId);
    });
  },
  async enroll(eventId, answers = {}) {
    return change(data => {
      const who = user(data);
      const event = data.events.find(e => e.id === eventId);
      if (!event) fail('Este evento ya no está disponible.');
      if (+instant(event.date, event.start, event.timezone) < Date.now()) fail('Las inscripciones para este evento ya cerraron.');
      if (data.registrations.some(r => r.eventId === eventId && r.userId === who.id)) fail('Ya te inscribiste en este evento.');
      for (const field of event.fields || []) {
        const value = answers[field.id];
        if (field.required && (value == null || value === false || String(value).trim() === '')) fail('Completa la pregunta «' + field.label + '».');
        const values = Array.isArray(value) ? value : [value];
        if (value && field.options?.length && values.some(v => !field.options.includes(v))) fail('Selecciona una opción válida en «' + field.label + '».');
      }
      if (event.waiver && ![true, 'on', 'true'].includes(answers.waiver)) fail('Debes aceptar el deslinde para inscribirte.');
      const full = event.capacity > 0 && count(data, eventId).confirmed >= event.capacity;
      if (full && !event.waitlist) fail('Ya no quedan cupos disponibles.');
      const record = {
        id: id(),
        eventId,
        userId: who.id,
        name: who.name,
        email: who.email,
        answers,
        status: full ? 'waiting' : 'confirmed',
        checkedIn: false
      };
      data.registrations.push(record);
      return record;
    });
  },
  async registrations(eventId) {
    const data = read();
    owned(data, eventId);
    return data.registrations.filter(r => r.eventId === eventId);
  },
  async mine() {
    const data = read();
    const who = user(data, false);
    return data.registrations.filter(r => r.userId === who?.id).map(r => ({
      ...r,
      event: data.events.find(e => e.id === r.eventId)
    }));
  },
  async stats(eventId) {
    return count(read(), eventId);
  },
  async manage(eventId, registrationId, action) {
    return change(data => {
      const event = owned(data, eventId);
      const record = data.registrations.find(r => r.eventId === eventId && r.id === registrationId);
      if (!record) fail('No se encontró la inscripción.');
      switch (action) {
        case 'checkin':
          if (record.status !== 'confirmed') fail('Solo puedes registrar la asistencia de participantes confirmados.');
          const today = new Intl.DateTimeFormat('sv-SE', {
            timeZone: event.timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
          }).format(new Date());
          if (today !== event.date) fail('La asistencia se registra el día del evento, según su zona horaria.');
          record.checkedIn = true;
          break;
        case 'promote':
          if (record.status !== 'waiting' || (event.capacity > 0 && count(data, eventId).confirmed >= event.capacity)) fail('No hay un cupo disponible para confirmar esta inscripción.');
          record.status = 'confirmed';
          break;
        case 'cancel':
          data.registrations = data.registrations.filter(r => r !== record);
          break;
        default:
          fail('Acción desconocida.');
      }
      return record;
    });
  }
};
