// Los grupos del catálogo con dos aparatos: las pruebas 11, 12 y 13 de la guía de los grupos (la tercera parte del paquete
// de S2), pasadas a código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). Pablo
// las hacía a mano en localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - prueba 11: «Platos cerrados» en una cuenta sin grupo: el primer plato crea el grupo (uno solo por cuenta);
// - prueba 12: un grupo de proteína nuevo, sus platos con su peso, «Distinto cada semana» con sus números y su tope, cambiar
//   de frecuencia sin perder nada, y el menú generado de punta a punta (cuántas veces sale cada plato en cada semana);
// - prueba 13: borrar un grupo mientras el otro aparato, sin conexión, le añade un plato (aviso, y nada vuelve); un plato que
//   llega con el grupo abierto; y guardar la hoja de un plato de un grupo que el otro acaba de borrar.
// El paso 3 de la prueba 11 («Guardar en Platos cerrados» desde «¿Qué cocino?») es premium y va con las pruebas premium
// (premium.spec.mjs). El paso 5 de la 13 (grupos de antes del 14-sep) no se puede repetir con una cuenta nueva: lo cubre
// la migración de validacion/.

import {
  test, expect, cuentaEnDosAparatos, irA, boton, leerClave, DATOS, LLEGA_EN, AVISO_DESCARTADA, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";
import { abrirGrupo, abrirProteinas, crearGrupo, crearPlatoCerrado, filaPlato, guardarPlatoNuevo, numero } from "./ayudas-platos.mjs";

// El alimento de todos los platos de la prueba: uno de la semilla, que tiene cualquier cuenta. Qué alimento sea da igual
// aquí; lo que se prueba es el grupo.
const HUEVO = "Huevo entero (crudo)";

// Añade un plato al grupo que está desplegado, con 120 g de huevo y, si se dice, su peso en el sorteo.
async function anadirAlGrupo(pagina, nombre, { peso } = {}) {
  await boton(pagina, "Añadir al grupo").click();
  await guardarPlatoNuevo(pagina, nombre, { alimento: HUEVO, gramos: 120, peso });
  await expect(filaPlato(pagina, nombre)).toBeVisible();
}
const deCadaSemana = async (pagina, plato, una, otra) => {
  await expect(numero(pagina, `${plato} · Una semana`)).toHaveValue(una, { timeout: LLEGA_EN });
  await expect(numero(pagina, `${plato} · La otra`)).toHaveValue(otra, { timeout: LLEGA_EN });
};
const conPeso = (pagina, plato, peso) => expect(numero(pagina, `${plato} · Peso`)).toHaveValue(peso, { timeout: LLEGA_EN });

// El grupo y los platos guardados en el emulador: `blocks[]` y los `ingredients[]` de ese grupo (diccionario de datos,
// 5.5). `grupo` es una función que elige el grupo entre los `blocks`.
async function grupoEnElEmulador(uid, grupo) {
  const datos = (await leerClave(uid, DATOS)) || {};
  const bloque = (datos.blocks || []).find(grupo);
  const platos = bloque ? (datos.ingredients || []).filter((i) => i.blockId === bloque.id) : [];
  return { bloque, platos };
}
const platosLlamados = async (uid, nombres) =>
  ((await leerClave(uid, DATOS))?.ingredients || []).filter((i) => nombres.includes(i.name)).map((i) => i.name);

test("Grupos, pruebas 11 y 12: platos cerrados sin grupo, un grupo de proteína con «Distinto cada semana», y el menú", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);

  // Prueba 11. 1. Una cuenta nueva no tiene grupo de platos cerrados: la pantalla lo dice, con su botón (antes, sin grupo, salía vacía y sin él).
  for (const pagina of [a, b]) await irA(pagina, "Platos cerrados");
  await expect(a.getByText("Aún no hay nada. Toca «Añadir» para poner lo primero.")).toBeVisible();
  expect((await grupoEnElEmulador(cuenta.uid, (g) => g.category === "cerrado")).bloque).toBeUndefined();

  // 2. El primer plato crea el grupo, 1 vez cada 2 semanas, en A y en B sin recargar. En el emulador, el grupo `b_cerrados`, sin nombre (la app lo enseña
  //    en el idioma de cada uno), con el plato dentro.
  await crearPlatoCerrado(a, "Prueba cerrado", [[HUEVO, 150]]);
  for (const pagina of [a, b]) {
    await expect(filaPlato(pagina, "Prueba cerrado")).toBeVisible({ timeout: LLEGA_EN });
    await expect(numero(pagina, "Cuántas veces salen")).toHaveValue("1");
    await expect(numero(pagina, "Cuánto sale Prueba cerrado")).toHaveValue("100"); // uno solo sale siempre
  }
  await expect.poll(async () => {
    const { bloque, platos } = await grupoEnElEmulador(cuenta.uid, (g) => g.category === "cerrado");
    return bloque && { id: bloque.id, nombre: bloque.name, platos: platos.map((p) => p.name) };
  }, { timeout: LLEGA_EN }).toEqual({ id: "b_cerrados", nombre: undefined, platos: ["Prueba cerrado"] });

  // 4. Las veces del grupo se cambian en la pantalla, le llegan a B y se deshacen. (El paso 3, desde «¿Qué cocino?», en premium.spec.mjs.)
  await boton(a, "Cuántas veces salen: más").click();
  await expect(numero(b, "Cuántas veces salen")).toHaveValue("2", { timeout: LLEGA_EN });
  await boton(a, "Deshacer").click();
  await expect(numero(b, "Cuántas veces salen")).toHaveValue("1", { timeout: LLEGA_EN });

  // Prueba 12. 1. Un grupo de proteína nuevo, con las 2 veces que trae, en A y en B sin recargar.
  for (const pagina of [a, b]) await abrirProteinas(pagina);
  await crearGrupo(a, "Prueba grupo");
  await expect(filaPlato(b, "Prueba grupo")).toContainText("grupo sin platos", { timeout: LLEGA_EN });
  await abrirGrupo(b, "Prueba grupo");
  for (const pagina of [a, b]) await expect(numero(pagina, "Veces de Prueba grupo cada 2 semanas")).toHaveValue("2");

  // 2. Dos platos, con peso 1 y 3: salen 1 y 3 de cada 4 veces que toca.
  await anadirAlGrupo(a, "Plato 1", { peso: 1 });
  await anadirAlGrupo(a, "Plato 2", { peso: 3 });
  for (const pagina of [a, b]) {
    await conPeso(pagina, "Plato 1", "1");
    await conPeso(pagina, "Plato 2", "3");
    await expect(pagina.getByText("De cada 4 veces que toca:")).toBeVisible();
  }

  // 3. «Distinto cada semana»: Plato 1, 2 y 0; Plato 2, 1 y 1. En total, 3 y 1, y la línea dice que el orden de las semanas se sortea. También en B.
  await boton(a, "Distinto cada semana").click();
  await numero(a, "Plato 1 · Una semana").fill("2");
  await numero(a, "Plato 1 · La otra").fill("0");
  await expect(a.getByText("La app sortea cuál de las dos semanas va primero.")).toBeVisible();
  for (const pagina of [a, b]) {
    await deCadaSemana(pagina, "Plato 1", "2", "0");
    await deCadaSemana(pagina, "Plato 2", "1", "1");
    await expect(pagina.getByText("En total: 3 una semana y 1 la otra")).toBeVisible();
    await expect(filaPlato(pagina, "Prueba grupo")).toContainText("distinto cada semana");
  }

  // 4. El tope: 15 en una semana es más que comida y cena de los 7 días. Se queda en 14, que es lo que deja el otro plato.
  await numero(a, "Plato 2 · La otra").fill("15");
  await numero(a, "Plato 2 · La otra").blur();
  await deCadaSemana(a, "Plato 2", "1", "14");
  await expect(boton(a, "Plato 2 · La otra: más")).toHaveAttribute("aria-disabled", "true");
  await numero(a, "Plato 2 · La otra").fill("1");

  // 5. Cambiar de frecuencia no borra nada: a «Igual siempre» vuelven los pesos; otra vez a «Distinto cada semana», los números.
  await boton(a, "Igual siempre").click();
  await conPeso(a, "Plato 1", "1");
  await conPeso(a, "Plato 2", "3");
  await boton(a, "Distinto cada semana").click();
  await deCadaSemana(a, "Plato 1", "2", "0");
  await deCadaSemana(a, "Plato 2", "1", "1");

  // 6. Un tercer plato con el grupo en «Distinto cada semana»: su hoja pide las veces de cada semana, que empiezan en 1 y 1.
  await boton(a, "Añadir al grupo").click();
  await expect(numero(a, "Veces en una semana")).toHaveValue("1");
  await expect(numero(a, "Veces en la otra")).toHaveValue("1");
  await guardarPlatoNuevo(a, "Plato 3", { alimento: HUEVO, gramos: 120 });
  await deCadaSemana(a, "Plato 3", "1", "1");

  // En el emulador, lo mismo: el grupo con su patrón y cada plato con sus veces de cada semana (y su peso, que se conserva).
  await expect.poll(async () => {
    const { bloque, platos } = await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba grupo");
    return bloque && {
      patron: !!bloque.weeklyPattern,
      platos: Object.fromEntries(platos.map((p) => [p.name, { veces: p.vecesSemanas, peso: p.peso }])),
    };
  }, { timeout: LLEGA_EN }).toEqual({
    patron: true,
    platos: {
      "Plato 1": { veces: [2, 0], peso: 1 },
      "Plato 2": { veces: [1, 1], peso: 3 },
      "Plato 3": { veces: [1, 1], peso: 1 },
    },
  });

  // 7. El menú, de punta a punta: en una semana, Plato 1 sale 2 veces y Plato 2 y Plato 3 una; en la otra, Plato 1
  //    ninguna y Plato 2 y Plato 3 una (cuál va primero es al azar). Y el plato cerrado, una vez en las dos semanas. A mano
  //    se contaba mirando los 14 días; aquí se cuentan los huecos del menú guardado en el emulador.
  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  let huecos = [];
  await expect.poll(async () => {
    const menu = await leerClave(cuenta.uid, "rueda-de-platos:menu-v1");
    huecos = (Array.isArray(menu) ? menu : menu?.slots) || [];
    return huecos.length;
  }, { timeout: LLEGA_EN }).toBeGreaterThan(0);
  const veces = (semana, plato) => huecos.filter((h) => h.week === semana && h.protein === plato).length;
  const semanas = [1, 2].map((s) => ["Plato 1", "Plato 2", "Plato 3"].map((p) => veces(s, p)));
  expect(semanas).toEqual(expect.arrayContaining([[2, 1, 1], [0, 1, 1]]));
  expect(huecos.filter((h) => h.closedDish === "Prueba cerrado")).toHaveLength(1);

  await aparatos.comprobarAlFinal();
});

