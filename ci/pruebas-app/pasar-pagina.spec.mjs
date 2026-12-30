// Pasar de una página del inicio a otra (ui/inicio/pagina.js y puntos.jsx; documentacion/navegacion.md): con el dedo, con los puntos y con el teclado, y
// volver a la que se estaba mirando. Qué cabe en cada una, en ventanas.spec.mjs.
import { test, expect, enLaApp, abrirCarpeta, casita, boton, leerClave, pendientesEnLaCola, DATOS, LLEGA_EN } from "./ayudas-app.mjs";
import {
  BAJO, ESTRECHO, TUMBADO, LOS_25, abrir, icono, punto, puntos, iconosPorPagina, cuantosPorPagina, seVeLaDe, arrastrar,
} from "./ayudas-ventanas.mjs";

test("La página se recuerda al abrir algo y volver, y al girar el móvil dos veces; una ventana nueva empieza página, y mirar no guarda nada", async ({ aparatos }) => {
  const { cuenta, a, poner } = await abrir(aparatos, ESTRECHO);
  await poner(LOS_25.slice(0, 20), LOS_25.slice(20));
  await expect.poll(() => cuantosPorPagina(a)).toBe("12 8 5");
  await expect.poll(() => pendientesEnLaCola(a), { timeout: LLEGA_EN }).toEqual([]);
  const deAntes = await leerClave(cuenta.uid, DATOS);
  const [deLaSegunda, deLaTercera] = [LOS_25[12], LOS_25[20]];

  // 1. Se abre algo desde la segunda, y se vuelve a ella con la casita y con «atrás».
  await punto(a, 2, 3).click();
  await seVeLaDe(a, deLaSegunda);
  for (const volver of [() => casita(a).click(), () => a.goBack()]) {
    await icono(a, deLaSegunda).click();
    await expect(a.getByRole("banner").getByRole("heading", { level: 1 })).toHaveText("Ajustes");
    await volver();
    await seVeLaDe(a, deLaSegunda);
    await expect(punto(a, 2, 3)).toHaveAttribute("aria-current", "true");
  }

  // 2. Al girar, la página en la que cae ese icono (la 4.ª, de cuatro en cuatro); y al volver a girar, la de antes. Dos veces.
  for (let vez = 0; vez < 2; vez++) {
    await a.setViewportSize(TUMBADO);
    await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 4 4 4 4 1");
    await seVeLaDe(a, deLaSegunda);
    await expect(punto(a, 4, 7)).toHaveAttribute("aria-current", "true");
    await a.setViewportSize(ESTRECHO);
    await seVeLaDe(a, deLaSegunda);
    await expect(punto(a, 2, 3)).toHaveAttribute("aria-current", "true");
  }
  //    Si tumbado se pasa a otra, manda esa.
  await a.setViewportSize(TUMBADO);
  await punto(a, 7, 7).click();
  await a.setViewportSize(ESTRECHO);
  await seVeLaDe(a, deLaTercera);

  // 3. Nada de esto se guarda en la cuenta. Al abrir la app de nuevo, la primera.
  await a.waitForTimeout(3000);
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(await leerClave(cuenta.uid, DATOS)).toEqual(deAntes);
  await a.reload();
  await enLaApp(a);
  await seVeLaDe(a, LOS_25[0]);

  await aparatos.comprobarAlFinal();
});

