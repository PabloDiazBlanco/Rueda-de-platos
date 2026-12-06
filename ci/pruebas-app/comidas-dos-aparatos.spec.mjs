// Las comidas marcadas con dos aparatos y sin conexión: las pruebas 2 y 3 de la guía de S5 (R4, las comidas por meses),
// pasadas a código (punto 15b-3a del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). Son las que
// Pablo hacía a mano en localhost:8420 con una ventana normal (A) y una InPrivate (B) con la misma cuenta:
// - prueba 2: marcar en A y verlo en B sin recargar; desmarcar en B y que se quite en A;
// - prueba 3: marcar en A sin conexión («Se guardará al volver la conexión»), que B no la vea, cerrar la pestaña de A,
//   abrir otra con conexión y que la marca salga sola y llegue a B.
// Además de lo que se ve, cada una mira el documento del mes en el emulador (`comidas-AAAA-MM-v1`), que a mano se miraba
// en la consola de Firebase, y la segunda descarga «Descargar mis datos» y busca la marca en el CSV.

import {
  test, expect, crearCuentaVerificada, entrar, hacerAlta, irA, boton, filaComida, botonMarcar, cerrarVentana, indicadorGuardado,
  leerClave, hoyEnEspana, claveMesComidas, descargarMisDatos, archivoDelZip, leerCSV, noCruzarMedianoche, APP, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

// Lo que tarda como mucho en llegar un cambio de un aparato al otro. A mano, «en unos segundos»: el motor envía ~1 s
// después del cambio y la escucha del otro aparato lo recibe al momento; el margen es para una máquina lenta.
const LLEGA_EN = 20 * 1000;

const SIN_MARCAR = "Marcar como completada hoy";
const MARCADA = "Completada hoy";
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

  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await entrar(b, cuenta);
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
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });

  // 2. B no la ve (ni la nube la tiene): unos segundos después, sigue sin marcar.
  await b.waitForTimeout(5000);
  await expect(botonMarcar(b)).toHaveText(SIN_MARCAR);
  expect(await marcaEnElEmulador(cuenta.uid, "Comida")).toBeUndefined();

  // 3. Se cierra la pestaña de A sin haber vuelto la conexión. A mano, el modo sin conexión de F12 se va con la pestaña;
  //    aquí es del aparato, así que se devuelve después de cerrarla, antes de abrir la otra.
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
