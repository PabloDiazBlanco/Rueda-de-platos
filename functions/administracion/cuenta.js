// ---------- Administración: exportar, borrar y buscar datos huérfanos de una cuenta ----------
// Etapa 4 de la auditoría de noviembre de 2026, punto 13 (procedimiento 09 B.4, hallazgo R27). Lo que hay que hacer
// cuando alguien ejerce un derecho **por correo** (acceso, portabilidad, supresión) en vez de desde la app, y para
// limpiar los **datos huérfanos**: los de una cuenta que se borró de Authentication por otro camino que «Eliminar
// cuenta» (desde la consola, por ejemplo), que se quedan en Firestore porque no hay ningún disparador que los limpie.
//
// Esto es la parte sin línea de órdenes (la usa administracion/derechos.js y la prueban
// pruebas-funciones/administracion.test.js contra los emuladores): recibe Firestore, Auth y el cliente de Stripe ya
// creados, para que las pruebas le pasen los del emulador y un Stripe falso. No es una Cloud Function: no se reexporta
// en index.js y firebase.json deja esta carpeta fuera del despliegue.
//
// Decisiones:
// - **Se lee todo lo que cuelga de users/{uid}, sin una lista de claves.** La exportación de la app («Descargar mis
//   datos», logica/exportacion.js) va clave a clave porque el cliente no puede listar nada (las reglas lo prohíben, y
//   en el cliente sería `storage.list()`). Aquí el Admin SDK sí puede listar las subcolecciones de **una** cuenta, y
//   es lo que hace falta: una clave nueva, una vieja que ya no usa nadie (`push-token-v1`) o un mes del entreno que el
//   índice no nombra salen igual. Una lista escrita a mano se quedaría corta el día que se añada una clave, sin que
//   nada lo avise; y una exportación incompleta presentada como completa es peor que un error (lo mismo que se decidió
//   para el 12b).
// - **Se lee también lo que cuelga de un documento que no existe**: users/{uid} solo existe en las cuentas que han
//   tenido premium o han usado una función con cuota; en las demás solo existen sus subcolecciones (keys, avisos,
//   consentimientos). `listDocuments` devuelve también esos documentos «vacíos» con hijos, y por eso se usa en lugar
//   de `get()` de la colección.
// - **Los datos salen tal cual se guardan** (con los nombres de campo de documentacion/diccionario-datos.md, que es
//   lo que se entrega como explicación), salvo dos cosas para que se puedan leer: el `value` de cada clave, que se
//   guarda como texto JSON, sale ya como objeto; y las marcas de tiempo de Firestore salen como texto ISO 8601. Los
//   campos técnicos del motor de sincronización (`_sellos`, `_aplicadas`...) **no se quitan**: son de la app, no de la
//   persona, pero quitarlos obligaría a mantener aquí una copia de la lista de logica/exportacion.js; la explicación
//   del archivo dice qué son.
// - **Borrar es lo mismo que «Eliminar cuenta»** (functions/borrarCuenta.js, compartido con deleteAccount): primero
//   Stripe, y si Stripe falla no se borra nada; luego datos, cuenta y datos otra vez. Después se comprueba que no
//   queda nada, para poder contestar a la persona con certeza. Una diferencia, a propósito: aquí un «no existe» de
//   Stripe **para** el borrado (en deleteAccount es «nada que cancelar»), porque la clave la pone a mano quien lo lanza y
//   Stripe contesta lo mismo con una clave del otro modo o de otra cuenta (revisión, ronda 1).

const { ESTADOS_VIVOS, noExiste, tieneStripe, cancelarSuscripciones, borrarDatosYCuenta } = require("../borrarCuenta");

// ---------- Adónde se apunta ----------
// Los dos proyectos reales y su alias de .firebaserc. Los `demo-…` son los que el emulador reserva para pruebas: con
// ellos el SDK nunca habla con la nube.
const PROYECTOS = { "rueda-de-platos": "producción", "rueda-de-platos-dev": "pruebas" };
const ALIAS = { prod: "rueda-de-platos", produccion: "rueda-de-platos", dev: "rueda-de-platos-dev" };
const VARIABLES_EMULADOR = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];

class ErrorAdministracion extends Error {
  constructor(mensaje, codigo) {
    super(mensaje);
    this.codigo = codigo || "administracion";
  }
}

