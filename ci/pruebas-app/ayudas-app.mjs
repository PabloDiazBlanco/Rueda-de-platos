// Ayudas de las pruebas de la app con los emuladores de Firebase (punto 15b-3a; documentacion/pruebas-automaticas.md,
// «Las pruebas de la app»). No es una prueba: Playwright solo ejecuta los archivos `*.spec.mjs`.
//
// La idea (de Pablo): lo que él hacía a mano con dos ventanas, quitando la conexión y comparando, lo hace el código en
// cada push. Para eso, cada prueba:
// - crea su propia cuenta en el emulador de cuentas, con el correo ya verificado (las reglas de Firestore exigen
//   `email_verified`, y aquí no llega ningún correo);
// - abre uno o varios «aparatos»: cada uno es un contexto del navegador, con su almacenamiento propio, como la ventana
//   normal y la InPrivate de las pruebas a mano. Cada aparato graba su vídeo y su traza (lo que pasó, paso a paso),
//   salga bien o mal, para que se pueda ver lo que ha hecho;
// - usa la app como una persona: pulsa botones por su texto en español y mira lo que se ve;
// - y además mira el documento guardado en el emulador, que a mano solo se miraba en la consola de Firebase.
//
// La app habla con los emuladores porque se abre con `?emulador=1` en un host local (logica/entorno-firebase.js). Como red
// de seguridad, cada aparato corta cualquier petición a los servidores de Firebase de verdad y la apunta como «fuga»: si
// algún día la app (o una prueba que olvide el parámetro) intentara hablar con la nube, la prueba falla en vez de tocar
// el proyecto de pruebas o el real. Se mira siempre al cerrar la prueba, también si ha fallado antes por otra cosa: así
// el informe dice la causa (una prueba sin el parámetro fallaría antes en «Iniciar sesión», por tiempo).

