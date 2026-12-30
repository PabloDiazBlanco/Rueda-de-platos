// Configuración de Playwright para las pruebas en el navegador de FoodDraft (documentacion/pruebas-automaticas.md).
// Tres grupos («proyectos» de Playwright), que se lanzan por separado:
// - «navegador» (15b-1): validacion/ sin pantalla, el arranque de las páginas que abre la gente, la interfaz y las librerías con
//   el service worker (pruebas/). Sin sesión y sin Firebase: `npx playwright test --project navegador`.
// - «webkit»: de esas, el arranque, la interfaz y el código ya traducido en WebKit, el motor de Safari. No sustituye a un iPhone, pero las librerías
//   salen de archivos nuestros y de direcciones del importmap, y Safari podría tratarlos de otra manera. Solo en GitHub: en el
//   ordenador hay que descargar WebKit antes (`npx playwright install webkit`).
// - «app» (15b-3): la app con sesión, contra los emuladores de Firebase (pruebas-app/): dos ventanas, sin conexión,
//   recargar... lo que Pablo hacía a mano. Necesita los emuladores en marcha, así que se lanza dentro de
//   `firebase emulators:exec` (`npm run app`, o el trabajo «Pruebas de la app» de GitHub).
// Y uno aparte, «publicada» (punto 19 de la etapa 5), que solo existe si WEB_PUBLICADA dice una dirección: el arranque de
// las páginas en la web de verdad. Lo lanza web-publicada.mjs (`npm run publicada`).

import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
// La raíz del repositorio (lo que se sirve) es la carpeta de encima de ci/. RAIZ_APP la cambia: así ci/ se puede
// instalar fuera de OneDrive, donde `npm ci` choca con los `.bin` de solo lectura, y probar igualmente el repositorio.
const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "..");
// El mismo puerto que .claude/launch.json. PUERTO_PRUEBAS lo cambia para no chocar con otro servidor en el 8420. Las
// pruebas de la app no necesitan el 8420 (la clave web del proyecto de pruebas solo admite ese puerto, pero con los
// emuladores no se usa ninguna clave de verdad).
const PUERTO = Number(process.env.PUERTO_PRUEBAS || 8420);
// 127.0.0.1 y no «localhost»: según la máquina, «localhost» puede ir primero a la dirección IPv6 y el servidor de
// Python no contestar ahí. Para la app da igual: logica/entorno-firebase.js trata las dos como entorno local.
// Con WEB_PUBLICADA, la dirección real, acabada en «/» (la app no está en la raíz del dominio, sino en su carpeta).
const PUBLICADA = process.env.WEB_PUBLICADA;
const ORIGEN = PUBLICADA || `http://127.0.0.1:${PUERTO}`;
const PYTHON = process.platform === "win32" ? "py -3" : "python3";
const EN_CI = !!process.env.CI;
// PARTE_APP («1/2», «2/2») lanza solo esa parte de las pruebas, que reparte Playwright por archivos: en GitHub, las de la app van en dos trabajos a la
// vez (calidad.yml, «app»). Sin ella, todas, que es lo que se quiere en el ordenador. Mal escrita, para: lanzarlas todas sin decirlo escondería el fallo.
const PARTE = process.env.PARTE_APP ? /^(\d+)\/(\d+)$/.exec(process.env.PARTE_APP) : undefined;
if (PARTE === null) throw new Error(`PARTE_APP tiene que ser como «1/2», y es «${process.env.PARTE_APP}»`);

// El servidor de Python, como el de .claude/launch.json (`python -m http.server`), con una sola diferencia: una cola de
// espera de conexiones más larga. La de serie es de 5, y una página pide sus ~170 archivos por varias conexiones a la vez
// (6 por perfil en Chromium): con dos ventanas de la app abiertas, o una página y su service worker guardando la caché,
// las conexiones que no caben se rechazan (ERR_CONNECTION_REFUSED; comprobado en Windows) y la prueba falla sin que la app
// tenga nada. Sirve igual (los mismos archivos, sin cabeceras de caché) y en Linux distingue mayúsculas, como Pages.
const SERVIDOR = [
  "import functools, http.server as s, sys",
  "s.ThreadingHTTPServer.request_queue_size = 128",
  "s.test(HandlerClass=functools.partial(s.SimpleHTTPRequestHandler, directory=sys.argv[2]), ServerClass=s.ThreadingHTTPServer, port=int(sys.argv[1]), bind='127.0.0.1')",
].join("; ");

