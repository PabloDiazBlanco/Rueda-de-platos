// Pruebas del script de administración (administracion/derechos.js y cuenta.js) y de lo común de borrar una cuenta
// (borrarCuenta.js, que usa también deleteAccount), contra los emuladores de Firestore y Authentication (etapa 4 de la
// auditoría de noviembre de 2026, punto 13).
//
// Se ejecutan con `npm run test:administracion` desde `functions/`: `firebase emulators:exec` arranca los dos
// emuladores, lanza este archivo con `node --test` y los apaga al acabar. Proyecto `demo-rueda-de-platos` (el emulador
// lo reserva para pruebas): nunca se habla con la nube. Stripe es uno falso que apunta lo que se le pide.
//
// Por qué hacen falta: el script se lanza a mano contra producción para atender un derecho por correo. Un fallo ahí es
// borrar o entregar los datos de quien no es, dejar a alguien pagando sin cuenta o decirle «borrado» cuando queda algo.
// Qué se prueba:
// - a qué proyecto apunta: se niega sin --proyecto, con un proyecto desconocido, con un demo-… sin los emuladores y con
//   un proyecto real con los emuladores puestos; y la clave de Stripe (ninguna con los emuladores, una «live» solo con
//   producción);
// - exportar: sale todo lo que cuelga de la cuenta (también de una sin ficha y una clave que la app ya no usa), con el
//   `value` como objeto y las marcas de tiempo como texto, y nada de otra cuenta; el archivo no se escribe dentro del
//   repositorio (salvo local/) ni encima de otro;
// - borrar: Stripe antes que nada (solo lo vivo; en deleteAccount «no existe» no frena, en el script sí, salvo que se diga;
//   cualquier otro fallo, o no tener clave, no borra nada), luego todo y la cuenta de Auth, sin tocar las demás; y se
//   comprueba que no queda nada, y que si queda algo se dice;
// - un uid que no es el nombre de un documento (con barras) no se acepta: apuntaría dentro de otra cuenta;
// - la línea de órdenes: sin la confirmación exacta no borra, `--simular` no borra, con la confirmación sí; en
//   producción se pide además el nombre del proyecto;
// - datos huérfanos: salen los users/{uid} sin cuenta de Auth (también los que solo tienen subcolecciones), y no las
//   cuentas normales; también pasados los 100 (el máximo que admite Auth en una pregunta).

const { describe, it, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const c = require("../administracion/cuenta");
const { comprobarSalida, confirmar } = require("../administracion/derechos");
const { PassThrough } = require("node:stream");
const { cancelarSuscripciones, ESTADOS_VIVOS } = require("../borrarCuenta");

const NO_EXISTE = () => Object.assign(new Error("No such customer; a similar object exists in live mode"), { code: "resource_missing" });

const ID_PROYECTO = "demo-rueda-de-platos";
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("Estas pruebas se lanzan con `npm run test:administracion` (necesitan los emuladores de Firestore y Auth).");
}
initializeApp({ projectId: ID_PROYECTO });
const db = getFirestore();
const auth = getAuth();
const SCRIPT = path.join(__dirname, "..", "administracion", "derechos.js");
const RAIZ_REPO = path.resolve(__dirname, "..", "..");

// ---------- Stripe falso ----------
// `suscripciones`: las del cliente (id → estado). `fallo`: un error que lanza cualquier llamada. Apunta lo cancelado.
function stripeFalso({ suscripciones = {}, fallo = null, porId = {} } = {}) {
  const canceladas = [];
  return {
    canceladas,
    subscriptions: {
      list: async ({ customer }) => {
        if (fallo) throw fallo;
        return { data: Object.entries(suscripciones[customer] || {}).map(([id, status]) => ({ id, status })) };
      },
      retrieve: async (id) => {
        if (fallo) throw fallo;
        if (!porId[id]) throw Object.assign(new Error("No such subscription"), { code: "resource_missing" });
        return { id, status: porId[id] };
      },
      cancel: async (id) => {
        canceladas.push(id);
        return { id, status: "canceled" };
      },
    },
  };
}

// ---------- Datos ----------
const clave = (valor) => ({ value: JSON.stringify(valor) });