import { test as base, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { vigilarErrores, alResumen } from "../pruebas/ayudas.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "..", "..");

// Los puertos, de firebase.json (los mismos que lee la app en logica/entorno-firebase.js; un caso de validacion/ comprueba
// que coinciden). El proyecto es el que reservan los emuladores, el mismo que las pruebas de functions/.
const FIREBASE = JSON.parse(fs.readFileSync(path.join(RAIZ, "firebase.json"), "utf8"));
export const PROYECTO = "demo-rueda-de-platos";
const AUTH = `http://127.0.0.1:${FIREBASE.emulators.auth.port}`;
const FIRESTORE = `http://127.0.0.1:${FIREBASE.emulators.firestore.port}`;
const DOCUMENTOS = `${FIRESTORE}/v1/projects/${PROYECTO}/databases/(default)/documents`;
// Los emuladores dan acceso de administrador con este token: lo que se escribe así se salta las reglas, como lo que
// escriben las Cloud Functions (el premium, por ejemplo). Solo existe en los emuladores.
const COMO_ADMINISTRADOR = { Authorization: "Bearer owner", "Content-Type": "application/json" };

// La app, con los emuladores. Toda página de una prueba se abre aquí (una pestaña nueva también): sin el parámetro, la
// app iría al proyecto de pruebas de verdad (y la red de seguridad de abajo la pararía).
export const APP = "/index.html?emulador=1";

// Los servidores de Firebase de verdad. Una petición a cualquiera de ellos que no vaya a 127.0.0.1 es una fuga. Tampoco se
// pide ya ninguna librería a gstatic: son copias nuestras (documentacion/arquitectura.md, «Las librerías»).
const NUBE_DE_FIREBASE = /gstatic\.com\/firebasejs|googleapis\.com|firebaseio\.com|cloudfunctions\.net|firebaseapp\.com|web\.app|recaptcha/;

// Lo que en la consola no es un fallo **cuando un aparato está sin conexión a propósito**: las peticiones que el navegador
// corta por no tener red, y los avisos de Firestore de que no llega al servidor. Solo se admiten si la prueba lo dice
// (`comprobarAlFinal({ admitidos })`), y aun así salen en el resumen.
export const ERRORES_SIN_CONEXION = [/ERR_INTERNET_DISCONNECTED/, /Could not reach Cloud Firestore backend/];

// Lo que tarda como mucho en llegar un cambio de un aparato al otro (o al emulador). A mano, «en unos segundos»: el motor
// envía ~1 s después del cambio y la escucha del otro aparato lo recibe al momento; el margen es para una máquina lenta.
// Un cambio que no llega en 20 s se ha quedado esperando algo (los avisos de la consola dicen qué), no es lentitud.
export const LLEGA_EN = 20 * 1000;

// Lo que tarda como mucho la app en abrirse con sesión (cargar ~170 archivos, Babel y la primera foto de los datos). Con
// los emuladores recién arrancados, la primera petición de cada uno tarda más (Java en frío): en el ordenador, la primera
// prueba de una tanda llegó a pasar de 5 s entre «Iniciar sesión» y la pantalla siguiente (15b-3b).
export const ABRE_EN = 30 * 1000;

// La clave de los datos principales (perfil, catálogo, reglas, pesadas...), como la guarda window.storage.
export const DATOS = "rueda-de-platos:data-v1";

// Lo que dice la app cuando un cambio hecho aquí no se puede aplicar porque lo que editaba se borró en otro aparato
// (`avisoMotor.descartada`, D-R4-2). Sale abajo unos segundos.
export const AVISO_DESCARTADA = "Un cambio no se ha guardado: lo que editabas se había borrado en otro dispositivo.";

// ---------- Los emuladores ----------

async function pedir(url, opciones = {}) {
  let respuesta;
  try {
    respuesta = await fetch(url, opciones);
  } catch (e) {
    throw new Error(
      `No se ha podido hablar con los emuladores (${new URL(url).origin}): ¿están en marcha? Las pruebas de la app se lanzan ` +
      `con \`npm run app\` en ci/, que los arranca (documentacion/pruebas-automaticas.md). (${e.message})`,
      { cause: e }
    );
  }
  return respuesta;
}

async function json(respuesta, que) {
  const texto = await respuesta.text();
  if (!respuesta.ok) throw new Error(`${que}: ${respuesta.status} ${texto.slice(0, 300)}`);
  return texto ? JSON.parse(texto) : {};
}

// Una cuenta nueva de correo y contraseña, ya verificada (como si se hubiera abierto el enlace del correo). Correo y
// contraseña inventados en cada prueba: `.test` es un dominio reservado, que no existe. Devuelve `{ email, clave, uid }`.
let cuentasCreadas = 0;
export async function crearCuentaVerificada() {
  cuentasCreadas++;
  const email = `prueba-${Date.now()}-${cuentasCreadas}@fooddraft.test`;
  const clave = `clave-${crypto.randomUUID()}`;
  const alta = await json(
    await pedir(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=clave-de-los-emuladores`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: clave, returnSecureToken: true }),
    }),
    "Crear la cuenta en el emulador"
  );
  await json(
    await pedir(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROYECTO}/accounts:update`, {
      method: "POST",
      headers: COMO_ADMINISTRADOR,
      body: JSON.stringify({ localId: alta.localId, emailVerified: true }),
    }),
    "Verificar el correo en el emulador"
  );
  return { email, clave, uid: alta.localId };
}

// Premium, como lo deja el webhook de Stripe: `users/<uid>` → `premium.active: true` (solo lo escriben las funciones; aquí,
// el administrador del emulador). La app lo escucha en vivo (`window.subscribePremiumStatus`): no hace falta recargar. `activo: false`, al cancelar;
// con `pendiente: true`, un primer pago que se está cobrando (una domiciliación).
export async function darPremium(uid, activo = true, { pendiente = false } = {}) {
  await json(
    await pedir(`${DOCUMENTOS}/users/${uid}?updateMask.fieldPaths=premium`, {
      method: "PATCH",
      headers: COMO_ADMINISTRADOR,
      body: JSON.stringify({ fields: { premium: { mapValue: { fields: { active: { booleanValue: activo }, pendiente: { booleanValue: pendiente } } } } } }),
    }),
    "Dar premium en el emulador"
  );
}

// La app no pregunta por el premium hasta que la prueba quiere (`window.preguntarPremium()`). Mientras, es como una red lenta, o como la escucha que
// falla y se repite sin avisar. Se pone antes de cargar la página, y el puente de verdad (auth-bootstrap.jsx) queda envuelto en cuanto aparece.
export function retenerPremium() {
  let puente;
  const retenido = (avisar) => {
    let dejar = () => {};
    window.preguntarPremium = () => { dejar = puente(avisar); };
    return () => dejar();
  };
  Object.defineProperty(window, "subscribePremiumStatus", { get: () => puente && retenido, set: (f) => { puente = f; } });
}

// Lo que dice la app si no llega a saberlo.
export const SIN_COMPROBAR = /^No se ha podido comprobar si tienes premium/;

// Lo guardado en una clave de la cuenta (`users/<uid>/keys/<clave>`, con su `value` en texto JSON, como lo escribe
// window.storage), ya leído: el objeto, o null si el documento no existe. Es lo que a mano se miraba en la consola de
// Firebase (Firestore → users → keys).
export async function leerClave(uid, clave) {
  const respuesta = await pedir(`${DOCUMENTOS}/users/${uid}/keys/${encodeURIComponent(clave)}`, { headers: COMO_ADMINISTRADOR });
  if (respuesta.status === 404) return null;
  const documento = await json(respuesta, `Leer ${clave} del emulador`);
  const valor = documento.fields && documento.fields.value && documento.fields.value.stringValue;
  return valor === undefined ? null : JSON.parse(valor);
}

// Escribe una clave de la cuenta como administrador (se salta las reglas), con su `value` en texto JSON, como lo deja
// window.storage. Sirve para poner la cuenta como la habría dejado otra copia de la app: una de antes de un cambio de forma
// (la mudanza de S5) o una más nueva (una `version` mayor). Sustituye el documento entero (15b-3b).
export async function escribirClave(uid, clave, valor) {
  await json(
    await pedir(`${DOCUMENTOS}/users/${uid}/keys/${encodeURIComponent(clave)}`, {
      method: "PATCH",
      headers: COMO_ADMINISTRADOR,
      body: JSON.stringify({ fields: { value: { stringValue: JSON.stringify(valor) } } }),
    }),
    `Escribir ${clave} en el emulador`
  );
}

// Cambia, como administrador, el día en que una cuenta firmó algo (`users/<uid>/consentimientos/<id>` → `fecha`). La app no
// puede (una firma no se toca); aquí hace falta una cuenta «de antes» sin esperar meses.
export async function ponerFechaDeFirma(uid, id, iso) {
  await json(
    await pedir(`${DOCUMENTOS}/users/${uid}/consentimientos/${id}?updateMask.fieldPaths=fecha&currentDocument.exists=true`, {
      method: "PATCH",
      headers: COMO_ADMINISTRADOR,
      body: JSON.stringify({ fields: { fecha: { timestampValue: iso } } }),
    }),
    `Cambiar la fecha de ${id} en el emulador`
  );
}

// Los nombres de los documentos de una subcolección de la cuenta (las firmas, por ejemplo). Solo los nombres.
export async function documentosDe(uid, subcoleccion) {
  const documento = await json(
    await pedir(`${DOCUMENTOS}/users/${uid}/${subcoleccion}?pageSize=100`, { headers: COMO_ADMINISTRADOR }),
    `Listar ${subcoleccion} del emulador`
  );
  return (documento.documents || []).map((d) => d.name.split("/").pop()).sort();
}

// ---------- Fechas ----------

// Hoy en España (la zona de los aparatos de la prueba, playwright.config.mjs), como lo escribe la app: «AAAA-MM-DD». La
// app marca las comidas en el día de hoy del aparato, no en el de la máquina que ejecuta la prueba.
export function hoyEnEspana(ahora = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(ahora)
      .map((p) => [p.type, p.value])
  );
  return `${partes.year}-${partes.month}-${partes.day}`;
}

