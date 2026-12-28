import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from "firebase/auth";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  updateDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  writeBatch,
  runTransaction,
} from "firebase/firestore";
import { getFunctions, httpsCallable, connectFunctionsEmulator } from "firebase/functions";
import { initializeAppCheck, ReCaptchaV3Provider, getToken as getTokenAppCheck } from "firebase/app-check";
import { getMessaging, getToken, deleteToken } from "firebase/messaging";
import { t, IDIOMAS_DISPONIBLES, DEFAULT_IDIOMA, leerIdiomaGuardado, guardarIdiomaLocal, idiomaListo, cargarIdioma, cargarIdiomaConTope } from "i18n";
import {
  quiereAvisos, tokensConSitio, claveFirmaBuzon, claveTokenDeAntesBorrado, CLAVE_ESTRENAR_TOKEN, estadoDelPermiso,
  planSincronizacion, decidirBuzon, firmaAlQuitarAvisos, decidirAlSalir, camposBuzon,
} from "buzon-avisos";
import { TIPOS, idsConsentimientos, idsFirmasGuardadas, idFirmaPeriodo, consentimientosPendientes, documentosAFirmar } from "consentimientos";
import { protegerVersiones, EVENTO_VERSION_MAYOR } from "versiones";
import { vigilarTamano } from "tamano-datos";
import { entornoFirebase, PROYECTO_EMULADOR, EMULADORES } from "entorno-firebase";
import { crearRegistroErrores, publicacionDe, navegadorDe, sistemaDe } from "registro-errores";
import { cargarApp, archivosDeLaApp } from "cargador-ui";

// Identificadores públicos de los proyectos de Firebase (no son claves secretas, es normal que
// se vean en el código fuente de cualquier web que use Firebase).
// Dos proyectos (auditoría de noviembre de 2026, R24 y D9): la app real usa `rueda-de-platos`, y
// cuando se abre en el ordenador de desarrollo (localhost) usa `rueda-de-platos-dev`, una base
// aparte con cuentas y datos inventados. Así un error mientras se prueba (una migración mal
// escrita, un bucle de escritura, unas reglas nuevas) nunca toca los datos de salud de las
// cuentas reales. Se elige por el nombre del host porque no hay build ni variables de entorno.
// Cualquier host que no sea local cae en producción: así ningún usuario real puede acabar en la
// base de pruebas por un descuido.
const FIREBASE_PRODUCCION = {
  apiKey: "AIzaSyDFTu5zVLHA7KjXiW7tKM1Ufa-vY2L8A_o",
  authDomain: "rueda-de-platos.firebaseapp.com",
  projectId: "rueda-de-platos",
  storageBucket: "rueda-de-platos.firebasestorage.app",
  messagingSenderId: "477523566905",
  appId: "1:477523566905:web:130cdede8cb500cbdac8e8",
};
const FIREBASE_PRUEBAS = {
  apiKey: "AIzaSyDEx-oQAUHgBSHRY-O--OquKYteA4zMcAk",
  authDomain: "rueda-de-platos-dev.firebaseapp.com",
  projectId: "rueda-de-platos-dev",
  storageBucket: "rueda-de-platos-dev.firebasestorage.app",
  messagingSenderId: "233926898265",
  appId: "1:233926898265:web:9e2ba470d45eaca0f7b748",
};
// El tercero, solo para las pruebas de la app con código (punto 15b-3a del plan; documentacion/pruebas-automaticas.md):
// los emuladores de Firebase, que corren en el mismo ordenador o en la máquina de GitHub. Solo con un host local **y**
// `?emulador=1` en la dirección (logica/entorno-firebase.js, donde está el porqué; validacion/ prueba que en
// producción no puede pasar). El proyecto no existe en la nube (`demo-…`) y la clave no es de ningún sitio: los
// emuladores aceptan cualquiera.
const FIREBASE_EMULADOR = {
  apiKey: "clave-de-los-emuladores",
  authDomain: `${PROYECTO_EMULADOR}.firebaseapp.com`,
  projectId: PROYECTO_EMULADOR,
};
const ENTORNO_FIREBASE = entornoFirebase(location);
const EN_EMULADOR = ENTORNO_FIREBASE === "emulador";
// Local es también el emulador: todo lo que en local se hace distinto (sin App Check, el proyecto de pruebas para las
// notificaciones) vale también para él, salvo lo que se dice al lado.
const ES_ENTORNO_LOCAL = ENTORNO_FIREBASE !== "produccion";
const firebaseConfig = EN_EMULADOR ? FIREBASE_EMULADOR : ES_ENTORNO_LOCAL ? FIREBASE_PRUEBAS : FIREBASE_PRODUCCION;

// ---------- Registro de errores ----------
// `window.registrarError(codigo, error, { operacion })`: cuenta un fallo a quien mantiene la app (R18). Qué se manda, qué
// no y por qué, en logica/registro-errores.js; aquí solo se le da lo del navegador y se envía. No devuelve nada ni lanza
// nunca, y va al lado del `console.warn` de cada sitio, sin quitarlo. Es lo primero que se crea, para que un fallo del
// resto del arranque también llegue.
// Las funciones viven en Bélgica, junto a los datos (auditoría de noviembre de 2026, R7). Sin región, el SDK llama a
// `us-central1`, donde estaban antes. La misma que `setGlobalOptions` en functions/index.js: si cambia una, cambia la
// otra (si no, todas las llamadas darían «not-found»).
const REGION_FUNCIONES = "europe-west1";
let appCheck = null; //          solo en producción (abajo)
let registroDelMotor = null; //  las operaciones del motor, en cuanto se cargan sus módulos (iniciarMotor)

// Con un `fetch` a mano y no con `httpsCallable`, que manda siempre la sesión: así el identificador de la cuenta no sale del
// aparato con el aviso, y un error por una sesión caducada también llega (la función rechazaría esa sesión). La función pide
// App Check. `no-referrer`: tampoco la dirección de la página. `keepalive`: que salga aunque se cierre la app justo después.
async function enviarErrorAlRegistro(aviso) {
  if (!appCheck) return;
  const { token } = await getTokenAppCheck(appCheck);
  await fetch(`https://${REGION_FUNCIONES}-${firebaseConfig.projectId}.cloudfunctions.net/registrarError`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Firebase-AppCheck": token },
    body: JSON.stringify({ data: aviso }),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
  });
}

const APARATO = {
  publicacion: publicacionDe(document.lastModified),
  navegador: navegadorDe(navigator.userAgent),
  sistema: sistemaDe(navigator.userAgent, navigator.maxTouchPoints),
  instalada: window.matchMedia("(display-mode: standalone)").matches,
};
const registroErrores = crearRegistroErrores({
  entorno: () => ({
    base: new URL("./", document.baseURI).href,
    archivos: archivosDeLaApp(),
    enLinea: navigator.onLine !== false,
    esOperacion: (nombre) => !!(registroDelMotor && registroDelMotor.operacion(nombre)),
    aparato: APARATO,
  }),
  enviar: enviarErrorAlRegistro,
  // En localhost y con los emuladores no se envía nada (el proyecto de pruebas no tiene funciones): se ve lo que saldría. Las
  // pruebas de la app (ci/pruebas-app/) leen esta línea.
  local: ES_ENTORNO_LOCAL,
  ensenar: (aviso) => console.info(`Registro de errores (aquí no se envía): ${JSON.stringify(aviso)}`),
  automatico: navigator.webdriver === true,
});
window.registrarError = registroErrores.registrar;
window.addEventListener("online", registroErrores.alVolverLaRed);
// Lo que nadie ha recogido. Solo se manda si es de un archivo de la app (o, en una promesa, si es un error de Firebase): las
// extensiones del navegador también fallan aquí dentro.
window.addEventListener("error", (e) => window.registrarError("app.excepcion", e.error));
window.addEventListener("unhandledrejection", (e) => window.registrarError("app.promesa", e.reason));

const firebaseApp = initializeApp(firebaseConfig);

// App Check: añade un "sello" a cada petición para demostrar que viene de verdad de esta web,
// y no de alguien que ha copiado la configuración pública. Debe activarse antes de usar
// cualquier otro servicio de Firebase (Auth, Firestore, AI Logic...).
// Solo en producción: la clave de reCAPTCHA está atada a los dominios reales y en localhost haría
// falta un token de depuración, que es justo lo que se quiere quitar de producción. El proyecto de
// pruebas no exige App Check, así que en local se trabaja sin él.
if (!ES_ENTORNO_LOCAL) {
  appCheck = initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaV3Provider("6LdZOYItAAAAADUcPXKC-RGNnc_b35H2qxgfGu0f"),
    isTokenAutoRefreshEnabled: true,
  });
}

const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
const functions = getFunctions(firebaseApp, REGION_FUNCIONES);

// Con `?emulador=1` (arriba): las cuentas, la base de datos y las funciones, a los emuladores. Tiene que ser aquí, justo
// después de crear cada servicio y antes de usarlo (leer la sesión guardada, la primera lectura): luego Firebase ya no
// deja cambiarlo. `disableWarnings` quita el cartel que el emulador de cuentas pinta dentro de la página («Running in
// emulator mode»): taparía botones en las pruebas y en sus vídeos. Quita también su aviso de la consola (en el SDK, los
// dos salen de la misma función), así que la pista de que la app está en los emuladores la deja aquí un `console.info`
// propio: quien abra `?emulador=1` a mano, o mire la traza de una prueba, lo ve. Es `info` y no `warn`: no es un fallo, y
// las pruebas no lo cuentan. Las funciones no tienen emulador en marcha: la llamada se queda en el ordenador y la prueba
// que la necesite contesta por ella (EMULADORES, en logica/entorno-firebase.js).
if (EN_EMULADOR) {
  connectAuthEmulator(auth, `http://${EMULADORES.auth.host}:${EMULADORES.auth.puerto}`, { disableWarnings: true });
  connectFirestoreEmulator(db, EMULADORES.firestore.host, EMULADORES.firestore.puerto);
  connectFunctionsEmulator(functions, EMULADORES.funciones.host, EMULADORES.funciones.puerto);
  console.info(`FoodDraft con los emuladores de Firebase (proyecto ${PROYECTO_EMULADOR}, en ${EMULADORES.auth.host}): nada va a la nube.`);
}

// ---------- Lectura de etiquetas nutricionales por foto ----------
// La llamada a Gemini en sí ya no vive aquí: vive en functions/analyzeFoodPhoto.js, detrás de una
// Cloud Function que comprueba que la cuenta es premium y aplica la cuota mensual de forma
// atómica ANTES de gastar nada. Un límite comprobado solo en el navegador no protegería nada —
// cualquiera podría saltárselo llamando a Gemini directo, como se hacía antes de tener varios
// usuarios (ver la hoja de ruta de publicación, Fase 2). Aquí solo queda invocar la función y
// traducir sus posibles errores; el resto de la app (app.jsx) sigue llamando a
// window.analyzeFoodPhoto exactamente igual que siempre, sin enterarse del cambio.
// Error de una Cloud Function hacia la interfaz: el mensaje (en español, de la función) como último recurso y,
// sobre todo, el código (`functions/resource-exhausted`...), con el que ui/comun/errores.js elige el texto en
// el idioma de la app. Antes solo pasaba el mensaje y fuera del español se veía en español.
// `codigo`: el del registro de errores (`window.registrarError`), que sabe qué respuestas de una función son normales (sin
// premium, sin cuota, una foto que no se entiende) y no las cuenta.
function errorDeFuncion(codigo, err, porDefecto) {
  window.registrarError(codigo, err);
  const e = new Error((err && err.message) || porDefecto);
  e.code = err && err.code;
  return e;
}

const analyzeFoodPhotoCallable = httpsCallable(functions, "analyzeFoodPhoto");

window.analyzeFoodPhoto = async function (photoDataUrl) {
  try {
    const respuesta = await analyzeFoodPhotoCallable({ photoDataUrl });
    return respuesta.data;
  } catch (err) {
    throw errorDeFuncion("ia.foto", err, "No se ha podido analizar la foto. Inténtalo de nuevo.");
  }
};

// ---------- Suscripción premium: Checkout y portal de gestión de Stripe ----------
// Ambas funciones devuelven { url } — la app solo tiene que redirigir a esa URL
// (window.location.href = url), Stripe se encarga de todo lo demás (formulario de pago, o el
// portal de cancelación/cambio de tarjeta). Ver createCheckoutSession.js y
// createPortalSession.js para el porqué de cada dato que se manda.
const createCheckoutSessionCallable = httpsCallable(functions, "createCheckoutSession");
const createPortalSessionCallable = httpsCallable(functions, "createPortalSession");

window.createCheckoutSession = async function () {
  try {
    const respuesta = await createCheckoutSessionCallable();
    return respuesta.data.url;
  } catch (err) {
    throw errorDeFuncion("pago.abrir", err, "No se ha podido iniciar el pago. Inténtalo de nuevo.");
  }
};

window.createPortalSession = async function () {
  try {
    const respuesta = await createPortalSessionCallable();
    return respuesta.data.url;
  } catch (err) {
    throw errorDeFuncion("pago.portal", err, "No se ha podido abrir la gestión de tu suscripción. Inténtalo de nuevo.");
  }
};

// ---------- «¿Qué cocino?» con dos modos: recetas (E2, 25-oct-2026) ----------
// La pantalla nueva llama a esta (functions/suggestRecipes.js): recetas con ingredientes y pasos, sin macros,
// en modo «con lo que tengo» o «tipo restaurante», con la despensa si el usuario la incluye. Hay que desplegar la
// función antes de subir la app (ver suggestRecipes.js). La versión de antes (suggestMeals) se retiró en noviembre de
// 2026 (auditoría, R22): no la llamaba nadie desde octubre.
const suggestRecipesCallable = httpsCallable(functions, "suggestRecipes");

window.suggestRecipes = async function ({ modo, photoDataUrl, especias, otrosIngredientes, despensa, catalogo, idioma }) {
  try {
    const respuesta = await suggestRecipesCallable({ modo, photoDataUrl, especias, otrosIngredientes, despensa, catalogo, idioma });
    return respuesta.data.recetas;
  } catch (err) {
    throw errorDeFuncion("ia.recetas", err, "No se han podido generar sugerencias. Inténtalo de nuevo.");
  }
};

// ---------- Notificaciones push: recordatorio de pesaje (Fase 6) ----------
// Clave pública VAPID del proyecto de Firebase — no es secreta (viaja en el propio navegador,
// igual que firebaseConfig de arriba), pero hay que generarla a mano una sola vez en la consola
// de Firebase (Configuración del proyecto → Cloud Messaging → pestaña "Web Push certificates" →
// generar par de claves) y pegarla aquí. Sin esto, requestPushPermission falla con un error de
// Firebase al pedir el token — no hay forma de evitar este paso manual desde el código.
const VAPID_PRODUCCION = "BOVHvRG5q0ac0_Cg8w4WzbPUfvifxWw72x5wnb_YLDFNIx_lDUdmZabecAH98YKoQKLaJS2Hy3MplSUNr0rSJz4";
// La del proyecto de pruebas (R8), generada en la misma pantalla de la consola de `rueda-de-platos-dev`: así las
// notificaciones se prueban en localhost con cuentas inventadas. Cada clave solo vale para su proyecto. Vacía,
// en localhost no se ofrecen (como hasta noviembre de 2026).
const VAPID_PRUEBAS = "BIaup8keLN2dx49yMI-hT5HrVG2LeHFsBKpC0HTwt_TRqiH5mg6L3fv0ch2FGD7Nugdxk6cGfDjMGxfE1IORqxI";
// Con los emuladores, vacía: no se ofrecen. Cloud Messaging no tiene emulador, y pedir un token iría a los servidores
// de Google con un proyecto que no existe.
const VAPID_PUBLIC_KEY = EN_EMULADOR ? "" : ES_ENTORNO_LOCAL ? VAPID_PRUEBAS : VAPID_PRODUCCION;

