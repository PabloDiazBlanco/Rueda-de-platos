// El registro de errores (R18, punto 19 del plan; documentacion/backend.md, «Registro de errores y alertas»), en la app de
// verdad. Los casos de validacion/ prueban qué se manda de un error inventado y lo que cuenta el motor con una nube falsa;
// aquí, que está conectado donde toca (auth-bootstrap.jsx, ui/estado/): que un rechazo del servidor acaba en un aviso con su
// código y su operación, y que en él no hay ni rastro de lo que se estaba guardando.
//
// En localhost no se envía nada: la app enseña en la consola la línea que se habría enviado (`avisosDeError`). El envío de
// verdad (App Check, la función, el correo) no se puede probar aquí: se prueba a mano al publicar.
//
// Los rechazos son de las reglas de verdad (firestore.rules, `tamanoMaximo`): se deja el documento a unos caracteres del
// tope, y el cambio siguiente ya no cabe.

import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, boton, leerClave, escribirClave, ponerFechaDeFirma, documentosDe,
  hoyEnEspana, noCruzarMedianoche, avisosDeError, DATOS, LLEGA_EN,
} from "./ayudas-app.mjs";

const TOPE_REGLAS = 1048000; // caracteres (firestore.rules)
// Lo que deja en la consola guardar algo que el servidor rechaza a propósito: la línea del navegador y la respuesta. Solo el
// guardado (`commit`): si se rechazara también una lectura, la prueba tiene que fallar.
const RECHAZO = [/Failed to load resource: the server responded with a status of 403/, /respuesta 403: \S*\/documents:commit\b/];

// Rellena un documento de la cuenta, en un campo que la app no conoce (y conserva), hasta dejarle 5 caracteres libres.
async function llenar(uid, clave) {
  const doc = { ...(await leerClave(uid, clave)), relleno: "" };
  await escribirClave(uid, clave, { ...doc, relleno: "x".repeat(TOPE_REGLAS - 5 - JSON.stringify(doc).length) });
}

async function cuentaAbierta(aparatos) {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  const avisos = avisosDeError(a);
  await entrar(a, cuenta);
  await hacerAlta(a);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS))?.perfilOnboardingDone, { timeout: LLEGA_EN }).toBe(true);
  return { cuenta, a, avisos };
}

test("R18: un documento que ya no cabe y el cambio que se rechaza por eso dejan su aviso, sin ningún dato", async ({ aparatos }) => {
  const { cuenta, a, avisos } = await cuentaAbierta(aparatos);
  // Entrar, el alta entera y guardar: una sesión normal no cuenta nada.
  expect(avisos).toEqual([]);

  // 1. data-v1 al borde. Llega por la escucha: «ya no cabe», y no además «grande».
  await llenar(cuenta.uid, DATOS);
  await expect.poll(() => avisos.map((x) => x.codigo), { timeout: LLEGA_EN }).toEqual(["datos.tope"]);

  // 2. Un cambio más: las reglas lo rechazan, el motor lo aparta y se cuenta con el código del servidor y la operación.
  await irA(a, "Tus datos");
  await a.getByPlaceholder("¿Cómo te llamas?").fill("Centinela Centinelez");
  await boton(a, "Guardar cambios").click();
  await expect.poll(() => avisos.map((x) => x.codigo), { timeout: LLEGA_EN }).toEqual(["datos.tope", "motor.apartado"]);
  expect(avisos[1]).toMatchObject({ causa: "permission-denied", operacion: "editarPerfil", sistema: expect.any(String), instalada: false });
  expect(avisos[1].publicacion).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  expect(avisos[1].navegador).toMatch(/^chrome \d+$/);

  // 3. Nada de la cuenta, en ninguno: ni lo que se guardaba, ni quién es.
  const todo = JSON.stringify(avisos).toLowerCase();
  for (const dato of ["centinel", cuenta.uid, cuenta.email, "data-v1", "users/"]) expect(todo).not.toContain(dato.toLowerCase());
  const campos = new Set(avisos.flatMap((x) => Object.keys(x)));
  expect([...campos].filter((c) => !["codigo", "causa", "operacion", "lugar", "publicacion", "navegador", "sistema", "instalada"].includes(c))).toEqual([]);

  await aparatos.comprobarAlFinal({ admitidos: { A: RECHAZO } });
});