// El día `n` días después de una fecha «AAAA-MM-DD» (en UTC, para que el cambio de hora no lo mueva), y su nombre.
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const masDias = (fecha, n) => new Date(Date.parse(fecha + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const nombreDelDia = (fecha) => DIAS[new Date(fecha + "T12:00:00Z").getUTCDay()];

// La clave del documento del mes de una fecha: `rueda-de-platos:comidas-AAAA-MM-v1` (R4, S5).
export const claveMesComidas = (fecha) => `rueda-de-platos:comidas-${fecha.slice(0, 7)}-v1`;

// Los milisegundos que faltan para la medianoche de España. Los cambios de hora son a las 2-3 de la madrugada, nunca
// entre ahora y la medianoche siguiente si falta poco, que es lo único que importa aquí.
export function hastaMedianocheEnEspana(ahora = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(ahora)
      .map((p) => [p.type, Number(p.value)])
  );
  const pasados = ((partes.hour * 60 + partes.minute) * 60 + partes.second) * 1000 + ahora.getMilliseconds();
  return 24 * 60 * 60 * 1000 - pasados;
}

// Una prueba que marca una comida «de hoy» y luego la busca en otro aparato, en el emulador o en el CSV no puede cruzar
// la medianoche de España: marcaría un día y buscaría en el siguiente (o en otro mes, el día 1), y fallaría sin que la app
// tenga nada (revisión de 15b-3a, S4). Si falta menos de `margen`, se espera a que pase (con unos segundos de más) y se
// alarga el límite de la prueba lo mismo. Pasa poco (un push de noche), y así no sale un «falla a veces» sin motivo.
export async function noCruzarMedianoche(margen = 3 * 60 * 1000) {
  const falta = hastaMedianocheEnEspana();
  if (falta > margen) return;
  const espera = falta + 5000;
  const info = test.info();
  info.setTimeout(info.timeout + espera);
  info.annotations.push({ type: "medianoche", description: `Se ha esperado ${Math.round(espera / 1000)} s a que pasara la medianoche de España` });
  await new Promise((listo) => setTimeout(listo, espera));
}

// ---------- Los aparatos ----------

// `aparatos` (en vez de la `page` de siempre): `await aparatos.abrir("A")` abre un aparato nuevo, con su vídeo, su traza,
// su consola vigilada y la red de seguridad. Al acabar la prueba, todo se cierra y los vídeos y las trazas se añaden al
// informe de la prueba (salga bien o mal).
export const test = base.extend({
  aparatos: async ({ browser, baseURL, locale, timezoneId, reducedMotion, viewport, userAgent }, use, testInfo) => {
    const abiertos = [];
    const fugas = [];
    const inicio = Date.now();
    let comprobado = false;

    // `opciones`: lo que este aparato tiene distinto de los demás (`{ timezoneId: "Asia/Tokyo" }`, uno que está de viaje).
    async function abrir(nombre, opciones = {}) {
      const contexto = await browser.newContext({
        baseURL, locale, timezoneId, reducedMotion, viewport, userAgent, ...opciones,
        recordVideo: { dir: testInfo.outputPath(`videos-${nombre}`), size: viewport },
      });
      await contexto.tracing.start({ screenshots: true, snapshots: true, title: `Aparato ${nombre}` });
      await contexto.route(NUBE_DE_FIREBASE, (ruta) => {
        const url = new URL(ruta.request().url());
        if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return ruta.fallback();
        fugas.push(`${nombre}: ${url.origin}${url.pathname}`);
        return ruta.abort("blockedbyclient");
      });
      const aparato = {
        nombre,
        contexto,
        paginas: [],
        // Una pestaña nueva en este aparato (comparte la sesión y lo guardado en el navegador con las demás del aparato).
        // Además de sus errores, apunta los avisos de la app (`console.warn`), con los segundos desde
        // el principio de la prueba: no hacen fallar nada, pero dicen qué esperaba el motor («No se puede escuchar… se
        // reintenta en 5 s», un envío que falla y se reintenta...). Van al informe de cada prueba y, si falla, al resumen
        // (revisión de 15b-3a, S2: un fallo de la prueba 3 se paró ~18 s, y sin ellos no se sabía por qué).
        async pestana() {
          const pagina = await contexto.newPage();
          const etiqueta = `${nombre}${aparato.paginas.length ? aparato.paginas.length + 1 : ""}`;
          const avisos = [];
          pagina.on("console", (mensaje) => {
            if (mensaje.type() !== "warning") return;
            avisos.push(`${((Date.now() - inicio) / 1000).toFixed(1)} s · ${mensaje.text()}`);
          });
          aparato.paginas.push({ pagina, etiqueta, vigilancia: vigilarErrores(pagina), avisos });
          return pagina;
        },
        // Quitar o devolver la conexión a todo el aparato. En Chromium es el mismo mecanismo que F12 → Red → «Sin
        // conexión» (la página recibe `offline`/`online` y las peticiones fallan como sin red).
        async conConexion(si) {
          await contexto.setOffline(!si);
        },
      };
      abiertos.push(aparato);
      return aparato;
    }

    // Al final de cada prueba: ninguna fuga a la nube y ninguna consola con errores, en ninguna pestaña de ningún aparato.
    // `admitidos`: { [etiqueta de la pestaña]: [expresiones] } con lo que esa pestaña puede tener (sin conexión o
    // con un rechazo a propósito). Lo admitido sale igualmente en el resumen. Una prueba que acaba bien sin llamarla la tiene igual, sin
    // nada admitido, al cerrarse (abajo).
    async function comprobarAlFinal({ admitidos = {} } = {}) {
      comprobado = true;
      const lineas = [];
      const errores = [];
      for (const aparato of abiertos) {
        for (const { etiqueta, vigilancia } of aparato.paginas) {
          const permitidos = admitidos[etiqueta] || [];
          for (const error of vigilancia.errores) {
            if (permitidos.some((patron) => patron.test(error))) lineas.push(`- ${etiqueta} (admitido): ${error}`);
            else errores.push(`${etiqueta}: ${error}`);
          }
        }
      }
      if (lineas.length) alResumen(`\n**${testInfo.title}**: errores de consola admitidos\n\n${lineas.join("\n")}\n`);
      expect(fugas, "peticiones a la nube de Firebase (tenían que ir a los emuladores)").toEqual([]);
      expect(errores, "errores en la consola de alguna pestaña").toEqual([]);
    }

    await use({ abrir, comprobarAlFinal, fugas });

    // Lo que se mira siempre, llegue o no la prueba al final (revisión de 15b-3a, S2 y S3). El error, si lo hay, se lanza
    // después de guardar los vídeos y las trazas, que es cuando más falta hacen.
    let errorAlCerrar = null;
    const falla = testInfo.status !== "passed" && testInfo.status !== "skipped";
    const todas = abiertos.flatMap((aparato) => aparato.paginas);
    const avisos = todas.flatMap(({ etiqueta, avisos: suyos }) => suyos.map((aviso) => `- ${etiqueta}, ${aviso}`));
    if (avisos.length) {
      await testInfo.attach("avisos de la consola", { body: avisos.join("\n"), contentType: "text/plain" });
      if (falla) alResumen(`\n**${testInfo.title}** (falló): avisos de la consola de la app\n\n${avisos.join("\n")}\n`);
    }
    if (!comprobado && testInfo.status === "passed") {
      // Acabó bien sin `comprobarAlFinal`: se comprueba ahora, sin nada admitido.
      try {
        await comprobarAlFinal();
      } catch (e) {
        errorAlCerrar = e;
      }
    } else if (!comprobado && falla) {
      // Falló antes de llegar: las fugas hacen fallar (pueden ser la causa); los errores de consola, solo se cuentan.
      const errores = todas.flatMap(({ etiqueta, vigilancia }) => vigilancia.errores.map((error) => `- ${etiqueta}: ${error}`));
      if (errores.length) {
        await testInfo.attach("errores de la consola", { body: errores.join("\n"), contentType: "text/plain" });
        alResumen(`\n**${testInfo.title}** (falló): errores de la consola\n\n${errores.join("\n")}\n`);
      }
      if (fugas.length) errorAlCerrar = new Error(`Peticiones a la nube de Firebase (tenían que ir a los emuladores):\n${fugas.join("\n")}`);
    }

    // Cerrar y guardar: la traza de cada aparato y el vídeo de cada pestaña (el vídeo se escribe al cerrarse la pestaña).
    // `attach` hace su propia copia en la carpeta de la prueba, así que el original se borra al momento: un vídeo pesa
    // varios MB, y con el original, la copia y la del informe HTML serían tres (en el ordenador llegó a llenar el disco).
    const adjuntar = async (nombre, ruta, contentType) => {
      if (!ruta || !fs.existsSync(ruta)) return;
      await testInfo.attach(nombre, { path: ruta, contentType });
      fs.rmSync(ruta, { force: true });
    };
    for (const aparato of abiertos) {
      const traza = testInfo.outputPath(`traza-${aparato.nombre}.zip`);
      await aparato.contexto.tracing.stop({ path: traza }).catch(() => {});
      await aparato.contexto.close().catch(() => {});
      await adjuntar(`traza ${aparato.nombre}`, traza, "application/zip");
      for (const { pagina, etiqueta } of aparato.paginas) {
        const video = pagina.video();
        await adjuntar(`vídeo ${etiqueta}`, video && (await video.path().catch(() => null)), "video/webm");
      }
      fs.rmSync(testInfo.outputPath(`videos-${aparato.nombre}`), { recursive: true, force: true });
    }
    if (errorAlCerrar) throw errorAlCerrar;
  },
});

export { expect };

// Lo que la app mandaría al registro de errores (R18, logica/registro-errores.js) desde esa página, en orden. En localhost no
// se envía nada: sale en la consola la línea que se habría enviado, y aquí se lee tal cual. Se llama antes de abrir la app.
export function avisosDeError(pagina) {
  const avisos = [];
  const MARCA = "Registro de errores (aquí no se envía): ";
  pagina.on("console", (mensaje) => {
    if (mensaje.type() === "info" && mensaje.text().startsWith(MARCA)) avisos.push(JSON.parse(mensaje.text().slice(MARCA.length)));
  });
  return avisos;
}

// Las funciones de la app van al emulador de funciones (127.0.0.1:5001, firebase.json), que aquí no está en marcha: la llamada a `nombre` se
// contesta desde la prueba, con `resultado(datos)`. Una función «callable» es un POST con `{ data }` que responde `{ result }`; el navegador
// pregunta antes si puede (CORS, un OPTIONS), y se le dice que sí. Devuelve lo que se va pidiendo.
// `resultado` puede tardar (una promesa) o devolver `falloDeFuncion("failed-precondition")`, y la app recibe ese error como si lo lanzara la función;
// la respuesta sale entonces en la consola, y se admite con `ERROR_DE_FUNCION(nombre)`.
export const falloDeFuncion = (codigo) => ({ codigoDeFallo: codigo });
export const ERROR_DE_FUNCION = (nombre) => new RegExp(`127\\.0\\.0\\.1:5001/.*/${nombre}\\b`);
export async function contestarFuncion(pagina, nombre, resultado) {
  const pedidos = [];
  await pagina.route(`http://127.0.0.1:5001/${PROYECTO}/*/${nombre}`, async (ruta) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, OPTIONS" };
    if (ruta.request().method() === "OPTIONS") return ruta.fulfill({ status: 204, headers: cors });
    const { data } = ruta.request().postDataJSON();
    pedidos.push(data);
    const result = await resultado(data);
    const fallo = result && result.codigoDeFallo;
    const cuerpo = fallo ? { error: { status: fallo.toUpperCase().replaceAll("-", "_"), message: "Un error de la prueba" } } : { result };
    return ruta.fulfill({ status: fallo ? 400 : 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  });
  return pedidos;
}

// ---------- La app, como la usa una persona ----------

// Un botón por su texto exacto, como lo lee una persona.
export const boton = (pagina, nombre) => pagina.getByRole("button", { name: nombre, exact: true });

// Abre la app con los emuladores e inicia sesión con correo y contraseña, desde la pantalla de bienvenida.
export async function entrar(pagina, cuenta) {
  await pagina.goto(APP);
  await expect(boton(pagina, "Iniciar sesión")).toBeVisible({ timeout: ABRE_EN });
  await boton(pagina, "Iniciar sesión").click();
  await pagina.getByPlaceholder("Email").fill(cuenta.email);
  await pagina.getByPlaceholder("Contraseña").fill(cuenta.clave);
  await boton(pagina, "Iniciar sesión").click();
}

// La app abierta y cargada (con sesión y el alta hecha): la cabecera con el título de la pantalla.
export const enLaApp = (pagina) => expect(pagina.getByRole("banner").getByRole("heading", { level: 1 })).toBeVisible({ timeout: ABRE_EN });

// Deja una pestaña como la de un aparato donde la app ya se ha abierto antes, para poder recargarla sin conexión: la
// recarga una vez con conexión cuando el service worker ya la controla. El service worker (sw.js) guarda cada archivo al
// pedirlo (primero la red, y la copia si no hay red), pero la primera carga de una pestaña nueva no pasa por él: se
// registra al terminar de cargar. Sin esto, recargar sin conexión da «no se puede abrir la página» (ERR_FAILED), cosa
// que a mano no pasa porque la app ya se había abierto muchas veces en ese navegador (15b-3b).
export async function dejarListaSinConexion(pagina) {
  await pagina.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: ABRE_EN });
  await pagina.reload();
  await enLaApp(pagina);
  await pagina.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: ABRE_EN });
}

