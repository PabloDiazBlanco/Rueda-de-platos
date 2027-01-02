// El entreno (FitDraft) con dos aparatos y sin conexión: la prueba de Pablo de S3 (R4, el entreno en el motor), pasada a
// código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). A mano se hacía en
// localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - un entreno en uno, visto avanzar en el otro con la sesión abierta en los dos, con un descanso corto que acaba sin que
//   ninguno escriba nada; terminarlo sin conexión y verlo llegar; cerrar sesión con ese entreno aún sin enviar;
// - terminarlo en uno mientras el otro lo tiene abierto y lo sigue tocando sin conexión: no vuelve a estar en curso (D3);
// - la misma rutina cambiada en los dos a la vez (campos distintos: se quedan los dos); importar en uno mientras el otro
//   termina un entreno (no se pierde ninguno);
// - corregir y borrar un entreno pasado desde aparatos distintos, y «Descargar mis datos» con el entreno;
// - lo planificado (diseño 19, §4; subtarea C3): un entreno de una rutina empezado en España y acabado en Bogotá, saltándose, añadiendo,
//   sustituyendo y volviendo a añadir cosas, y qué se guarda, qué se ve y qué sale en la descarga.
// - poner un calentamiento delante (con un solo aparato): sale vacío, y las series de siempre conservan sus kilos y repeticiones.
// Además de lo que se ve, cada una mira lo guardado en el emulador (los meses del entreno, el borrador y el catálogo).
// No está aquí, y por qué:
// - dos entrenos distintos en curso a la vez, uno en cada aparato (D1 del diseño de S3): se queda el último tocado y el
//   otro se pierde entero, por decisión. Lo fija validacion/ con la nube falsa y dos aparatos, con la hora de cada cambio
//   puesta a mano; aquí sería el mismo caso con relojes de verdad, y lo único que vigilaría es esa pérdida;
// - el cambio de mes con la app abierta (terminar el día 1 un entreno empezado el mes anterior): pide que el reloj pase la
//   medianoche del último día del mes; las pruebas, al revés, esperan a que pase (noCruzarMedianoche). Lo cubre
//   validacion/, con el mes que el aparato no tenía cargado.

