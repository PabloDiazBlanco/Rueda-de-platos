// ---------- Registro de errores: qué se cuenta de un fallo de la app, y qué no ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Auditoría de datos de noviembre de 2026, R18 (punto 19 del
// plan de trabajo; el otro lado, functions/registrarError.js, y qué hacer con cada aviso, documentacion/backend.md,
// «Registro de errores y alertas»).
//
// El problema: cuando a alguien le falla la app, solo lo sabe la consola de su navegador. Este módulo prepara un aviso
// pequeño (qué estaba haciendo la app, qué tipo de fallo, en qué archivo) para que llegue a quien la mantiene.
//
// **La regla que manda sobre todo lo demás: la app nunca manda un texto que venga de fuera del código.** Cada campo sale
// de una lista cerrada de este archivo, de un número con límites o de una forma fija. En el mensaje de un error puede ir
// un peso, el nombre de un plato o una ruta con el identificador de la cuenta, así que el mensaje no se manda nunca, ni
// entero ni a trozos; solo se mira para **quitarlo** de la pila (`lugarDeLaPila`, abajo). Un caso de validacion/ (el del
// centinela) pasa por todos los códigos errores con un texto marcado en todas partes y comprueba que no sale.
//
// No importa nada, a propósito: se carga en el arranque, lo primero de todo (auth-bootstrap.jsx), y lo que necesitaría trae
// detrás medio motor de sincronización, que se pide después; y ESLint lo carga en Node (ci/eslint.config.mjs) para saber qué
// códigos existen, donde no hay importmap. Las dos cosas que repite de otros módulos (qué es un fallo de conexión, los
// motivos del motor) las compara con las de verdad un caso de validacion/. El envío y las operaciones se le pasan.

// ---------- Las causas ----------

// Los códigos de error de Firestore y de las Cloud Functions (los de gRPC), sin su `firestore/` o `functions/` delante.
const CAUSAS_DE_SERVIDOR = [
  "cancelled", "unknown", "invalid-argument", "deadline-exceeded", "not-found", "already-exists", "permission-denied",
  "resource-exhausted", "failed-precondition", "aborted", "out-of-range", "unimplemented", "internal", "unavailable",
  "data-loss", "unauthenticated",
];

// Los de Authentication, las notificaciones y App Check que dicen algo útil a quien arregla. Los del día a día de quien
// entra (una contraseña mal escrita) están también porque hay que reconocerlos para callarlos (`PREVISTAS_AL_ENTRAR`).
const CAUSAS_DE_FIREBASE = [
  "auth/account-exists-with-different-credential", "auth/app-deleted", "auth/app-not-authorized",
  "auth/argument-error", "auth/cancelled-popup-request", "auth/credential-already-in-use", "auth/email-already-in-use",
  "auth/expired-action-code", "auth/firebase-app-check-token-is-invalid", "auth/internal-error", "auth/invalid-action-code",
  "auth/invalid-api-key", "auth/invalid-continue-uri", "auth/invalid-credential", "auth/invalid-email",
  "auth/invalid-login-credentials", "auth/invalid-user-token", "auth/missing-continue-uri", "auth/missing-email",
  "auth/missing-password", "auth/network-request-failed", "auth/no-auth-event", "auth/null-user", "auth/operation-not-allowed",
  "auth/operation-not-supported-in-this-environment", "auth/password-does-not-meet-requirements", "auth/popup-blocked",
  "auth/popup-closed-by-user", "auth/provider-already-linked", "auth/quota-exceeded", "auth/requires-recent-login",
  "auth/timeout", "auth/too-many-requests", "auth/unauthorized-continue-uri", "auth/unauthorized-domain", "auth/user-cancelled",
  "auth/user-disabled", "auth/user-mismatch", "auth/user-not-found", "auth/user-token-expired", "auth/weak-password",
  "auth/web-storage-unsupported", "auth/wrong-password",
  "messaging/failed-service-worker-registration", "messaging/indexed-db-unsupported", "messaging/invalid-sw-registration",
  "messaging/invalid-vapid-key", "messaging/permission-blocked", "messaging/permission-default",
  "messaging/token-subscribe-failed", "messaging/token-subscribe-no-token", "messaging/token-unsubscribe-failed",
  "messaging/token-update-failed", "messaging/token-update-no-token", "messaging/unsupported-browser",
  "appCheck/already-initialized", "appCheck/fetch-network-error", "appCheck/fetch-parse-error",
  "appCheck/fetch-status-error", "appCheck/initial-throttle", "appCheck/recaptcha-error", "appCheck/storage-get",
  "appCheck/storage-open", "appCheck/storage-set", "appCheck/throttled", "appCheck/use-before-activation",
];

