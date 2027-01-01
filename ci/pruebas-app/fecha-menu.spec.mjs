// La fecha del menú (documentacion/menu.md, «La fecha del menú»), como la usa una persona:
// - generar pone una fecha sin preguntar; «Cambiar» → «Semana 2» coloca la pantalla en hoy, en la semana 2, y el otro aparato lo ve sin
//   recargar. Un cambio hecho sin conexión sale al abrir otra pestaña con red;
// - un menú que ha acabado lo dice; repetirlo da uno nuevo con todo por comprar, y «Deshacer» vuelve al de antes;
// - un menú de antes, sin fecha, sigue sin ella hasta que se dice en qué semana se va;
// - el Menú simple tiene la suya, y no toca la del completo;
// - la compra no pide los días anteriores a generar el menú, en las dos listas y en lo que se comparte, y el menú sigue confirmado.
// El menú acabado y el de antes se escriben en el emulador (cambiando su `inicio`), en vez de mover el reloj del navegador: con él
// se moverían también la sesión y los sellos del motor. Ninguna espera ver un día concreto nada más generar: en sábado o domingo, el
// menú nuevo empieza el lunes que viene. La de la compra tampoco depende del día en que se ejecute: el menú, su lunes y cuándo se generó son
// siempre los mismos. Las cuentas de fechas, a mano, en validacion/ (fecha-menu-pruebas.js).
import {
  test, expect, APP, cuentaEnDosAparatos, irA, boton, enLaApp, filaComida, botonMarcar, cerrarVentana, indicadorGuardado, noCruzarMedianoche, estoyEnLaSemana, masDias, nombreDelDia,
  leerClave, escribirClave, hoyEnEspana, claveMesComidas, LLEGA_EN, ERRORES_SIN_CONEXION, DATOS,
} from "./ayudas-app.mjs";

const HISTORIAL = "rueda-de-platos:history-v1";
const MENU = "rueda-de-platos:menu-v1";
const lunesDe = (fecha) => masDias(fecha, -((new Date(fecha + "T12:00:00Z").getUTCDay() + 6) % 7));
const inicios = async (uid, clave = HISTORIAL) => ((await leerClave(uid, clave)) || []).map((e) => e.inicio ?? null);
const dia = (pagina, nombre) => pagina.getByRole("button", { name: new RegExp(`^${nombre}( \\(hoy\\))?$`) });
const elegido = (pagina, nombre) => expect(dia(pagina, nombre)).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
const seVeSinMarcar = async (pagina) => {
  await expect(pagina.getByText("Total de la comida")).toBeVisible();
  await expect(botonMarcar(pagina)).toHaveCount(0);
  await expect(boton(pagina, "Cambié algo")).toHaveCount(0);
};
const generar = async (pagina) => {
  await boton(pagina, "Generar menú (2 semanas)").click();
  await expect(boton(pagina, "🛒 Lista de la compra")).toBeVisible();
};

