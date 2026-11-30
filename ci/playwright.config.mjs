// Configuración de Playwright para las pruebas en el navegador de FoodDraft (documentacion/pruebas-automaticas.md).
// En 15b-1, dos: validacion/ sin pantalla y el arranque de las páginas que abre la gente (pruebas/). Las de la app con
// sesión (15b-3) se añadirán junto a ellas.

import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
// La raíz del repositorio (lo que se sirve) es la carpeta de encima de ci/. RAIZ_APP la cambia: así ci/ se puede
// instalar fuera de OneDrive, donde `npm ci` choca con los `.bin` de solo lectura, y probar igualmente el repositorio.
const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "..");
// El mismo puerto que .claude/launch.json. PUERTO_PRUEBAS lo cambia para no chocar con otro servidor en el 8420.
const PUERTO = Number(process.env.PUERTO_PRUEBAS || 8420);
// 127.0.0.1 y no «localhost»: según la máquina, «localhost» puede ir primero a la dirección IPv6 y el servidor de
// Python no contestar ahí. Para la app (15b-3) da igual: auth-bootstrap.jsx trata las dos como entorno local.
const ORIGEN = `http://127.0.0.1:${PUERTO}`;
const PYTHON = process.platform === "win32" ? "py -3" : "python3";
const EN_CI = !!process.env.CI;

export default defineConfig({
  testDir: "pruebas",
  outputDir: "test-results",
  // validacion/ pasa ~600 casos, algunos asíncronos; en la máquina de GitHub tarda menos de un minuto. El margen es
  // para un CDN lento (React y Babel vienen de esm.sh y unpkg), no para casos lentos.
  timeout: 5 * 60 * 1000,
  // Sin reintentos: validacion/ no depende del azar, y un caso que falla «a veces» es un fallo que hay que ver, no
  // esconder. Si el que falla es un CDN, se vuelve a lanzar la ejecución a mano desde GitHub.
  retries: 0,
  // De una en una. El servidor de Python tiene una cola de espera corta (5 conexiones), y dos páginas a la vez pidiendo
  // cada una sus ~170 archivos lo desbordan: comprobado en Windows, donde las conexiones que no caben se rechazan
  // (ERR_CONNECTION_REFUSED) y la prueba falla sin que la app tenga nada. Son pocas y cortas: no se pierde casi nada.
  workers: 1,
  forbidOnly: EN_CI,
  reporter: EN_CI ? [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]] : [["list"]],
  use: {
    baseURL: ORIGEN,
    // Si algo falla, la traza (lo que pasó, paso a paso) y una captura de pantalla van al informe.
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // El mismo servidor que se usa a mano (CLAUDE.md, «Verificar antes de dar algo por bueno»): el de Python, sin
  // cabeceras de caché. En la máquina de GitHub corre en Linux, que distingue mayúsculas como GitHub Pages.
  // Siempre uno nuevo, también en el ordenador: si se aprovechara uno que ya estuviera en ese puerto (la vista previa
  // de la carpeta principal, por ejemplo), se probaría otra carpeta sin que nada lo dijera. Con el puerto ocupado,
  // Playwright para con un error claro, y se elige otro con PUERTO_PRUEBAS.
  webServer: {
    command: `${PYTHON} -m http.server ${PUERTO} --bind 127.0.0.1 --directory "${RAIZ}"`,
    url: `${ORIGEN}/validacion/index.html`,
    reuseExistingServer: false,
    timeout: 30 * 1000,
    // El servidor de Python apunta cada petición (cientos) y taparía el informe. Los 404, que son lo único que
    // interesa de ahí, ya los apunta la prueba con su dirección.
    stderr: "ignore",
  },
});