import {
  test, expect, cuentaEnDosAparatos, irA, irAAjuste, boton, indicadorGuardado, leerClave, hoyEnEspana, noCruzarMedianoche,
  descargarMisDatos, archivoDelZip, leerCSV, crearCuentaVerificada, entrar, hacerAlta, enLaApp, LLEGA_EN, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const PRESS = "Press de banca con barra";
const SE_GUARDARA = "Se guardará al volver la conexión";

// Las sesiones guardadas en el emulador de un mes («AAAA-MM»), como lista (en el documento van por id).
async function sesionesDelMes(uid, mes) {
  const documento = await leerClave(uid, `rueda-de-platos:entreno-${mes}-v1`);
  const sesiones = documento?.sesiones || {};
  return Array.isArray(sesiones) ? sesiones : Object.values(sesiones);
}
const mesDeHoy = () => hoyEnEspana().slice(0, 7);
const borrador = (uid) => leerClave(uid, "rueda-de-platos:entreno-borrador-v1");

// Entrenar, en la vista de lista. Una cuenta nueva la abre en el dibujo del gimnasio (ui/entreno/gimnasio-*), donde se
// empieza tocando el dibujo; la lista tiene los botones con su texto, como los lee una persona.
async function abrirEntrenar(pagina) {
  await irA(pagina, "Entrenar");
  await boton(pagina, "Lista").click();
  await expect(boton(pagina, "Empezar entreno vacío")).toBeVisible();
}

// El botón de la pastilla del entreno en curso, abajo («Volver al entreno: …»).
const pastilla = (pagina) => pagina.getByRole("button", { name: /^Volver al entreno/ });

// Añade un ejercicio desde el selector («Añadir ejercicio»), buscándolo por su nombre. El selector se abre en el dibujo
// del gimnasio o en la lista, según la pantalla y lo último elegido: desde el dibujo, «Buscar» lleva a la lista.
async function anadirEjercicio(pagina, nombre) {
  await boton(pagina, "Añadir ejercicio").click();
  await expect(pagina.getByText("Añadir ejercicios", { exact: true })).toBeVisible();
  if (await boton(pagina, "Buscar").isVisible()) await boton(pagina, "Buscar").click();
  await pagina.getByPlaceholder("Buscar ejercicio…").fill(nombre);
  await pagina.getByRole("button", { name: new RegExp(`^${nombre}`) }).first().click();
  await boton(pagina, "Añadir (1)").click();
  // En la sesión, el selector se cierra solo. En el editor de rutinas vuelve al dibujo con el recorrido («1 ejercicio ·
  // 1 parada»), para seguir añadiendo, y se cierra con «Listo».
  const titulo = pagina.getByText("Añadir ejercicios", { exact: true });
  const listo = boton(pagina, "Listo");
  await expect.poll(async () => (await listo.isVisible()) || !(await titulo.isVisible())).toBe(true);
  if (await listo.isVisible()) await listo.click();
  await expect(titulo).toBeHidden();
}

// Una serie de la sesión abierta: sus kg y sus repeticiones (por su número), y el botón de marcarla hecha.
async function rellenarSerie(pagina, n, kg, reps) {
  await pagina.getByLabel(`kg · ${n}`).fill(String(kg));
  await pagina.getByLabel(`reps · ${n}`).fill(String(reps));
}
// Marca la siguiente serie sin hacer (una hecha pasa a llamarse «Desmarcar la serie»), o varias seguidas.
async function marcarSeries(pagina, cuantas = 1) {
  for (let i = 0; i < cuantas; i++) await pagina.getByRole("button", { name: "Marcar serie como hecha" }).first().click();
}
// La cabecera del ejercicio en la sesión: su nombre y cuántas series lleva hechas («Press de banca con barra 1/3»).
const progreso = (pagina, hechas, total) => pagina.getByRole("button", { name: new RegExp(`^${PRESS}\\s*${hechas}/${total}`) });

// Un entreno vacío con el press de banca y todas sus series de 60 × 8, sin marcar (desde Entrenar). Un ejercicio sin
// historial empieza con 3 series (con historial, con las de la vez anterior): se rellenan las que traiga, y si trajera
// menos de 2 se añaden, para que haya una que marcar antes y otra después. Devuelve cuántas son.
async function empezarEntreno(pagina) {
  await boton(pagina, "Empezar entreno vacío").click();
  await anadirEjercicio(pagina, PRESS);
  const pesos = pagina.getByLabel(/^kg · \d+$/);
  while ((await pesos.count()) < 2) await boton(pagina, "Añadir serie").click();
  const total = await pesos.count();
  for (let n = 1; n <= total; n++) await rellenarSerie(pagina, n, 60, 8);
  return total;
}

// «Terminar» (el de arriba de la sesión) → «Guardar entreno». Acaba en el detalle del entreno terminado (con «Corregir»
// cuando ya ha subido; mientras no, dice que podrá corregirse cuando suba).
async function terminarEntreno(pagina) {
  await boton(pagina, "Terminar").first().click();
  await expect(pagina.getByRole("heading", { name: /, hecho$/ })).toBeVisible();
  await boton(pagina, "Guardar entreno").click();
  await expect(boton(pagina, "← Historial")).toBeVisible({ timeout: LLEGA_EN });
}

test("S3: un entreno visto avanzar en el otro aparato, terminado sin conexión, y cerrar sesión con él sin enviar", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  for (const pagina of [a, b]) await abrirEntrenar(pagina);

  // 1. A empieza un entreno, le pone al press el descanso más corto (30 s) y marca la primera serie, que lo arranca. B ve la
  //    pastilla del entreno en curso sin recargar, la abre, y ve la misma sesión, con una serie hecha.
  const total = await empezarEntreno(a);
  await a.getByRole("button", { name: /^Descanso: \d\d:\d\d\. Toca para cambiarlo$/ }).click();
  await a.getByRole("button", { name: "00:30", exact: true }).click();
  await expect(a.getByRole("button", { name: "Descanso: 00:30. Toca para cambiarlo", exact: true })).toBeVisible();
  await marcarSeries(a);
  await expect(progreso(a, 1, total)).toBeVisible();
  await expect(pastilla(b)).toBeVisible({ timeout: LLEGA_EN });
  await pastilla(b).click();
  await expect(progreso(b, 1, total)).toBeVisible({ timeout: LLEGA_EN });

  //    Con la sesión abierta en los dos, el descanso acaba, y ninguno escribe nada por eso (el final de un descanso no se
  //    guarda: documentacion/entreno.md, «Reglas de guardado»; si se guardara, el que solo mira escribiría su copia, quizá
  //    atrasada, encima de lo último del que entrena). El diseño de S3 lo pedía con «descansos cortos». En el emulador, el
  //    borrador con la serie hecha y su descanso; unos segundos después de acabar, el mismo, tal cual.
  const conDescanso = async () => {
    const guardado = await borrador(cuenta.uid);
    const hechas = (guardado?.sesion?.ejercicios || []).flatMap((e) => e.series).filter((r) => r.hecha).length;
    return hechas === 1 && guardado.sesion.descanso?.hasta ? guardado : null;
  };
  await expect.poll(conDescanso, { timeout: LLEGA_EN, message: "la serie hecha y su descanso no han llegado a la nube" }).not.toBeNull();
  const alEmpezar = await conDescanso();
  await a.waitForTimeout(Math.max(0, alEmpezar.sesion.descanso.hasta - Date.now()) + 4000);
  expect(await borrador(cuenta.uid)).toEqual(alEmpezar);
  await expect(progreso(b, 1, total)).toBeVisible();

  // 2. A marca las demás: B la ve avanzar sin tocar nada.
  await marcarSeries(a, total - 1);
  await expect(progreso(b, total, total)).toBeVisible({ timeout: LLEGA_EN });

  // 3. A, sin conexión, termina el entreno: se guardará al volver la conexión, y B todavía lo ve en curso.
  await A.conConexion(false);
  await terminarEntreno(a);
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await expect(a.getByText(/aún no ha subido a tu cuenta: podrás corregirlo en cuanto suba/)).toBeVisible();
  await expect(progreso(b, total, total)).toBeVisible();

  // 4. A intenta cerrar sesión con el entreno sin enviar: la app avisa y ofrece esperar. Al volver la conexión, el entreno
  //    sale y la sesión se cierra sola. B lo recibe: la sesión abierta se cierra sola (D2), sin pastilla, y el entreno
  //    está entre los últimos. En el emulador, una sesión en el mes de hoy, con sus series, y nada en curso.
  await irAAjuste(a, "Mi cuenta");
  await boton(a, "Cerrar sesión").click();
  await expect(a.getByText("Hay cambios sin guardar")).toBeVisible();
  await boton(a, "Esperar a que se guarden").click();
  await A.conConexion(true);
  await expect(boton(a, "Iniciar sesión")).toBeVisible({ timeout: LLEGA_EN });
  await expect(pastilla(b)).toHaveCount(0, { timeout: LLEGA_EN });
  await expect(progreso(b, total, total)).toHaveCount(0);
  await expect(b.getByRole("button", { name: /^Entreno\s*hoy/ })).toBeVisible({ timeout: LLEGA_EN });
  const sesiones = await sesionesDelMes(cuenta.uid, mesDeHoy());
  expect(sesiones.map((s) => s.ejercicios.flatMap((e) => e.series.map((r) => [r.kg, r.reps]))))
    .toEqual([Array.from({ length: total }, () => [60, 8])]);
  expect(["esfuerzo10" in sesiones[0], sesiones[0].esfuerzo]).toEqual([false, null]); // no se tocó la línea: no se guarda nada
  expect((await borrador(cuenta.uid))?.sesion ?? null).toBeNull();

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("S3: terminado en un aparato mientras el otro lo tiene abierto y lo sigue tocando sin conexión, no vuelve", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, B, b } = await cuentaEnDosAparatos(aparatos);
  for (const pagina of [a, b]) await abrirEntrenar(pagina);
  const total = await empezarEntreno(a);
  await marcarSeries(a, total);
  await pastilla(b).click();
  await expect(progreso(b, total, total)).toBeVisible({ timeout: LLEGA_EN });

  // 1. B se queda sin conexión con la sesión abierta. A la termina: llega al emulador.
  await B.conConexion(false);
  await terminarEntreno(a);
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).length, { timeout: LLEGA_EN }).toBe(1);

  // 2. B, sin conexión, la sigue tocando (le cambia el nombre). Al volver la conexión, B se entera de que ya estaba
  //    terminada: su sesión abierta se cierra sola, sin pastilla, y el entreno no vuelve a estar en curso en ninguno (un
  //    entreno cerrado es definitivo, D3). Queda una sola sesión, con el nombre de cuando A la terminó.
  await b.getByLabel("Nombre del entreno").fill("Cambiado sin red");
  await expect(indicadorGuardado(b)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await B.conConexion(true);
  await expect(pastilla(b)).toHaveCount(0, { timeout: LLEGA_EN });
  await b.waitForTimeout(3000);
  for (const pagina of [a, b]) await expect(pastilla(pagina)).toHaveCount(0);
  expect((await borrador(cuenta.uid))?.sesion ?? null).toBeNull();
  const sesiones = await sesionesDelMes(cuenta.uid, mesDeHoy());
  expect(sesiones.map((s) => s.nombre)).toEqual([""]);

  await aparatos.comprobarAlFinal({ admitidos: { B: ERRORES_SIN_CONEXION } });
});

