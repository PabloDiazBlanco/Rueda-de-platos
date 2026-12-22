#!/usr/bin/env node
// ---------- Script de administración: derechos pedidos por correo y datos huérfanos ----------
// Etapa 4 de la auditoría de noviembre de 2026, punto 13 (procedimiento 09 B.4, R27). Se lanza a mano, desde
// functions/, con el Admin SDK. Lo que hace cada orden está en cuenta.js; aquí solo se leen los argumentos, se enseña
// lo que va a pasar, se pide la confirmación y se escribe el archivo. Cómo se usa, paso a paso, y qué credenciales
// hacen falta: documentacion/backend.md, «Derechos por correo y datos huérfanos».
//
//   node administracion/derechos.js exportar  --proyecto <dev|prod|demo-…> (--email <correo> | --uid <uid>) --salida <archivo.json>
//   node administracion/derechos.js borrar    --proyecto <dev|prod|demo-…> (--email <correo> | --uid <uid>) [--simular] [--stripe-no-existe]
//   node administracion/derechos.js huerfanos --proyecto <dev|prod|demo-…>
//
// Seguridad (lo que más importa de un script que borra cuentas de verdad):
// - `--proyecto` es obligatorio, y con los emuladores tiene que ser un `demo-…` (cuenta.js, `elegirDestino`).
// - **Borrar pide escribir el correo de la cuenta** (o el uid, si no tiene) después de enseñar el proyecto y lo que se
//   va a borrar, y en producción también el nombre del proyecto. No hay forma de saltarse esas preguntas: las respuestas
//   llegan por la entrada estándar (las pruebas las escriben ahí). `--simular` enseña lo mismo y no borra nada.
// - Con datos de Stripe, antes de preguntar se leen sus suscripciones con la clave dada: si Stripe dice que no existen
//   (lo normal con una clave del otro modo o de otra cuenta de Stripe), se para sin borrar, salvo `--stripe-no-existe`.
// - Las credenciales no se guardan en ningún sitio del repositorio: el Admin SDK usa las de Google del ordenador
//   (Application Default Credentials) y la clave de Stripe llega por la variable STRIPE_SECRET_KEY.
// - La exportación lleva datos de salud: solo se escribe en un archivo nuevo (nunca encima de otro), nunca dentro de un
//   repositorio de git y nunca en una carpeta de OneDrive (`comprobarSalida`).

const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { parseArgs } = require("node:util");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const c = require("./cuenta");

const SALIDA = { bien: 0, error: 1, uso: 2, cancelado: 3 };
const RAIZ_REPO = path.resolve(__dirname, "..", "..");

const USO = `Uso (desde functions/):
  node administracion/derechos.js exportar  --proyecto <dev|prod|demo-…> (--email <correo> | --uid <uid>) --salida <archivo.json>
  node administracion/derechos.js borrar    --proyecto <dev|prod|demo-…> (--email <correo> | --uid <uid>) [--simular] [--stripe-no-existe]
  node administracion/derechos.js huerfanos --proyecto <dev|prod|demo-…>`;

// Dónde se puede escribir la exportación: un archivo .json que no exista, fuera de cualquier repositorio de git y fuera
// de OneDrive.
// - En un repositorio, acabaría tarde o temprano en un commit, y el de FoodDraft es público. Se mira este (`RAIZ_REPO`)
//   y cualquier carpeta de encima del destino que tenga `.git` (otra copia, un worktree).
// - En OneDrive (el repositorio de Pablo está dentro, `local/` incluida), el archivo sube a la nube en segundos, y al
//   borrarlo se queda en la papelera de OneDrive 30 días y en su historial de versiones: una copia de datos de salud de
//   otra persona en un servicio que no es encargado del tratamiento (revisión, ronda 1). Las carpetas de OneDrive las
//   da Windows en `OneDrive`, `OneDriveConsumer` y `OneDriveCommercial`.
// `path.relative` no distingue mayúsculas en Windows, como el propio Windows.
const dentroDe = (base, destino) => {
  const relativa = path.relative(path.resolve(base), destino);
  return !relativa || (!relativa.startsWith("..") && !path.isAbsolute(relativa));
};

