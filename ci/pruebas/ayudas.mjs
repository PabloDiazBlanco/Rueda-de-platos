// Ayudas comunes de las pruebas en el navegador (documentacion/pruebas-automaticas.md). No es una prueba: Playwright
// solo ejecuta los archivos `*.spec.mjs`.

import fs from "node:fs";

// Apunta todo lo que en la consola cuenta como fallo, con lo necesario para arreglarlo:
// - los errores de la consola, con su archivo y su línea. Los avisos no cuentan: el de Babel («You are using the
//   in-browser Babel transformer…») lo es, y CLAUDE.md lo admite («Consola sin errores (solo el aviso de Babel)»);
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

// Espera a que `comprobar` (una función que se ejecuta en la página) devuelva algo, y lo devuelve como `{ valor }`.
// Si no llega, devuelve `{ motivo }` en vez de lanzar un error, para que la prueba pueda escribir su informe igual:
// - «excepcion»: hubo una excepción sin capturar y, `trasExcepcion` ms después, sigue sin llegar. Una página que ha
//   fallado así ya no va a terminar (un error de sintaxis o un import roto paran la carga entera), y se corta para que
//   el fallo salga en segundos y con su causa, en vez de esperar el límite entero;
// - «limite»: se ha pasado `limite` ms sin llegar.
export async function esperar(page, comprobar, vigilancia, { limite, trasExcepcion = 5000 }) {
  const inicio = Date.now();
  for (;;) {
    const valor = await page.evaluate(comprobar);
    if (valor) return { valor };
    if (vigilancia.primeraExcepcion !== null && Date.now() - vigilancia.primeraExcepcion > trasExcepcion) {
      return { motivo: "excepcion" };
    }
    if (Date.now() - inicio > limite) return { motivo: "limite" };
    await page.waitForTimeout(250);
  }
}

// En GitHub, cada prueba escribe lo suyo en el resumen de la ejecución, para que se lea sin abrir el registro.
export function alResumen(texto) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto);
}
