// Pruebas del registro de errores (registrarError.js) y de los dos ajustes que lo acompañan para que las alertas no
// manden correos de más: el webhook de Stripe sin firma y un aparato suelto al que no llega un aviso.
//
// Se ejecutan con `npm run test:errores` desde `functions/`, sin emulador ni red: Firestore, FCM, App Check y Auth se
// sustituyen por unos falsos.
//
// Lo que se mira es **la línea de verdad**, la que Google Cloud guardaría: la librería escribe cada una como un JSON en
// la consola, así que la consola se cambia por una lista antes de cargarla. Mirar solo con qué se llama al `logger` no
// vería lo que la propia librería añade o escribe por su cuenta.

const { describe, it, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { registerHooks } = require("node:module");
const { pathToFileURL } = require("node:url");

let salida = [];
for (const metodo of ["debug", "info", "log", "warn", "error"]) {
  console[metodo] = (...textos) => { salida.push(textos.map(String).join(" ")); };
}
const lineas = () => salida.map((texto) => JSON.parse(texto));
const deGravedad = (gravedad) => lineas().filter((l) => l.severity === gravedad);

process.env.GCLOUD_PROJECT = "demo-rueda-de-platos";
process.env.STRIPE_SECRET_KEY = "sk_test_de_mentira";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_de_mentira";

// `index.js` y no cada archivo: es lo que se despliega, con su `setGlobalOptions` y su `initializeApp`.
const funciones = require("../index.js");
const { LINEAS_POR_HORA } = require("../registrarError");
const { getAppCheck } = require("firebase-admin/app-check");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const Stripe = require("stripe");
// El servidor web que usan por dentro las funciones: viene con firebase-functions.
const express = require("express");

// Un aviso como los que mandará la app, con todos sus campos.
const AVISO = {
  codigo: "motor.apartado",
  causa: "permission-denied",
  operacion: "ponerPesada",
  lugar: "ui/menu/compra.jsx:120:14",
  publicacion: "2026-12-23T09:59:53Z",
  navegador: "chrome 143",
  sistema: "android",
  instalada: true,
};
const CAMPOS = Object.keys(AVISO);

const registrar = (data, resto = {}) => funciones.registrarError.run({ data, rawRequest: {}, ...resto });
const loRechaza = (data) => assert.rejects(() => registrar(data), { code: "invalid-argument" });

// Cada prueba, en una hora distinta: la función lleva la cuenta de las líneas por hora en su memoria.
let hora = Date.parse("2026-12-23T10:00:00Z");
before(() => mock.timers.enable({ apis: ["Date"], now: hora }));
after(() => mock.timers.reset());
beforeEach(() => {
  hora += 60 * 60 * 1000;
  mock.timers.setTime(hora);
  salida = [];
});

describe("registrarError: qué escribe", () => {
  it("un aviso completo es una sola línea WARNING con sus campos aparte, y no contesta nada", async () => {
    assert.equal(await registrar(AVISO), null);
    assert.deepEqual(lineas(), [{
      severity: "WARNING",
      message: "Error de la app: motor.apartado (permission-denied)",
      tipo: "error-app",
      ...AVISO,
    }]);
  });

  it("con solo el código basta, y sin causa el mensaje no lleva paréntesis", async () => {
    await registrar({ codigo: "prueba.manual" });
    assert.deepEqual(lineas(), [
      { severity: "WARNING", message: "Error de la app: prueba.manual", tipo: "error-app", codigo: "prueba.manual" },
    ]);
  });

  it("los campos que no conoce se tiran, también los que cambiarían la línea (gravedad, mensaje, tipo)", async () => {
    await registrar({ ...AVISO, mensaje: "Lentejas", uid: "abc", pila: "x", tipo: "otro", severity: "ERROR", message: "Peso 72,5" });
    assert.deepEqual(lineas(), [{
      severity: "WARNING",
      message: "Error de la app: motor.apartado (permission-denied)",
      tipo: "error-app",
      ...AVISO,
    }]);
  });

  it("un código que no conoce, con su forma, se escribe igual: añadir uno en la app no obliga a desplegar", async () => {
    await registrar({ codigo: "algoNuevo.queFalla", causa: "motivoNuevo", operacion: "operacionNueva" });
    assert.equal(lineas()[0].message, "Error de la app: algoNuevo.queFalla (motivoNuevo)");
    assert.equal(lineas()[0].operacion, "operacionNueva");
  });
});

describe("registrarError: la forma de cada campo", () => {
  // Lo que cada campo tiene que dejar pasar: los ejemplos del diseño, los de los extremos y los casos raros reales.
  const VALEN = {
    codigo: ["motor.apartado", "app.excepcion", "cuenta.leerFirmas", "registro.codigoDesconocido"],
    causa: [
      "permission-denied", "unavailable", "auth/network-request-failed", "appCheck/recaptcha-error", "app-check/throttled",
      "vieja", "malFormada", "otra", "TypeError", "Error", "URIError", "DOMException", "QuotaExceededError",
    ],
    operacion: ["ponerPesada", "importar", "quitarAlimentoConDespensa", "pasarComidasAMeses", `poner${"a".repeat(22)}`],
    lugar: [
      "ui/menu/compra.jsx:120:14", "ui/cuerpo/graficas.jsx", "logica/i18n.js:1:999999", "app.jsx:3", "cargador-ui.js:200:7",
      "auth-bootstrap.jsx:3:9",
    ],
    publicacion: ["2026-12-23T09:59:53Z", "2027-01-01T00:00:00Z", "2028-10-31T23:59:59Z"],
    navegador: ["chrome 143", "safari 0", "otro 999", "samsung", "edge 7", "firefox 140"],
    sistema: ["android", "ios", "windows", "mac", "linux", "otro"],
    instalada: [true, false],
  };
  // Lo que no puede pasar en ninguno: un texto escrito por una persona, un peso, un uid, un correo, una ruta con el uid,
  // otro tipo de dato, vacío, con un salto de línea detrás y enorme.
  const UID = "Zk3pQ9sLx2VbN7mTfR4wYc8HdJ61";
  const NUNCA = [
    "Lentejas con chorizo", "Cena: 72,5 kg", "72.5", 72.5, UID, "ana@ejemplo.com", `users/${UID}/keys/rueda-de-platos:data-v1`,
    "Mozilla/5.0 (Linux; Android 14)", "", " ", null, 0, {}, [], ["motor.apartado"], { codigo: "motor.apartado" }, "a".repeat(5000),
    `motor.${"a".repeat(5000)}`,
  ];
  // Y lo que casi tiene la forma de cada uno.
  const CASI = {
    codigo: ["motor", "motor.", ".apartado", "motor.apartado.otro", "Motor.apartado", "motor.apartado\n", "motor.peso72", "motor.lomoAñejo"],
    causa: ["permission denied", "auth/", "/denied", "a/b/c", "permission-denied\n", "Lentejas", "TypeError: 72 kg", "peso-72", "-a", "a-"],
    operacion: ["ponerPesada(72)", "poner-pesada", "PonerPesada", "ponerPesada\n", "ponerPESADA", "ponerPESada", `poner${"a".repeat(23)}`, "abCdEfGhIjKlMnOpQrStUvWxYzab"],
    lugar: [
      "https://pablodiazblanco.github.io/Rueda-de-platos/ui/menu/compra.jsx:120:14", "/ui/menu/compra.jsx", "../secreto.js",
      "ui/menu/compra.jsx:120:14:3", "ui/menu/compra.jsx:", "ui/menu/compra", "ui/menu/compra.jsx?uid=1", "otra/carpeta.js:1:1",
      "ui/menu/compra.jsx:1234567", "ui/Menu/compra.jsx", "<anonymous>:3:9", "ui//compra.jsx",
      // Los del período, ni con línea ni sin ella.
      "logica/periodo.js:10:2", "logica/periodo.js", "ui/cuerpo/periodo.jsx:12:3", "ui/cuerpo/periodo.jsx",
    ],
    publicacion: [
      "2026-12-23", "2026-12-23T09:59:53", "2026-12-23T09:59:53.000Z", "2026-13-01T00:00:00Z", "2026-12-32T00:00:00Z",
      "2026-12-23T24:00:00Z", "1990-04-02T00:00:00Z", "2026-12-23T09:59:53+01:00",
    ],
    navegador: ["chrome 1430", "chrome 143.0", "opera 100", "chrome  143", "Chrome 143", "143"],
    sistema: ["Android", "android 14", "windows 11", "chromeos"],
    instalada: ["true", 1, 0, "sí"],
  };

  for (const campo of CAMPOS) {
    it(`${campo}: deja pasar lo suyo`, async () => {
      for (const valor of VALEN[campo]) {
        salida = [];
        await registrar({ codigo: "motor.apartado", [campo]: valor });
        assert.equal(lineas()[0][campo], valor, JSON.stringify(valor));
      }
    });

    it(`${campo}: con un texto, un peso o un uid (o casi su forma), la línea no lo lleva`, async () => {
      for (const valor of [...NUNCA, ...CASI[campo]]) {
        salida = [];
        if (campo === "codigo") {
          // Sin un código válido no hay línea ninguna, y la respuesta tampoco repite lo recibido.
          await loRechaza({ ...AVISO, codigo: valor });
          assert.deepEqual(salida, [], JSON.stringify(valor));
          continue;
        }
        await registrar({ ...AVISO, [campo]: valor });
        const { [campo]: quitado, ...losDemas } = AVISO;
        assert.deepEqual(lineas(), [{
          severity: "WARNING",
          message: campo === "causa" ? "Error de la app: motor.apartado" : "Error de la app: motor.apartado (permission-denied)",
          tipo: "error-app",
          ...losDemas,
        }], `${JSON.stringify(valor)} en vez de ${quitado}`);
      }
    });
  }

  // Los nombres de arriba están escritos a mano; estos salen del motor de la app. Si una operación nueva no tuviera la
  // forma que se espera aquí, su aviso llegaría sin decir cuál era, y nadie lo notaría hasta necesitarlo.
  it("codigo, operacion y causa: dejan pasar todos los códigos y las causas de la app y todas las operaciones y los motivos del motor", async () => {
    // Los módulos de logica/ se importan entre sí por su nombre corto, que en la app resuelve el importmap. Solo para esta
    // prueba: las funciones nunca importan nada de la app.
    const LOGICA = path.join(__dirname, "..", "..", "logica");
    const ganchos = registerHooks({
      resolve(nombre, contexto, siguiente) {
        const archivo = path.join(LOGICA, `${nombre}.js`);
        if (!/^[a-z0-9-]+$/.test(nombre) || !fs.existsSync(archivo)) return siguiente(nombre, contexto);
        return { url: pathToFileURL(archivo).href, format: "module", shortCircuit: true };
      },
    });
    const { AREAS_DEL_MOTOR } = await import("sincro-registro");
    const { MOTIVOS } = await import("sincro-operaciones");
    const { CODIGOS, CAUSAS } = await import("registro-errores");
    ganchos.deregister();
    const operaciones = AREAS_DEL_MOTOR.flatMap((area) => Object.keys(area.operaciones || {}));
    assert.ok(operaciones.length > 50 && operaciones.includes("pasarComidasAMeses"), "no se han encontrado las operaciones del motor");
    for (const operacion of operaciones) await registrar({ codigo: "motor.apartado", operacion });
    assert.deepEqual(lineas().map((l) => l.operacion), operaciones);
    salida = [];
    for (const causa of Object.values(MOTIVOS)) await registrar({ codigo: "motor.apartado", causa });
    assert.deepEqual(lineas().map((l) => l.causa), Object.values(MOTIVOS));

    // Un código que no cupiera perdería el aviso entero, no solo un campo.
    salida = [];
    const codigos = Object.keys(CODIGOS);
    assert.ok(codigos.length > 25 && codigos.includes("motor.apartado"), "no se han encontrado los códigos de la app");
    for (const codigo of codigos) await registrar({ codigo });
    assert.deepEqual(lineas().map((l) => l.codigo), codigos);
    // A la hora siguiente: con las causas, en esta se pasaría del límite de 200 líneas.
    hora += 60 * 60 * 1000;
    mock.timers.setTime(hora);
    salida = [];
    assert.ok(CAUSAS.length > 100, "no se han encontrado las causas de la app");
    for (const causa of CAUSAS) await registrar({ codigo: "motor.apartado", causa });
    assert.deepEqual(lineas().map((l) => l.causa), CAUSAS);
  });

  it("sin nada, o con algo que no es un aviso, no escribe nada", async () => {
    for (const data of [null, undefined, "motor.apartado", 7, [], [AVISO], {}, { causa: "vieja" }]) await loRechaza(data);
    assert.deepEqual(salida, []);
  });
});

describe("registrarError: el límite por hora", () => {
  it("200 líneas, después una sola ERROR («Registro de errores lleno»), y a la hora siguiente vuelve a escribir", async () => {
    assert.equal(LINEAS_POR_HORA, 200);
    for (let i = 0; i < 200; i++) await registrar(AVISO);
    assert.equal(deGravedad("WARNING").length, 200);
    assert.equal(deGravedad("ERROR").length, 0);

    // Quien llama no nota nada: no es un fallo suyo.
    for (let i = 0; i < 50; i++) assert.equal(await registrar(AVISO), null);
    assert.equal(deGravedad("WARNING").length, 200);
    const llenas = deGravedad("ERROR");
    assert.equal(llenas.length, 1);
    assert.match(llenas[0].message, /Registro de errores lleno/);
    // Sin `tipo`: es de la alerta del servidor, no de la de la app.
    assert.equal("tipo" in llenas[0], false);

    // Un minuto antes de acabar la hora sigue llena; en la hora siguiente, no.
    mock.timers.setTime(hora + 59 * 60 * 1000);
    await registrar(AVISO);
    assert.equal(salida.length, 201);
    hora += 60 * 60 * 1000;
    mock.timers.setTime(hora);
    await registrar(AVISO);
    assert.equal(deGravedad("WARNING").length, 201);
    assert.equal(deGravedad("ERROR").length, 1);
  });

  it("un aviso rechazado no gasta línea", async () => {
    for (let i = 0; i < 300; i++) await loRechaza({ codigo: "Lentejas con chorizo" });
    await registrar(AVISO);
    assert.deepEqual(lineas().map((l) => l.severity), ["WARNING"]);
  });
});

// Con un servidor de verdad en este ordenador, como lo monta Google: lo que hace la librería antes de llegar a la función
// (App Check, la sesión) y lo que escribe por su cuenta también cuenta.
describe("Por la red", () => {
  let servidor;
  let base;
  before(async () => {
    const app = express();
    // Como el de Google: con esto, `req.ip` es la dirección de quien llama y no la de este ordenador. Sin él, la prueba de
    // que la IP no se escribe pasaría aunque se escribiera.
    app.enable("trust proxy");
    app.use(express.json({ verify: (req, res, crudo) => { req.rawBody = crudo; } }));
    for (const nombre of ["registrarError", "stripeWebhook"]) app.all(`/${nombre}`, funciones[nombre]);
    await new Promise((listo) => { servidor = app.listen(0, "127.0.0.1", listo); });
    base = `http://127.0.0.1:${servidor.address().port}`;
    getAppCheck().verifyToken = async (token) => {
      if (token !== "app-check-bueno") throw new Error("token de App Check no válido");
      return { appId: "app", token: {} };
    };
    getAuth().verifyIdToken = async () => ({ uid: "uid-marcado", email: "correo-marcado@ejemplo.com" });
  });
  after(() => new Promise((listo) => {
    servidor.close(listo);
    servidor.closeAllConnections();
  }));

  const pedir = (nombre, { cabeceras = {}, cuerpo, metodo = "POST" } = {}) =>
    fetch(`${base}/${nombre}`, { method: metodo, headers: { "Content-Type": "application/json", ...cabeceras }, body: cuerpo });
  const CON_APP_CHECK = { "X-Firebase-AppCheck": "app-check-bueno" };

  it("con App Check y sin sesión, llega", async () => {
    const respuesta = await pedir("registrarError", { cabeceras: CON_APP_CHECK, cuerpo: JSON.stringify({ data: AVISO }) });
    assert.equal(respuesta.status, 200);
    assert.deepEqual(await respuesta.json(), { result: null });
    assert.deepEqual(deGravedad("WARNING").map((l) => l.codigo), ["motor.apartado"]);
  });

  it("sin App Check, o con uno malo, 401 y ninguna línea de error de la app", async () => {
    for (const cabeceras of [{}, { "X-Firebase-AppCheck": "inventado" }]) {
      const respuesta = await pedir("registrarError", { cabeceras, cuerpo: JSON.stringify({ data: AVISO }) });
      assert.equal(respuesta.status, 401);
    }
    assert.equal(lineas().filter((l) => l.tipo === "error-app").length, 0);
    // Tampoco una ERROR: un robot sin App Check no manda correos.
    assert.equal(deGravedad("ERROR").length, 0);
  });

  it("ni la sesión, ni las cabeceras, ni lo recibido llegan a ninguna línea, aunque los manden", async () => {
    const respuesta = await pedir("registrarError", {
      cabeceras: {
        ...CON_APP_CHECK,
        Authorization: "Bearer sesion-marcada",
        "User-Agent": "navegador-marcado",
        "X-Forwarded-For": "203.0.113.77",
        Referer: "https://pagina-marcada.example/",
      },
      cuerpo: JSON.stringify({ data: { ...AVISO, lugar: "users/uid-marcado", mensaje: "texto-marcado", pila: { dentro: "texto-marcado" } } }),
    });
    assert.equal(respuesta.status, 200);
    const { lugar, ...losDemas } = AVISO;
    assert.deepEqual(lineas().filter((l) => l.tipo), [{
      severity: "WARNING", message: "Error de la app: motor.apartado (permission-denied)", tipo: "error-app", ...losDemas,
    }], `sin ${lugar}, que no tenía su forma`);
    // Todo lo escrito, también lo que escribe la librería, y no solo la línea de la función.
    assert.doesNotMatch(salida.join("\n"), /marcad|203\.0\.113|app-check-bueno/);
  });

  // La librería escribe por su cuenta lo que no entiende, y casi siempre antes de mirar App Check. Con cualquiera de estos
  // cuerpos salía lo recibido en el registro, a veces como si fuera un error de la app o del servidor.
  it("un cuerpo mal hecho, con App Check o sin él, no deja nada de lo recibido en ninguna línea ni manda correo", async () => {
    const marcado = { tipo: "error-app", codigo: "falso.robot", mensaje: "texto-marcado" };
    const cuerpos = {
      "sin el data": marcado,
      "con campos de más": { data: AVISO, "campo-marcado": 1, tipo: "error-app" },
      "con un @type": { data: { "@type": "tipo-marcado", ...marcado, codigo: "texto-marcado" } },
      "con un @type dentro": { data: { codigo: "texto-marcado", dentro: { "@type": "tipo-marcado", ...marcado } } },
      "una lista": ["texto-marcado"],
      "data es un texto": { data: "texto-marcado" },
      "nada": {},
    };
    for (const cabeceras of [{}, CON_APP_CHECK]) {
      for (const [cual, cuerpo] of Object.entries(cuerpos)) {
        salida = [];
        const respuesta = await pedir("registrarError", { cabeceras, cuerpo: JSON.stringify(cuerpo) });
        // Un aviso bueno con campos de más se escribe, limpio, si viene de la app.
        const seEscribe = cual === "con campos de más" && cabeceras === CON_APP_CHECK;
        assert.equal(respuesta.status, cabeceras !== CON_APP_CHECK ? 401 : seEscribe ? 200 : 400, cual);
        assert.equal(lineas().filter((l) => l.tipo === "error-app").length, seEscribe ? 1 : 0, cual);
        assert.equal(deGravedad("ERROR").length, 0, cual);
        assert.doesNotMatch(salida.join("\n"), /marcad|falso/, cual);
      }
    }
    // Muchas listas una dentro de otra agotaban la pila de la librería: un 500 y una ERROR.
    salida = [];
    const hondo = `{"data":{"codigo":"motor.apartado","dentro":${"[".repeat(9000)}${"]".repeat(9000)}}}`;
    assert.equal((await pedir("registrarError", { cabeceras: CON_APP_CHECK, cuerpo: hondo })).status, 200);
    assert.equal(deGravedad("ERROR").length, 0);
  });

  it("la pregunta previa del navegador (CORS) se contesta y no escribe nada", async () => {
    const respuesta = await fetch(`${base}/registrarError`, {
      method: "OPTIONS",
      headers: { Origin: "https://ejemplo.test", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type,x-firebase-appcheck" },
    });
    assert.equal(respuesta.status, 204);
    assert.ok(respuesta.headers.get("access-control-allow-origin"));
    assert.deepEqual(salida, []);
  });

  it("un aviso sin forma: 400, sin repetir lo recibido", async () => {
    const respuesta = await pedir("registrarError", { cabeceras: CON_APP_CHECK, cuerpo: JSON.stringify({ data: { codigo: "texto-marcado" } }) });
    assert.equal(respuesta.status, 400);
    assert.doesNotMatch(await respuesta.text(), /marcado/);
    assert.doesNotMatch(salida.join("\n"), /marcado/);
    assert.equal(deGravedad("ERROR").length, 0);
  });

  // El filtro de la alerta «Falla el servidor» quita este mensaje. Si una versión nueva de firebase-functions lo cambiara,
  // cualquier robot mandaría un correo: esta prueba lo diría antes. (El texto está también en documentacion/backend.md.)
  it("abrir la dirección en el navegador deja el mensaje que quita el filtro de la alerta, y ninguna otra ERROR", async () => {
    const respuesta = await fetch(`${base}/registrarError`);
    assert.equal(respuesta.status, 400);
    const errores = deGravedad("ERROR");
    assert.equal(errores.length, 1);
    assert.ok(errores[0].message.includes("Invalid request, unable to process."));
  });

  describe("El webhook de Stripe", () => {
    const cuerpo = JSON.stringify({ id: "evt_1", object: "event", type: "un.aviso.que.no.se.atiende", data: { object: {} } });

    it("sin la cabecera de la firma no es Stripe: 400 y WARNING, sin correo", async () => {
      for (const peticion of [{ cuerpo }, { metodo: "GET" }, { cuerpo, cabeceras: { "stripe-signature": "" } }]) {
        salida = [];
        const respuesta = await pedir("stripeWebhook", peticion);
        assert.equal(respuesta.status, 400);
        assert.deepEqual(lineas().map((l) => l.severity), ["WARNING"]);
        assert.match(lineas()[0].message, /sin firma/);
      }
    });

    it("con la firma mal (puede ser el secreto equivocado): 400 y ERROR", async () => {
      const deOtroSecreto = Stripe.webhooks.generateTestHeaderString({ payload: cuerpo, secret: "whsec_otro", timestamp: Math.floor(hora / 1000) });
      for (const firma of ["t=1,v1=falsa", "cualquier cosa", deOtroSecreto]) {
        salida = [];
        const respuesta = await pedir("stripeWebhook", { cuerpo, cabeceras: { "stripe-signature": firma } });
        assert.equal(respuesta.status, 400);
        assert.deepEqual(lineas().map((l) => l.severity), ["ERROR"], firma);
        assert.match(lineas()[0].message, /Firma de webhook de Stripe inválida/);
      }
    });

    it("con la firma buena, 200 y nada que avisar", async () => {
      const firma = Stripe.webhooks.generateTestHeaderString({ payload: cuerpo, secret: "whsec_de_mentira", timestamp: Math.floor(hora / 1000) });
      const respuesta = await pedir("stripeWebhook", { cuerpo, cabeceras: { "stripe-signature": firma } });
      assert.equal(respuesta.status, 200);
      assert.deepEqual(salida, []);
    });
  });
});

describe("Cómo se despliega", () => {
  it("en Bélgica, con una sola instancia (si hubiera más, cada una llevaría su propia cuenta) y sin tocar las demás", () => {
    assert.equal(funciones.registrarError.__endpoint.maxInstances, 1);
    assert.deepEqual(funciones.registrarError.__endpoint.region, ["europe-west1"]);
    assert.ok(funciones.registrarError.__endpoint.callableTrigger);
    assert.equal(funciones.stripeWebhook.__endpoint.maxInstances, 10);
  });
});

// Las dos funciones programadas, con los buzones y FCM falsos. Lo demás de estas funciones (a quién, qué se lee, las
// páginas) lo prueba avisos.test.js con el emulador; aquí, solo qué gravedad deja cada fallo.
describe("Los avisos del móvil: cuándo un fallo de envío es ERROR", () => {
  const MIERCOLES = { scheduleTime: "2026-11-04T08:00:00.000Z" };
  const CADUCADO = "messaging/registration-token-not-registered";
  const PASAJERO = "messaging/internal-error";
  let buzones;
  let fallos;

  before(() => {
    const consulta = { where: () => consulta, orderBy: () => consulta, limit: () => consulta, startAfter: () => consulta, get: async () => {
      const docs = Object.entries(buzones).map(([uid, tokens]) => ({
        id: "push",
        ref: { parent: { parent: { id: uid, parent: { id: "users" } } }, update: async () => {} },
        // Con los datos de pesaje dentro: ese día toca y no se abren los datos de la cuenta, solo su ficha (con Premium).
        data: () => ({ idioma: "es", pesaje: true, descongelar: true, tokens, pesoVecesSemana: 3, pesoPausado: false, ultimaPesada: null }),
      }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    } };
    getFirestore().collectionGroup = () => consulta;
    getFirestore().doc = () => ({ get: async () => ({ data: () => ({ premium: { active: true } }) }) });
    getMessaging().sendEachForMulticast = async ({ tokens }) => {
      const responses = tokens.map((t) => (fallos[t] ? { success: false, error: { code: fallos[t] } } : { success: true }));
      return { responses, successCount: responses.filter((r) => r.success).length };
    };
  });

  for (const [nombre, funcion] of [["Recordatorio de pesaje", "sendWeighInReminders"], ["Aviso para descongelar", "sendDefrostReminders"]]) {
    const pasada = async (losBuzones, losFallos) => {
      buzones = losBuzones;
      fallos = losFallos;
      await funciones[funcion].run(MIERCOLES);
    };

    it(`${nombre}: un aparato suelto que falla es WARNING`, async () => {
      // También si es el único de su cuenta: lo que cuenta es la pasada entera.
      await pasada({ ana: ["ana-1", "ana-2"], bea: ["bea-1"] }, { "ana-2": PASAJERO, "bea-1": PASAJERO });
      assert.equal(deGravedad("ERROR").length, 0);
      assert.deepEqual(deGravedad("WARNING").map((l) => l.message.slice(0, 48)), [
        "ana: no se ha podido enviar a uno de sus aparato", "bea: no se ha podido enviar a uno de sus aparato",
      ]);
    });

    it(`${nombre}: si no sale ninguno y alguno ha fallado, una sola ERROR al final`, async () => {
      await pasada({ ana: ["ana-1", "ana-2"], bea: ["bea-1"], eva: ["eva-1"] }, { "ana-1": PASAJERO, "ana-2": PASAJERO, "bea-1": PASAJERO, "eva-1": CADUCADO });
      assert.equal(deGravedad("WARNING").length, 3);
      const errores = deGravedad("ERROR");
      assert.equal(errores.length, 1);
      assert.ok(errores[0].message.includes(`${nombre}: no ha salido ningún aviso; ha fallado el envío a 3 aparato(s)`));
    });

    it(`${nombre}: sin nadie a quien avisar, o solo con aparatos que ya no existen, nada que avisar`, async () => {
      await pasada({}, {});
      await pasada({ eva: ["eva-1"] }, { "eva-1": CADUCADO });
      assert.deepEqual([...deGravedad("WARNING"), ...deGravedad("ERROR")], []);
    });
  }
});
