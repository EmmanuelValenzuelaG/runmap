import {
  types,
  levels,
  routeKm
} from './utils.js';

const locations = [
  ['Amanecer en San Cristóbal', 'Santiago', 'Chile', 'America/Santiago', 'Acceso Pedro de Valdivia Norte', [-33.4191, -70.6215],
    [
      [-33.4191, -70.6215],
      [-33.4175, -70.6235],
      [-33.4172, -70.6289],
      [-33.4202, -70.6325],
      [-33.4219, -70.6336]
    ], 8, 1, 1, 'Subimos juntos por los senderos del cerro San Cristóbal para ver amanecer sobre Santiago. Reagrupamos en los miradores y volvemos al acceso.'
  ],
  ['Rodaje en Chapultepec', 'Ciudad de México', 'México', 'America/Mexico_City', 'Puerta de los Leones, Bosque de Chapultepec', [19.4223, -99.1754],
    [
      [19.4223, -99.1754],
      [19.4215, -99.1782],
      [19.4193, -99.1813],
      [19.4184, -99.1850],
      [19.4214, -99.1850],
      [19.4233, -99.1817]
    ], 6, 0, 0, 'Una vuelta al bosque a ritmo de conversación. Pasamos por el lago y cerramos con estiramientos en grupo.'
  ],
  ['Series en El Retiro', 'Madrid', 'España', 'Europe/Madrid', 'Puerta de Alcalá, entrada al parque', [40.4207, -3.6888],
    [
      [40.4207, -3.6888],
      [40.4204, -3.6852],
      [40.4175, -3.6834],
      [40.4144, -3.6834],
      [40.4145, -3.6865],
      [40.4186, -3.6866]
    ], 7, 2, 1, 'Calentamiento en grupo y bloques de velocidad en el paseo de coches. Ajustamos las series por ritmo y terminamos con un trote suave.'
  ],
  ['Fondo por los Bosques de Palermo', 'Buenos Aires', 'Argentina', 'America/Argentina/Buenos_Aires', 'Entrada al Rosedal, avenida Iraola', [-34.5723, -58.4166],
    [
      [-34.5723, -58.4166],
      [-34.5708, -58.4158],
      [-34.5688, -58.4195],
      [-34.5700, -58.4223],
      [-34.5731, -58.4192]
    ], 15, 3, 2, 'Un fondo progresivo entre los lagos y caminos de Palermo. Llevá agua para las paradas de reagrupamiento.'
  ],
  ['Vuelta al Simón Bolívar', 'Bogotá', 'Colombia', 'America/Bogota', 'Acceso Calle 63, Parque Simón Bolívar', [4.6628, -74.0958],
    [
      [4.6628, -74.0958],
      [4.6616, -74.0974],
      [4.6584, -74.0929],
      [4.6610, -74.0908],
      [4.6644, -74.0946]
    ], 5, 4, 0, 'Rodaje suave por los caminos del parque con pausas para hidratación. Ideal para soltar las piernas y conocer al grupo.'
  ],
  ['Malecón de Miraflores', 'Lima', 'Perú', 'America/Lima', 'Parque del Amor, Miraflores', [-12.1269, -77.0380],
    [
      [-12.1269, -77.0380],
      [-12.1255, -77.0398],
      [-12.1228, -77.0432],
      [-12.1195, -77.0455],
      [-12.1158, -77.0505]
    ], 10, 0, 1, 'Recorremos el malecón con vistas al Pacífico hasta el punto de retorno. Hay grupos de ritmo y una pausa al final para compartir.'
  ]
];

export function seedEvents(now = new Date()) {
  return locations.map(([title, city, country, timezone, meeting, point, route, distance, type, level, description], i) => {
    const day = new Date(now);
    day.setUTCDate(day.getUTCDate() + 1 + i * 2);
    const itinerary = i === 0 || i === 5 ? route.concat(route.slice(0, -1).reverse()) : route.concat([point]);
    const laps = Math.max(1, Math.round(distance / routeKm(itinerary)));
    const trace = [...itinerary, ...Array.from({
      length: laps - 1
    }, () => itinerary.slice(1)).flat()];
    return {
      id: 'runmap-' + (i + 1),
      ownerId: 'club-' + (i + 1),
      title,
      city,
      country,
      timezone,
      meeting,
      point,
      route: trace,
      distance: Math.round(routeKm(trace) * 10) / 10,
      description,
      type: types[type],
      level: levels[level],
      date: day.toISOString().slice(0, 10),
      start: ['06:30', '07:00', '08:00', '07:30', '08:00', '06:30'][i],
      end: '09:30',
      recurrence: 'none',
      until: '',
      pace: ['6:00', '6:30', '5:00', '5:30', '7:00', '6:00'][i],
      capacity: [24, 30, 20, 25, 20, 30][i],
      waitlist: true,
      price: [0, 0, 5, 0, 0, 0][i],
      currency: ['CLP', 'MXN', 'EUR', 'ARS', 'COP', 'PEN'][i],
      image: 'assets/event-' + (i + 1) + '.jpg',
      equipment: 'Agua y zapatillas cómodas',
      contact: 'club' + (i + 1) + '@example.org',
      private: false,
      fields: [{
        id: 'name',
        label: 'Nombre completo',
        type: 'text',
        required: true
      }, {
        id: 'email',
        label: 'Correo electrónico',
        type: 'email',
        required: true
      }, {
        id: 'club',
        label: 'Club de running',
        type: 'text',
        required: false
      }],
      waiver: 'He leído los requisitos del evento y acepto participar bajo mi responsabilidad.'
    };
  });
}