test("R18: una corrección de entreno que el servidor rechaza deja su aviso (la pantalla solo dice que hace falta conexión)", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, avisos } = await cuentaAbierta(aparatos);
  const mes = `rueda-de-platos:entreno-${hoyEnEspana().slice(0, 7)}-v1`;

  // Un entreno terminado, con una serie de 60 × 8 (la vista de lista tiene los botones con su texto).
  await irA(a, "Entrenar");
  await boton(a, "Lista").click();
  await boton(a, "Empezar entreno vacío").click();
  await boton(a, "Añadir ejercicio").click();
  if (await boton(a, "Buscar").isVisible()) await boton(a, "Buscar").click();
  await a.getByPlaceholder("Buscar ejercicio…").fill("Press de banca con barra");
  await a.getByRole("button", { name: /^Press de banca con barra/ }).first().click();
  await boton(a, "Añadir (1)").click();
  await a.getByLabel("kg · 1").fill("60");
  await a.getByLabel("reps · 1").fill("8");
  await a.getByRole("button", { name: "Marcar serie como hecha" }).first().click();
  await boton(a, "Terminar").first().click();
  await boton(a, "Guardar entreno").click();
  await expect(boton(a, "Corregir")).toBeVisible({ timeout: LLEGA_EN });
  expect(avisos).toEqual([]);

  // El mes, al borde; la corrección (73,25 kg) ya no cabe.
  await llenar(cuenta.uid, mes);
  await boton(a, "Corregir").click();
  await a.getByLabel("kg · 1").fill("73.25");
  await boton(a, "Guardar cambios").click();
  await expect.poll(() => avisos.length, { timeout: LLEGA_EN }).toBe(1);
  expect(avisos[0]).toMatchObject({ codigo: "motor.directa", causa: "permission-denied", operacion: "editarSesion" });
  expect(JSON.stringify(avisos)).not.toMatch(/73|Press|entreno-20/);

  await aparatos.comprobarAlFinal({ admitidos: { A: RECHAZO } });
});

test("R18: el aviso de que la política ha cambiado sale una vez en cada aparato, y solo a quien aceptó la de antes", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaAbierta(aparatos);
  const AVISO = "Hemos actualizado la política de privacidad";

  // 1. Una cuenta nueva ya ha leído la nueva: nada.
  await expect(a.getByText(AVISO)).toHaveCount(0);

  // 2. Una que aceptó los términos antes del cambio: sale, con su enlace, y no pide nada.
  const firma = (await documentosDe(cuenta.uid, "consentimientos")).find((id) => id.startsWith("terminos-"));
  await ponerFechaDeFirma(cuenta.uid, firma, "2026-11-12T10:00:00Z");
  await a.reload();
  await enLaApp(a);
  await expect(a.getByRole("link", { name: AVISO })).toHaveAttribute("href", "privacidad.html");

  // 3. Se cierra; y al volver a abrir, aunque no se hubiera cerrado, ya no sale en este aparato. En otro, sí.
  await a.getByRole("status").filter({ hasText: AVISO }).getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(a.getByText(AVISO)).toHaveCount(0);
  await a.reload();
  await enLaApp(a);
  await expect(a.getByText(AVISO)).toHaveCount(0);
  const b = await (await aparatos.abrir("B")).pestana();
  await entrar(b, cuenta);
  await expect(b.getByRole("link", { name: AVISO })).toBeVisible({ timeout: 30 * 1000 });

  await aparatos.comprobarAlFinal();
});
