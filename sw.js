const CACHE_NAME = "fooddraft-v52";
// Las páginas legales van también: se enlazan desde la app (Ajustes, alta) y tienen que abrirse sin conexión
// (solo usan logica/i18n.js, que ya está en la lista).
const FILES_TO_CACHE = [
  "./", "./index.html", "./app.jsx", "./auth-bootstrap.jsx", "./cargador-ui.js", "./ui/archivos.json",
  "./manifest.json", "./icon.svg", "./privacidad.html", "./terminos.html",
  "./logica/comun.js", "./logica/macros.js", "./logica/seleccion.js", "./logica/comida-calculo.js",
  "./logica/objetivos.js", "./logica/menu-generador.js", "./logica/peso.js", "./logica/salud-publica.js",
  "./logica/resumen-mensual.js", "./logica/i18n.js", "./logica/datos-iniciales.js", "./logica/cuestionario.js",
  "./logica/migraciones.js", "./logica/despensa.js", "./logica/lista-compra-neta.js",
  "./logica/nevera.js", "./logica/entreno-ejercicios.js", "./logica/entreno-nombres.js",
  "./logica/entreno-calculo.js", "./logica/entreno-plan.js", "./logica/entreno-sesion.js", "./logica/entreno-almacen.js", "./logica/entreno-operaciones.js", "./logica/menu-operaciones.js", "./logica/menu-fechas.js", "./logica/despensa-operaciones.js",
  "./logica/informes.js", "./logica/comida-real.js", "./logica/entreno-importar.js", "./logica/periodo.js",
  "./logica/cuerpo-diario.js", "./logica/cuerpo-series.js", "./logica/mapa-corporal.js", "./logica/gimnasio.js",
  "./logica/buzon-avisos.js", "./logica/consentimientos.js", "./logica/zip.js", "./logica/xlsx.js",
  "./logica/exportacion.js", "./logica/versiones.js", "./logica/tamano-datos.js", "./logica/registro-errores.js", "./logica/sincro-sellos.js", "./logica/sincro-operaciones.js",
  "./logica/sincro-cola.js", "./logica/sincro-motor.js", "./logica/datos-operaciones.js", "./logica/sincro-registro.js", "./logica/comidas-meses.js", "./logica/decisiones.js",
  "./logica/grupos.js", "./logica/entorno-firebase.js",
];

// ---------- Al pulsar una notificación ----------
// Lleva a la app: si ya estaba abierta, la pone delante y le dice qué aviso se ha pulsado; si no, la abre con eso en la «#» de
// la dirección. A qué pantalla va cada uno lo decide la app (logica/buzon-avisos.js, `destinoDeAviso`, que cuenta también por
// qué la «#»; ui/estado/avisos.js), que es la que sabe qué pantallas tiene. Hasta diciembre de 2026 nadie escuchaba el toque, y
// el aviso solo se cerraba.
//
// Se escucha antes de cargar Firebase, y a propósito: su librería también escucha el toque de las que enseña ella (abajo) y, sin
// una dirección en el mensaje, solo las cierra. El primero en escuchar es este, que no deja pasar el toque a los demás.
self.addEventListener("notificationclick", (event) => {
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil(abrirDesdeAviso(event.notification));
});

// Las ventanas de la app: su portada, con o sin `index.html`. Las páginas legales y validacion/ cuelgan de la misma dirección,
// pero no son la app: ponerlas delante no llevaría a ninguna pantalla.
function esVentanaDeLaApp(cliente) {
  const { origin, pathname } = new URL(cliente.url);
  const portada = new URL(self.registration.scope);
  return origin === portada.origin && (pathname === portada.pathname || pathname === `${portada.pathname}index.html`);
}