// Los nombres de los errores de JavaScript y del navegador (`e.name`).
const NOMBRES_DE_ERROR = [
  "Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "URIError", "EvalError", "AggregateError",
  "InternalError", // el «demasiada recursión» de Firefox
  "FirebaseError",
  "AbortError", "ConstraintError", "DataCloneError", "DataError", "EncodingError", "HierarchyRequestError",
  "InvalidAccessError", "InvalidCharacterError", "InvalidStateError", "NetworkError", "NotAllowedError", "NotFoundError",
  "NotReadableError", "NotSupportedError", "OperationError", "QuotaExceededError", "ReadOnlyError", "SecurityError",
  "TimeoutError", "TransactionInactiveError", "UnknownError", "VersionError",
];

// Por qué el motor aparta un cambio (`MOTIVOS`, logica/sincro-operaciones.js): llega como un texto en vez de un error, o en el
// `motivo` del error (`directa`).
const MOTIVOS_DEL_MOTOR = ["desconocida", "lanza", "rechazada", "vieja", "malFormada"];

// Un código de Firebase, un nombre de error o un motivo que no están arriba salen como «otra»: se sabe que ha fallado algo,
// sin arriesgarse a mandar lo que ponga ahí.
export const CAUSA_DESCONOCIDA = "otra";
export const CAUSAS = Object.freeze([
  ...CAUSAS_DE_SERVIDOR, ...CAUSAS_DE_FIREBASE, ...NOMBRES_DE_ERROR, ...MOTIVOS_DEL_MOTOR, CAUSA_DESCONOCIDA,
]);

const DE_FIREBASE = new Set([...CAUSAS_DE_SERVIDOR, ...CAUSAS_DE_FIREBASE]);
const DE_NOMBRE = new Set(NOMBRES_DE_ERROR);
const DE_MOTIVO = new Set(MOTIVOS_DEL_MOTOR);

// ---------- Los códigos ----------

// Lo normal al entrar: lo que hace una persona, no un fallo de la app. `user-token-expired` es una contraseña cambiada (o una
// cuenta eliminada) desde otro aparato con esta pantalla abierta.
const PREVISTAS_AL_ENTRAR = [
  "auth/invalid-email", "auth/missing-email", "auth/user-not-found", "auth/wrong-password", "auth/missing-password",
  "auth/invalid-credential", "auth/invalid-login-credentials", "auth/email-already-in-use", "auth/weak-password",
  "auth/password-does-not-meet-requirements", "auth/popup-closed-by-user", "auth/popup-blocked", "auth/user-cancelled",
  "auth/cancelled-popup-request", "auth/too-many-requests", "auth/user-token-expired", "auth/user-disabled",
];

// Lo que una función contesta cuando va bien pero no puede hacer lo que se le pide: sin sesión, sin premium, sin cuota, una
// foto borrosa. Con el mismo código que `permission-denied` en el motor, que allí es de lo más grave: por eso la lista es
// de cada código y no una para todos.
const RESPUESTAS_PREVISTAS = [
  "unauthenticated", "permission-denied", "resource-exhausted", "invalid-argument", "failed-precondition", "unavailable", "out-of-range",
];