// Lo de casi todas las pruebas de dos aparatos: una cuenta nueva con el alta hecha en A y la misma cuenta abierta en B,
// como la ventana normal y la InPrivate de las pruebas a mano. Devuelve `{ cuenta, A, a, B, b }` (el aparato y su
// primera pestaña).
export async function cuentaEnDosAparatos(aparatos) {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await entrar(b, cuenta);
  await enLaApp(b);
  return { cuenta, A, a, B, b };
}

// El campo de un formulario por la etiqueta que lleva encima. Muchos formularios de la app escriben la etiqueta como un
// texto suelto junto al campo, sin `<label>` (el editor de alimentos, el de platos...): una persona los lee juntos, y aquí
// se busca igual, el campo que va con ese texto en el mismo bloque. `etiqueta` es el texto tal cual está escrito (las
// mayúsculas que se ven son del estilo) o una expresión regular.
export function campo(contenedor, etiqueta) {
  return contenedor
    .getByText(etiqueta, { exact: true })
    .locator("xpath=..")
    .locator("input, select, textarea")
    .first();
}

// La fila de una lista que lleva un texto y un botón con un icono (el lápiz de editar, la papelera...): la caja más
// pequeña que tiene los dos. Para los botones que solo son un icono, sin texto, que una persona reconoce por el dibujo:
// `botonIcono(fila, "pencil")`, `botonIcono(fila, "trash2")` (los nombres de lucide-react).
export function filaCon(contenedor, texto, icono) {
  const pagina = paginaDe(contenedor);
  return contenedor
    .locator("div")
    .filter({ has: pagina.getByText(texto, { exact: typeof texto === "string" }) })
    .filter({ has: pagina.locator(`svg.lucide-${icono}`) })
    .last();
}
export const botonIcono = (contenedor, icono) =>
  contenedor.locator("button").filter({ has: paginaDe(contenedor).locator(`svg.lucide-${icono}`) }).first();