// Una cuenta con lo que tiene una de verdad: data-v1, un mes del entreno, el buzón de avisos, una firma y, si se pide,
// la ficha con premium. `sinFicha`: como la mayoría de cuentas (users/{uid} no existe, solo sus subcolecciones).
async function crearCuenta(email, { premium = null, sinFicha = false } = {}) {
  const usuario = await auth.createUser({ email, password: "contrasena-de-prueba", emailVerified: true, displayName: "Prueba" });
  const uid = usuario.uid;
  const base = `users/${uid}`;
  if (!sinFicha) {
    await db.doc(base).set({ premium: premium || { active: false }, usoFotos: { mes: "2026-12", n: 2 } });
  }
  await db.doc(`${base}/keys/rueda-de-platos:data-v1`).set(clave({ version: 2, perfil: { peso: 70, nombre: email }, _sellos: { x: 1 } }));
  await db.doc(`${base}/keys/rueda-de-platos:entreno-2026-12-v1`).set(clave({ version: 1, sesiones: [{ id: "s1" }] }));
  await db.doc(`${base}/avisos/push`).set({ pesaje: true, aparatos: [{ token: "t-" + uid }], creado: Timestamp.fromMillis(Date.UTC(2026, 10, 3)) });
  await db.doc(`${base}/consentimientos/salud`).set({ version: "2026-11-10", firmadoEl: Timestamp.fromMillis(Date.UTC(2026, 10, 10, 9, 30)) });
  return uid;
}

async function vaciar() {
  const { users } = await auth.listUsers(1000);
  if (users.length) await auth.deleteUsers(users.map((u) => u.uid));
  for (const ref of await db.collection("users").listDocuments()) await db.recursiveDelete(ref);
}

const existe = async (ruta) => (await db.doc(ruta).get()).exists;
const enAuth = async (uid) => {
  try {
    await auth.getUser(uid);
    return true;
  } catch (e) {
    return false;
  }
};

// Lanza la línea de órdenes con el entorno de los emuladores (o el que se dé) y, si se da, escribe `entrada` en su
// entrada estándar. Devuelve el código de salida y lo que ha escrito.
function lanzar(args, { entrada = null, env = process.env } = {}) {
  return new Promise((resolver, rechazar) => {
    const hijo = spawn(process.execPath, [SCRIPT, ...args], { env, stdio: ["pipe", "pipe", "pipe"] });
    let salida = "";
    let errores = "";
    hijo.stdout.on("data", (d) => (salida += d));
    hijo.stderr.on("data", (d) => (errores += d));
    hijo.on("error", rechazar);
    hijo.on("close", (codigo) => resolver({ codigo, salida, errores }));
    if (entrada !== null) hijo.stdin.write(entrada);
    hijo.stdin.end();
  });
}

const temporal = () => fs.mkdtempSync(path.join(os.tmpdir(), "fooddraft-administracion-"));

