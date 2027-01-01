// Las comidas marcadas con dos aparatos y sin conexión: las pruebas 2, 3 y 4 de la guía de S5 (R4, las comidas por meses;
// las dos primeras, punto 15b-3a del plan, y la 4, 15b-3b) y el paso 4 de la prueba 4 de S2b, pasados a código
// (documentacion/pruebas-automaticas.md, «Las pruebas de la app»). Son los que Pablo hacía a mano en localhost:8420 con una
// ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - S5, prueba 2: marcar en A y verlo en B sin recargar; desmarcar en B y que se quite en A;
// - S5, prueba 3: marcar en A sin conexión («Se guardará al volver la conexión»), que B no la vea, cerrar la pestaña de
//   A, abrir otra con conexión y que la marca salga sola y llegue a B;
// - S5, prueba 4: un mes que no es ni el actual ni el anterior en Informes → Nutrición (sus cifras, leídas del servidor), otro sin
//   conexión (el aviso, nunca un 0, y las cifras solas al volver la red), y «Descargar mis datos» con los meses;
// - S2b, prueba 4, paso 4: A sin conexión marca la Cena y B la Comida del mismo día: al volver la conexión, las dos.
//   (Los pasos 1-3 de esa prueba son la 2 de S5.)
// Además de lo que se ve, cada una mira el documento del mes en el emulador (`comidas-AAAA-MM-v1`), que a mano se miraba
// en la consola de Firebase, y dos descargan «Descargar mis datos» y buscan las comidas.

import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, irA, boton, estoyEnLaSemana, filaComida, botonMarcar, cerrarVentana, indicadorGuardado,
  leerClave, escribirClave, hoyEnEspana, claveMesComidas, descargarMisDatos, archivoDelZip, leerCSV, noCruzarMedianoche, APP,
  ERRORES_SIN_CONEXION, LLEGA_EN, DATOS, enLaApp, pendientesEnLaCola,
} from "./ayudas-app.mjs";

const SIN_MARCAR = "Marcar como completada hoy";
const MARCADA = "Completada hoy";
const SE_GUARDARA = "Se guardará al volver la conexión";
// Lo que dice la app si cree que la cuenta se ha eliminado (`carga.error.textoEliminada`): el fallo que encontró la
// prueba 3 (una primera foto vieja tomada por una cuenta eliminada) salía así.
const CUENTA_ELIMINADA = /Los datos de esta cuenta ya no están en el servidor/;

// La marca de una comida de hoy en el documento de su mes del emulador: el registro (`{ hecha: true, ... }`) o undefined.
async function marcaEnElEmulador(uid, tipo) {
  const hoy = hoyEnEspana();
  const mes = await leerClave(uid, claveMesComidas(hoy));
  return mes && mes.comidasCompletadas && mes.comidasCompletadas[hoy] ? mes.comidasCompletadas[hoy][tipo] : undefined;
}

// Lo común a las dos: una cuenta nueva con el alta hecha y un menú generado en A, y B con la misma cuenta en el Menú
// completo (sin generar nada: el menú le llega de A, como desde S4). Las dos marcan una comida «de hoy» y la buscan
// después: no pueden cruzar la medianoche (noCruzarMedianoche, en ayudas-app.mjs).
async function preparar(aparatos) {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(filaComida(a, "Desayuno")).toBeVisible();
  // Solo se marca la comida de hoy, y en sábado y domingo el menú nuevo empieza el lunes que viene.
  await estoyEnLaSemana(a, "Semana 1");

  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await entrar(b, cuenta);
  await enLaApp(b);
  await irA(b, "Menú completo");
  await expect(filaComida(b, "Desayuno")).toBeVisible();
  return { cuenta, A, a, B, b };
}

