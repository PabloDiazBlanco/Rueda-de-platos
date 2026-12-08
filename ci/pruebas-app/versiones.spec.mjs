// Las versiones de lo guardado (R12) y la mudanza de las comidas (R4, S5), pasadas a código (punto 15b-3b del plan;
// documentacion/pruebas-automaticas.md, «Las pruebas de la app»). A mano no se podían repetir: la mudanza se probó una vez,
// con la cuenta de pruebas tal como estaba antes de subir S5, y una versión mayor solo la ve una copia vieja de la app. Aquí
// la cuenta se pone como la habría dejado otra copia, escribiendo en el emulador como administrador:
// - la mudanza: `data-v1` en la versión 1, con las comidas hechas dentro (como antes de S5), y la app abierta después las
//   lleva a sus meses sin perder ninguna (S5, prueba 1);
// - «Actualiza FoodDraft»: `data-v1` con una versión mayor que la que conoce la app; los aparatos abiertos se paran y no
//   guardan nada (datos.md, «Versiones y copias viejas de la app»).

import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, cuentaEnDosAparatos, boton, leerClave, escribirClave,
  hoyEnEspana, noCruzarMedianoche, claveMesComidas, DATOS, LLEGA_EN,
} from "./ayudas-app.mjs";

// El primer día del mes anterior al de una fecha («AAAA-MM-DD»).
function mesAnterior(fecha) {
  const [anio, mes] = fecha.split("-").map(Number);
  const antes = mes === 1 ? [anio - 1, 12] : [anio, mes - 1];
  return `${antes[0]}-${String(antes[1]).padStart(2, "0")}-01`;
}

test("S5, prueba 1: la mudanza lleva las comidas de una cuenta de antes a sus meses", async ({ aparatos }) => {
  // Las comidas «de hoy» se buscan en el mes de hoy: no puede cruzar la medianoche.
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();

  // 1. Una cuenta con el alta hecha (data-v1 nace en la versión 2). A se va de la app (como si se cerrara la pestaña),
  //    para que no escriba nada mientras la cuenta se pone como antes de S5.
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS))?.version, { timeout: LLEGA_EN }).toBe(2);
  await a.goto("about:blank");

  // 2. data-v1, como lo dejaba la app antes de S5: versión 1 y las comidas hechas dentro, de tres meses (el de hoy, el
  //    anterior y uno más viejo; los registros más antiguos eran `{ hecha: true }` a secas).
  const hoy = hoyEnEspana();
  const antes = mesAnterior(hoy);
  const viejo = "2026-09-15";
  const comidas = {
    [hoy]: { Comida: { hecha: true }, Cena: { hecha: true } },
    [antes]: { Desayuno: { hecha: true } },
    [viejo]: { Merienda: { hecha: true } },
  };
  const datos = await leerClave(cuenta.uid, DATOS);
  delete datos.comidasDesde;
  delete datos.comidasHasta;
  await escribirClave(cuenta.uid, DATOS, { ...datos, version: 1, comidasCompletadas: comidas });

  // 3. B abre la app: la mudanza lleva cada comida a su mes y sube data-v1 a la versión 2, sin las comidas dentro. Ninguna
  //    se pierde ni se repite.
  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await entrar(b, cuenta);
  await enLaApp(b);
  await expect.poll(async () => {
    const guardado = await leerClave(cuenta.uid, DATOS);
    return { version: guardado?.version, dentro: Object.keys(guardado?.comidasCompletadas || {}).length };
  }, { timeout: LLEGA_EN }).toEqual({ version: 2, dentro: 0 });
  const enSuMes = async (fecha) => {
    const mes = await leerClave(cuenta.uid, claveMesComidas(fecha));
    return Object.keys(mes?.comidasCompletadas?.[fecha] || {}).sort();
  };
  expect(await enSuMes(hoy)).toEqual(["Cena", "Comida"]);
  expect(await enSuMes(antes)).toEqual(["Desayuno"]);
  expect(await enSuMes(viejo)).toEqual(["Merienda"]);
  await expect(b.getByText("Actualiza FoodDraft")).toHaveCount(0);

  await aparatos.comprobarAlFinal();
});

test("R12: con una versión mayor en la cuenta, los aparatos abiertos piden actualizar y no guardan nada", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);

  // 1. Otra copia de la app, más nueva, deja data-v1 en la versión 3 (esta conoce la 2). Los dos aparatos abiertos lo
  //    reciben y se paran con «Actualiza FoodDraft», sin recargar.
  const datos = await leerClave(cuenta.uid, DATOS);
  await escribirClave(cuenta.uid, DATOS, { ...datos, version: 3 });
  for (const pagina of [a, b]) {
    await expect(pagina.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
    await expect(boton(pagina, "Actualizar")).toBeVisible();
  }

  // 2. Ninguno escribe encima: unos segundos después, data-v1 sigue en la 3 tal cual. Al recargar, lo mismo.
  await a.waitForTimeout(3000);
  expect((await leerClave(cuenta.uid, DATOS)).version).toBe(3);
  await a.reload();
  await expect(a.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  expect((await leerClave(cuenta.uid, DATOS)).version).toBe(3);

  // 3. Si la cuenta vuelve a una versión que la app conoce (aquí, a mano), «Actualizar» la abre otra vez.
  await escribirClave(cuenta.uid, DATOS, { ...datos, version: 2 });
  await boton(a, "Actualizar").click();
  await enLaApp(a);

  await aparatos.comprobarAlFinal();
});
