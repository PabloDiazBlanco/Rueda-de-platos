// Las explicaciones de las pantallas (ui/comun/explicacion.jsx, documentacion/navegacion.md): se quitan con su × y vuelven con el «?» de la cabecera.
// Aquí, lo que pide un navegador: a dónde va el foco, que no vuelva al recargar, que se suba hasta ella desde el final de una lista y que el título
// quepa al lado del «?» en el móvil más estrecho, en los cinco idiomas. Las demás cuentas, en validacion/explicaciones-pruebas.js.
import {
  test, expect, crearCuentaVerificada, darPremium, entrar, hacerAlta, enLaApp, irA, casita, boton, icono, leerClave, escribirClave, DATOS, LLEGA_EN,
} from "./ayudas-app.mjs";

const titulo = (pagina) => pagina.getByRole("banner").getByRole("heading", { level: 1 });
const nota = (pagina) => pagina.getByRole("note");
const quitar = (pagina) => boton(pagina, "Quitar la explicación");
const ver = (pagina) => boton(pagina, "Ver la explicación");
const altura = (pagina) => pagina.evaluate(() => window.scrollY);

async function cuentaNueva(aparatos, viewport) {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", { viewport })).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  return { cuenta, a };
}

test("La explicación se quita con la ×, no vuelve al recargar y el «?» la trae, con el foco siempre en su sitio", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, { width: 375, height: 640 });

  // 1. Está encima de todo lo demás. Al quitarla, el foco va al «?», que es por donde vuelve.
  await irA(a, "Catálogo");
  await expect(nota(a)).toHaveText("Si corriges un alimento aquí, cambia en todos los platos que lo llevan.");
  await expect(titulo(a)).toBeFocused(); // la nota no se lleva el foco al entrar
  expect((await nota(a).boundingBox()).y).toBeLessThan((await a.getByPlaceholder("Buscar categoría o alimento…").boundingBox()).y);
  await quitar(a).click();
  await expect(nota(a)).toHaveCount(0);
  await expect(ver(a)).toBeFocused();
  await a.reload();
  await enLaApp(a);
  await irA(a, "Catálogo");
  await expect(ver(a)).toBeVisible();
  await expect(nota(a)).toHaveCount(0);

  // 2. Desde el final de la lista, el «?» sube hasta ella y le da el foco. Vale también cuando ya estaba a la vista.
  await a.getByPlaceholder("Buscar categoría o alimento…").fill("a"); // las despliega todas
  for (let vez = 0; vez < 2; vez++) {
    await a.evaluate(() => window.scrollTo(0, 1500));
    await expect.poll(() => altura(a)).toBeGreaterThan(1000);
    await ver(a).click();
    await expect(nota(a).getByText(/^Si corriges/)).toBeFocused();
    expect(await altura(a)).toBe(0);
    await expect(nota(a)).toBeInViewport({ ratio: 1 });
  }

  // 3. Traerla no deshace el haberla quitado. Y con el teclado: «?», tabulador hasta la × y quitarla.
  await casita(a).click();
  await expect(ver(a)).toHaveCount(0); // el inicio no tiene
  await irA(a, "Catálogo");
  await expect(nota(a)).toHaveCount(0);
  await ver(a).focus();
  await a.keyboard.press("Enter");
  await expect(nota(a)).toBeVisible();
  await a.keyboard.press("Tab");
  await expect(quitar(a)).toBeFocused();
  await a.keyboard.press("Enter");
  await expect(nota(a)).toHaveCount(0);
  await expect(ver(a)).toBeFocused();

  // 4. Las que dicen lo mismo se quitan de una vez; las demás siguen. Y en las pantallas sin explicación no hay «?».
  await irA(a, "Carbohidratos");
  await quitar(a).click();
  await irA(a, "Verduras");
  await expect(ver(a)).toBeVisible();
  await expect(nota(a)).toHaveCount(0);
  await irA(a, "Combinaciones");
  await expect(nota(a)).toBeVisible();
  for (const sinNota of ["Ajustes", "Entrenar", "Sueño"]) {
    await irA(a, sinNota);
    await expect(titulo(a)).toHaveText(sinNota);
    await expect(ver(a)).toHaveCount(0);
  }

  // 5. Peso: sin premium se dice qué es, sin explicación. Con él, la hay, y lo que cuida de la salud no se va con ella.
  await irA(a, "Peso");
  await expect(boton(a, "Ver premium")).toBeVisible();
  await expect(ver(a)).toHaveCount(0);
  await darPremium(cuenta.uid);
  await expect(nota(a)).toHaveText("Pésate 2 o 3 veces por semana, en días repartidos.", { timeout: LLEGA_EN });
  if (await boton(a, "Vale").isVisible()) await boton(a, "Vale").click(); // «Hoy toca pesarte»: sale según el día de la semana
  await quitar(a).click();
  await expect(nota(a)).toHaveCount(0);
  await expect(a.getByText(/^Mientras el ciclo esté abierto no verás el número evolucionar/)).toBeVisible();

  await aparatos.comprobarAlFinal();
});

