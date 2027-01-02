// El «atrás» del móvil (documentacion/navegacion.md, «Volver atrás»): deshace una cosa cada vez, nunca pierde lo que está a medias sin
// preguntar, y solo saca de la app cuando ya no queda nada que deshacer. También la flecha, Escape y lo que recuerda cada pantalla.
//
// **Lo que no se ve aquí**: Chrome se salta, con el botón de verdad, las entradas creadas sin que la persona toque la página, y
// `page.goBack()` no. Por eso cada aparato cuenta las que se crean sin un toque después del último «atrás», y tiene que haber cero. El gesto en
// un móvil lo prueba una persona.
import {
  test, expect, crearCuentaVerificada, darPremium, entrar, hacerAlta, enLaApp, irA, abrirCarpeta, casita, icono, boton, campo, estoyEnLaSemana, filaComida, abrirComida, hojaDeComida, marcarHecha, cambieAlgo, noCruzarMedianoche, LLEGA_EN, APP, ABRE_EN,
} from "./ayudas-app.mjs";

const PREGUNTA = "¿Salir sin guardar?";
const PRESS = "Press de banca con barra";

// Se ejecuta en la página antes que la app.
function contarEntradas() {
  window.__creadas = 0;
  window.__sinTocar = 0;
  window.__tocado = false;
  const tocar = (e) => { if (e.isTrusted && e.key !== "Escape") window.__tocado = true; };
  window.addEventListener("pointerup", tocar, true);
  window.addEventListener("keydown", tocar, true);
  window.addEventListener("popstate", () => { if (window.__volviendo) window.__tocado = false; window.__volviendo = false; }, true);
  const crear = window.history.pushState;
  window.history.pushState = function (...datos) {
    window.__creadas += 1;
    if (!window.__tocado) window.__sinTocar += 1;
    return crear.apply(this, datos);
  };
}
async function abrir(aparatos, opciones) {
  const A = await aparatos.abrir("A", opciones);
  await A.contexto.addInitScript(contarEntradas);
  return A.pestana();
}
// Un «atrás», o varios seguidos sin dejar que la app termine con el anterior.
const atras = (pagina, veces = 1) => pagina.evaluate(async (n) => {
  for (let i = 0; i < n; i++) {
    window.__volviendo = true;
    window.history.back();
    await new Promise((listo) => { setTimeout(listo, n > 1 ? 15 : 250); });
  }
  await new Promise((listo) => { setTimeout(listo, 250); });
}, veces);
const ningunaSinTocar = async (pagina) => expect(await pagina.evaluate(() => window.__sinTocar)).toBe(0);

const pregunta = (pagina) => pagina.getByText(PREGUNTA, { exact: true });
const enLaPestana = (pagina, nombre, opciones) => expect(icono(pagina.getByRole("navigation"), nombre)).toHaveAttribute("aria-current", "page", opciones);
// La app abre en el inicio, sin casita ni flecha: es lo que queda debajo de todo.
async function enLaBase(pagina) {
  await expect(icono(pagina, "FitDraft")).toBeVisible();
  await expect(casita(pagina)).toHaveCount(0);
  await expect(pagina.getByRole("button", { name: /^← / })).toHaveCount(0);
}
async function abrirEntrenar(pagina) {
  await irA(pagina, "Entrenar");
  await boton(pagina, "Lista").click(); // una cuenta nueva lo abre en el dibujo del gimnasio
}

// Un entreno en curso con una serie hecha, con la sesión en pantalla.
async function empezarConUnaSerie(pagina) {
  await abrirEntrenar(pagina);
  await boton(pagina, "Empezar entreno vacío").click();
  await boton(pagina, "Añadir ejercicio").click();
  if (await boton(pagina, "Buscar").isVisible()) await boton(pagina, "Buscar").click();
  await pagina.getByPlaceholder("Buscar ejercicio…").fill(PRESS);
  await pagina.getByRole("button", { name: new RegExp(`^${PRESS}`) }).first().click();
  await boton(pagina, "Añadir (1)").click();
  await pagina.getByLabel("kg · 1").fill("60");
  await pagina.getByLabel("reps · 1").fill("8");
  await pagina.getByRole("button", { name: "Marcar serie como hecha" }).first().click();
}
async function guardarEntreno(pagina) {
  await boton(pagina, "Terminar").first().click();
  await boton(pagina, "Guardar entreno").click();
}
// Una rutina nueva con el nombre puesto y sin guardar. Devuelve el campo del nombre.
async function rutinaAMedias(pagina) {
  await irA(pagina, "Rutinas");
  await boton(pagina, "Nueva rutina").click();
  const nombre = pagina.getByPlaceholder("Ej.: Torso");
  await nombre.fill("Pierna");
  return nombre;
}

