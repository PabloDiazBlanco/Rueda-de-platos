// El buscador de apps (ui/inicio/panel-buscar.jsx, ui/estado/buscador.js; documentacion/navegacion.md, «El buscador»): con qué se abre y con qué no, cómo se
// cierra, a dónde lleva lo que se elige y «Lo más usado». Las cuentas del gesto y qué se encuentra con cada palabra, en validacion/.
//
// **Antes del primer deslizamiento no se mira la página ni se busca nada en ella**: Playwright lo haría «con permiso de la persona», y el navegador la daría
// por tocada. La traza hace lo mismo con sus fotos (medido), y ya no se le va a la pestaña en la que ha estado: por eso se para, y el gesto se hace en una
// pestaña nueva. Es justo lo que hay que saber: que la entrada de «atrás» la ha creado el dedo, al soltarlo. Lo cuenta la propia página por la consola.
import { test, expect, boton, casita, irA, abrirCarpeta, APP, ABRE_EN } from "./ayudas-app.mjs";
import { MOVIL, LOS_25, abrir, icono, punto, seDesplaza, ponerUnDedo, ponerVariosDedos, arrastrar } from "./ayudas-ventanas.mjs";
import { empezar, ordenando } from "./ayudas-ordenar.mjs";

const CON_DEDO = { isMobile: true, hasTouch: true };
const panel = (a) => a.getByRole("dialog", { name: "Buscar en la app", exact: true });
const campo = (a) => panel(a).getByRole("searchbox", { name: "Buscar en la app" });
const resultados = (a) => panel(a).locator("button:not(form button)");
const seccion = (a, nombre) => panel(a).locator("section").filter({ has: a.getByRole("heading", { name: nombre, exact: true }) }).locator("[data-icono]");
const titulo = (a) => a.getByRole("banner").getByRole("heading", { level: 1 });
const abierto = (a) => expect(panel(a)).toBeVisible();
// Si fuera a abrirse, ya lo habría hecho.
const noSeAbre = async (a) => { await a.waitForTimeout(400); await expect(panel(a)).toHaveCount(0); };

const [ABAJO, ARRIBA] = [[190, 560], [196, 330]]; // de un punto del medio de la pantalla a otro, casi en vertical
const deslizar = (a) => arrastrar(a, ABAJO, ARRIBA);

// Se ejecuta en la página antes que la app: dice por la consola cuándo están los iconos, si la página estaba tocada al poner el dedo y si vale como un toque el
// momento en que se crea cada entrada de la historia.
function contarlo() {
  const di = (que) => console.log(`@${que}`);
  window.addEventListener("pointerdown", () => di(`tocada antes: ${navigator.userActivation.hasBeenActive}`), true);
  const crear = window.history.pushState;
  window.history.pushState = function (...datos) {
    di(`entrada con un toque: ${navigator.userActivation.isActive}`);
    return crear.apply(this, datos);
  };
  const mirar = new MutationObserver(() => {
    if (!document.querySelector(".pista-inicio [data-icono]")) return;
    mirar.disconnect();
    di("iconos");
  });
  mirar.observe(document, { childList: true, subtree: true });
}

