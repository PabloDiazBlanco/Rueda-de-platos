// El inicio (ui/inicio/, documentacion/navegacion.md): sus iconos, sus carpetas y sus dos accesos directos; la cabecera con la casita y las barras de
// abajo. También lo que solo se puede comprobar con ellos puestos: que el último menú usado se recuerda al volver a abrir la app, que de Compra se
// vuelve siempre al menú del que se ha salido, y que los nombres de las barras caben enteros en el móvil más estrecho, en los cinco idiomas.
import {
  test, expect, crearCuentaVerificada, darPremium, entrar, hacerAlta, enLaApp, irA, abrirCarpeta, casita, icono, boton, estoyEnLaSemana, noCruzarMedianoche,
  leerClave, escribirClave, DATOS, LLEGA_EN, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";
import { abierto, campo, panel, resultados } from "./ayudas-buscador.mjs";

const MOVIL = { viewport: { width: 375, height: 812 } };
const ESTRECHO = { viewport: { width: 320, height: 640 } };
const LISTA = "🛒 Lista de la compra";
const titulo = (pagina) => pagina.getByRole("banner").getByRole("heading", { level: 1 });
const pestana = (pagina, nombre) => icono(pagina.getByRole("navigation"), nombre);
const jueves = (pagina) => pagina.getByRole("button", { name: /^Jueves( \(hoy\))?$/ });
const candados = (contenedor) => contenedor.locator('[data-marca="candado"]');
const puntos = (contenedor) => contenedor.locator('[data-marca="aviso"]');
const bordeDe = (punto) => punto.evaluate((e) => getComputedStyle(e).borderTopColor);

async function cuentaNueva(aparatos, tamano) {
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A", tamano)).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  return { cuenta, a };
}
async function abrirBuscador(pagina) {
  await boton(pagina, "Buscar en la app").press("Enter");
  await abierto(pagina);
}
async function cambiarPerfil(uid, cambios) {
  const datos = await leerClave(uid, DATOS);
  await escribirClave(uid, DATOS, { ...datos, perfil: { ...datos.perfil, ...cambios } });
}
async function generarMenu(pagina, nombre) {
  await irA(pagina, nombre);
  await boton(pagina, "Generar menú (2 semanas)").click();
  await expect(boton(pagina, LISTA)).toBeVisible();
}

// Cada icono: su carpeta (o ninguna), su nombre, el título de lo que abre y la barra que sale abajo.
const ICONOS = [
  ["Nutrición", "Menús", "Menús", "Nutrición"], ["Nutrición", "¿Qué tengo?", "¿Qué tengo?", "Nutrición"], ["Nutrición", "Compra", "Compra", "Nutrición"],
  ["Nutrición", "¿Qué cocino?", "¿Qué cocino?", "Nutrición"], ["Nutrición", "Platos", "Platos", "Nutrición"], ["Nutrición", "Combinaciones", "Combinaciones", "Nutrición"],
  ["Nutrición", "Catálogo", "Catálogo", "Nutrición"],
  ["FitDraft", "Entrenar", "Entrenar", "FitDraft"], ["FitDraft", "Rutinas", "Rutinas", "FitDraft"], ["FitDraft", "Ejercicios", "Ejercicios", "FitDraft"],
  ["FitDraft", "Historial", "Historial", "FitDraft"], ["FitDraft", "Progreso", "Progreso", "FitDraft"],
  ["Cuerpo", "Peso", "Peso", "Cuerpo"], ["Cuerpo", "Sueño", "Sueño", "Cuerpo"], ["Cuerpo", "Pasos", "Pasos", "Cuerpo"],
  [null, "Informes", "Informes", "Informes"], [null, "Período", "Período", null], [null, "Premium", "Premium", null],
  [null, "Menú de hoy", "Menús", "Nutrición"], [null, "Empezar entreno", "Rutinas", "FitDraft"],
  [null, "Perfil", "Perfil", null], [null, "Avatar", "Tu avatar", null], [null, "Ajustes", "Ajustes", null], [null, "Ayuda", "Ayuda", null],
];

test("Cada icono lleva a su pantalla, con su título y su barra, y la casita vuelve; el candado se quita al pagar y el punto rojo dice que algo se acaba", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, MOVIL);
  await expect(titulo(a)).toHaveText("FoodDraft");
  await cambiarPerfil(cuenta.uid, { sexo: "hombre" });
  await expect(boton(a, "Período")).toHaveCount(0, { timeout: LLEGA_EN }); // solo con perfil de mujer, y los demás corren un sitio
  await expect(a.getByRole("main").getByRole("button")).toHaveCount(7);
  await cambiarPerfil(cuenta.uid, { sexo: "mujer" });
  await expect(boton(a, "Período")).toBeVisible({ timeout: LLEGA_EN });

  // 1. Todos, uno a uno. El foco va al título de la pantalla que se abre, y al del inicio al volver.
  for (const [carpeta, nombre, suTitulo, barra] of ICONOS) {
    await test.step(nombre, async () => {
      if (carpeta) await abrirCarpeta(a, carpeta);
      await icono(carpeta ? a.getByRole("dialog") : a, nombre).click();
      await expect(titulo(a)).toHaveText(suTitulo);
      await expect(titulo(a)).toBeFocused();
      await expect(a.getByRole("dialog", { name: carpeta || "Nutrición", exact: true })).toHaveCount(0);
      if (barra) await expect(a.getByRole("navigation", { name: barra, exact: true })).toBeVisible();
      else await expect(a.getByRole("navigation")).toHaveCount(0);
      await casita(a).click();
      await expect(titulo(a)).toHaveText("FoodDraft");
      await expect(titulo(a)).toBeFocused();
      await expect(casita(a)).toHaveCount(0);
      await expect(a.getByRole("navigation", { name: "General", exact: true })).toBeVisible();
    });
  }

  // 2. Los candados, sin premium: «¿Qué cocino?» y Peso en sus carpetas, y en las barras y las tarjetas de lo premium. Al pagar se van sin recargar.
  await abrirCarpeta(a, "Nutrición");
  await expect(candados(a.getByRole("dialog"))).toHaveCount(1);
  await expect(boton(a, "¿Qué cocino?, premium")).toBeVisible();
  await a.keyboard.press("Escape");
  await abrirCarpeta(a, "Cuerpo");
  await expect(boton(a, "Peso, premium")).toBeVisible();
  await a.keyboard.press("Escape");
  //    Y en el buscador de apps: ¿Qué cocino?, Peso, Cruzados, Constructor y «Apuntar mi peso»; y otra vez ¿Qué cocino?, que está en «Lo más usado» (se ha
  //    abierto todo una vez, y a igualdad salen los cuatro primeros de la app). También en lo que se encuentra.
  await abrirBuscador(a);
  await expect(candados(panel(a))).toHaveCount(6);
  await expect(boton(panel(a), "¿Qué cocino?, premium")).toHaveCount(2);
  await campo(a).fill("cocino");
  await expect(resultados(a).first()).toHaveText("¿Qué cocino?, premiumNutrición");
  await expect(candados(resultados(a).first())).toHaveCount(1);
  await a.keyboard.press("Escape");
  await irA(a, "Informes");
  await expect(candados(a.getByRole("navigation"))).toHaveCount(2);
  await expect(candados(a.getByRole("main"))).toHaveCount(1);
  await darPremium(cuenta.uid);
  await expect(candados(a)).toHaveCount(0, { timeout: LLEGA_EN });
  await casita(a).click();
  await abrirCarpeta(a, "Cuerpo");
  await expect(boton(a, "Peso")).toBeVisible();
  await a.keyboard.press("Escape");
  await abrirBuscador(a);
  await expect(candados(panel(a))).toHaveCount(0);
  await a.keyboard.press("Escape");

  // 3. El punto rojo: en la carpeta, en su icono y en el buscador, cuando algo de la despensa se ha acabado.
  await expect(puntos(a)).toHaveCount(0);
  await irA(a, "¿Qué tengo?");
  await boton(a, "Lista").click();
  await boton(a, "Añadir alimento").click();
  await a.getByPlaceholder("Buscar en tu catálogo de alimentos").fill("Arroz basmati");
  await a.getByRole("button", { name: /^Arroz basmati/ }).first().click();
  await a.getByRole("spinbutton").first().fill("5");
  await boton(a, "Añadir").last().click();
  await boton(a, "Cerrar").last().click(); // la ventana se queda, por si se añade algo más
  await expect(a.getByLabel("Cantidad aproximada en gramos")).toHaveValue("5");
  await casita(a).click();
  await expect(boton(a, "Nutrición, carpeta, hay algo que se acaba")).toBeVisible({ timeout: LLEGA_EN });
  await expect(puntos(a)).toHaveCount(1);
  expect(await bordeDe(puntos(a))).toBe("rgb(241, 237, 224)"); // el del fondo Crema, #f1ede0, que es lo que tiene detrás
  await abrirCarpeta(a, "Nutrición");
  await expect(puntos(a.getByRole("dialog"))).toHaveCount(1);
  expect(await bordeDe(puntos(a.getByRole("dialog")))).toBe("rgb(246, 242, 230)"); // y el de la hoja, #f6f2e6
  await expect(boton(a, "¿Qué tengo?, hay algo que se acaba")).toBeVisible();
  await a.keyboard.press("Escape");
  await abrirBuscador(a);
  await expect(puntos(panel(a))).toHaveCount(2); // en Nutrición y en «Lo más usado»
  await campo(a).fill("tengo");
  await expect(resultados(a).first()).toHaveText("¿Qué tengo?, hay algo que se acabaNutrición");
  await expect(puntos(resultados(a).first())).toHaveCount(1);

  await aparatos.comprobarAlFinal();
});

