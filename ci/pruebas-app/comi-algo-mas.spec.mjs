// «+ Comí algo más» en «Cambié algo», con dos aparatos (documentacion/menu.md, «Hecha y «Cambié algo»»): se elige en el buscador de siempre, se
// cambian los gramos, se quita uno, y lo apuntado llega a la cuenta, a la despensa, al otro aparato (que lo encuentra puesto al reabrir) y a la
// descarga. Y la comida de otro día no se puede marcar. Las cuentas de kcal y los casos raros, a mano, en validacion/ (comi-algo-mas-pruebas.js).
import {
  test, expect, cuentaEnDosAparatos, irA, boton, filaComida, abrirComida, abrirLaCompra, hojaDeComida, seVeHecha, cerrarVentana, cambieAlgo, diaDelMenu, noCruzarMedianoche, estoyEnLaSemana, masDias, nombreDelDia, leerClave, hoyEnEspana,
  claveMesComidas, descargarMisDatos, archivoDelZip, leerCSV, LLEGA_EN, DATOS,
} from "./ayudas-app.mjs";

const DESPENSA = "rueda-de-platos:despensa-v1";
const ARROZ = "Arroz basmati (crudo, Hacendado)"; // el único carbohidrato de la cuenta (hacerAlta): la comida siempre lo lleva

test("Comí algo más: se apunta, suma, descuenta de la despensa y se corrige desde el otro aparato", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  const comida = async () => (await leerClave(cuenta.uid, claveMesComidas(hoy)))?.comidasCompletadas?.[hoy]?.Comida;
  const arroz = (await leerClave(cuenta.uid, DATOS)).foods.find((f) => f.name === ARROZ);
  const enCasa = async () => ((await leerClave(cuenta.uid, DESPENSA))?.items || []).find((i) => i.foodId === arroz.id)?.gramos ?? 0;
  const gramos = (pagina) => pagina.getByRole("textbox", { name: `Gramos de ${ARROZ}`, exact: true });
  const comido = async (pagina) => Number(/Comido: ([\d.]+) kcal/.exec(await pagina.getByText(/Comido: /).textContent())[1].replace(".", ""));

  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await estoyEnLaSemana(a, "Semana 1");
  await boton(a, "Confirmar").click();
  await abrirLaCompra(a);
  await a.getByRole("checkbox", { name: ARROZ }).check();
  await expect.poll(enCasa, { timeout: LLEGA_EN }).toBeGreaterThan(0);
  const comprado = await enCasa();
  await boton(a, "← Menú completo").click();

  // 1. A, en la comida de hoy, añade arroz dos veces y quita uno. El buscador no dice que se cambie nada por otra cosa.
  await filaComida(a, "Comida").click();
  await cambieAlgo(a).click();
  const antes = await comido(a);
  for (let i = 0; i < 2; i++) {
    await boton(a, "Comí algo más").click();
    await expect(a.getByText("¿Qué más comiste?")).toBeVisible();
    await a.getByLabel("Buscar en tu catálogo").fill("basmati");
    await a.getByRole("dialog", { name: "¿Qué más comiste?" }).getByRole("button", { name: ARROZ }).click();
  }
  await expect(gramos(a)).toHaveCount(2);
  await boton(a, `Quitar ${ARROZ}`).first().click();
  await expect(gramos(a)).toHaveCount(1);
  await gramos(a).fill("50");
  const deMas = arroz.kcal / 2;
  await expect.poll(async () => Math.abs((await comido(a)) - antes - deMas)).toBeLessThanOrEqual(1);
  await boton(a, "Guardar como hecha").click();
  // Se ha abierto desde la tarjeta: al guardar se vuelve a ella, ya hecha, con lo de más en su lista.
  await expect(a.getByText("con cambios", { exact: true })).toBeVisible();
  await expect(a.getByText("50 g · de más")).toBeVisible();
  await expect(boton(a, "Deshacer")).toBeVisible();

  // 2. En la cuenta: los extras en su campo, sin `cambios`, con las kcal dentro de `macros` y lo planificado como estaba.
  await expect.poll(async () => (await comida())?.extras, { timeout: LLEGA_EN }).toEqual([{ foodId: arroz.id, gramos: 50 }]);
  const guardada = await comida();
  expect(guardada.cambios).toBeUndefined();
  expect(Math.abs(guardada.macros.kcal - guardada.planificado.kcal - deMas)).toBeLessThanOrEqual(1);
  const conExtra = await enCasa();
  expect(conExtra).toBeLessThan(comprado - 50);

  // 3. La descarga, en B: la última columna.
  const filas = leerCSV(archivoDelZip(await descargarMisDatos(b), "comidas-hechas.csv"));
  const fila = filas.find((f) => f.fecha === hoy && f.comida === "Comida");
  expect([fila.con_cambios, fila.extras]).toEqual(["1", `${ARROZ} 50 g`]);

  // 4. B la reabre y lo encuentra puesto. Lo quita y guarda: vuelve el arroz de más a la despensa, y A deja de verla con cambios.
  await irA(b, "Menú completo");
  await expect(b.getByText("con cambios", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await abrirComida(b, "Comida");
  await cambieAlgo(b).click();
  await expect(gramos(b)).toHaveValue("50");
  await boton(b, `Quitar ${ARROZ}`).click();
  await boton(b, "Guardar como hecha").click();
  await expect(hojaDeComida(b)).toBeVisible(); // se abrió desde la hoja, y vuelve a ella
  await expect(a.getByText("con cambios", { exact: true })).toHaveCount(0, { timeout: LLEGA_EN });
  await seVeHecha(a, "Comida");
  await expect.poll(async () => { const r = await comida(); return r.hecha && !("extras" in r); }, { timeout: LLEGA_EN }).toBe(true);
  await expect.poll(enCasa, { timeout: LLEGA_EN }).toBeCloseTo(conExtra + 50, 0);

  // 5. La comida de mañana se abre sin «Hecha» ni «Cambié algo», aunque la de hoy esté hecha.
  await cerrarVentana(b);
  await boton(b, "El día siguiente").click();
  await expect(diaDelMenu(b)).toHaveText(new RegExp(`^${nombreDelDia(masDias(hoy, 1))}`));
  await abrirComida(b, "Comida");
  for (const nombre of ["Hecha", "Cambié algo"]) await expect(boton(b, nombre)).toHaveCount(0);

  await aparatos.comprobarAlFinal();
});