test("La fecha del menú: se cambia en un aparato y se ve en el otro, y sin conexión sale al volver", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  const lunes = lunesDe(hoy);
  const finde = masDias(lunes, 5) <= hoy;
  await irA(a, "Menú completo");
  await generar(a);

  // 1. La fecha puesta sola: esta semana o, en sábado y domingo, la que viene. No se ha preguntado nada.
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([finde ? masDias(lunes, 7) : lunes]);
  await irA(b, "Menú completo");
  await expect(b.getByText(finde ? /^Empieza el lunes / : /^Del .+ al /).first()).toBeVisible({ timeout: LLEGA_EN });

  // 2. «Semana 2»: empezó el lunes pasado. Los dos se colocan en hoy, y solo hay un «hoy»: el de la semana 2.
  await estoyEnLaSemana(a, "Semana 2");
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([masDias(lunes, -7)]);
  for (const p of [a, b]) {
    await expect(p.getByRole("button", { name: `${nombreDelDia(hoy)} (hoy)`, exact: true })).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
    await boton(p, "Semana 1").click();
    await expect(p.getByRole("button", { name: / \(hoy\)$/ })).toHaveCount(0);
    await boton(p, "Semana 2").click();
  }

  // 3. «Hecha» en la cena de hoy guarda la semana y el día de verdad, también en B.
  await filaComida(b, "Cena").click();
  await botonMarcar(b).click();
  const cena = async () => (await leerClave(cuenta.uid, claveMesComidas(hoy)))?.comidasCompletadas?.[hoy]?.Cena;
  await expect.poll(async () => { const r = await cena(); return r && [r.semana, r.dia, r.fechaMenu]; }, { timeout: LLEGA_EN }).toEqual([2, nombreDelDia(hoy), hoy]);
  await cerrarVentana(b);
  //    La del mismo día de la semana 1 no es la de hoy: no sale hecha ni se puede marcar.
  await boton(b, "Semana 1").click();
  await filaComida(b, "Cena").click();
  await seVeSinMarcar(b);
  await cerrarVentana(b);
  await boton(b, "Semana 2").click();

  // 4. A, sin conexión, dice que va por la 1 y se cierra. Al abrir otra pestaña con red, sale, y B lo ve.
  await A.conConexion(false);
  await estoyEnLaSemana(a, "Semana 1");
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });
  expect(await inicios(cuenta.uid)).toEqual([masDias(lunes, -7)]);
  await a.close();
  await A.conConexion(true);
  const a2 = await A.pestana();
  await a2.goto(APP);
  await enLaApp(a2);
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([lunes]);
  await boton(b, "Semana 2").click();
  await expect(b.getByRole("button", { name: / \(hoy\)$/ })).toHaveCount(0, { timeout: LLEGA_EN });

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("La fecha del menú: uno que ha acabado se repite como nuevo, uno de antes sigue sin fecha, y el simple tiene la suya", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  const lunes = lunesDe(hoy);
  const ponerInicio = async (inicio) => {
    const historial = await leerClave(cuenta.uid, HISTORIAL);
    await escribirClave(cuenta.uid, HISTORIAL, historial.map(({ inicio: _, _i, ...e }) => (inicio ? { ...e, inicio } : e)));
  };
  await irA(a, "Menú completo");
  await generar(a);
  await expect.poll(async () => (await inicios(cuenta.uid)).length, { timeout: LLEGA_EN }).toBe(1);

  // 1. Un menú de antes: sin fecha. Se dice, sale el día de hoy y abrir la pantalla no escribe nada.
  await ponerInicio(null);
  await expect(a.getByText("No se sabe en qué semana vas")).toBeVisible({ timeout: LLEGA_EN });
  await elegido(a, nombreDelDia(hoy));
  await irA(a, "¿Qué tengo?");
  await irA(a, "Menú completo");
  await a.waitForTimeout(3000);
  expect(await inicios(cuenta.uid)).toEqual([null]);
  //    Sin fecha, la de hoy es la de ese día de la semana, en las dos semanas.
  for (const semana of ["Semana 1", "Semana 2", "Semana 1"]) {
    await boton(a, semana).click();
    await filaComida(a, "Cena").click();
    await expect(botonMarcar(a)).toHaveText("Marcar como completada hoy");
    await cerrarVentana(a);
  }
  await boton(a, "Decirlo").click();
  await a.getByRole("button", { name: /^Semana 1 El menú / }).click();
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([lunes]);

  // 2. Acabado hace una semana. Con la comida marcada, para que haya algo hecho en la primera vuelta. Repetirlo: un menú nuevo, sin confirmar,
  //    con los mismos platos, otros ids y todo por comprar.
  await filaComida(a, "Comida").click();
  await botonMarcar(a).click();
  await cerrarVentana(a);
  // La misma comida, hecha también tres semanas antes, en aquella vuelta: «otra vuelta» se cuenta desde lo que se hizo.
  const mes = claveMesComidas(hoy);
  await expect.poll(async () => (await leerClave(cuenta.uid, mes))?.comidasCompletadas?.[hoy]?.Comida?.hecha, { timeout: LLEGA_EN }).toBe(true);
  const marcada = (await leerClave(cuenta.uid, mes)).comidasCompletadas[hoy].Comida;
  const entonces = masDias(hoy, -21);
  const mesDeEntonces = claveMesComidas(entonces);
  const documento = (await leerClave(cuenta.uid, mesDeEntonces)) || { version: 1, mes: entonces.slice(0, 7), comidasCompletadas: {} };
  await escribirClave(cuenta.uid, mesDeEntonces, { ...documento, comidasCompletadas: { ...documento.comidasCompletadas, [entonces]: { Comida: { ...marcada, fechaMenu: entonces } } } });
  await ponerInicio(masDias(lunes, -21));
  await expect(a.getByText(/^Este menú acabó el domingo /)).toBeVisible({ timeout: LLEGA_EN });
  //    Ya no tiene una comida de hoy: la misma que se acaba de marcar se abre sin el botón.
  await filaComida(a, "Comida").click();
  await seVeSinMarcar(a);
  await cerrarVentana(a);
  const antes = await leerClave(cuenta.uid, MENU);
  // Con un plato que ya no está en el catálogo no se ofrece repetirlo, y se dice por qué.
  await escribirClave(cuenta.uid, MENU, antes.map((h) => (h.carbo ? { ...h, carbo: "Un plato que ya no está" } : h)));
  await expect(a.getByText(/No se puede repetir: /)).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByRole("button", { name: /^Repetirlo desde el lunes / })).toHaveCount(0);
  await escribirClave(cuenta.uid, MENU, antes);
  await expect(a.getByText(/No se puede repetir: /)).toHaveCount(0, { timeout: LLEGA_EN });
  await a.getByRole("button", { name: /^Repetirlo desde el lunes / }).click();
  await expect(a.getByText(/^Este menú acabó el domingo /)).toHaveCount(0);
  const finde = masDias(lunes, 5) <= hoy;
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([finde ? masDias(lunes, 7) : lunes, masDias(lunes, -21)]);
  const repetido = await leerClave(cuenta.uid, MENU);
  const platos = (m) => m.map((h) => [h.week, h.day, h.mealType, h.protein, h.carbo, h.verdura, h.item, h.raciones]);
  expect(platos(repetido)).toEqual(platos(antes));
  expect(repetido.filter((h) => antes.some((x) => x.id === h.id))).toEqual([]);
  await boton(a, "🛒 Lista de la compra").click();
  await expect(a.getByText(/^\d+ por comprar$/)).toBeVisible();
  await boton(a, "← Menú completo").click();
  await boton(a, "Deshacer").click();
  await expect(a.getByText(/^Este menú acabó el domingo /)).toBeVisible();

  // 3. Desde «Cambiar la fecha», empezar esta semana también es otra vuelta, y lo avisa antes de tocarlo.
  await boton(a, "Cambiar la fecha").click();
  await a.getByRole("button", { name: /^Semana 1 .*Será un menú nuevo/ }).click();
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([lunes, masDias(lunes, -21)]);
  await elegido(a, nombreDelDia(hoy));

  // 4. «No comí» en la cena de hoy con un menú que aún no ha empezado: se guarda sin decir de qué comida era. Al corregir la fecha sí se
  //    sabría, y el recuadro dice que hay que ponerla otra vez para que cuente.
  await estoyEnLaSemana(a, "Todavía no he empezado");
  await dia(a, nombreDelDia(hoy)).click();
  await filaComida(a, "Cena").click();
  await boton(a, "No la hice").click();
  // Ninguna comida es la de hoy: no está «Cambié algo», y el recuadro no lo recomienda.
  await expect(a.getByText(/^Con «Comí otra cosa» no se sabe/)).toBeVisible();
  await expect(a.getByText(/«Cambié algo»/)).toHaveCount(0);
  await boton(a, "No comí").click();
  await expect(a.getByText(/^Ese día no es de este menú/)).toBeVisible();
  await cerrarVentana(a);
  await estoyEnLaSemana(a, "Semana 1");
  await expect.poll(() => inicios(cuenta.uid), { timeout: LLEGA_EN }).toEqual([lunes, masDias(lunes, -21)]);
  await filaComida(a, "Cena").click();
  await expect(a.getByText(/^Se guardó sin saber qué comida del menú era/)).toBeVisible();
  await boton(a, "No comí").click();
  await boton(a, "No la hice").click();
  await boton(a, "No comí").click();
  await expect(boton(a, "No comí")).toHaveAttribute("aria-pressed", "true");
  await expect(a.getByText(/^Se guardó sin saber qué comida del menú era/)).toHaveCount(0);
  await cerrarVentana(a);

  // 5. El Menú simple: su fecha es suya.
  await irA(a, "Menú simple");
  await generar(a);
  await estoyEnLaSemana(a, "Todavía no he empezado");
  await expect.poll(() => inicios(cuenta.uid, "rueda-de-platos:history-simple-v1"), { timeout: LLEGA_EN }).toEqual([masDias(lunes, 7)]);
  await elegido(a, "Lunes");
  expect(await inicios(cuenta.uid)).toEqual([lunes, masDias(lunes, -21)]);

  await aparatos.comprobarAlFinal();
});