// Qué se cuenta, y cuándo no. Un código nuevo se añade aquí y nada más: la función del servidor solo comprueba la forma
// (dos nombres separados por un punto, sin cifras ni tildes, de 27 letras como mucho; su prueba lee esta lista), y ESLint
// marca un `registrarError("…")` que no esté. Qué mirar en cada uno, en la tabla de documentacion/backend.md.
// - `sinRed`: no se manda si es por falta de conexión (`esSinConexion`): no hay nada que arreglar;
// - `sinRedDelAparato`: no se manda si el aparato dice que no tiene red. Es más estrecho a propósito: son llamadas a
//   funciones, y ahí un `unavailable` puede ser del servidor. Un corte que el aparato no nota llega como `internal`, igual
//   que una función rota, y se manda;
// - `previstas`: las causas con las que no se manda;
// - `conLugar`: solo se manda si se sabe en qué archivo de la app ha sido (si no, es de una extensión o de otro script);
// - `conLugarOFirebase`: igual, o si la causa es de Firebase.
export const CODIGOS = Object.freeze({
  "app.excepcion": { conLugar: true },
  "app.promesa": { conLugarOFirebase: true, sinRed: true },
  "app.cargar": { sinRed: true },
  "cuenta.entrar": { previstas: PREVISTAS_AL_ENTRAR, sinRed: true },
  "cuenta.leerFirmas": { sinRed: true },
  "cuenta.firmar": { sinRed: true },
  // `failed-precondition`: la sesión no es reciente y la app vuelve a pedir la contraseña.
  "cuenta.eliminar": { previstas: ["failed-precondition"], sinRedDelAparato: true },
  "avisos.token": { previstas: ["messaging/permission-blocked", "messaging/permission-default"], sinRed: true },
  "pago.abrir": { previstas: RESPUESTAS_PREVISTAS, sinRedDelAparato: true },
  "pago.portal": { previstas: RESPUESTAS_PREVISTAS, sinRedDelAparato: true },
  "ia.foto": { previstas: RESPUESTAS_PREVISTAS, sinRedDelAparato: true },
  "ia.recetas": { previstas: RESPUESTAS_PREVISTAS, sinRedDelAparato: true },
  "datos.cargar": { sinRed: true },
  "datos.mudarComidas": { sinRed: true },
  // `SecurityError`: el navegador no deja usar `localStorage`; no hay nada que copiar ni que arreglar.
  "datos.copiarAntiguos": { previstas: ["SecurityError"], sinRed: true },
  "datos.grande": {},
  "datos.tope": {},
  "motor.arrancar": { sinRed: true },
  "motor.apartado": {},
  "motor.directa": { sinRed: true },
  "motor.documentoPerdido": {},
  "motor.suscriptor": {},
  "motor.ilegible": { sinRed: true },
  "motor.parado": {},
  "motor.colaLocal": {},
  "motor.enviar": { sinRed: true },
  "motor.escuchar": { sinRed: true },
  "motor.operacion": {},
  "entreno.terminar": {},
  "registro.codigoDesconocido": {},
  "prueba.manual": {},
});
export const CODIGO_DESCONOCIDO = "registro.codigoDesconocido";
const esCodigo = (codigo) => typeof codigo === "string" && Object.prototype.hasOwnProperty.call(CODIGOS, codigo);

// ---------- El período no sale en ningún aviso ----------
// La política de privacidad lo promete, y un fallo en su pantalla, o en la línea de otro archivo que solo se ejecuta si se
// usa, contaría que ahí se lleva.

// Las operaciones del motor de las que no se cuenta **nada**, ni sin decir su nombre: todas las demás lo llevan, y un aviso del
// motor sin él señalaría justo a estas. El precio, aceptado: si guardar el período fallara a todo el mundo, esta alarma no
// lo diría; lo tienen que notar las pruebas. Son las de `OPERACIONES_PERIODO` (logica/periodo.js), repetidas a mano porque
// este archivo no importa nada; un caso de validacion/ compara las dos listas.
export const OPERACIONES_SIN_AVISO = Object.freeze([
  "ponerDiaPeriodo", "quitarDiaPeriodo", "activarPeriodo", "importarPeriodo", "borrarPeriodo",
]);