test("Con el teclado: el tabulador pasa de página y el foco no se pierde al recolocarse; los puntos, y «N de M» con dos flechas cuando no caben", async ({ aparatos }) => {
  const { a, poner } = await abrir(aparatos, ESTRECHO);
  await poner(LOS_25);
  await expect.poll(() => cuantosPorPagina(a)).toBe("12 12 1");
  const estado = puntos(a).getByRole("status");

  // 1. Del último icono de una página, al primero de la siguiente, que se ve. Y hacia atrás.
  await icono(a, LOS_25[11]).focus();
  await a.keyboard.press("Tab");
  await expect(icono(a, LOS_25[12])).toBeFocused();
  await seVeLaDe(a, LOS_25[12]);
  await expect(estado).toHaveText("Página 2 de 3");
  await a.keyboard.press("Shift+Tab");
  await expect(icono(a, LOS_25[11])).toBeFocused();
  await seVeLaDe(a, LOS_25[11]);
  await expect(punto(a, 1, 3)).toHaveAttribute("aria-current", "true");

  // 2. Si con el foco puesto los iconos se recolocan (al ampliar la pantalla), sigue en el suyo y a la vista.
  await icono(a, LOS_25[14]).focus();
  await a.setViewportSize(TUMBADO);
  await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 4 4 4 4 1");
  await expect(icono(a, LOS_25[14])).toBeFocused();
  await seVeLaDe(a, LOS_25[14]);
  await a.setViewportSize(ESTRECHO);
  await expect(icono(a, LOS_25[14])).toBeFocused();
  //    Con el foco en un punto que ya no está, pasa al de la página que se ve.
  await a.setViewportSize(TUMBADO);
  await punto(a, 6, 7).click();
  await a.setViewportSize(ESTRECHO);
  await expect(punto(a, 2, 3)).toBeFocused();
  await expect(punto(a, 2, 3)).toHaveAttribute("aria-current", "true");

  //    Y una carpeta que se cierra después de girar enseña la página en la que ha caído, que puede no ser la que se veía.
  const conCuerpoEnMedio = LOS_25.filter((clave) => clave !== "cuerpo").toSpliced(17, 0, "cuerpo");
  await poner(conCuerpoEnMedio);
  await expect.poll(() => iconosPorPagina(a).then((p) => p[1])).toContain("cuerpo");
  await punto(a, 2, 3).click();
  await abrirCarpeta(a, "Cuerpo");
  await a.setViewportSize(TUMBADO);
  await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 4 4 4 4 1");
  await a.keyboard.press("Escape");
  await expect(icono(a, "cuerpo")).toBeFocused();
  await seVeLaDe(a, "cuerpo");
  await a.setViewportSize(ESTRECHO);
  await poner(LOS_25);
  await expect.poll(() => iconosPorPagina(a).then((p) => p[0])).toContain("cuerpo");

  // 3. Los puntos: uno por página, con su nombre; el foco se queda en el que se pulsa.
  await punto(a, 3, 3).focus();
  await a.keyboard.press("Enter");
  await seVeLaDe(a, LOS_25[24]);
  await expect(punto(a, 3, 3)).toBeFocused();
  await expect(punto(a, 3, 3)).toHaveAttribute("aria-current", "true");
  await expect(puntos(a).locator("[aria-current]")).toHaveCount(1);
  await expect(a.getByRole("group", { name: "Página 3 de 3", exact: true }).getByRole("button")).toHaveCount(1); // y cada página dice cuál es

  // 4. Ocho páginas no caben a 320 px (a 44 cada punto): «N de M», en una línea y sin moverse nada de sitio.
  const alto = (await puntos(a).boundingBox()).height;
  await poner(...LOS_25.slice(0, 7).map((clave) => [clave]), LOS_25.slice(7));
  await expect.poll(() => iconosPorPagina(a).then((p) => p.length)).toBe(9);
  await expect(puntos(a)).toContainText("de 9");
  expect((await puntos(a).boundingBox()).height).toBe(alto);
  const [anterior, siguiente] = ["Página anterior", "Página siguiente"].map((nombre) => boton(a, nombre));
  await a.reload();
  await expect(puntos(a)).toContainText("1 de 9");
  await expect(anterior).toHaveAttribute("aria-disabled", "true");
  await siguiente.focus();
  for (let n = 2; n <= 9; n++) await a.keyboard.press("Enter");
  await expect(puntos(a)).toContainText("9 de 9");
  await expect(estado).toHaveText("Página 9 de 9");
  await expect(siguiente).toBeFocused(); // apagada, pero sin perder el foco
  await expect(siguiente).toHaveAttribute("aria-disabled", "true");
  await a.keyboard.press("Enter");
  await expect(puntos(a)).toContainText("9 de 9");
  await anterior.click();
  await expect(puntos(a)).toContainText("8 de 9");

  // 5. Se desliza sola solo si no se ha pedido menos movimiento. Y dos pulsaciones seguidas son dos páginas, aunque la primera no haya acabado.
  const comoSeMueve = () => a.locator(".pista-inicio").evaluate((pista) => getComputedStyle(pista).scrollBehavior);
  expect(await comoSeMueve()).toBe("auto");
  await a.emulateMedia({ reducedMotion: "no-preference" });
  expect(await comoSeMueve()).toBe("smooth");
  await anterior.dblclick();
  await expect(puntos(a)).toContainText("6 de 9");

  await aparatos.comprobarAlFinal();
});