test("Atrás: una ventana, una pantalla cada vez, y al final se sale; al recargar se empieza en el inicio", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await abrir(aparatos);
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. Tres pasos, con una ventana encima. La flecha dice a dónde vuelve cada una.
  const hastaProteinas = async () => {
    await irA(a, "Platos");
    await a.getByRole("button", { name: /^Macros/ }).click();
    await a.getByRole("button", { name: /^Proteínas/ }).click();
    await expect(boton(a, "← Macros")).toBeVisible();
  };
  await hastaProteinas();
  await boton(a, "Añadir proteína").click();
  await expect(boton(a, "Guardar")).toBeVisible();
  await atras(a);
  await expect(boton(a, "Guardar")).toHaveCount(0);
  await expect(boton(a, "← Macros")).toBeVisible();
  await atras(a);
  await expect(boton(a, "← Platos")).toBeVisible();
  await atras(a);
  await expect(a.getByRole("button", { name: /^Macros/ })).toBeVisible();
  await expect(a.getByRole("button", { name: /^← / })).toHaveCount(0);
  await atras(a);
  await enLaBase(a);
  await ningunaSinTocar(a);

  // 2. La flecha hace lo mismo. La casita vuelve al inicio de golpe, y una carpeta abierta se cierra con «atrás», sin salir de él.
  await hastaProteinas();
  await boton(a, "← Macros").click();
  await expect(boton(a, "← Platos")).toBeVisible();
  await casita(a).click();
  await enLaBase(a);
  await abrirCarpeta(a, "Nutrición");
  await expect(a.getByRole("dialog", { name: "Nutrición" })).toBeVisible();
  await atras(a);
  await expect(a.getByRole("dialog")).toHaveCount(0);
  await enLaBase(a);

  // 3. Escape cierra una ventana, pero no sale de la pantalla.
  await irA(a, "Platos");
  await a.getByRole("button", { name: /^Macros/ }).click();
  await a.getByRole("button", { name: /^Proteínas/ }).click();
  await boton(a, "Añadir proteína").click();
  await a.keyboard.press("Escape");
  await expect(boton(a, "Guardar")).toHaveCount(0);
  await a.keyboard.press("Escape");
  await expect(boton(a, "← Macros")).toBeVisible();

  // 4. Un aviso pulsado olvida lo recorrido: detrás queda solo el inicio.
  await a.evaluate(() => {
    window.avisoPulsado = { aviso: "recordatorio-pesaje" };
    window.dispatchEvent(new Event("aviso-pulsado"));
  });
  await enLaPestana(a, "Peso");
  await atras(a);
  await enLaBase(a);

  //    Igual si llega por la «#» con la app abierta, que crea ella una entrada.
  await hastaProteinas();
  await a.evaluate(() => { window.location.hash = "aviso=recordatorio-pesaje&dia="; });
  await enLaPestana(a, "Peso");
  await a.waitForTimeout(700);
  await enLaPestana(a, "Peso");
  await atras(a);
  await enLaBase(a);
  expect(new URL(a.url()).hash).toBe("");

  // 5. Recargar en el tercer paso: se empieza en el inicio, y un «atrás» ya sale de la app.
  await hastaProteinas();
  await a.reload();
  await enLaApp(a);
  await enLaBase(a);
  await ningunaSinTocar(a);
  await expect.poll(() => a.evaluate(() => window.history.state.fooddraft.paso)).toBe(0);
  await a.goBack();
  await expect(a.getByRole("banner")).toHaveCount(0);

  // 6. Abierta desde un aviso: hay una pantalla que deshacer sin que nadie haya tocado nada. La entrada se crea con el primer toque, no antes.
  await a.goto(`${APP}#aviso=recordatorio-pesaje&dia=`);
  await enLaPestana(a, "Peso", { timeout: ABRE_EN });
  await a.waitForTimeout(700);
  const entradas = () => a.evaluate(() => ({ creadas: window.__creadas, sinTocar: window.__sinTocar, paso: window.history.state.fooddraft.paso }));
  expect(await entradas()).toEqual({ creadas: 0, sinTocar: 0, paso: 0 });
  await a.mouse.click(5, 300); // el margen de la página, donde no hay nada
  expect(await entradas()).toEqual({ creadas: 1, sinTocar: 0, paso: 1 });
  await atras(a);
  await enLaBase(a);
  await aparatos.comprobarAlFinal();
});