// Token de antes del buzón de avisos (R8, abajo): un único token por cuenta, en la misma colección `keys` que
// el resto de datos. Lo buscaban las funciones de antes leyendo todos los documentos de todas las cuentas; las
// de ahora leen solo el buzón y ya no lo miran. **Retirado**: la app ya no lo escribe y firestore.rules ya no lo
// acepta; solo queda borrarlo, una sola vez por cuenta y aparato (limpiarTokenDeAntes, abajo), en las cuentas que
// aún lo tengan. Borrar sigue permitido (las reglas dejan borrar cualquier clave propia), así que esa limpieza no
// depende de la lista. Una copia vieja de la app que lo escribiera al activar los avisos (un `await setDoc` sin
// proteger) fallaría esa vez y funcionaría al volver a abrirla, ya con esta versión (documentacion/backend.md,
// «Paso del token de antes al buzón»).
const PUSH_TOKEN_KEY = "rueda-de-platos:push-token-v1";

function soportaPushNotifications() {
  return typeof Notification !== "undefined" && "serviceWorker" in navigator && !!VAPID_PUBLIC_KEY;
}

// Situación de este aparato con las notificaciones (logica/buzon-avisos.js, estadoDelPermiso): «concedido»,
// «bloqueado», «sin-pedir» o «sin-soporte». Ajustes la usa para decir si aquí llegan los avisos (F3).
function estadoDeEsteAparato() {
  return estadoDelPermiso({
    soporta: soportaPushNotifications(),
    permiso: typeof Notification !== "undefined" ? Notification.permission : undefined,
  });
}
window.estadoAvisosEsteAparato = estadoDeEsteAparato;

// Pide permiso de notificaciones al navegador y comprueba que FCM da un token para este aparato. No escribe
// nada: el buzón lo escribe sincronizarBuzonAvisos en cuanto el perfil guarda el cambio (aquí aún no se sabe qué
// interruptor se está activando), o la fila «Recibir los avisos aquí» de Ajustes justo después. Antes también guardaba el
// token de antes; sin esa escritura, activar los avisos sin conexión ya no se queda «pidiendo…».
// Lanza errores con un `.code` reconocible (mismo patrón que window.deleteAccount) para que Ajustes
// (ui/ajustes/notificaciones.jsx) pueda traducirlos a un mensaje en el idioma de la interfaz en vez de
// mostrar el texto en español de aquí abajo, que es solo un mensaje de repuesto.
window.requestPushPermission = async function () {
  if (!soportaPushNotifications()) {
    const err = new Error("Este navegador no admite notificaciones push.");
    err.code = "unsupported";
    throw err;
  }

  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") {
    const err = new Error("No se ha concedido el permiso de notificaciones.");
    err.code = "permission-denied";
    throw err;
  }

  let token;
  try {
    token = await tokenDeEsteDispositivo();
  } catch (e) {
    window.registrarError("avisos.token", e);
    const err = new Error("No se ha podido generar el token de notificaciones.");
    err.code = "token-failed";
    throw err;
  }
  if (!token) {
    const err = new Error("No se ha podido generar el token de notificaciones.");
    err.code = "token-failed";
    throw err;
  }
  return token;
};

// getToken necesita el registro del service worker para saber a qué archivo (sw.js, donde la librería de
// Firebase los enseña) asociar los mensajes que lleguen con la app cerrada. Con el permiso ya concedido no
// pregunta nada: devuelve el token de este navegador, o uno nuevo si el navegador lo ha renovado. **Ojo**: con el
// permiso aún sin pedir, getToken lo pide él solo (sale la pregunta del navegador); por eso fuera de
// requestPushPermission solo se llama con el permiso ya concedido.
async function tokenDeEsteDispositivo() {
  const registration = (await window.swRegistrationPromise) || undefined;
  return getToken(getMessaging(firebaseApp), { vapidKey: VAPID_PUBLIC_KEY, serviceWorkerRegistration: registration });
}

// Revoca el token de este navegador: FCM lo da por muerto, así que deja de valer en cualquier buzón que aún lo
// tenga (las funciones lo quitan solas en su siguiente envío), y el próximo getToken da uno nuevo. Devuelve si lo
// ha conseguido; sin token vivo que revocar, también.
// - deleteToken no deja decir qué service worker usar: si en esta visita aún no se ha llamado a getToken, intenta
//   registrar el suyo por defecto (`/firebase-messaging-sw.js`, que aquí no existe) y falla. Por eso, con el
//   permiso concedido, primero getToken con el nuestro (con un token reciente no sale ni a la red).
// - Plan B, si FCM no contesta (sin conexión) o no hay permiso: darse de baja de la suscripción push del propio
//   navegador. El token viejo deja de servir igual (ya no hay adónde entregarle nada), y el siguiente getToken, al
//   ver otra suscripción, borra el viejo y pide uno nuevo él solo (comprobado en el SDK 12.17.1; en la 12.19.0, ese código no cambia).
async function revocarTokenDeEsteNavegador() {
  const registro = await window.swRegistrationPromise;
  if (!registro || !registro.pushManager) return true; // sin service worker no hay notificaciones push
  try {
    const suscripcion = await registro.pushManager.getSubscription();
    if (!suscripcion) return true;
    if (estadoDeEsteAparato() === "concedido") {
      try {
        await tokenDeEsteDispositivo();
        await deleteToken(getMessaging(firebaseApp));
        return true;
      } catch (e) {
        // sigue con el plan B
      }
    }
    const sigue = await registro.pushManager.getSubscription();
    return sigue ? await sigue.unsubscribe() : true;
  } catch (e) {
    return false;
  }
}

// ---------- Buzón de avisos (auditoría de noviembre de 2026, R8 y R17) ----------
// `users/{uid}/avisos/push`: idioma, los dos interruptores de avisos, la lista de aparatos de la cuenta y lo justo
// del seguimiento de peso (tanda B). Es lo único que leen las funciones de notificaciones para saber a quién avisar
// (antes leían todos los documentos de todas las cuentas). Forma y límites en firestore.rules; las decisiones sin
// Firebase, en logica/buzon-avisos.js: aquí solo se hace lo que se decide allí. Nadie lo ve ni lo toca a mano: lo
// mantiene la app sola.
const refBuzon = (uid) => doc(db, "users", uid, "avisos", "push");

// `localStorage`, siempre con try/catch: sin él (un navegador que lo bloquea) todo sigue funcionando, solo que sin
// lo que se apunta ahí (el buzón se reescribe en cada apertura, el token de antes se intenta borrar cada vez...).
function leerLocal(clave) {
  try {
    return localStorage.getItem(clave);
  } catch (e) {
    return null;
  }
}
function guardarLocal(clave, valor) {
  try {
    localStorage.setItem(clave, valor);
  } catch (e) {
    // sin localStorage no queda apuntado: se repetirá la próxima vez, que cuesta una escritura y nada más
  }
}
function borrarLocal(clave) {
  try {
    localStorage.removeItem(clave);
  } catch (e) {
    // nada que borrar
  }
}

// La firma: lo último que este aparato escribió en el buzón de una cuenta (logica/buzon-avisos.js, «La firma»).
// Es una comodidad del dispositivo, como el idioma o las vistas: `localStorage` con prefijo `fooddraft:` y el uid
// al final, así que «Eliminar cuenta» la limpia con el resto (limpiarDispositivoDeLaCuenta).
function leerFirmaBuzon(uid) {
  try {
    return JSON.parse(leerLocal(claveFirmaBuzon(uid)) || "null");
  } catch (e) {
    return null;
  }
}
const guardarFirmaBuzon = (uid, firma) => guardarLocal(claveFirmaBuzon(uid), JSON.stringify(firma));
const borrarFirmaBuzon = (uid) => borrarLocal(claveFirmaBuzon(uid));

// Las operaciones del buzón van en fila, una detrás de otra. Si no, quitar un aviso y enseguida el otro podía
// acabar al revés: el borrado del buzón llegaba antes que la escritura del primer cambio (que aún esperaba el
// token), y el buzón reaparecía con un aviso que ya no se quería.
// `limiteMs` (al cerrar sesión, F2): el turno termina a ese tiempo pase lo que pase, contado desde que se pide y
// no desde que empieza, así que también cubre una tarea anterior que se haya quedado atascada. Hace falta porque
// Firestore guarda las escrituras pendientes de una cuenta hasta que esa misma cuenta vuelve a entrar: si se
// cierra sesión sin conexión, la escritura de la cuenta que sale puede no resolverse nunca, y sin límite todo lo
// que viniera detrás (los avisos de la cuenta siguiente) esperaría hasta recargar la página. Lo que se quede
// atascado no puede tocar después nada de otra sesión: cada tarea lo comprueba antes de escribir (sigueVigente).
let colaBuzon = Promise.resolve();
function enColaBuzon(tarea, { limiteMs } = {}) {
  const resultado = colaBuzon.then(tarea);
  const turno = limiteMs ? Promise.race([resultado, new Promise((resolver) => setTimeout(resolver, limiteMs))]) : resultado;
  colaBuzon = turno.catch(() => {});
  return turno;
}

const esLaCuentaDeAhora = (uid) => !!uid && !!auth.currentUser && auth.currentUser.uid === uid;

// La sesión del buzón: sube cada vez que se entra o se sale (onAuthStateChanged, al final de este archivo) y al
// terminar el turno de cerrar sesión (signOutUser). Cada tarea de la fila apunta la de cuando se pidió y no toca
// nada (ni el buzón ni la firma) si, cuando le llega el turno o antes de cada escritura, ya es otra.
// Comparar solo la cuenta no bastaba: Firestore guarda las escrituras pendientes de una cuenta hasta que esa misma
// cuenta vuelve a entrar. Si se cierra sesión sin conexión con una escritura atascada y, en la misma visita, se
// vuelve a entrar con la misma cuenta, al llegar esa escritura se ejecutaba lo que esperaba detrás (por ejemplo,
// sacar este aparato del buzón al cerrar sesión) dentro de la sesión nueva: podía quitar el token que esta acababa
// de apuntar y dejar el aparato sin avisos hasta la siguiente apertura.
let sesionBuzon = 0;

// «Eliminar cuenta» (window.deleteAccount): el uid de la cuenta que se está borrando. Mientras tanto, y después,
// la fila no escribe nada en su buzón. Sin esto, una tarea que llegara a escribir después de que la función
// deleteAccount borre `users/{uid}` volvería a crear `avisos/push` (el token de sesión sigue valiendo hasta una
// hora), y las funciones seguirían avisando a ese aparato cada día de una cuenta que ya no existe. No se espera a
// la fila antes de borrar: puede estar atascada sin conexión, y entonces no se podría eliminar la cuenta.
let cuentaBorrandose = null;

// ¿Puede una tarea pedida para `uid` en la sesión `sesion` tocar todavía su buzón? Es de la cuenta de ahora, la
// sesión no ha cambiado y la cuenta no se está borrando.
function sigueVigente(uid, sesion) {
  return esLaCuentaDeAhora(uid) && sesion === sesionBuzon && cuentaBorrandose !== uid;
}

// ¿Ha fallado una escritura en el buzón porque no existe? `updateDoc` sobre un documento que no existe suele dar
// `not-found`, pero aquí las reglas lo rechazan antes: miran el documento resultante, y sin buzón solo tiene los
// campos que manda la escritura, así que llega como `permission-denied` (comprobado en el emulador, ver
// functions/pruebas-reglas/). Para no confundirlo con un rechazo de verdad (reglas sin publicar, por ejemplo), se
// mira si el buzón existe: cuesta una lectura, y solo cuando la escritura ha fallado.
async function faltaElBuzon(uid, err) {
  if (err && err.code === "not-found") return true;
  if (!err || err.code !== "permission-denied") return false;
  try {
    return !(await getDoc(refBuzon(uid))).exists();
  } catch (e) {
    return false;
  }
}

// Borra el buzón entero y, solo cuando el servidor lo confirma, la firma de este aparato (F1: si la firma sigue
// ahí, el borrado no llegó y la próxima apertura lo repite). Borrar un buzón que ya no existe no es un error.
// `vigente` (sigueVigente con la cuenta y la sesión de la tarea): si ya no lo es, ni se borra ni se toca la firma.
async function borrarBuzon(uid, vigente) {
  if (!vigente()) return;
  await deleteDoc(refBuzon(uid));
  if (vigente()) borrarFirmaBuzon(uid);
}

// Hace lo que ha decidido decidirBuzon (logica/buzon-avisos.js). La firma se guarda solo cuando el servidor
// confirma la escritura; si algo falla, lanza y se reintenta la próxima vez. Antes de cada escritura (y de guardar
// la firma) se mira `vigente`: una tarea de una sesión que ya terminó, o de una cuenta que se está borrando, se
// para ahí. Sobre todo antes de los `setDoc`, que son los que pueden volver a crear el buzón.
async function aplicarAlBuzon(uid, { accion, firma, quitar }, vigente) {
  if (!vigente()) return;
  if (accion === "borrar") return borrarBuzon(uid, vigente);
  if (accion !== "escribir" && accion !== "actualizarSinToken") return;
  // Idioma, interruptores y datos de pesaje, siempre los seis (logica/buzon-avisos.js, camposBuzon).
  const campos = camposBuzon(firma);

  if (accion === "actualizarSinToken") {
    // F4: `updateDoc` cambia solo estos campos (y la hora, que las reglas exigen en cada escritura): la lista de
    // aparatos se queda como está. Sin buzón, las reglas lo rechazan con `permission-denied` también con los datos
    // de pesaje (falta `tokens`): lo vigila una prueba de las reglas.
    try {
      await updateDoc(refBuzon(uid), { ...campos, actualizado: serverTimestamp() });
    } catch (err) {
      // Sin buzón no hay nada que poner al día: lo creará el primer aparato con permiso que abra la app, con estos
      // mismos valores del perfil. No es un fallo, y la firma se guarda igual para no reintentarlo hasta mañana.
      if (!(await faltaElBuzon(uid, err))) throw err;
    }
    if (vigente()) guardarFirmaBuzon(uid, firma);
    return;
  }

  try {
    // `merge` + `arrayUnion`: añade este aparato sin pisar los de los demás, y crea el buzón si no existe.
    await setDoc(refBuzon(uid), { ...campos, tokens: arrayUnion(firma.token), actualizado: serverTimestamp() }, { merge: true });
  } catch (err) {
    if (!err || err.code !== "permission-denied") throw err;
    // Lo más probable: la lista ya tiene 10 aparatos y las reglas no dejan añadir otro. Se lee y se reescribe
    // entera haciendo sitio (se van los más antiguos, ver tokensConSitio). Si no era eso, esta escritura
    // también falla y queda el aviso en la consola.
    const snap = await getDoc(refBuzon(uid));
    if (!vigente()) return;
    const tokens = tokensConSitio(snap.exists() ? snap.data().tokens : [], firma.token);
    await setDoc(refBuzon(uid), { ...campos, tokens, actualizado: serverTimestamp() });
  }
  // El navegador ha renovado el token: el viejo ya no sirve y sale de la lista ahora, sin esperar a que la
  // función falle al usarlo. Si no sale, no pasa nada: la función lo quitará en cuanto FCM lo dé por muerto.
  if (quitar && vigente()) {
    await updateDoc(refBuzon(uid), { tokens: arrayRemove(quitar), actualizado: serverTimestamp() }).catch(() => {});
  }
  if (vigente()) guardarFirmaBuzon(uid, firma);
}

