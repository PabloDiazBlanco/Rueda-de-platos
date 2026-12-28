// Las versiones de lo guardado (R12) y la mudanza de las comidas (R4, S5), pasadas a código (punto 15b-3b del plan;
// documentacion/pruebas-automaticas.md, «Las pruebas de la app»). A mano no se podían repetir: la mudanza se probó una vez,
// con la cuenta de pruebas tal como estaba antes de subir S5, y una versión mayor solo la ve una copia vieja de la app. Aquí
// la cuenta se pone como la habría dejado otra copia, escribiendo en el emulador como administrador:
// - la mudanza: `data-v1` en la versión 1, con las comidas hechas dentro (como antes de S5), y la app abierta después las
//   lleva a sus meses sin perder ninguna (S5, prueba 1);
// - «Actualiza FoodDraft»: `data-v1` con una versión mayor que la que conoce la app (y un campo que esta copia no
//   conoce); los aparatos abiertos se paran, también uno que vuelve con un cambio sin enviar, y ninguno escribe nada: el
//   documento se queda entero como lo dejó la otra copia (datos.md, «Versiones y copias viejas de la app»).

import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, cuentaEnDosAparatos, irA, boton, indicadorGuardado, leerClave,
  escribirClave, hoyEnEspana, noCruzarMedianoche, claveMesComidas, DATOS, LLEGA_EN, ERRORES_SIN_CONEXION,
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

test("R12: con una versión mayor en la cuenta, los aparatos piden actualizar y no escriben nada, tampoco con un cambio sin enviar", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);

  // 1. A, sin conexión, cambia su nombre en Perfil: el cambio espera en el aparato. Es el riesgo de verdad de R12: un
  //    aparato (sin conexión, o una pestaña vieja) que vuelve con algo que escribir cuando otra copia ya ha subido la
  //    versión (revisión de 15b-3b, M2).
  await irA(a, "Tus datos");
  await A.conConexion(false);
  await a.getByPlaceholder("¿Cómo te llamas?").fill("Copia vieja");
  await boton(a, "Guardar cambios").click();
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });

  // 2. Otra copia de la app, más nueva, deja data-v1 en la versión 3 (esta conoce la 2), con un campo que esta no conoce.
  //    B, abierto y con conexión, lo recibe y se para con «Actualiza FoodDraft», sin recargar.
  const datos = await leerClave(cuenta.uid, DATOS);
  const deLaOtraCopia = { ...datos, version: 3, campoNuevo: { de: "la versión 3" } };
  await escribirClave(cuenta.uid, DATOS, deLaOtraCopia);
  await expect(b.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await expect(boton(b, "Actualizar")).toBeVisible();

  // 3. A recupera la conexión con su cambio sin enviar: también se para, y su cambio no sale. Unos segundos después,
  //    data-v1 sigue **entero** como lo dejó la otra copia (no solo la versión: una escritura que conservara la versión y
  //    cambiara otra cosa también sería pisarla). Al recargar, lo mismo.
  await A.conConexion(true);
  await expect(a.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await a.waitForTimeout(3000);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deLaOtraCopia);
  await a.reload();
  await expect(a.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await b.waitForTimeout(3000);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deLaOtraCopia);

  // 4. Si la cuenta vuelve a una versión que la app conoce (aquí, a mano), «Actualizar» la abre otra vez.
  await escribirClave(cuenta.uid, DATOS, { ...datos, version: 2 });
  await boton(a, "Actualizar").click();
  await enLaApp(a);

  // A estuvo sin conexión a propósito.
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});