test("S5, prueba 2: marcar en A se ve en B sin recargar, y desmarcar en B se quita en A", async ({ aparatos }) => {
  const { cuenta, a, b } = await preparar(aparatos);

  // B deja abierto el desayuno de hoy, sin marcar.
  await filaComida(b, "Desayuno").click();
  await expect(botonMarcar(b)).toHaveText(SIN_MARCAR);

  // 1. A lo marca: en A, al momento; en B, sin recargar, en unos segundos.
  await filaComida(a, "Desayuno").click();
  await botonMarcar(a).click();
  await expect(botonMarcar(a)).toHaveText(MARCADA);
  await expect(botonMarcar(b)).toHaveText(MARCADA, { timeout: LLEGA_EN });
  await expect.poll(async () => (await marcaEnElEmulador(cuenta.uid, "Desayuno"))?.hecha, { timeout: LLEGA_EN }).toBe(true);

  // De paso, «Descargar mis datos» en B la lleva (el CSV de comidas, con la fecha de hoy). Los sí/no de las tablas salen
  // como 1 y 0 (`siNo` de logica/exportacion.js: lo que lee bien cualquier hoja de cálculo o programa de análisis).
  await cerrarVentana(b);
  const zip = await descargarMisDatos(b);
  const filas = leerCSV(archivoDelZip(zip, "comidas-hechas.csv"));
  expect(filas.filter((f) => f.fecha === hoyEnEspana() && f.comida === "Desayuno").map((f) => f.hecha)).toEqual(["1"]);

  // 2. B la desmarca: se quita en A, sin recargar, y en el emulador.
  await irA(b, "Menú completo");
  await filaComida(b, "Desayuno").click();
  await expect(botonMarcar(b)).toHaveText(MARCADA);
  await botonMarcar(b).click();
  await expect(botonMarcar(b)).toHaveText(SIN_MARCAR);
  await expect(botonMarcar(a)).toHaveText(SIN_MARCAR, { timeout: LLEGA_EN });
  await expect.poll(() => marcaEnElEmulador(cuenta.uid, "Desayuno"), { timeout: LLEGA_EN }).toBeUndefined();

  await aparatos.comprobarAlFinal();
});

test("S5, prueba 3: marcar sin conexión, cerrar la pestaña y que la marca llegue al abrir otra", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await preparar(aparatos);

  // B deja abierta la comida de hoy, sin marcar.
  await filaComida(b, "Comida").click();
  await expect(botonMarcar(b)).toHaveText(SIN_MARCAR);

  // 1. A, sin conexión, marca la comida: en A sale marcada, y la cabecera dice que se guardará al volver la conexión.
  await A.conConexion(false);
  await filaComida(a, "Comida").click();
  await botonMarcar(a).click();
  await expect(botonMarcar(a)).toHaveText(MARCADA);
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });

  // 2. B no la ve (ni la nube la tiene): unos segundos después, sigue sin marcar.
  await b.waitForTimeout(5000);
  await expect(botonMarcar(b)).toHaveText(SIN_MARCAR);
  expect(await marcaEnElEmulador(cuenta.uid, "Comida")).toBeUndefined();

  // 3. Se cierra la pestaña de A sin haber vuelto la conexión. A mano, el modo sin conexión de F12 se va con la pestaña;
  //    aquí es del aparato, así que se devuelve después de cerrarla, antes de abrir la otra. La marca ya está en la cola
  //    del aparato (con los 5 s de arriba, siempre; se mira igualmente: pendientesEnLaCola). Es `ponerComida`, o
  //    `ponerComidaConDespensa` si la despensa tiene un menú confirmado (aquí no): se miran las dos.
  const marcaEnLaCola = (c) => /^ponerComida/.test(c.op) && c.args?.fecha === hoyEnEspana() && c.args?.tipo === "Comida";
  expect((await pendientesEnLaCola(a)).some(marcaEnLaCola), "la marca no está en la cola del aparato").toBe(true);
  await a.close();
  await A.conConexion(true);

  // 4. Una pestaña nueva en A (la misma sesión y lo que esperaba en el aparato): la marca sale sola y B la ve. Primero se
  //    mira el emulador (que a2 la ha enviado) y después B (que la ha recibido): si algún día se para, el mensaje dice
  //    qué mitad fue (revisión de 15b-3a, S2). Y ningún aparato puede creer que la cuenta se ha eliminado.
  const a2 = await A.pestana();
  await a2.goto(APP);
  await expect.poll(async () => (await marcaEnElEmulador(cuenta.uid, "Comida"))?.hecha, {
    timeout: LLEGA_EN,
    message: "a2 no ha enviado la marca: no está en el emulador",
  }).toBe(true);
  await expect(botonMarcar(b), "B no ha recibido la marca (a2 sí la ha enviado: está en el emulador)").toHaveText(MARCADA, { timeout: LLEGA_EN });
  await expect(indicadorGuardado(a2)).toHaveText("Guardado", { timeout: LLEGA_EN });
  await expect(a2.getByText(CUENTA_ELIMINADA)).toHaveCount(0);
  await expect(b.getByText(CUENTA_ELIMINADA)).toHaveCount(0);

  // La pestaña sin conexión puede tener en la consola las peticiones cortadas por no tener red; las demás, nada.
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