test("«Menú de hoy» y Compra recuerdan el último menú usado al volver a abrir la app, y de la compra se vuelve a ese menú, en el mismo día", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { a } = await cuentaNueva(aparatos, MOVIL);
  const menuDeHoy = async (cual) => {
    await icono(a, "Menú de hoy").click();
    await expect(titulo(a)).toHaveText(cual);
  };
  const compraAbre = async (cual) => {
    await irA(a, "Compra");
    await expect(a.getByRole("main").getByRole("heading", { name: cual, exact: true })).toBeVisible();
    await casita(a).click();
  };
  const recargar = async () => {
    await a.reload();
    await enLaApp(a);
  };

  // 1. Sin ningún menú, a elegir cuál. Con uno, a ese.
  await menuDeHoy("Menús");
  await generarMenu(a, "Menú completo");
  await estoyEnLaSemana(a, "Semana 1");
  await casita(a).click();
  await menuDeHoy("Menú completo");

  // 2. Con los dos: se mira la lista del simple y se cierra la app. Al abrirla, Compra y «Menú de hoy» siguen en el simple; y al revés, igual.
  await generarMenu(a, "Menú simple");
  await irA(a, "Menú completo");
  await expect(boton(a, LISTA)).toBeVisible();
  await irA(a, "Compra");
  await boton(a, "Ver la del Menú simple").click();
  await expect(a.getByRole("main").getByRole("heading", { name: "Menú simple", exact: true })).toBeVisible();
  await recargar();
  await expect(titulo(a)).toHaveText("FoodDraft");
  await compraAbre("Menú simple");
  await menuDeHoy("Menú simple");
  await irA(a, "Menú completo");
  await expect(boton(a, LISTA)).toBeVisible();
  await recargar();
  await menuDeHoy("Menú completo");
  await casita(a).click();
  await compraAbre("Menú completo");

  // 3. La flecha de Compra: sale por los tres caminos hasta un menú, dice cuál es, y vuelve al día que se estaba mirando.
  const irYVolver = async (cual) => {
    await expect(titulo(a)).toHaveText(cual);
    await boton(a, "Semana 2").click();
    await jueves(a).click();
    await boton(a, LISTA).click();
    await expect(titulo(a)).toHaveText("Compra");
    await boton(a, `← ${cual}`).click();
    await expect(titulo(a)).toHaveText(cual);
    await expect(boton(a, "Semana 2")).toHaveAttribute("aria-pressed", "true");
    await expect(jueves(a)).toHaveAttribute("aria-pressed", "true");
  };
  const tarjeta = (nombre) => a.getByRole("main").getByRole("button", { name: new RegExp(nombre) });
  await icono(a, "Menú de hoy").click();
  await irYVolver("Menú completo");
  await casita(a).click();
  await abrirCarpeta(a, "Nutrición");
  await icono(a.getByRole("dialog"), "Menús").click();
  await tarjeta("Menú simple").click();
  await irYVolver("Menú simple");
  await irA(a, "Catálogo");
  await pestana(a, "Menús").click();
  await tarjeta("Menú completo").click();
  await irYVolver("Menú completo");
  //    La flecha sigue diciendo a dónde vuelve aunque se cambie de lista: a la pantalla de la que se ha salido.
  await boton(a, LISTA).click();
  await boton(a, "Ver la del Menú simple").click();
  await boton(a, "← Menú completo").click();
  await expect(titulo(a)).toHaveText("Menú completo");

  await aparatos.comprobarAlFinal();
});