// La página de un contenedor, sea la página misma o una parte de ella (lo de dentro de `has` se busca desde la página y
// Playwright lo mira dentro de cada candidato).
const paginaDe = (contenedor) => (typeof contenedor.page === "function" ? contenedor.page() : contenedor);

// Espera al texto «Paso N de M» del asistente o del cuestionario, para no pulsar «Siguiente» dos veces en el mismo paso.
const enElPaso = (pagina, n) => expect(pagina.getByText(new RegExp(`Paso ${n} de \\d+`))).toBeVisible();

// El alta entera por la interfaz, como una cuenta nueva: «Antes de empezar», el asistente de perfil y el cuestionario
// del catálogo, con lo justo para que el menú tenga de todo (dos proteínas, un carbohidrato, una verdura, una grasa y
// tostadas en el desayuno y la merienda), y la bienvenida de la primera vez («Vamos allá»). Acaba en la app.
// `enLaBienvenida`: lo que se hace con ella a la vista, antes de cerrarla.
export async function hacerAlta(pagina, { enLaBienvenida = async () => {} } = {}) {
  await expect(pagina.getByText("Antes de empezar")).toBeVisible({ timeout: ABRE_EN });
  await pagina.getByPlaceholder("Ej: 1995").fill("1990");
  await pagina.getByRole("checkbox", { name: /acepto los términos de uso/ }).check();
  await pagina.getByRole("checkbox", { name: /datos de salud/ }).check();
  await boton(pagina, "Continuar").click();

  // Asistente de perfil: altura y peso; lo demás, lo que viene puesto (actividad, objetivo, reparto de comidas).
  await enElPaso(pagina, 1);
  await pagina.getByPlaceholder("cm").fill("175");
  await pagina.getByPlaceholder("kg").fill("75");
  for (let paso = 2; paso <= 5; paso++) {
    await boton(pagina, "Siguiente").click();
    await enElPaso(pagina, paso);
  }
  await boton(pagina, "Guardar y continuar").click();

  // Cuestionario del catálogo.
  await boton(pagina, "Empezar").click();
  await enElPaso(pagina, 1); // lo que no se come: nada
  const elegir = async (...nombres) => {
    for (const nombre of nombres) await pagina.getByRole("button", { name: nombre }).first().click();
  };
  const siguiente = async (paso) => {
    await boton(pagina, "Siguiente").click();
    await enElPaso(pagina, paso);
  };
  await siguiente(2);
  await elegir(/^Pollo/, /^Huevo$/);
  await siguiente(3);
  await elegir(/^Arroz$/);
  await siguiente(4);
  await elegir(/^Ensalada$/);
  await siguiente(5);
  await elegir(/^Aceite de oliva$/);
  await siguiente(6); // desayuno
  await elegir(/Tostadas$/, /Pan de molde natural/, /Pechuga de pavo/);
  await siguiente(7); // merienda
  await elegir(/Tostadas$/, /Pan de molde natural/, /Pechuga de pavo/);
  await boton(pagina, "Terminar").click();
  await boton(pagina, "Entrar en FoodDraft").click();

  // La bienvenida de la primera vez sale cuando el servidor confirma el alta (uno o dos segundos).
  await expect(boton(pagina, "Vamos allá")).toBeVisible();
  await enLaBienvenida();
  await boton(pagina, "Vamos allá").click();
  await expect(boton(pagina, "Vamos allá")).toBeHidden();
}