// Decide a qué proyecto se apunta y se niega a lo que puede confundir. El riesgo de verdad no es un fallo del código:
// es creer que se está probando contra el emulador y estar borrando en producción, o al revés. Por eso:
// - `--proyecto` es obligatorio (no hay proyecto por defecto, ni se coge el de .firebaserc);
// - un `demo-…` solo con **las dos** variables de los emuladores puestas (Firestore y Auth): con una sola, la otra mitad
//   iría a la nube;
// - un proyecto real solo **sin ninguna** de esas variables (si están puestas, el SDK hablaría con el emulador
//   creyendo que es el proyecto real, y el resultado no diría nada del proyecto real).
function elegirDestino(nombre, env = process.env) {
  if (!nombre) throw new ErrorAdministracion("Falta --proyecto (dev, prod o un demo-… con los emuladores).", "uso");
  const proyecto = ALIAS[nombre] || nombre;
  const puestas = VARIABLES_EMULADOR.filter((v) => env[v]);
  if (/^demo-/.test(proyecto)) {
    if (puestas.length !== VARIABLES_EMULADOR.length) {
      throw new ErrorAdministracion(
        `«${proyecto}» es un proyecto de los emuladores y faltan ${VARIABLES_EMULADOR.filter((v) => !env[v]).join(" y ")}: ` +
          "lánzalo con `firebase emulators:exec --only auth,firestore`.",
        "destino"
      );
    }
    return { proyecto, tipo: "emuladores" };
  }
  if (!PROYECTOS[proyecto]) {
    throw new ErrorAdministracion(`Proyecto desconocido: «${nombre}». Usa dev, prod o un demo-… con los emuladores.`, "uso");
  }
  if (puestas.length) {
    throw new ErrorAdministracion(
      `Están puestas ${puestas.join(" y ")} (los emuladores) y apuntas a «${proyecto}», un proyecto real: quítalas antes.`,
      "destino"
    );
  }
  return { proyecto, tipo: PROYECTOS[proyecto] };
}

// La clave de Stripe (variable STRIPE_SECRET_KEY) solo hace falta para borrar una cuenta que guarda un cliente o una
// suscripción de Stripe. Nunca se escribe en un archivo. Reglas: con los emuladores, ninguna (las pruebas usan un Stripe
// falso; una clave de verdad cancelaría suscripciones reales a partir de datos inventados); una clave del modo real
// (`live`) solo con el proyecto de producción. Una de pruebas con producción sí se acepta: mientras Stripe siga en modo
// de pruebas en producción (local/antes-de-publicar.md), es la que usan sus funciones.
function comprobarClaveStripe(clave, destino) {
  if (!clave) return null;
  if (destino.tipo === "emuladores") {
    throw new ErrorAdministracion("Con los emuladores no se usa ninguna clave de Stripe: quita STRIPE_SECRET_KEY.", "destino");
  }
  const modo = /^(sk|rk)_live_/.test(clave) ? "live" : /^(sk|rk)_test_/.test(clave) ? "test" : null;
  if (!modo) throw new ErrorAdministracion("STRIPE_SECRET_KEY no parece una clave de Stripe (sk_… o rk_…).", "destino");
  if (modo === "live" && destino.tipo !== "producción") {
    throw new ErrorAdministracion("Una clave de Stripe del modo real solo se usa con el proyecto de producción.", "destino");
  }
  return modo;
}

// ---------- Formato ----------
// Marcas de tiempo de Firestore (y fechas) → texto ISO 8601; referencias a documentos → su ruta; bytes → base64. Lo
// demás, tal cual. Es lo mismo que hace `marcasATexto` en logica/exportacion.js, que no se puede importar desde aquí
// (es un módulo ESM de navegador con nombres cortos del importmap).
function aTexto(valor) {
  if (valor === null || valor === undefined) return valor;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
  if (typeof valor === "object") {
    if (typeof valor.toDate === "function") {
      try {
        return aTexto(valor.toDate());
      } catch (e) {
        return null;
      }
    }
    if (typeof valor.path === "string" && typeof valor.collection === "function") return valor.path;
    if (valor instanceof Uint8Array) return Buffer.from(valor).toString("base64");
    if (Array.isArray(valor)) return valor.map(aTexto);
    const copia = {};
    Object.keys(valor).forEach((k) => {
      copia[k] = aTexto(valor[k]);
    });
    return copia;
  }
  return valor;
}