test("Con el dedo: se abre al soltarlo y «atrás» lo cierra sin salir; ni a medias, ni de lado, ni ampliada, ni con algo abierto", async ({ aparatos }) => {
  const { aparato, a: laDeAntes, poner } = await abrir(aparatos, MOVIL, CON_DEDO);
  await poner(LOS_25);

  // 1. La app recién abierta, y lo primero que se hace en ella es deslizar.
  await aparato.contexto.tracing.stop();
  const a = await aparato.pestana();
  await laDeAntes.close();
  const contado = [];
  a.on("console", (m) => { if (m.text().startsWith("@")) contado.push(m.text().slice(1)); });
  await a.addInitScript(contarlo);
  await a.goto(APP);
  await expect.poll(() => contado, { timeout: ABRE_EN }).toEqual(["iconos"]);
  await a.waitForTimeout(1500);
  await deslizar(a);
  await expect.poll(() => contado).toEqual(["iconos", "tocada antes: false", "entrada con un toque: true"]);
  await aparato.contexto.tracing.start({ screenshots: true, snapshots: true, title: "Aparato A, tras el primer gesto" });
  await abierto(a);
  await expect(panel(a)).toBeFocused(); // y no el campo: saldría el teclado y taparía los iconos
  await a.goBack();
  await noSeAbre(a);
  await expect(icono(a, "nutricion")).toBeVisible();

  // 2. Mientras no se suelta, nada; y si el dedo vuelve, o el móvil se lo queda, tampoco.
  const dedo = await ponerUnDedo(a);
  await dedo.poner(ABAJO);
  await dedo.llevar(ARRIBA);
  await noSeAbre(a);
  await dedo.llevar(ABAJO);
  await dedo.levantar();
  await noSeAbre(a);
  const { cdp, dedos } = await ponerVariosDedos(a);
  await dedos("touchStart", ABAJO);
  await dedos("touchMove", ARRIBA);
  await dedos("touchCancel");
  await noSeAbre(a);

  // 3. De lado se cambia de página. Desde un icono, desde la cabecera y desde la barra, hacia arriba, se abre, y no se pulsa lo de debajo.
  await arrastrar(a, [320, 500], [60, 480]);
  await expect(punto(a, 2, 2)).toHaveAttribute("aria-current", "true");
  await noSeAbre(a);
  const enMedio = async (pieza) => { const { x, y, width, height } = await pieza.boundingBox(); return [x + width / 2, y + height / 2]; };
  for (const pieza of [icono(a, LOS_25[24]), a.locator('nav [data-icono="perfil"]')]) {
    const [x, y] = await enMedio(pieza);
    await arrastrar(a, [x, y], [x, y - 90]);
    await abierto(a);
    await expect(titulo(a)).toHaveText("FoodDraft");
    // Al escribir se esconde la barra, y detrás caben otras filas de iconos: al cerrar se sigue en la misma página.
    await campo(a).fill("compra");
    await a.waitForTimeout(300);
    await a.keyboard.press("Escape");
    await expect(panel(a)).toHaveCount(0);
    await expect(punto(a, 2, 2)).toHaveAttribute("aria-current", "true");
    await expect(icono(a, LOS_25[24])).toBeInViewport({ ratio: 1 });
  }

  // 4. Con la pantalla ampliada, un dedo la mueve: ni se abre, ni se le quita al navegador.
  const quienManda = () => a.evaluate(() => [".marco-inicio", ".pista-inicio"].map((que) => getComputedStyle(document.querySelector(que)).touchAction).join(" | "));
  expect(await quienManda()).toBe("pan-x pinch-zoom | pan-x pinch-zoom");
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
  await expect.poll(quienManda).toBe("auto | auto");
  await deslizar(a);
  await noSeAbre(a);
  await cdp.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  await expect.poll(quienManda).toBe("pan-x pinch-zoom | pan-x pinch-zoom");

  // 5. Con una carpeta abierta y ordenando los iconos, tampoco. Y después, sí.
  await abrirCarpeta(a, "Nutrición");
  await deslizar(a);
  await noSeAbre(a);
  await a.keyboard.press("Escape");
  await empezar(a);
  await ordenando(a);
  await arrastrar(a, [190, 700], [190, 500]);
  await noSeAbre(a);
  await boton(a, "Listo").click();
  await deslizar(a);
  await abierto(a);

  // 6. Se cierra deslizando hacia abajo desde lo de arriba, también desde el campo. Desde la lista, no: la desplaza.
  await arrastrar(a, [190, 500], [190, 200]);
  const desplazada = () => panel(a).locator("section").first().evaluate((s) => s.closest("[style*='overflow']").scrollTop);
  expect(await desplazada()).toBeGreaterThan(50);
  await arrastrar(a, [190, 200], [190, 500]);
  await abierto(a);
  expect(await desplazada()).toBe(0);
  await arrastrar(a, [190, 200], [190, 500]);
  await abierto(a);
  await arrastrar(a, await enMedio(campo(a)), [190, 300]);
  await expect(panel(a)).toHaveCount(0);
  await deslizar(a);
  await arrastrar(a, [190, 8], [190, 200]);
  await expect(panel(a)).toHaveCount(0);
  await expect(icono(a, "nutricion")).toBeVisible();
  await aparatos.comprobarAlFinal();
});