// El muñeco que se guarda al estrenar el perfil (logica/avatar.js): lo lleva toda cuenta nueva.
export const MUNECO_DE_SERIE = { piel: "morena", corte: "media-melena", tipo: "rizado", colorPelo: "negro", cara: ["gafas"], ropa: "sudadera", colorRopa: "verde" };

// Una cuenta nueva, con el alta hecha, en un aparato de ese tamaño.
export async function cuentaNueva(aparatos, viewport, opciones = {}) {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport, ...opciones })).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  return { cuenta, a };
}

// Una pantalla por su nombre, «Menú completo», «Ajustes»..., como la abriría una persona desde cualquier sitio: la casita, su carpeta si está en
// una, su icono y, si no tiene icono propio, la pantalla de la que cuelga y su tarjeta. Solo aquí se sabe por dónde se llega a cada una.
const EN_UNA_CARPETA = {
  "Menús": "Nutrición", "¿Qué tengo?": "Nutrición", "Compra": "Nutrición", "¿Qué cocino?": "Nutrición", "Platos": "Nutrición", "Combinaciones": "Nutrición", "Catálogo": "Nutrición",
  "Entrenar": "FitDraft", "Rutinas": "FitDraft", "Ejercicios": "FitDraft", "Historial": "FitDraft", "Progreso": "FitDraft",
  "Peso": "Cuerpo", "Sueño": "Cuerpo", "Pasos": "Cuerpo",
};
const EN_UNA_TARJETA = {
  "Limpieza y casa": "Compra",
  "Proteínas": "Platos", "Hidratos": "Platos", "Verduras": "Platos", "Platos cerrados": "Platos",
  "Nutrición": "Informes", "Entreno": "Informes", "Cruzados": "Informes",
  "Tus datos": "Perfil", "Objetivo y actividad": "Perfil", "Tus objetivos": "Perfil", "Reparto de comidas": "Perfil", "Tus etapas": "Perfil",
  "Compartir la app": "Ayuda",
};
// Los dos menús son la misma pestaña: se abre en el último usado, y se pasa de uno a otro con «Completo / Simple», arriba.
const DEL_MENU = { "Menú completo": "Completo", "Menú simple": "Simple" };
// Lo que dice su botón, si no es el nombre de la pantalla.
const COMO_SE_LLAMA_ALLI = { "Platos cerrados": "Cerrados" };
const literal = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Un icono del inicio o una pestaña. Su nombre puede llevar más detrás: «Peso, premium», «¿Qué tengo?, hay algo que se acaba».
export const icono = (contenedor, nombre) => contenedor.getByRole("button", { name: new RegExp(`^${literal(nombre)}(,|$)`) });
export const casita = (pagina) => boton(pagina, "Ir al inicio");
export const abrirCarpeta = (pagina, nombre) => boton(pagina, new RegExp(`^${literal(nombre)}, carpeta`)).click();

// `sinGuardar`: en la pantalla de la que se sale hay algo a medias. Se comprueba que la app pregunta, y se sale.
export async function irA(pagina, pantalla, { sinGuardar = false } = {}) {
  if (DEL_MENU[pantalla]) {
    await irA(pagina, "Menús", { sinGuardar });
    await boton(pagina, DEL_MENU[pantalla]).click();
    await expect(pagina.getByRole("banner").getByRole("heading", { level: 1, name: pantalla })).toBeVisible();
    return;
  }
  const raiz = EN_UNA_TARJETA[pantalla];
  if (raiz) {
    await irA(pagina, raiz, { sinGuardar });
    // El nombre del botón de una tarjeta lleva también su dibujo o su descripción: vale con que contenga el de la pantalla. El primero: en
    // Platos, la parte elegida sale también en la lista de debajo de la mesa.
    await pagina.getByRole("main").getByRole("button", { name: new RegExp(literal(COMO_SE_LLAMA_ALLI[pantalla] || pantalla)) }).first().click();
    return;
  }
  await enLaApp(pagina);
  if (await casita(pagina).isVisible()) await casita(pagina).click();
  if (sinGuardar) await salirSinGuardar(pagina);
  const carpeta = EN_UNA_CARPETA[pantalla];
  if (carpeta) await abrirCarpeta(pagina, carpeta);
  await icono(carpeta ? pagina.getByRole("dialog", { name: carpeta, exact: true }) : pagina, pantalla).click();
}