// Un entreno de octubre de 2026 exportado de Hevy (una sesión, una serie), con el formato que lee logica/entreno-importar.js.
const CSV_HEVY = [
  "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe",
  "\"Importado\",\"Oct 14, 2026, 9:03 AM\",\"Oct 14, 2026, 10:00 AM\",\"\",\"Bench Press (Barbell)\",\"\",\"\",0,normal,70,5,,,",
].join("\n");

test("S3: la misma rutina cambiada en los dos, e importar en uno mientras el otro termina un entreno", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  for (const pagina of [a, b]) await irA(pagina, "Rutinas");

  // 1. A crea una rutina con el press de banca: B la ve sin recargar.
  await boton(a, "Nueva rutina").click();
  await a.getByPlaceholder("Ej.: Torso").fill("Rutina A");
  await anadirEjercicio(a, PRESS);
  await boton(a, "Guardar").click();
  const rutina = (pagina, nombre) => pagina.getByRole("button", { name: new RegExp(`^${nombre}`) });
  await expect(rutina(b, "Rutina A")).toBeVisible({ timeout: LLEGA_EN });

  // 2. Las dos abren su editor a la vez: A le cambia el nombre y B le pone carpeta. Guardan las dos: se quedan los dos
  //    cambios (cada uno toca solo su campo), en los dos aparatos y en el emulador.
  await rutina(a, "Rutina A").click();
  await rutina(b, "Rutina A").click();
  for (const pagina of [a, b]) await boton(pagina, "Opciones de la rutina").click();
  await a.getByPlaceholder("Ej.: Torso").fill("Torso");
  await b.getByPlaceholder("Ej.: Fuerza, Verano…").fill("Fuerza");
  for (const pagina of [a, b]) await boton(pagina, "Listo").click();
  await boton(a, "Guardar").click();
  await boton(b, "Guardar").click();
  for (const pagina of [a, b]) {
    await expect(rutina(pagina, "Torso")).toBeVisible({ timeout: LLEGA_EN });
    await expect(pagina.getByText("Fuerza", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  }
  await expect.poll(async () => {
    const catalogo = await leerClave(cuenta.uid, "rueda-de-platos:entreno-catalogo-v1");
    return Object.values(catalogo?.rutinas || {}).map((r) => ({ nombre: r.nombre, carpeta: r.carpeta }));
  }, { timeout: LLEGA_EN }).toEqual([{ nombre: "Torso", carpeta: "Fuerza" }]);

  // 3. B termina un entreno de hoy y, sin esperar, A importa un entreno de octubre (Hevy). No se pierde ninguno: los dos
  //    están en los dos aparatos y cada uno en su mes en el emulador.
  await abrirEntrenar(b);
  await marcarSeries(b, await empezarEntreno(b));
  await terminarEntreno(b);
  await abrirEntrenar(a);
  await boton(a, "Ajustes de entreno").click();
  const elegir = a.waitForEvent("filechooser");
  await boton(a, "Importar entrenos de otra app").click();
  await (await elegir).setFiles({ name: "hevy.csv", mimeType: "text/csv", buffer: Buffer.from(CSV_HEVY, "utf8") });
  await expect(a.getByText("1 entreno nuevo, con 1 series.")).toBeVisible({ timeout: LLEGA_EN });
  await boton(a, "Importar 1 entreno").click();
  await expect(a.getByText("Hecho: 1 entreno importado.")).toBeVisible({ timeout: LLEGA_EN });
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, "2026-10")).map((s) => s.nombre), { timeout: LLEGA_EN })
    .toEqual(["Importado"]);
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).length, { timeout: LLEGA_EN }).toBe(1);
  // El historial va por meses, con el de hoy abierto: el de B en este mes, y el importado, con las flechas, en octubre.
  for (const pagina of [a, b]) {
    await irA(pagina, "Historial");
    await expect(pagina.getByRole("button", { name: /^Entreno\s*hoy/ })).toBeVisible({ timeout: LLEGA_EN });
    const mes = pagina.getByRole("heading", { level: 2 });
    for (let i = 0; i < 24 && (await mes.textContent()) !== "Octubre de 2026"; i++) await boton(pagina, "Mes anterior").click();
    await expect(mes).toHaveText("Octubre de 2026");
    await expect(pagina.getByRole("button", { name: /^Importado/ })).toBeVisible({ timeout: LLEGA_EN });
  }

  await aparatos.comprobarAlFinal();
});

