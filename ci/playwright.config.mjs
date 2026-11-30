// Configuración de Playwright para las pruebas en el navegador de FoodDraft (documentacion/pruebas-automaticas.md).
// En 15b-1 solo hay una: validacion/ sin pantalla. Las de la app (15b-3) se añadirán junto a ella.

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
  // En el ordenador, si ya hay uno en ese puerto (el de la vista previa), se usa ese.
  webServer: {
    command: `${PYTHON} -m http.server ${PUERTO} --bind 127.0.0.1 --directory "${RAIZ}"`,
    url: `${ORIGEN}/validacion/index.html`,
    reuseExistingServer: !EN_CI,
    timeout: 30 * 1000,
    // El servidor de Python apunta cada petición (cientos) y taparía el informe. Los 404, que son lo único que
    // interesa de ahí, ya los apunta la prueba con su dirección.
    stderr: "ignore",
  },
});