// De estos no se manda el lugar, ni se busca otro más abajo en la pila (diría lo mismo dando un rodeo). Como
// `app.excepcion` exige lugar, un error suelto de aquí no llega nunca: es lo que se quiere.
export const ARCHIVOS_SIN_LUGAR = Object.freeze(["logica/periodo.js", "ui/cuerpo/periodo.jsx", "ui/ajustes/permiso-periodo.jsx"]);
// De estos, y de todo ui/cuerpo/, solo el archivo, sin la línea: usan el período para una parte de lo que hacen, y así se
// sabe que ha fallado un informe pero no cuál. Una lista de líneas se quedaría vieja al primer cambio; para que no se
// quede vieja esta, un caso de validacion/ busca quién usa los datos del período y falla si falta alguno.
export const ARCHIVOS_SIN_LINEA = Object.freeze([
  "logica/cuerpo-series.js", "logica/informes.js", "logica/exportacion.js", "logica/consentimientos.js",
  "ui/ajustes/exportar.js", "ui/estado/cuerpo.js",
]);
const CARPETA_SIN_LINEA = "ui/cuerpo/";

function lugarSinPeriodo(archivo, linea, columna) {
  if (ARCHIVOS_SIN_LUGAR.includes(archivo)) return "";
  if (ARCHIVOS_SIN_LINEA.includes(archivo) || archivo.startsWith(CARPETA_SIN_LINEA)) return archivo;
  // Más de seis cifras no caben en la forma que acepta el servidor, y ningún archivo de la app llega: sobra la línea.
  return /^\d{1,6}$/.test(linea) && /^\d{1,6}$/.test(columna) ? `${archivo}:${linea}:${columna}` : archivo;
}

// ---------- El lugar: de qué archivo de la app es el error ----------

// Hasta diciembre de 2026 su nombre salía en la pila suelto, sin la dirección delante: Babel lo metía dentro de la página y
// el nombre se lo ponía él, con una línea `//# sourceURL`. Ahora lo trae cargador-ui.js y sale con su dirección entera, como
// los demás. Se entienden las dos formas porque un aparato puede tener todavía una copia de antes.
export const ARCHIVO_DE_ARRANQUE = "auth-bootstrap.jsx";

// React, Firebase y los iconos: copias de las oficiales (documentacion/arquitectura.md, «Las librerías»).
const CARPETA_DE_LIBRERIAS = "librerias/";

// La pila de Chrome y Edge («    at funcion (dirección:línea:columna)») empieza con el nombre y el mensaje del error; la
// de Firefox y Safari («funcion@dirección:línea:columna»), no. El mensaje puede llevar cualquier cosa, también varias
// líneas con la forma de una pila: si no se quita, «la primera ruta» puede ser una inventada, y su línea y su columna,
// dos números de quien usa la app. Devuelve las líneas de la pila de verdad, o null si no se sabe dónde empieza (a un error
// le han cambiado el mensaje después de crearlo): entonces es mejor quedarse sin lugar.
function lineasDeLaPila(pila, mensaje) {
  const deChrome = (texto) => texto.split("\n").filter((l) => /^\s+at /.test(l));
  if (mensaje) {
    const i = pila.indexOf(mensaje);
    if (i >= 0 && /^(?:[^\n]*: )?$/.test(pila.slice(0, i))) {
      const resto = pila.slice(i + mensaje.length);
      if (resto === "" || resto.startsWith("\n")) return deChrome(resto);
    }
  } else if (/^[^\n@]*\n\s+at /.test(pila)) {
    return deChrome(pila.slice(pila.indexOf("\n")));
  }
  // En Firefox y Safari, todas las líneas son «funcion@…». Si alguna no lo es, el mensaje sigue ahí dentro.
  const lineas = pila.split("\n").filter((l) => l !== "");
  return lineas.every((l) => /^[^@:]*@/.test(l)) ? lineas : null;
}

// La dirección, la línea y la columna de una línea de la pila. `direccion: ""` es una línea de Safari sin archivo.
function partesDeLinea(texto) {
  const sitio = /^\s+at /.test(texto) ? (/(?:\(|\s)([^\s()]+:\d+:\d+)\)?$/.exec(texto) || [null, "?"])[1] : texto.slice(texto.indexOf("@") + 1);
  const m = /^(.*):(\d+):(\d+)$/.exec(sitio);
  return m ? { direccion: m[1], linea: m[2], columna: m[3] } : { direccion: sitio, linea: "", columna: "" };
}