// Texto de fecha de Authentication («Tue, 03 Mar 2026 17:55:00 GMT») → ISO 8601, o null. Nunca se inventa una fecha.
function isoDeTexto(texto) {
  if (!texto) return null;
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// Lo que se exporta de la cuenta de Authentication: lo que dice quién es y cómo entra. Nunca el hash de la contraseña
// ni su sal (getUser no los da, pero se elige campo a campo para que no se cuele nada si un día los diera), ni los
// tokens.
function datosAuth(usuario) {
  if (!usuario) return null;
  const meta = usuario.metadata || {};
  return {
    uid: usuario.uid,
    email: usuario.email || null,
    emailVerificado: !!usuario.emailVerified,
    nombre: usuario.displayName || null,
    foto: usuario.photoURL || null,
    // De cada forma de entrar, también lo que guarda de la cuenta de fuera (con Google: su uid, correo, nombre y foto),
    // que también es un dato personal que FoodDraft tiene.
    proveedores: (usuario.providerData || [])
      .map((p) => ({
        proveedor: p.providerId,
        uid: p.uid || null,
        email: p.email || null,
        nombre: p.displayName || null,
        foto: p.photoURL || null,
      }))
      .sort((a, b) => (a.proveedor < b.proveedor ? -1 : a.proveedor > b.proveedor ? 1 : 0)),
    creada: isoDeTexto(meta.creationTime),
    ultimoInicioDeSesion: isoDeTexto(meta.lastSignInTime),
    ultimaActividad: isoDeTexto(meta.lastRefreshTime),
    deshabilitada: !!usuario.disabled,
  };
}

// ---------- Encontrar la cuenta ----------
// Un uid tiene que poder ser el nombre de **un** documento: todo lo de la cuenta se busca en `users/${uid}`, así que un
// «uid» con barras (pegar una ruta en vez de un uid) apuntaría dentro de otra cuenta, que podría estar viva: su
// `getUser` da «no existe», parecería un huérfano y se borraría (o exportaría) una de sus claves (revisión, ronda 1). La
// confirmación no lo para, porque pide repetir lo mismo. Las reglas de Firestore para un id: sin «/», ni «.» ni «..»,
// ni `__…__`, hasta 1500 bytes; los uid de Auth, hasta 128 caracteres. Y sin espacios a los lados, que no se ven.
function comprobarUid(uid) {
  const valido =
    typeof uid === "string" &&
    uid.length >= 1 &&
    uid.length <= 128 &&
    uid === uid.trim() &&
    !uid.includes("/") &&
    uid !== "." &&
    uid !== ".." &&
    !/^__.*__$/.test(uid);
  if (!valido) throw new ErrorAdministracion(`«${uid}» no es un uid (sin barras ni espacios, hasta 128 caracteres).`, "uso");
  return uid;
}

function comprobarEmail(email) {
  const limpio = typeof email === "string" ? email.trim() : "";
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(limpio)) throw new ErrorAdministracion(`«${email}» no parece un correo.`, "uso");
  return limpio;
}

// Por correo (lo normal: la petición llega por correo) o por uid (los datos huérfanos, que ya no tienen cuenta de Auth
// y por tanto tampoco correo). Devuelve { uid, usuario }; `usuario` es null si el uid no está en Authentication.
async function buscarCuenta(auth, { email, uid }) {
  if (!!email === !!uid) throw new ErrorAdministracion("Indica --email o --uid (uno de los dos).", "uso");
  if (email) {
    try {
      const usuario = await auth.getUserByEmail(comprobarEmail(email));
      return { uid: usuario.uid, usuario };
    } catch (err) {
      if (err && err.code === "auth/user-not-found") {
        throw new ErrorAdministracion(
          `No hay ninguna cuenta con el correo «${email}». Si sus datos se quedaron sin cuenta, búscalos con \`huerfanos\` y usa --uid.`,
          "no-existe"
        );
      }
      throw err;
    }
  }
  comprobarUid(uid);
  try {
    return { uid, usuario: await auth.getUser(uid) };
  } catch (err) {
    if (err && err.code === "auth/user-not-found") return { uid, usuario: null };
    throw err;
  }
}