test("La carpeta con el teclado, el entreno a medias encima de la barra y la cabecera, siempre a mano", async ({ aparatos }) => {
  const { a } = await cuentaNueva(aparatos, MOVIL);

  // 1. La carpeta: el foco entra y da vueltas dentro; Escape y tocar fuera la cierran, y el foco vuelve a ella. Sin animación con «reducir movimiento».
  const deFitDraft = a.getByRole("button", { name: /^FitDraft, carpeta/ });
  await deFitDraft.focus();
  await a.keyboard.press("Enter");
  const hoja = a.getByRole("dialog", { name: "FitDraft", exact: true });
  await expect(hoja).toBeFocused();
  expect(await a.evaluate(() => document.body.style.overflow)).toBe("hidden"); // lo de detrás no se desplaza
  expect(await hoja.evaluate((e) => [e, e.parentElement].flatMap((x) => x.getAnimations()).length)).toBe(0);
  await a.keyboard.press("Tab");
  await expect(icono(hoja, "Entrenar")).toBeFocused();
  await a.keyboard.press("Shift+Tab");
  await expect(icono(hoja, "Progreso")).toBeFocused();
  await a.keyboard.press("Tab");
  await expect(icono(hoja, "Entrenar")).toBeFocused();
  await a.keyboard.press("Escape");
  await expect(hoja).toHaveCount(0);
  expect(await a.evaluate(() => document.body.style.overflow)).toBe("");
  await expect(deFitDraft).toBeFocused();
  await deFitDraft.click();
  await expect(hoja).toBeVisible();
  await a.mouse.click(20, 780); // fuera de la hoja, sobre la barra: la cierra sin abrir Perfil
  await expect(hoja).toHaveCount(0);
  await expect(titulo(a)).toHaveText("FoodDraft");

  // 2. Con un entreno a medias, su pastilla sale encima de la barra, también en el inicio, y vuelve a él.
  await irA(a, "Entrenar");
  await boton(a, "Lista").click();
  await boton(a, "Empezar entreno vacío").click();
  await boton(a, "Minimizar").click();
  await casita(a).click();
  const pastilla = a.getByRole("button", { name: /^Volver al entreno/ });
  const [deLaPastilla, deLaBarra] = [await pastilla.boundingBox(), await a.getByRole("navigation").boundingBox()];
  expect(deLaPastilla.y + deLaPastilla.height).toBeLessThanOrEqual(deLaBarra.y);
  await icono(a, "Empezar entreno").click(); // a Rutinas, también con uno a medias: para seguirlo está la pastilla
  await expect(titulo(a)).toHaveText("Rutinas");
  await expect(pastilla).toBeVisible();
  await casita(a).click();
  await pastilla.click();
  await expect(boton(a, "Añadir ejercicio")).toBeVisible();
  await boton(a, "Minimizar").click();

  // 3. Con la muesca de un iPhone la cabecera es más alta, y lo que se trae a la vista tampoco queda debajo.
  const muesca = async (top) => (await a.context().newCDPSession(a)).send("Emulation.setSafeAreaInsetsOverride", { insets: { top } });
  await muesca(59);
  await irA(a, "Entrenar");
  await boton(a, "Ajustes de entreno").click();
  await expect(titulo(a)).toHaveText("FitDraft");
  const deEntreno = a.getByRole("main").getByRole("heading", { name: "Descanso", exact: true });
  await deEntreno.evaluate((grupo) => grupo.scrollIntoView({ block: "start" }));
  await expect.poll(() => a.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  const cabecera = await a.getByRole("banner").boundingBox();
  expect(cabecera.height).toBeGreaterThan(130); // la muesca cuenta
  expect((await deEntreno.boundingBox()).y).toBeGreaterThan(cabecera.height + 10);
  await muesca(0);

  // 4. En una lista larga, la casita y el título siguen arriba.
  await irA(a, "Ejercicios");
  await a.evaluate(() => window.scrollTo(0, 1500));
  await expect.poll(() => a.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  expect((await a.getByRole("banner").boundingBox()).y).toBe(0);
  await casita(a).click();
  await expect(titulo(a)).toHaveText("FoodDraft");

  await aparatos.comprobarAlFinal();
});

// La app no pregunta por el premium hasta que la prueba quiere (`window.preguntarPremium()`). Mientras, es como una red lenta, o como la escucha que
// falla y se repite sin avisar. Se pone antes de cargar la página, y el puente de verdad (auth-bootstrap.jsx) queda envuelto en cuanto aparece.
function retenerPremium() {
  let puente;
  const retenido = (avisar) => {
    let dejar = () => {};
    window.preguntarPremium = () => { dejar = puente(avisar); };
    return () => dejar();
  };
  Object.defineProperty(window, "subscribePremiumStatus", { get: () => puente && retenido, set: (f) => { puente = f; } });
}

const SIN_COMPROBAR = /^No se ha podido comprobar si tienes premium/;

test("Mientras no se sabe si se tiene premium no sale ningún candado ni «es premium», y si no llega a saberse, se dice", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  await darPremium(cuenta.uid);
  const aparato = await aparatos.abrir("A", MOVIL);
  const a = await aparato.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await aparato.contexto.addInitScript(retenerPremium);
  await a.reload();
  await enLaApp(a);

  // 1. Ningún candado: ni en las carpetas ni en la barra y las tarjetas de Informes.
  for (const carpeta of ["Nutrición", "Cuerpo"]) {
    await abrirCarpeta(a, carpeta);
    await expect(candados(a)).toHaveCount(0);
    await a.keyboard.press("Escape");
  }
  await irA(a, "Informes");
  await expect(candados(a)).toHaveCount(0);

  // 2. Las cinco pantallas con algo premium esperan, sin decir que lo es.
  const espera = a.getByRole("main").getByRole("status").filter({ hasText: new RegExp(`^Cargando…$|${SIN_COMPROBAR.source}`) });
  const constructor = async () => { await irA(a, "Informes"); await pestana(a, "Constructor").click(); };
  for (const abrir of [...["Peso", "¿Qué cocino?", "Nutrición"].map((pantalla) => () => irA(a, pantalla)), constructor, () => irA(a, "Cruzados")]) {
    await abrir();
    await expect(espera.last()).toBeVisible();
    await expect(boton(a, "Ver premium")).toHaveCount(0);
  }

  // 3. No se queda en «Cargando…» para siempre. Y cuando por fin contesta, la pantalla se abre sola.
  await expect(espera).toHaveText(SIN_COMPROBAR, { timeout: LLEGA_EN });
  await expect(candados(a)).toHaveCount(0);
  await a.evaluate(() => window.preguntarPremium());
  await expect(espera).toHaveCount(0);
  await expect(a.getByRole("main").getByRole("button", { name: /constructor/i }).first()).toBeVisible();
  await irA(a, "Peso");
  await expect(a.getByLabel(/peso de hoy/i)).toBeVisible();
  await expect(boton(a, "Ver premium")).toHaveCount(0);

  await aparatos.comprobarAlFinal();
});

test("Sin red al preguntar por el premium no se da por hecho que no se tiene; al volver se sabe, y solo se pierde al cancelar", async ({ aparatos }) => {
  // Dos cuentas a la vez: la de A paga y la de B no. Las dos están en Peso cuando se corta la red, y entonces se pregunta.
  const abrir = async (nombre, paga) => {
    const cuenta = await crearCuentaVerificada();
    if (paga) await darPremium(cuenta.uid);
    const aparato = await aparatos.abrir(nombre, MOVIL);
    const pagina = await aparato.pestana();
    await entrar(pagina, cuenta);
    await hacerAlta(pagina);
    await aparato.contexto.addInitScript(retenerPremium);
    await pagina.reload();
    await irA(pagina, "Peso");
    await aparato.conConexion(false);
    await pagina.evaluate(() => window.preguntarPremium());
    return { cuenta, aparato, pagina };
  };
  const [{ cuenta, aparato, pagina: a }, { aparato: otro, pagina: b }] = await Promise.all([abrir("A", true), abrir("B", false)]);
  const suPeso = a.getByLabel(/peso de hoy/i);

  // 1. A ninguna de las dos se le dice «es premium» ni se le pone candado: que no se ha podido comprobar.
  for (const pagina of [a, b]) {
    await expect(pagina.getByRole("main").getByRole("status")).toHaveText(SIN_COMPROBAR, { timeout: LLEGA_EN });
    await expect(boton(pagina, "Ver premium")).toHaveCount(0);
    await expect(candados(pagina)).toHaveCount(0);
  }

  // 2. Al volver la red, a cada una lo suyo, sin tocar nada.
  await Promise.all([aparato.conConexion(true), otro.conConexion(true)]);
  await expect(suPeso).toBeVisible({ timeout: LLEGA_EN });
  await expect(boton(b, "Ver premium")).toBeVisible({ timeout: LLEGA_EN });
  await expect(candados(b)).toHaveCount(1);

  // 3. Con el premium ya sabido, un corte no lo quita, aunque mientras tanto se cancele. Al volver la red, sí.
  await aparato.conConexion(false);
  await darPremium(cuenta.uid, false);
  await a.waitForTimeout(1000); // lo que se comprueba es que no pase nada
  await expect(suPeso).toBeVisible();
  await expect(candados(a)).toHaveCount(0);
  await aparato.conConexion(true);
  await expect(boton(a, "Ver premium")).toBeVisible({ timeout: LLEGA_EN });
  await expect(candados(a)).toHaveCount(1);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION, B: ERRORES_SIN_CONEXION } });
});

