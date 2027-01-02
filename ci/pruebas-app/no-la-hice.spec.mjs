// «No la hice» en el detalle de una comida, con dos aparatos y sin conexión (cambios de forma, C2;
// documentacion/pruebas-automaticas.md, «Las pruebas de la app»). El camino entero, como lo usa una persona: lo que se toca, lo que
// se guarda en el documento del mes, lo que ve el otro aparato sin recargar, la despensa y lo que sale en «Descargar mis datos»:
// - la comida de hoy, «Hecha» en A, pasa a «No comí» en B: la despensa recupera lo descontado y los dos enseñan 0 kcal;
// - la cena de ayer, «Comí otra cosa» en A sin conexión: B no la ve hasta que vuelve, y como el menú se ha generado hoy, no se dice
//   de qué comida era (no se sabe cuál tocaba ayer);
// - tocar otra vez la respuesta la quita, y las demás comidas (las de mañana) no tienen el enlace, ni «Hecha» ni «Cambié algo»; la de ayer, solo el enlace.
// Los totales del día y del mes, las macros planificadas y los casos raros, con las cuentas hechas a mano, están en validacion/
// (no-la-hice-pruebas.js): con un menú al azar aquí no se pueden fijar.
import {
  test, expect, cuentaEnDosAparatos, irA, boton, filaComida, botonMarcar, cerrarVentana, indicadorGuardado, noCruzarMedianoche,
  estoyEnLaSemana, masDias, nombreDelDia, leerClave, hoyEnEspana, claveMesComidas, descargarMisDatos, archivoDelZip, leerCSV, LLEGA_EN, ERRORES_SIN_CONEXION, DATOS,
} from "./ayudas-app.mjs";

const DESPENSA = "rueda-de-platos:despensa-v1";
const ARROZ = "Arroz basmati (crudo, Hacendado)"; // el único carbohidrato de la cuenta (hacerAlta): la comida siempre lo lleva

async function marcaEnElEmulador(uid, fecha, tipo) {
  const mes = await leerClave(uid, claveMesComidas(fecha));
  return mes?.comidasCompletadas?.[fecha]?.[tipo] ?? null;
}
const recuadro = (pagina) => pagina.getByRole("group", { name: /\((hoy|ayer)\)/ });
// El detalle de una comida que no es de hoy ni de ayer: se ve, sin ninguna de las tres formas de marcarla.
async function seMiraPeroNoSeMarca(pagina) {
  await expect(pagina.getByText("Total de la comida")).toBeVisible();
  await expect(botonMarcar(pagina)).toHaveCount(0);
  for (const nombre of ["Cambié algo", "No la hice"]) await expect(boton(pagina, nombre)).toHaveCount(0);
}
// El día en el selector del menú: «Lunes», o «Lunes (hoy)» si es el de hoy.
const verDia = (pagina, dia) => pagina.getByRole("button", { name: new RegExp(`^${dia}( \\(hoy\\))?$`) }).click();

