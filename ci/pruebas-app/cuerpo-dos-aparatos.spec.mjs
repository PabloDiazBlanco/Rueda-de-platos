// El sueño y los pasos (Cuerpo) con dos aparatos y sin conexión: las pruebas de S1b (R4, el piloto del motor de
// sincronización), pasadas a código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»).
// A mano se hacían en localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - la noche apuntada en uno llega al otro sin recargar, también al formulario de «¿Qué tal anoche?»; pero un formulario
//   que se está tocando no se pisa con lo que llega (M4 de la revisión de S1b);
// - los pasos de hoy apuntados sin conexión en uno y la noche corregida en el otro: al volver la conexión se quedan las dos
//   cosas (cada una es su propio dato).
// Las estrellas de los informes (la prueba 5) van con las premium (premium.spec.mjs).

import {
  test, expect, cuentaEnDosAparatos, irA, salirSinGuardar, indicadorGuardado, leerClave, hoyEnEspana, noCruzarMedianoche,
  LLEGA_EN, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const SE_GUARDARA = "Se guardará al volver la conexión";

// «¿Qué tal anoche?»: las horas (el deslizador), la cara (un grupo de radios, «¿Cómo dormiste?»), y el botón de guardar,
// que dice lo que se va a guardar («Apuntar · 8 h · bien» o, si la noche ya está, «Corregir · 8 h · bien»).
async function ponerNoche(pagina, horas, cara) {
  await pagina.getByLabel("Horas dormidas").fill(String(horas));
  const radio = pagina.getByRole("radio", { name: cara, exact: true });
  await radio.click();
  await expect(radio).toBeChecked();
}
const botonNoche = (pagina) => pagina.getByRole("button", { name: /^(Apuntar|Corregir) · / });

test("S1b: el sueño y los pasos en dos aparatos, con un formulario que se está tocando y un cambio sin conexión", async ({ aparatos }) => {
  // Todo es «de hoy» (la noche que acaba hoy y los pasos de hoy): no puede cruzar la medianoche.
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  const diaDeHoy = async () => (await leerClave(cuenta.uid, "rueda-de-platos:cuerpo-diario-v1"))?.dias?.[hoy];
  for (const pagina of [a, b]) await irA(pagina, "Sueño");

  // 1. A apunta 8 h, «Bien»: B lo ve sin recargar, en el formulario (ya para corregir) y en la barra de hoy.
  await ponerNoche(a, 8, "Bien");
  await expect(botonNoche(a)).toHaveText("Apuntar · 8 h · bien");
  await botonNoche(a).click();
  await expect(a.getByText("✓ Apuntado: anoche")).toBeVisible();
  await expect(botonNoche(b)).toHaveText("Corregir · 8 h · bien", { timeout: LLEGA_EN });
  await expect(b.getByRole("button", { name: /: 8 h\. Toca para corregirla\.$/ })).toBeVisible();
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 8, calidad: 8 } });

  // 2. A empieza a cambiarla (9 h, sin guardar) y, mientras, B la corrige a 6 h, «Mal». A ve la corrección en la barra,
  //    pero su formulario sigue con lo que estaba tocando (no se le pisa).
  await ponerNoche(a, 9, "Genial");
  await ponerNoche(b, 6, "Mal");
  await botonNoche(b).click();
  await expect(a.getByRole("button", { name: /: 6 h\. Toca para corregirla\.$/ })).toBeVisible({ timeout: LLEGA_EN });
  await expect(botonNoche(a)).toHaveText("Corregir · 9 h · genial");
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 6, calidad: 4 } });

  // 3. A, sin conexión, apunta los pasos de hoy (Actividad diaria). B, con conexión, corrige la noche a 7 h, «Normal». Al
  //    volver la conexión se quedan las dos cosas, en el emulador y en los dos aparatos.
  await A.conConexion(false);
  await irA(a, "Actividad diaria");
  await salirSinGuardar(a); // las 9 h del punto 2, que no se han apuntado
  await a.getByLabel("Pasos de hoy").fill("5000");
  await a.getByLabel("Pasos de hoy").press("Tab");
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await ponerNoche(b, 7, "Normal");
  await botonNoche(b).click();
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 7, calidad: 6 } });
  await A.conConexion(true);
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 7, calidad: 6 }, pasos: 5000 });
  await irA(b, "Actividad diaria");
  await expect(b.getByLabel("Pasos de hoy")).toHaveValue(/^5[.,]?000$/, { timeout: LLEGA_EN });
  await irA(a, "Sueño");
  await expect(botonNoche(a)).toHaveText("Corregir · 7 h · normal", { timeout: LLEGA_EN });

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});