// ---------- Adónde se apunta ----------
describe("Destino: a qué proyecto apunta el script", () => {
  const EMULADORES = { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" };

  it("los alias de .firebaserc y los nombres completos", () => {
    assert.deepEqual(c.elegirDestino("dev", {}), { proyecto: "rueda-de-platos-dev", tipo: "pruebas" });
    assert.deepEqual(c.elegirDestino("prod", {}), { proyecto: "rueda-de-platos", tipo: "producción" });
    assert.deepEqual(c.elegirDestino("rueda-de-platos", {}), { proyecto: "rueda-de-platos", tipo: "producción" });
    assert.deepEqual(c.elegirDestino("demo-rueda-de-platos", EMULADORES), { proyecto: "demo-rueda-de-platos", tipo: "emuladores" });
  });

  it("sin --proyecto, o con uno desconocido, no hace nada", () => {
    assert.throws(() => c.elegirDestino(undefined, {}), /Falta --proyecto/);
    assert.throws(() => c.elegirDestino("rueda-de-platos-prod", {}), /desconocido/);
    assert.throws(() => c.elegirDestino("default", {}), /desconocido/);
  });

  it("un demo-… necesita los dos emuladores; un proyecto real, ninguno", () => {
    assert.throws(() => c.elegirDestino("demo-rueda-de-platos", {}), /faltan/);
    assert.throws(() => c.elegirDestino("demo-rueda-de-platos", { FIRESTORE_EMULATOR_HOST: "x" }), /FIREBASE_AUTH_EMULATOR_HOST/);
    assert.throws(() => c.elegirDestino("prod", EMULADORES), /un proyecto real/);
    assert.throws(() => c.elegirDestino("dev", { FIREBASE_AUTH_EMULATOR_HOST: "x" }), /un proyecto real/);
  });

  it("la clave de Stripe: ninguna con los emuladores, «live» solo con producción", () => {
    const emu = { proyecto: "demo-x", tipo: "emuladores" };
    const dev = { proyecto: "rueda-de-platos-dev", tipo: "pruebas" };
    const prod = { proyecto: "rueda-de-platos", tipo: "producción" };
    assert.equal(c.comprobarClaveStripe(undefined, prod), null);
    assert.equal(c.comprobarClaveStripe("", dev), null);
    assert.throws(() => c.comprobarClaveStripe("sk_test_abc", emu), /emuladores/);
    assert.throws(() => c.comprobarClaveStripe("sk_live_abc", dev), /modo real/);
    assert.throws(() => c.comprobarClaveStripe("rk_live_abc", dev), /modo real/);
    assert.throws(() => c.comprobarClaveStripe("pk_test_abc", dev), /no parece/);
    assert.equal(c.comprobarClaveStripe("sk_test_abc", dev), "test");
    assert.equal(c.comprobarClaveStripe("sk_test_abc", prod), "test");
    assert.equal(c.comprobarClaveStripe("sk_live_abc", prod), "live");
  });

  it("qué hay que escribir para borrar: el correo (o el uid), y en producción también el proyecto", () => {
    const prod = { proyecto: "rueda-de-platos", tipo: "producción" };
    const dev = { proyecto: "rueda-de-platos-dev", tipo: "pruebas" };
    const conCorreo = { email: "ana@example.com" };
    assert.deepEqual(c.confirmaciones(dev, conCorreo, "u1").map((x) => x.esperado), ["ana@example.com"]);
    assert.deepEqual(c.confirmaciones(prod, conCorreo, "u1").map((x) => x.esperado), ["ana@example.com", "rueda-de-platos"]);
    assert.deepEqual(c.confirmaciones(prod, null, "u1").map((x) => x.esperado), ["u1", "rueda-de-platos"]);
    assert.deepEqual(c.confirmaciones(dev, { email: null }, "u1").map((x) => x.esperado), ["u1"]);
  });

  it("las preguntas de producción con el lector de verdad: las dos respuestas, por una tubería", async () => {
    const prod = { proyecto: "rueda-de-platos", tipo: "producción" };
    const usuario = { email: "ana@example.com" };
    // Todo de golpe, como llega por una tubería: el lector no puede tragarse la segunda línea al leer la primera.
    const responder = async (texto) => {
      const entrada = new PassThrough();
      entrada.end(texto);
      return confirmar(prod, usuario, "u1", entrada, new PassThrough());
    };
    assert.equal(await responder("ana@example.com\nrueda-de-platos\n"), true);
    assert.equal(await responder("\ufeffana@example.com\r\nrueda-de-platos\r\n"), true);
    assert.equal(await responder("ana@example.com\nrueda-de-platos-dev\n"), false);
    assert.equal(await responder("ana@example.com\n"), false);
    assert.equal(await responder("rueda-de-platos\nana@example.com\n"), false);
    // Respuestas que llegan una a una, con tiempo entre medias (como al teclear).
    const entrada = new PassThrough();
    const resultado = confirmar(prod, usuario, "u1", entrada, new PassThrough());
    entrada.write("ana@example.com\n");
    await new Promise((r) => setTimeout(r, 50));
    entrada.end("rueda-de-platos\n");
    assert.equal(await resultado, true);
  });

  it("un uid tiene que ser el nombre de un documento; un correo, tener forma de correo", () => {
    assert.equal(c.comprobarUid("aB3_x-9"), "aB3_x-9");
    for (const malo of ["", " u1", "u1 ", "u1/keys/rueda-de-platos:data-v1", "/u1", ".", "..", "__u1__", "x".repeat(129), undefined]) {
      assert.throws(() => c.comprobarUid(malo), /no es un uid/, String(malo));
    }
    assert.equal(c.comprobarEmail(" ana@example.com "), "ana@example.com");
    for (const malo of ["ana", "ana@", "@example.com", "ana@example", "a b@example.com", "users/x@example.com"]) {
      assert.throws(() => c.comprobarEmail(malo), /no parece un correo/, malo);
    }
  });

  it("la línea de órdenes se niega a apuntar a producción con los emuladores puestos, sin conectar", async () => {
    const r = await lanzar(["huerfanos", "--proyecto", "prod"]);
    assert.equal(r.codigo, 1);
    assert.match(r.errores, /un proyecto real/);
    const sin = await lanzar(["huerfanos"]);
    assert.equal(sin.codigo, 2);
    assert.match(sin.errores, /Falta --proyecto/);
    const mal = await lanzar(["borrarlo-todo", "--proyecto", "dev"]);
    assert.equal(mal.codigo, 2);
  });
});

// ---------- Lo común de borrar (también deleteAccount) ----------
describe("cancelarSuscripciones (borrarCuenta.js, compartida con deleteAccount)", () => {
  it("cancela todas las vivas del cliente y deja las terminadas", async () => {
    const vivas = Object.fromEntries(ESTADOS_VIVOS.map((e, i) => ["sub_v" + i, e]));
    const stripe = stripeFalso({ suscripciones: { cus_1: { ...vivas, sub_c: "canceled", sub_x: "incomplete_expired" } } });
    const canceladas = await cancelarSuscripciones(stripe, { stripeCustomerId: "cus_1" });
    assert.deepEqual(canceladas.sort(), Object.keys(vivas).sort());
  });

  it("sin cliente, la suscripción guardada; si ya no existe en Stripe, nada que cancelar", async () => {
    const stripe = stripeFalso({ porId: { sub_1: "active" } });
    assert.deepEqual(await cancelarSuscripciones(stripe, { subscriptionId: "sub_1" }), ["sub_1"]);
    assert.deepEqual(await cancelarSuscripciones(stripe, { subscriptionId: "sub_borrada" }), []);
    const sinCliente = stripeFalso({ fallo: Object.assign(new Error("No such customer"), { code: "resource_missing" }) });
    assert.deepEqual(await cancelarSuscripciones(sinCliente, { stripeCustomerId: "cus_x" }), []);
  });

  it("con noExisteEsNada: false (el script), «no existe» se lanza en vez de dar «nada que cancelar»", async () => {
    const sinCliente = stripeFalso({ fallo: NO_EXISTE() });
    await assert.rejects(cancelarSuscripciones(sinCliente, { stripeCustomerId: "cus_x" }, { noExisteEsNada: false }), /similar object/);
    await assert.rejects(cancelarSuscripciones(stripeFalso(), { subscriptionId: "sub_x" }, { noExisteEsNada: false }), /No such/);
    // Lo que sí existe se cancela igual.
    const stripe = stripeFalso({ porId: { sub_1: "past_due" } });
    assert.deepEqual(await cancelarSuscripciones(stripe, { subscriptionId: "sub_1" }, { noExisteEsNada: false }), ["sub_1"]);
  });

  it("cualquier otro fallo de Stripe se lanza", async () => {
    const stripe = stripeFalso({ fallo: Object.assign(new Error("Clave sin permiso"), { code: "permission_error" }) });
    await assert.rejects(cancelarSuscripciones(stripe, { stripeCustomerId: "cus_1" }), /sin permiso/);
  });
});

// ---------- Exportar ----------
describe("Exportar una cuenta", () => {
  beforeEach(vaciar);

  it("sale todo lo que cuelga de la cuenta, legible, y nada de otra", async () => {
    const uid = await crearCuenta("ana@example.com", { premium: { active: true, stripeCustomerId: "cus_ana", updatedAt: Timestamp.fromMillis(Date.UTC(2026, 11, 1)) } });
    const otro = await crearCuenta("otro@example.com");
    // Una clave que la app ya no usa, en texto plano, también sale.
    await db.doc(`users/${uid}/keys/rueda-de-platos:push-token-v1`).set({ value: "token-en-texto" });
    const { usuario } = await c.buscarCuenta(auth, { email: "ana@example.com" });
    const arbol = await c.leerArbol(db, uid);
    const exp = c.armarExportacion({ proyecto: ID_PROYECTO, usuario, uid, arbol, ahora: new Date(Date.UTC(2026, 11, 22)) });

    assert.equal(exp.formato, c.FORMATO);
    assert.equal(exp.exportadoEl, "2026-12-22T00:00:00.000Z");
    assert.equal(exp.cuenta.email, "ana@example.com");
    assert.equal(exp.cuenta.emailVerificado, true);
    assert.deepEqual(exp.cuenta.proveedores, [{ proveedor: "password", uid: "ana@example.com", email: "ana@example.com", nombre: "Prueba", foto: null }]);
    assert.ok(!("passwordHash" in exp.cuenta) && !("passwordSalt" in exp.cuenta));
    assert.equal(exp.ficha.premium.updatedAt, "2026-12-01T00:00:00.000Z");
    assert.deepEqual(Object.keys(exp.documentos), [
      "avisos/push",
      "consentimientos/salud",
      "keys/rueda-de-platos:data-v1",
      "keys/rueda-de-platos:entreno-2026-12-v1",
      "keys/rueda-de-platos:push-token-v1",
    ]);
    assert.equal(exp.documentos["keys/rueda-de-platos:data-v1"].value.perfil.peso, 70);
    assert.equal(exp.documentos["keys/rueda-de-platos:entreno-2026-12-v1"].value.sesiones[0].id, "s1");
    assert.equal(exp.documentos["keys/rueda-de-platos:push-token-v1"].value, "token-en-texto");
    assert.equal(exp.documentos["consentimientos/salud"].firmadoEl, "2026-11-10T09:30:00.000Z");
    assert.equal(exp.avisos.length, 1);
    assert.match(exp.avisos[0], /push-token-v1/);
    assert.ok(!JSON.stringify(exp).includes(otro), "no lleva nada de la otra cuenta");
    assert.ok(!JSON.stringify(exp).includes("otro@example.com"));
  });

  it("una cuenta sin ficha (users/{uid} no existe) sale entera igual", async () => {
    const uid = await crearCuenta("sinficha@example.com", { sinFicha: true });
    assert.equal(await existe(`users/${uid}`), false);
    const arbol = await c.leerArbol(db, uid);
    assert.equal(arbol.ficha, null);
    assert.equal(Object.keys(arbol.documentos).length, 4);
    const exp = c.armarExportacion({ proyecto: ID_PROYECTO, usuario: (await c.buscarCuenta(auth, { uid })).usuario, uid, arbol });
    assert.equal(exp.ficha, null);
    assert.equal(exp.cuenta.uid, uid);
  });

  it("un correo que no existe da un error que dice cómo buscar los huérfanos; un uid sin cuenta, usuario null", async () => {
    await assert.rejects(c.buscarCuenta(auth, { email: "nadie@example.com" }), /huerfanos/);
    assert.deepEqual(await c.buscarCuenta(auth, { uid: "no-existe" }), { uid: "no-existe", usuario: null });
    await assert.rejects(c.buscarCuenta(auth, {}), /uno de los dos/);
    await assert.rejects(c.buscarCuenta(auth, { email: "a@b.c", uid: "x" }), /uno de los dos/);
  });

  it("el archivo: nunca en un repositorio (tampoco en local/), nunca en OneDrive, nunca encima de otro, siempre .json", () => {
    const dir = temporal();
    const sinOneDrive = {};
    assert.equal(comprobarSalida(path.join(dir, "ana.json"), sinOneDrive), path.join(dir, "ana.json"));
    assert.throws(() => comprobarSalida(path.join(RAIZ_REPO, "local", "derechos", "ana.json"), sinOneDrive), /repositorio/);
    assert.throws(() => comprobarSalida(path.join(RAIZ_REPO, "functions", "ana.json"), sinOneDrive), /repositorio/);
    assert.throws(() => comprobarSalida(path.join(RAIZ_REPO, "ana.json"), sinOneDrive), /repositorio/);
    // Otra copia de un repositorio (un worktree, otra carpeta): basta con un .git encima.
    const otraCopia = path.join(dir, "otra-copia");
    fs.mkdirSync(path.join(otraCopia, ".git"), { recursive: true });
    assert.throws(() => comprobarSalida(path.join(otraCopia, "functions", "ana.json"), sinOneDrive), /repositorio/);
    // OneDrive, con cualquiera de sus tres variables y sin distinguir mayúsculas en Windows.
    const nube = path.join(dir, "OneDrive");
    for (const variable of ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"]) {
      assert.throws(() => comprobarSalida(path.join(nube, "Escritorio", "ana.json"), { [variable]: nube }), /OneDrive/, variable);
    }
    if (process.platform === "win32") {
      assert.throws(() => comprobarSalida(path.join(nube.toUpperCase(), "ana.json"), { OneDrive: nube }), /OneDrive/);
    }
    assert.equal(comprobarSalida(path.join(dir, "OneDrivePeroNo", "ana.json"), { OneDrive: nube }), path.join(dir, "OneDrivePeroNo", "ana.json"));
    assert.throws(() => comprobarSalida(path.join(dir, "ana.txt"), sinOneDrive), /\.json/);
    assert.throws(() => comprobarSalida(undefined, sinOneDrive), /Falta --salida/);
    fs.writeFileSync(path.join(dir, "ya.json"), "{}");
    assert.throws(() => comprobarSalida(path.join(dir, "ya.json"), sinOneDrive), /ya existe/);
  });

  it("la línea de órdenes escribe el archivo y no lo repite encima", async () => {
    const uid = await crearCuenta("bea@example.com");
    const archivo = path.join(temporal(), "bea.json");
    const r = await lanzar(["exportar", "--proyecto", ID_PROYECTO, "--email", "bea@example.com", "--salida", archivo]);
    assert.equal(r.codigo, 0, r.errores);
    assert.match(r.salida, /Escrito/);
    const leido = JSON.parse(fs.readFileSync(archivo, "utf8"));
    assert.equal(leido.uid, uid);
    assert.equal(Object.keys(leido.documentos).length, 4);
    const otra = await lanzar(["exportar", "--proyecto", ID_PROYECTO, "--email", "bea@example.com", "--salida", archivo]);
    assert.equal(otra.codigo, 2);
    assert.match(otra.errores, /ya existe/);
  });
});

// ---------- Borrar ----------
describe("Borrar una cuenta", () => {
  beforeEach(vaciar);

  it("cancela lo vivo en Stripe, borra todo y la cuenta de Auth, y no toca las demás", async () => {
    const uid = await crearCuenta("carla@example.com", { premium: { active: true, stripeCustomerId: "cus_carla", subscriptionId: "sub_1" } });
    const otro = await crearCuenta("otra@example.com");
    const stripe = stripeFalso({ suscripciones: { cus_carla: { sub_1: "active", sub_0: "canceled" } } });
    const hecho = await c.borrarCuenta({ db, auth, stripe, uid });
    assert.deepEqual(hecho.canceladas, ["sub_1"]);
    assert.equal(hecho.habiaCuenta, true);
    assert.deepEqual(hecho.queda, { ficha: false, subcolecciones: [], cuenta: false, nada: true });
    assert.equal(await existe(`users/${uid}/keys/rueda-de-platos:data-v1`), false);
    assert.equal(await existe(`users/${otro}/keys/rueda-de-platos:data-v1`), true);
    assert.equal(await existe(`users/${otro}`), true);
    assert.equal(await enAuth(otro), true);
  });

  it("si Stripe falla, o no hay clave de Stripe, no se borra nada", async () => {
    const uid = await crearCuenta("dani@example.com", { premium: { active: true, stripeCustomerId: "cus_dani" } });
    const roto = stripeFalso({ fallo: Object.assign(new Error("Stripe no contesta"), { code: "api_connection_error" }) });
    await assert.rejects(c.borrarCuenta({ db, auth, stripe: roto, uid }), (err) => err.codigo === "stripe" && /no se ha borrado nada/.test(err.message));
    await assert.rejects(c.borrarCuenta({ db, auth, stripe: null, uid }), (err) => err.codigo === "falta-stripe");
    assert.equal(await existe(`users/${uid}`), true);
    assert.equal(await existe(`users/${uid}/keys/rueda-de-platos:data-v1`), true);
    assert.equal(await enAuth(uid), true);
  });

  it("si Stripe dice «no existe» (clave del otro modo u otra cuenta), no se borra nada salvo que se diga", async () => {
    const uid = await crearCuenta("hector@example.com", { premium: { active: true, stripeCustomerId: "cus_hector" } });
    const otraClave = stripeFalso({ fallo: NO_EXISTE() });
    await assert.rejects(
      c.borrarCuenta({ db, auth, stripe: otraClave, uid }),
      (err) => err.codigo === "stripe-no-existe" && /cus_hector/.test(err.message) && /no se ha borrado nada/.test(err.message)
    );
    assert.equal(await existe(`users/${uid}`), true);
    assert.equal(await enAuth(uid), true);
    const hecho = await c.borrarCuenta({ db, auth, stripe: otraClave, uid, stripeNoExiste: true });
    assert.deepEqual(hecho.canceladas, []);
    assert.equal(hecho.queda.nada, true);
  });

  it("leer las suscripciones (lo que enseña --simular con clave) no cancela nada y para si no existen", async () => {
    const stripe = stripeFalso({ suscripciones: { cus_1: { sub_a: "active", sub_b: "canceled" } }, porId: { sub_z: "unpaid" } });
    assert.deepEqual(await c.leerSuscripciones(stripe, { stripeCustomerId: "cus_1" }), [
      { id: "sub_a", estado: "active", viva: true },
      { id: "sub_b", estado: "canceled", viva: false },
    ]);
    assert.deepEqual(await c.leerSuscripciones(stripe, { subscriptionId: "sub_z" }), [{ id: "sub_z", estado: "unpaid", viva: true }]);
    assert.deepEqual(stripe.canceladas, []);
    await assert.rejects(c.leerSuscripciones(stripeFalso({ fallo: NO_EXISTE() }), { stripeCustomerId: "cus_1" }), (err) => err.codigo === "stripe-no-existe");
    await assert.rejects(c.leerSuscripciones(stripe, { subscriptionId: "sub_nada" }), (err) => err.codigo === "stripe-no-existe");
  });

  it("si queda algo, se dice: la cuenta de Auth, una subcolección", async () => {
    const uid = await crearCuenta("ivan@example.com", { sinFicha: true });
    assert.deepEqual(await c.queQueda(db, auth, uid), { ficha: false, subcolecciones: ["avisos", "consentimientos", "keys"], cuenta: true, nada: false });
    // Un Auth que no borra (un fallo que no da error): el resultado no puede decir «no queda nada».
    const authQueNoBorra = { deleteUser: async () => {}, getUser: (u) => auth.getUser(u) };
    const hecho = await c.borrarCuenta({ db, auth: authQueNoBorra, stripe: null, uid });
    assert.deepEqual(hecho.queda, { ficha: false, subcolecciones: [], cuenta: true, nada: false });
    await db.doc(`users/${uid}/keys/rueda-de-platos:data-v1`).set(clave({ version: 2 }));
    await auth.deleteUser(uid);
    assert.deepEqual(await c.queQueda(db, auth, uid), { ficha: false, subcolecciones: ["keys"], cuenta: false, nada: false });
  });

  it("un --uid con barras no toca la cuenta a la que apunta", async () => {
    const uid = await crearCuenta("julia@example.com");
    const ruta = `${uid}/keys/rueda-de-platos:data-v1`;
    const r = await lanzar(["borrar", "--proyecto", ID_PROYECTO, "--uid", ruta], { entrada: ruta + "\n" });
    assert.equal(r.codigo, 2);
    assert.match(r.errores, /no es un uid/);
    const exp = await lanzar(["exportar", "--proyecto", ID_PROYECTO, "--uid", ruta, "--salida", path.join(temporal(), "x.json")]);
    assert.equal(exp.codigo, 2);
    assert.equal(await existe(`users/${uid}/keys/rueda-de-platos:data-v1`), true);
  });

  it("sin nada de Stripe guardado no hace falta clave; una cuenta sin ficha se borra entera", async () => {
    const uid = await crearCuenta("eva@example.com", { sinFicha: true });
    const hecho = await c.borrarCuenta({ db, auth, stripe: null, uid });
    assert.deepEqual(hecho.canceladas, []);
    assert.equal(hecho.queda.nada, true);
  });

  it("línea de órdenes: --simular no borra; una confirmación que no coincide, tampoco; la buena, sí", async () => {
    const uid = await crearCuenta("fran@example.com");
    const base = ["borrar", "--proyecto", ID_PROYECTO, "--email", "fran@example.com"];

    const simulado = await lanzar([...base, "--simular"]);
    assert.equal(simulado.codigo, 0, simulado.errores);
    assert.match(simulado.salida, /no se ha borrado nada/);
    assert.equal(await enAuth(uid), true);

    for (const entrada of ["", "Fran@example.com\n", "fran@example.co\n", "si\n"]) {
      const r = await lanzar(base, { entrada });
      assert.equal(r.codigo, 3, `«${entrada}»: ${r.salida}${r.errores}`);
      assert.match(r.salida, /no se ha borrado nada/);
    }
    assert.equal(await enAuth(uid), true);
    assert.equal(await existe(`users/${uid}/keys/rueda-de-platos:data-v1`), true);

    const r = await lanzar(base, { entrada: "fran@example.com\n" });
    assert.equal(r.codigo, 0, r.salida + r.errores);
    assert.match(r.salida, /no queda nada/);
    assert.match(r.salida, /Para el registro/);
    assert.equal(await enAuth(uid), false);
    assert.equal(await existe(`users/${uid}`), false);
    assert.deepEqual((await db.doc(`users/${uid}`).listCollections()).length, 0);
  });

  it("línea de órdenes: con datos de Stripe y sin clave, se para antes de preguntar", async () => {
    const uid = await crearCuenta("gema@example.com", { premium: { active: true, stripeCustomerId: "cus_gema" } });
    const r = await lanzar(["borrar", "--proyecto", ID_PROYECTO, "--email", "gema@example.com"], { entrada: "gema@example.com\n" });
    assert.equal(r.codigo, 1);
    assert.match(r.salida, /STRIPE_SECRET_KEY/);
    assert.doesNotMatch(r.salida, /escribe el correo/);
    assert.equal(await enAuth(uid), true);
    // Con una clave de verdad en los emuladores, ni lo intenta.
    const conClave = await lanzar(["borrar", "--proyecto", ID_PROYECTO, "--email", "gema@example.com"], {
      entrada: "gema@example.com\n",
      env: { ...process.env, STRIPE_SECRET_KEY: "sk_test_abc" },
    });
    assert.equal(conClave.codigo, 1);
    assert.match(conClave.errores, /emuladores/);
    assert.equal(await enAuth(uid), true);
  });
});

// ---------- Datos huérfanos ----------
describe("Datos huérfanos", () => {
  before(vaciar);

  it("salen los users/{uid} sin cuenta de Auth, y se borran con --uid escribiendo el uid", async () => {
    const normal = await crearCuenta("hugo@example.com");
    const conFicha = await crearCuenta("ines@example.com");
    const sinFicha = await crearCuenta("juan@example.com", { sinFicha: true });
    // Borrados desde la consola: fuera de Auth, los datos se quedan (R27).
    await auth.deleteUser(conFicha);
    await auth.deleteUser(sinFicha);

    const { revisadas, huerfanos } = await c.buscarHuerfanos({ db, auth });
    assert.equal(revisadas, 3);
    assert.deepEqual(huerfanos.map((h) => h.uid).sort(), [conFicha, sinFicha].sort());
    assert.deepEqual(huerfanos.find((h) => h.uid === sinFicha).subcolecciones, ["avisos", "consentimientos", "keys"]);

    const lista = await lanzar(["huerfanos", "--proyecto", ID_PROYECTO]);
    assert.equal(lista.codigo, 0, lista.errores);
    assert.match(lista.salida, new RegExp(sinFicha));
    assert.doesNotMatch(lista.salida, new RegExp(normal));

    // Exportar un huérfano por uid también funciona (y lo dice).
    const archivo = path.join(temporal(), "huerfano.json");
    const exp = await lanzar(["exportar", "--proyecto", ID_PROYECTO, "--uid", sinFicha, "--salida", archivo]);
    assert.equal(exp.codigo, 0, exp.errores);
    const leido = JSON.parse(fs.readFileSync(archivo, "utf8"));
    assert.equal(leido.cuenta, null);
    assert.match(leido.avisos.join(" "), /sin cuenta/);

    const mal = await lanzar(["borrar", "--proyecto", ID_PROYECTO, "--uid", sinFicha], { entrada: "hugo@example.com\n" });
    assert.equal(mal.codigo, 3);
    const bien = await lanzar(["borrar", "--proyecto", ID_PROYECTO, "--uid", sinFicha], { entrada: sinFicha + "\n" });
    assert.equal(bien.codigo, 0, bien.salida + bien.errores);
    assert.match(bien.salida, /ya no existía/);
    const despues = await c.buscarHuerfanos({ db, auth });
    assert.deepEqual(despues.huerfanos.map((h) => h.uid), [conFicha]);

    // Un uid sin cuenta ni datos: nada que borrar, y lo dice.
    const nada = await lanzar(["borrar", "--proyecto", ID_PROYECTO, "--uid", "inventado"], { entrada: "inventado\n" });
    assert.equal(nada.codigo, 1);
    assert.match(nada.errores, /nada que borrar/);
  });

  it("pasados los 100 (lo más que Auth contesta de una vez), no se salta ninguno ni da por huérfano a nadie con cuenta", async () => {
    await vaciar();
    const conCuenta = await crearCuenta("kike@example.com");
    const lote = db.batch();
    for (let i = 0; i < 150; i++) lote.set(db.doc(`users/sin-cuenta-${String(i).padStart(3, "0")}`), { usoFotos: { n: i } });
    await lote.commit();
    const { revisadas, huerfanos } = await c.buscarHuerfanos({ db, auth });
    assert.equal(revisadas, 151);
    assert.equal(huerfanos.length, 150);
    assert.ok(!huerfanos.some((h) => h.uid === conCuenta));
  });
});
