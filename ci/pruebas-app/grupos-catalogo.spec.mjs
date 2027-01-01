// Los grupos del catálogo con dos aparatos: las pruebas 11, 12 y 13 de la guía de los grupos (la tercera parte del paquete
// de S2), pasadas a código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). Pablo
// las hacía a mano en localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - prueba 11: «Platos cerrados» en una cuenta sin grupo: el primer plato crea el grupo (uno solo por cuenta);
// - prueba 12: un grupo de proteína nuevo, sus platos con su peso, «Distinto cada semana» con su tabla y su tope, cambiar
//   de frecuencia sin perder nada, y el menú generado de punta a punta (cuántas veces sale cada plato en cada semana);
// - prueba 13: borrar un grupo mientras el otro aparato, sin conexión, le añade un plato (aviso, y nada vuelve); un
//   editor abierto que no se pone al día solo; y guardar el editor de un grupo que el otro acaba de borrar.
// El paso 3 de la prueba 11 («Guardar como plato cerrado» desde «¿Qué cocino?») es premium y va con las pruebas premium
// (premium.spec.mjs). El paso 5 de la 13 (grupos de antes del 14-sep) no se puede repetir con una cuenta nueva: lo cubre
// la migración de validacion/.

import {
  test, expect, cuentaEnDosAparatos, irA, boton, campo, filaCon, botonIcono, leerClave,
  DATOS, LLEGA_EN, AVISO_DESCARTADA, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

// El alimento de todos los platos de la prueba: uno de la semilla, que tiene cualquier cuenta. Qué alimento sea da igual
// aquí; lo que se prueba es el grupo.
const HUEVO = "Huevo entero (crudo)";
const NOMBRE_PLATO = "Ej: Salmón";

// Platos → una sección («Macros», «Comidas especiales»...) → una carpeta («Proteínas», «Platos cerrados»...). Los
// botones de las secciones llevan debajo su descripción («Macros proteína, hidratos...»): se buscan por cómo empiezan.
async function abrirCarpeta(pagina, seccion, carpeta) {
  await irA(pagina, "Platos");
  await pagina.getByRole("button", { name: new RegExp(`^${seccion}`) }).click();
  await boton(pagina, carpeta).click();
}

// La tarjeta de un grupo de proteína: la caja con su nombre y su botón «Añadir al grupo». Su primer lápiz y su primera
// papelera son los del grupo (los de cada plato van después).
const tarjetaGrupo = (pagina, nombre) =>
  pagina.locator("div")
    .filter({ has: pagina.getByText(nombre, { exact: true }) })
    .filter({ has: boton(pagina, "Añadir al grupo") })
    .last();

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

// Crea un grupo de proteína con ese nombre y las veces que trae (2 cada 2 semanas). La carpeta Proteínas, abierta.
async function crearGrupo(pagina, nombre) {
  await boton(pagina, "Crear grupo").click();
  await pagina.getByPlaceholder("Ej: Carne picada").fill(nombre);
  await boton(pagina, "Guardar").click();
  await expect(tarjetaGrupo(pagina, nombre)).toBeVisible();
}

// Añade un plato a un grupo de proteína («Añadir al grupo»), con 120 g de huevo y, si se dice, su peso en el sorteo.
async function anadirAlGrupo(pagina, grupo, nombre, { peso } = {}) {
  await boton(tarjetaGrupo(pagina, grupo), "Añadir al grupo").click();
  await pagina.getByPlaceholder(NOMBRE_PLATO).fill(nombre);
  await campo(pagina, "Alimento de la base de datos").selectOption({ label: HUEVO });
  await pagina.getByPlaceholder("Ej: 150").fill("120");
  if (peso !== undefined) await campo(pagina, "Peso dentro del grupo").fill(String(peso));
  await boton(pagina, "Guardar").click();
  await expect(pagina.getByPlaceholder(NOMBRE_PLATO)).toBeHidden();
}

// El editor del grupo (su lápiz), y la frecuencia elegida en él.
const abrirEditorGrupo = (pagina, grupo) => botonIcono(tarjetaGrupo(pagina, grupo), "pencil").click();
const frecuencia = (pagina, cual) =>
  pagina.getByRole("radio", { name: cual === "semanal" ? "Distinto cada semana" : "Un número de veces cada 2 semanas" }).check();

test("Grupos, pruebas 11 y 12: platos cerrados sin grupo, un grupo de proteína con «Distinto cada semana», y el menú", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);

  // Prueba 11. 1. Una cuenta nueva no tiene grupo de platos cerrados: la pantalla enseña «Añadir plato cerrado» (antes, sin
  //    grupo, salía vacía y sin botón).
  for (const pagina of [a, b]) await abrirCarpeta(pagina, "Comidas especiales", "Platos cerrados");
  await expect(boton(a, "Añadir plato cerrado")).toBeVisible();
  expect((await grupoEnElEmulador(cuenta.uid, (g) => g.category === "cerrado")).bloque).toBeUndefined();

  // 2. El primer plato crea el grupo: la tarjeta «Platos cerrados», 1 vez cada 2 semanas, en A y en B sin recargar. En el
  //    emulador, el grupo `b_cerrados`, sin nombre (la app lo enseña en el idioma de cada uno), con el plato dentro.
  await boton(a, "Añadir plato cerrado").click();
  await a.getByPlaceholder(NOMBRE_PLATO).fill("Prueba cerrado");
  await boton(a, "Añadir ingrediente").click();
  await a.locator("select").filter({ has: a.locator("option", { hasText: "— Elige un alimento —" }) }).last().selectOption({ label: HUEVO });
  await a.getByPlaceholder("g", { exact: true }).last().fill("150");
  await boton(a, "Guardar").click();
  for (const pagina of [a, b]) {
    await expect(pagina.getByText("Grupo · 1× cada 2 semanas", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
    await expect(pagina.getByText("Cada vez que le toca al grupo, se sortea cuál de sus platos sale, según su porcentaje y procurando no repetir.")).toBeVisible();
    await expect(pagina.getByText("Prueba cerrado", { exact: true })).toBeVisible();
    await expect(boton(pagina, "Añadir plato cerrado")).toBeVisible();
  }
  await expect.poll(async () => {
    const { bloque, platos } = await grupoEnElEmulador(cuenta.uid, (g) => g.category === "cerrado");
    return bloque && { id: bloque.id, nombre: bloque.name, platos: platos.map((p) => p.name) };
  }, { timeout: LLEGA_EN }).toEqual({ id: "b_cerrados", nombre: undefined, platos: ["Prueba cerrado"] });

  // 4. El lápiz de la tarjeta abre la frecuencia del grupo, con su nombre en el idioma de la app. (El paso 3, desde «¿Qué
  //    cocino?», en premium.spec.mjs.)
  await botonIcono(filaCon(a, "Platos cerrados", "pencil"), "pencil").click();
  await expect(a.getByText("Frecuencia de \"Platos cerrados\"")).toBeVisible();
  await boton(a, "Cancelar").click();

  // Prueba 12. 1. Un grupo de proteína nuevo, con las 2 veces que trae: su tarjeta, con la línea de cómo se sortea, en A y
  //    en B sin recargar.
  for (const pagina of [a, b]) await abrirCarpeta(pagina, "Macros", "Proteínas");
  await crearGrupo(a, "Prueba grupo");
  for (const pagina of [a, b]) {
    await expect(tarjetaGrupo(pagina, "Prueba grupo")).toContainText("Grupo · 2× cada 2 semanas", { timeout: LLEGA_EN });
    await expect(tarjetaGrupo(pagina, "Prueba grupo"))
      .toContainText("Cada vez que le toca al grupo, se sortea cuál de sus platos sale, según su peso.");
  }

  // 2. Dos platos, con peso 1 y 3: cada uno enseña el suyo.
  await anadirAlGrupo(a, "Prueba grupo", "Plato 1", { peso: 1 });
  await anadirAlGrupo(a, "Prueba grupo", "Plato 2", { peso: 3 });
  await expect(filaCon(a, "Plato 1", "pencil")).toContainText("peso 1");
  await expect(filaCon(a, "Plato 2", "pencil")).toContainText("peso 3");

  // 3. «Distinto cada semana»: Plato 1, 2 y 0; Plato 2, 1 y 1. La fila «Total» suma cada semana (3 y 1), y la línea dice que
  //    el orden de las semanas se sortea. Al guardar, la tarjeta enseña los números de cada plato, también en B.
  await abrirEditorGrupo(a, "Prueba grupo");
  await frecuencia(a, "semanal");
  await a.getByLabel("Plato 1 · Una semana").fill("2");
  await a.getByLabel("Plato 1 · La otra").fill("0");
  await a.getByLabel("Plato 2 · Una semana").fill("1");
  await a.getByLabel("Plato 2 · La otra").fill("1");
  await expect(a.getByRole("row", { name: /^Total/ }).getByRole("cell")).toHaveText(["Total", "3", "1"]);
  await expect(a.getByText("La app sortea cuál de las dos semanas va primero.").first()).toBeVisible();
  await boton(a, "Guardar").click();
  for (const pagina of [a, b]) {
    await expect(tarjetaGrupo(pagina, "Prueba grupo")).toContainText("Grupo · distinto cada semana", { timeout: LLEGA_EN });
    await expect(filaCon(pagina, "Plato 1", "pencil")).toContainText("2 y 0");
    await expect(filaCon(pagina, "Plato 2", "pencil")).toContainText("1 y 1");
  }

  // 4. El tope: 15 en una semana es más que comida y cena de los 7 días. Lo dice en rojo y «Guardar» se desactiva (a mano,
  //    «no hace nada»). Al cancelar, el grupo sigue como estaba.
  await abrirEditorGrupo(a, "Prueba grupo");
  await a.getByLabel("Plato 2 · La otra").fill("15");
  await expect(a.getByText(/^En una semana, el grupo puede salir como mucho 14 veces/)).toBeVisible();
  await expect(boton(a, "Guardar")).toBeDisabled();
  await boton(a, "Cancelar").click();
  await expect(filaCon(a, "Plato 2", "pencil")).toContainText("1 y 1");

  // 5. Cambiar de frecuencia no borra nada: a «veces» vuelven los pesos; otra vez a «Distinto cada semana», los números.
  await abrirEditorGrupo(a, "Prueba grupo");
  await frecuencia(a, "veces");
  await boton(a, "Guardar").click();
  await expect(filaCon(a, "Plato 1", "pencil")).toContainText("peso 1");
  await expect(filaCon(a, "Plato 2", "pencil")).toContainText("peso 3");
  await abrirEditorGrupo(a, "Prueba grupo");
  await frecuencia(a, "semanal");
  await boton(a, "Guardar").click();
  await expect(filaCon(a, "Plato 1", "pencil")).toContainText("2 y 0");
  await expect(filaCon(a, "Plato 2", "pencil")).toContainText("1 y 1");

  // 6. Un tercer plato con el grupo en «Distinto cada semana»: el editor pide las veces de cada semana, que empiezan en 1 y 1.
  await boton(tarjetaGrupo(a, "Prueba grupo"), "Añadir al grupo").click();
  await expect(campo(a, "Veces en una semana")).toHaveValue("1");
  await expect(campo(a, "Veces en la otra")).toHaveValue("1");
  await a.getByPlaceholder(NOMBRE_PLATO).fill("Plato 3");
  await campo(a, "Alimento de la base de datos").selectOption({ label: HUEVO });
  await a.getByPlaceholder("Ej: 150").fill("120");
  await boton(a, "Guardar").click();
  await expect(filaCon(a, "Plato 3", "pencil")).toContainText("1 y 1");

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

test("Grupos, prueba 13: borrar un grupo con el otro aparato sin conexión, y los editores abiertos", async ({ aparatos }) => {
  const { cuenta, a, B, b } = await cuentaEnDosAparatos(aparatos);
  for (const pagina of [a, b]) await abrirCarpeta(pagina, "Macros", "Proteínas");
  await crearGrupo(a, "Prueba grupo");
  await anadirAlGrupo(a, "Prueba grupo", "Plato 1");
  await anadirAlGrupo(a, "Prueba grupo", "Plato 2");
  await expect(tarjetaGrupo(b, "Prueba grupo")).toContainText("Plato 2", { timeout: LLEGA_EN });

  // 1. B se queda sin conexión. A borra el grupo: la ventana dice que se borran también sus platos, y los nombra.
  await B.conConexion(false);
  await botonIcono(tarjetaGrupo(a, "Prueba grupo"), "trash2").click();
  await expect(a.getByText("¿Seguro que quieres borrar «Prueba grupo»? También se borrarán sus platos:")).toBeVisible();
  await expect(a.getByText("Plato 1", { exact: true }).last()).toBeVisible();
  await boton(a, "Borrar").click();
  await expect(a.getByText("Prueba grupo", { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba grupo")).bloque, { timeout: LLEGA_EN })
    .toBeUndefined();

  // 2. B, sin conexión, todavía ve el grupo y le añade «Plato 4». Al volver la conexión, B avisa de que ese cambio no se
  //    ha guardado (el grupo ya no existía), y ni el grupo ni sus platos vuelven en ninguno de los dos, ni en el emulador.
  //    Se mira unos segundos después del aviso, para dar tiempo a que vuelvan si fueran a volver.
  await anadirAlGrupo(b, "Prueba grupo", "Plato 4");
  await B.conConexion(true);
  await expect(b.getByText(AVISO_DESCARTADA)).toBeVisible({ timeout: LLEGA_EN });
  await b.waitForTimeout(3000);
  for (const pagina of [a, b]) {
    await expect(pagina.getByText("Prueba grupo", { exact: true })).toHaveCount(0);
    await expect(pagina.getByText("Plato 4", { exact: true })).toHaveCount(0);
  }
  expect(await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba grupo")).toEqual({ bloque: undefined, platos: [] });
  expect(await platosLlamados(cuenta.uid, ["Plato 1", "Plato 2", "Plato 4"])).toEqual([]);

  // 3. Otro grupo, «Prueba 2», con un plato. A deja abierto su editor y B le añade otro plato: le llega a A (se ve en la
  //    pantalla, detrás del editor), pero el editor abierto no cambia solo, a propósito (no se mueve lo que uno está
  //    editando). Al cerrarlo y volver a abrirlo, ahí está.
  await crearGrupo(a, "Prueba 2");
  await anadirAlGrupo(a, "Prueba 2", "Plato X");
  await expect(tarjetaGrupo(b, "Prueba 2")).toContainText("Plato X", { timeout: LLEGA_EN });
  await abrirEditorGrupo(a, "Prueba 2");
  await expect(a.getByLabel("Plato X · Peso")).toBeVisible();
  await anadirAlGrupo(b, "Prueba 2", "Plato Y");
  await expect(tarjetaGrupo(a, "Prueba 2")).toContainText("Plato Y", { timeout: LLEGA_EN });
  await expect(a.getByLabel("Plato Y · Peso")).toHaveCount(0);
  await boton(a, "Cancelar").click();
  await abrirEditorGrupo(a, "Prueba 2");
  await expect(a.getByLabel("Plato Y · Peso")).toBeVisible();

  // 4. Con el editor de «Prueba 2» abierto en A, el peso de un plato cambiado sin guardar. B borra el grupo. A guarda: el
  //    aviso, y el grupo no vuelve en ninguno (antes, A lo habría vuelto a crear).
  await a.getByLabel("Plato X · Peso").fill("5");
  await botonIcono(tarjetaGrupo(b, "Prueba 2"), "trash2").click();
  await boton(b, "Borrar").click();
  await expect.poll(async () => (await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba 2")).bloque, { timeout: LLEGA_EN })
    .toBeUndefined();
  await boton(a, "Guardar").click();
  await expect(a.getByText(AVISO_DESCARTADA)).toBeVisible({ timeout: LLEGA_EN });
  await a.waitForTimeout(3000);
  for (const pagina of [a, b]) await expect(pagina.getByText("Prueba 2", { exact: true })).toHaveCount(0);
  expect(await grupoEnElEmulador(cuenta.uid, (g) => g.name === "Prueba 2")).toEqual({ bloque: undefined, platos: [] });

  // B estuvo sin conexión a propósito: las peticiones cortadas por no tener red son lo esperado.
  await aparatos.comprobarAlFinal({ admitidos: { B: ERRORES_SIN_CONEXION } });
});
