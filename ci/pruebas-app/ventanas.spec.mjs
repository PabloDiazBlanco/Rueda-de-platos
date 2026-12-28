// Las páginas del inicio (ui/inicio/ventanas.jsx, medida.js y pagina.js; documentacion/navegacion.md): con muchos iconos, lo que no cabe pasa a la página de
// al lado. Aquí, lo que pide una pantalla de verdad: que ninguna se desplace hacia abajo y se llegue a todos, pasar de página con el dedo, con los puntos
// y con el teclado, y volver a la que se estaba mirando. El reparto, en validacion/ventanas-pruebas.js.
import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, enLaApp, irA, abrirCarpeta, casita, boton, leerClave, escribirClave, pendientesEnLaCola, DATOS, LLEGA_EN,
} from "./ayudas-app.mjs";

const MOVIL = { width: 375, height: 812 };
const BAJO = { width: 375, height: 667 };
const ESTRECHO = { width: 320, height: 568 };
const TUMBADO = { width: 640, height: 320 };

// La app solo tiene once iconos que se puedan poner en el inicio (sin contar los de dentro de las carpetas). Para llegar a 25, la prueba le añade accesos
// directos que no existen, con dibujos y nombres de los que sí, y escribe el orden en la cuenta, como lo dejaría la persona.
const DE_SERIE = ["nutricion", "fitdraft", "cuerpo", "informes", "periodo", "premium", "a-menu-hoy", "a-empezar-entreno"];
const DE_MENTIRA = ["nevera", "compra", "cocino", "platos", "combos", "alimentos", "pesas", "rutinas", "ejercicios", "historial", "progreso", "peso", "sueno", "pasos", "resumen", "piezas", "menu"]
  .map((dibujo, i) => ({ clave: `a-${dibujo}-de-mentira`, dibujo, etiqueta: ["inicio.menuDeHoy", "inicio.empezarEntreno", "inicio.combinaciones"][i % 3] }));
const LOS_25 = [...DE_SERIE, ...DE_MENTIRA.map(({ clave }) => clave)];
async function conAccesosDeMentira(contexto) {
  await contexto.route("**/ui/marco/navegacion.js*", async (ruta) => {
    const respuesta = await ruta.fetch();
    const mas = DE_MENTIRA.map(({ clave, ...icono }) => `ICONOS["${clave}"] = ${JSON.stringify({ ...icono, destino: "ajustes", acceso: true })};`);
    await ruta.fulfill({ response: respuesta, body: [await respuesta.text(), ...mas].join("\n") });
  });
}

// Una cuenta nueva en una app con esos accesos. Sin service worker, que contestaría él y se saltaría lo de arriba. `poner(ventanas)`: el orden, en su cuenta.
async function abrir(aparatos, viewport, opciones = {}) {
  const cuenta = await crearCuentaVerificada();
  const aparato = await aparatos.abrir("A", { viewport, serviceWorkers: "block", ...opciones });
  await conAccesosDeMentira(aparato.contexto);
  const a = await aparato.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const poner = async (...ventanas) => {
    const datos = await leerClave(cuenta.uid, DATOS);
    await escribirClave(cuenta.uid, DATOS, { ...datos, apariencia: { orden: { ventanas, barra: ["perfil", "ajustes", "ayuda"] } } });
    await expect.poll(() => iconosPorPagina(a), { timeout: LLEGA_EN }).toEqual(expect.arrayContaining([expect.stringContaining(ventanas.at(-1).at(-1))]));
  };
  return { cuenta, a, poner };
}