// Lo que se elige en una hoja que se abre tocando lo de ahora: la vista de «¿Qué tengo?» (de «Dibujo» a «Lista») y de qué menú es la compra.
export async function cambiarEnLaHoja(pagina, deAhora, aOtro) {
  await boton(pagina, deAhora).click();
  await boton(pagina.getByRole("dialog"), aOtro).click();
  await expect(pagina.getByRole("dialog")).toHaveCount(0);
}

// Un apartado de Ajustes, por el nombre de su fila en la portada («Mi cuenta», «Privacidad y políticas»...).
export async function irAAjuste(pagina, apartado) {
  await irA(pagina, "Ajustes");
  // Detrás del nombre va lo que hay puesto: «Idioma Español».
  await pagina.getByRole("main").getByRole("button", { name: new RegExp(`^${literal(apartado)}`) }).click();
}

// Al irse de una pantalla con algo a medias, la app pregunta. Aquí se comprueba que lo hace, y se sale.
export async function salirSinGuardar(pagina) {
  await expect(pagina.getByText("¿Salir sin guardar?", { exact: true })).toBeVisible();
  await boton(pagina, "Salir").click();
}

// El indicador de guardado de la cabecera («Guardado», «Guardando…», «Se guardará al volver la conexión»...). Se busca en ella: el inicio tiene otro
// estado, el que cuenta a un lector de pantalla lo que pasa al ordenar los iconos (vacío mientras no se ordena; ui/inicio/ordenar.jsx).
export const indicadorGuardado = (pagina) => pagina.getByRole("banner").getByRole("status");

// Los cambios que esperan en la cola del aparato (`fooddraft:pendientes:<uid>` en su localStorage; documentacion/
// sincronizacion.md, «La cola del aparato»), como `{ op, args }`. «Se guardará al volver la conexión» sale en cuanto el
// motor tiene el cambio, y la cola se escribe un instante después, cuando consigue su cerrojo (de 1 a 7 ms medidos en
// local). Una persona nunca recarga ni cierra la pestaña en ese rato; una prueba sí, y en Actions una recarga 2 ms después
// del indicador perdió el cambio. Antes de recargar o cerrar con un cambio sin enviar, se espera a ver **ese** cambio aquí
// (no uno cualquiera: si un día la app dejara otro en la cola, la espera pasaría sin el de la prueba; revisión de 15b-3b,
// S1). Se busca por el nombre de su operación y lo que lleva, que son los de logica/*-operaciones.js:
//   await expect.poll(async () => (await pendientesEnLaCola(a)).some((c) => c.op === "editarPerfil" && ...)).toBe(true);
export function pendientesEnLaCola(pagina) {
  return pagina.evaluate(() => {
    const cambios = [];
    for (const clave of Object.keys(localStorage)) {
      if (!clave.startsWith("fooddraft:pendientes:")) continue;
      try {
        for (const e of JSON.parse(localStorage.getItem(clave)).ops || []) {
          if (e && e.estado === "pendiente") cambios.push({ op: e.op, args: e.args });
        }
      } catch {
        // una cola que no se puede leer no cuenta
      }
    }
    return cambios;
  });
}

// ---------- El menú ----------
// La pantalla del menú enseña un día y, de él, una comida en grande (documentacion/menu.md, «Un día a la vez»). Sus vecinas se pintan a los lados, pero no
// cuentan como botones hasta que se pasa a ellas.

// Una comida del día que se ve, por su tipo («Desayuno», «Comida»...): su círculo en la línea de arriba. Pulsarlo la pone en grande.
export const filaComida = (pagina, tipo) => pagina.getByRole("group", { name: "Las comidas del día", exact: true }).getByRole("button", { name: new RegExp(`^${literal(tipo)}(,|$)`) });
// Su hoja, con los gramos de cada alimento: se abre tocando lo que lleva.
export const hojaDeComida = (pagina) => pagina.getByRole("dialog", { name: /^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) · / });
export async function abrirComida(pagina, tipo) {
  await filaComida(pagina, tipo).click();
  await boton(pagina, `Ver ${tipo} con detalle`).click();
  await expect(hojaDeComida(pagina)).toBeVisible();
}
// «Cambié algo» está en la tarjeta de la comida de hoy sin marcar y, ya marcada, en su hoja.
export const cambieAlgo = (pagina) => boton(pagina, "Cambié algo").last();

// Una fila de «⋯»: «Compartir», «Lista de la compra», «Volver al menú de antes»...
export async function enElMenu(pagina, fila) {
  await boton(pagina, "Más opciones del menú").click();
  await pagina.getByRole("dialog", { name: "Tu menú", exact: true }).getByRole("button", { name: new RegExp(`^${literal(fila)}`) }).click();
}
export const abrirLaCompra = (pagina) => enElMenu(pagina, "Lista de la compra");

// El día que se ve, en grande («Jueves 31»), que es también el botón de la hoja con los catorce.
export const diaDelMenu = (pagina) => pagina.getByRole("main").getByRole("heading", { level: 2 }).getByRole("button");
export const seVeHoy = (pagina) => expect(pagina.getByRole("main").getByText(/^Hoy( ·|$)/)).toBeVisible({ timeout: LLEGA_EN });
const hojaDeDias = (pagina) => pagina.getByRole("dialog", { name: "¿Qué día quieres ver?", exact: true });
const diaDeLaHoja = (pagina, dia, semana) =>
  hojaDeDias(pagina).locator("section").filter({ has: pagina.getByRole("heading", { name: new RegExp(`^Semana ${semana}`) }) }).getByRole("button", { name: new RegExp(`^${dia}`) });