async function abrirDesdeAviso(notificacion) {
  // Firebase guarda el mensaje entero en `data.FCM_MSG`. Sin etiqueta solo iba el recordatorio de pesaje (hasta que se
  // desplegaron las funciones que la mandan siempre), así que es la de reserva.
  const mensaje = (notificacion.data && notificacion.data.FCM_MSG) || {};
  const datos = mensaje.data || {};
  const aviso = datos.tag || notificacion.tag || "recordatorio-pesaje";
  const dia = datos.dia || "";
  const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const abierta = ventanas.find(esVentanaDeLaApp);
  if (abierta) {
    try {
      const delante = await abierta.focus();
      (delante || abierta).postMessage({ tipo: "aviso-pulsado", aviso, dia });
      return;
    } catch (e) {
      // El navegador no ha dejado ponerla delante (o se acababa de cerrar): se abre otra.
    }
  }
  await self.clients.openWindow(`./index.html#${new URLSearchParams({ aviso, dia })}`);
}

// ---------- Notificaciones push en segundo plano (Fase 6) ----------
// Se usa el SDK "compat" de Firebase por importScripts en vez de los módulos ES que usa el resto
// de la app (ver auth-bootstrap.jsx e index.html): es la forma que documenta Firebase para
// service workers clásicos como este (registrado sin {type:"module"} en index.html), y funciona
// igual en todos los navegadores sin depender de que soporten "module workers". Solo se activa si
// el navegador soporta FCM — si falla la carga (sin conexión la primera vez, navegador sin
// soporte), el resto del service worker (caché offline de arriba) sigue funcionando igual.
try {
  importScripts("https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js");

  // El mismo proyecto que la página (auth-bootstrap.jsx): en el ordenador de desarrollo, el de pruebas, para que
  // las notificaciones se puedan probar en `localhost` con cuentas inventadas (R8); en cualquier otro host,
  // producción. Si cambia la regla allí, cambia aquí.
  const ES_ENTORNO_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
  firebase.initializeApp(ES_ENTORNO_LOCAL ? {
    apiKey: "AIzaSyDEx-oQAUHgBSHRY-O--OquKYteA4zMcAk",
    authDomain: "rueda-de-platos-dev.firebaseapp.com",
    projectId: "rueda-de-platos-dev",
    storageBucket: "rueda-de-platos-dev.firebasestorage.app",
    messagingSenderId: "233926898265",
    appId: "1:233926898265:web:9e2ba470d45eaca0f7b748",
  } : {
    apiKey: "AIzaSyDFTu5zVLHA7KjXiW7tKM1Ufa-vY2L8A_o",
    authDomain: "rueda-de-platos.firebaseapp.com",
    projectId: "rueda-de-platos",
    storageBucket: "rueda-de-platos.firebasestorage.app",
    messagingSenderId: "477523566905",
    appId: "1:477523566905:web:130cdede8cb500cbdac8e8",
  });

  // Con esto basta: con la app cerrada o en segundo plano, la librería enseña ella sola los mensajes que llevan `notification`,
  // que son todos los de functions/. **No hay que enseñarlos también aquí** (`onBackgroundMessage` con `showNotification`): así
  // estuvo hasta diciembre de 2026, y cada aviso salía dos veces. Con la app abierta y delante no se enseña nada.
  // El título, el texto y la etiqueta (para que un aviso no sustituya a otro) los pone la función (functions/buzonAvisos.js). Sin
  // icono en PNG todavía, el navegador usa el suyo; cuando exista, va también en ese mensaje (`webpush.notification.icon`).
  firebase.messaging();
} catch (e) {
  // No pasa nada: el resto del service worker (caché offline) sigue funcionando sin notificaciones.
}

// Los archivos de la interfaz (ui/) no se listan aquí a mano: se leen de ui/archivos.json, la misma
// lista que usa cargador-ui.js, para que no se pueda olvidar ninguno (ver CLAUDE.md). Si algún
// archivo de la lista no existe, la instalación falla entera y se queda la versión anterior del
// service worker — mejor eso que una versión nueva que no funcione sin conexión.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(FILES_TO_CACHE);
      const lista = await (await fetch("./ui/archivos.json", { cache: "no-store" })).json();
      await cache.addAll(lista.map((ruta) => "./" + ruta));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== CACHE_CDN).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ---------- Librerías de los CDN (React, lucide, Babel, Firebase) ----------
