// ---------- Internacionalización (i18n) ----------
// Módulo de lógica pura (sin JSX): los idiomas de la interfaz, qué textos están ya cargados y la función que los busca. Nunca traduce datos
// del usuario (nombres de sus propios platos, notas, comentarios), solo los textos fijos de la interfaz, escritos a mano uno por uno. Es un
// diccionario propio y no una traducción en vivo para que la interfaz funcione sin conexión, como el resto de la app.
//
// Un archivo por idioma (logica/i18n-<idioma>.js), desde diciembre de 2026. Antes iban los cinco juntos aquí, y quien usaba uno esperaba a
// que se bajaran los cinco antes de ver nada. Ahora:
// - el español se carga siempre, con este módulo: es la reserva de lo que falte en otro idioma;
// - el idioma de la persona, antes de pintar nada con él: hay que esperar a `cargarIdioma`;
// - los demás, un rato después de abrirse la app (`cargarTodosLosIdiomas`), para poder cambiar de idioma sin conexión.
//
// `t` sigue siendo síncrona. Si se le pide un idioma que no ha llegado, sale en español, como una clave que falta: nunca rompe la pantalla.
// Quien espera es quien pinta: auth-bootstrap.jsx, ui/estado/datos.js, `useIdiomaCargado` y las dos páginas legales. No se espera aquí con un
// `await` suelto en el módulo, que habría sido más corto: en Safari, un módulo así que piden varios a la vez puede fallar al cargarse
// (WebKit, error 242740), y este lo piden todos.
//
// Los archivos se piden por su ruta y no por un nombre corto, al revés que en el resto de logica/: así las páginas legales, que tienen su
// propio importmap, y ESLint, que carga este módulo en Node y sin importmap, no necesitan saber que existen.
import es from "./i18n-es.js";

export const IDIOMAS_DISPONIBLES = [
  { key: "es", label: "Español" },
  { key: "en", label: "English" },
  { key: "ca", label: "Català" },
  { key: "gl", label: "Galego" },
  { key: "eu", label: "Euskara" },
];
export const DEFAULT_IDIOMA = "es";

const LOCALSTORAGE_KEY = "fooddraft:idioma";

// Detecta el idioma del navegador entre los disponibles (compara solo los 2 primeros caracteres:
// "en-US" o "en-GB" cuentan igual que "en"). Si no hay ninguno disponible que coincida, cae a
// español — nunca a un idioma a medio traducir por sorpresa.
export function detectarIdiomaNavegador() {
  if (typeof navigator === "undefined" || !navigator.language) return DEFAULT_IDIOMA;
  const base = navigator.language.slice(0, 2).toLowerCase();
  return IDIOMAS_DISPONIBLES.some((i) => i.key === base) ? base : DEFAULT_IDIOMA;
}

// Idioma elegido (o recordado de la última vez) para las pantallas de antes de abrir la app
// (bienvenida, login, carga, verificar el correo, «Antes de empezar»), que no tienen acceso todavía al
// perfil guardado en Firestore. Una vez dentro de la app con sesión iniciada, perfil.idioma manda de
// verdad, y app.jsx lo copia aquí cada vez que lo lee: así lo que se recuerda tras cerrar sesión es el
// idioma del perfil.
export function leerIdiomaGuardado() {
  try {
    const guardado = localStorage.getItem(LOCALSTORAGE_KEY);
    if (guardado && IDIOMAS_DISPONIBLES.some((i) => i.key === guardado)) return guardado;
  } catch (e) {
    // localStorage puede fallar (navegación privada muy restrictiva) — no pasa nada, se detecta del navegador.
  }
  return detectarIdiomaNavegador();
}

export function guardarIdiomaLocal(idioma) {
  try {
    localStorage.setItem(LOCALSTORAGE_KEY, idioma);
  } catch (e) {
    // Sin localStorage, el idioma elegido no sobrevive a un cierre de sesión — no es grave.
  }
}

const TEXTOS = { es };

// Cada uno con su ruta escrita entera: ci/comprobaciones-fijas.mjs las lee para comprobar que los archivos existen.
const PEDIR = {
  en: () => import("./i18n-en.js"),
  ca: () => import("./i18n-ca.js"),
  gl: () => import("./i18n-gl.js"),
  eu: () => import("./i18n-eu.js"),
};
const pidiendo = {};