// Lo que se sale de su sitio entre los nombres de los botones de `selector`: cada línea de cada nombre, medida como se pinta. Tiene que quedar dentro
// de la ventana y de `selector`, sin tocar la del de al lado. `lineas`: cuántas puede ocupar un nombre.
function nombresQueNoCaben({ selector, lineas }) {
  const caja = document.querySelector(selector).getBoundingClientRect();
  const nombres = [...document.querySelectorAll(`${selector} button`)].map((b) => {
    const texto = document.createRange();
    texto.selectNodeContents(b.lastElementChild);
    return { nombre: b.innerText, renglones: [...texto.getClientRects()] };
  });
  const todos = nombres.flatMap((n) => n.renglones.map((r) => ({ nombre: n.nombre, r })));
  const seTocan = (x, y) => x.nombre !== y.nombre && x.r.left < y.r.right + 2 && y.r.left < x.r.right + 2 && x.r.top < y.r.bottom && y.r.top < x.r.bottom;
  return [
    ...nombres.filter((n) => !n.nombre.trim() || new Set(n.renglones.map((r) => Math.round(r.top))).size > lineas).map((n) => `${n.nombre}: ${n.renglones.length} líneas`),
    ...todos.filter(({ r }) => r.left < Math.max(0, caja.left) || r.right > Math.min(window.innerWidth, caja.right)).map((n) => `${n.nombre}: se sale`),
    ...todos.filter((x) => todos.some((y) => seTocan(x, y))).map((n) => `${n.nombre}: toca al de al lado`),
  ];
}

