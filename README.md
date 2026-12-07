# RunMap

Sitio estático en español para descubrir, organizar y gestionar eventos deportivos. Usa módulos JavaScript nativos, un router por hash y fotografías ilustrativas generadas para el proyecto, guardadas en `assets/`.

## Abrir localmente

Desde este directorio, ejecuta:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Abre **http://localhost:8000**. El servidor entrega directamente los archivos del proyecto. No se necesitan paquetes, claves de API ni compilación. Los módulos ES necesitan un origen HTTP y WebCrypto y la geolocalización requieren localhost o HTTPS.

## Recorrido

- **Explorar** permite combinar texto, tipo de actividad, nivel, fechas, kilómetros de ruta y precio. El radio de cercanía mide la distancia en línea recta desde tu ubicación hasta el punto de encuentro. Puedes ordenar por fecha o por cercanía.
- **Mapa** muestra los eventos con marcadores por disciplina y agrupa puntos próximos. Una búsqueda explícita de lugar centra el mapa. **Calendario** muestra cada salida en su fecha local.
- **Crear evento** requiere una cuenta. Elige el punto de encuentro y cambia el selector del editor para dibujar la ruta. Puedes deshacer puntos, cerrar el circuito o introducir coordenadas con el teclado. La distancia es la suma de los segmentos dibujados. Puedes indicar una distancia prevista cuando todavía no haya trazado.
- El **constructor de inscripción** admite diez preguntas predeterminadas, campos propios, opciones de selección y preguntas obligatorias. El deslinde aparece cuando el organizador escribe su texto.
- **Ficha del evento** reúne mapa, elevación estimada, pronóstico para la hora de salida, cupos, inscripción y lista de espera. Incluye indicaciones de llegada, enlace compartible, WhatsApp, archivo ICS y Google Calendar.
- **Mi perfil** contiene los eventos organizados y las inscripciones. El panel del organizador muestra las respuestas, permite buscar, cancelar, promover desde la espera cuando hay plazas y exportar CSV. La asistencia se registra el día de la actividad según su zona horaria.
- Las repeticiones crean fechas independientes con sus propios cupos e inscripciones. Editar datos ordinarios o eliminar una fecha afecta a esa salida. Cambiar la frecuencia o el fin de repetición ajusta las fechas siguientes y protege aquellas que ya tienen inscripciones.
- Los eventos privados son accesibles por enlace y quedan fuera del explorador de otras cuentas. El precio es informativo y los pagos se coordinan con el organizador.

La primera visita carga seis ejemplos fechados a partir de ese día, con recorridos ilustrativos en Santiago, Ciudad de México, Madrid, Buenos Aires, Bogotá y Lima. Para probar la lista de espera, crea un evento de un cupo y usa dos cuentas participantes en el mismo navegador.

## Datos y seguridad de la versión local

`js/store.js` concentra la persistencia y expone una interfaz asíncrona. Las claves de almacenamiento son `runmap.database.v1` y `runmap.session.v1`. Las contraseñas se guardan como un hash SHA-256 con sal aleatoria mediante WebCrypto. Las vistas escapan los textos, restringen las URL de imagen y neutralizan fórmulas en el CSV.

Los datos pertenecen al navegador y al origen exacto del sitio, incluido el puerto. Cambiar de dispositivo, perfil de navegador u origen abre un conjunto de datos independiente. Borrar el almacenamiento elimina las cuentas y registros locales. Un enlace a un evento creado por un usuario solo puede abrirse en un navegador que tenga ese registro.

La autorización del organizador se comprueba en la capa de datos, pero una persona con acceso al perfil del navegador puede leer o modificar localStorage. Utiliza datos ficticios para probar los formularios médicos y de contacto. Los registros locales carecen de cifrado, respaldo y sincronización entre dispositivos.

## Servicios externos

Leaflet y Leaflet.markercluster se cargan desde jsDelivr bajo demanda. Las teselas son de OpenStreetMap. Nominatim recibe la consulta de lugar únicamente al enviarla, con caché en memoria y una pausa mínima entre consultas. El proveedor puede cambiarse mediante la etiqueta `meta[name="geocoder"]` de `index.html`. El servicio público fija un máximo global de una solicitud por segundo por aplicación. Antes de habilitar tráfico compartido, centraliza la caché y ese límite en el servidor. [Política de Nominatim](https://operations.osmfoundation.org/policies/nominatim/)

Open-Meteo recibe las coordenadas del encuentro para el tiempo y muestras del recorrido para la elevación. La ficha muestra el estado de disponibilidad si la fecha queda fuera del horizonte de pronóstico o si el proveedor falla. La lista, las imágenes de muestra y los datos locales funcionan sin estos servicios una vez cargado el sitio.

## Migrar la persistencia a Sites

Sites admite D1 mediante un binding de un Worker. La interfaz de `store.js` permite mantener los componentes de presentación al sustituir el adaptador local por llamadas HTTP.

1. Crea un Worker con un binding D1 denominado `DB`. Define tablas para usuarios, sesiones, eventos, preguntas, inscripciones y respuestas. Usa claves foráneas, un índice por fecha y una restricción única por evento y participante.
2. Implementa en el servidor las operaciones existentes de lectura, cuentas, guardado y borrado de eventos, inscripciones, estadísticas y gestión. Conserva las firmas y estructuras devueltas por `store`. Mantén una prueba de contrato para cada operación.
3. Emite sesiones con cookies HttpOnly, Secure y SameSite. Verifica permisos, fechas y formularios en el servidor, evita exponer hashes y respuestas a otros participantes y reemplaza el hash de demostración por un derivador de contraseñas apropiado. Incluye protección CSRF para las escrituras.
4. Resuelve la asignación de plazas, inscripciones duplicadas y promociones con operaciones atómicas en D1. Aplica las migraciones y carga los ejemplos una sola vez en el entorno compartido.
5. Sustituye las operaciones locales de `store.js` por peticiones al Worker. Una importación desde un navegador debe ser explícita y asociar las cuentas a identidades verificadas. Los identificadores de sesión locales son datos manipulables.

Para una futura publicación **solo estática** con Sites, copia `index.html`, `css/`, `js/` y `assets/` a `dist/` sin transformarlos y configura ese directorio en el manifiesto de hosting después de obtener el identificador del sitio. Esta entrega local no registra proyectos ni contiene credenciales o identificadores de despliegue.

## Verificación de sintaxis

```sh
for archivo in js/*.js; do node --check "$archivo" || exit 1; done
```