// ---------- Leer todo ----------
const TROZO = 100;
const trozos = (lista, n) => {
  const salida = [];
  for (let i = 0; i < lista.length; i += n) salida.push(lista.slice(i, i + n));
  return salida;
};
const porId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// users/{uid} y todo lo que cuelga de él, en cualquier profundidad. `documentos` va por la ruta relativa a
// users/{uid} («keys/rueda-de-platos:data-v1», «avisos/push»...), en orden, con los datos tal como están en Firestore
// (sin convertir). Los documentos que no existen pero tienen hijos no salen (no tienen datos), pero sí sus hijos.
async function leerArbol(db, uid) {
  const raiz = db.doc(`users/${uid}`);
  const ficha = await raiz.get();
  const documentos = {};
  async function recorrer(ref, prefijo) {
    const colecciones = (await ref.listCollections()).sort(porId);
    for (const col of colecciones) {
      const refs = (await col.listDocuments()).sort(porId);
      for (const grupo of trozos(refs, TROZO)) {
        const fotos = await db.getAll(...grupo);
        for (let i = 0; i < grupo.length; i++) {
          const ruta = `${prefijo}${col.id}/${grupo[i].id}`;
          if (fotos[i].exists) documentos[ruta] = fotos[i].data();
          await recorrer(grupo[i], ruta + "/");
        }
      }
    }
  }
  await recorrer(raiz, "");
  return { ficha: ficha.exists ? ficha.data() : null, documentos };
}

// ---------- Exportar ----------
const FORMATO = "fooddraft-exportacion-administracion";
// Sube cuando cambie la forma del archivo.
const VERSION = 1;
const URL_DICCIONARIO = "https://pablodiazblanco.github.io/Rueda-de-platos/documentacion/diccionario-datos.html";

// Lo que va al principio del archivo, en español e inglés (quien atiende la petición lo explica además en el correo,
// en el idioma de la persona: 09 B.6).
const EXPLICACION = {
  es:
    "Copia de todos los datos que FoodDraft guarda sobre ti en sus servidores, a fecha de «exportadoEl». «cuenta» es tu " +
    "cuenta de acceso; «ficha», el estado de la suscripción premium y los contadores de uso; «documentos», todo lo " +
    "demás: cada «keys/rueda-de-platos:…» es una parte de la app (perfil, catálogo y peso en data-v1, menús, despensa, " +
    "entreno, sueño y pasos, período...), y su «value» es lo que guarda. Qué es cada campo: " + URL_DICCIONARIO + ". Los campos " +
    "que empiezan por «_» (_sellos, _aplicadas...) son técnicos: la app los usa para juntar los cambios de varios " +
    "aparatos. Pueden llevar en su nombre el día y el dato que cambió. No incluye lo que quede solo en tu aparato, como un " +
    "cambio que aún no se haya enviado. Los datos de pago de la suscripción (facturas, tarjeta) los guarda Stripe por " +
    "encargo de FoodDraft: si los quieres, pídelo y te los mandamos.",
  en:
    "A copy of all the data FoodDraft keeps about you on its servers, as of «exportadoEl». «cuenta» is your sign-in " +
    "account; «ficha», your premium subscription status and usage counters; «documentos», everything else: each " +
    "«keys/rueda-de-platos:…» is one part of the app (profile, catalogue and weight in data-v1, menus, pantry, training, " +
    "sleep and steps, period...), and its «value» is what it stores. What each field means (in Spanish): " + URL_DICCIONARIO +
    ". Fields starting with «_» (_sellos, _aplicadas...) are technical: the app uses them to merge changes from several " +
    "devices. Their names may include the day and the item that changed. It does not include what is only on your device, " +
    "such as a change that hasn't been sent yet. Subscription payment data (invoices, card) is kept by Stripe on FoodDraft's " +
    "behalf: ask us if you want it.",
};

// El documento de una clave (`{ value: "<texto JSON>" }`) con el `value` ya como objeto. Si no es JSON (el token de
// notificaciones de antes, `push-token-v1`, se guardaba como texto plano) se deja el texto tal cual y se apunta.
function claveLegible(datos, ruta, avisos) {
  if (!datos || typeof datos.value !== "string") return datos;
  try {
    return { ...datos, value: JSON.parse(datos.value) };
  } catch (e) {
    avisos.push(`${ruta}: su «value» no es JSON; va como texto.`);
    return datos;
  }
}