const icono = (a, clave) => a.locator(`main [data-icono="${clave}"]`);
const punto = (a, n, total) => a.getByRole("button", { name: `Página ${n} de ${total}`, exact: true });
const puntos = (a) => a.getByRole("group", { name: "Páginas del inicio", exact: true });
const pastilla = (a) => a.getByRole("button", { name: /^Volver al entreno/ });
const iconosPorPagina = (a) => a.locator(".pista-inicio > div").evaluateAll((paginas) => paginas.map((p) => [...p.querySelectorAll("button")].map((b) => b.dataset.icono).join(" ")));
const cuantosPorPagina = async (a) => (await iconosPorPagina(a)).map((p) => p.split(" ").length).join(" ");
// Los que se ven enteros, con su nombre: entre la cabecera y los puntos, o lo que haya encima de ellos.
const aLaVista = (a) => a.evaluate(() => {
  const arriba = document.querySelector("header").getBoundingClientRect().bottom;
  const abajo = Math.min(document.querySelector("nav").parentElement.getBoundingClientRect().top, document.querySelector(".pista-inicio").getBoundingClientRect().bottom);
  return [...document.querySelectorAll(".pista-inicio button")].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.left >= 0 && r.right <= window.innerWidth && r.top >= arriba && r.bottom <= abajo;
  }).map((b) => b.dataset.icono);
});
const seVeLaDe = (a, clave) => expect.poll(() => aLaVista(a)).toContain(clave);
const seDesplaza = (a) => a.evaluate(() => {
  window.scrollTo(0, 1000);
  const cuanto = window.scrollY;
  window.scrollTo(0, 0);
  return cuanto > 0;
});

// De página en página con los puntos: qué iconos se van viendo. Y los puntos, siempre por encima de la barra y de la pastilla del entreno.
async function recorrer(a) {
  const total = (await iconosPorPagina(a)).length;
  const vistos = [];
  for (let n = 1; n <= total; n++) {
    await punto(a, n, total).click();
    await expect(punto(a, n, total)).toHaveAttribute("aria-current", "true");
    vistos.push(...await aLaVista(a));
  }
  const [deLosPuntos, deLaBarra] = [await puntos(a).boundingBox(), await a.getByRole("navigation").boundingBox()];
  const tope = await pastilla(a).count() ? (await pastilla(a).boundingBox()).y : deLaBarra.y;
  expect(deLosPuntos.y + deLosPuntos.height).toBeLessThanOrEqual(tope);
  expect(deLosPuntos.height).toBe(44);
  expect(deLaBarra.y + deLaBarra.height).toBe(a.viewportSize().height);
  return vistos;
}

test("Con 25 iconos ninguna pantalla se desplaza hacia abajo y se llega a todos, también con un entreno en curso; con los de siempre no hay ni puntos", async ({ aparatos }) => {
  const { a, poner } = await abrir(aparatos, MOVIL);

  // 1. Una cuenta nueva: sus ocho en una página, y nada que diga que hay páginas.
  for (const tamano of [MOVIL, BAJO, ESTRECHO]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => aLaVista(a)).toEqual(DE_SERIE);
    expect(await iconosPorPagina(a)).toEqual([DE_SERIE.join(" ")]);
    await expect(a.getByRole("main")).not.toContainText(/página|ventana/i);
    await expect(a.getByRole("main").getByRole("button")).toHaveCount(8);
    await expect(a.getByRole("main").getByRole("group")).toHaveCount(0);
    expect(await seDesplaza(a)).toBe(false);
  }

  // 2. Con 25. Una fila de nombres de dos líneas mide 96 px y su hueco, 17; la cabecera, 76; la barra, 80; los puntos, 44; y los márgenes, 26.
  await poner(LOS_25);
  for (const [tamano, reparto] of [[MOVIL, "20 5"], [BAJO, "16 9"], [ESTRECHO, "12 12 1"], [TUMBADO, "4 4 4 4 4 4 1"]]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => cuantosPorPagina(a)).toBe(reparto);
    expect(await recorrer(a)).toEqual(LOS_25);
    expect(await seDesplaza(a)).toBe(false);
  }

  // 3. Con la pastilla del entreno, 58 menos: cabe una fila menos.
  await a.setViewportSize(MOVIL);
  await irA(a, "Entrenar");
  await boton(a, "Lista").click();
  await boton(a, "Empezar entreno vacío").click();
  await boton(a, "Minimizar").click();
  await casita(a).click();
  await expect(pastilla(a)).toBeVisible();
  for (const [tamano, reparto] of [[MOVIL, "16 9"], [BAJO, "12 12 1"], [ESTRECHO, "8 8 8 1"]]) {
    await a.setViewportSize(tamano);
    await expect.poll(() => cuantosPorPagina(a)).toBe(reparto);
    expect(await recorrer(a)).toEqual(LOS_25);
    expect(await seDesplaza(a)).toBe(false);
  }

  // 4. Tumbado y con la pastilla no cabe ni una fila: es la única vez que la página se desplaza. Pasa a ese modo una vez, y no va y viene.
  await a.setViewportSize(MOVIL);
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");
  await a.evaluate(() => {
    window.cambiosDeModo = 0;
    let antes = document.documentElement.className;
    new MutationObserver(() => {
      const ahora = document.documentElement.className;
      if (ahora !== antes) window.cambiosDeModo++;
      antes = ahora;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  });
  await a.setViewportSize(TUMBADO);
  await expect.poll(() => cuantosPorPagina(a)).toBe("4 4 4 4 4 4 1");
  await expect.poll(() => seDesplaza(a)).toBe(true);
  await a.waitForTimeout(1000); // lo que se comprueba es que no pase nada más
  expect(await a.evaluate(() => window.cambiosDeModo)).toBe(1);
  //    Con el teclado se llega a todos, y ninguno se queda detrás de la pastilla ni de la cabecera.
  await icono(a, LOS_25[0]).focus();
  for (const clave of LOS_25) {
    await expect(icono(a, clave)).toBeFocused();
    await seVeLaDe(a, clave);
    await a.keyboard.press("Tab");
  }
  await expect(punto(a, 1, 7)).toBeFocused();
  await a.setViewportSize(MOVIL);
  await expect.poll(() => cuantosPorPagina(a)).toBe("16 9");
  await a.waitForTimeout(1000);
  expect(await a.evaluate(() => window.cambiosDeModo)).toBe(2);
  expect(await seDesplaza(a)).toBe(false);

  await aparatos.comprobarAlFinal();
});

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