test("Los nombres del inicio y de las barras caben enteros a 320 px, en los cinco idiomas", async ({ aparatos }) => {
  const { cuenta, a } = await cuentaNueva(aparatos, ESTRECHO);
  const malos = [];
  const medir = async (donde, selector, lineas) => malos.push(...(await a.evaluate(nombresQueNoCaben, { selector, lineas })).map((mal) => `${donde}: ${mal}`));
  for (const idioma of ["es", "en", "ca", "gl", "eu"]) {
    await cambiarPerfil(cuenta.uid, { sexo: "mujer", idioma });
    await expect.poll(() => a.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe(idioma);
    await expect(a.locator("main button")).toHaveCount(8);
    await medir(`${idioma}, inicio`, "main", 2);
    await medir(`${idioma}, barra general`, "nav", 1);
    // Las tres carpetas y, desde el primer icono de cada una, la barra de su área; e Informes, que va suelto. Por su sitio: el nombre cambia.
    for (const sitio of [0, 1, 2, 3]) {
      await a.locator("main button").nth(sitio).click();
      if (sitio < 3) {
        await medir(`${idioma}, carpeta ${sitio}`, "[role=dialog]", 2);
        await a.locator("[role=dialog] button").first().click();
      }
      await expect(a.locator("nav [aria-current=page]")).toHaveCount(1);
      await medir(`${idioma}, barra ${sitio}`, "nav", 1);
      await a.locator("header button").click();
    }
  }
  expect(malos).toEqual([]);
  await aparatos.comprobarAlFinal();
});