test("Grupos, prueba 13: borrar un grupo con el otro aparato sin conexión, y con una hoja abierta", async ({ aparatos }) => {
  const { cuenta, a, B, b } = await cuentaEnDosAparatos(aparatos);
  for (const pagina of [a, b]) await abrirProteinas(pagina);
  await crearGrupo(a, "Prueba grupo");
  await anadirAlGrupo(a, "Plato 1");
  await anadirAlGrupo(a, "Plato 2");
  await expect(filaPlato(b, "Prueba grupo")).toContainText("grupo de 2 platos", { timeout: LLEGA_EN });
  await abrirGrupo(b, "Prueba grupo");

  // 1. B se queda sin conexión. A borra el grupo: la ventana dice que se borran también sus platos, y los nombra.
  await B.conConexion(false);
  await boton(a, "Borrar el grupo").click();
  await expect(a.getByText("¿Seguro que quieres borrar «Prueba grupo»? También se borrarán sus platos:")).toBeVisible();
  await expect(a.getByText("Plato 1", { exact: true }).last()).toBeVisible();
  await boton(a, "Borrar").click();
  await expect(a.getByText("Prueba grupo", { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba grupo")).bloque, { timeout: LLEGA_EN })
    .toBeUndefined();

  // 2. B, sin conexión, todavía ve el grupo y le añade «Plato 4». Al volver la conexión, B avisa de que ese cambio no se
  //    ha guardado (el grupo ya no existía), y ni el grupo ni sus platos vuelven en ninguno de los dos, ni en el emulador.
  //    Se mira unos segundos después del aviso, para dar tiempo a que vuelvan si fueran a volver.
  await anadirAlGrupo(b, "Plato 4");
  await B.conConexion(true);
  await expect(b.getByText(AVISO_DESCARTADA)).toBeVisible({ timeout: LLEGA_EN });
  await b.waitForTimeout(3000);
  for (const pagina of [a, b]) {
    await expect(filaPlato(pagina, "Prueba grupo")).toHaveCount(0);
    await expect(filaPlato(pagina, "Plato 4")).toHaveCount(0);
  }
  expect(await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba grupo")).toEqual({ bloque: undefined, platos: [] });
  expect(await platosLlamados(cuenta.uid, ["Plato 1", "Plato 2", "Plato 4"])).toEqual([]);

  // 3. Otro grupo, «Prueba 2», con un plato. Con él desplegado en A, B le añade otro: sale en A sin cerrarlo.
  await crearGrupo(a, "Prueba 2");
  await anadirAlGrupo(a, "Plato X");
  await expect(filaPlato(b, "Prueba 2")).toContainText("grupo de 1 plato", { timeout: LLEGA_EN });
  await abrirGrupo(b, "Prueba 2");
  await anadirAlGrupo(b, "Plato Y");
  await conPeso(a, "Plato Y", "1");

  // 4. Con la hoja de «Plato X» abierta en A y su peso cambiado sin guardar, B borra el grupo. A la guarda: el aviso, y ni el grupo ni el plato vuelven en
  //    ninguno (antes, A los habría vuelto a crear).
  await filaPlato(a, "Plato X").click();
  await numero(a, "Cuánto sale en el grupo").fill("5");
  await boton(b, "Borrar el grupo").click();
  await boton(b, "Borrar").click();
  await expect.poll(async () => (await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba 2")).bloque, { timeout: LLEGA_EN })
    .toBeUndefined();
  await boton(a, "Listo").click();
  await expect(a.getByText(AVISO_DESCARTADA)).toBeVisible({ timeout: LLEGA_EN });
  await a.waitForTimeout(3000);
  for (const pagina of [a, b]) await expect(filaPlato(pagina, "Prueba 2")).toHaveCount(0);
  expect(await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba 2")).toEqual({ bloque: undefined, platos: [] });
  expect(await platosLlamados(cuenta.uid, ["Plato X", "Plato Y"])).toEqual([]);

  // B estuvo sin conexión a propósito: las peticiones cortadas por no tener red son lo esperado.
  await aparatos.comprobarAlFinal({ admitidos: { B: ERRORES_SIN_CONEXION } });
});
