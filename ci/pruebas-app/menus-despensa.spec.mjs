// Los menús y la despensa con dos aparatos y sin conexión: la guía de S4 (R4, los menús y la despensa en el motor), pasada
// a código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). Pablo la hacía a mano
// en localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta. Lo que se mira, en una sola
// historia, como la usaría una persona con el móvil y el ordenador:
// - generar el menú en A y verlo en B sin recargar; confirmarlo en A y verlo confirmado en B;
// - tachar en A, sin conexión, una fila de la lista de la compra: al volver la conexión, la compra entra en la despensa de
//   B («la lista de la compra tachada se apunta sola»);
// - marcar «Hecha» una comida en B descuenta de la despensa de A, y desmarcarla lo devuelve (solo con el menú confirmado);
// - un recuento hecho en A sin conexión y un descuento posterior en B: al volver la conexión, los dos aparatos acaban con
//   el recuento menos el descuento (el recuento no se come el descuento que vino después, ni lo cuenta dos veces: S4,
//   §4.2 del diseño, el caso I1);
// - la lista de limpieza («Bajo el fregadero»), de un aparato al otro;
// - «Descargar mis datos» con el menú y la despensa.
// Lo demás que pedía el diseño de S4 para la prueba a mano (deshacer, cambiar raciones en los dos, «Cambié algo», borrar un
// alimento con la despensa abierta en el otro, tachar la compra sin conexión mientras el otro marca una comida) no está aquí:
// cada caso tiene el suyo con dos aparatos y la nube falsa en validacion/ (menus-despensa-sincro-pruebas.js), con los
// gramos calculados a mano, que con un menú al azar aquí no se pueden fijar. Esta historia se queda con el camino de cada
// día y con el caso que el diseño señaló como el de más riesgo (I1).
// Y, aparte, la prueba 5 de la guía de S2b: la lista de la compra del Menú simple tachada desde los dos, y lo tachado sin
// conexión en una lista que otro aparato ha cambiado por la de un menú nuevo.
// Los menús salen al azar, pero el cuestionario de la cuenta (hacerAlta) solo elige un carbohidrato, el arroz: la comida
// y la cena siempre lo llevan, y es lo que se mira en la despensa.