export async function verDia(pagina, dia, semana) {
  await diaDelMenu(pagina).click();
  await diaDeLaHoja(pagina, dia, semana).click();
  await expect(hojaDeDias(pagina)).toHaveCount(0);
  await expect(diaDelMenu(pagina)).toHaveText(new RegExp(`^${dia}`));
}
// Que el que se ve es ese, de esa semana.
export async function seVeElDia(pagina, dia, semana) {
  await expect(diaDelMenu(pagina)).toHaveText(new RegExp(`^${dia}`), { timeout: LLEGA_EN });
  await diaDelMenu(pagina).click();
  await expect(diaDeLaHoja(pagina, dia, semana)).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
  await pagina.keyboard.press("Escape");
  await expect(hojaDeDias(pagina)).toHaveCount(0);
}

// Contesta a «¿En qué semana estás?» del menú abierto, en «⋯» → «Cambiar las fechas». Una prueba que genera un menú y luego mira el día de hoy tiene que decir
// «Semana 1»: en sábado y domingo el menú nuevo empieza el lunes que viene y se abre en ese lunes, y la prueba fallaría solo los fines de semana.
export async function estoyEnLaSemana(pagina, respuesta) {
  await enElMenu(pagina, "Cambiar las fechas");
  await pagina.getByRole("button", { name: new RegExp(`^${respuesta} El menú `) }).click();
  await expect(pagina.getByRole("dialog", { name: "¿En qué semana estás?" })).toHaveCount(0);
}

// Si una comida del día que se ve está hecha, que se dice en su círculo de la línea de arriba. `si`: false, que no lo esté.
export const seVeHecha = (pagina, tipo, { si = true, timeout, mensaje } = {}) => {
  const suya = expect(filaComida(pagina, tipo), mensaje);
  return (si ? suya : suya.not).toHaveAccessibleName(/, Hecha$/, { timeout });
};
// La marca como hecha desde su tarjeta, o la desmarca con «Deshacer».
export async function marcarHecha(pagina, tipo, si = true) {
  await filaComida(pagina, tipo).click();
  await boton(pagina, si ? "Hecha" : "Deshacer").click();
  await seVeHecha(pagina, tipo, { si });
}

// Cierra la hoja de una comida como una persona: pulsando en el fondo oscuro, fuera de ella (HojaInferior, ui/comun/hoja.jsx; la esquina de
// arriba a la izquierda siempre es fondo).
export async function cerrarVentana(pagina) {
  await pagina.mouse.click(4, 4);
  await expect(hojaDeComida(pagina)).toHaveCount(0);
}

// ---------- «Descargar mis datos» ----------

// Ajustes → Privacidad → «Descargar una copia de mis datos»: espera a la descarga y devuelve los archivos del ZIP
// (`{ nombre: Buffer }`).
export async function descargarMisDatos(pagina) {
  await irAAjuste(pagina, "Privacidad y políticas");
  const descarga = pagina.waitForEvent("download");
  await boton(pagina, "Descargar una copia de mis datos").click();
  const archivo = await (await descarga).path();
  return leerZip(fs.readFileSync(archivo));
}

// Un lector de ZIP mínimo, a propósito sin usar logica/zip.js: la prueba no se fía del código que prueba. Lee el
// directorio central y cada archivo, sin comprimir (método 0, el que escribe la app) o comprimido (8, por si acaso).
export function leerZip(buffer) {
  let fin = buffer.length - 22;
  while (fin >= 0 && buffer.readUInt32LE(fin) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error("No es un ZIP: no tiene directorio central");
  const total = buffer.readUInt16LE(fin + 10);
  let p = buffer.readUInt32LE(fin + 16);
  const archivos = {};
  for (let i = 0; i < total; i++) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) throw new Error("ZIP mal formado (directorio central)");
    const metodo = buffer.readUInt16LE(p + 10);
    const tamano = buffer.readUInt32LE(p + 20);
    const largoNombre = buffer.readUInt16LE(p + 28);
    const largoExtra = buffer.readUInt16LE(p + 30);
    const largoComentario = buffer.readUInt16LE(p + 32);
    const local = buffer.readUInt32LE(p + 42);
    const nombre = buffer.toString("utf8", p + 46, p + 46 + largoNombre);
    const inicio = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const datos = buffer.subarray(inicio, inicio + tamano);
    if (metodo === 0) archivos[nombre] = datos;
    else if (metodo === 8) archivos[nombre] = zlib.inflateRawSync(datos);
    else throw new Error(`ZIP con un método que no se sabe leer (${metodo}): ${nombre}`);
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return archivos;
}

// Un CSV de «Descargar mis datos» (formato internacional: «,», comillas dobladas, CRLF y BOM) como lista de objetos por
// su cabecera.
export function leerCSV(buffer) {
  // Sin el BOM del principio (el carácter 0xFEFF, que escribe exportacion.js para Excel). Se mira por su código: el
  // carácter tal cual, dentro de una expresión regular, es invisible (y ESLint lo marca, con razón).
  let texto = buffer.toString("utf8");
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);
  const filas = [];
  let fila = [];
  let campo = "";
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') entreComillas = false;
      else campo += c;
    } else if (c === '"') entreComillas = true;
    else if (c === ",") { fila.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo); campo = "";
      if (fila.some((v) => v !== "")) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  if (campo !== "" || fila.length) { fila.push(campo); filas.push(fila); }
  const [cabecera, ...resto] = filas;
  return resto.map((valores) => Object.fromEntries(cabecera.map((c, i) => [c, valores[i]])));
}

// El archivo del ZIP que acaba en `final` (los CSV van en una carpeta).
export function archivoDelZip(archivos, final) {
  const nombre = Object.keys(archivos).find((n) => n.endsWith(final));
  if (!nombre) throw new Error(`El ZIP no tiene ningún archivo que acabe en «${final}»: ${Object.keys(archivos).join(", ")}`);
  return archivos[nombre];
}
