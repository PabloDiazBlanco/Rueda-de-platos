// Ayudas comunes de las pruebas en el navegador (documentacion/pruebas-automaticas.md). No es una prueba: Playwright
// solo ejecuta los archivos `*.spec.mjs`.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Apunta todo lo que en la consola cuenta como fallo, con lo necesario para arreglarlo:
// - los errores de la consola, con su archivo y su línea. Los avisos no cuentan;
// - las excepciones sin capturar (con la hora de la primera, para no esperar en balde a una página que ya no va a
//   terminar);
// - las respuestas 4xx y 5xx con su dirección. Un 404 sale en la consola como «Failed to load resource», sin decir
//   cuál, y casi siempre es una ruta con las mayúsculas mal puestas.
export function vigilarErrores(page) {
  const vigilancia = { errores: [], primeraExcepcion: null };
  page.on("console", (mensaje) => {
    if (mensaje.type() !== "error") return;
    const { url, lineNumber } = mensaje.location();
    vigilancia.errores.push(`consola: ${mensaje.text()}${url ? `  (${url}:${lineNumber})` : ""}`);
  });
  page.on("pageerror", (e) => {
    vigilancia.errores.push(`excepción sin capturar: ${e.message}`);
    if (vigilancia.primeraExcepcion === null) vigilancia.primeraExcepcion = Date.now();
  });
  page.on("response", (respuesta) => {
    if (respuesta.status() >= 400) vigilancia.errores.push(`respuesta ${respuesta.status()}: ${respuesta.url()}`);
  });
  return vigilancia;
}

// ¿Es un error de App Check o de reCAPTCHA? Solo se usa con la web de verdad (arranque.spec.mjs). Solo cuentan los de la
// consola y las respuestas de sus servidores: una excepción sin capturar o un archivo nuestro que falta, aunque lleve ese
// nombre, sigue siendo un fallo.
export function esDeAppCheck(error) {
  if (!/^(consola|respuesta \d+): /.test(error) || /^respuesta \d+: https:\/\/[^/]*\.github\.io\//.test(error)) return false;
  return /app-?check|recaptcha/i.test(error);
}

// Espera a que `comprobar` (una función que se ejecuta en la página) devuelva algo, y lo devuelve como `{ valor }`.
// Si no llega, devuelve `{ motivo }` en vez de lanzar un error, para que la prueba pueda escribir su informe igual:
// - «excepcion»: hubo una excepción sin capturar y la página lleva `trasExcepcion` ms sin avanzar. Una página que ha
//   fallado así ya no va a terminar (un error de sintaxis o un import roto paran la carga entera), y se corta para que
//   el fallo salga en segundos y con su causa, en vez de esperar el límite entero. «Sin avanzar» lo dice `progreso`
//   (otra función de la página, que devuelve un número: en validacion/, los casos pintados). Así, una excepción que no
//   para la página (una promesa rechazada en un caso, por ejemplo) no corta la espera, y el informe sale con el
//   contador y los casos que fallan. Sin `progreso`, se corta `trasExcepcion` ms después de la excepción;
// - «limite»: se ha pasado `limite` ms sin llegar.
export async function esperar(page, comprobar, vigilancia, { limite, trasExcepcion = 5000, progreso = null }) {
  const inicio = Date.now();
  let ultimoProgreso = null;
  let desdeProgreso = Date.now();
  for (;;) {
    const valor = await page.evaluate(comprobar);
    if (valor) return { valor };
    if (progreso) {
      const ahora = await page.evaluate(progreso);
      if (ahora !== ultimoProgreso) {
        ultimoProgreso = ahora;
        desdeProgreso = Date.now();
      }
    }
    if (vigilancia.primeraExcepcion !== null) {
      const quieta = Date.now() - Math.max(vigilancia.primeraExcepcion, progreso ? desdeProgreso : 0);
      if (quieta > trasExcepcion) return { motivo: "excepcion" };
    }
    if (Date.now() - inicio > limite) return { motivo: "limite" };
    await page.waitForTimeout(250);
  }
}

// En GitHub, cada prueba escribe lo suyo en el resumen de la ejecución, para que se lea sin abrir el registro.
export function alResumen(texto) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto);
}

// El logica/i18n.js de antes: los cinco idiomas dentro y sin las funciones de traerlos. Es lo que da el navegador durante diez minutos, de su
// copia, a quien abrió la app justo antes de publicarse esto.
export async function conI18nDeAntes(paginaOContexto) {
  const ahora = await fs.promises.readFile(path.join(RAIZ, "logica/i18n.js"), "utf8");
  const deAntes = ahora
    .replace("const TEXTOS = { es };", "const TEXTOS = { es, en, ca, gl, eu };")
    .replace(/export (function (?:idiomaListo|cargarIdioma|cargarIdiomaConTope|cargarTodosLosIdiomas)\()/g, "$1");
  if (/export function (idiomaListo|cargar)/.test(deAntes)) throw new Error("conI18nDeAntes: queda alguna función de traer idiomas; hay que quitarla también aquí");
  const body = `${["en", "ca", "gl", "eu"].map((id) => `import ${id} from "./i18n-${id}.js";`).join("")}${deAntes}`;
  await paginaOContexto.route("**/logica/i18n.js", (ruta) => ruta.fulfill({ contentType: "text/javascript", body }));
}