// ¿Se puede pintar ya con este idioma? Uno que no existe cuenta como listo: `t` lo saca en español, y no hay nada que esperar.
export function idiomaListo(idioma) {
  return !!TEXTOS[idioma] || !PEDIR[idioma];
}

// Trae los textos de un idioma, si faltan. Devuelve una promesa que nunca falla: `true` cuando se puede usar, `false` si no ha llegado (sin
// conexión y sin copia en el aparato); entonces se puede volver a pedir. Pedirlo dos veces a la vez es pedirlo una.
export function cargarIdioma(idioma) {
  if (idiomaListo(idioma)) return Promise.resolve(true);
  if (!pidiendo[idioma]) {
    pidiendo[idioma] = PEDIR[idioma]().then(
      (modulo) => {
        TEXTOS[idioma] = modulo.default;
        return true;
      },
      () => {
        delete pidiendo[idioma];
        delete plazos[idioma]; // no ha contestado tarde, ha fallado: la próxima vez, el plazo entero
        return false;
      }
    );
  }
  return pidiendo[idioma];
}

// Lo mismo, para lo que no puede esperar siempre (la primera pantalla): si el archivo no contesta en `tope` ms, sigue con `false`, en español, y
// el archivo se sigue esperando por detrás. Es holgado a propósito: con mala cobertura llega en un par de segundos. El plazo es de cada idioma y
// no de cada llamada: hasta abrir la app se espera en tres sitios seguidos, y si el archivo no contesta no se paga tres veces.
const TOPE_IDIOMA = 6000;
const plazos = {};
export function cargarIdiomaConTope(idioma, tope = TOPE_IDIOMA) {
  if (idiomaListo(idioma)) return Promise.resolve(true);
  if (!plazos[idioma]) plazos[idioma] = new Promise((seguir) => { setTimeout(() => seguir(false), tope); });
  return Promise.race([cargarIdioma(idioma), plazos[idioma]]);
}

export function cargarTodosLosIdiomas() {
  return Promise.all(IDIOMAS_DISPONIBLES.map(({ key }) => cargarIdioma(key)));
}

// Busca una clave en el idioma pedido; si falta ahí, cae a español; si tampoco existe en español,
// devuelve la propia clave (para notar enseguida un texto sin registrar en vez de romper la
// pantalla o dejar un hueco en blanco). `vars` sustituye marcadores {nombre} dentro del texto,
// para frases con datos variables (p.ej. un código de error).
export function t(idioma, clave, vars) {
  const dict = TEXTOS[idioma] || TEXTOS[DEFAULT_IDIOMA];
  let texto = dict[clave] ?? TEXTOS[DEFAULT_IDIOMA][clave] ?? clave;
  if (vars) {
    Object.keys(vars).forEach((k) => {
      texto = texto.replace(`{${k}}`, vars[k]);
    });
  }
  return texto;
}

// El mismo texto sin sus guiones opcionales (`\u00AD`): los llevan los nombres largos de algunos iconos («Combina-ciones»), para partirse por donde toca.
// Fuera de ahí sobran: quien lo lee en voz alta los diría, y quien busca «combinaciones» no lo encontraría.
export const tSinCortes = (idioma, clave) => t(idioma, clave).replace(/\u00AD/g, "");

// ¿Tiene `clave` texto propio en `idioma`? (sin caer a español como hace `t`). Lo usan las pruebas de
// validacion/ para comprobar que todo texto nuevo llega a los cinco diccionarios a la vez: en pantalla
// una clave que falta en euskera no se nota (sale en español), así que solo una prueba la detecta.
export function tieneTraduccion(idioma, clave) {
  const dict = TEXTOS[idioma];
  return !!dict && Object.prototype.hasOwnProperty.call(dict, clave);
}

// Todas las claves de un idioma, para que las pruebas puedan recorrer las de un prefijo concreto
// (p. ej. todas las «entreno.») y comprobarlas en los otros cuatro diccionarios.
export function clavesDeIdioma(idioma) {
  return Object.keys(TEXTOS[idioma] || {});
}
