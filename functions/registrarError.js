// ---------- Registro de errores: lo que le falla a la app, a los registros de Google Cloud ----------
// Cuando a alguien le falla la app, hasta ahora solo lo sabía la consola de su navegador. La app manda aquí un aviso
// pequeño (un código fijo, el tipo de fallo, en qué archivo y línea, qué publicación era y qué navegador) y esta función
// lo escribe como **una línea** en Cloud Logging, que la borra sola a los 30 días. Una alerta de Google Cloud lee esas
// líneas (por su `tipo`, su mensaje y esta función) y manda un correo (documentacion/backend.md, «Registro de errores y alertas»).
//
// Por qué los registros y no una colección de Firestore: ya se borran solos, las alertas leen justo de ahí, se pueden
// buscar y agrupar, y no hay ni reglas ni borrados que mantener.
//
// **Lo que nunca se escribe**: quién es (`request.auth`), las cabeceras (la IP, el navegador entero), el mensaje del
// error ni nada tal cual se recibe. La app ya no lo manda; aquí se vuelve a mirar porque a esta función también la puede
// llamar una copia vieja, un fallo de la app o alguien a mano, y una línea escrita no se puede corregir. Por eso la línea
// se arma campo a campo con lo que tiene la forma esperada, y lo demás se tira **sin decir qué era**.
//
// **Se comprueba la forma, no la lista de códigos**: así, añadir un código (o una causa, o una operación) en la app no
// obliga a desplegar esta función. La forma es estricta a propósito: palabras del código, sin espacios, tildes ni cifras
// donde no toca, para que un texto escrito por una persona, un peso o un uid no quepan. No es infalible (una sola palabra
// en minúsculas, «lentejas», tiene la forma de una causa): la lista cerrada está en la app, y esto es la segunda barrera.
//
// **Sin sesión**: fallar al entrar es de lo que más interesa saber. Quien llama tiene que ser la app (App Check), y con
// eso y el límite por hora basta. No se mira `request.auth`: la app no manda su sesión, y si la mandara, se ignora.
const { onCall, HttpsError } = require("firebase-functions/https");
const logger = require("firebase-functions/logger");

// Cuántas líneas se escriben como mucho en una hora. Es un freno de gasto y de ruido (alguien que insista a propósito no
// llena los registros), no una cuenta exacta: vive en la memoria de la función y se pierde si se apaga. Con una sola
// instancia (`maxInstances: 1`) no hay otra que lleve su propia cuenta.
const LINEAS_POR_HORA = 200;
const HORA_MS = 60 * 60 * 1000;

// Ningún campo pasa de aquí; se mira antes que la forma, para no pasar por los patrones un texto enorme.
const LARGO_MAXIMO = 100;

// `motor`, `ponerPesada`: palabras pegadas con mayúscula, como los nombres del código. Una de ellas puede ser de una sola
// letra (`pasarComidasAMeses`), pero no hay tres mayúsculas seguidas ni nombres de 28 letras o más: un uid son 28 letras
// y cifras al azar, así que ninguno cabe entero. La operación más larga de hoy tiene 25; una prueba pasa por aquí las de
// verdad (`logica/sincro-registro.js`), para que una nueva que no quepa se vea antes de llegar a producción.
const NOMBRE = "(?![A-Za-z]{28})[a-z]+(?:[A-Z][a-z]+|[A-Z](?=[A-Z][a-z]))*";
// `permission-denied`: como los códigos de error de Firebase.
const CON_GUIONES = "[a-z]+(?:-[a-z]+)*";

const patron = (...formas) => {
  const formaEntera = new RegExp(`^(?:${formas.join("|")})$`);
  return (valor) => typeof valor === "string" && valor.length <= LARGO_MAXIMO && formaEntera.test(valor);
};