test("S3: corregir y borrar un entreno pasado desde aparatos distintos, y «Descargar mis datos» con el entreno", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  await abrirEntrenar(a);
  const total = await empezarEntreno(a);
  await a.getByLabel("Nombre del entreno").fill("Para corregir");
  await marcarSeries(a, total);
  await terminarEntreno(a);
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).length, { timeout: LLEGA_EN }).toBe(1);

  // 1. «Descargar mis datos» en B lleva el entreno recién terminado en A (ya en el servidor).
  const zip = await descargarMisDatos(b);
  const exportado = JSON.parse(archivoDelZip(zip, "datos.json").toString("utf8"));
  expect(exportado.entreno.sesiones.map((s) => s.nombre)).toEqual(["Para corregir"]);

  // 2. A corrige el peso de la primera serie (60 → 65): B, con el detalle abierto, lo ve sin recargar.
  await irA(b, "Historial");
  await b.getByRole("button", { name: /^Para corregir/ }).click();
  await expect(b.getByText("60 kg × 8", { exact: true }).first()).toBeVisible({ timeout: LLEGA_EN });
  await expect(boton(a, "Corregir")).toBeVisible({ timeout: LLEGA_EN });
  await boton(a, "Corregir").click();
  await a.getByLabel("kg · 1").fill("65");
  await boton(a, "Guardar cambios").click();
  await expect(b.getByText("65 kg × 8", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy()))[0]?.ejercicios[0].series.map((s) => s.kg), { timeout: LLEGA_EN })
    .toEqual([65, ...Array(total - 1).fill(60)]);

  // 3. B lo borra: desaparece del historial de A y del emulador.
  await boton(b, "Borrar entreno").click();
  await boton(b, "Borrar").click();
  await irA(a, "Historial");
  await expect(a.getByRole("button", { name: /^Para corregir/ })).toHaveCount(0, { timeout: LLEGA_EN });
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).length, { timeout: LLEGA_EN }).toBe(0);

  await aparatos.comprobarAlFinal();
});