// La compra sin los días de antes del menú, con un menú fijo: catorce cenas de una ración de arroz y nada más. Empieza el lunes 21-dic-2026,
// así que generado el jueves 24 quedan 4 cenas de la semana 1 (24 a 27) y las 7 de la 2 (28-dic a 3-ene).
test("La compra no pide los días anteriores a generar el menú, y el menú sigue confirmado", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a } = await cuentaEnDosAparatos(aparatos);
  const datos = await leerClave(cuenta.uid, DATOS);
  const ARROZ = "Arroz basmati (crudo, Hacendado)"; // el único carbohidrato de la cuenta (hacerAlta)
  const alimento = datos.foods.find((f) => f.name === ARROZ).id;
  const plato = datos.ingredients.find((i) => i.category === "carbo" && i.foodId === alimento);
  const cenas = (n) => { const g = n * plato.gramos; return g >= 1000 ? `${Math.round(g / 100) / 10} kg` : `${g} g`; };
  const SEMANA_1 = /^Semana 1 · /, SEMANA_2 = /^Semana 2 · /, CICLO = /^Ciclo completo · /, LINEA = "No cuenta los días anteriores a este menú.";
  // Escribe el menú fijo en el emulador, con sus dos fechas. `historial` y `menu`: las claves de un menú o del otro.
  const ponerMenu = async (menu, historial, inicio, generatedAt) => {
    const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
    const slots = [1, 2].flatMap((week) => DIAS.map((day) => ({ id: `fijo-${week}-${day}`, week, day, mealType: "Cena", protein: null, carbo: plato.name, verdura: null, closedDish: null, item: null, raciones: { carbo: 1 } })));
    await escribirClave(cuenta.uid, menu, slots);
    await escribirClave(cuenta.uid, historial, [{ id: "fijo", generatedAt, inicio, slots }]);
  };
  const JUEVES_24 = "2026-12-24T11:00:00.000Z";
  const enLaLista = a.getByRole("main");
  const cerrarLista = () => boton(a, "← Menú completo").click();
  // La fila del arroz en la lista abierta: lo que necesita y lo que hay en casa.
  const necesita = (n, tengo = "0 g") => expect(a.getByText(`necesitas ${cenas(n)} · tienes ${tengo}`, { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  const compartido = async () => {
    await a.evaluate(() => {
      window.__compartido = null;
      Object.defineProperty(navigator, "share", { configurable: true, value: async (x) => { window.__compartido = x.text; } });
    });
    await enLaLista.getByRole("button", { name: "Compartir", exact: true }).click();
    await enLaLista.getByRole("button", { name: "Texto", exact: true }).click();
    await expect.poll(() => a.evaluate(() => window.__compartido)).not.toBeNull();
    return a.evaluate(() => window.__compartido);
  };

  // 1. Generado el jueves: la semana 1 pide cuatro cenas, dice desde cuándo y por qué; la 2, entera, no dice nada; el ciclo, once.
  await ponerMenu(MENU, HISTORIAL, "2026-12-21", JUEVES_24);
  await irA(a, "Menú completo");
  await boton(a, "Confirmar menú").click({ timeout: LLEGA_EN });
  await expect(a.getByText(/^Menú confirmado/)).toBeVisible();
  // Se confirma el menú entero (el id es el de su lunes, aunque ese día no se compre): si no, los ya confirmados dejarían de estarlo.
  const despensa = () => leerClave(cuenta.uid, "rueda-de-platos:despensa-v1");
  await expect.poll(async () => (await despensa())?.menuConfirmadoId, { timeout: LLEGA_EN }).toBe("fijo-1-Lunes");
  await boton(a, "🛒 Lista de la compra").click();
  await enLaLista.getByRole("button", { name: "Semana 1", exact: true }).click();
  await expect(a.getByText(SEMANA_1)).toHaveText("Semana 1 · 24 dic – 27 dic");
  await expect(a.getByText(LINEA)).toBeVisible();
  await necesita(4);
  await enLaLista.getByRole("button", { name: "Semana 2", exact: true }).click();
  await expect(a.getByText(SEMANA_2)).toHaveText("Semana 2 · 28 dic – 3 ene");
  await expect(a.getByText(LINEA)).toHaveCount(0);
  await necesita(7);
  await enLaLista.getByRole("button", { name: "Ciclo completo", exact: true }).click();
  await expect(a.getByText(CICLO)).toHaveText("Ciclo completo · 24 dic – 3 ene");
  await necesita(11);

  // 2. Con el menú confirmado se puede tachar, y entra en casa lo de cuatro cenas.
  await enLaLista.getByRole("button", { name: "Semana 1", exact: true }).click();
  await a.getByRole("checkbox", { name: ARROZ }).check();
  await expect.poll(async () => ((await despensa())?.items || []).find((i) => i.foodId === alimento)?.gramos, { timeout: LLEGA_EN }).toBe(4 * plato.gramos);
  await a.getByRole("checkbox", { name: ARROZ }).uncheck();
  const recortado = await compartido();
  expect(recortado).toContain("Semana 1 · 24 dic – 27 dic");
  expect(recortado).toContain(ARROZ);
  expect(recortado).not.toContain(LINEA); // en la pantalla sí; en lo que se comparte, no
  await cerrarLista();

  // 3. «Voy por la semana 2»: la 1 ya había pasado entera. Se dice, con sus fechas de siempre, y también al compartirla. Es el mismo menú, así
  //    que sigue confirmado aunque ahora se le quiten otros días.
  await ponerMenu(MENU, HISTORIAL, "2026-12-14", JUEVES_24);
  const PASADA = "La semana 1 ya había pasado cuando hiciste este menú: no hay nada que comprar.";
  await boton(a, "🛒 Lista de la compra").click();
  await enLaLista.getByRole("button", { name: "Semana 1", exact: true }).click();
  await expect(a.getByText(PASADA)).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(SEMANA_1)).toHaveText("Semana 1 · 14 dic – 20 dic");
  await expect(a.getByText(LINEA)).toHaveCount(0);
  const texto = await compartido();
  expect(texto).toContain("Semana 1 · 14 dic – 20 dic");
  expect(texto).toContain(PASADA);
  // Con algo de limpieza pendiente la lista ya no está vacía del todo: el mismo texto sale en otro sitio, encima de esas filas. Antes de
  // escribir la despensa en el emulador, que haya llegado lo de destachar.
  await expect.poll(async () => Object.keys((await despensa()).compras || {}).length, { timeout: LLEGA_EN }).toBe(0);
  await escribirClave(cuenta.uid, "rueda-de-platos:despensa-v1", { ...(await despensa()), limpieza: [{ id: "l1", nombre: "Lavavajillas", comprado: false }] });
  await expect(a.getByRole("checkbox", { name: "Lavavajillas" })).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(PASADA)).toBeVisible();
  await cerrarLista();
  await expect(a.getByText(/^Menú confirmado/)).toBeVisible();

  // 4. El Menú simple, con la misma regla: sin nada que pedir en la semana pasada, y desde el jueves en la otra.
  await ponerMenu("rueda-de-platos:menu-simple-v1", "rueda-de-platos:history-simple-v1", "2026-12-14", JUEVES_24);
  await irA(a, "Menú simple");
  await boton(a, "🛒 Lista de la compra").click({ timeout: LLEGA_EN });
  await enLaLista.getByRole("button", { name: "Semana 1", exact: true }).click();
  await expect(a.getByText(PASADA)).toBeVisible();
  await enLaLista.getByRole("button", { name: "Semana 2", exact: true }).click();
  await expect(a.getByText(SEMANA_2)).toHaveText("Semana 2 · 24 dic – 27 dic");
  await expect(a.getByText(LINEA)).toBeVisible();
  await expect(a.getByRole("checkbox", { name: ARROZ })).toBeVisible();

  await aparatos.comprobarAlFinal();
});