test("Atrás con algo a medias: pregunta antes de perderlo, y no pregunta al guardar", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const a = await abrir(aparatos);
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. Una rutina nueva con el nombre puesto. Aguanta los «atrás» que sean, también dos sin pausa, y no pierde nada.
  await irA(a, "Rutinas");
  await boton(a, "Nueva rutina").click();
  const nombre = a.getByPlaceholder("Ej.: Torso");
  await nombre.fill("Pierna");
  await atras(a);
  await expect(pregunta(a)).toBeVisible();
  await atras(a);
  await expect(pregunta(a)).toHaveCount(0);
  await expect(nombre).toHaveValue("Pierna");
  for (const veces of [2, 3]) {
    await atras(a, veces);
    await expect(nombre).toHaveValue("Pierna");
  }
  await ningunaSinTocar(a);
  if (await pregunta(a).isVisible()) await boton(a, "Seguir aquí").click();

  //    Con la flecha y con la barra, igual; «Seguir aquí» la deja como estaba y «Salir» sale.
  await boton(a, "← Rutinas").click();
  await boton(a, "Seguir aquí").click();
  await expect(nombre).toHaveValue("Pierna");
  await boton(a, "Ejercicios").click();
  await expect(pregunta(a)).toBeVisible();
  await a.keyboard.press("Escape");
  await expect(nombre).toHaveValue("Pierna");
  await atras(a);
  await boton(a, "Salir").click();
  await expect(boton(a, "Nueva rutina")).toBeVisible();

  //    Al guardar no pregunta, y vuelve a la lista de la que salió: detrás, solo el inicio.
  await boton(a, "Nueva rutina").click();
  await nombre.fill("Pierna");
  await boton(a, "Guardar").click();
  await expect(a.getByText("Pierna", { exact: true })).toBeVisible();
  await expect(pregunta(a)).toHaveCount(0);
  await atras(a);
  await enLaBase(a);

  // 2. El entreno en curso se minimiza, sin preguntar. Dentro, elegir ejercicios y la nota sí preguntan.
  await abrirEntrenar(a);
  await boton(a, "Empezar entreno vacío").click();
  await atras(a);
  const pastilla = a.getByRole("button", { name: /^Volver al entreno/ });
  await expect(pastilla).toBeVisible();
  await pastilla.click();
  await boton(a, "Añadir ejercicio").click();
  if (await boton(a, "Buscar").isVisible()) await boton(a, "Buscar").click();
  await a.getByPlaceholder("Buscar ejercicio…").fill(PRESS);
  await a.getByRole("button", { name: new RegExp(`^${PRESS}`) }).first().click();
  await atras(a);
  await expect(pregunta(a)).toBeVisible();
  await boton(a, "Seguir aquí").click();
  await boton(a, "Añadir (1)").click();

  const notaDeHoy = async () => {
    await a.getByRole("button", { name: "Opciones del ejercicio" }).click();
    await boton(a, "Nota de hoy").click();
  };
  await notaDeHoy();
  const nota = a.getByRole("dialog").getByRole("textbox").last();
  await atras(a); // sin escribir nada, se cierra
  await expect(pregunta(a)).toHaveCount(0);
  await notaDeHoy();
  await nota.fill("Hombro raro");
  await atras(a);
  await boton(a, "Seguir aquí").click();
  await expect(nota).toHaveValue("Hombro raro");
  await boton(a, "Guardar").click();

  //    Terminarlo tampoco pregunta: queda el detalle, y detrás el historial.
  await a.getByLabel("kg · 1").fill("60");
  await a.getByLabel("reps · 1").fill("8");
  await a.getByRole("button", { name: "Marcar serie como hecha" }).first().click();
  await boton(a, "Terminar").first().click();
  await boton(a, "Guardar entreno").click();
  await expect(boton(a, "← Historial")).toBeVisible({ timeout: LLEGA_EN });
  await expect(pregunta(a)).toHaveCount(0);
  await atras(a);
  await enLaPestana(a, "Historial");

  // 3. «Cambié algo» se rellena con botones: también cuenta. Abierto desde la hoja de una comida ya hecha, «atrás» vuelve a ella, y otro la cierra.
  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await estoyEnLaSemana(a, "Semana 1");
  await marcarHecha(a, "Comida");
  await abrirComida(a, "Comida");
  await cambieAlgo(a).click();
  await a.getByRole("checkbox", { checked: true }).first().click();
  await a.getByRole("checkbox", { checked: true }).first().click();
  await atras(a);
  await boton(a, "Seguir aquí").click();
  await expect(a.getByRole("checkbox", { checked: false })).toHaveCount(2);
  await atras(a);
  await boton(a, "Salir").click();
  await expect(hojaDeComida(a)).toBeVisible();
  //    Mientras se busca por qué cambiar algo, «atrás» vuelve a la lista.
  await cambieAlgo(a).click();
  await a.getByRole("button", { name: /^Cambiar: / }).first().click();
  await expect(a.getByLabel("Buscar en tu catálogo")).toBeVisible();
  await atras(a);
  await expect(a.getByLabel("Buscar en tu catálogo")).toHaveCount(0);
  await expect(a.getByText("¿Qué comiste de verdad?")).toBeVisible();
  await atras(a);
  await expect(hojaDeComida(a)).toBeVisible();
  await atras(a);
  await expect(hojaDeComida(a)).toHaveCount(0);
  await expect(filaComida(a, "Comida")).toBeVisible();
  //    Desde la tarjeta se abre directamente, y «atrás» vuelve al menú: no se ha pasado por la hoja.
  await boton(a, "Deshacer").click();
  await cambieAlgo(a).click();
  await expect(a.getByText("¿Qué comiste de verdad?")).toBeVisible();
  await atras(a);
  await expect(a.getByText("¿Qué comiste de verdad?")).toHaveCount(0);
  await expect(hojaDeComida(a)).toHaveCount(0);
  await expect(filaComida(a, "Comida")).toBeVisible();
  await ningunaSinTocar(a);
  await aparatos.comprobarAlFinal();
});