// Limpieza del token de antes (ver PUSH_TOKEN_KEY): se borra una sola vez por cuenta y aparato, y la marca
// se pone solo cuando el servidor confirma el borrado (borrar un documento que no existe también vale). Un fallo
// se queda en la consola y se reintenta la próxima vez: ya nadie lee ese documento, así que no corre prisa.
async function limpiarTokenDeAntes(uid) {
  try {
    await deleteDoc(doc(db, "users", uid, "keys", PUSH_TOKEN_KEY));
    guardarLocal(claveTokenDeAntesBorrado(uid), "1");
  } catch (err) {
    console.warn("No se ha podido borrar el token de notificaciones de antes:", (err && (err.code || err.message)) || err);
  }
}

// Pone el buzón al día con el perfil: la llama app.jsx al abrirse la app y cada vez que cambian el idioma, uno de
// los dos interruptores (en este aparato o, sincronizado, en otro) o, con el recordatorio de pesaje activado, el
// seguimiento de peso (pesarse, pausar, cambiar la frecuencia); y Ajustes tras «Recibir los avisos aquí». Los datos de
// pesaje llegan ya preparados con datosPesajeBuzon (logica/buzon-avisos.js): **quien la llame tiene que pasarlos**;
// sin ellos, con el recordatorio activado, el buzón diría «sin seguimiento de peso» y no llegaría. Qué hace lo
// deciden planSincronizacion y decidirBuzon (logica/buzon-avisos.js); en resumen:
// - Si el navegador tiene la marca de estrenar token (se cerró sesión en él), primero lo revoca (F2).
// - Con algún aviso, apunta este aparato si tiene el permiso concedido. Las cuentas que ya tenían avisos antes del
//   buzón lo crean solas la primera vez que se abre la app. Si el navegador renueva el token, el nuevo entra en la
//   lista y el viejo sale.
// - Con algún aviso pero sin permiso (o sin token), pone al día igualmente el idioma y los interruptores, sin
//   tocar la lista (F4).
// - Sin ningún aviso, borra el buzón si este aparato tiene firma: un borrado anterior que no llegó (F1).
// - Una sola vez por cuenta y aparato, borra el token de antes (limpiarTokenDeAntes).
// Nunca lanza: si algo falla (sin conexión, reglas sin publicar...), un aviso en la consola y se reintenta la
// próxima vez (la firma solo se guarda si se ha escrito). Si mientras espera su turno, o a medias, se cierra la
// sesión o se empieza a borrar la cuenta, se para sin tocar nada más (sigueVigente).
window.sincronizarBuzonAvisos = function ({ idioma, pesaje, descongelar, pesoVecesSemana, pesoPausado, ultimaPesada }) {
  const uid = auth.currentUser && auth.currentUser.uid;
  if (!uid) return Promise.resolve();
  const sesion = sesionBuzon;
  const vigente = () => sigueVigente(uid, sesion);
  return enColaBuzon(async () => {
    if (!vigente()) return;
    const quiere = quiereAvisos({ pesaje, descongelar });
    const plan = planSincronizacion({
      quiere,
      puedeRecibir: estadoDeEsteAparato() === "concedido",
      estrenar: leerLocal(CLAVE_ESTRENAR_TOKEN),
      tokenDeAntesBorrado: leerLocal(claveTokenDeAntesBorrado(uid)),
    });

    // F2: si tocaba revocar y no se ha podido (sin conexión), la marca se queda y no se pide token: saldría el de
    // siempre, que podría seguir en el buzón de la cuenta anterior. Esta vez el buzón se pone al día sin token.
    const revocado = plan.revocar ? await revocarTokenDeEsteNavegador() : true;
    // Si la sesión ha cambiado mientras se revocaba (cerrar sesión no espera más de 3 s), no se sigue y la marca se
    // queda: como mucho, la próxima cuenta revoca otra vez, que es lo seguro.
    if (!vigente()) return;
    if (plan.revocar && revocado) borrarLocal(CLAVE_ESTRENAR_TOKEN);
    let token = null;
    if (plan.pedirToken && revocado) {
      try {
        token = await tokenDeEsteDispositivo();
      } catch (err) {
        console.warn("No se ha podido obtener el token de notificaciones:", (err && (err.code || err.message)) || err);
      }
    }

    try {
      const datos = { idioma, pesaje, descongelar, pesoVecesSemana, pesoPausado, ultimaPesada };
      await aplicarAlBuzon(uid, decidirBuzon({ quiere, token, anterior: leerFirmaBuzon(uid), ...datos }), vigente);
    } catch (err) {
      console.warn("No se ha podido poner al día el buzón de avisos:", (err && (err.code || err.message)) || err);
    }

    if (plan.limpiarTokenDeAntes && vigente()) await limpiarTokenDeAntes(uid);
  }).catch((err) => {
    console.warn("No se ha podido poner al día el buzón de avisos:", (err && (err.code || err.message)) || err);
  });
};

// Al cerrar sesión, este aparato sale del buzón de la cuenta (logica/buzon-avisos.js, decidirAlSalir): si después
// entra otra persona con su cuenta en el mismo navegador, no le llegan los avisos de la anterior. Se usa el token
// apuntado en la firma, sin pedírselo a FCM, para no hacer esperar al cierre de sesión. La firma cambia solo
// cuando el servidor lo confirma; si no llega a tiempo (sin conexión), lo arregla la marca de estrenar token que
// pone signOutUser. `sesion` es la de quien cierra la sesión: si la escritura llega tarde (la cuenta vuelve a
// entrar en esta misma visita y Firestore manda entonces lo pendiente), la sesión ya es otra y no se guarda una
// firma vieja encima de la que haya escrito la nueva.
async function quitarEsteAparatoDelBuzon(uid, sesion) {
  if (!sigueVigente(uid, sesion)) return;
  const { quitar, firma } = decidirAlSalir(leerFirmaBuzon(uid));
  if (!quitar) return;
  try {
    await updateDoc(refBuzon(uid), { tokens: arrayRemove(quitar), actualizado: serverTimestamp() });
  } catch (err) {
    if (!(await faltaElBuzon(uid, err))) throw err; // sin buzón, el aparato ya no está en ninguna lista
  }
  if (sigueVigente(uid, sesion)) guardarFirmaBuzon(uid, firma);
}

// Quitar los dos avisos: borra el buzón entero, para que las funciones dejen de mandar nada a esta cuenta en
// ningún aparato (los interruptores son de la cuenta: quitarlos en uno los quita en todos), y revoca el token de
// este navegador. El orden importa (F1):
// - La firma, lo primero y sin esperar a la fila (una que diga «borrar» y nunca esté al día, firmaAlQuitarAvisos):
//   si la app se cierra enseguida, queda apuntado que falta borrar, y la próxima apertura lo hace
//   (sincronizarBuzonAvisos). Solo se quita cuando el servidor confirma el borrado.
// - Después el buzón, que es lo que de verdad consultan las funciones.
// - La revocación, al final: es una llamada a FCM que puede tardar, y si algo se queda a medias, mejor que sea
//   eso. Antes iba la primera y, con la app cerrada a los pocos segundos, el buzón no llegaba a borrarse.
// Si cuando le llega el turno la sesión ya es otra, no hace nada: la firma «borrar» se queda para cuando la cuenta
// vuelva, y el token lo revoca la marca de estrenar token que deja cerrar sesión (revocarlo ahora podría matar el
// que acaba de apuntar la cuenta nueva).
// Nunca lanza: se llama al desmarcar la casilla sin que la interfaz tenga que gestionar un posible error.
window.disablePushNotifications = function () {
  const uid = auth.currentUser && auth.currentUser.uid;
  const sesion = sesionBuzon;
  const vigente = () => sigueVigente(uid, sesion);
  if (uid) guardarFirmaBuzon(uid, firmaAlQuitarAvisos(leerFirmaBuzon(uid)));
  return enColaBuzon(async () => {
    if (!vigente()) return;
    try {
      await borrarBuzon(uid, vigente);
    } catch (err) {
      console.warn("No se ha podido borrar el buzón de avisos (se repetirá al abrir la app):", (err && (err.code || err.message)) || err);
    }
    // Si no había token, o el navegador no coopera al revocarlo, no pasa nada: lo importante era el buzón.
    if (vigente() && soportaPushNotifications()) await revocarTokenDeEsteNavegador();
  }).catch(() => {});
};

// ---------- Almacenamiento respaldado por Firestore, ligado al usuario que ha iniciado sesión ----------
// Misma forma que window.storage (get/set/delete), para que el resto de la app (app.jsx) funcione exactamente igual
// sin tener que tocarlo. Sin `list` a propósito (auditoría de noviembre de 2026, R11): leía la colección entera de la
// cuenta, con todo su contenido, para quedarse con los nombres; estaba prohibido usarlo (CLAUDE.md) y nadie lo usaba,
// así que se quitó para que nadie lo use sin querer. Las reglas de Firestore tampoco dejan listar.
// Desde R4 tiene además `transaccion` y `escuchar`, que solo usa el motor de sincronización (logica/sincro-motor.js;
// documentacion/sincronizacion.md). Los documentos siguen teniendo la misma forma (`{ value }`): las reglas no cambian.
// - `transaccion(claves, fn)`: lee las claves en el servidor (las transacciones fallan sin conexión: no hay caché que
//   valga), llama a `fn(leidos)` con `{ clave: texto | null }` y escribe lo que devuelva en `escribir`. Si otro aparato
//   escribe entretanto, Firestore vuelve a leer y repite `fn` (hasta 5 veces); si se pierde la respuesta, también. Lo
//   demás que devuelva `fn` es el resultado. Un error al **leer** se marca con `alLeer`: un `permission-denied` ahí
//   (App Check sin token válido, por ejemplo) no es culpa de lo que se quería escribir, y el motor lo reintenta en vez de
//   apartarlo. Se marca el mismo error (no uno nuevo) para que el SDK siga repitiendo los que son pasajeros.
// - `escuchar(clave, alFoto, alError)`: `onSnapshot` con `includeMetadataChanges`, porque sin conexión la primera foto
//   llega de la caché (diciendo «no existe» aunque no sepa nada) y, al volver la red, el «no existe» de verdad del
//   servidor solo cambia los metadatos: sin esa opción no llegaría nunca. `delServidor` dice si la foto es del servidor
//   (ni de la caché ni con escrituras propias sin confirmar): el motor solo se fía de esas.
function makeFirestoreStorage(uid) {
  const ref = (key) => doc(db, "users", uid, "keys", key);
  return {
    async transaccion(claves, fn) {
      return runTransaction(db, async (tx) => {
        let fotos;
        try {
          fotos = await Promise.all(claves.map((k) => tx.get(ref(k))));
        } catch (e) {
          if (e && typeof e === "object") e.alLeer = true;
          throw e;
        }
        const leidos = {};
        claves.forEach((k, i) => {
          leidos[k] = fotos[i].exists() ? fotos[i].data().value : null;
        });
        const { escribir, ...resultado } = fn(leidos) || {};
        for (const [k, texto] of Object.entries(escribir || {})) tx.set(ref(k), { value: texto });
        return resultado;
      });
    },
    escuchar(clave, alFoto, alError) {
      return onSnapshot(
        ref(clave),
        { includeMetadataChanges: true },
        (snap) => alFoto({
          existe: snap.exists(),
          texto: snap.exists() ? snap.data().value : null,
          delServidor: !snap.metadata.fromCache && !snap.metadata.hasPendingWrites,
        }),
        alError
      );
    },
    async get(key) {
      const ref = doc(db, "users", uid, "keys", key);
      const snap = await getDoc(ref);
      if (!snap.exists()) return null;
      return { key, value: snap.data().value, shared: false };
    },
    async set(key, value) {
      const ref = doc(db, "users", uid, "keys", key);
      await setDoc(ref, { value });
      return { key, value, shared: false };
    },
    async delete(key) {
      const ref = doc(db, "users", uid, "keys", key);
      await deleteDoc(ref);
      return { key, deleted: true, shared: false };
    },
  };
}

// ---------- Motor de sincronización entre aparatos (R4) ----------
// El motor «como WhatsApp» (logica/sincro-motor.js; diseño en local/auditoria-2026-11/13-r4-diseno-sincronizacion.md,
// resumen en documentacion/sincronizacion.md): operaciones con nombre que esperan en una cola del aparato, salen en
// transacciones y se escuchan en vivo. Se crea al entrar en la app, después de window.storage, y queda en
// `window.motor` (los hooks de ui/estado/ lo usan en vez de window.storage para sus claves).
// **Qué claves lleva**: el sueño, los pasos y los favoritos de los informes (`cuerpo-diario-v1` e
// `informes-favoritos-v1`, desde S1b), los datos principales (`data-v1`, desde S2b) y el entreno (el catálogo, el índice,
// el borrador y los meses, desde S3b), los menús (desde S4a) y la despensa (desde S4b): desde S4b, todas las claves de la
// nube. El registro, con sus operaciones, está en logica/sincro-registro.js (`registroDeLaApp`), para que validacion/ pruebe
// el mismo. Hace además lo de «por dentro»: cerrarse al cerrar sesión (borrando su
// cola), parar sus escuchas mientras se elimina la cuenta, y su protección ante versiones (R12).
// Se carga con un import dinámico y dentro de un try. Si fallara (casi siempre, sin red al pedir sus archivos), la carga
// de las claves (todas desde S4b) falla como una lectura sin conexión: la app enseña «Reintentar», y Reintentar
// vuelve a intentar arrancarlo (window.arrancarMotor). Nunca se cae al camino de antes (window.storage.set): cada clave
// va por uno de los dos caminos, nunca por los dos.

// §5.8: cuando el motor ve que una clave que existía ya no existe en el servidor (la cuenta se ha eliminado en otro
// aparato), pregunta aquí si la cuenta sigue existiendo, renovando el token. Ojo: Firebase da el mismo código
// (`auth/user-token-expired`) a una cuenta borrada y a una sesión revocada (cambio de contraseña en otro aparato); por
// eso la confirmación son las dos cosas juntas: los datos han desaparecido **y** Authentication rechaza la sesión. Con
// ese código, Firebase además cierra la sesión solo (y onAuthStateChanged cierra el motor borrando su cola).
async function comprobarCuentaDelMotor(uid) {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) return "no-se-sabe";
  try {
    await user.getIdToken(true);
    return "existe";
  } catch (e) {
    const codigo = e && e.code;
    return codigo === "auth/user-token-expired" || codigo === "auth/user-not-found" ? "no-existe" : "no-se-sabe";
  }
}

// Cierra el motor de la sesión de ahora, si lo hay. `borrarCola`: al cerrar sesión (D-R4-4) y cuando la cuenta ya no
// existe; cuando Firebase cierra la sesión por su cuenta (sesión revocada), la cola se queda para cuando la cuenta vuelva.
function cerrarMotor({ borrarCola = false } = {}) {
  const motor = window.motor;
  window.motor = null;
  if (!motor) return;
  try {
    motor.cerrar({ borrarCola });
  } catch (e) {
    console.warn("No se ha podido cerrar el motor de sincronización:", (e && (e.code || e.message)) || e);
  }
}