function comprobarSalida(salida, env = process.env) {
  if (!salida) throw new c.ErrorAdministracion("Falta --salida <archivo.json>.", "uso");
  const destino = path.resolve(salida);
  if (path.extname(destino).toLowerCase() !== ".json") {
    throw new c.ErrorAdministracion("--salida tiene que ser un archivo .json.", "uso");
  }
  let carpeta = path.dirname(destino);
  let enRepositorio = dentroDe(RAIZ_REPO, destino);
  while (!enRepositorio) {
    if (fs.existsSync(path.join(carpeta, ".git"))) enRepositorio = true;
    const arriba = path.dirname(carpeta);
    if (arriba === carpeta) break;
    carpeta = arriba;
  }
  if (enRepositorio) {
    throw new c.ErrorAdministracion(`«${destino}» está dentro de un repositorio de git: escríbelo fuera (lleva datos de salud).`, "uso");
  }
  const oneDrive = ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"].map((v) => env[v]).filter(Boolean);
  if (oneDrive.some((base) => dentroDe(base, destino))) {
    throw new c.ErrorAdministracion(
      `«${destino}» está en OneDrive: se subiría a la nube y, al borrarlo, quedaría en su papelera. Escríbelo en una ` +
        "carpeta que no se sincronice (por ejemplo, C:\\FoodDraft-privado\\ o la carpeta temporal).",
      "uso"
    );
  }
  if (fs.existsSync(destino)) {
    throw new c.ErrorAdministracion(`«${destino}» ya existe: no se escribe encima.`, "uso");
  }
  return destino;
}

// Las respuestas de la entrada estándar, línea a línea, con un único lector para todas las preguntas: con uno por
// pregunta, el primero se tragaría las líneas siguientes si llegan juntas (por una tubería, como en las pruebas). Si la
// entrada se cierra sin respuesta, la pregunta devuelve null. Hay que cerrarlo al acabar (si no, con un terminal, el
// proceso no termina).
function lectorDeLineas(entrada = process.stdin, salida = process.stdout) {
  const rl = readline.createInterface({ input: entrada, terminal: false });
  const pendientes = [];
  const esperando = [];
  let cerrado = false;
  rl.on("line", (l) => (esperando.length ? esperando.shift()(l) : pendientes.push(l)));
  rl.on("close", () => {
    cerrado = true;
    while (esperando.length) esperando.shift()(null);
  });
  return {
    preguntar(texto) {
      salida.write(texto);
      if (pendientes.length) return Promise.resolve(pendientes.shift());
      if (cerrado) return Promise.resolve(null);
      return new Promise((resolver) => esperando.push(resolver));
    },
    cerrar: () => rl.close(),
  };
}

const linea = (texto = "") => process.stdout.write(texto + "\n");

// Las preguntas de antes de borrar (`confirmaciones` de cuenta.js), una tras otra con el mismo lector. Devuelve si todas
// coinciden. Aparte, con la entrada y la salida como parámetros, para poder probar las dos de producción sin producción.
async function confirmar(destino, usuario, uid, entrada = process.stdin, salida = process.stdout) {
  const lector = lectorDeLineas(entrada, salida);
  try {
    for (const { pregunta, esperado } of c.confirmaciones(destino, usuario, uid)) {
      const respuesta = await lector.preguntar(pregunta);
      if (respuesta === null || respuesta.trim() !== esperado) return false;
    }
    return true;
  } finally {
    lector.cerrar();
  }
}

function cabecera(destino) {
  const marca = destino.tipo === "producción" ? "  ⚠ PRODUCCIÓN: datos reales" : "";
  linea(`Proyecto: ${destino.proyecto} (${destino.tipo})${marca}`);
}

function describirCuenta(uid, usuario, resumen) {
  linea(`Cuenta:   ${usuario ? usuario.email || "(sin correo)" : "(sin cuenta en Authentication: datos huérfanos)"}`);
  linea(`uid:      ${uid}`);
  linea(`Ficha (users/${uid}): ${resumen.hayFicha ? "sí" : "no"}`);
  linea(`Documentos: ${resumen.documentos} (${resumen.claves} claves${resumen.otros.length ? "; además " + resumen.otros.join(", ") : ""})`);
  if (resumen.stripe) {
    linea(
      `Stripe:   cliente ${resumen.stripe.cliente || "—"}, suscripción ${resumen.stripe.suscripcion || "—"}` +
        ` (premium ${resumen.stripe.activo ? "activo" : "no activo"})`
    );
  } else {
    linea("Stripe:   nada guardado");
  }
}