test("Lo que termina con otra cosa a medias en pantalla no se la lleva", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const a = await abrir(aparatos);
  await entrar(a, cuenta);
  await hacerAlta(a);

  // Borrar un entreno espera a la red. Si mientras tanto se ha ido a escribir una rutina, al terminar no se mueve de ahí.
  await empezarConUnaSerie(a);
  await guardarEntreno(a);
  await expect(boton(a, "Corregir")).toBeVisible({ timeout: LLEGA_EN });
  let soltar;
  const suelta = new Promise((listo) => { soltar = listo; });
  let retenidas = 0;
  await a.route(/documents:commit/, async (ruta) => { retenidas += 1; await suelta; await ruta.continue(); });
  await boton(a, "Borrar entreno").click();
  await boton(a, "Borrar").click();
  await expect.poll(() => retenidas).toBeGreaterThan(0);
  const nombre = await rutinaAMedias(a);
  soltar();
  await a.waitForTimeout(3000); // si fuera a moverse, ya lo habría hecho
  await expect(nombre).toHaveValue("Pierna");
  await expect(pregunta(a)).toHaveCount(0);
  await nombre.blur(); // la barra se esconde mientras se escribe
  await boton(a, "Historial").click();
  await boton(a, "Salir").click();
  await enLaPestana(a, "Historial");
  await expect(a.getByText("Ningún entreno este mes.")).toBeVisible();

  // Terminar el entreno en curso con la rutina debajo: el entreno queda guardado, y antes de abrir su detalle se pregunta.
  await empezarConUnaSerie(a);
  await boton(a, "Minimizar").click();
  await rutinaAMedias(a);
  await nombre.blur();
  const pastilla = a.getByRole("button", { name: /^Volver al entreno/ });
  await pastilla.click();
  await guardarEntreno(a);
  await expect(pregunta(a)).toBeVisible();
  await boton(a, "Seguir aquí").click();
  await expect(nombre).toHaveValue("Pierna");
  await expect(pastilla).toHaveCount(0);
  await boton(a, "Guardar").click();
  await expect(a.getByText("Pierna", { exact: true })).toBeVisible();
  await boton(a, "Historial").click();
  await expect(a.getByText("1 entreno este mes")).toBeVisible();
  await aparatos.comprobarAlFinal();
});