import {
  test, expect, cuentaEnDosAparatos, irA, boton, cambiarEnLaHoja, estoyEnLaSemana, filaComida, botonMarcar, cerrarVentana, indicadorGuardado, noCruzarMedianoche,
  leerClave, hoyEnEspana, descargarMisDatos, archivoDelZip, DATOS, LLEGA_EN, AVISO_DESCARTADA, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const ARROZ = "Arroz basmati (crudo, Hacendado)";
const CANTIDAD = "Cantidad aproximada en gramos";
const DESPENSA = "rueda-de-platos:despensa-v1";

// «¿Qué tengo?» en su vista de lista (la del dibujo no enseña las cantidades escritas).
async function abrirDespensa(pagina) {
  await irA(pagina, "¿Qué tengo?");
  const vista = pagina.getByRole("button", { name: /^(Dibujo|Lista)$/ }); // la de la última vez se recuerda en el aparato
  await expect(vista).toBeVisible();
  if ((await vista.textContent()).trim() === "Dibujo") await cambiarEnLaHoja(pagina, "Dibujo", "Lista");
}

// La fila de un alimento en la lista de la despensa: la caja más pequeña con su nombre y su campo de cantidad.
const filaDespensa = (pagina, nombre) =>
  pagina.locator("div").filter({ has: pagina.getByText(nombre, { exact: true }) }).filter({ has: pagina.getByLabel(CANTIDAD) }).last();

// Los gramos que enseña la despensa de un alimento (lo escrito en su campo), o null si no está.
async function gramos(pagina, nombre) {
  const fila = filaDespensa(pagina, nombre);
  if ((await fila.count()) === 0) return null;
  const valor = await fila.getByLabel(CANTIDAD).inputValue();
  return valor === "" ? null : Number(valor.replace(",", "."));
}

// Marca o desmarca la comida de hoy de ese tipo en el Menú completo (que tiene que estar abierto).
async function alternarComida(pagina, tipo, esperado) {
  await filaComida(pagina, tipo).click();
  await botonMarcar(pagina).click();
  await expect(botonMarcar(pagina)).toHaveText(esperado);
  await cerrarVentana(pagina);
}

test("S4: menús y despensa en dos aparatos, con la compra, las comidas hechas y un recuento sin conexión", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  // Los gramos del arroz en la despensa del emulador (null si no está). Su id es el del catálogo de la cuenta.
  const arrozEnLaNube = async () => {
    const id = ((await leerClave(cuenta.uid, DATOS))?.foods || []).find((f) => f.name === ARROZ)?.id;
    const items = (await leerClave(cuenta.uid, DESPENSA))?.items || [];
    return items.find((i) => i.foodId === id)?.gramos ?? null;
  };

  // 1. El menú, generado en A, llega a B sin recargar (desde S4 los menús se escuchan).
  await irA(a, "Menú completo");
  await irA(b, "Menú completo");
  await expect(b.getByText("Todavía no has generado ningún menú.", { exact: false })).toBeVisible();
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(filaComida(a, "Desayuno")).toBeVisible();
  // Solo se marca la comida de hoy, y en sábado y domingo el menú nuevo empieza el lunes que viene.
  await estoyEnLaSemana(a, "Semana 1");
  await expect(filaComida(b, "Desayuno")).toBeVisible({ timeout: LLEGA_EN });
  await expect(boton(b, "Confirmar menú")).toBeVisible();

  // 2. A lo confirma, y B lo ve confirmado.
  await boton(a, "Confirmar menú").click();
  await expect(boton(a, "Quitar confirmación")).toBeVisible();
  await expect(b.getByText(/^Menú confirmado/)).toBeVisible({ timeout: LLEGA_EN });
  await expect(boton(b, "Confirmar menú")).toHaveCount(0);

  // 3. B mira la despensa: aún no hay arroz. A, sin conexión, tacha el arroz en la lista de la compra («lo he comprado»).
  await abrirDespensa(b);
  await expect(b.getByText(ARROZ, { exact: true })).toHaveCount(0);
  await A.conConexion(false);
  await boton(a, "🛒 Lista de la compra").click();
  await a.getByRole("checkbox", { name: ARROZ }).click(); // el único de su carpeta: se va a «Listas»
  await expect(a.getByText(/^1 de \d+$/)).toBeVisible();
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });
  await b.waitForTimeout(3000);
  await expect(filaDespensa(b, ARROZ)).toHaveCount(0);

  // 4. Con la conexión de vuelta, la compra entra en la despensa de B, sin recargar.
  await A.conConexion(true);
  await expect(filaDespensa(b, ARROZ)).toHaveCount(1, { timeout: LLEGA_EN });
  const comprado = await gramos(b, ARROZ);
  expect(comprado).toBeGreaterThan(0);

  // 5. B marca la comida de hoy (lleva arroz): se descuenta de la despensa de A; al desmarcarla, vuelve todo.
  await abrirDespensa(a);
  await expect.poll(() => gramos(a, ARROZ), { timeout: LLEGA_EN }).toBe(comprado);
  await irA(b, "Menú completo");
  await alternarComida(b, "Comida", "Completada hoy");
  await expect.poll(() => gramos(a, ARROZ), { timeout: LLEGA_EN }).toBeLessThan(comprado);
  await alternarComida(b, "Comida", "Marcar como completada hoy");
  await expect.poll(() => gramos(a, ARROZ), { timeout: LLEGA_EN }).toBe(comprado);

  // 6. A, sin conexión, recuenta el arroz: hay 300 g. Después, B (con conexión) marca la cena, que descuenta arroz. B ve
  //    su descuento sobre lo de antes (el recuento de A aún no ha llegado): de ahí sale cuánto arroz lleva la cena.
  await A.conConexion(false);
  await filaDespensa(a, ARROZ).getByLabel(CANTIDAD).fill("300");
  await filaDespensa(a, ARROZ).getByLabel(CANTIDAD).press("Tab");
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });
  await alternarComida(b, "Cena", "Completada hoy");
  await abrirDespensa(b);
  await expect.poll(() => gramos(b, ARROZ), { timeout: LLEGA_EN }).toBeLessThan(comprado);
  const cena = comprado - (await gramos(b, ARROZ));
  expect(cena).toBeGreaterThan(0);
  expect(cena).toBeLessThan(300);
  //    El caso I1 es que el recuento llegue a la nube **después** del descuento: entonces el recuento tiene que sumarle lo
  //    descontado más tarde. B envía su descuento ~1 s después de marcar (junta los cambios), así que, si A recuperara la
  //    conexión ya, lo normal sería que su recuento llegara antes, y la prueba pasaría sin pasar por ese caso (pasaba igual
  //    con la suma quitada: revisión de 15b-3b, I2). Se espera a ver el descuento de B en el emulador.
  await expect.poll(arrozEnLaNube, { timeout: LLEGA_EN, message: "el descuento de B no ha llegado a la nube" }).toBeCloseTo(comprado - cena, 0);

  // 7. Con la conexión de vuelta en A, su recuento llega después del descuento: en los dos, el recuento menos el descuento
  //    que vino después (no 300, que sería comerse el descuento). En el emulador, lo mismo.
  await A.conConexion(true);
  for (const pagina of [a, b]) {
    await expect.poll(() => gramos(pagina, ARROZ), { timeout: LLEGA_EN, message: `arroz en ${pagina === a ? "A" : "B"}` }).toBeCloseTo(300 - cena, 0);
  }
  await expect.poll(arrozEnLaNube, { timeout: LLEGA_EN }).toBeCloseTo(300 - cena, 0);

  // 8. La lista de limpieza: lo que A apunta bajo el fregadero lo ve B.
  await boton(a, "+ Lavavajillas").click();
  await expect(b.getByText("Lavavajillas", { exact: true })).toBeVisible({ timeout: LLEGA_EN });

  // 9. «Descargar mis datos» en B lleva el menú confirmado y la despensa como están: el arroz del recuento menos la cena, la
  //    cena de hoy entre lo descontado y el lavavajillas. Sin los campos técnicos del motor (`_g`, `_t`, `_sellos`,
  //    `_aplicadas`).
  const exportado = JSON.parse(archivoDelZip(await descargarMisDatos(b), "datos.json").toString("utf8"));
  //    El menú es una lista de huecos (documentacion/diccionario-datos.md, «Menús»): los mismos que en el emulador.
  const huecos = (menu) => (Array.isArray(menu) ? menu : menu?.slots || []).map((h) => h.id).sort();
  const menuExportado = exportado.menus.completo.menu;
  expect(huecos(menuExportado).length).toBeGreaterThan(0);
  expect(huecos(menuExportado)).toEqual(huecos(await leerClave(cuenta.uid, "rueda-de-platos:menu-v1")));
  expect(JSON.stringify(menuExportado)).not.toMatch(/"_g"|"_t"/);
  expect(exportado.despensa.menuConfirmadoId).toBeTruthy();
  const alimentos = (await leerClave(cuenta.uid, DATOS)).foods;
  const arrozExportado = exportado.despensa.items.find((i) => i.foodId === alimentos.find((f) => f.name === ARROZ).id);
  expect(arrozExportado.gramos).toBeCloseTo(300 - cena, 0);
  expect(Object.keys(exportado.despensa.consumos[hoyEnEspana()] || {})).toContain("Cena");
  expect(exportado.despensa.limpieza.map((c) => c.nombre)).toContain("Lavavajillas");
  expect(JSON.stringify(exportado.despensa)).not.toMatch(/_sellos|_aplicadas|"_t"/);

  // A estuvo sin conexión a propósito.
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("S2b, prueba 5: la lista de la compra del Menú simple tachada desde los dos, y con un menú nuevo generado en el otro", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  const lista = boton(a, "🛒 Lista de la compra");
  // «N de M», arriba de la lista abierta.
  const marcados = (pagina) => pagina.getByText(/^\d+ de \d+$/);
  // Lo tachado baja al final de su nota o se va a «Listas», así que siempre se tacha la primera que quede.
  const tachar = (pagina) => pagina.getByRole("checkbox", { checked: false }).first().click();
  // La lista guardada en el emulador (`listaCompraSimple` de data-v1): `generadoEn` dice de qué menú es, y `marcados`, lo
  // tachado (documentacion/diccionario-datos.md, 5.6).
  const listaEnElEmulador = async () => (await leerClave(cuenta.uid, DATOS))?.listaCompraSimple;

  // 1. A genera el Menú simple y B lo recibe sin recargar (desde S4; antes había que recargar B). Las dos abren la lista.
  await irA(a, "Menú simple");
  await irA(b, "Menú simple");
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(lista).toBeVisible({ timeout: LLEGA_EN });
  await expect(boton(b, "🛒 Lista de la compra")).toBeVisible({ timeout: LLEGA_EN });
  for (const pagina of [a, b]) await boton(pagina, "🛒 Lista de la compra").click();
  await expect(marcados(a)).toHaveText(/^0 de \d+$/);

  // 2. A tacha dos filas: B pasa a 2 sin recargar. B tacha otra: A pasa a 3.
  await tachar(a);
  await expect(marcados(a)).toHaveText(/^1 de \d+$/);
  await tachar(a);
  await expect(marcados(b)).toHaveText(/^2 de \d+$/, { timeout: LLEGA_EN });
  await tachar(b);
  await expect(marcados(a)).toHaveText(/^3 de \d+$/, { timeout: LLEGA_EN });

  // 3. A, sin conexión, tacha otra. B cierra la lista y genera otro menú: su lista es otra, vacía. Al volver la conexión,
  //    A avisa de que lo tachado no se ha guardado (era de la lista del menú de antes), y las dos tienen la lista nueva,
  //    sin nada tachado.
  //    El menú nuevo de B tiene que estar ya en la nube cuando vuelva A: sin esperarlo, la marca de A llegaba antes (en
  //    unos 200 ms ya estaba todo hecho), se aplicaba sobre la lista de entonces y el menú nuevo la vaciaba después, sin
  //    aviso. Eso también está bien (cada cosa en el orden en que llega), pero no es lo que se prueba aquí.
  const antes = (await listaEnElEmulador())?.generadoEn;
  await A.conConexion(false);
  await tachar(a);
  await expect(marcados(a)).toHaveText(/^4 de \d+$/);
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });
  await boton(b, "← Menú simple").click();
  await boton(b, "Generar otro menú").click();
  await expect.poll(async () => (await listaEnElEmulador())?.generadoEn, {
    timeout: LLEGA_EN,
    message: "el menú nuevo de B no ha llegado a la nube",
  }).not.toBe(antes);
  await boton(b, "🛒 Lista de la compra").click();
  await expect(marcados(b)).toHaveText(/^0 de \d+$/);
  await A.conConexion(true);
  await expect(a.getByText(AVISO_DESCARTADA)).toBeVisible({ timeout: LLEGA_EN });
  await expect(marcados(a)).toHaveText(/^0 de \d+$/, { timeout: LLEGA_EN });
  await a.waitForTimeout(3000);
  await expect(marcados(b)).toHaveText(/^0 de \d+$/);
  expect((await listaEnElEmulador())?.marcados).toEqual({});

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});