const CACHE_NAME = "fooddraft-v58";
// Las páginas legales van también: se enlazan desde la app (Ajustes, alta) y tienen que abrirse sin conexión
// (solo usan logica/i18n.js y sus textos, que ya están en la lista).
const FILES_TO_CACHE = [
  "./", "./index.html", "./app.jsx", "./auth-bootstrap.jsx", "./cargador-ui.js", "./ui/archivos.json",
  "./manifest.json", "./icon.svg", "./privacidad.html", "./terminos.html",
  "./logica/comun.js", "./logica/macros.js", "./logica/seleccion.js", "./logica/comida-calculo.js",
  "./logica/objetivos.js", "./logica/menu-generador.js", "./logica/peso.js", "./logica/salud-publica.js",
  "./logica/resumen-mensual.js", "./logica/i18n.js", "./logica/i18n-es.js", "./logica/i18n-en.js", "./logica/i18n-ca.js", "./logica/i18n-gl.js", "./logica/i18n-eu.js",
  "./logica/datos-iniciales.js", "./logica/cuestionario.js",
  "./logica/migraciones.js", "./logica/despensa.js", "./logica/lista-compra-neta.js",
  "./logica/nevera.js", "./logica/servido.js", "./logica/entreno-ejercicios.js", "./logica/entreno-nombres.js",
  "./logica/entreno-calculo.js", "./logica/entreno-plan.js", "./logica/entreno-sesion.js", "./logica/entreno-almacen.js", "./logica/entreno-operaciones.js", "./logica/menu-operaciones.js", "./logica/menu-fechas.js", "./logica/menu-dia.js", "./logica/menu-en-uso.js", "./logica/compra-notas.js", "./logica/despensa-operaciones.js",
  "./logica/informes.js", "./logica/comida-real.js", "./logica/entreno-importar.js", "./logica/periodo.js",
  "./logica/cuerpo-diario.js", "./logica/cuerpo-series.js", "./logica/mapa-corporal.js", "./logica/gimnasio.js",
  "./logica/buzon-avisos.js", "./logica/consentimientos.js", "./logica/zip.js", "./logica/xlsx.js",
  "./logica/exportacion.js", "./logica/versiones.js", "./logica/tamano-datos.js", "./logica/registro-errores.js", "./logica/sincro-sellos.js", "./logica/sincro-operaciones.js",
  "./logica/sincro-cola.js", "./logica/sincro-motor.js", "./logica/datos-operaciones.js", "./logica/apariencia-operaciones.js", "./logica/sincro-registro.js", "./logica/comidas-meses.js", "./logica/decisiones.js",
  "./logica/grupos.js", "./logica/platos.js", "./logica/entorno-firebase.js", "./logica/pila-navegacion.js", "./logica/historia-pasos.js", "./logica/buscar-por-palabras.js", "./logica/gestos.js", "./logica/mas-usado.js", "./logica/inicio-disposicion.js", "./logica/avatar.js",
  "./adaptadores/react.js", "./adaptadores/react-dom-client.js", "./adaptadores/lucide-react.js",
];

// ---------- Las librerías (React, los iconos, Firebase y Babel) ----------
// **Si algún día hubiera que hacer que todos los aparatos las descarguen otra vez** (una copia mala guardada), se cambia el nombre de
// CACHE_LIBRERIAS: subir CACHE_NAME no basta, porque esta caché no se vacía con él.
//
// Son copias de las oficiales, en carpetas con la versión en el nombre: con ese nombre, el contenido no cambia nunca (lo
// comprueba ci/ en cada push). Por eso van en una caché aparte y al revés que lo demás: se sirven del aparato sin preguntar.
// Así, subir CACHE_NAME no vuelve a descargar 5 MB, y no hay ningún otro número que acordarse de subir: qué tiene que haber
// lo dice esta lista. Al instalarse se pide lo que falte; al activarse se borra lo que ya no esté (`podarLibrerias`).
//
// La lista es exactamente los `.js` de librerias/ que se usan; los de la versión anterior, si siguen en el repositorio, no
// (lo comprueba ci/comprobaciones-fijas.mjs). Los adaptadores
// (adaptadores/) **no** van aquí, sino arriba: son código nuestro, y pueden cambiar sin que cambie la versión.
const CACHE_LIBRERIAS = "fooddraft-librerias";
const LIBRERIAS = [
  "./librerias/react-18.3.1/react.production.min.js",
  "./librerias/react-dom-18.3.1/react-dom.production.min.js",
  "./librerias/lucide-react-0.383.0/lucide-react.min.js",
  "./librerias/babel-standalone-7.29.11/babel.min.js",
  "./librerias/firebase-12.19.0/firebase-app.min.js",
  "./librerias/firebase-12.19.0/firebase-auth.min.js",
  "./librerias/firebase-12.19.0/firebase-firestore.min.js",
  "./librerias/firebase-12.19.0/firebase-functions.min.js",
  "./librerias/firebase-12.19.0/firebase-app-check.min.js",
  "./librerias/firebase-12.19.0/firebase-messaging.min.js",
  "./librerias/firebase-12.19.0/firebase-app-compat.min.js",
  "./librerias/firebase-12.19.0/firebase-messaging-compat.min.js",
];
const CARPETA_LIBRERIAS = new URL("./librerias/", self.location.href).href;