// La tarjeta de un ejercicio, en la sesión abierta y en el detalle de un entreno pasado.
const tarjeta = (pagina, nombre) => pagina.locator("section").filter({ has: pagina.getByRole("button", { name: new RegExp(`^${nombre}`) }) });
// En la sesión, las tarjetas se pliegan y se abren solas según lo que queda por hacer: antes de tocar una, se abre (y se comprueba que
// sigue abierta, por si el cambio de la serie anterior aún se estaba pintando).
const cabeceraDe = (pagina, nombre) => tarjeta(pagina, nombre).getByRole("button", { name: new RegExp(`^${nombre}`) });
const casilla = (suya, campo, n) => suya.getByLabel(new RegExp(`^${campo}.* · ${n}$`)); // «kg · 1», o «kg ×2 · 1» con mancuernas
async function abrirTarjeta(pagina, nombre) {
  await expect(async () => {
    if ((await cabeceraDe(pagina, nombre).getAttribute("aria-expanded")) === "false") await cabeceraDe(pagina, nombre).click();
    await expect(casilla(tarjeta(pagina, nombre), "kg", 1)).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: LLEGA_EN });
}
// Rellena las series `series` (por su número) de un ejercicio de la sesión sin ninguna hecha, con los mismos kg y repeticiones, y las
// marca. Tras cada una espera a que la cabecera la cuente («1/3»).
async function hacerSeries(pagina, nombre, series, kg, reps) {
  const suya = tarjeta(pagina, nombre);
  for (const [i, n] of series.entries()) {
    await abrirTarjeta(pagina, nombre);
    await casilla(suya, "kg", n).fill(String(kg));
    await casilla(suya, "reps", n).fill(String(reps));
    await suya.getByRole("button", { name: /^(Marcar serie como hecha|Desmarcar la serie)$/ }).nth(n - 1).click();
    await expect(cabeceraDe(pagina, nombre)).toContainText(`${i + 1}/`);
  }
}
async function opcionDeEjercicio(pagina, nombre, opcion) {
  await tarjeta(pagina, nombre).getByRole("button", { name: "Opciones del ejercicio" }).click();
  await pagina.getByRole("button", { name: new RegExp(`^${opcion}`) }).click();
}
// Lo que dice el plan de cada ejercicio, sin los ids: [ejercicioId, sus series].
const planSinIds = (sesion) => sesion.plan.ejercicios.map((ej) => [ej.ejercicioId, ej.series.map(({ id, ...serie }) => serie)]);