// Los campos que se aceptan, con la forma de cada uno. Uno que no esté aquí se tira. `codigo` es el único obligatorio.
const tieneFormaDeLugar = patron("(?:(?:ui|logica)/(?:[a-z0-9-]+/)*)?[a-z0-9-]+\\.jsx?(?::\\d{1,6}(?::\\d{1,6})?)?");
const CAMPOS = {
  // `motor.apartado`
  codigo: patron(`${NOMBRE}\\.${NOMBRE}`),
  // Un código de Firebase, con su servicio delante o sin él (`permission-denied`, `auth/network-request-failed`,
  // `appCheck/recaptcha-error`), un motivo del motor (`vieja`, `malFormada`) o el nombre de un error de JavaScript
  // (`TypeError`, `URIError`, `DOMException`), que siempre acaba así.
  causa: patron(
    `(?:(?:${NOMBRE}|${CON_GUIONES})/)?${CON_GUIONES}`,
    NOMBRE,
    "[A-Za-z]{0,40}(?:Error|Exception)"
  ),
  // `ponerPesada`: el nombre de la operación del motor, nunca lo que lleva
  operacion: patron(NOMBRE),
  // `ui/menu/compra.jsx:120:14`: un archivo de la app con su línea y su columna, o solo el archivo (de los que podrían
  // decir que se usa el período, la app no manda la línea). Los del propio período (`logica/periodo.js`,
  // `ui/cuerpo/periodo.jsx`) no se escriben nunca: dirían que en ese aparato se lleva, y la política promete que eso no
  // sale de él. La app ya no los manda; aquí se vuelve a mirar por lo delicado que es.
  lugar: (valor) => tieneFormaDeLugar(valor) && !/(?:^|\/)periodo\.jsx?(?::|$)/.test(valor),
  // `2026-12-23T09:59:53Z`: la hora de la publicación, que dice qué commit era
  publicacion: patron("20\\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])T(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\dZ"),
  // El navegador (de una lista corta) y su versión mayor; nunca el `User-Agent` entero, que casi identifica un aparato
  navegador: patron("(?:chrome|edge|samsung|firefox|safari|otro)(?: \\d{1,3})?"),
  sistema: patron("android|ios|windows|mac|linux|otro"),
  instalada: (valor) => typeof valor === "boolean",
};

// Lo recibido, limpio: solo los campos conocidos que tienen su forma. `null` si no hay un código válido: sin él no se
// sabe qué ha fallado, y no merece una línea (ni un correo).
function limpiarAviso(datos) {
  const aviso = {};
  for (const [campo, tieneSuForma] of Object.entries(CAMPOS)) {
    const valor = datos ? datos[campo] : undefined;
    if (tieneSuForma(valor)) aviso[campo] = valor;
  }
  return aviso.codigo ? aviso : null;
}

// La cuenta de la hora en curso (horas de reloj: de las 10:00 a las 10:59).
let horaDeLaCuenta = null;
let lineas = 0;

// ¿Cabe otra línea en esta hora? La primera que no cabe deja **una** línea `ERROR` y las siguientes, nada. Es `ERROR`
// para que avise la alerta del servidor, y no lleva `tipo`: no es un error de la app y no tiene que saltar la otra.
function cabeOtraLinea() {
  const hora = Math.floor(Date.now() / HORA_MS);
  if (hora !== horaDeLaCuenta) {
    horaDeLaCuenta = hora;
    lineas = 0;
  }
  lineas++;
  if (lineas <= LINEAS_POR_HORA) return true;
  if (lineas === LINEAS_POR_HORA + 1) {
    logger.error(`Registro de errores lleno: ${LINEAS_POR_HORA} líneas en una hora. No se escriben más hasta la hora siguiente.`);
  }
  return false;
}

const recibir = onCall({ enforceAppCheck: true, maxInstances: 1 }, (request) => {
  const aviso = limpiarAviso(request.data);
  // El mensaje es fijo: no repite lo recibido. Un HttpsError no deja ninguna línea en el registro.
  if (!aviso) throw new HttpsError("invalid-argument", "El aviso de error no tiene un código válido.");
  if (!cabeOtraLinea()) return null;
  // `WARNING` y no `ERROR`: así la alerta de la app y la del servidor no se mezclan (las dos leen los mismos registros).
  logger.warn(`Error de la app: ${aviso.codigo}${aviso.causa ? ` (${aviso.causa})` : ""}`, { tipo: "error-app", ...aviso });
  return null;
});

// Lo recibido se limpia también **antes** de dárselo a la librería de Firebase. Si no, ella misma escribe en el registro
// lo que no entiende, y antes de mirar App Check: un cuerpo sin su `data` sale entero («Request body is missing data.»),
// con sus campos aparte. Cualquiera podría poner ahí `tipo: "error-app"` y un texto libre, sin pasar por el límite por
// hora; y si un día la app olvidara el `data`, su aviso iría al registro sin limpiar. Con esto la librería solo ve los
// campos que ya tienen su forma (o `null`), así que no tiene nada de fuera que escribir. Contesta lo mismo de siempre: 401
// sin App Check, 400 sin un código válido o al abrir la dirección en el navegador.
function registrarError(req, res) {
  req.body = { data: limpiarAviso(req.body && req.body.data) };
  return recibir(req, res);
}
// Lo que lee `firebase deploy` para saber que es una callable y cómo desplegarla (`__endpoint`, `__trigger`) y lo que usan
// las pruebas (`run`) va colgado de la función que devuelve `onCall`: se pasa a esta tal cual, menos lo que toda función
// ya tiene.
for (const nombre of Object.getOwnPropertyNames(recibir)) {
  if (nombre in Function.prototype || nombre === "prototype") continue;
  Object.defineProperty(registrarError, nombre, Object.getOwnPropertyDescriptor(recibir, nombre));
}

exports.registrarError = registrarError;
exports.LINEAS_POR_HORA = LINEAS_POR_HORA;
