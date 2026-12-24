// La fecha del menú (documentacion/menu.md, «La fecha del menú»), como la usa una persona:
// - generar pone una fecha sin preguntar; «Cambiar» → «Semana 2» coloca la pantalla en hoy, en la semana 2, y el otro aparato lo ve sin
//   recargar. Un cambio hecho sin conexión sale al abrir otra pestaña con red;
// - un menú que ha acabado lo dice; repetirlo da uno nuevo con todo por comprar, y «Deshacer» vuelve al de antes;
// - un menú de antes, sin fecha, sigue sin ella hasta que se dice en qué semana se va;
// - el Menú simple tiene la suya, y no toca la del completo.
// El menú acabado y el de antes se escriben en el emulador (cambiando su `inicio`), en vez de mover el reloj del navegador: con él
// se moverían también la sesión y los sellos del motor. Ninguna espera ver un día concreto nada más generar: en sábado o domingo, el
// menú nuevo empieza el lunes que viene. Las cuentas de fechas, a mano, en validacion/ (fecha-menu-pruebas.js).
import {
  test, expect, APP, cuentaEnDosAparatos, irA, boton, enLaApp, filaComida, botonMarcar, cerrarVentana, indicadorGuardado, noCruzarMedianoche, estoyEnLaSemana, masDias, nombreDelDia,
  leerClave, escribirClave, hoyEnEspana, claveMesComidas, LLEGA_EN, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const HISTORIAL = "rueda-de-platos:history-v1";
const MENU = "rueda-de-platos:menu-v1";
const lunesDe = (fecha) => masDias(fecha, -((new Date(fecha + "T12:00:00Z").getUTCDay() + 6) % 7));
const inicios = async (uid, clave = HISTORIAL) => ((await leerClave(uid, clave)) || []).map((e) => e.inicio ?? null);
const dia = (pagina, nombre) => pagina.getByRole("button", { name: new RegExp(`^${nombre}( \\(hoy\\))?$`) });
const elegido = (pagina, nombre) => expect(dia(pagina, nombre)).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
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
  await boton(a, "Cerrar").click();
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
