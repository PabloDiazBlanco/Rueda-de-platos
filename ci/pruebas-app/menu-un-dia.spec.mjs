// La pantalla del menú, un día cada vez (documentacion/menu.md), en un móvil: la comida en grande se pasa con el dedo, con los botones y con el teclado, y tras la
// cena va el día siguiente; el dedo no estorba a bajar por la pantalla ni al «atrás» del borde; «Hecha» y su «Deshacer» en la tarjeta; lo que se lleva comido; y
// «Completo / Simple», sin dejar un menú debajo del otro. Qué comida toca, el orden y las sumas, a mano, en validacion/ (menu-dia-pruebas.js).
import {
  test, expect, cuentaNueva, irA, boton, casita, filaComida, diaDelMenu, enElMenu, estoyEnLaSemana, verDia, noCruzarMedianoche, hoyEnEspana, leerClave, claveMesComidas, LLEGA_EN,
} from "./ayudas-app.mjs";

const MOVIL = { width: 390, height: 844 };
const enGrande = (pagina, tipo) => expect(filaComida(pagina, tipo)).toHaveAttribute("aria-current", "true");

// Un dedo de verdad: desde `x`, a la altura del título de la tarjeta (ahí no hay botones), y lo que se mueve en cada paso. Devuelve lo que ha bajado la página.
async function dedo(pagina, tipo, x, pasos) {
  await pagina.evaluate(() => window.scrollTo(0, 0));
  const caja = await pagina.getByRole("main").getByRole("heading", { name: tipo, exact: true, level: 3 }).boundingBox();
  const cdp = await pagina.context().newCDPSession(pagina);
  let punto = { x, y: caja.y + caja.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [punto] });
  for (const [dx, dy] of pasos) {
    punto = { x: punto.x + dx, y: punto.y + dy };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [punto] });
    await pagina.waitForTimeout(20);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  await pagina.waitForTimeout(500);
  return pagina.evaluate(() => window.scrollY);
}
const aLaIzquierda = Array.from({ length: 8 }, () => [-25, 0]);
const aLaDerecha = Array.from({ length: 8 }, () => [25, 0]);

