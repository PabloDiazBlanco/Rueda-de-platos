// Abrir la app y cambiar enseguida a otra ventana (documentacion/arquitectura.md, «Service worker», la versión de Firebase).
//
// Al arrancar con la sesión iniciada, Firebase la lee del navegador, la comprueba con el servidor (`accounts:lookup`) y la
// vuelve a guardar. Con las versiones 12.17.0 y 12.17.1, si la página se ocultaba en ese momento no podía guardarla, la
// inicialización fallaba y `onAuthStateChanged` no avisaba nunca: la app se quedaba en «Cargando…» hasta recargar, aunque se
// volviera a ella. Se arregló en la 12.18.0. Esta prueba falla con aquellas y con cualquiera que lo vuelva a romper.
//
// Una pestaña de Playwright no se oculta de verdad (sigue «visible» aunque haya otra delante), así que se finge lo que mira
// el SDK: `document.visibilityState` y el evento `visibilitychange`.

import { test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, leerClave, APP, DATOS, LLEGA_EN } from "./ayudas-app.mjs";

function poderOcultarse() {
  let estado = "visible";
  Object.defineProperty(document, "visibilityState", { get: () => estado, configurable: true });
  Object.defineProperty(document, "hidden", { get: () => estado === "hidden", configurable: true });
  window.ponerVisibilidad = (nuevo) => {
    estado = nuevo;
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); // como el de verdad, que sube hasta window
  };
}

test("Abrir la app y cambiar de ventana mientras comprueba la sesión: abre igual, sin quedarse en «Cargando…»", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS))?.perfilOnboardingDone, { timeout: LLEGA_EN }).toBe(true);

  // Otra pestaña del mismo aparato, con la sesión ya iniciada. La comprobación de la sesión se retiene hasta que la página
  // está oculta: así cae siempre en el momento malo, sin depender de la suerte.
  const b = await A.pestana();
  await b.addInitScript(poderOcultarse);
  let ocultada = false;
  await b.route(/\/accounts:lookup/, async (ruta) => {
    if (!ocultada) {
      await b.evaluate(() => window.ponerVisibilidad("hidden"));
      ocultada = true;
    }
    await ruta.fallback();
  });
  await b.goto(APP);
  // Si el SDK dejara de comprobar la sesión así, la prueba ya no probaría nada: que lo diga.
  await expect.poll(() => ocultada, { message: "la página se ha ocultado mientras se comprobaba la sesión", timeout: LLEGA_EN }).toBe(true);

  // Lo que hace una persona: vuelve al rato. Con el fallo, volver no lo arreglaba.
  await b.waitForTimeout(1000);
  await b.evaluate(() => window.ponerVisibilidad("visible"));
  await enLaApp(b);
});