test("C3: lo planificado frente a lo hecho, con un entreno empezado en España y acabado en Bogotá", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const JALON = "Jalón al pecho \\(polea\\)";
  const REMO = "Remo con barra";
  const CURL = "Curl con mancuernas";
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A")).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const b = await (await aparatos.abrir("B", { timezoneId: "America/Bogota" })).pestana();
  await entrar(b, cuenta);
  await enLaApp(b);

  // 1. A crea la rutina: press 60×10, jalón 50×10 y curl 14×10, con 3 series cada uno (9 en total).
  await irA(a, "Rutinas");
  await boton(a, "Nueva rutina").click();
  await a.getByPlaceholder("Ej.: Torso").fill("Torso");
  for (const nombre of [PRESS, "Jalón al pecho", CURL]) await anadirEjercicio(a, nombre);
  // Entran plegados: se abren los tres.
  for (const nombre of [PRESS, JALON, CURL]) await a.getByRole("button", { name: new RegExp(`^${nombre}`), expanded: false }).click();
  const kilos = a.getByLabel(/^kg( ×2)? · [123]$/);
  await expect(kilos).toHaveCount(9);
  for (let i = 0; i < 9; i++) {
    await kilos.nth(i).fill(String([60, 50, 14][Math.floor(i / 3)]));
    await a.getByLabel(/^repeticiones · [123]$/).nth(i).fill("10");
  }
  await boton(a, "Guardar").click();

  // 2. Primer entreno, entero en A: solo el press, con 62,5×8. Es la primera vez: la app no deja nada escrito (`propuesto: {}`), y no
  //    se confunde con haber escrito lo de la rutina. En el detalle, 3 de 9 y los otros dos, sin hacer.
  await boton(a, "Empezar").click();
  await hacerSeries(a, PRESS, [1, 2, 3], 62.5, 8);
  await terminarEntreno(a);
  await expect(a.getByText("3 de 9", { exact: true })).toBeVisible();
  await expect(tarjeta(a, PRESS).getByText("3 de 3", { exact: true })).toBeVisible();
  await expect(a.getByText("Previsto y sin hacer")).toBeVisible();
  await expect(a.getByText("0 de 3", { exact: true })).toHaveCount(2);
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).length, { timeout: LLEGA_EN }).toBe(1);
  const tres = (serie) => [serie, serie, serie];
  const previsto = (kg, propuesto) => tres({ tipo: "normal", kg, reps: 10, propuesto });
  const [primera] = await sesionesDelMes(cuenta.uid, mesDeHoy());
  expect(primera.zona).toBe("Europe/Madrid");
  expect([primera.plan.nombre, primera.plan.precargado]).toEqual(["Torso", true]);
  expect(planSinIds(primera)).toEqual([["ex_press_banca_barra", previsto(60, {})], ["ex_jalon_pecho", previsto(50, {})], ["ex_curl_mancuernas", previsto(14, {})]]);

  // 3. Segundo entreno: lo empieza A (el press, ya con lo de la última vez) y lo sigue y lo termina B, en Bogotá. Se salta la 2.ª del
  //    press y añade una 4.ª; cambia el jalón por el remo solo hoy y hace dos; quita el curl, lo vuelve a añadir y lo hace entero.
  await irA(a, "Rutinas");
  await boton(a, "Empezar").click();
  await abrirTarjeta(a, PRESS);
  await expect(tarjeta(a, PRESS).getByLabel("kg · 1")).toHaveValue("62,5");
  await expect.poll(async () => (await borrador(cuenta.uid))?.sesion?.plan?.ejercicios.length, { timeout: LLEGA_EN }).toBe(3);
  const { sesion: alEmpezar } = await borrador(cuenta.uid);
  await pastilla(b).click({ timeout: LLEGA_EN });
  await opcionDeEjercicio(b, CURL, "Quitar ejercicio");
  await expect(tarjeta(b, CURL)).toHaveCount(0);
  await opcionDeEjercicio(b, JALON, "Sustituir solo hoy");
  await boton(b, "Buscar").or(b.getByPlaceholder("Buscar ejercicio…")).first().click();
  await b.getByPlaceholder("Buscar ejercicio…").fill(REMO);
  await b.getByRole("button", { name: new RegExp(`^${REMO}`) }).first().click();
  await expect(tarjeta(b, REMO)).toBeVisible();
  await anadirEjercicio(b, CURL);
  await abrirTarjeta(b, PRESS);
  await tarjeta(b, PRESS).getByRole("button", { name: "Añadir serie" }).click();
  await hacerSeries(b, PRESS, [1, 3, 4], 65, 7);
  await hacerSeries(b, REMO, [1, 2], 40, 12);
  await hacerSeries(b, CURL, [1, 2, 3], 12, 12);
  await terminarEntreno(b);

  // 4. En el emulador, el plan es el de cuando se empezó, y la zona, la de donde se empezó. Del press quedan la 1.ª y la 3.ª del plan
  //    y una que no estaba.
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).length, { timeout: LLEGA_EN }).toBe(2);
  const segunda = (await sesionesDelMes(cuenta.uid, mesDeHoy())).find((s) => s.id === alEmpezar.id);
  expect(segunda.plan).toEqual(alEmpezar.plan);
  expect(segunda.zona).toBe("Europe/Madrid");
  expect(planSinIds(segunda)[0]).toEqual(["ex_press_banca_barra", previsto(60, { kg: 62.5, reps: 8 })]);
  const delPlan = segunda.plan.ejercicios[0].series.map((serie) => serie.id);
  expect(segunda.ejercicios[0].series.map((serie) => delPlan.indexOf(serie.id))).toEqual([0, 2, -1]);

  // 5. En los dos aparatos, el detalle dice lo mismo: 2 + 2 + 3 de 9, y una añadida. Nada sin hacer: el curl no sale dos veces.
  await irA(a, "Historial");
  await a.getByRole("button", { name: /^Torso/ }).filter({ hasText: "8" }).first().click();
  for (const pagina of [a, b]) {
    await expect(pagina.getByText("7 de 9 · +1 añadida", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
    await expect(tarjeta(pagina, PRESS).getByText("2 de 3 · +1 añadida", { exact: true })).toBeVisible();
    await expect(tarjeta(pagina, REMO).getByText("En lugar de Jalón al pecho (polea) · 2 de 3", { exact: true })).toBeVisible();
    await expect(tarjeta(pagina, CURL).getByText("3 de 3", { exact: true })).toBeVisible();
    await expect(pagina.getByText("Previsto y sin hacer")).toHaveCount(0);
  }

  // 6. A corrige: quita la primera serie del press. Son 6 de 9, también en B, y el plan sigue igual en el emulador.
  await expect(boton(a, "Corregir")).toBeVisible({ timeout: LLEGA_EN });
  await boton(a, "Corregir").click();
  await tarjeta(a, PRESS).getByRole("button", { name: "Quitar serie" }).first().click();
  await boton(a, "Guardar cambios").click();
  for (const pagina of [a, b]) await expect(pagina.getByText("6 de 9 · +1 añadida", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  const corregida = (await sesionesDelMes(cuenta.uid, mesDeHoy())).find((s) => s.id === alEmpezar.id);
  expect(corregida.plan).toEqual(alEmpezar.plan);
  expect(corregida.zona).toBe("Europe/Madrid");

  // 7. La descarga, hecha en Bogotá: las horas, las de España (donde se empezaron); 9 series previstas de cada entreno, con las hechas;
  //    y en `series`, la añadida.
  const zip = await descargarMisDatos(b);
  const tabla = (nombre) => leerCSV(archivoDelZip(zip, nombre));
  const enMadrid = (iso) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 16);
  expect(tabla("entrenos.csv").map((f) => [f.inicio_local, f.zona, f.con_plan]))
    .toEqual([primera, segunda].map((s) => [enMadrid(s.inicio), "Europe/Madrid", "1"]));
  const previstas = tabla("series-previstas.csv");
  expect(previstas.map((f) => f.hecha).join("")).toBe("111000000" + "001110111");
  expect(previstas.slice(9).map((f) => f.unida_por).join(",")).toBe(",,id,id,id,,orden,orden,orden");
  expect([previstas[0].kg, previstas[0].kg_escrito, previstas[11].kg, previstas[11].kg_escrito, previstas[11].kg_hecho]).toEqual(["60", "", "60", "62.5", "65"]);
  expect(tabla("series.csv").map((f) => f.prevista).join("")).toBe("111" + "10" + "11" + "111");

  await aparatos.comprobarAlFinal();
});

// La hora que se escribe al terminar es la del aparato donde se escribe: con la zona de donde se empezó, saldría otra. Y sustituir un
// ejercicio y volver al que había no deja nada que contar. A empieza en España; B, en Bogotá, lo termina poniendo las 08:15 del mismo día.
test("C3: un entreno terminado en Bogotá escribiendo la hora a mano, y un ejercicio que se sustituye y vuelve", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A")).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  const b = await (await aparatos.abrir("B", { timezoneId: "America/Bogota" })).pestana();
  await entrar(b, cuenta);
  await enLaApp(b);
  await abrirEntrenar(a);
  await empezarEntreno(a);
  for (const [de, por] of [[PRESS, "Remo con barra"], ["Remo con barra", PRESS]]) {
    await opcionDeEjercicio(a, de, "Sustituir solo hoy");
    await boton(a, "Buscar").or(a.getByPlaceholder("Buscar ejercicio…")).first().click();
    await a.getByPlaceholder("Buscar ejercicio…").fill(por);
    await a.getByRole("button", { name: new RegExp(`^${por}`) }).first().click();
    await expect(tarjeta(a, por)).toBeVisible();
  }
  await marcarSeries(a, 2);
  await expect.poll(async () => (await borrador(cuenta.uid))?.sesion?.ejercicios?.[0]?.series.filter((s) => s.hecha).length, { timeout: LLEGA_EN }).toBe(2);
  expect((await borrador(cuenta.uid)).sesion.zona).toBe("Europe/Madrid");

  await pastilla(b).click({ timeout: LLEGA_EN });
  await boton(b, "Terminar").first().click();
  await b.getByRole("button", { name: /^Añadir más/ }).click(); // la fecha, el nombre, la nota y el gimnasio
  const fecha = b.locator("input[type=datetime-local]");
  const escrita = `${(await fecha.inputValue()).slice(0, 10)}T08:15`;
  await fecha.fill(escrita);
  // El esfuerzo, del 1 al 10 de cuarto en cuarto: se contesta, se deja otra vez sin contestar y se contesta.
  const esfuerzo = b.getByRole("slider", { name: "¿Cómo de duro fue?" });
  await esfuerzo.fill("4");
  await boton(b, "Dejar sin contestar").press("Enter");
  await expect(boton(b, "Dejar sin contestar")).toHaveCount(0);
  await expect(esfuerzo).toHaveAttribute("aria-valuetext", "Sin contestar");
  await expect(esfuerzo).toBeFocused(); // el botón desaparece: el foco no se pierde
  await esfuerzo.fill("7.25");
  await boton(b, "Guardar entreno").click();
  await expect(boton(b, "← Historial")).toBeVisible({ timeout: LLEGA_EN });
  await expect(b.getByText("Esfuerzo 7,25/10", { exact: true })).toBeVisible();
  await expect(tarjeta(b, PRESS)).toBeVisible();
  await expect(b.getByText(/En lugar de/)).toHaveCount(0);

  const mes = escrita.slice(0, 7);
  await expect.poll(async () => (await sesionesDelMes(cuenta.uid, mes)).length, { timeout: LLEGA_EN }).toBe(1);
  const [guardada] = await sesionesDelMes(cuenta.uid, mes);
  expect([guardada.zona, guardada.inicio, guardada.ejercicios[0].sustituyeA, guardada.plan]).toEqual(["America/Bogota", `${escrita.slice(0, 10)}T13:15:00.000Z`, null, null]);
  // En su campo; el de antes (del 1 al 5) queda sin contestar.
  expect([guardada.esfuerzo10, guardada.esfuerzo]).toEqual([7.25, null]);
  const [fila] = leerCSV(archivoDelZip(await descargarMisDatos(a), "entrenos.csv"));
  expect([fila.inicio_local, fila.zona, fila.con_plan]).toEqual([escrita.replace("T", " "), "America/Bogota", "0"]);
  expect([fila.esfuerzo_sobre_10, fila.esfuerzo]).toEqual(["7.25", ""]);

  await aparatos.comprobarAlFinal();
});