// El primer archivo de la app que sale en la pila, como `ui/menu/generando.jsx:443:13`, o "" si no se sabe o no se debe
// decir (el período, arriba).
// - `base`: la dirección de la carpeta de la app, acabada en «/». Lo que no cuelga de ahí (una extensión del navegador, código
//   de Google) se salta, y lo de librerias/ también: están en nuestra web, pero el fallo que interesa es el de quien las llamó;
// - `archivos`: los de la app. El primero que cuelga de `base` tiene que ser uno de ellos; así, ni un texto con la forma de
//   una dirección nuestra puede acabar en el aviso.
// **Safari no hace caso de `sourceURL`** (visto con las pilas de verdad que están en validacion/pilas-reales.js): las
// líneas de ui/ y de auth-bootstrap.jsx salen sin archivo («funcion@»; las de un auth-bootstrap.jsx de antes, con el de la
// página). Ahí solo se sabe el lugar de lo de logica/. Al llegar a una línea sin archivo se deja de buscar: puede ser de cualquier pantalla, también de
// la del período, y lo que haya debajo no es donde ha fallado.
export function lugarDeLaPila(error, { base, archivos }) {
  if (!error || typeof error !== "object" || typeof error.stack !== "string" || !base) return "";
  const lineas = lineasDeLaPila(error.stack, typeof error.message === "string" ? error.message : "");
  if (!lineas) return "";
  const deLaApp = new Set(archivos);
  for (const texto of lineas) {
    const { direccion, linea, columna } = partesDeLinea(texto);
    if (direccion === "") return "";
    const suelto = direccion === ARCHIVO_DE_ARRANQUE;
    if (!suelto && !direccion.startsWith(base)) continue;
    const archivo = suelto ? direccion : direccion.slice(base.length).replace(/[?#].*$/, "");
    if (archivo.startsWith(CARPETA_DE_LIBRERIAS)) continue;
    return suelto || deLaApp.has(archivo) ? lugarSinPeriodo(archivo, linea, columna) : "";
  }
  return "";
}

// ---------- La causa ----------

const codigoDe = (error) =>
  error && typeof error === "object" && typeof error.code === "string" ? error.code.replace(/^(?:firestore|functions)\//, "") : "";

// `undefined` si no hay error ninguno (la alarma de tamaño): entonces el aviso va sin causa.
export function causaDe(error) {
  if (error === undefined || error === null) return undefined;
  if (typeof error === "string") return DE_MOTIVO.has(error) ? error : CAUSA_DESCONOCIDA;
  if (DE_MOTIVO.has(error.motivo)) return error.motivo;
  const codigo = codigoDe(error);
  if (DE_FIREBASE.has(codigo)) return codigo;
  return typeof error.name === "string" && DE_NOMBRE.has(error.name) ? error.name : CAUSA_DESCONOCIDA;
}

// ---------- ¿Es solo que no hay conexión? ----------

const DE_RED = new Set(["auth/network-request-failed", "auth/timeout", "appCheck/fetch-network-error"]);

// Una sola función para todos los códigos: el aparato dice que no tiene red, es un corte de los que la app ya reconoce para
// reintentar la carga (`esFalloDeConexion`, logica/sincro-cola.js: el `unavailable` de Firestore, salvo en un error que ya
// dice que es otra cosa), o es uno de los códigos de red de Authentication y App Check.
export function esSinConexion(error, enLinea = true) {
  if (enLinea === false) return true;
  if (!error || typeof error !== "object" || error.ilegible || error.versionMayor || error.cuentaEliminada) return false;
  const codigo = codigoDe(error);
  return error.sinConexion === true || codigo === "unavailable" || DE_RED.has(codigo);
}

// ---------- De qué publicación y de qué navegador ----------

// GitHub Pages sirve todos los archivos con la hora de su publicación, y el navegador la da en `document.lastModified`, en
// hora local y con esta forma en todos: «12/23/2026 10:59:53». En UTC y con segundos, `ci/que-habia-publicado.mjs` dice
// qué commit era. "" si no tiene esa forma.
export function publicacionDe(ultimaModificacion) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(ultimaModificacion));
  if (!m) return "";
  const [mes, dia, anio, h, min, s] = m.slice(1).map(Number);
  const fecha = new Date(anio, mes - 1, dia, h, min, s);
  return Number.isNaN(fecha.getTime()) ? "" : fecha.toISOString().replace(/\.\d{3}Z$/, "Z");
}

// El navegador (de una lista de seis) y su versión mayor, nunca el `User-Agent` entero, que casi identifica un aparato. El
// orden importa: Edge, Samsung y Opera dicen también «Chrome», y Chrome dice también «Safari».
const NAVEGADORES = [
  ["edge", /\bEdg(?:A|iOS)?\/(\d+)/],
  ["samsung", /\bSamsungBrowser\/(\d+)/],
  ["otro", /\b(?:OPR|OPT|OPiOS|YaBrowser|Vivaldi|DuckDuckGo|Ddg|UCBrowser|FBAN|FBAV|Instagram|GSA)\//],
  ["firefox", /\b(?:Firefox|FxiOS)\/(\d+)/],
  ["chrome", /(?:Chrome|CriOS)\/(\d+)/],
  ["safari", /\bVersion\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari\//],
  // La app instalada en un iPhone no dice «Version» ni «Safari»: se sabe que es Safari, pero no cuál.
  ["safari", /\((?:iPhone|iPad|iPod)[^)]*\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\)(?: Mobile\/\w+)?$/],
];
export function navegadorDe(agente) {
  const texto = String(agente || "");
  for (const [nombre, forma] of NAVEGADORES) {
    const m = forma.exec(texto);
    if (m) return m[1] && m[1].length <= 3 ? `${nombre} ${Number(m[1])}` : nombre;
  }
  return "otro";
}

// `puntosTactiles` (navigator.maxTouchPoints): un iPad dice que es un Mac, pero un Mac no tiene pantalla táctil.
export function sistemaDe(agente, puntosTactiles = 0) {
  const texto = String(agente || "");
  if (/Android/.test(texto)) return "android";
  if (/iPhone|iPad|iPod/.test(texto)) return "ios";
  if (/Windows/.test(texto)) return "windows";
  if (/Macintosh|Mac OS X/.test(texto)) return puntosTactiles > 1 ? "ios" : "mac";
  if (/Linux|X11|CrOS/.test(texto)) return "linux";
  return "otro";
}

// ---------- El aviso ----------

// Lo que se mandaría de un fallo, o null si no hay que mandarlo. `entorno`: `{ base, archivos, enLinea, esOperacion,
// aparato }`, con `aparato` = `{ publicacion, navegador, sistema, instalada }`.
export function prepararAviso(codigo, error, { operacion } = {}, entorno = {}) {
  const { base = "", archivos = [], enLinea = true, esOperacion = () => false, aparato = {} } = entorno;
  if (OPERACIONES_SIN_AVISO.includes(operacion)) return null;
  const conocido = esCodigo(codigo);
  const suCodigo = conocido ? codigo : CODIGO_DESCONOCIDO; // sin decir cuál era: podría ser cualquier texto
  const reglas = CODIGOS[suCodigo];
  // «Actualiza FoodDraft», «esta cuenta se ha eliminado» y las escrituras en pausa son lo previsto con una copia vieja, con
  // una cuenta borrada desde otro aparato y mientras se elimina esta: su pantalla ya lo dice. Y `cerrado`, lo que la app aún
  // pedía al cerrar la sesión.
  if (error && typeof error === "object" && (error.versionMayor || error.cuentaEliminada || error.pausa || error.cerrado)) return null;
  if (reglas.sinRed && esSinConexion(error, enLinea)) return null;
  if (reglas.sinRedDelAparato && enLinea === false) return null;
  const causa = causaDe(error);
  if (reglas.previstas && reglas.previstas.includes(causa)) return null;
  // Lo que falla al cargar la app no está en la pila (es del cargador): el cargador dice en `archivo` cuál era.
  const alCargar = suCodigo === "app.cargar" && error && typeof error === "object" && new Set(archivos).has(error.archivo);
  const lugar = alCargar ? lugarSinPeriodo(error.archivo, "", "") : lugarDeLaPila(error, { base, archivos });
  if (reglas.conLugar && !lugar) return null;
  if (reglas.conLugarOFirebase && !lugar && !DE_FIREBASE.has(causa)) return null;

  const aviso = { codigo: suCodigo };
  if (causa) aviso.causa = causa;
  // Solo el nombre de la operación, y solo si es una de las del motor. Nunca sus `args`, que son los datos.
  if (suCodigo.startsWith("motor.") && typeof operacion === "string" && esOperacion(operacion)) aviso.operacion = operacion;
  if (lugar) aviso.lugar = lugar;
  if (aparato.publicacion) aviso.publicacion = aparato.publicacion;
  if (aparato.navegador) aviso.navegador = aparato.navegador;
  if (aparato.sistema) aviso.sistema = aparato.sistema;
  if (typeof aparato.instalada === "boolean") aviso.instalada = aparato.instalada;
  return aviso;
}

// ---------- El registro de una visita ----------

// Un error en bucle es una línea, no mil: cada código con su lugar y su operación, una vez, y esto en total por visita.
export const AVISOS_POR_VISITA = 10;

// Devuelve `{ registrar, alVolverLaRed }`.
// `registrar(codigo, error, { operacion })` **no devuelve nada y no lanza nunca**: va al lado de lo que ya hace la app con
// cada fallo (un aviso en la consola, un mensaje en pantalla), y quien lo llama no tiene que esperarlo ni protegerse de él.
// - `entorno()`: lo de `prepararAviso`, leído en cada fallo (la lista de archivos crece al cargarse la app, y la red va y
//   viene);
// - `enviar(aviso)`: por la red. Si falla, se abandona: ni se reintenta ni se apunta (sería un fallo por cada fallo);
// - `local`: en localhost y con los emuladores no se envía nada; `ensenar(aviso)` lo pone en la consola. **Se mira antes
//   que nada**: las pruebas automáticas leen ahí lo que saldría, y también son un navegador automático;
// - `automatico`: un navegador manejado por un programa (la comprobación de la web publicada, un robot) no manda nada.
// Sin conexión, los avisos esperan en memoria (los 10 como mucho) a `alVolverLaRed`. No se guardan en el aparato: lo grave
// (un cambio apartado, el tamaño) vuelve a fallar en la visita siguiente.
export function crearRegistroErrores({ entorno, enviar, ensenar = () => {}, local = false, automatico = false }) {
  const errores = new WeakSet(); // un mismo error que pasa por dos sitios cuenta una vez, en el primero
  const mandados = new Set();
  const esperando = [];

  const mandar = (aviso) => {
    try {
      Promise.resolve(enviar(aviso)).catch(() => {});
    } catch (e) {
      // abandonado
    }
  };

  function registrar(codigo, error, opciones) {
    try {
      if (error && typeof error === "object") {
        if (errores.has(error)) return;
        errores.add(error);
      }
      const ent = entorno();
      const aviso = prepararAviso(codigo, error, opciones || {}, ent);
      if (!aviso) return;
      const cual = [aviso.codigo, aviso.lugar || "", aviso.operacion || ""].join("|");
      if (mandados.has(cual) || mandados.size >= AVISOS_POR_VISITA) return;
      mandados.add(cual);
      if (local) ensenar(aviso);
      else if (automatico) return;
      else if (ent.enLinea === false) esperando.push(aviso);
      else mandar(aviso);
    } catch (e) {
      // Contar un fallo no puede ser otro fallo.
    }
  }

  return {
    registrar,
    alVolverLaRed() {
      esperando.splice(0).forEach(mandar);
    },
  };
}
