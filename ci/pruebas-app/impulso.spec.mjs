// Deslizar deprisa, sin parar el dedo, y tocar enseguida (`useSinImpulso`, ui/comun/deslizar.js; documentacion/navegacion.md, «El buscador»): el toque llega. Y lo
// que no puede romper: todo lo demás que hace un dedo en el inicio o en lo que se abre encima. Con el navegador de las pruebas, sin ese arreglo el toque se
// pierde siempre, y no solo durante un rato como en un móvil.
import { test, expect, boton, casita, irA } from "./ayudas-app.mjs";
import { MOVIL, LOS_25, abrir, arrastrar, icono, lanzar, pastilla, pellizcar, ponerVariosDedos, punto } from "./ayudas-ventanas.mjs";
import { empezar, ordenando, sinOrdenar } from "./ayudas-ordenar.mjs";
import { CON_DEDO, abierto, deslizar, noSeAbre, panel } from "./ayudas-buscador.mjs";

const hoja = (a) => a.getByRole("dialog", { name: "Nutrición", exact: true });
const enMedio = async (pieza) => { const { x, y, width, height } = await pieza.boundingBox(); return [x + width / 2, y + height / 2]; };
// Dónde se va a tocar se mira antes de deslizar, y no se espera a nada: es el toque de quien va deprisa.
const tocar = (a, [x, y]) => a.touchscreen.tap(x, y);

test("Después de deslizar deprisa, el primer toque llega: al abrir el buscador, al cerrarlo, hacia abajo en el inicio, ordenando y en Ayuda", async ({ aparatos }) => {
  const { a } = await abrir(aparatos, MOVIL, CON_DEDO);
  const nutricion = await enMedio(icono(a, "nutricion"));

  // 1. Se abre el buscador y se toca una app. La primera vez se mira dónde está.
  await deslizar(a);
  await abierto(a);
  const compra = await enMedio(panel(a).locator('[data-icono="compra"]'));
  await a.keyboard.press("Escape");
  await expect(panel(a)).toHaveCount(0);
  await lanzar(a, [190, 640], [194, 380]);
  await abierto(a);
  await tocar(a, compra);
  await expect(a.getByRole("banner").getByRole("heading", { level: 1 })).toHaveText("Tu compra");
  await casita(a).tap();

  // 2. Se cierra tirando de la franja, y se toca una carpeta.
  await deslizar(a);
  await abierto(a);
  await lanzar(a, [190, 14], [190, 280]);
  await expect(panel(a)).toHaveCount(0);
  await tocar(a, nutricion);
  await expect(hoja(a)).toBeVisible();
  await a.keyboard.press("Escape");
  await expect(hoja(a)).toHaveCount(0);

  // 3. Hacia abajo, que en el inicio no hace nada.
  await lanzar(a, [190, 380], [190, 640]);
  await tocar(a, nutricion);
  await expect(hoja(a)).toBeVisible();
  await a.keyboard.press("Escape");

  // 4. Ordenando, por el fondo.
  await empezar(a);
  await ordenando(a);
  const listo = await enMedio(boton(a, "Listo"));
  await lanzar(a, [190, 700], [190, 480]);
  await tocar(a, listo);
  await sinOrdenar(a);

  // 5. Y en Ayuda, que no es el inicio: se cierra el buscador, y se vuelve a abrir con el primer toque.
  await irA(a, "Ayuda");
  const buscar = a.getByRole("main").getByRole("button", { name: /^Buscar en la app/ });
  const deAyuda = await enMedio(buscar);
  await buscar.tap();
  await abierto(a);
  await lanzar(a, [190, 14], [190, 280]);
  await expect(panel(a)).toHaveCount(0);
  await tocar(a, deAyuda);
  await abierto(a);
  await aparatos.comprobarAlFinal();
});

test("Lo demás que hace un dedo sigue igual: pasar de página, ampliar, y desplazar la página o una carpeta con el móvil tumbado, y la lista de un entreno abierto encima", async ({ aparatos }) => {
  const { a, poner } = await abrir(aparatos, MOVIL, CON_DEDO);
  await poner(LOS_25);

  // 1. De página en página, deprisa y no del todo recto; y ampliar con dos dedos.
  await lanzar(a, [330, 500], [60, 440]);
  await expect(punto(a, 2, 2)).toHaveAttribute("aria-current", "true");
  await arrastrar(a, [60, 500], [330, 480]);
  await expect(punto(a, 1, 2)).toHaveAttribute("aria-current", "true");
  expect(await pellizcar(a, [120, 500])).toBeGreaterThan(1.2);
  const sinAmpliar = () => expect.poll(() => a.evaluate(() => document.documentElement.classList.contains("ampliada"))).toBe(false);
  await sinAmpliar();
  await noSeAbre(a);
  //    También en el buscador, a lo alto, con un dedo en la franja de arriba y el otro en la lista: cada uno está en una parte, y la franja no sabe del segundo.
  await deslizar(a);
  await abierto(a);
  const { cdp, dedos } = await ponerVariosDedos(a);
  await dedos("touchStart", [190, 60]);
  await dedos("touchStart", [190, 60], [190, 300]);
  for (let i = 1; i <= 8; i++) {
    await dedos("touchMove", [190, 60 - 6 * i], [190, 300 + 30 * i]);
    await a.waitForTimeout(16);
  }
  await dedos("touchEnd");
  await a.waitForTimeout(200);
  expect(await a.evaluate(() => window.visualViewport.scale)).toBeGreaterThan(1.2);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await sinAmpliar();
  await a.keyboard.press("Escape");
  await expect(panel(a)).toHaveCount(0);

  // 2. Tumbado no cabe ni una fila, y ahí el dedo mueve la página. Y una carpeta que no cabe, también.
  await a.setViewportSize({ width: 640, height: 290 });
  await a.waitForTimeout(400);
  await arrastrar(a, [320, 200], [320, 80]);
  const pagina = await a.evaluate(() => ({ bajada: Math.round(window.scrollY), cabeBajar: document.documentElement.scrollHeight - window.innerHeight }));
  expect(pagina.cabeBajar).toBeGreaterThan(0);
  expect(pagina.bajada).toBe(pagina.cabeBajar);
  await icono(a, "nutricion").tap();
  await expect(hoja(a)).toBeVisible();
  await a.waitForTimeout(400);
  await arrastrar(a, [320, 220], [320, 60]);
  expect(await a.locator(".velo-carpeta").evaluate((velo) => velo.scrollTop)).toBeGreaterThan(50);
  await a.keyboard.press("Escape");
  await a.setViewportSize(MOVIL);

  // 3. La lista de ejercicios de un entreno abierto desde el inicio, que se pinta dentro de él.
  await irA(a, "Entrenar");
  await boton(a, "Lista").click();
  await boton(a, "Empezar entreno vacío").click();
  await boton(a, "Minimizar").click();
  await casita(a).click();
  await pastilla(a).click();
  await boton(a, "Añadir ejercicio").click();
  const ejercicios = a.getByRole("button", { name: /^Press de banca con barra/ }).first();
  const arriba = async () => (await ejercicios.boundingBox()).y;
  const antes = await arriba();
  await arrastrar(a, [190, 600], [190, 400]);
  expect(antes - await arriba()).toBeGreaterThan(100);
  await aparatos.comprobarAlFinal();
});