// El archivo entero, listo para JSON.stringify. `arbol` es lo que da leerArbol.
function armarExportacion({ proyecto, usuario, uid, arbol, ahora = new Date() }) {
  const avisos = [];
  const documentos = {};
  Object.keys(arbol.documentos).forEach((ruta) => {
    const datos = arbol.documentos[ruta];
    documentos[ruta] = aTexto(ruta.startsWith("keys/") ? claveLegible(datos, ruta, avisos) : datos);
  });
  if (!usuario) avisos.push("Este uid no tiene cuenta de acceso (Authentication): son datos sin cuenta.");
  return {
    formato: FORMATO,
    version: VERSION,
    exportadoEl: ahora.toISOString(),
    proyecto,
    uid,
    explicacion: EXPLICACION,
    cuenta: datosAuth(usuario),
    ficha: aTexto(arbol.ficha),
    documentos,
    avisos,
  };
}

// ---------- Resumen (lo que se enseña antes de actuar) ----------
function resumenArbol(arbol) {
  const rutas = Object.keys(arbol.documentos);
  const premium = arbol.ficha && arbol.ficha.premium;
  return {
    hayFicha: !!arbol.ficha,
    documentos: rutas.length,
    claves: rutas.filter((r) => r.startsWith("keys/")).length,
    otros: rutas.filter((r) => !r.startsWith("keys/")),
    stripe: tieneStripe(premium)
      ? { cliente: premium.stripeCustomerId || null, suscripcion: premium.subscriptionId || null, activo: !!premium.active }
      : null,
  };
}

// ---------- ¿Queda algo? ----------
// Después de borrar: la ficha, cualquier subcolección y la cuenta de Auth. Lo que se contesta a la persona se apoya en
// esto, no en que el borrado no haya dado error.
async function queQueda(db, auth, uid) {
  const raiz = db.doc(`users/${uid}`);
  const ficha = (await raiz.get()).exists;
  const subcolecciones = (await raiz.listCollections()).map((c) => c.id).sort();
  let cuenta = true;
  try {
    await auth.getUser(uid);
  } catch (err) {
    if (!err || err.code !== "auth/user-not-found") throw err;
    cuenta = false;
  }
  return { ficha, subcolecciones, cuenta, nada: !ficha && !subcolecciones.length && !cuenta };
}

// ---------- Stripe, solo leyendo ----------
// Lo que enseña `--simular` (y el resumen antes de pedir la confirmación) si hay clave: las suscripciones del cliente
// guardado, sin cancelar nada. Así una clave equivocada (del otro modo o de otra cuenta de Stripe, que contestan «no
// existe») se ve antes de borrar (revisión, ronda 1). Devuelve [{ id, estado, viva }].
async function leerSuscripciones(stripe, premium) {
  try {
    if (premium.stripeCustomerId) {
      const lista = await stripe.subscriptions.list({ customer: premium.stripeCustomerId, status: "all", limit: 100 });
      return lista.data.map((sub) => ({ id: sub.id, estado: sub.status, viva: ESTADOS_VIVOS.includes(sub.status) }));
    }
    const sub = await stripe.subscriptions.retrieve(premium.subscriptionId);
    return [{ id: sub.id, estado: sub.status, viva: ESTADOS_VIVOS.includes(sub.status) }];
  } catch (err) {
    if (noExiste(err)) throw errorNoExisteEnStripe(premium);
    throw err;
  }
}

function errorNoExisteEnStripe(premium) {
  const que = premium.stripeCustomerId ? `el cliente ${premium.stripeCustomerId}` : `la suscripción ${premium.subscriptionId}`;
  return new ErrorAdministracion(
    `Stripe dice que ${que} no existe con esta clave. Lo normal es que la clave sea del otro modo (test o live) o de ` +
      "otra cuenta de Stripe que la que usan las funciones de este proyecto: no se ha borrado nada. Si de verdad se " +
      "borró en el panel de Stripe, vuelve a lanzarlo con --stripe-no-existe.",
    "stripe-no-existe"
  );
}