test("«kilos» lleva a cambiar la unidad, y «atrás» al inicio; lo que más se abre se pone a mano y sigue ahí al recargar", async ({ aparatos }) => {
  const { cuenta, a } = await abrir(aparatos, MOVIL, CON_DEDO);
  const loGuardado = () => a.evaluate((uid) => localStorage.getItem(`fooddraft:mas-usado:${uid}`), cuenta.uid);

  // 1. Sin escribir nada, todo por grupos. Nada se ha abierto aún: no hay fila.
  await deslizar(a);
  await expect(seccion(a, "Nutrición")).toHaveCount(7);
  await expect(seccion(a, "Lo más usado")).toHaveCount(0);

  // 2. Una palabra que no está en ningún nombre. Se dice cuántos hay, se entra en el ajuste y se cambia.
  await campo(a).fill("kilos");
  await expect(resultados(a).first()).toHaveText("PesoAjustes › FitDraft");
  await expect(panel(a).getByRole("status")).toHaveText(/^\d+ resultados?$/);
  await resultados(a).first().click();
  await expect(titulo(a)).toHaveText("FitDraft");
  await expect(a.locator('[data-ajuste="peso"]')).toHaveClass(/buscada/);
  await boton(a, "lb").click();
  await expect(boton(a, "lb")).toHaveAttribute("aria-pressed", "true");
  await a.goBack();
  await expect(titulo(a)).toHaveText("Ajustes"); // debajo de un ajuste están los demás, como si se hubiera entrado por ahí
  await a.goBack();
  await expect(titulo(a)).toHaveText("FoodDraft");
  await noSeAbre(a);
  expect(await loGuardado()).toBeNull(); // un ajuste no es una app

  // 3. Lo que no está, y borrar para verlo todo otra vez.
  await deslizar(a);
  await campo(a).fill("helicóptero");
  await expect(panel(a).getByRole("status")).toHaveText("No hay nada con ese nombre.");
  await expect(resultados(a)).toHaveCount(0);
  await campo(a).fill("");
  await expect(seccion(a, "Accesos directos").first()).toBeVisible();

  // 4. Se abren tres cosas: con Intro, tocando su icono en el panel y desde su carpeta.
  await campo(a).fill("súper");
  await campo(a).press("Enter");
  await expect(titulo(a)).toHaveText("Compra");
  await casita(a).click();
  await deslizar(a);
  await expect(seccion(a, "Lo más usado")).toHaveCount(0);
  await seccion(a, "Cuerpo").nth(2).click();
  await expect(titulo(a)).toHaveText("Pasos");
  await irA(a, "Platos");
  await expect(titulo(a)).toHaveText("Platos");
  await casita(a).click();
  const fila = async () => {
    await deslizar(a);
    await expect(seccion(a, "Lo más usado")).toHaveCount(3);
    return (await seccion(a, "Lo más usado").evaluateAll((iconos) => iconos.map((i) => i.dataset.icono))).join(" ");
  };
  expect(await fila()).toBe("compra platos pasos");
  await a.reload();
  await expect(titulo(a)).toBeVisible({ timeout: ABRE_EN });
  await expect(icono(a, "nutricion")).toBeVisible();
  await a.waitForTimeout(500);
  expect(await fila()).toBe("compra platos pasos");
  await aparatos.comprobarAlFinal();
});

test("En el ordenador, la rueda y el botón que no se ve; y con el móvil tumbado, ese botón y la fila de Ayuda", async ({ aparatos }) => {
  const { a } = await abrir(aparatos, { width: 1280, height: 800 });
  const buscar = boton(a, "Buscar en la app");
  await a.mouse.move(640, 400);

  // 1. Una muesca hacia abajo lo abre, con el foco en el campo. Hacia arriba, de lado y con Control, no.
  await a.waitForTimeout(400);
  await a.mouse.wheel(0, -120);
  await a.waitForTimeout(300);
  await a.mouse.wheel(120, 0);
  await noSeAbre(a);
  await a.mouse.wheel(0, 120);
  await abierto(a);
  await expect(campo(a)).toBeFocused();
  // Intro abre el primero.
  await a.keyboard.type("nevera");
  await expect(resultados(a).first()).toHaveText("¿Qué tengo?Nutrición");
  await a.keyboard.press("Enter");
  await expect(titulo(a)).toHaveText("¿Qué tengo?");
  await a.goBack();
  await expect(titulo(a)).toHaveText("FoodDraft");

  // 2. Con el tabulador: el botón se ve solo cuando tiene el foco, y al cerrar vuelve a él. El foco no sale del panel.
  await buscar.focus();
  await expect(buscar).toBeInViewport({ ratio: 1 });
  await a.keyboard.press("Enter");
  await expect(campo(a)).toBeFocused();
  await a.keyboard.press("Shift+Tab");
  await expect(panel(a).locator("[data-icono]").last()).toBeFocused();
  await a.keyboard.press("Tab");
  await expect(campo(a)).toBeFocused();
  await a.keyboard.press("Escape");
  await expect(panel(a)).toHaveCount(0);
  await expect(buscar).toBeFocused();

  // 3. Tumbado, con la barra de direcciones, no cabe ni una fila de iconos y la página se desplaza: ahí la rueda (y el dedo) es para moverla.
  await a.setViewportSize({ width: 640, height: 290 });
  await a.waitForTimeout(400);
  expect(await seDesplaza(a)).toBe(true);
  await a.mouse.move(320, 160);
  await a.mouse.wheel(0, 120);
  await noSeAbre(a);
  expect(await a.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  //    Pero se llega con el botón y desde Ayuda, y cabe algo.
  const cabe = async () => {
    await abierto(a);
    await expect(campo(a)).toBeInViewport({ ratio: 1 });
    await expect(panel(a).getByRole("button", { name: "Cerrar", exact: true })).toBeInViewport({ ratio: 1 });
    await campo(a).fill("compra");
    await expect(resultados(a).first()).toBeInViewport({ ratio: 1 });
  };
  await buscar.focus();
  await expect(buscar).toBeInViewport({ ratio: 1 });
  await a.keyboard.press("Enter");
  await cabe();
  await panel(a).getByRole("button", { name: "Cerrar", exact: true }).click();
  await irA(a, "Ayuda");
  await a.getByRole("main").getByRole("button", { name: /^Buscar en la app/ }).click();
  await cabe();
  //    Elegir la pantalla en la que ya se está lo cierra.
  await campo(a).fill("ayuda");
  await resultados(a).first().click();
  await expect(panel(a)).toHaveCount(0);
  await expect(titulo(a)).toHaveText("Ayuda");
  await aparatos.comprobarAlFinal();
});