// Lo que diría un lector de pantalla a partir de ahora.
async function escucharElEstado(a) {
  await puntos(a).getByRole("status").evaluate((estado) => {
    window.dicho = [];
    new MutationObserver(() => window.dicho.push(estado.textContent)).observe(estado, { characterData: true, childList: true, subtree: true });
  });
  return () => a.evaluate(() => window.dicho.splice(0));
}
const enSuSitio = (a, n) => expect.poll(() => a.locator(".pista-inicio").evaluate((pista) => pista.scrollLeft / pista.clientWidth)).toBe(n - 1);

test("Con el dedo: se arrastra y pasa una página, sin abrir el icono de debajo ni mover la pantalla; y si algo cambia mientras se mueve sola, se para en su sitio", async ({ aparatos }) => {
  const { a, poner } = await abrir(aparatos, BAJO, { isMobile: true, hasTouch: true });
  await poner(LOS_25);
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");
  const enElInicio = () => expect(a.getByRole("banner").getByRole("heading", { level: 1 })).toHaveText("FoodDraft");

  // 1. A un lado y al otro, empezando encima de un icono. Un arrastre corto vuelve a su sitio, y en la última no hay más.
  await arrastrar(a, [300, 240], [60, 250]);
  await expect(punto(a, 2, 2)).toHaveAttribute("aria-current", "true");
  await seVeLaDe(a, LOS_25[16]);
  await arrastrar(a, [300, 240], [60, 250]);
  await seVeLaDe(a, LOS_25[24]);
  await arrastrar(a, [60, 240], [300, 250]);
  await seVeLaDe(a, LOS_25[0]);
  await arrastrar(a, [200, 240], [160, 240]);
  await seVeLaDe(a, LOS_25[0]);
  await enElInicio();

  // 2. Hacia arriba no se mueve nada: sale el buscador (buscador.spec.mjs), y al cerrarlo todo sigue donde estaba. Y un toque abre.
  await arrastrar(a, [200, 450], [200, 200]);
  await expect(a.getByRole("dialog", { name: "Buscar en la app", exact: true })).toBeVisible();
  expect(await a.evaluate(() => window.scrollY)).toBe(0);
  await a.keyboard.press("Escape");
  await expect(a.getByRole("dialog")).toHaveCount(0);
  await seVeLaDe(a, LOS_25[15]);
  await abrirCarpeta(a, "Cuerpo");
  await a.keyboard.press("Escape");

  // 3. Con el movimiento suave, de la 1 a la 3 se dice solo la 3, aunque pase por la 2.
  await poner(LOS_25.slice(0, 9), LOS_25.slice(9, 18), LOS_25.slice(18));
  await expect.poll(() => cuantosPorPagina(a)).toBe("9 9 7");
  await a.emulateMedia({ reducedMotion: "no-preference" });
  const loDicho = await escucharElEstado(a);
  await punto(a, 3, 3).click();
  await enSuSitio(a, 3);
  expect(await loDicho()).toEqual(["Página 3 de 3"]);

  //    Si a mitad de camino se gira el móvil, acaba justo en su página, y al volver se está en la que se eligió. Con un punto y con el dedo.
  const girarAMedias = async () => {
    await a.waitForTimeout(80);
    await a.setViewportSize(TUMBADO);
    await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 1 4 4 1 4 3");
    await a.waitForTimeout(800); // lo que se comprueba es dónde acaba al pararse
  };
  await punto(a, 1, 3).click();
  await girarAMedias();
  await enSuSitio(a, 1);
  await a.setViewportSize(BAJO);
  await expect(punto(a, 1, 3)).toHaveAttribute("aria-current", "true");
  await enSuSitio(a, 1);
  await loDicho();
  await arrastrar(a, [300, 240], [60, 250]);
  await girarAMedias();
  await enSuSitio(a, 4);
  expect(await loDicho()).toEqual(["Página 2 de 3", "Página 4 de 8"]); // sin las de en medio, que no ha elegido nadie
  await a.setViewportSize(BAJO);
  await expect(punto(a, 2, 3)).toHaveAttribute("aria-current", "true");
  await enSuSitio(a, 2);

  await aparatos.comprobarAlFinal();
});