test("«No la hice»: hoy y ayer, en dos aparatos, con la despensa y la descarga", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  const ayer = masDias(hoy, -1);

  await irA(a, "Menú completo");
  await boton(a, "Generar menú (2 semanas)").click();
  await expect(filaComida(a, "Comida")).toBeVisible();
  // Va por la semana 1, sea el día que sea: en sábado y domingo, el menú nuevo empieza el lunes que viene.
  await estoyEnLaSemana(a, "Semana 1");
  await boton(a, "Confirmar menú").click();
  await expect(boton(a, "Quitar confirmación")).toBeVisible();
  await irA(b, "Menú completo");
  await expect(b.getByText(/^Menú confirmado/)).toBeVisible({ timeout: LLEGA_EN });

  // 0. A compra el arroz de la lista, para que haya algo que descontar: sin nada en casa, «Hecha» no descuenta y no se vería si
  //    «No la hice» lo devuelve.
  await boton(a, "🛒 Lista de la compra").click();
  await a.getByRole("checkbox", { name: ARROZ }).click();
  await boton(a, "← Menú completo").click();
  const arroz = async () => {
    const id = (await leerClave(cuenta.uid, DATOS)).foods.find((f) => f.name === ARROZ).id;
    return ((await leerClave(cuenta.uid, DESPENSA))?.items || []).find((i) => i.foodId === id)?.gramos ?? 0;
  };
  await expect.poll(arroz, { timeout: LLEGA_EN }).toBeGreaterThan(0);
  const comprado = await arroz();

  // 1. A marca «Hecha» la comida de hoy; se guarda con la semana, el día y lo planificado, que es lo comido (nadie ha tocado nada).
  await filaComida(a, "Comida").click();
  await botonMarcar(a).click();
  await expect.poll(async () => (await marcaEnElEmulador(cuenta.uid, hoy, "Comida"))?.hecha, { timeout: LLEGA_EN }).toBe(true);
  const hecha = await marcaEnElEmulador(cuenta.uid, hoy, "Comida");
  expect(hecha.planificado).toEqual(hecha.macros);
  expect(hecha.planificado.kcal).toBeGreaterThan(0);
  expect([hecha.semana, hecha.dia, hecha.fechaMenu]).toEqual([1, nombreDelDia(hoy), hoy]);
  expect(await arroz()).toBeLessThan(comprado);

  // 2. En B ya sale hecha. «No la hice» avisa de que se cambia; «No comí» la sustituye, y A lo ve sin recargar.
  await filaComida(b, "Comida").click();
  await expect(botonMarcar(b)).toHaveText("Completada hoy", { timeout: LLEGA_EN });
  await boton(b, "No la hice").click();
  await expect(recuadro(b)).toContainText(`Comida del ${nombreDelDia(hoy).toLowerCase()} (hoy) · Semana 1`);
  await expect(recuadro(b)).toContainText("Ese día está marcada como hecha");
  await boton(b, "No comí").click();
  await expect(botonMarcar(b)).toHaveText("Marcar como completada hoy");
  await expect(boton(b, "No comí")).toHaveAttribute("aria-pressed", "true");
  await expect(boton(a, "No comí")).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
  await expect(botonMarcar(a)).toHaveText("Marcar como completada hoy");
  await expect.poll(() => marcaEnElEmulador(cuenta.uid, hoy, "Comida"), { timeout: LLEGA_EN }).toEqual({
    hecha: false, slotId: hecha.slotId, semana: 1, dia: hecha.dia, fechaMenu: hoy, macros: { kcal: 0, prot: 0, fat: 0, carb: 0 }, planificado: hecha.planificado,
  });
  // La despensa: vuelve todo el arroz, y el consumo de esa comida se queda, con su hueco (ya no hace falta comprar para ella) y
  // sin nada descontado.
  expect(await arroz()).toBeCloseTo(comprado, 5);
  const consumo = (await leerClave(cuenta.uid, DESPENSA)).consumos[hoy].Comida;
  expect([consumo.slotId, consumo.items]).toEqual([hecha.slotId, []]);
  // En la lista del día, en los dos: «no comí» y 0 kcal.
  for (const p of [a, b]) {
    await cerrarVentana(p);
    await expect(p.getByText("no comí", { exact: true })).toBeVisible();
    await expect(p.getByText("0 kcal", { exact: true })).toBeVisible();
  }

  // 3. La cena de ayer, en A y sin conexión: «Comí otra cosa». B no la ve hasta que A vuelve.
  await A.conConexion(false);
  await verDia(a, nombreDelDia(ayer));
  await filaComida(a, "Cena").click();
  await boton(a, "No la hice").click();
  await expect(botonMarcar(a)).toHaveCount(0);
  await expect(boton(a, "Cambié algo")).toHaveCount(0);
  await expect(recuadro(a)).toContainText(`Cena del ${nombreDelDia(ayer).toLowerCase()} (ayer)`);
  // El menú se ha generado hoy: ayer aún no se seguía, y lo dice. En lunes, además, ayer no es un día de este menú.
  await expect(recuadro(a)).not.toContainText("Semana");
  await expect(recuadro(a)).toContainText(nombreDelDia(hoy) === "Lunes" ? "Ese día no es de este menú" : "Este menú se puso ayer u hoy");
  await boton(a, "Comí otra cosa").click();
  await expect(boton(a, "Comí otra cosa")).toHaveAttribute("aria-pressed", "true");
  await expect(indicadorGuardado(a)).toHaveText("Se guardará al volver la conexión", { timeout: LLEGA_EN });
  await verDia(b, nombreDelDia(ayer));
  await filaComida(b, "Cena").click();
  await expect(boton(b, "No la hice")).toBeVisible();
  expect(await marcaEnElEmulador(cuenta.uid, ayer, "Cena")).toBeNull();
  await A.conConexion(true);
  await expect(boton(b, "Comí otra cosa")).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
  expect(await marcaEnElEmulador(cuenta.uid, ayer, "Cena")).toEqual({ hecha: false, otra: true, slotId: null, semana: null, dia: null, planificado: null });
  await cerrarVentana(a);
  await cerrarVentana(b);

  // 4. La descarga lleva las dos, con su respuesta; de la de ayer, vacío lo que no se sabe.
  const zip = await descargarMisDatos(b);
  const filas = leerCSV(archivoDelZip(zip, "comidas-hechas.csv"));
  const fila = (fecha, comida) => {
    const f = filas.find((x) => x.fecha === fecha && x.comida === comida);
    return [f.hecha, f.kcal, f.respuesta, f.semana_menu, f.dia_menu, f.kcal_prevista];
  };
  expect(fila(hoy, "Comida")).toEqual(["0", "0", "no_comi", "1", hecha.dia, String(hecha.planificado.kcal)]);
  expect(fila(ayer, "Cena")).toEqual(["0", "", "otra_cosa", "", "", ""]);

  // 5. Tocar la respuesta otra vez la quita, en los dos. En una comida de mañana no sale el enlace.
  await irA(b, "Menú completo");
  await filaComida(b, "Comida").click();
  await boton(b, "No comí").click();
  await expect(boton(b, "No la hice")).toBeVisible();
  await expect.poll(() => marcaEnElEmulador(cuenta.uid, hoy, "Comida"), { timeout: LLEGA_EN }).toBeNull();
  await cerrarVentana(b);
  await verDia(a, nombreDelDia(hoy));
  await expect(a.getByText("no comí", { exact: true })).toHaveCount(0, { timeout: LLEGA_EN });
  // Ni en la cena de hoy de la otra semana: con la fecha del menú, hoy es un solo día de los catorce.
  await verDia(b, nombreDelDia(hoy));
  await boton(b, "Semana 2").click();
  await filaComida(b, "Cena").click();
  await seMiraPeroNoSeMarca(b);
  await cerrarVentana(b);
  await boton(b, "Semana 1").click();
  await filaComida(b, "Cena").click();
  await expect(boton(b, "No la hice")).toBeVisible();
  await cerrarVentana(b);
  await verDia(b, nombreDelDia(masDias(hoy, 1)));
  await filaComida(b, "Cena").click();
  await seMiraPeroNoSeMarca(b);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});