export default defineConfig({
  outputDir: "test-results",
  // validacion/ pasa ~600 casos, algunos asíncronos; en la máquina de GitHub tarda menos de un minuto. El margen es
  // para una máquina lenta, no para casos lentos. Una prueba de la app (alta por la
  // interfaz, dos ventanas, quitar y devolver la red) tarda alrededor de un minuto.
  timeout: 5 * 60 * 1000,
  // Sin reintentos: validacion/ no depende del azar, y un caso que falla «a veces» es un fallo que hay que ver, no
  // esconder. Las pruebas de la app
  // tampoco: si una falla a veces, hay que saber por qué (el punto de decisión de 15b-3a es justo eso).
  retries: 0,
  // De una en una: el servidor de Python es pequeño, y dos pruebas de la app a la vez serían cuatro ventanas. Son pocas:
  // no se pierde casi nada.
  workers: 1,
  forbidOnly: EN_CI,
  shard: PARTE && { current: Number(PARTE[1]), total: Number(PARTE[2]) },
  // El informe HTML también en el ordenador: es donde se ven los vídeos de las pruebas de la app
  // (`npx playwright show-report`).
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: ORIGEN,
    // Si algo falla, la traza (lo que pasó, paso a paso) y una captura de pantalla van al informe.
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Contra la web de verdad, solo el arranque sin sesión: con WEB_PUBLICADA, los otros grupos no existen, para que nadie
  // lance por descuido las pruebas con cuentas (las de «app») contra producción.
  projects: PUBLICADA ? [{ name: "publicada", testDir: "pruebas", testMatch: "arranque.spec.mjs", use: { ...devices["Desktop Chrome"] } }] : [
    { name: "navegador", testDir: "pruebas", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", testDir: "pruebas", testMatch: ["arranque.spec.mjs", "interfaz.spec.mjs", "traducido.spec.mjs"], use: { ...devices["Desktop Safari"] } },
    {
      name: "app",
      testDir: "pruebas-app",
      // Las ventanas de la app las abre la prueba (ayudas-app.mjs, `aparatos`), cada una con su vídeo y su traza
      // **siempre**, salga bien o mal, y con su nombre (A, B...): para que Pablo vea lo que hace (punto de decisión de
      // 15b-3a). Por eso aquí la traza de Playwright va apagada: la suya no deja poner nombre y choca con la de cada
      // aparato. En español, con la hora de España (la app marca las comidas en el día de hoy, el de aquí) y con
      // «reducir movimiento», que la app respeta: «Generar» sale al momento en vez de tras la animación de 3-6 s, y el
      // resto es igual.
      use: {
        ...devices["Desktop Chrome"],
        locale: "es-ES",
        timezoneId: "Europe/Madrid",
        reducedMotion: "reduce",
        trace: "off",
      },
    },
  ],
  // Siempre un servidor nuevo, también en el ordenador: si se aprovechara uno que ya estuviera en ese puerto (la vista
  // previa de la carpeta principal, por ejemplo), se probaría otra carpeta sin que nada lo dijera. Con el puerto ocupado,
  // Playwright para con un error claro, y se elige otro con PUERTO_PRUEBAS. Contra la web de verdad no hace falta ninguno.
  webServer: PUBLICADA ? undefined : {
    command: `${PYTHON} -c "${SERVIDOR}" ${PUERTO} "${RAIZ}"`,
    url: `${ORIGEN}/validacion/index.html`,
    reuseExistingServer: false,
    timeout: 30 * 1000,
    // El servidor de Python apunta cada petición (cientos) y taparía el informe. Los 404, que son lo único que
    // interesa de ahí, ya los apunta la prueba con su dirección.
    stderr: "ignore",
  },
});