// ---------- Borrar ----------
// `stripe` es el cliente de Stripe, o null si no se ha dado clave. La ficha se vuelve a leer aquí, justo antes de
// borrar (no se fía de la que se enseñó al pedir la confirmación: entre una cosa y otra pudo llegar una suscripción).
// Si guarda algo de Stripe y no hay cliente, o Stripe falla, se lanza **sin haber borrado nada** (09 B.4, paso 2: no
// dejar a nadie pagando sin cuenta).
// `stripeNoExiste`: quien lo lanza dice que el cliente o la suscripción de Stripe ya no existen (borrados en el panel).
// Sin él, un «no existe» de Stripe para el borrado entero (ver `cancelarSuscripciones`).
async function borrarCuenta({ db, auth, stripe, uid, stripeNoExiste = false }) {
  const ficha = (await db.doc(`users/${uid}`).get()).data() || {};
  let canceladas = [];
  if (tieneStripe(ficha.premium)) {
    if (!stripe) {
      throw new ErrorAdministracion(
        "Esta cuenta guarda un cliente o una suscripción de Stripe y no hay STRIPE_SECRET_KEY: no se ha borrado nada.",
        "falta-stripe"
      );
    }
    try {
      canceladas = await cancelarSuscripciones(stripe, ficha.premium, { noExisteEsNada: stripeNoExiste });
    } catch (err) {
      if (noExiste(err)) throw errorNoExisteEnStripe(ficha.premium);
      throw new ErrorAdministracion(
        `No se ha podido cancelar en Stripe (${(err && err.message) || err}): no se ha borrado nada. Vuelve a intentarlo.`,
        "stripe"
      );
    }
  }
  const habiaCuenta = await borrarDatosYCuenta(db, auth, uid);
  const queda = await queQueda(db, auth, uid);
  return { canceladas, habiaCuenta, queda };
}

// ---------- Confirmación ----------
// Lo que hay que escribir antes de borrar, pregunta a pregunta: el correo de la cuenta (o el uid, si no tiene) y, en
// producción, además el nombre del proyecto. El correo de alguien con cuenta en los dos proyectos (Pablo, por ejemplo)
// es el mismo en `dev` y en `prod`: sin la segunda pregunta, «quería dev y he escrito prod» solo lo pararía la vista.
function confirmaciones(destino, usuario, uid) {
  const lista = [
    usuario && usuario.email
      ? { pregunta: "Para borrar, escribe el correo de la cuenta: ", esperado: usuario.email }
      : { pregunta: "Para borrar, escribe el uid: ", esperado: uid },
  ];
  if (destino.tipo === "producción") {
    lista.push({ pregunta: "Es PRODUCCIÓN: escribe el nombre del proyecto: ", esperado: destino.proyecto });
  }
  return lista;
}

// ---------- Datos huérfanos ----------
// Los users/{uid} (existan o solo tengan subcolecciones) cuyo uid no está en Authentication. Solo lee los nombres de
// los documentos de `users` y pregunta a Auth de 100 en 100 (el máximo de getUsers); de los huérfanos, además, qué
// subcolecciones tienen, para saber qué se borraría. No lee ningún dato de ninguna cuenta.
async function buscarHuerfanos({ db, auth }) {
  const refs = (await db.collection("users").listDocuments()).sort(porId);
  const huerfanos = [];
  for (const grupo of trozos(refs, TROZO)) {
    const { users } = await auth.getUsers(grupo.map((r) => ({ uid: r.id })));
    const existen = new Set(users.map((u) => u.uid));
    for (const ref of grupo) {
      if (existen.has(ref.id)) continue;
      const subcolecciones = (await ref.listCollections()).map((c) => c.id).sort();
      huerfanos.push({ uid: ref.id, subcolecciones });
    }
  }
  return { revisadas: refs.length, huerfanos };
}

module.exports = {
  PROYECTOS,
  ALIAS,
  VARIABLES_EMULADOR,
  FORMATO,
  VERSION,
  ErrorAdministracion,
  elegirDestino,
  comprobarClaveStripe,
  aTexto,
  datosAuth,
  comprobarUid,
  comprobarEmail,
  buscarCuenta,
  leerArbol,
  leerSuscripciones,
  confirmaciones,
  armarExportacion,
  resumenArbol,
  queQueda,
  borrarCuenta,
  buscarHuerfanos,
};