// Las comidas de hoy en el documento de su mes del emulador, por tipo (ordenadas).
async function marcadasHoyEnElEmulador(uid) {
  const hoy = hoyEnEspana();
  const mes = await leerClave(uid, claveMesComidas(hoy));
  return Object.keys(mes?.comidasCompletadas?.[hoy] || {}).sort();
}

test("S2b, prueba 4: la Cena marcada sin conexión en A y la Comida en B, el mismo día: se quedan las dos", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await preparar(aparatos);

  // 1. A, sin conexión, marca la Cena de hoy.
  await A.conConexion(false);
  await filaComida(a, "Cena").click();
  await botonMarcar(a).click();
  await expect(botonMarcar(a)).toHaveText(MARCADA);
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await cerrarVentana(a);

  // 2. B, con conexión, marca la Comida del mismo día. Se espera a verla en el emulador antes de devolverle la conexión a A:
  //    así la Cena de A llega a un día que ya tiene otra comida escrita por otro aparato, que es lo que se prueba (las
  //    comidas de un día van juntas en el documento de su mes desde S5; «Cómo se añade una prueba», el orden de llegada).
  await filaComida(b, "Comida").click();
  await botonMarcar(b).click();
  await expect(botonMarcar(b)).toHaveText(MARCADA);
  await expect.poll(() => marcadasHoyEnElEmulador(cuenta.uid), {
    timeout: LLEGA_EN,
    message: "la Comida de B no ha llegado a la nube",
  }).toEqual(["Comida"]);
  await cerrarVentana(b);

  // 3. Con la conexión de vuelta en A: en el emulador y en los dos aparatos, la Comida y la Cena (ninguna pisa a la otra).
  await A.conConexion(true);
  await expect.poll(() => marcadasHoyEnElEmulador(cuenta.uid), { timeout: LLEGA_EN }).toEqual(["Cena", "Comida"]);
  await expect(indicadorGuardado(a)).toHaveText("Guardado", { timeout: LLEGA_EN });
  for (const pagina of [a, b]) {
    for (const tipo of ["Comida", "Cena"]) {
      await filaComida(pagina, tipo).click();
      await expect(botonMarcar(pagina), `${tipo} en ${pagina === a ? "A" : "B"}`).toHaveText(MARCADA, { timeout: LLEGA_EN });
      await cerrarVentana(pagina);
    }
  }

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

// El mes («AAAA-MM») de hace `n` meses, contando desde el de hoy en España.
function mesDeHace(n) {
  const [anio, mes] = hoyEnEspana().split("-").map(Number);
  const total = anio * 12 + (mes - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

test("S5, prueba 4: un mes que no es el actual ni el anterior en Informes → Nutrición, también sin conexión, y la descarga", async ({ aparatos }) => {
  const { cuenta, a, B, b } = await preparar(aparatos);
  const NO_SE_HA_PODIDO_LEER = "No se han podido leer las comidas de este mes (suele ser la conexión).";
  const mesAnterior = boton(b, "Mes anterior");
  const comidasDelMes = b.getByText(/^\d+ de \d+ comidas completadas$/);

  // 0. La cuenta, como una que marca comidas desde hace dos meses: el documento de ese mes con una Comida hecha el día 15
  //    y data-v1 diciendo que hay meses desde entonces (`comidasDesde`; lo escribe el administrador, como lo habría dejado
  //    la app). Una cuenta nueva no puede tener comidas tan viejas. Y A marca hoy la Comida, con conexión.
  const viejo = mesDeHace(2);
  const diaViejo = `${viejo}-15`;
  const datos = await leerClave(cuenta.uid, DATOS);
  await escribirClave(cuenta.uid, DATOS, { ...datos, comidasDesde: viejo, comidasHasta: viejo });
  await escribirClave(cuenta.uid, claveMesComidas(diaViejo), { version: 1, mes: viejo, comidasCompletadas: { [diaViejo]: { Comida: { hecha: true } } } });
  await filaComida(a, "Comida").click();
  await botonMarcar(a).click();
  await expect(botonMarcar(a)).toHaveText(MARCADA);
  await expect.poll(() => marcadasHoyEnElEmulador(cuenta.uid), { timeout: LLEGA_EN }).toEqual(["Comida"]);

  // 1. B: Informes → Nutrición, y con la flecha, el mes de hace dos (ni el actual ni el anterior, que la app tiene
  //    siempre). Sus cifras, leídas del servidor: la Comida del día 15. Sin el aviso.
  await irA(b, "Nutrición");
  await mesAnterior.click();
  await mesAnterior.click();
  await expect(comidasDelMes).toHaveText(/^1 de /, { timeout: LLEGA_EN });
  await expect(b.getByText(NO_SE_HA_PODIDO_LEER)).toHaveCount(0);

  // 2. B, sin conexión, va a un mes de antes, que no ha abierto: el aviso, no un 0 inventado (un hueco no es un 0).
  await B.conConexion(false);
  await mesAnterior.click();
  await expect(b.getByText(NO_SE_HA_PODIDO_LEER).first()).toBeVisible({ timeout: LLEGA_EN });
  await expect(comidasDelMes).toHaveCount(0);

  // 3. Con la conexión de vuelta, las cifras salen solas, sin tocar nada: ese mes no tiene comidas.
  await B.conConexion(true);
  await expect(comidasDelMes).toHaveText(/^0 de /, { timeout: LLEGA_EN });
  await expect(b.getByText(NO_SE_HA_PODIDO_LEER)).toHaveCount(0);

  // 4. «Descargar mis datos» en B: data-v1 en la versión 2, con `comidasDesde` (el mes viejo) y `comidasHasta` (el de hoy,
  //    desde que A ha marcado), y las comidas de todos los meses juntas en `datos.comidasCompletadas`, donde siempre.
  const exportado = JSON.parse(archivoDelZip(await descargarMisDatos(b), "datos.json").toString("utf8"));
  expect(exportado.datos.version).toBe(2);
  expect(exportado.datos.comidasDesde).toBe(viejo);
  expect(exportado.datos.comidasHasta).toBe(hoyEnEspana().slice(0, 7));
  const cc = exportado.datos.comidasCompletadas;
  expect(cc[diaViejo]?.Comida?.hecha).toBe(true);
  expect(cc[hoyEnEspana()]?.Comida?.hecha).toBe(true);

  await aparatos.comprobarAlFinal({ admitidos: { B: ERRORES_SIN_CONEXION } });
});