test("Sin nada cambiado no se pregunta, aunque el formulario esté abierto", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  await darPremium(cuenta.uid); // el registro de peso es de premium
  const a = await abrir(aparatos);
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. Corregir un entreno pasado: abierto, o cambiado y dejado como estaba, se sale sin más. Con un peso cambiado, pregunta.
  await empezarConUnaSerie(a);
  await guardarEntreno(a);
  const corregir = boton(a, "Corregir");
  await expect(corregir).toBeVisible({ timeout: LLEGA_EN });
  await corregir.click();
  await a.getByLabel("kg · 1").fill("65");
  await atras(a);
  await expect(pregunta(a)).toBeVisible();
  await boton(a, "Seguir aquí").click();
  await a.getByLabel("kg · 1").fill("60");
  await atras(a);
  await enLaPestana(a, "Historial");
  await expect(pregunta(a)).toHaveCount(0);

  // 2. Pausar el ciclo de peso: el motivo es opcional, y con el hueco vacío no hay nada que perder.
  await irA(a, "Peso");
  await expect(a.getByLabel("Peso de hoy")).toBeVisible({ timeout: LLEGA_EN });
  if (await boton(a, "Vale").isVisible()) await boton(a, "Vale").click(); // «Hoy toca pesarte», que solo sale algunos días
  await a.getByLabel("Peso de hoy").fill("75");
  await boton(a, "Guardar").click();
  const pausar = boton(a, "⏸ Pausar ciclo");
  const motivo = a.getByPlaceholder("Motivo (opcional)");
  await pausar.click();
  await motivo.fill("Viaje");
  await atras(a);
  await expect(pregunta(a)).toBeVisible();
  await boton(a, "Seguir aquí").click();
  await motivo.fill("");
  await atras(a);
  await enLaBase(a);
  await expect(pregunta(a)).toHaveCount(0);
  await ningunaSinTocar(a);
  await aparatos.comprobarAlFinal();
});

test("Atrás en el alta: vuelve al paso anterior, sin perder lo escrito", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const a = await abrir(aparatos);
  await entrar(a, cuenta);
  await a.getByPlaceholder("Ej: 1995").fill("1990");
  await a.getByRole("checkbox", { name: /acepto los términos de uso/ }).check();
  await a.getByRole("checkbox", { name: /datos de salud/ }).check();
  await boton(a, "Continuar").click();
  await campo(a, /^altura/i).fill("171");
  await a.getByPlaceholder("kg").fill("75");
  for (let paso = 2; paso <= 4; paso++) {
    await boton(a, "Siguiente").click();
    await expect(a.getByText(`Paso ${paso} de 5`)).toBeVisible();
  }
  await atras(a, 2);
  await expect(a.getByText("Paso 2 de 5")).toBeVisible();
  await atras(a);
  await expect(a.getByText("Paso 1 de 5")).toBeVisible();
  await expect(campo(a, /^altura/i)).toHaveValue("171");
  await ningunaSinTocar(a);
  await aparatos.comprobarAlFinal();
});

test("Al volver, cada pantalla está como se dejó; y lo que se estaba abriendo no aparece después", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  // Con las animaciones puestas: la vitrocerámica tarda en encenderse antes de abrir «¿Qué cocino?».
  const a = await abrir(aparatos, { reducedMotion: "no-preference", viewport: { width: 390, height: 740 } });
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. La búsqueda y la altura de Ejercicios.
  await irA(a, "Ejercicios");
  const buscador = a.getByPlaceholder("Buscar ejercicio…");
  await buscador.fill("press");
  await buscador.blur();
  const ultimo = a.getByRole("button", { name: /^Press/ }).last();
  await ultimo.scrollIntoViewIfNeeded();
  const altura = await a.evaluate(() => window.scrollY);
  expect(altura).toBeGreaterThan(200);
  await ultimo.click();
  await expect(boton(a, "← Ejercicios")).toBeVisible();
  const alEntrar = await a.evaluate(() => window.scrollY);
  expect(alEntrar).toBe(0);
  await atras(a);
  await expect(buscador).toHaveValue("press");
  expect(Math.abs((await a.evaluate(() => window.scrollY)) - altura)).toBeLessThan(50);
  //    Desde la barra se abre limpia.
  await boton(a, "Rutinas").click();
  await boton(a, "Ejercicios").click();
  await expect(buscador).toHaveValue("");

  // 2. Se toca la vitrocerámica y se vuelve antes de que se abra.
  await irA(a, "¿Qué tengo?");
  await a.getByRole("button", { name: /Ver qué puedo cocinar$/ }).click();
  await atras(a);
  await a.waitForTimeout(800);
  await enLaBase(a);
  //    Y sin volver, sí se abre, con su flecha a la despensa.
  await irA(a, "¿Qué tengo?");
  await a.getByRole("button", { name: /Ver qué puedo cocinar$/ }).click();
  await boton(a, "← ¿Qué tengo?").click();
  await expect(a.getByRole("button", { name: /Ver qué puedo cocinar$/ })).toBeVisible();
  await ningunaSinTocar(a);
  await aparatos.comprobarAlFinal();
});