// La cola del motor de una cuenta, sin el motor: si en esta visita no ha podido arrancar, al cerrar sesión hay que borrar
// igualmente la cola que dejó otra visita (D-R4-4: en un aparato compartido no se quedan datos de salud de la cuenta;
// revisión de S1b, M1). Son las claves que crea logica/sincro-cola.js (claveCola, claveColaPestana, claveColaIlegible):
// `fooddraft:pendientes…:<uid>`. Se escribe aquí sin importar ese módulo porque es justo el caso en que no se ha podido
// cargar.
function borrarColaSinMotor(uid) {
  if (!uid) return;
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("fooddraft:pendientes") && k.endsWith(":" + uid))
      .forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    // sin localStorage no hay cola que borrar
  }
}

// Las copias del entreno de antes de R4 · S3b, si siguen en el aparato (la carga con S3b las pasa a la cola del motor y las
// borra; si no llegó a hacerlo, o una pestaña de antes las volvió a escribir). Al cerrar sesión se borran como la cola del
// motor (D-R4-4: en un aparato compartido no se quedan datos de salud de la cuenta); antes de S3b se quedaban en el aparato
// al cerrar sesión. La confirmación las cuenta entre lo que no va a salir (ui/comun/cerrar-sesion.jsx).
function borrarCopiasViejasDelEntreno(uid) {
  if (!uid) return;
  try {
    localStorage.removeItem(`fooddraft:entreno-pendientes:${uid}`);
    localStorage.removeItem(`fooddraft:entreno-borrador:${uid}`);
  } catch (e) {
    // sin localStorage no hay nada que borrar
  }
}

// Los módulos del motor se piden al empezar a entrar (entrarEnLaApp), a la vez que la interfaz y las firmas, y se
// esperan justo antes de crearlo: así no añaden sus idas y vueltas de red al camino de cada apertura (revisión de S1a,
// M4). Una sola vez por visita; si fallara la descarga, se vuelve a intentar en la siguiente entrada. El registro trae
// con él los módulos de las áreas que van por el motor (logica/sincro-registro.js).
let modulosMotorPromise = null;
function cargarModulosMotor() {
  if (!modulosMotorPromise) {
    modulosMotorPromise = Promise.all([import("sincro-motor"), import("sincro-registro")]).catch((e) => {
      modulosMotorPromise = null;
      throw e;
    });
  }
  return modulosMotorPromise;
}

// §5.12 del diseño: que el navegador no borre por su cuenta lo que guarda la app en el aparato (la cola de cambios sin
// enviar, el período) cuando le falte sitio. Solo donde se concede **sin preguntar**: Chrome y los demás navegadores
// basados en Chromium (Edge, Samsung Internet...) nunca enseñan una ventana de permiso para esto, deciden solos (con la
// app instalada, casi siempre que sí). Firefox sí pregunta, y Safari no está claro, así que ahí no se pide: una ventana de
// permiso nueva es una decisión de Pablo. `navigator.userAgentData` solo existe en Chromium; y solo con la app instalada
// (`display-mode: standalone`), que es donde tiene sentido y donde el diseño lo pide. Una vez por visita, sin esperar a
// nada y sin que un fallo importe.
let persistenciaPedida = false;
function pedirAlmacenPersistente() {
  if (persistenciaPedida) return;
  persistenciaPedida = true;
  try {
    const instalada = window.matchMedia && window.matchMedia("(display-mode: standalone)").matches;
    const chromium = !!navigator.userAgentData;
    if (!instalada || !chromium || !navigator.storage || typeof navigator.storage.persist !== "function") return;
    navigator.storage.persisted()
      .then((ya) => (ya ? true : navigator.storage.persist()))
      .catch(() => {});
  } catch (e) {
    // sin esto, todo sigue igual que antes
  }
}

// Con el cierre de sesión ya en marcha no se arranca ningún motor (revisión del arreglo de la carga inicial, M1). `signOutUser`
// cierra el motor enseguida, pero tarda hasta 3 s en cerrar la sesión de verdad (el buzón de avisos): en ese rato
// `auth.currentUser` y `window.storage` siguen puestos, y un reintento de la carga (los solos de useCargaInicial, o
// «Reintentar» pulsado a la vez) arrancaba otro motor para la cuenta que sale. La app enseñaba un instante su contenido, y ese
// motor se cerraba después sin borrar su cola: lo tocado en esos segundos se quedaba en el aparato (D-R4-4). Lo pone
// `signOutUser` y lo quita `onAuthStateChanged` (o el propio `signOutUser`, si no se ha podido cerrar la sesión). Mientras
// está puesto, `arrancarMotor` da null y la carga falla como sin conexión, hasta que la app se desmonta.
let cerrandoSesion = false;

async function iniciarMotor(uid) {
  try {
    const [{ crearMotor, entornoDelNavegador }, { registroDeLaApp }] = await cargarModulosMotor();
    if (!esLaCuentaDeAhora(uid) || cerrandoSesion) return;
    registroDelMotor = registroDeLaApp();
    const motor = crearMotor({
      uid,
      nube: () => window.storage,
      registro: registroDelMotor,
      entorno: entornoDelNavegador({ window, document, navigator }),
      comprobarCuenta: () => comprobarCuentaDelMotor(uid),
      alError: window.registrarError,
      alAviso: (aviso) => {
        // La cuenta parece eliminada en otro aparato (sus claves del motor han desaparecido): `window.storage` tampoco
        // escribe nada más, para no volver a crear documentos de una cuenta borrada mientras su token aún vale (revisión de
        // S1b, S1). Desde R4 · S4b todas las claves van por el motor y ninguna se guarda por `window.storage.set`: se queda
        // como red, por si algo volviera a escribir por ese camino. La app ya
        // enseña una pantalla sin «Reintentar» y la sesión se cierra en cuanto Authentication lo confirma, así que no hace
        // falta reanudarlas.
        if (aviso && aviso.tipo === "cuentaEliminada" && esLaCuentaDeAhora(uid) && window.storage && typeof window.storage.pausarEscrituras === "function") {
          window.storage.pausarEscrituras("La cuenta parece eliminada en otro aparato: no se guarda nada");
        }
        // La cuenta ya no existe (y el motor ya ha borrado su cola): se cierra la sesión, como tras «Eliminar cuenta».
        if (aviso && aviso.tipo === "cuentaNoExiste" && esLaCuentaDeAhora(uid)) signOut(auth).catch(() => {});
        window.dispatchEvent(new CustomEvent("fooddraft:motor", { detail: aviso }));
      },
    });
    cerrarMotor();
    window.motor = motor;
    motor.iniciar();
    pedirAlmacenPersistente();
    // Para la cabecera (useEstadoMotor, ui/estado/datos.js): si el motor llega tarde (arrancado otra vez desde
    // «Reintentar»), se engancha a este.
    window.dispatchEvent(new CustomEvent("fooddraft:motor-listo"));
  } catch (e) {
    window.motor = null;
    console.warn("No se ha podido arrancar el motor de sincronización:", (e && (e.code || e.message)) || e);
    window.registrarError("motor.arrancar", e);
  }
}

// Para los hooks que van por el motor (useDatos y useCuerpo, con ui/estado/motor.js): el motor de la sesión de ahora,
// arrancándolo otra vez si no lo hay (no se pudo cargar al entrar). Resuelve con el motor o con null si sigue sin poder
// arrancarse. Dos llamadas a la vez esperan al mismo arranque (si no, la segunda cerraría el motor de la primera).
let arrancandoMotor = null;
window.arrancarMotor = function () {
  if (window.motor) return Promise.resolve(window.motor);
  const user = auth.currentUser;
  if (!user || !window.storage || cerrandoSesion) return Promise.resolve(null);
  if (!arrancandoMotor) {
    arrancandoMotor = iniciarMotor(user.uid).then(() => window.motor || null).finally(() => {
      arrancandoMotor = null;
    });
  }
  return arrancandoMotor;
};

// ---------- Eliminar cuenta: borra todos los datos y la cuenta de Auth, sin dejar restos ----------
// Firebase exige una sesión "reciente" para operaciones sensibles como borrar una cuenta, así que
// primero se reautentica siempre (con Google vía popup, o con la contraseña que pase quien llama)
// y solo después se borra nada. El borrado de verdad lo hace la Cloud Function deleteAccount
// (functions/deleteAccount.js): cancela la suscripción de Stripe, borra users/{uid} entero (también el
// documento padre, que el cliente no puede tocar) y la cuenta de Auth. Hasta octubre de 2026 lo hacía este
// cliente y se quedaban la suscripción cobrando y users/{uid} con el cliente de Stripe y las cuotas. Si la
// función falla, no se borra nada aquí (sin plan B a medias). Después se limpia lo que esta cuenta guarda solo
// en el dispositivo (el período, la cola del motor, las copias del entreno de antes de S3b) y se cierra la sesión.
const deleteAccountCallable = httpsCallable(functions, "deleteAccount");

// Claves de `localStorage` de una cuenta (llevan su uid). Las comodidades del dispositivo (idioma, vistas,
// avisos) no son datos de nadie y se quedan.
function limpiarDispositivoDeLaCuenta(uid) {
  try {
    Object.keys(localStorage)
      .filter((k) => k.endsWith(":" + uid) && (k.startsWith("fooddraft:") || k.startsWith("rueda-de-platos:migrated:")))
      .forEach((k) => localStorage.removeItem(k));
  } catch (e) {
    // sin localStorage no hay nada que limpiar
  }
}

window.deleteAccount = async function (password) {
  const user = auth.currentUser;
  if (!user) throw new Error("No hay ninguna sesión activa.");

  const esGoogle = user.providerData[0]?.providerId === "google.com";
  if (esGoogle) {
    await reauthenticateWithPopup(user, new GoogleAuthProvider());
  } else {
    if (!password) {
      const err = new Error("Introduce tu contraseña para confirmar.");
      err.code = "needs-password";
      throw err;
    }
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  }

  const uid = user.uid;
  // Mientras la función borra, la app no puede escribir nada: un guardado por `window.storage.set` (desde R4 · S4b, ninguna
  // clave va ya por ahí; se queda como red) que llegara después del borrado volvería a crear
  // documentos de una cuenta que ya no existe (el ID token sigue valiendo hasta que caduca). Las lecturas
  // siguen igual. Si la función falla no se ha borrado nada, así que se devuelve el almacén de siempre.
  // Lo mismo para el buzón de avisos, que no pasa por window.storage: la marca `cuentaBorrandose` hace que la fila
  // del buzón no escriba nada más en esta cuenta (sigueVigente), ni lo que ya estaba esperando ni lo que se pida
  // después. Una escritura que ya hubiera salido llega antes que el borrado, y además la función borra dos veces
  // (la segunda, después de borrar la cuenta de Auth, para las escrituras tardías). No se espera a la fila: puede
  // estar atascada sin conexión. Tras borrar, la marca se queda: esa cuenta ya no existe.
  // Además de la copia que no escribe, se pausa el almacén de dentro (protegerVersiones, R12): una escritura que ya
  // estaba esperando su lectura previa (una clave que aún no se había leído en esa visita; hasta R4 · S3b, el borrador
  // del entreno) lo usa por dentro y, sin la pausa, saldría después.
  // El motor de sincronización (R4, §5.8 del diseño): sus transacciones miran la pausa dentro, después de leer y en cada
  // intento (si no, una en marcha confirmaría después del borrado y volvería a crear documentos), y la copia bloqueada
  // tampoco deja hacer transacciones ni escuchar. Antes de llamar a la función se paran sus escuchas: si no, este
  // aparato vería un momento la cuenta como «eliminada en otro aparato» antes de cerrar sesión. Si la función falla, se
  // vuelve a escuchar; si va bien, se cierra el motor (su cola acaba en `:<uid>` y la borra limpiarDispositivoDeLaCuenta).
  const almacen = window.storage;
  const motor = window.motor;
  const enPausa = () => {
    const e = new Error("Eliminando la cuenta: no se guarda nada");
    e.pausa = true;
    return e;
  };
  const bloqueado = () => Promise.reject(enPausa());
  const escucharBloqueado = (clave, alFoto, alError) => {
    setTimeout(() => alError && alError(enPausa()), 0);
    return () => {};
  };
  if (motor) motor.dejarDeEscuchar();
  if (almacen && typeof almacen.pausarEscrituras === "function") almacen.pausarEscrituras("Eliminando la cuenta: no se guarda nada");
  window.storage = { ...almacen, set: bloqueado, delete: bloqueado, transaccion: bloqueado, escuchar: escucharBloqueado };
  cuentaBorrandose = uid;
  try {
    await deleteAccountCallable();
  } catch (err) {
    if (almacen && typeof almacen.reanudarEscrituras === "function") almacen.reanudarEscrituras();
    window.storage = almacen;
    cuentaBorrandose = null;
    if (motor) motor.volverAEscuchar();
    throw errorDeFuncion("cuenta.eliminar", err, "No se ha podido eliminar la cuenta. Inténtalo de nuevo.");
  }
  if (motor) motor.cerrar({ borrarCola: true });
  if (window.motor === motor) window.motor = null;
  limpiarDispositivoDeLaCuenta(uid);
  // La cuenta ya no existe en el servidor, pero este navegador aún tiene su sesión: se cierra, y
  // onAuthStateChanged vuelve solo a la bienvenida.
  await signOut(auth).catch(() => {});
};

// ---------- Estado premium, en vivo ----------
// El campo "premium" de users/{uid} solo lo escribe el webhook de Stripe (ver Fase 2 y las
// reglas de Firestore) — el cliente aquí solo LEE, y lo hace con onSnapshot para que la app se
// desbloquee sola en cuanto el webhook confirme el pago, sin que el usuario tenga que recargar
// la página. app.jsx llama a esto una vez al montar y guarda el resultado en su propio estado de
// React (mismo patrón que window.storage: el puente con Firebase vive aquí, app.jsx no sabe nada
// de Firestore). Devuelve la función de "dejar de escuchar" de onSnapshot, para poder limpiarla
// si el componente se desmonta.
//
// Si la escucha falla (sin red al abrir, una regla, un corte largo), Firestore la da por terminada y no vuelve a avisar
// nunca en esa sesión: la app se quedaba «congelada» con lo último que sabía (si alguien pagaba justo después, no se
// enteraba hasta recargar) y el error no quedaba en ningún sitio (auditoría de noviembre de 2026, R10). Ahora se apunta
// en la consola y se vuelve a escuchar sola al cabo de un rato (más rato cada vez que falla seguido, hasta un minuto).
// Mientras tanto se mantiene lo último que se sabía: un corte de red no le quita el premium a nadie.
//
// Sin red, Firestore no falla ni se calla: contesta con lo que tiene en el aparato, y si aún no había leído el documento, eso es «no existe». No es un
// «no tiene premium», así que no se avisa de nada (la app dice «Cargando…» y luego que no se ha podido comprobar, `usePremium`). De ahí
// `includeMetadataChanges`, como en la escucha del motor: a quien de verdad no tiene documento, al volver la red el servidor le dice lo mismo que ya
// decía el aparato, y sin esa opción Firestore no avisa de que ahora sí es la respuesta buena.
const ESPERA_PREMIUM_MS = [5000, 15000, 30000, 60000];
window.subscribePremiumStatus = function (callback) {
  const user = auth.currentUser;
  if (!user) {
    callback({ active: false });
    return () => {};
  }
  let dejarDeEscuchar = () => {};
  let reintento = null;
  let fallosSeguidos = 0;
  let terminado = false;
  const escuchar = () => {
    dejarDeEscuchar = onSnapshot(
      doc(db, "users", user.uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.fromCache && !snap.exists()) return;
        fallosSeguidos = 0;
        const datos = snap.data() || {};
        callback(datos.premium || { active: false });
      },
      (err) => {
        const espera = ESPERA_PREMIUM_MS[Math.min(fallosSeguidos, ESPERA_PREMIUM_MS.length - 1)];
        fallosSeguidos++;
        console.warn(`No se ha podido comprobar el premium (se reintenta en ${espera / 1000} s):`, (err && (err.code || err.message)) || err);
        // Con otra cuenta (o sin ninguna) ya no se escucha: lo de esta sesión no tiene que pisar nada.
        if (!terminado && esLaCuentaDeAhora(user.uid)) reintento = setTimeout(escuchar, espera);
      }
    );
  };
  escuchar();
  return () => {
    terminado = true;
    clearTimeout(reintento);
    dejarDeEscuchar();
  };
};

