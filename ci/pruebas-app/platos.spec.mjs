// La pestaña Platos (ui/catalogo/; documentacion/menu.md, «La pestaña Platos») con una cuenta de verdad: repartir el plato arrastrando y con − y +, que se
// guarde solo y se pueda deshacer, añadir y quitar un plato, y el nivel de una combinación. Las cuentas del reparto, en validacion/platos-pruebas.js.
import { test, expect, cuentaNueva, irA, boton, leerClave, DATOS, LLEGA_EN } from "./ayudas-app.mjs";
import { filaPlato, guardarPlatoNuevo } from "./ayudas-platos.mjs";
import { ponerUnDedo } from "./ayudas-ventanas.mjs";

const ARROZ = "Arroz basmati (crudo, Hacendado)";
const MOVIL = { width: 390, height: 844 };
const CON_DEDO = { isMobile: true, hasTouch: true };

test("Platos: repartir arrastrando y con + y −, se guarda solo, se deshace, y uno nuevo les hace sitio", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL, CON_DEDO);
  const hidratos = async () => ((await leerClave(cuenta.uid, DATOS))?.ingredients || []).filter((i) => i.category === "carbo").map((i) => i.probabilidad);
  const guardados = (esperado) => expect.poll(hidratos, { timeout: LLEGA_EN }).toEqual(esperado);

  // 1. El alta deja un solo hidrato, que sale siempre: no hay nada que repartir. Uno nuevo entra a medias con él.
  await irA(a, "Hidratos");
  await expect(a.getByRole("slider")).toHaveCount(0);
  await boton(a, "Añadir").click();
  await guardarPlatoNuevo(a, "Arroz de prueba", { alimento: ARROZ, gramos: 90 });
  await expect(filaPlato(a, "Arroz de prueba")).toContainText("90 g");
  await guardados([50, 50]);

  // 2. El punto de arriba del plato y el de abajo. Se arrastra el de abajo, **con el dedo**, un décimo de vuelta (36°) hacia la derecha: 10 % del primero para
  //    el segundo. Con el ratón no se vería que el navegador se quedara con el gesto para bajar la página.
  const punto = a.getByRole("slider").nth(1);
  await expect(punto).toHaveAttribute("aria-valuenow", "50");
  const plato = a.locator(".plato-de-cerca");
  await plato.scrollIntoViewIfNeeded();
  await a.waitForTimeout(400); // la entrada del plato
  const { x, y, width } = await plato.boundingBox();
  const en = (grados) => { const r = (grados * Math.PI) / 180; return [x + width / 2 + (121 / 300) * width * Math.sin(r), y + width / 2 - (121 / 300) * width * Math.cos(r)]; };
  const dedo = await ponerUnDedo(a);
  await dedo.poner(en(180));
  for (let grados = 168; grados >= 144; grados -= 12) await dedo.llevar(en(grados));
  await expect(punto).toHaveAttribute("aria-valuenow", "40");
  expect(await hidratos(), "con el dedo puesto no se guarda nada").toEqual([50, 50]);
  await dedo.levantar();
  await guardados([40, 60]);
  //    Posado en otro sitio del plato, el dedo baja la página y no reparte nada.
  const altura = () => a.evaluate(() => window.scrollY);
  const antes = await altura();
  const caja = await plato.boundingBox();
  await dedo.poner([caja.x + caja.width * 0.7, caja.y + caja.height * 0.5]);
  await dedo.llevar([caja.x + caja.width * 0.7, caja.y + caja.height * 0.5 - 120]);
  await dedo.levantar();
  await expect.poll(altura).toBeGreaterThan(antes);
  await expect(punto).toHaveAttribute("aria-valuenow", "40");

  // 3. Dos toques seguidos en + son un solo cambio, y «Deshacer» los quita de uno en uno: primero estos, después el arrastre.
  const mas = boton(a, "Cuánto sale Arroz de prueba: más");
  await mas.click();
  await mas.click();
  await guardados([30, 70]);
  await boton(a, "Deshacer").click();
  await guardados([40, 60]);
  await boton(a, "Deshacer").click();
  await guardados([50, 50]);
  await expect(boton(a, "Deshacer")).toHaveCount(0);

  // 4. Lo que aún no se ha guardado al salir de la pantalla se guarda igual.
  await mas.click();
  await boton(a, "← Tus platos").click();
  await guardados([45, 55]);

  // 5. Quitarlo, desde su hoja: pregunta, y el que queda vuelve a salir siempre.
  await filaPlato(a, "Arroz de prueba").click();
  await boton(a, "Quitar").click();
  await boton(a, "Eliminar").click();
  await expect(filaPlato(a, "Arroz de prueba")).toHaveCount(0);
  await irA(a, "Hidratos");
  await expect(a.getByRole("textbox", { name: /^Cuánto sale / })).toHaveValue("100");

  await aparatos.comprobarAlFinal();
});

test("Combinaciones: crear una, cambiar su nivel y deshacerlo, y quitarla", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL);
  const reglas = (esperado) => expect.poll(async () => ((await leerClave(cuenta.uid, DATOS))?.rules || []).map((r) => `${r.itemIds.length} ${r.level}`), { timeout: LLEGA_EN }).toEqual(esperado);
  await irA(a, "Combinaciones");
  await boton(a, "Nueva").click();
  const hoja = a.getByRole("dialog");
  await expect(boton(hoja, "Listo")).toBeDisabled();
  // Uno de cada una de las dos primeras carpetas.
  const filas = hoja.locator("section");
  await filas.nth(0).getByRole("button").first().click();
  await filas.nth(1).getByRole("button").first().click();
  await boton(hoja, "Nunca").click();
  await boton(hoja, "Listo").click();
  await reglas(["2 nula"]);

  await boton(a, "Siempre").click();
  await reglas(["2 maxima"]);
  await expect(boton(a, "Siempre")).toHaveAttribute("aria-pressed", "true");
  await boton(a, "Deshacer").click();
  await reglas(["2 nula"]);

  await a.getByRole("button", { name: /cambiar$/ }).click();
  await boton(a, "Quitar").click();
  await boton(a, "Eliminar combinación").click();
  await expect(hoja).toHaveCount(0);
  await reglas([]);
  await aparatos.comprobarAlFinal();
});
