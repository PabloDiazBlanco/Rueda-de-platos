// El sueño y los pasos (Cuerpo) con dos aparatos y sin conexión: las pruebas de S1b (R4, el piloto del motor de
// sincronización), pasadas a código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»).
// A mano se hacían en localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - la noche apuntada en uno llega al otro sin recargar, que pasa a enseñarla en el cielo; pero una hoja que se está tocando
//   no se pisa con lo que llega (M4 de la revisión de S1b);
// - los pasos de hoy apuntados sin conexión en uno y la noche corregida en el otro: al volver la conexión se quedan las dos
//   cosas (cada una es su propio dato).
// Las estrellas de los informes (la prueba 5) van con las premium (premium.spec.mjs).

import {
  test, expect, cuentaEnDosAparatos, irA, indicadorGuardado, leerClave, hoyEnEspana, noCruzarMedianoche, boton, salirSinGuardar,
  LLEGA_EN, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const SE_GUARDARA = "Se guardará al volver la conexión";

// Las horas (el arco del cielo y la línea de la hoja son por debajo el mismo control, «Horas dormidas») y la cara (un grupo de radios, «¿Cómo dormiste?»).
// `sitio`: la pantalla, la primera vez, o la hoja de la noche, para corregirla.
async function ponerNoche(sitio, horas, cara) {
  await sitio.getByLabel("Horas dormidas").fill(String(horas));
  const radio = sitio.getByRole("radio", { name: cara, exact: true });
  await radio.click();
  await expect(radio).toBeChecked();
}
const hoja = (pagina) => pagina.getByRole("dialog");
async function corregirNoche(pagina, horas, cara) {
  await boton(pagina, "Cambiar").click();
  await ponerNoche(hoja(pagina), horas, cara);
}
async function guardarNoche(pagina) {
  await boton(hoja(pagina), "Guardar").click();
  await expect(hoja(pagina)).toHaveCount(0);
}
const barraDeNoche = (pagina, horas) => pagina.getByRole("button", { name: new RegExp(`: ${horas} h\\. Toca para corregirla\\.$`) });

test("S1b: el sueño y los pasos en dos aparatos, con un formulario que se está tocando y un cambio sin conexión", async ({ aparatos }) => {
  // Todo es «de hoy» (la noche que acaba hoy y los pasos de hoy): no puede cruzar la medianoche.
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  const diaDeHoy = async () => (await leerClave(cuenta.uid, "rueda-de-platos:cuerpo-diario-v1"))?.dias?.[hoy];
  for (const pagina of [a, b]) await irA(pagina, "Sueño");

  // 1. A apunta 8 h, «Bien»: B lo ve sin recargar, en el cielo (ya para cambiarla) y en la barra de hoy.
  await ponerNoche(a, 8, "Bien");
  await boton(a, "Apuntar mi primera noche").click();
  await expect(a.getByText("✓ Apuntado: anoche")).toHaveCount(1); // solo para un lector de pantalla: a la vista está la noche misma
  await expect(boton(a, "Cambiar")).toBeFocused();
  await expect(boton(b, "Cambiar")).toBeVisible({ timeout: LLEGA_EN });
  await expect(barraDeNoche(b, 8)).toBeVisible();
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 8, calidad: 8 } });

  // 2. A empieza a cambiarla (9 h, sin guardar) y, mientras, B la corrige a 6 h, «Mal». A ve la corrección en la barra,
  //    pero su hoja sigue con lo que estaba tocando (no se le pisa).
  await corregirNoche(a, 9, "Genial");
  await corregirNoche(b, 6, "Mal");
  await guardarNoche(b);
  await expect(barraDeNoche(a, 6)).toBeVisible({ timeout: LLEGA_EN });
  await expect(hoja(a).getByText("9 h", { exact: true })).toBeVisible();
  await expect(hoja(a).getByRole("radio", { name: "Genial", exact: true })).toBeChecked();
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 6, calidad: 4 } });

  // 3. A, sin conexión, apunta los pasos de hoy (Pasos). B, con conexión, corrige la noche a 7 h, «Normal». Al
  //    volver la conexión se quedan las dos cosas, en el emulador y en los dos aparatos.
  await A.conConexion(false);
  await a.keyboard.press("Escape");
  await salirSinGuardar(a); // las 9 h del punto 2, que no se han apuntado
  await irA(a, "Pasos");
  await a.getByLabel("Pasos de hoy").fill("5000");
  await a.getByLabel("Pasos de hoy").press("Tab");
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await corregirNoche(b, 7, "Normal");
  await guardarNoche(b);
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 7, calidad: 6 } });
  await A.conConexion(true);
  await expect.poll(diaDeHoy, { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 7, calidad: 6 }, pasos: 5000 });
  await irA(b, "Pasos");
  await expect(b.getByLabel("Pasos de hoy")).toHaveValue(/^5[.,]?000$/, { timeout: LLEGA_EN });
  await irA(a, "Sueño");
  await expect(barraDeNoche(a, 7)).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByRole("main").getByText("Normal", { exact: true })).toBeVisible();

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});