// ---------- Migración: traer, una sola vez, los datos que ya hubiera en este navegador ----------
// Nunca impide cargar la app: cualquier fallo (sin conexión, localStorage bloqueado...) se queda en un aviso
// de consola. Antes, un getDoc sin conexión lanzaba dentro de onAuthStateChanged y la interfaz no llegaba a
// cargarse. Las marcas `rueda-de-platos:migrated:<uid>` son del dispositivo, no datos: no cuentan ni se copian
// (antes, en un móvil compartido, la marca de otra cuenta acababa como documento en la cuenta nueva).
// **Con el motor de sincronización** (R4, diseño §5.11; desde S2b, que pasa `data-v1` al motor): ya no escribe documentos
// enteros a ciegas. Cada clave se copia en su propia transacción (`window.storage.transaccion`, protegida ante versiones
// y ante «Eliminar cuenta» como las del motor) y **solo si el servidor dice que no existe**: si otro aparato la ha creado
// entretanto, la de la nube se queda y la del navegador no se copia. Así no pisa nada de lo que va por el motor (ni de lo
// demás), y no hace falta que el motor lo sepa: lo escrito llega a su escucha como cualquier cambio de otro aparato. Se
// llama antes de arrancar el motor (entrarEnLaApp), para que la primera foto que vea ya lo traiga y la app no enseñe un
// momento el alta de una cuenta vacía. Si una clave no se puede copiar, las demás siguen, y la marca no se pone: la
// próxima vez se vuelve a mirar (si `data-v1` ya llegó, se marca sin preguntar).
async function migrateLocalDataIfNeeded(uid) {
  try {
    const localKeys = Object.keys(localStorage).filter(
      (k) => k.startsWith("rueda-de-platos:") && !k.startsWith("rueda-de-platos:migrated:")
    );
    if (!localKeys.length) return;

    const marker = `rueda-de-platos:migrated:${uid}`;
    if (localStorage.getItem(marker)) return; // ya se preguntó antes para esta cuenta en este dispositivo

    let existing;
    try {
      existing = await getDoc(doc(db, "users", uid, "keys", "rueda-de-platos:data-v1"));
    } catch (e) {
      // Sin poder leer la cuenta no se sabe si ya tiene datos: no se pregunta ni se marca; la próxima vez.
      return;
    }
    if (existing.exists()) {
      // Ya hay datos en la cuenta (quizá de otro dispositivo): no pisamos nada sin preguntar.
      localStorage.setItem(marker, "1");
      return;
    }

    const quiere = window.confirm(t(leerIdiomaGuardado(), "migracionLocal.pregunta"));
    if (quiere) {
      // Escribe lo mismo que antes (`{ value }`, el texto tal cual), solo donde la nube no tiene nada.
      let fallos = 0;
      for (const key of localKeys) {
        const value = localStorage.getItem(key);
        if (value === null) continue;
        try {
          await window.storage.transaccion([key], (leidos) => (leidos[key] === null || leidos[key] === undefined ? { escribir: { [key]: value } } : {}));
        } catch (e) {
          fallos++;
          console.warn(`No se ha podido copiar ${key} a la cuenta (se volverá a mirar la próxima vez):`, (e && (e.code || e.message)) || e);
          window.registrarError("datos.copiarAntiguos", e);
        }
      }
      if (fallos) return;
    }
    localStorage.setItem(marker, "1");
  } catch (e) {
    console.warn("No se ha podido revisar si había datos en este dispositivo:", (e && (e.code || e.message)) || e);
    window.registrarError("datos.copiarAntiguos", e);
  }
}

// ---------- Cerrar sesión ----------
// Hasta octubre de 2026 aquí se pegaba un botón flotante «Cerrar sesión» fuera de React (arriba a la
// derecha, z-index 9999, en todas las pantallas). Ahora el botón vive dentro de la app, en Ajustes y en
// la pantalla de alta (ui/comun/cerrar-sesion.jsx), con una confirmación; aquí solo queda el puente con
// Firebase. Al cerrarse la sesión, onAuthStateChanged (al final de este archivo) vuelve a la bienvenida.
// Antes de nada, el motor de sincronización (R4, §5.8 del diseño): se paran su escucha y su envío, lo que llegue tarde
// de esta sesión ya no toca nada, y su cola se borra del aparato, también si el motor no ha podido arrancar en esta
// visita (borrarColaSinMotor) (D-R4-4, «cerrar igualmente»: si no, en un aparato
// compartido se quedarían datos de salud de esta cuenta). Avisar antes de cerrar con cambios sin enviar, y dejar esperar
// a que salgan, lo hace la confirmación (ui/comun/cerrar-sesion.jsx, D-R4-4); desde aquí cerrar sesión tiene que poder
// hacerse siempre (también desde «Actualiza FoodDraft», donde no saldrían nunca).
// Después, lo de los avisos (F2 de la revisión de noviembre):
// - Lo primero, y siempre, la marca de «estrenar token» (del navegador, sin uid). La próxima vez que cualquier
//   cuenta abra la app aquí con el permiso concedido, este navegador revoca su token y pide uno nuevo
//   (planSincronizacion). Así, si la salida del buzón no llega (sin conexión), el token viejo muere igual y la
//   cuenta que entre después no recibe los avisos de esta. Antes el aparato se quedaba apuntado sin fin: el token
//   seguía vivo porque lo usaba la cuenta nueva, así que las funciones nunca lo daban por muerto. Se pone siempre,
//   no solo si la salida falla, porque el token puede estar en el buzón aunque este aparato no lo sepa (sin firma).
// - Después, este aparato sale del buzón (quitarEsteAparatoDelBuzon), con un máximo de 3 s: sin conexión la
//   escritura no termina, y ni cerrar la sesión ni la fila del buzón pueden quedarse colgados por eso
//   (enColaBuzon, `limiteMs`).
// - Al acabar ese turno (a tiempo o no), la sesión del buzón sube (sesionBuzon): lo que siga pendiente de esta
//   sesión en la fila, también la propia salida si no llegó a empezar, ya no toca nada aunque se resuelva más
//   tarde. Sube aquí y no solo en onAuthStateChanged para que no quede ningún hueco entre el final del turno y el
//   aviso de Firebase de que la sesión se ha cerrado.
// Desde que empieza, ningún reintento de la carga vuelve a arrancar el motor de la cuenta que sale (`cerrandoSesion`, junto
// a iniciarMotor). Si al final no se puede cerrar la sesión, se quita, para que «Reintentar» pueda volver a arrancarlo.
window.signOutUser = async function () {
  const uid = auth.currentUser && auth.currentUser.uid;
  cerrandoSesion = true;
  cerrarMotor({ borrarCola: true });
  borrarColaSinMotor(uid);
  borrarCopiasViejasDelEntreno(uid);
  guardarLocal(CLAVE_ESTRENAR_TOKEN, "1");
  const sesion = sesionBuzon;
  if (uid) await enColaBuzon(() => quitarEsteAparatoDelBuzon(uid, sesion), { limiteMs: 3000 }).catch(() => {});
  sesionBuzon++;
  try {
    return await signOut(auth);
  } catch (e) {
    cerrandoSesion = false;
    throw e;
  }
};

// ---------- Bandera de un idioma, dibujada a mano en SVG ----------
// Copia exacta de la de app.jsx — no se comparte entre los dos archivos porque no hay ninguna capa
// de componentes UI compartida entre auth-bootstrap.jsx y app.jsx (logica/ es solo lógica sin JSX,
// ver CLAUDE.md), y son cinco SVG pequeños, no compensa montar nada para evitar esta duplicación.
// No se usan emoji de bandera a propósito: catalán, gallego y euskera no tienen código de país
// ISO, así que su emoji de bandera no existe de forma fiable en la mayoría de sistemas.
function FlagIcon({ lang, size = 20 }) {
  const w = Math.round(size * 1.5);
  const vb = "0 0 30 20";
  const wrapStyle = { borderRadius: 3, display: "block", flexShrink: 0 };
  if (lang === "es") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle}>
        <rect width="30" height="20" fill="#AA151B" />
        <rect y="5" width="30" height="10" fill="#F1BF00" />
      </svg>
    );
  }
  if (lang === "en") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle}>
        <rect width="30" height="20" fill="#00247D" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#fff" strokeWidth="4" />
        <line x1="30" y1="0" x2="0" y2="20" stroke="#fff" strokeWidth="4" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#CF142B" strokeWidth="1.8" />
        <line x1="30" y1="0" x2="0" y2="20" stroke="#CF142B" strokeWidth="1.8" />
        <line x1="15" y1="0" x2="15" y2="20" stroke="#fff" strokeWidth="6" />
        <line x1="0" y1="10" x2="30" y2="10" stroke="#fff" strokeWidth="6" />
        <line x1="15" y1="0" x2="15" y2="20" stroke="#CF142B" strokeWidth="3" />
        <line x1="0" y1="10" x2="30" y2="10" stroke="#CF142B" strokeWidth="3" />
      </svg>
    );
  }
  if (lang === "ca") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle}>
        <rect width="30" height="20" fill="#FCDD09" />
        {[1, 3, 5, 7].map((i) => (
          <rect key={i} y={(20 / 9) * i} width="30" height={20 / 9} fill="#DA121A" />
        ))}
      </svg>
    );
  }
  if (lang === "gl") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle}>
        <rect width="30" height="20" fill="#fff" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#0090C4" strokeWidth="5" />
      </svg>
    );
  }
  if (lang === "eu") {
    return (
      <svg width={w} height={size} viewBox={vb} style={wrapStyle}>
        <rect width="30" height="20" fill="#D52B1E" />
        <line x1="0" y1="0" x2="30" y2="20" stroke="#009B48" strokeWidth="4.5" />
        <line x1="30" y1="0" x2="0" y2="20" stroke="#009B48" strokeWidth="4.5" />
        <line x1="15" y1="0" x2="15" y2="20" stroke="#fff" strokeWidth="5" />
        <line x1="0" y1="10" x2="30" y2="10" stroke="#fff" strokeWidth="5" />
      </svg>
    );
  }
  return null;
}

// ---------- Selector de idioma (bienvenida/login) ----------
// Solo cambia el idioma de estas pantallas de antes de iniciar sesión (y se recuerda en
// localStorage vía guardarIdiomaLocal, ver logica/i18n.js) — una vez dentro de la app con sesión
// iniciada, manda perfil.idioma, elegible también desde Ajustes.
function IdiomaSwitch({ idioma, onChange }) {
  return (
    <div style={{ position: "absolute", top: 14, right: 14, display: "flex", gap: 5 }}>
      {IDIOMAS_DISPONIBLES.map((i) => (
        <button
          key={i.key}
          onClick={() => onChange(i.key)}
          aria-label={i.label}
          style={{
            display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
            padding: "3px 5px 4px", borderRadius: 8, border: "1.5px solid",
            borderColor: idioma === i.key ? "#1f4d38" : "transparent",
            background: "#fffdf7", cursor: "pointer",
          }}
        >
          <FlagIcon lang={i.key} size={15} />
          <span style={{ fontFamily: "'Helvetica Neue', Arial, sans-serif", fontSize: 9, fontWeight: 700, color: idioma === i.key ? "#1f4d38" : "#6b6a5e" }}>
            {i.key.toUpperCase()}
          </span>
        </button>
      ))}
    </div>
  );
}

// ---------- Pantalla de login ----------
// ---------- Pantalla de bienvenida (antes del login) ----------
function WelcomeScreen({ onLogin, idioma, onChangeIdioma }) {
  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f1ede0", padding: 20, boxSizing: "border-box", fontFamily: "'Helvetica Neue', Arial, sans-serif" }}>
      <IdiomaSwitch idioma={idioma} onChange={onChangeIdioma} />
      <div style={{ width: "100%", maxWidth: 340, textAlign: "center" }}>
        <div style={{ fontSize: 44, marginBottom: 10 }}>🍽️</div>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 26, color: "#1f4d38", marginBottom: 8 }}>FoodDraft</div>
        <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic", fontSize: 15, color: "#6b6a5e", maxWidth: 260, margin: "0 auto", lineHeight: 1.5 }}>
          {t(idioma, "app.eslogan")}
        </div>
        <div style={{ width: 120, height: 120, margin: "1.5rem auto", borderRadius: "50%", border: "6px solid #d9a441", borderTopColor: "#2f6b4f", borderRightColor: "#6b4423" }} />
        <div style={{ marginTop: "2.5rem" }}>
          <button
            onClick={onLogin}
            style={{ background: "none", border: "none", color: "#1f4d38", fontSize: 13, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}
          >
            {t(idioma, "welcome.iniciarSesion")}
          </button>
        </div>
      </div>
    </div>
  );
}

// Recién publicada la app, el navegador puede dar durante diez minutos la copia de logica/i18n.js que ya tenía, de cuando los cinco idiomas iban
// juntos: no tiene estas tres funciones, ni hacen falta, porque ya están todos los textos. Sin mirarlo, la app no abría. La interfaz hace lo mismo en
// ui/comun/idioma-cargado.js, que aquí no se importa para no pedir otro archivo antes de la primera pantalla.
const TEXTOS_POR_SEPARADO = typeof cargarIdioma === "function";
const sePuedePintar = (idioma) => !TEXTOS_POR_SEPARADO || idiomaListo(idioma);
const traerIdioma = (idioma) => (TEXTOS_POR_SEPARADO ? cargarIdioma(idioma) : Promise.resolve(true));
const traerIdiomaConTope = (idioma) => (TEXTOS_POR_SEPARADO ? cargarIdiomaConTope(idioma) : Promise.resolve(true));

// El idioma de las pantallas de antes de entrar en la app (bienvenida, login, verificar el correo): `[idioma, cambiarIdioma]`. Si al empezar
// los textos del guardado no están (el arranque no los ha podido traer, o se ha cambiado en otra pestaña), sale en español hasta que llegan.
function useIdiomaDeEntrada() {
  const [guardado] = useState(() => leerIdiomaGuardado());
  const [idioma, setIdioma] = useState(() => (sePuedePintar(guardado) ? guardado : DEFAULT_IDIOMA));
  const elegido = React.useRef(guardado);
  // <html lang> al día con el idioma elegido (lectores de pantalla, guiones, traductor del navegador): el de
  // index.html es fijo («es»). Dentro de la app lo pone app.jsx.
  // Los correos que manda Firebase (cambiar la contraseña, verificar el email) salen en `auth.languageCode`:
  // con el idioma de esta pantalla le llegan a cada persona en el suyo y no en el de la consola. Si Firebase
  // no tuviera plantilla para alguno, usa la de por defecto del proyecto.
  React.useEffect(() => {
    document.documentElement.lang = idioma;
    auth.languageCode = idioma;
  }, [idioma]);

  // Cada idioma es un archivo (logica/i18n.js): la pantalla cambia cuando ha llegado. Si mientras tanto se ha elegido otro, manda el
  // último; si no llega (sin conexión y sin copia), se queda como estaba.
  const poner = React.useCallback((nuevo) => {
    elegido.current = nuevo;
    traerIdioma(nuevo).then((listo) => {
      if (listo && elegido.current === nuevo) setIdioma(nuevo);
    });
  }, []);
  React.useEffect(() => { poner(guardado); }, [guardado, poner]);

  function cambiarIdioma(nuevo) {
    guardarIdiomaLocal(nuevo);
    poner(nuevo);
  }
  return [idioma, cambiarIdioma];
}