test("Poner un calentamiento delante: sale vacío y las series de siempre conservan lo suyo", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const a = await (await aparatos.abrir("A")).pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. Un primer entreno, para que el siguiente salga con sus números escritos: 41×10, 41×8 y 41×8.
  await abrirEntrenar(a);
  await boton(a, "Empezar entreno vacío").click();
  await anadirEjercicio(a, PRESS);
  for (const [i, reps] of [10, 8, 8].entries()) await rellenarSerie(a, i + 1, 41, reps);
  await marcarSeries(a, 3);
  await terminarEntreno(a);

  // 2. En el segundo, «Añadir serie» y la primera, a calentamiento: el calentamiento vacío y las tres de siempre detrás.
  await abrirEntrenar(a);
  await boton(a, "Empezar entreno vacío").click();
  await anadirEjercicio(a, PRESS);
  const valores = (campo) => a.getByLabel(new RegExp(`^${campo} · `)).evaluateAll((casillas) => casillas.map((c) => c.value));
  await expect.poll(() => valores("reps")).toEqual(["10", "8", "8"]);
  await boton(a, "Añadir serie").click();
  await expect.poll(() => valores("reps")).toEqual(["10", "8", "8", "8"]);
  await a.getByRole("button", { name: /^Tipo de la serie 1/ }).click();
  await a.getByRole("button", { name: /Calentamiento/ }).click();
  await expect.poll(() => valores("reps")).toEqual(["", "10", "8", "8"]);
  expect(await valores("kg")).toEqual(["", "41", "41", "41"]);

  // 3. Hecho todo, en el historial quedan las cuatro, sin nada de lo que la app usa mientras se entrena.
  await a.getByLabel(/^kg · /).first().fill("20");
  await a.getByLabel(/^reps · /).first().fill("12");
  await marcarSeries(a, 4);
  await terminarEntreno(a);
  const ultima = async () => (await sesionesDelMes(cuenta.uid, mesDeHoy())).sort((x, y) => x.inicio.localeCompare(y.inicio))[1]?.ejercicios[0].series;
  await expect.poll(async () => (await ultima())?.map((s) => [s.tipo, s.kg, s.reps]), { timeout: LLEGA_EN })
    .toEqual([["calentamiento", 20, 12], ["normal", 41, 10], ["normal", 41, 8], ["normal", 41, 8]]);
  expect((await ultima()).flatMap((s) => ["puesta", "apartada", "delante"].filter((marca) => marca in s))).toEqual([]);
});