// La app no arranca sin React, Babel y Firebase, que no son archivos nuestros: los sirven esm.sh, unpkg y
// gstatic. Hasta octubre de 2026 este service worker los dejaba pasar sin guardar copia, y solo estaban en la
// caché HTTP del navegador, que caduca: esm.sh sirve algunas piezas intermedias (p. ej. el `scheduler` que
// importa react-dom) con max-age=600. Comprobado a mano el 29-oct-2026: con la app abierta por última vez hacía
// más de 10 minutos y sin red, esa pieza fallaba y la app se quedaba en el marcador de arranque, sin llegar
// siquiera a la pantalla de «No se han podido cargar tus datos».
//
// Ahora se guardan en una caché propia, con la misma estrategia que lo nuestro (red primero, la copia solo sin
// conexión), así que con red nada cambia. Va aparte de CACHE_NAME para que subir de versión no la vacíe: sus
// direcciones llevan la versión de la librería, así que una copia vieja nunca se confunde con una nueva.
// Lo que sí hace falta es podarla: nadie más sabe qué copias han dejado de usarse, y cada versión nueva de una
// librería añadiría las suyas para siempre. **Al cambiar la versión de una librería en los importmaps (o la de
// Babel o la de Firebase de este archivo), sube CACHE_CDN**: activate borra entonces la caché anterior entera
// y la nueva se rellena sola en la siguiente apertura con red (una apertura sin red justo después de ese cambio
// no tendría copias: el mismo caso que la primera vez que se abre la app). Solo
// los hosts de la lista (nunca Firestore, Authentication ni App Check, que son datos y llamadas en vivo), solo
// GET y solo respuestas correctas y legibles (CORS: las de módulos y la de Babel con `crossorigin` lo son; el
// `integrity` de Babel se sigue comprobando igual sobre la copia).
const CACHE_CDN = "fooddraft-cdn-v2";
function esLibreriaDeCDN(url) {
  if (url.hostname === "esm.sh" || url.hostname === "unpkg.com") return true;
  return url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/");
}

// Estrategia "red primero": si hay conexión, siempre coge la versión más reciente del servidor
// (y la guarda en caché de paso). Solo usa la copia guardada si no hay conexión.
// Así, cada vez que actualices los archivos en GitHub, se refleja solo la próxima vez que abras
// la app con internet, sin tener que borrar nada a mano.
// { cache: "no-cache" } es la parte que hace esto de verdad "red primero": sin esto, un fetch()
// normal puede devolver la copia que el propio navegador tenga en su caché HTTP (GitHub Pages
// sirve estos archivos con Cache-Control: max-age=600) sin llegar a tocar el servidor — el service
// worker "cree" que pidió lo último, pero recibe una copia de hasta 10 minutos de antigüedad.
// «no-cache» pregunta siempre al servidor, pero con la copia que tenga (If-None-Match / ETag): si el
// archivo no ha cambiado, la respuesta es un 304 de unos bytes y se usa esa copia. Hasta octubre de 2026
// era «no-store», que también iba siempre al servidor pero sin preguntar nada: cada apertura descargaba
// enteros los ~140 archivos propios (~2,3 MB), aunque no hubiera cambiado ninguno.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    if (event.request.method !== "GET" || !esLibreriaDeCDN(url)) return;
    // Sin `cache: "no-cache"`: estas direcciones llevan la versión, así que la caché HTTP del navegador
    // puede servirlas mientras le dure (como hasta ahora). `ignoreVary`: esm.sh varía la respuesta por
    // cabeceras que el service worker no ve (User-Agent, Origin), y sin esto la copia podría no encontrarse.
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.ok && response.type === "cors") {
            const clone = response.clone();
            caches.open(CACHE_CDN).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request, { ignoreVary: true }).then((copia) => copia || Promise.reject(new Error("sin red y sin copia")))
        )
    );
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