// Cada título que lleva un «?» al lado, en cada idioma y con el estado de guardado más largo, puesto en la cabecera de verdad y medido. Devuelve lo que
// se sale: una palabra más ancha que su hueco o una cabecera más alta que lo que se le reserva arriba (`scroll-padding-top`, ui/marco/cabecera.jsx).
async function titulosQueNoCaben() {
  const { t, cargarIdioma } = await import("i18n");
  const { DESTINOS_NAV } = await import(new URL("./ui/marco/navegacion.js", document.baseURI).href);
  const cabecera = document.querySelector("header");
  const h1 = cabecera.querySelector("h1");
  const debajo = h1.nextElementSibling;
  const antes = [h1.textContent, debajo.innerHTML];
  const reservado = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
  const malos = [];
  let medidos = 0;
  for (const idioma of ["es", "en", "ca", "gl", "eu"]) {
    await cargarIdioma(idioma);
    debajo.innerHTML = "<span></span>";
    debajo.firstChild.textContent = t(idioma, "header.sinConexion");
    for (const { titulo: clave } of Object.values(DESTINOS_NAV).filter((d) => d.explicacion)) {
      h1.textContent = t(idioma, clave);
      medidos += 1;
      const alto = cabecera.getBoundingClientRect().height;
      if (h1.scrollWidth > h1.clientWidth) malos.push(`${idioma}, ${h1.textContent}: ${h1.scrollWidth} de ${h1.clientWidth} px`);
      if (alto > reservado) malos.push(`${idioma}, ${h1.textContent}: cabecera de ${alto} px`);
    }
  }
  h1.textContent = antes[0];
  debajo.innerHTML = antes[1];
  return { malos, medidos };
}

test("El título, la casita y el «?» caben a 320 px en los cinco idiomas, y todo se toca con el dedo", async ({ aparatos }) => {
  const { a } = await cuentaNueva(aparatos, { width: 320, height: 640 });
  await irA(a, "Objetivo y actividad");
  await expect(titulo(a)).toHaveText("Objetivo y actividad");
  for (const pieza of [casita(a), ver(a), quitar(a)]) {
    const { x, width, height } = await pieza.boundingBox();
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    expect(x >= 0 && x + width <= 320).toBe(true);
  }
  expect(await a.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const { malos, medidos } = await a.evaluate(titulosQueNoCaben);
  expect(medidos).toBe(27 * 5);
  expect(malos).toEqual([]);
  await aparatos.comprobarAlFinal();
});

test("Cruzados y el Constructor dicen siempre al pie que no sustituyen a un profesional, y se lee entero a 320 px en los cinco idiomas", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, { width: 320, height: 640 });
  await darPremium(cuenta.uid);
  await irA(a, "Cruzados");
  const avisos = {
    es: /no sustituyen la valoración de un profesional/, en: /don’t replace advice from a nutrition, training or health professional/,
    ca: /no substitueixen la valoració d’un professional/, gl: /non substitúen a valoración dun profesional/, eu: /ez dute ordezten .* profesional baten balorazioa/,
  };
  const pie = (idioma) => a.getByRole("main").getByText(avisos[idioma]);
  const seLeeEntero = async (idioma) => {
    await expect(pie(idioma)).toBeVisible({ timeout: LLEGA_EN });
    await pie(idioma).scrollIntoViewIfNeeded();
    const { x, width } = await pie(idioma).boundingBox();
    expect(x >= 0 && x + width <= 320).toBe(true);
    expect(await a.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  };
  await seLeeEntero("es");
  await icono(a.getByRole("navigation"), "Constructor").click();
  for (const idioma of Object.keys(avisos)) {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, perfil: { ...datos.perfil, idioma } });
    await seLeeEntero(idioma);
  }
  await aparatos.comprobarAlFinal();
});

test("La lista de limpieza se explica igual bajo el fregadero y en su pantalla: quitada en una, quitada en la otra", async ({ aparatos }) => {
  const { a } = await cuentaNueva(aparatos, { width: 320, height: 640 });
  await irA(a, "¿Qué tengo?");
  await boton(a, "Abrir el mueble del fregadero").click();
  const panel = a.getByRole("dialog", { name: "Bajo el fregadero" });
  await expect(nota(panel)).toHaveText("Lo que apuntes aquí sale también en la lista de la compra del Menú completo.");
  const { x, width, height } = await quitar(panel).boundingBox();
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  expect(x + width).toBeLessThanOrEqual(320);

  // Aquí no hay «?»: el foco va a la lista, que es lo que queda. La nota de «¿Qué tengo?», debajo, es otra y sigue.
  await quitar(panel).click();
  await expect(nota(panel)).toHaveCount(0);
  await expect(panel.getByRole("group", { name: "Limpieza y casa" })).toBeFocused();
  await boton(panel, "Volver").click();
  await expect(panel).toHaveCount(0);
  await expect(nota(a)).toHaveCount(1);

  // En Limpieza y casa, sin recargar, tampoco está, y su «?» la trae.
  await irA(a, "Compra");
  await a.getByRole("main").getByRole("button", { name: /Limpieza y casa/ }).click();
  await expect(titulo(a)).toHaveText("Limpieza y casa");
  await expect(nota(a)).toHaveCount(0);
  await ver(a).click();
  await expect(nota(a)).toHaveText(/^Lo que apuntes aquí/);
  await aparatos.comprobarAlFinal();
});