test("Si el móvil se gira dos veces a medio camino, los iconos y el punto son los de la misma página; quien la pasa entonces puede más, y después todo sigue igual", async ({ aparatos }) => {
  const { a, poner } = await abrir(aparatos, TUMBADO, { isMobile: true, hasTouch: true });
  await poner(LOS_25);
  await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 4 4 4 4 1");
  await a.emulateMedia({ reducedMotion: "no-preference" });

  // 1. De la 4 a la 7, y de pie a medio camino. Al estrecharse la pantalla, Chrome corta el movimiento y no avisa de que se ha parado (ui/inicio/parada.js).
  const ponerDePieAMedias = async () => {
    await punto(a, 4, 7).click();
    await enSuSitio(a, 4);
    await punto(a, 7, 7).click();
    await a.waitForTimeout(80);
    await a.setViewportSize(BAJO);
    await expect(punto(a, 2, 2)).toHaveAttribute("aria-current", "true");
    await enSuSitio(a, 2);
  };
  //    Se tumba otra vez, enseguida y pasado un buen rato.
  for (const rato of [100, 3000]) {
    await ponerDePieAMedias();
    await a.waitForTimeout(rato);
    await a.setViewportSize(TUMBADO);
    await expect(punto(a, 7, 7)).toHaveAttribute("aria-current", "true");
    await a.waitForTimeout(800); // lo que se comprueba es dónde acaba al pararse
    await enSuSitio(a, 7);
  }

  // 2. Quien pasa de página en ese momento puede más, con la rueda y con el dedo: se iba a la 5, y se queda en la 4.
  const haciaAtras = {
    rueda: async () => { await a.mouse.move(300, 140); await a.mouse.wheel(-500, 0); },
    dedo: () => arrastrar(a, [120, 140], [560, 150]),
  };
  for (const pasar of Object.values(haciaAtras)) {
    await a.setViewportSize(BAJO);
    await punto(a, 1, 2).click();
    await enSuSitio(a, 1);
    await punto(a, 2, 2).click();
    await a.waitForTimeout(80);
    await a.setViewportSize(TUMBADO);
    await expect(punto(a, 5, 7)).toHaveAttribute("aria-current", "true");
    await pasar();
    await expect(punto(a, 4, 7)).toHaveAttribute("aria-current", "true");
    await a.waitForTimeout(800);
    await enSuSitio(a, 4);
  }

  // 3. Y aunque no avise, deja de esperar: si la mueve otra cosa (un lector de pantalla, buscar en la página), el punto va con ella.
  await ponerDePieAMedias();
  await a.waitForTimeout(2000);
  await a.locator(".pista-inicio").evaluate((pista) => pista.scrollTo({ left: 0 }));
  await expect(punto(a, 1, 2)).toHaveAttribute("aria-current", "true");
  await enSuSitio(a, 1);

  await aparatos.comprobarAlFinal();
});