// Un dedo que se arrastra. Por el protocolo del navegador: los gestos que hace Playwright no son los de un dedo de verdad. Se para antes de levantarse: con
// impulso, el navegador sin pantalla de las pruebas se queda a medio camino, también en una página que no tiene nada de la app.
async function arrastrar(a, [x, y], [aX, aY]) {
  const cdp = await a.context().newCDPSession(a);
  const PASOS = 8;
  const dedo = (type, i) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + (aX - x) * (i / PASOS), y: y + (aY - y) * (i / PASOS) }] });
  await dedo("touchStart", 0);
  for (let i = 1; i <= PASOS; i++) {
    await dedo("touchMove", i);
    await a.waitForTimeout(16);
  }
  await a.waitForTimeout(200);
  await dedo("touchEnd");
  await cdp.detach();
}

test("Con el dedo: se arrastra y pasa una página, sin abrir el icono de debajo ni mover la pantalla; con la letra grande tampoco se tapa nada", async ({ aparatos }) => {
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

  // 2. Hacia arriba no se mueve nada, y un toque abre.
  await arrastrar(a, [200, 450], [200, 200]);
  expect(await a.evaluate(() => window.scrollY)).toBe(0);
  await seVeLaDe(a, LOS_25[15]);
  await abrirCarpeta(a, "Cuerpo");
  await a.keyboard.press("Escape");

  // 3. La letra al 160 %, como la agranda un Android: los nombres y las barras crecen, y cabe lo que cabe.
  const altoDeUno = () => icono(a, "a-empezar-entreno").evaluate((b) => b.getBoundingClientRect().height);
  const antes = await altoDeUno();
  await a.addStyleTag({ content: "html { -webkit-text-size-adjust: 160% !important; text-size-adjust: 160% !important; }" });
  await expect.poll(altoDeUno).toBeGreaterThan(antes + 5);
  await expect.poll(() => iconosPorPagina(a).then((p) => p.length)).toBeGreaterThan(2);
  expect(await recorrer(a)).toEqual(LOS_25);
  expect(await seDesplaza(a)).toBe(false);

  await aparatos.comprobarAlFinal();
});