// Lo que se guarda aquí no se vuelve a pedir, así que una respuesta mala (un 404 en mitad de una publicación, un 503, una
// página de error que contesta 200) se quedaría para siempre y la app no volvería a arrancar en ese aparato.
function esCopiaBuena(respuesta) {
  return respuesta.status === 200 && !respuesta.redirected && /javascript/.test(respuesta.headers.get("Content-Type") || "");
}

async function guardarLibrerias() {
  const cache = await caches.open(CACHE_LIBRERIAS);
  await Promise.all(LIBRERIAS.map(async (ruta) => {
    if (await cache.match(ruta, { ignoreVary: true })) return;
    const respuesta = await fetch(ruta);
    // Falla la instalación entera, y sigue el service worker de antes: como con los demás archivos (`install`, abajo).
    if (!esCopiaBuena(respuesta)) throw new Error(`${ruta}: respuesta ${respuesta.status}`);
    await cache.put(ruta, respuesta);
  }));
}

async function podarLibrerias() {
  const vigentes = new Set(LIBRERIAS.map((ruta) => new URL(ruta, self.location.href).href));
  const cache = await caches.open(CACHE_LIBRERIAS);
  await Promise.all((await cache.keys()).filter(({ url }) => !vigentes.has(url)).map((peticion) => cache.delete(peticion)));
}

// Del aparato, sin preguntar. Si no está, de la red, y se guarda. No es un caso raro: al cambiar de versión una librería, en la
// primera apertura todavía manda el service worker de antes, y la página nueva le pide una carpeta que él no conoce. También
// se guarda, y el nuevo, al instalarse, ya la encuentra.
async function servirLibreria(evento) {
  const { request } = evento;
  // Si el almacén del navegador falla (sin sitio, bloqueado), como si no estuviera guardada: la app tiene que abrir igual.
  const cache = await caches.open(CACHE_LIBRERIAS).catch(() => null);
  const copia = cache && (await cache.match(request, { ignoreVary: true }).catch(() => undefined));
  if (copia) return copia;
  const respuesta = await fetch(request);
  if (cache && esCopiaBuena(respuesta)) evento.waitUntil(cache.put(request, respuesta.clone()).catch(() => {}));
  return respuesta;
}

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
  importScripts("./librerias/firebase-12.19.0/firebase-app-compat.min.js");
  importScripts("./librerias/firebase-12.19.0/firebase-messaging-compat.min.js");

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
  event.waitUntil(Promise.all([
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(FILES_TO_CACHE);
      const lista = await (await fetch("./ui/archivos.json", { cache: "no-store" })).json();
      await cache.addAll(lista.map((ruta) => "./" + ruta));
    }),
    guardarLibrerias(),
  ]));
  self.skipWaiting();
});

// Se borran las cachés de las versiones anteriores, también la de cuando las librerías venían de otras webs
// (`fooddraft-cdn-v2`, hasta diciembre de 2026), y las librerías que ya no se usan.
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== CACHE_LIBRERIAS).map((k) => caches.delete(k)))
    ),
    podarLibrerias(),
  ]));
  self.clients.claim();
});

// Estrategia "red primero", para todo lo nuestro menos las librerías: si hay conexión, siempre coge la versión más
// reciente del servidor (y la guarda en caché de paso). Solo usa la copia guardada si no hay conexión.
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
  // Lo de otras webs (Firestore, Authentication, reCAPTCHA) son datos y llamadas en vivo: no pasa por aquí.
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Solo los `.js`: los textos de las licencias, si alguien los abre, van como cualquier otro archivo.
  if (event.request.method === "GET" && url.href.startsWith(CARPETA_LIBRERIAS) && url.pathname.endsWith(".js")) {
    event.respondWith(servirLibreria(event));
    return;
  }

  event.respondWith(
    fetch(event.request, { cache: "no-cache" })
      .then((response) => {
        // Una respuesta de error (un 503, un 404 en mitad de una publicación) llega a la página, pero no se guarda: borraría la copia
        // buena, y la app no abriría sin conexión. Con un adaptador (adaptadores/) sería React entero.
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