// Envuelve el login: primero la bienvenida, y solo al pulsar "Iniciar sesión" aparece el formulario real.
// El idioma elegido aquí (o el recordado de la última vez) se comparte entre ambas pantallas y se
// guarda en localStorage, para que sobreviva a un cierre de sesión y sirva de punto de partida al
// crear una cuenta nueva (ver migrateData/ProfileOnboarding en app.jsx).
function LoggedOutFlow() {
  const [showLogin, setShowLogin] = useState(false);
  const [idioma, cambiarIdioma] = useIdiomaDeEntrada();

  return showLogin
    ? <LoginScreen idioma={idioma} onChangeIdioma={cambiarIdioma} />
    : <WelcomeScreen onLogin={() => setShowLogin(true)} idioma={idioma} onChangeIdioma={cambiarIdioma} />;
}

// ---------- Pantalla de "por qué existe esta app" (se muestra una sola vez, justo tras completar
// o saltar el perfil por primera vez). No toca nada de app.jsx: vigila los datos guardados desde fuera.
// Textos en los cinco idiomas (`historia.*`), con el idioma del perfil recién creado. ----------
function HistoriaScreen({ onClose, idioma }) {
  // «fatiga de decisión» va en cursiva dentro del primer párrafo: el texto trae el hueco {fatiga}.
  const [antesFatiga, despuesFatiga] = t(idioma, "historia.p1").split("{fatiga}");
  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 9999, background: "#f1ede0",
        overflowY: "auto", fontFamily: "'Helvetica Neue', Arial, sans-serif",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 20, boxSizing: "border-box",
      }}
    >
      <div style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, color: "#1f4d38" }}>{t(idioma, "historia.titulo")}</div>
        </div>

        <p style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 14.5, lineHeight: 1.7, color: "#2b2b26", margin: "0 0 14px" }}>
          {antesFatiga}<em>{t(idioma, "historia.fatiga")}</em>{despuesFatiga}
        </p>
        <p style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 14.5, lineHeight: 1.7, color: "#2b2b26", margin: "0 0 22px" }}>
          {t(idioma, "historia.p2")}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 9, marginBottom: 26 }}>
          {[
            ["🔄", "historia.variedad"],
            ["🧠", "historia.decisiones"],
            ["🌱", "historia.obsesion"],
          ].map(([icon, clave]) => [icon, t(idioma, clave + ".titulo"), t(idioma, clave + ".desc")]).map(([icon, title, desc]) => (
            <div key={title} style={{ background: "#fffdf7", border: "1px solid #ddd6bf", borderRadius: 9, padding: "10px 12px", display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 18 }}>{icon}</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#1f4d38" }}>{title}</div>
                <div style={{ fontSize: 11.5, color: "#6b6a5e" }}>{desc}</div>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={onClose}
          style={{ width: "100%", background: "#2f6b4f", color: "#fff", border: "none", borderRadius: 9, padding: 12, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}
        >
          {t(idioma, "historia.vamos")}
        </button>
        <div style={{ textAlign: "center", marginTop: 10 }}>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", color: "#6b6a5e", fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}
          >
            {t(idioma, "historia.saltar")}
          </button>
        </div>
      </div>
    </div>
  );
}

// La vigilancia de la cuenta que ha entrado y la bienvenida abierta, para quitarlas cuando la cuenta sale
// (onAuthStateChanged, al final de este archivo).
let dejarDeVigilarAlta = () => {};
let cerrarBienvenida = () => {};

// Vigila (desde fuera, sin tocar app.jsx) el momento en que se completa o se salta el perfil por primera
// vez, y muestra HistoriaScreen justo entonces. Si el perfil ya estaba resuelto de antes (usuario ya
// conocido), no se muestra nunca — es solo para la primera vez.
// «Ya conocido» es quien tiene el alta terminada **o la terminó alguna vez**: el sello del alta
// (`_sellos.perfilOnboardingDone`, logica/sincro-sellos.js) solo lo ponen las operaciones que la terminan o la saltan y la
// de «Repetir el cuestionario» (logica/datos-operaciones.js), así que, si está, el alta ya se hizo. Sin mirarlo, quien
// volvía a abrir la app con el cuestionario repetido a medias se tomaba por nuevo y, al terminarlo, veía otra vez la
// bienvenida «de la primera vez» (revisión de arreglo-escucha-alta, M2). Quedan dos huecos, los dos raros y sin más daño
// que ver la bienvenida otra vez: un cuestionario repetido antes de R4 (los datos de entonces no tienen sellos) o hace más
// de 400 días (la poda de los sellos) y aún sin terminar.
// La escucha es de una sola sesión, como la comprobación de las firmas (`sesionArranque`, junto a asegurarConsentimientos):
// - se para cuando la cuenta sale. Hasta diciembre de 2026 se quedaba puesta: al cerrar sesión con el alta a medias,
//   Firestore volvía a pedir el documento ya sin sesión, las reglas lo rechazaban y, como la escucha no tenía función de
//   error, el SDK lo sacaba en la consola como «Uncaught Error in snapshot listener: permission-denied» (revisión del
//   arreglo de la carga inicial, ronda 3). No rompía nada, pero ensuciaba la consola, que tiene que quedar limpia;
// - lo que llegue tarde de una sesión que ya ha terminado (la primera lectura, una foto, un error) no hace nada: ni empieza
//   a escuchar, ni enseña la bienvenida a quien ya no está, ni avisa en la consola de un rechazo que es lo esperado.
//   Tampoco la enseña mientras se cierra la sesión (`cerrandoSesion`, junto a iniciarMotor): quedaría encima de la
//   pantalla de entrar;
// - si la sesión se cierra con la bienvenida a la vista, se quita (`cerrarBienvenida`). Desde la app no se puede (la
//   bienvenida lo tapa todo), pero sí desde fuera: otra pestaña, la sesión revocada al cambiar la contraseña en otro
//   aparato, la cuenta eliminada en otro. Antes se quedaba encima de la pantalla de entrar y, si entraba otra cuenta en esa
//   pestaña, encima de su app (revisión de arreglo-escucha-alta, M1);
// - si la escucha falla con la sesión aún abierta (Firestore la da por terminada y no vuelve a avisar), se apunta en la
//   consola y no se reintenta: lo único que se pierde es esta pantalla de bienvenida, como al abrir sin conexión (abajo).
function watchForFirstProfileCompletion(uid) {
  dejarDeVigilarAlta();
  const sesion = sesionArranque;
  const vigente = () => sesion === sesionArranque && esLaCuentaDeAhora(uid);
  const dataDocRef = doc(db, "users", uid, "keys", "rueda-de-platos:data-v1");
  let unsub = null;
  let parada = false;
  const parar = () => {
    parada = true;
    if (unsub) unsub();
    unsub = null;
  };
  dejarDeVigilarAlta = parar;

  function showOverlay(idioma) {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const overlayRoot = ReactDOM.createRoot(container);
    // Se cierra con sus botones o al salir la cuenta, lo que llegue antes; la segunda vez no hace nada.
    let cerrada = false;
    const cerrar = () => {
      if (cerrada) return;
      cerrada = true;
      if (cerrarBienvenida === cerrar) cerrarBienvenida = () => {};
      overlayRoot.unmount();
      container.remove();
    };
    cerrarBienvenida = cerrar;
    overlayRoot.render(<HistoriaScreen idioma={idioma} onClose={cerrar} />);
  }

  // Si la lectura falla (sin conexión al abrir), no se sabe si el usuario es nuevo: no se vigila nada. Antes
  // se tomaba por nuevo, se ponía a escuchar y, al volver la red, enseñaba la pantalla a un usuario de
  // siempre (parte del riesgo D1 del diagnóstico de octubre de 2026). Un usuario nuevo de verdad que abra la
  // app sin conexión solo se pierde esta pantalla de bienvenida.
  getDoc(dataDocRef)
    .catch(() => "error")
    .then((snap) => {
      if (snap === "error" || parada || !vigente()) return;
      let yaResuelto = false;
      if (snap && snap.exists()) {
        try {
          const guardado = JSON.parse(snap.data().value);
          const sellos = guardado && guardado._sellos;
          yaResuelto = !!guardado.perfilOnboardingDone
            || (!!sellos && typeof sellos === "object" && Object.prototype.hasOwnProperty.call(sellos, "perfilOnboardingDone"));
        } catch (e) {}
      }
      if (yaResuelto) return; // usuario ya conocido (arriba): no volver a mostrarla

      unsub = onSnapshot(
        dataDocRef,
        (s) => {
          if (parada || cerrandoSesion || !vigente() || !s.exists()) return;
          try {
            const guardado = JSON.parse(s.data().value);
            if (guardado.perfilOnboardingDone) {
              parar();
              showOverlay((guardado.perfil && guardado.perfil.idioma) || leerIdiomaGuardado());
            }
          } catch (e) {}
        },
        (err) => {
          // Firestore ya ha terminado la escucha: no hay nada que quitar.
          unsub = null;
          if (parada || !vigente()) return;
          console.warn("No se puede vigilar el alta para la pantalla de bienvenida:", (err && (err.code || err.message)) || err);
        }
      );
    });
}

// Adónde vuelve quien abre el enlace de un correo de Firebase y pulsa «Continuar»: la propia app, en la
// dirección donde esté (GitHub Pages en producción, localhost en desarrollo). Las dos son dominios autorizados
// de su proyecto; si no lo fueran, Firebase rechazaría el envío. Con los emuladores, la vuelta conserva
// `?emulador=1`: sin él, el enlace (que sale en la terminal de los emuladores) llevaría a la app con el proyecto
// de pruebas de la nube, donde esa cuenta no existe (revisión de 15b-3a, M1). Solo puede pasar en un host local:
// en producción EN_EMULADOR es siempre falso.
const urlVueltaCorreos = () => {
  const vuelta = new URL("./", location.href);
  if (EN_EMULADOR) vuelta.search = "?emulador=1";
  return vuelta.href;
};

// Los errores de Firebase Authentication, en el idioma de la pantalla (los usan LoginScreen y
// VerificarCorreoScreen). Uno sin traducir sale con su código.
function traducirErrorAuth(idioma, code) {
  const map = {
    "auth/invalid-email": "error.emailInvalido",
    "auth/user-not-found": "error.usuarioNoExiste",
    "auth/wrong-password": "error.passwordIncorrecta",
    "auth/invalid-credential": "error.credencialInvalida",
    "auth/email-already-in-use": "error.emailEnUso",
    "auth/weak-password": "error.passwordDebil",
    "auth/popup-closed-by-user": "error.popupCerrado",
    // Tras varios intentos fallidos (o envíos de correo seguidos) Firebase frena un rato: antes salía el código.
    "auth/too-many-requests": "error.demasiadosIntentos",
    "auth/network-request-failed": "error.sinConexion",
  };
  return map[code] ? t(idioma, map[code]) : t(idioma, "error.generico", { code });
}

function LoginScreen({ idioma, onChangeIdioma }) {
  // login | signup | recuperar («¿Olvidaste tu contraseña?», etapa 1 de la auditoría de noviembre, R15: hasta
  // entonces olvidarla era perder la cuenta y sus datos).
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  // Clave del aviso (no el texto): así sigue al cambio de idioma.
  const [aviso, setAviso] = useState("");
  const [loading, setLoading] = useState(false);

  function cambiarModo(nuevo) {
    setMode(nuevo);
    setError("");
    setAviso("");
  }

  const traducirError = (code) => traducirErrorAuth(idioma, code);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setAviso("");
    setLoading(true);
    try {
      if (mode === "recuperar") {
        try {
          await sendPasswordResetEmail(auth, email.trim(), { url: urlVueltaCorreos() });
        } catch (err) {
          // Que no exista la cuenta se contesta igual que si existe: si no, esta pantalla serviría para
          // averiguar qué correos usan la app (Firebase, con su protección contra la enumeración de correos,
          // ya ni siquiera lo distingue). Los demás errores sí se dicen: email mal escrito, sin red...
          if (err.code !== "auth/user-not-found") throw err;
        }
        setAviso("login.enlaceEnviado");
      } else if (mode === "login") {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      window.registrarError("cuenta.entrar", err);
      setError(traducirError(err.code));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError("");
    setLoading(true);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      window.registrarError("cuenta.entrar", err);
      setError(traducirError(err.code));
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = {
    width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #ddd6bf",
    fontSize: 14, boxSizing: "border-box", fontFamily: "'Helvetica Neue', Arial, sans-serif",
  };

  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f1ede0", padding: 20, boxSizing: "border-box" }}>
      <IdiomaSwitch idioma={idioma} onChange={onChangeIdioma} />
      <div style={{ background: "#fffdf7", borderRadius: 14, padding: "28px 26px", width: "100%", maxWidth: 340, border: "1px solid #ddd6bf", fontFamily: "'Helvetica Neue', Arial, sans-serif" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ fontSize: 30, marginBottom: 6 }}>🍽️</div>
          <div style={{ fontSize: 20, color: "#1f4d38", fontFamily: "Georgia, 'Times New Roman', serif" }}>FoodDraft</div>
          <div style={{ fontSize: 12, color: "#6b6a5e", marginTop: 4 }}>
            {mode === "login" ? t(idioma, "login.subtituloLogin") : mode === "signup" ? t(idioma, "login.subtituloSignup") : t(idioma, "login.subtituloRecuperar")}
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <input type="email" required placeholder={t(idioma, "login.email")} value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
          {mode !== "recuperar" && (
            <input type="password" required placeholder={t(idioma, "login.password")} value={password} onChange={(e) => setPassword(e.target.value)} style={{ ...inputStyle, marginTop: 10 }} />
          )}
          {mode === "login" && (
            <div style={{ textAlign: "right", marginTop: 6 }}>
              <a href="#" onClick={(e) => { e.preventDefault(); cambiarModo("recuperar"); }} style={{ color: "#2f6b4f", fontSize: 12 }}>
                {t(idioma, "login.olvidaste")}
              </a>
            </div>
          )}
          {error && <div style={{ color: "#9c4a2b", fontSize: 12, marginTop: 8 }}>{error}</div>}
          {aviso && <div role="status" style={{ color: "#1f4d38", fontSize: 12.5, lineHeight: 1.45, marginTop: 10 }}>{t(idioma, aviso)}</div>}
          <button type="submit" disabled={loading} style={{ width: "100%", marginTop: 14, padding: "10px 12px", borderRadius: 8, border: "none", background: "#2f6b4f", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            {loading
              ? t(idioma, "login.entrando")
              : mode === "login" ? t(idioma, "login.iniciarSesion") : mode === "signup" ? t(idioma, "login.crearCuenta") : t(idioma, "login.enviarEnlace")}
          </button>
        </form>

        {/* Las cuentas de Google no tienen contraseña de la app: al recuperar, el botón sobra. */}
        {mode !== "recuperar" && (
          <button onClick={handleGoogle} disabled={loading} style={{ width: "100%", marginTop: 10, padding: "10px 12px", borderRadius: 8, border: "1px solid #ddd6bf", background: "#fff", color: "#2b2b26", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>
            {t(idioma, "login.continuarGoogle")}
          </button>
        )}

        <div style={{ textAlign: "center", marginTop: 14, fontSize: 12.5, color: "#6b6a5e" }}>
          {mode === "login" ? (
            <span>
              {t(idioma, "login.noTienesCuenta")}{" "}
              <a href="#" onClick={(e) => { e.preventDefault(); cambiarModo("signup"); }} style={{ color: "#2f6b4f", fontWeight: 700 }}>
                {t(idioma, "login.creaAqui")}
              </a>
            </span>
          ) : mode === "signup" ? (
            <span>
              {t(idioma, "login.yaTienesCuenta")}{" "}
              <a href="#" onClick={(e) => { e.preventDefault(); cambiarModo("login"); }} style={{ color: "#2f6b4f", fontWeight: 700 }}>
                {t(idioma, "login.iniciaSesionLink")}
              </a>
            </span>
          ) : (
            <a href="#" onClick={(e) => { e.preventDefault(); cambiarModo("login"); }} style={{ color: "#2f6b4f", fontWeight: 700 }}>
              {t(idioma, "login.volverLogin")}
            </a>
          )}
        </div>

        <div style={{ textAlign: "center", marginTop: 14, fontSize: 11, color: "#a5a394" }}>
          <a href="privacidad.html" style={{ color: "#a5a394" }}>{t(idioma, "login.privacidad")}</a>
          {" · "}
          <a href="terminos.html" style={{ color: "#a5a394" }}>{t(idioma, "login.terminos")}</a>
        </div>
      </div>
    </div>
  );
}

// ---------- Verificar el email (etapa 1 de la auditoría de noviembre, R15) ----------
// Una cuenta de correo y contraseña no entra en la app hasta abrir el enlace del correo de verificación:
// verificación estricta, decidida por Pablo el 3-nov-2026 (y las reglas de Firestore exigen lo mismo). Así el
// correo de cada cuenta es real y de esa persona: es por donde se recupera la contraseña y por donde se la
// puede contactar (derechos, una brecha). Las cuentas de Google llegan ya verificadas y no pasan por aquí.
const necesitaVerificar = (user) => !user.emailVerified && user.providerData.some((p) => p.providerId === "password");

// Cuándo se mandó desde este dispositivo el último correo de verificación de una cuenta (ms): para decir «te
// hemos enviado» solo si es verdad y para no dejar reenviar antes de un minuto (los envíos seguidos los frena
// Firebase con «too-many-requests»). Comodidad del dispositivo, con el uid en la clave: se borra con la cuenta
// (limpiarDispositivoDeLaCuenta).
const claveEnvioVerificacion = (uid) => `fooddraft:verificacion-enviada:${uid}`;
const ESPERA_REENVIO_MS = 60 * 1000;
function leerEnvioVerificacion(uid) {
  try {
    return Number(localStorage.getItem(claveEnvioVerificacion(uid))) || 0;
  } catch (e) {
    return 0;
  }
}
async function enviarVerificacion(user) {
  await sendEmailVerification(user, { url: urlVueltaCorreos() });
  try {
    localStorage.setItem(claveEnvioVerificacion(user.uid), String(Date.now()));
  } catch (e) {
    // sin localStorage, la pantalla no recordará el envío: solo cambia el texto
  }
}

function VerificarCorreoScreen({ user, onVerificado }) {
  const [idioma, cambiarIdioma] = useIdiomaDeEntrada();
  const [enviadoEn, setEnviadoEn] = useState(() => leerEnvioVerificacion(user.uid));
  const [ahora, setAhora] = useState(() => Date.now());
  const [estado, setEstado] = useState(""); // "" | enviando | comprobando
  // { error: bool, clave } o { error: true, code }: se traduce al pintar, para que siga el cambio de idioma.
  const [mensaje, setMensaje] = useState(null);
  const entrado = React.useRef(false);


  async function enviar() {
    setEstado("enviando");
    setMensaje(null);
    try {
      await enviarVerificacion(user);
      setEnviadoEn(Date.now());
      setAhora(Date.now());
      setMensaje({ error: false, clave: "verificar.enviado" });
    } catch (err) {
      window.registrarError("cuenta.entrar", err);
      setMensaje({ error: true, code: err.code });
    } finally {
      setEstado("");
    }
  }

  // ¿Ya está verificado? `reload` trae el estado de Firebase; el token guardado sigue diciendo «sin verificar»
  // hasta renovarlo, y las reglas de Firestore miran el token (email_verified): por eso se renueva antes de
  // entrar, o la primera lectura de la app fallaría. En silencio (al volver a la pestaña) no enseña nada si aún
  // no lo está.
  async function comprobar(silencioso) {
    if (entrado.current) return;
    if (!silencioso) {
      setEstado("comprobando");
      setMensaje(null);
    }
    try {
      await user.reload();
      const actual = auth.currentUser;
      if (actual && actual.emailVerified && !entrado.current) {
        entrado.current = true;
        await actual.getIdToken(true);
        onVerificado(actual);
        return;
      }
      if (!silencioso) setMensaje({ error: true, clave: "verificar.todaviaNo" });
    } catch (err) {
      window.registrarError("cuenta.entrar", err);
      if (!silencioso) setMensaje({ error: true, code: err.code });
    } finally {
      if (!silencioso) setEstado("");
    }
  }

  // Una cuenta recién creada recibe el primer correo sola (lo pide esta pantalla y no el formulario de alta, que
  // se desmonta en cuanto Firebase crea la cuenta). Una cuenta de antes de que existiera la verificación no
  // recibe nada hasta que lo pida con el botón: nadie se encuentra un correo que no esperaba.
  React.useEffect(() => {
    const creada = Date.parse(user.metadata && user.metadata.creationTime) || 0;
    if (!leerEnvioVerificacion(user.uid) && Date.now() - creada < 10 * 60 * 1000) enviar();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar: el primer correo de una cuenta recién creada sale una vez
  }, []);

  // Quien abre el enlace en el mismo móvil vuelve a esta pestaña: se comprueba solo, sin tener que pulsar nada.
  React.useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") comprobar(true);
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- los escuchadores se ponen una vez; comprobar es de esta misma pantalla y mira sus refs
  }, []);

  // Cuenta atrás del reenvío, segundo a segundo mientras dura.
  const restante = Math.max(0, Math.ceil((enviadoEn + ESPERA_REENVIO_MS - ahora) / 1000));
  React.useEffect(() => {
    if (restante <= 0) return undefined;
    const id = setTimeout(() => setAhora(Date.now()), 1000);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- restante sale de ahora y enviadoEn, que ya están
  }, [ahora, enviadoEn]);

  const ocupado = estado !== "";
  const botonPrincipal = { width: "100%", marginTop: 16, padding: "10px 12px", borderRadius: 8, border: "none", background: "#2f6b4f", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" };
  const botonSecundario = { width: "100%", marginTop: 10, padding: "10px 12px", borderRadius: 8, border: "1px solid #ddd6bf", background: "#fff", color: "#2b2b26", fontWeight: 600, fontSize: 13.5, cursor: "pointer" };
  const textoReenviar = restante > 0 ? t(idioma, "verificar.reenviarEn", { segundos: restante }) : t(idioma, "verificar.reenviar");
  const textoComprobar = estado === "comprobando" ? t(idioma, "verificar.comprobando") : t(idioma, "verificar.yaVerificado");

  // Con un correo ya enviado, lo principal es «Ya lo he verificado»; si aún no se ha enviado ninguno (cuenta de
  // antes), lo principal es pedirlo, pero se puede comprobar igual por si se verificó desde otro dispositivo.
  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f1ede0", padding: 20, boxSizing: "border-box" }}>
      <IdiomaSwitch idioma={idioma} onChange={cambiarIdioma} />
      <div style={{ background: "#fffdf7", borderRadius: 14, padding: "28px 26px", width: "100%", maxWidth: 360, border: "1px solid #ddd6bf", fontFamily: "'Helvetica Neue', Arial, sans-serif" }}>
        <div style={{ textAlign: "center", marginBottom: 14 }}>
          <div style={{ fontSize: 30, marginBottom: 6 }}>✉️</div>
          <h1 style={{ margin: 0, fontWeight: 400, fontSize: 20, color: "#1f4d38", fontFamily: "Georgia, 'Times New Roman', serif" }}>{t(idioma, "verificar.titulo")}</h1>
        </div>
        <p style={{ fontSize: 13.5, lineHeight: 1.5, color: "#2b2b26", margin: "0 0 10px" }}>
          {t(idioma, enviadoEn ? "verificar.textoEnviado" : "verificar.textoSinEnviar", { email: user.email })}
        </p>
        <p style={{ fontSize: 12.5, lineHeight: 1.5, color: "#6b6a5e", margin: "0 0 6px" }}>{t(idioma, "verificar.porque")}</p>
        {enviadoEn > 0 && <p style={{ fontSize: 12.5, lineHeight: 1.5, color: "#6b6a5e", margin: 0 }}>{t(idioma, "verificar.spam")}</p>}

        {mensaje && (
          <div role="status" style={{ color: mensaje.error ? "#9c4a2b" : "#1f4d38", fontSize: 12.5, lineHeight: 1.45, marginTop: 12 }}>
            {mensaje.code ? traducirErrorAuth(idioma, mensaje.code) : t(idioma, mensaje.clave)}
          </div>
        )}

        {enviadoEn ? (
          <>
            <button onClick={() => comprobar(false)} disabled={ocupado} style={botonPrincipal}>{textoComprobar}</button>
            <button onClick={enviar} disabled={ocupado || restante > 0} style={{ ...botonSecundario, opacity: restante > 0 ? 0.6 : 1 }}>
              {estado === "enviando" ? t(idioma, "login.entrando") : textoReenviar}
            </button>
          </>
        ) : (
          <>
            <button onClick={enviar} disabled={ocupado} style={botonPrincipal}>
              {estado === "enviando" ? t(idioma, "login.entrando") : t(idioma, "verificar.enviar")}
            </button>
            <button onClick={() => comprobar(false)} disabled={ocupado} style={botonSecundario}>{textoComprobar}</button>
          </>
        )}

        <div style={{ textAlign: "center", marginTop: 16 }}>
          <button
            onClick={() => signOut(auth)}
            style={{ background: "none", border: "none", color: "#6b6a5e", fontSize: 12.5, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}
          >
            {t(idioma, "verificar.cerrarSesion")}
          </button>
        </div>
      </div>
    </div>
  );
}

// privacidad.html/terminos.html ya tienen su propio selector ES/EN y leen/guardan el idioma con el
// mismo logica/i18n.js (ver su <script type="module">) — no heredan el idioma de esta pantalla vía
// props porque son páginas HTML sueltas, no parte de esta SPA, así que abren siempre con el idioma
// que ya estuviera guardado en localStorage.
function LoadingScreen() {
  const idioma = leerIdiomaGuardado();
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f1ede0", fontFamily: "'Helvetica Neue', Arial, sans-serif", color: "#6b6a5e" }}>
      {t(idioma, "loading.cargando")}
    </div>
  );
}

// ---------- Arranque ----------
// Se reutiliza SIEMPRE el mismo "root" de React (login, carga, o la app real),
// para evitar el problema de montar dos raíces distintas sobre el mismo hueco del DOM.
const root = ReactDOM.createRoot(document.getElementById("root"));
// Los textos del idioma guardado se esperan antes de pintar nada y antes de mirar si hay sesión (abajo): si no, la primera pantalla saldría un
// momento en español. Con el español no hay nada que esperar. Si no llegan, o tardan demasiado, se sigue en español.
const idiomaDelArranque = traerIdiomaConTope(leerIdiomaGuardado());
idiomaDelArranque.then(() => root.render(React.createElement(LoadingScreen)));

// La interfaz (app.jsx y los archivos de ui/) se descarga y se prepara una sola vez, con
// cargador-ui.js, y solo se ejecuta cuando window.storage ya está listo (tras iniciar sesión). Si falla, se olvida: al volver
// a entrar se intenta otra vez, en lugar de repetir el mismo fallo hasta recargar.
let mainAppModulePromise = null;
function loadMainApp() {
  if (!mainAppModulePromise) {
    mainAppModulePromise = cargarApp({ base: "./" }).catch((e) => {
      mainAppModulePromise = null;
      throw e;
    });
  }
  return mainAppModulePromise;
}

// ---------- Antes de empezar: consentimientos y edad mínima (auditoría de noviembre de 2026, etapa 2) ----------
// Casi todo lo que guarda la app son datos de salud, y para tratarlos hace falta un consentimiento explícito que se
// pueda demostrar (RGPD, arts. 9.2.a y 7.1), además de aceptar los términos y tener 18 años (D2). Antes de montar la
// app (y por tanto antes de leer o guardar ningún dato de la cuenta, y de copiar a la nube los datos antiguos del
// navegador), se leen las firmas de `users/{uid}/consentimientos/`; si falta alguna, se enseña «Antes de empezar»
// (ui/onboarding/antes-de-empezar.jsx) y se espera. Las decisiones, sin Firebase, en logica/consentimientos.js; la
// forma y los límites de las firmas, en firestore.rules. Aquí solo se lee, se escribe y se cambia de pantalla.
const refConsentimiento = (uid, id) => doc(db, "users", uid, "consentimientos", id);

// Las tres firmas vigentes, por su nombre (las reglas no dejan listar): `{ edad, terminos, salud }`, cada una con su
// contenido o `null` si no existe. Si una lectura falla, lanza: «no se ha podido leer» no es «no ha firmado».
async function leerConsentimientos(uid) {
  const ids = idsConsentimientos();
  const registro = {};
  await Promise.all(TIPOS.map(async (tipo) => {
    const snap = await getDoc(refConsentimiento(uid, ids[tipo]));
    registro[tipo] = snap.exists() ? snap.data() : null;
  }));
  return registro;
}

// ---------- El libro de firmas del período ----------
// `periodo-1`, `periodo-2`...: el permiso aparte para guardar la regla y las relaciones, que se puede dar y retirar
// (logica/consentimientos.js, que decide qué toca firmar; los pasos, en logica/periodo.js). Aquí solo se lee y se escribe. **Ningún
// fallo de aquí se cuenta en el registro de errores**: su línea diría que en ese aparato se lleva el período.

// Las firmas del libro, en orden, hasta la primera que falta (las reglas no dejan listar). De cuatro en cuatro: casi nadie pasa
// de dos, y de una en una cada retirada sería una espera más.
const FIRMAS_DE_GOLPE = 4;
async function leerLibroPeriodo(leer) {
  const firmas = [];
  for (;;) {
    const desde = firmas.length + 1;
    const fotos = await Promise.all(Array.from({ length: FIRMAS_DE_GOLPE }, (_, i) => leer(idFirmaPeriodo(desde + i))));
    for (const foto of fotos) {
      if (!foto.exists()) return firmas;
      firmas.push(foto.data());
    }
  }
}

function cuentaParaElPeriodo() {
  const user = auth.currentUser;
  if (!user || !esLaCuentaDeAhora(window.cuentaId)) throw new Error("No hay una sesión iniciada.");
  return user.uid;
}

// Una firma, en su transacción: `decidir(ultima)` recibe la última del libro recién leída (`{ n, accion, version }` o null) y
// devuelve la que toca (`{ n, datos }`) o null. Da `{ firmada, ultima }`. Con una transacción y no con un lote, como las de «Antes
// de empezar»: un lote sin conexión no falla, se queda esperando y firmaría solo al volver la red, quizá cuando la persona ya ha
// cambiado de idea. La transacción falla (en unos 8 s); si el navegador ya dice que no hay red, ni se intenta.
window.firmarPeriodo = async function (decidir) {
  const uid = cuentaParaElPeriodo();
  if (navigator.onLine === false) throw Object.assign(new Error("Sin conexión"), { code: "unavailable" });
  return runTransaction(db, async (tx) => {
    const libro = await leerLibroPeriodo((id) => tx.get(refConsentimiento(uid, id)));
    const n = libro.length;
    const ultima = n ? { n, accion: libro[n - 1].accion, version: libro[n - 1].version } : null;
    const toca = decidir(ultima);
    if (!toca) return { firmada: false, ultima };
    tx.set(refConsentimiento(uid, idFirmaPeriodo(toca.n)), { ...toca.datos, fecha: serverTimestamp() });
    return { firmada: true, ultima: { n: toca.n, accion: toca.datos.accion, version: toca.datos.version } };
  });
};

// El contenido de una firma, para decir en Ajustes cuándo se dio el permiso, o null si no existe.
window.leerFirmaPeriodo = async function (n) {
  const foto = await getDoc(refConsentimiento(cuentaParaElPeriodo(), idFirmaPeriodo(n)));
  return foto.exists() ? foto.data() : null;
};

// ---------- «Descargar mis datos»: lo que no pasa por window.storage ----------
// La exportación completa (Ajustes → Privacidad; ui/ajustes/exportar.js y logica/exportacion.js) saca casi todo de
// lo que la app ya tiene cargado, pero hay datos de la cuenta que solo viven aquí: lo que guarda Authentication, la
// ficha `users/{uid}` (premium y cuotas, que escriben las funciones), las firmas y el buzón de avisos. Se leen en el
// momento, del servidor, y se devuelven tal cual (las marcas de tiempo las pasa a texto logica/exportacion.js).
// Las firmas, por su nombre (las reglas no dejan listar): las vigentes y las de versiones anteriores
// (`idsFirmasGuardadas`), y el libro del período entero. Un documento que no existe no es un error (nunca ha pagado, no tiene avisos); una lectura
// que falla, sí: se lanza, y la descarga se para entera en vez de entregar un archivo incompleto como si fuera todo.
window.leerCuentaParaExportar = async function () {
  const user = auth.currentUser;
  if (!user || !esLaCuentaDeAhora(window.cuentaId)) throw new Error("No hay una sesión iniciada.");
  const uid = user.uid;
  const ids = idsFirmasGuardadas();
  const [ficha, buzon, libroPeriodo, ...firmas] = await Promise.all([
    getDoc(doc(db, "users", uid)),
    getDoc(refBuzon(uid)),
    leerLibroPeriodo((id) => getDoc(refConsentimiento(uid, id))),
    ...ids.map((id) => getDoc(refConsentimiento(uid, id))),
  ]);
  const consentimientos = {};
  firmas.forEach((snap, i) => {
    if (snap.exists()) consentimientos[ids[i]] = snap.data();
  });
  libroPeriodo.forEach((firma, i) => {
    consentimientos[idFirmaPeriodo(i + 1)] = firma;
  });
  return {
    autenticacion: {
      email: user.email || null,
      proveedor: (user.providerData[0] && user.providerData[0].providerId) || null,
      emailVerificado: !!user.emailVerified,
      creada: (user.metadata && user.metadata.creationTime) || null,
      ultimoAcceso: (user.metadata && user.metadata.lastSignInTime) || null,
    },
    ficha: ficha.exists() ? ficha.data() : null,
    buzon: buzon.exists() ? buzon.data() : null,
    consentimientos,
  };
};

// Todas las firmas pendientes en un solo lote, con la hora del servidor (las reglas no aceptan otra): o se guardan
// todas o ninguna. Si la edad no llega (no debería: la pantalla no deja seguir), no se escribe nada.
async function firmarConsentimientos(uid, pendientes, { anio, cumplidosEsteAnio }) {
  const documentos = documentosAFirmar({ pendientes, anio, cumplidosEsteAnio, anioActual: new Date().getFullYear() });
  if (!documentos) throw new Error("La edad declarada no permite usar la app.");
  const lote = writeBatch(db);
  for (const [id, datos] of Object.entries(documentos)) lote.set(refConsentimiento(uid, id), { ...datos, fecha: serverTimestamp() });
  await lote.commit();
}

// Sube con cada entrada o salida de una cuenta (onAuthStateChanged). Una lectura de firmas que termina cuando ya se ha
// cerrado la sesión (o ha entrado otra cuenta) no pinta nada encima de la pantalla de ahora.
let sesionArranque = 0;

// Resuelve con las firmas de la cuenta cuando no falta ninguna; mientras tanto, enseña la pantalla y espera. `mod`
// es el módulo de la interfaz (app.jsx), que trae la pantalla.
function asegurarConsentimientos(user, mod) {
  const sesion = sesionArranque;
  const vigente = () => sesion === sesionArranque && esLaCuentaDeAhora(user.uid);
  // Puede no ser el del arranque: se ha podido cambiar después en otra pestaña. Aquí se firma, así que se esperan sus textos.
  const idioma = leerIdiomaGuardado();
  const textos = traerIdiomaConTope(idioma);
  // Si la pantalla de error ya está a la vista, sus reintentos la dejan ahí (su botón dice «Cargando…» y sigue «Cerrar
  // sesión»), como la de la carga de los datos; si no, enseñan «Cargando…» (revisión del arreglo de la carga inicial, S5).
  let errorALaVista = false;
  const pintar = (props) => {
    errorALaVista = !!props.error;
    // Si los textos no han llegado a tiempo, en español, y así se queda hasta firmar: lo que se acepta no puede cambiar de idioma a medias.
    const conTextos = sePuedePintar(idioma) ? idioma : DEFAULT_IDIOMA;
    root.render(React.createElement(mod.PantallaAntesDeEmpezar, { idioma: conTextos, onReintentar: comprobar, ...props }));
  };
  let terminar;
  const listo = new Promise((resolver) => { terminar = resolver; });

  // Es la primera lectura tras iniciar sesión, justo cuando Firestore acaba de reabrir su conexión con el token nuevo: un fallo
  // de conexión pasajero se reintenta solo al cabo de 1, 2 y 4 s, como la carga de los datos (`cargarConReintentos`,
  // logica/sincro-cola.js, que dice el porqué; revisión del arreglo de la carga inicial, M2), y solo si sigue fallando sale
  // «Reintentar». Mientras se espera, «Cargando…» (si no, tras iniciar sesión se seguiría viendo el formulario de entrar),
  // salvo que ya esté a la vista la pantalla de error (`errorALaVista`, arriba).
  // Devuelve `{ registro }`, `{ error }` o null si la sesión ha cambiado. El módulo de la regla se pide aquí (normalmente ya
  // está: lo trae cargarModulosMotor, con el motor); si no se puede cargar, una sola lectura, como antes.
  async function leerConReintentos() {
    let registro = null;
    const cargar = () => Promise.allSettled([leerConsentimientos(user.uid).then((r) => { registro = r; })]);
    const regla = await import("sincro-cola").catch(() => null);
    if (!regla) {
      const [r] = await cargar();
      return r.status === "fulfilled" ? { registro } : { error: r.reason };
    }
    const r = await regla.cargarConReintentos({
      indices: [0],
      cargar,
      esperar: (ms) => new Promise((resolver) => setTimeout(() => resolver(true), ms)),
      enLinea: () => navigator.onLine !== false,
      sigue: vigente,
      alReintentar: ({ ms }) => {
        console.info(`No se han podido leer los consentimientos por la conexión: se vuelve a intentar sola en ${ms / 1000} s.`);
        if (!errorALaVista) root.render(React.createElement(LoadingScreen));
      },
    });
    if (!r) return null;
    return r.fallos.length ? { error: r.errores[0] } : { registro };
  }

  async function comprobar() {
    const leido = await leerConReintentos();
    await textos;
    if (!leido || !vigente()) return;
    if (leido.error) {
      const e = leido.error;
      console.warn("No se han podido leer los consentimientos:", (e && (e.code || e.message)) || e);
      window.registrarError("cuenta.leerFirmas", e);
      pintar({ error: "lectura" });
      return;
    }
    const registro = leido.registro;
    const pendientes = consentimientosPendientes(registro);
    if (!pendientes.length) {
      terminar(registro);
      return;
    }
    pintar({ pendientes, onFirmar: (respuestas) => firmar(pendientes, respuestas) });
  }

  async function firmar(pendientes, respuestas) {
    try {
      await firmarConsentimientos(user.uid, pendientes, respuestas);
    } catch (err) {
      // Una firma que ya existe no se puede reescribir (las reglas solo dejan crear): si el lote llegó pero su
      // respuesta no, o si otro aparato de la cuenta firmó a la vez, al repetirlo falla entero aunque ya esté todo
      // firmado. Antes de dar el error se vuelve a leer.
      const ahora = await leerConsentimientos(user.uid).catch(() => null);
      if (!ahora || consentimientosPendientes(ahora).length) {
        window.registrarError("cuenta.firmar", err);
        throw err;
      }
    }
    // Se vuelve a leer lo firmado (con la hora que puso el servidor, para Ajustes) y, si está todo, se entra.
    if (vigente()) await comprobar();
  }

  comprobar();
  return listo;
}

async function entrarEnLaApp(user) {
  // Los módulos del motor de sincronización se piden ya, en paralelo (se esperan en iniciarMotor). El error, si lo hay,
  // lo recoge iniciarMotor: aquí solo se evita el aviso de promesa sin recoger.
  cargarModulosMotor().catch(() => {});
  // La interfaz se carga antes que nada (es solo código): trae la pantalla «Antes de empezar».
  let mod;
  try {
    mod = await loadMainApp();
  } catch (e) {
    window.registrarError("app.cargar", e);
    throw e;
  }
  if (!esLaCuentaDeAhora(user.uid)) return;
  // Antes de las firmas: «Eliminar cuenta» también se ofrece en «Antes de empezar» (a quien no llega a la edad mínima)
  // y necesita saber si pedir la contraseña o la ventana de Google.
  window.authProvider = user.providerData[0]?.providerId === "google.com" ? "google" : "password";
  // Las firmas que vea la app (el año declarado para el asistente de perfil; las fechas, para Ajustes).
  window.consentimientos = await asegurarConsentimientos(user, mod);
  // Protegido ante datos de una versión más nueva de la app (R12, logica/versiones.js): si una lectura encuentra
  // una `version` mayor que la que conoce esta copia, deja de guardar todo y avisa a la app (useVersionMayor, que
  // enseña «Actualiza FoodDraft»). En la consola queda qué clave fue, sin ningún dato de la cuenta.
  // Por dentro, la alarma de tamaño (R3-a, logica/tamano-datos.js): si data-v1 se acerca al tope de un documento, y
  // si ya no cabe, una línea en la consola y un aviso al registro de errores, también sin ningún dato de la cuenta (al
  // registro no va ni el tamaño). Va por dentro para ver lo que de verdad se lee y se escribe.
  const almacen = vigilarTamano(makeFirestoreStorage(user.uid), ({ clave, bytes, tope, leido, lleno }) => {
    console.warn(`Alarma de tamaño: ${clave} ${leido ? "ocupa" : "ocuparía, con el cambio que se va a guardar,"} ${Math.round(bytes / 1024)} KB de los ${tope / 1024} que caben en un documento (${Math.round((bytes / tope) * 100)} %). Qué hacer: documentacion/datos.md, «Tamaño de data-v1».`);
    window.registrarError(lleno ? "datos.tope" : "datos.grande");
  });
  window.storage = protegerVersiones(almacen, (info) => {
    console.warn(`Datos de una versión más nueva de la app en ${info.clave} (versión ${info.guardada}; esta copia conoce la ${info.conocida}): no se guarda nada hasta actualizar.`);
    window.dispatchEvent(new CustomEvent(EVENTO_VERSION_MAYOR, { detail: info }));
  });
  // Identificador de la cuenta para lo que se guarda solo en el dispositivo y no debe ver otra cuenta que
  // inicie sesión en el mismo móvil (lo del período de antes de subir a la cuenta: ui/cuerpo/periodo.jsx).
  window.cuentaId = user.uid;
  // La copia única de los datos antiguos del navegador, antes del motor: así la primera foto que vea el motor ya trae lo
  // copiado (migrateLocalDataIfNeeded). Para casi todas las cuentas no hace nada y no espera a la red.
  await migrateLocalDataIfNeeded(user.uid);
  // El motor de sincronización, después de window.storage (lo usa por dentro) y antes de montar la app: empieza ya a
  // escuchar sus claves (los datos principales, el sueño, los pasos y los favoritos), así que cuando la app las pide ya
  // suelen estar.
  await iniciarMotor(user.uid);
  watchForFirstProfileCompletion(user.uid);
  root.render(React.createElement(mod.default));
}

async function alCambiarLaSesion(user) {
  // Se ha entrado o salido: empieza otra sesión del buzón de avisos, y lo que quede en su fila de la anterior ya no
  // toca nada (sesionBuzon, sigueVigente). Lo mismo para la comprobación de las firmas (sesionArranque).
  sesionBuzon++;
  sesionArranque++;
  // El motor de sincronización era de la sesión que había: se cierra, y lo que llegue tarde ya no toca nada. Su cola se
  // queda en el aparato (para cuando la cuenta vuelva), salvo que el motor hubiera visto desaparecer los datos de la
  // cuenta: entonces que Firebase cierre la sesión por su cuenta es la confirmación de que se ha eliminado (§5.8).
  // (Al cerrar sesión desde la app, signOutUser ya lo ha cerrado borrando la cola.)
  cerrarMotor({ borrarCola: !!(window.motor && window.motor.estado().cuentaEliminada) });
  // La vigilancia de la bienvenida también era de esa sesión (watchForFirstProfileCompletion): se quita antes de que
  // Firestore rechace su documento por falta de sesión, y con ella la bienvenida, si estaba abierta.
  dejarDeVigilarAlta();
  cerrarBienvenida();
  // El cierre de sesión que hubiera en marcha ya ha terminado: la cuenta que entre (o la misma, otra vez) puede arrancar su
  // motor (`cerrandoSesion`, junto a iniciarMotor).
  cerrandoSesion = false;
  // Las firmas eran de la cuenta que había: la siguiente lee las suyas en «Antes de empezar».
  window.consentimientos = null;
  if (!user) {
    root.render(React.createElement(LoggedOutFlow));
    return;
  }
  // Sin verificar, ni window.storage ni ninguna lectura: solo la pantalla de verificación. Al verificar no salta
  // onAuthStateChanged (la sesión es la misma), así que la propia pantalla abre la app.
  if (necesitaVerificar(user)) {
    root.render(
      React.createElement(VerificarCorreoScreen, {
        user,
        onVerificado: (verificado) => {
          root.render(React.createElement(LoadingScreen));
          entrarEnLaApp(verificado);
        },
      })
    );
    return;
  }
  await entrarEnLaApp(user);
}

idiomaDelArranque.then(() => onAuthStateChanged(auth, alCambiarLaSesion));