async function exportar({ db, auth, destino, opciones }) {
  const salida = comprobarSalida(opciones.salida);
  const { uid, usuario } = await c.buscarCuenta(auth, opciones);
  const arbol = await c.leerArbol(db, uid);
  if (!usuario && !arbol.ficha && !Object.keys(arbol.documentos).length) {
    throw new c.ErrorAdministracion(`No hay ni cuenta ni datos para el uid «${uid}».`, "no-existe");
  }
  cabecera(destino);
  describirCuenta(uid, usuario, c.resumenArbol(arbol));
  const exportacion = c.armarExportacion({ proyecto: destino.proyecto, usuario, uid, arbol });
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  // «wx»: falla si el archivo ha aparecido entretanto; nunca escribe encima.
  fs.writeFileSync(salida, JSON.stringify(exportacion, null, 2) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
  exportacion.avisos.forEach((a) => linea("Aviso:    " + a));
  linea(`Escrito:  ${salida}`);
  linea("Lleva datos de salud: entrégalo por un medio seguro y, al entregarlo, bórralo y vacía la papelera.");
  return SALIDA.bien;
}

async function borrar({ db, auth, destino, opciones }) {
  const modoStripe = c.comprobarClaveStripe(process.env.STRIPE_SECRET_KEY, destino);
  const { uid, usuario } = await c.buscarCuenta(auth, opciones);
  const arbol = await c.leerArbol(db, uid);
  const resumen = c.resumenArbol(arbol);
  if (!usuario && !resumen.hayFicha && !(await db.doc(`users/${uid}`).listCollections()).length) {
    throw new c.ErrorAdministracion(`No hay ni cuenta ni datos para el uid «${uid}»: no hay nada que borrar.`, "no-existe");
  }
  cabecera(destino);
  describirCuenta(uid, usuario, resumen);
  let stripe = null;
  if (resumen.stripe && !modoStripe) {
    linea("");
    linea("Esta cuenta guarda datos de Stripe: hace falta STRIPE_SECRET_KEY para cancelar su suscripción antes de borrar.");
    if (!opciones.simular) return SALIDA.error;
    linea("--simular: no se ha borrado nada. Para borrar de verdad, pon antes STRIPE_SECRET_KEY.");
    return SALIDA.bien;
  }
  if (resumen.stripe) {
    const Stripe = require("stripe");
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    // Solo leyendo: que la clave ve de verdad a este cliente, antes de preguntar nada.
    try {
      const subs = await c.leerSuscripciones(stripe, arbol.ficha.premium);
      linea(
        `En Stripe (clave ${modoStripe}): ${subs.length ? subs.map((x) => `${x.id} ${x.estado}${x.viva ? " → se cancelará" : ""}`).join(", ") : "ninguna suscripción"}`
      );
      // La ficha dice premium y la clave no ve nada vivo: puede ser normal (una cancelación cuyo aviso no ha llegado),
      // pero también una clave que ve a ese cliente sin sus suscripciones (revisión, ronda 2). Se avisa; no se para.
      if (arbol.ficha.premium.active && !subs.some((x) => x.viva)) {
        linea("⚠ La ficha dice premium activo y Stripe no ve ninguna suscripción viva con esta clave: comprueba la clave antes de seguir.");
      }
    } catch (err) {
      if (!(err instanceof c.ErrorAdministracion && err.codigo === "stripe-no-existe" && opciones["stripe-no-existe"])) throw err;
      linea("En Stripe: no existe con esta clave; sigues porque has puesto --stripe-no-existe.");
    }
  }
  linea("");
  linea("Se borrará: la ficha, todos los documentos de arriba y la cuenta de acceso. No se puede deshacer.");
  if (opciones.simular) {
    linea("--simular: no se ha borrado nada.");
    return SALIDA.bien;
  }
  if (!(await confirmar(destino, usuario, uid))) {
    linea("");
    linea("No coincide: no se ha borrado nada.");
    return SALIDA.cancelado;
  }
  const hecho = await c.borrarCuenta({ db, auth, stripe, uid, stripeNoExiste: !!opciones["stripe-no-existe"] });
  linea("");
  linea(`Suscripciones canceladas: ${hecho.canceladas.length ? hecho.canceladas.join(", ") : "ninguna"}`);
  linea(`Cuenta de acceso: ${hecho.habiaCuenta ? "borrada" : "ya no existía"}`);
  if (!hecho.queda.nada) {
    linea(
      `⚠ Queda algo: ficha ${hecho.queda.ficha ? "sí" : "no"}, subcolecciones ${hecho.queda.subcolecciones.join(", ") || "ninguna"}, ` +
        `cuenta ${hecho.queda.cuenta ? "sí" : "no"}. Vuelve a lanzarlo antes de contestar.`
    );
    return SALIDA.error;
  }
  const stripeRegistro = hecho.canceladas.length
    ? hecho.canceladas.join(", ")
    : opciones["stripe-no-existe"] && resumen.stripe
      ? "no existía en Stripe (--stripe-no-existe)"
      : "nada que cancelar";
  linea("Comprobado: no queda nada de esta cuenta en Firestore ni en Authentication.");
  linea("");
  linea("Para el registro (local/derechos/registro.md):");
  linea(`  ${new Date().toISOString()} · ${destino.proyecto} · uid ${uid} · ${usuario ? usuario.email || "sin correo" : "datos huérfanos"} · ` +
    `${resumen.documentos} documentos · Stripe: ${stripeRegistro}`);
  linea("Recuerda: las copias de seguridad se limpian solas en 7 días, y el cliente de Stripe y sus facturas se conservan por ley.");
  return SALIDA.bien;
}

async function huerfanos({ db, auth, destino }) {
  cabecera(destino);
  const { revisadas, huerfanos: lista } = await c.buscarHuerfanos({ db, auth });
  linea(`Revisadas: ${revisadas} cuenta(s) con datos en Firestore.`);
  if (!lista.length) {
    linea("Ningún dato huérfano: todas tienen su cuenta en Authentication.");
    return SALIDA.bien;
  }
  linea(`Huérfanos: ${lista.length} (datos sin cuenta en Authentication):`);
  lista.forEach((h) => linea(`  ${h.uid}  ${h.subcolecciones.length ? h.subcolecciones.join(", ") : "(solo la ficha)"}`));
  linea("Para borrar uno: borrar --uid <uid> (pide escribir el uid).");
  return SALIDA.bien;
}

const ORDENES = { exportar, borrar, huerfanos };

async function principal(argv) {
  let args;
  try {
    args = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        proyecto: { type: "string" },
        email: { type: "string" },
        uid: { type: "string" },
        salida: { type: "string" },
        simular: { type: "boolean" },
        "stripe-no-existe": { type: "boolean" },
      },
    });
  } catch (err) {
    process.stderr.write(`${err.message}\n\n${USO}\n`);
    return SALIDA.uso;
  }
  const orden = args.positionals[0];
  if (!ORDENES[orden] || args.positionals.length !== 1) {
    process.stderr.write(`${USO}\n`);
    return SALIDA.uso;
  }
  let app = null;
  try {
    const destino = c.elegirDestino(args.values.proyecto);
    // Un nombre propio: así no choca con la app por defecto de quien lo cargue (las pruebas tienen la suya).
    app = initializeApp({ projectId: destino.proyecto }, "administracion-" + process.pid + "-" + Date.now());
    return await ORDENES[orden]({ db: getFirestore(app), auth: getAuth(app), destino, opciones: args.values });
  } catch (err) {
    if (err instanceof c.ErrorAdministracion) {
      process.stderr.write(`${err.message}\n`);
      return err.codigo === "uso" ? SALIDA.uso : SALIDA.error;
    }
    process.stderr.write(`Error: ${(err && err.message) || err}\n`);
    if (/default credentials|quota project|invalid_grant|Could not load/i.test(String(err && err.message))) {
      process.stderr.write("Credenciales: documentacion/backend.md, «Derechos por correo y datos huérfanos».\n");
    }
    return SALIDA.error;
  } finally {
    // Cierra las conexiones con Firestore y Auth: si no, el proceso no termina al acabar.
    if (app) await deleteApp(app).catch(() => {});
  }
}

if (require.main === module) {
  principal(process.argv.slice(2)).then((codigo) => {
    process.exitCode = codigo;
  });
}

module.exports = { principal, comprobarSalida, confirmar, lectorDeLineas, SALIDA };
