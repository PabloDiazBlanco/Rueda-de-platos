// La interfaz no se puede descargar justo al entrar (documentacion/arquitectura.md, «Cómo se carga la interfaz»): la app se
// queda en «Cargando…» y el registro de errores dice qué archivo era. Al volver a entrar en la misma pestaña se intenta otra
// vez; antes se repetía el mismo fallo, ya guardado, hasta recargar.
//
// Se corta con un 503 y no quitando la red: sin red, el service worker daría su copia. El cierre de sesión se pide por debajo
// (`signOutUser`, lo que llama el botón) porque en «Cargando…» no hay botón; a una persona le pasa al cerrarla en otra pestaña.

import { test, expect, crearCuentaVerificada, entrar, hacerAlta, boton, avisosDeError, ABRE_EN } from "./ayudas-app.mjs";

test("si la interfaz no llega al entrar, dice qué archivo era, y al volver a entrar se intenta otra vez", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  const avisos = avisosDeError(a);
  await A.contexto.route("**/app.jsx", (ruta) => ruta.fulfill({ status: 503, body: "" }));
  await entrar(a, cuenta);
  await expect.poll(() => avisos.map(({ codigo, lugar }) => ({ codigo, lugar })), { timeout: ABRE_EN }).toEqual([{ codigo: "app.cargar", lugar: "app.jsx" }]);

  await A.contexto.unroute("**/app.jsx");
  await a.evaluate(() => window.signOutUser());
  // Sin `entrar`, que recarga la página: aquí se prueba justo que no haga falta.
  await boton(a, "Iniciar sesión").click({ timeout: ABRE_EN });
  await a.getByPlaceholder("Email").fill(cuenta.email);
  await a.getByPlaceholder("Contraseña").fill(cuenta.clave);
  await boton(a, "Iniciar sesión").click();
  await hacerAlta(a);

  await aparatos.comprobarAlFinal({ admitidos: { A: [/503/, /No se ha podido cargar app\.jsx/] } });
});
