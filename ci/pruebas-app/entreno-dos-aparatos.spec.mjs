// El entreno (FitDraft) con dos aparatos y sin conexión: la prueba de Pablo de S3 (R4, el entreno en el motor), pasada a
// código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). A mano se hacía en
// localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - un entreno en uno, visto avanzar en el otro con la sesión abierta en los dos, con un descanso corto que acaba sin que
//   ninguno escriba nada; terminarlo sin conexión y verlo llegar; cerrar sesión con ese entreno aún sin enviar;
// - terminarlo en uno mientras el otro lo tiene abierto y lo sigue tocando sin conexión: no vuelve a estar en curso (D3);
// - la misma rutina cambiada en los dos a la vez (campos distintos: se quedan los dos); importar en uno mientras el otro
//   termina un entreno (no se pierde ninguno);
// - corregir y borrar un entreno pasado desde aparatos distintos, y «Descargar mis datos» con el entreno.
// Además de lo que se ve, cada una mira lo guardado en el emulador (los meses del entreno, el borrador y el catálogo).
// No está aquí, y por qué:
// - dos entrenos distintos en curso a la vez, uno en cada aparato (D1 del diseño de S3): se queda el último tocado y el
//   otro se pierde entero, por decisión. Lo fija validacion/ con la nube falsa y dos aparatos, con la hora de cada cambio
//   puesta a mano; aquí sería el mismo caso con relojes de verdad, y lo único que vigilaría es esa pérdida;
// - el cambio de mes con la app abierta (terminar el día 1 un entreno empezado el mes anterior): pide que el reloj pase la
//   medianoche del último día del mes; las pruebas, al revés, esperan a que pase (noCruzarMedianoche). Lo cubre
//   validacion/, con el mes que el aparato no tenía cargado.

import {
  test, expect, cuentaEnDosAparatos, irA, boton, indicadorGuardado, leerClave, hoyEnEspana, noCruzarMedianoche,
  descargarMisDatos, archivoDelZip, LLEGA_EN, ERRORES_SIN_CONEXION,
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
  await expect(pagina.getByText("Terminar entreno", { exact: true })).toBeVisible();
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
  await irA(a, "Ajustes");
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
  await a.getByPlaceholder("Ej.: Torso").fill("Torso");
  await b.getByPlaceholder("Ej.: Fuerza, Verano…").fill("Fuerza");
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