test("El menú, un día cada vez: con el dedo, con los botones y con el teclado; y «Hecha» en la tarjeta", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL, { hasTouch: true });
  const hoy = hoyEnEspana();
  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await estoyEnLaSemana(a, "Semana 1");

  // 1. Con el dedo: del desayuno a la comida y vuelta; y de la cena del martes al desayuno del miércoles.
  await verDia(a, "Martes", 1);
  await enGrande(a, "Desayuno");
  await dedo(a, "Desayuno", 320, aLaIzquierda);
  await enGrande(a, "Comida");
  await dedo(a, "Comida", 70, aLaDerecha);
  await enGrande(a, "Desayuno");
  await filaComida(a, "Cena").click();
  await dedo(a, "Cena", 320, aLaIzquierda);
  await expect(diaDelMenu(a)).toHaveText(/^Miércoles/);
  await enGrande(a, "Desayuno");
  await dedo(a, "Desayuno", 70, aLaDerecha);
  await expect(diaDelMenu(a)).toHaveText(/^Martes/);
  await enGrande(a, "Cena");

  // 2. Lo que no la pasa: un arrastre corto, el que empieza en el borde (es el «atrás» del móvil) y el que va hacia arriba, que baja por la pantalla.
  await dedo(a, "Cena", 200, [[20, 0], [20, 0], [0, 0], [-10, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
  await enGrande(a, "Cena");
  await dedo(a, "Cena", 6, aLaDerecha);
  await enGrande(a, "Cena");
  expect(await dedo(a, "Cena", 200, Array.from({ length: 8 }, () => [2, -25]))).toBeGreaterThan(40);
  await enGrande(a, "Cena");
  // Ni abre la comida, aunque el dedo se ponga y se quite encima de ella.
  await expect(a.getByText("Total de la comida")).toHaveCount(0);
  // Y lo siguiente que se pulsa, aunque sea con el teclado, sí cuenta.
  await dedo(a, "Cena", 200, [[20, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]);
  await boton(a, "Ver Cena con detalle").press("Enter");
  await expect(a.getByText("Total de la comida")).toBeVisible();
  await a.keyboard.press("Escape");

  // 3. Con las flechas de los lados y con el teclado. En las puntas del menú no hay más.
  await boton(a, "El día siguiente").click();
  await expect(diaDelMenu(a)).toHaveText(/^Miércoles/);
  await filaComida(a, "Cena").focus();
  await filaComida(a, "Cena").press("Enter");
  await a.keyboard.press("ArrowRight");
  await expect(diaDelMenu(a)).toHaveText(/^Jueves/);
  await expect(filaComida(a, "Desayuno")).toBeFocused();
  await a.keyboard.press("ArrowLeft");
  await expect(filaComida(a, "Cena")).toBeFocused();
  await verDia(a, "Lunes", 1);
  await expect(boton(a, "El día de antes")).toHaveAttribute("aria-disabled", "true");
  await dedo(a, "Desayuno", 70, aLaDerecha);
  await enGrande(a, "Desayuno");

  // 4. «Hecha» en la comida de hoy: se queda delante, con su «Deshacer», y el día dice lo que se lleva. Deshacerlo la quita.
  await irA(a, "Menú completo");
  await filaComida(a, "Comida").click();
  const enLaNube = async () => (await leerClave(cuenta.uid, claveMesComidas(hoy)))?.comidasCompletadas?.[hoy]?.Comida ?? null;
  await expect(a.getByText(/^Hoy · .* kcal en el menú$/)).toBeVisible();
  await boton(a, "Hecha").click();
  await enGrande(a, "Comida");
  await expect(filaComida(a, "Comida")).toHaveAccessibleName(/, Hecha$/);
  await expect.poll(async () => (await enLaNube())?.hecha, { timeout: LLEGA_EN }).toBe(true);
  const { kcal } = (await enLaNube()).macros;
  await expect(a.getByText(new RegExp(`^Hoy · ${kcal >= 1000 ? `${Math.floor(kcal / 1000)}\\.${String(kcal % 1000).padStart(3, "0")}` : kcal} de `))).toBeVisible();
  await boton(a, "Deshacer").click();
  await expect(boton(a, "Hecha")).toBeVisible();
  await expect.poll(enLaNube, { timeout: LLEGA_EN }).toBeNull();

  // 5. Al simple y de vuelta: no queda uno debajo del otro, así que no hay flecha. El simple no lleva kcal ni se marca.
  await boton(a, "Simple").click();
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(filaComida(a, "Comida")).toBeVisible({ timeout: 15000 });
  await expect(filaComida(a, "Comida")).toHaveAccessibleName("Comida");
  await expect(boton(a, "Hecha")).toHaveCount(0);
  await expect(a.getByRole("button", { name: /^← / })).toHaveCount(0);

  // 6. Compartir solo el día: las comidas de ese, y no las de los demás.
  await boton(a, "Completo").click();
  await verDia(a, "Martes", 1);
  await enElMenu(a, "Compartir");
  await a.evaluate(() => {
    window.__compartido = null;
    Object.defineProperty(navigator, "share", { configurable: true, value: async (x) => { window.__compartido = x.text; } });
  });
  const hoja = a.getByRole("dialog", { name: "Compartir", exact: true });
  await hoja.getByRole("button", { name: "Compartir", exact: true }).first().click();
  await hoja.getByRole("button", { name: "Texto", exact: true }).click();
  await expect.poll(() => a.evaluate(() => window.__compartido)).toContain("MARTES");
  expect(await a.evaluate(() => window.__compartido)).not.toContain("LUNES");
  await a.keyboard.press("Escape");
  await expect(casita(a)).toBeVisible();

  await aparatos.comprobarAlFinal();
});
