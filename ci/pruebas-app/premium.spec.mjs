// Lo premium con dos aparatos, que a mano nunca se pudo probar en localhost porque la cuenta de pruebas no tiene premium
// (punto 15b-3b del plan; documentacion/pruebas-automaticas.md, «Las pruebas de la app»). Aquí cada prueba da premium a
// su cuenta nueva en el emulador (`darPremium`, como lo deja el webhook de Stripe), y la app lo recibe en vivo:
// - S2b, prueba 2: las pesadas de dos aparatos (también una corregida sin conexión) y la pausa del ciclo;
// - S2b, prueba 9, con el paso 3 de la 11 de los grupos: «¿Qué cocino?» → «Guardar como plato cerrado» en una cuenta sin
//   grupo de cerrados (el plato lo crea) y otra vez con él (va al mismo), con una respuesta fija en vez de Gemini (el
//   emulador de funciones no arranca aquí y la IA cuesta dinero y no contesta siempre lo mismo);
// - S1b, prueba 5 (la que nunca se hizo): las estrellas de los informes, de un aparato al otro y sin conexión.

import {
  test, expect, cuentaEnDosAparatos, darPremium, irA, salirSinGuardar, boton, botonIcono, indicadorGuardado, leerClave, hoyEnEspana,
  noCruzarMedianoche, DATOS, LLEGA_EN, AVISO_DESCARTADA, ERRORES_SIN_CONEXION, PROYECTO,
} from "./ayudas-app.mjs";

const SE_GUARDARA = "Se guardará al volver la conexión";

test("S2b, prueba 2 (premium): las pesadas desde dos aparatos, una sin conexión, y la pausa del ciclo", async ({ aparatos }) => {
  // La pesada es «la de hoy» del aparato: no puede cruzar la medianoche entre apuntarla y buscarla en el emulador.
  await noCruzarMedianoche();
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  await darPremium(cuenta.uid);
  for (const pagina of [a, b]) await irA(pagina, "Registro de peso");
  const pesoDeHoy = (pagina) => pagina.getByLabel(/peso de hoy/i);

  // Una cuenta nueva se pesa 3 veces por semana, los lunes, miércoles y viernes (DIAS_SUGERIDOS_PESO, logica/peso.js), y
  // esos días «Registro de peso» se abre con el aviso «Hoy toca pesarte» encima de toda la pantalla: tapa «Guardar». Se
  // cierra con «Vale» en los dos, como haría una persona; los demás días no sale. Los dos aparatos lo abren antes de que
  // ninguno lo cierre: cerrarlo es un cambio de la cuenta (`recordatorioDescartadoFecha`), y un aparato que abriera la
  // pantalla después ya no lo enseñaría. Por eso se espera la pantalla en los dos antes de cerrar nada: la de B se monta
  // cuando le llega el premium, y no puede ser después del «Vale» de A (revisión de 15b-3b, ronda 2, S3). Sin todo
  // esto, la prueba se quedaba parada 5 minutos tres días de cada siete (revisión de 15b-3b, I1: todo se había
  // ejecutado un martes).
  const diaDePesarse = [1, 3, 5].includes(new Date(`${hoyEnEspana()}T12:00:00Z`).getUTCDay());
  for (const pagina of [a, b]) await expect(pesoDeHoy(pagina)).toBeVisible({ timeout: LLEGA_EN });
  for (const pagina of [a, b]) {
    const aviso = pagina.getByText("Hoy toca pesarte", { exact: true });
    if (diaDePesarse) {
      await expect(aviso).toBeVisible();
      await boton(pagina, "Vale").click();
    }
    await expect(aviso).toHaveCount(0);
  }
  const pesadasDeHoy = async () =>
    ((await leerClave(cuenta.uid, DATOS))?.pesoTracking?.entradas || []).filter((e) => e.fecha === hoyEnEspana()).map((e) => e.peso);
  const apuntar = async (pagina, kg) => {
    await pesoDeHoy(pagina).fill(String(kg));
    await boton(pagina, "Guardar").click();
  };
  // «Ciclo en curso — N de ~M pesadas registradas…»: el número de pesadas que cuenta la app.
  const enCurso = (pagina) => pagina.getByText(/^Ciclo en curso — \d+ de ~\d+ pesadas registradas/);

  // 1. A apunta el peso de hoy: B, sin recargar, pasa a «Corregir el peso de hoy» y cuenta esa pesada. En el emulador, una
  //    sola pesada de hoy, con ese peso.
  await apuntar(a, 74);
  await expect(b.getByLabel("Corregir el peso de hoy")).toBeVisible({ timeout: LLEGA_EN });
  await expect(enCurso(b)).toHaveText(/^Ciclo en curso — 1 de/, { timeout: LLEGA_EN });
  await expect.poll(pesadasDeHoy, { timeout: LLEGA_EN }).toEqual([74]);

  // 2. A, sin conexión, la corrige a 70: «Se guardará al volver la conexión». Después B, con conexión, a 71.
  await A.conConexion(false);
  await apuntar(a, 70);
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await b.waitForTimeout(1500); // que lo de B sea claramente posterior (gana el apuntado más tarde, no el que llega después)
  await apuntar(b, 71);
  await expect.poll(pesadasDeHoy, { timeout: LLEGA_EN }).toEqual([71]);

  // 3. A recupera la conexión y su corrección sale, pero queda 71, la apuntada más tarde, sin ningún aviso, y sigue siendo
  //    una sola pesada (en los dos aparatos). A mano no se veía el número con el ciclo abierto: se miraba en el CSV.
  await A.conConexion(true);
  await expect(indicadorGuardado(a)).toHaveText("Guardado", { timeout: LLEGA_EN });
  await a.waitForTimeout(3000);
  expect(await pesadasDeHoy()).toEqual([71]);
  await expect(a.getByText(AVISO_DESCARTADA)).toHaveCount(0);
  for (const pagina of [a, b]) await expect(enCurso(pagina)).toHaveText(/^Ciclo en curso — 1 de/);

  // 4. A pausa el ciclo con un motivo: B lo ve pausado sin recargar. B lo reanuda, y A deja de estar en pausa. (Cerrar un
  //    ciclo pide semanas y dos pesadas: lo cubre validacion/.)
  await boton(a, "⏸ Pausar ciclo").click();
  await a.getByPlaceholder("Motivo (opcional)").fill("prueba");
  await boton(a, "Pausar ciclo").click();
  await expect(b.getByText(/^⏸ Ciclo pausado desde el .*prueba/)).toBeVisible({ timeout: LLEGA_EN });
  await boton(b, "▶ Reanudar").click();
  await expect(boton(a, "⏸ Pausar ciclo")).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(/^⏸ Ciclo pausado/)).toHaveCount(0);
  await expect.poll(async () => {
    const pausas = (await leerClave(cuenta.uid, DATOS))?.pesoTracking?.pausas || [];
    return pausas.map((p) => ({ motivo: p.motivo, cerrada: !!p.fin }));
  }, { timeout: LLEGA_EN }).toEqual([{ motivo: "prueba", cerrada: true }]);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

// La respuesta fija de «¿Qué cocino?»: una receta con tres ingredientes del catálogo (con sus ids, sacados de lo que la
// app manda, como haría la función) y uno que no lo es. Tiene la forma que devuelve `limpiarRecetas` en
// functions/suggestRecipes.js.
function recetaFija(catalogo) {
  const id = (nombre) => {
    const alimento = catalogo.find((f) => f.name === nombre);
    if (!alimento) throw new Error(`La app no ha mandado «${nombre}» en el catálogo`);
    return alimento.id;
  };
  return [{
    nombre: "Huevos con arroz y tomate",
    porque: "Una receta fija de la prueba.",
    ingredientes: [
      { nombre: "Huevo", cantidad: "2 huevos", gramos: 120, id: id("Huevo entero (crudo)"), comprar: false },
      { nombre: "Arroz", cantidad: "un puñado", gramos: 80, id: id("Arroz basmati (crudo, Hacendado)"), comprar: false },
      { nombre: "Tomate", cantidad: "uno", gramos: 100, id: id("Tomate (crudo)"), comprar: false },
      { nombre: "Sal", cantidad: "al gusto", gramos: null, id: null, comprar: false },
    ],
    pasos: ["Cocer el arroz.", "Freír los huevos.", "Servir con el tomate."],
  }];
}

// Las funciones de la app van al emulador de funciones (127.0.0.1:5001, firebase.json), que aquí no está en marcha: la
// llamada a `suggestRecipes` se contesta desde la prueba. Una función «callable» es un POST con `{ data }` que responde
// `{ result }`; el navegador pregunta antes si puede (CORS, un OPTIONS), y se le dice que sí.
async function contestarQueCocino(pagina) {
  const pedidos = [];
  await pagina.route(`http://127.0.0.1:5001/${PROYECTO}/*/suggestRecipes`, async (ruta) => {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    if (ruta.request().method() === "OPTIONS") return ruta.fulfill({ status: 204, headers: cors });
    const { data } = ruta.request().postDataJSON();
    pedidos.push(data);
    return ruta.fulfill({
      status: 200,
      headers: { ...cors, "Content-Type": "application/json" },
      body: JSON.stringify({ result: { recetas: recetaFija(data.catalogo) } }),
    });
  });
  return pedidos;
}

test("S2b, prueba 9 (premium): «¿Qué cocino?» → «Guardar como plato cerrado», sin grupo de cerrados y con él", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  await darPremium(cuenta.uid);
  const pedidos = await contestarQueCocino(a);

  // 1. «¿Qué cocino?» con algo escrito: sale la receta fija. La app ha mandado el texto y su catálogo.
  await irA(a, "¿Qué cocino?");
  await a.getByPlaceholder("Ej: arroz en la despensa, huevos").fill("huevos y arroz");
  await boton(a, "¿Qué puedo cocinar?").click();
  await expect(a.getByRole("heading", { name: "Huevos con arroz y tomate" })).toBeVisible({ timeout: LLEGA_EN });
  expect(pedidos).toHaveLength(1);
  expect(pedidos[0].otrosIngredientes).toBe("huevos y arroz");

  // 2. «Guardar como plato cerrado» abre el editor con el nombre y las tres filas del catálogo (la sal no lo es). Cambiar
  //    los gramos de una fila cambia solo esa, y la papelera de otra quita solo esa (antes de arreglarlo, cambiaban y se
  //    iban todas a la vez).
  await boton(a, "Guardar como plato cerrado").click();
  await expect(a.getByPlaceholder("Ej: Salmón")).toHaveValue("Huevos con arroz y tomate");
  const gramos = a.getByPlaceholder("g", { exact: true });
  await expect(gramos).toHaveCount(3);
  await gramos.nth(0).fill("150");
  await expect(gramos.nth(1)).toHaveValue("80");
  await expect(gramos.nth(2)).toHaveValue("100");
  await botonIcono(gramos.nth(1).locator("xpath=.."), "trash2").click();
  await expect(gramos).toHaveCount(2);
  await expect(gramos.nth(0)).toHaveValue("150");
  await expect(gramos.nth(1)).toHaveValue("100");

  // 3. Guardar: la cuenta no tenía grupo de platos cerrados, y este plato lo crea (antes, el botón no hacía nada). El plato
  //    sale en Platos cerrados de A y de B sin recargar, y en el emulador con sus dos filas.
  await boton(a, "Guardar").click();
  await expect(a.getByPlaceholder("Ej: Salmón")).toBeHidden();
  for (const pagina of [a, b]) {
    await irA(pagina, "Comidas especiales");
    if (pagina === a) await salirSinGuardar(a); // las recetas siguen en pantalla, y pedirlas otra vez gasta cuota
    await boton(pagina, "Platos cerrados").click();
    await expect(pagina.getByText("Huevos con arroz y tomate", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
    await expect(pagina.getByText("Grupo · 1× cada 2 semanas", { exact: true })).toBeVisible();
  }
  await expect.poll(async () => {
    const datos = (await leerClave(cuenta.uid, DATOS)) || {};
    const plato = (datos.ingredients || []).find((i) => i.name === "Huevos con arroz y tomate");
    return plato && { grupo: plato.blockId, gramos: (plato.composicion || []).map((c) => c.gramos) };
  }, { timeout: LLEGA_EN }).toEqual({ grupo: "b_cerrados", gramos: [150, 100] });

  // 4. El paso 3 de la prueba 11 de los grupos: con el grupo ya creado, otro plato desde «¿Qué cocino?» va a ese mismo
  //    grupo («nunca dos grupos de cerrados»). En A y en B, una sola tarjeta con los dos platos; en el emulador, un solo
  //    grupo de cerrados y los dos platos en él. (Sin esto, crear otro grupo cada vez pasaba en verde: revisión de 15b-3b,
  //    M1.)
  await irA(a, "¿Qué cocino?");
  await a.getByPlaceholder("Ej: arroz en la despensa, huevos").fill("huevos y arroz otra vez");
  await boton(a, "¿Qué puedo cocinar?").click();
  await expect.poll(() => pedidos.length, { timeout: LLEGA_EN }).toBe(2);
  await boton(a, "Guardar como plato cerrado").click();
  await a.getByPlaceholder("Ej: Salmón").fill("Segundo plato cerrado");
  await boton(a, "Guardar").click();
  await expect(a.getByPlaceholder("Ej: Salmón")).toBeHidden();
  for (const pagina of [a, b]) {
    await irA(pagina, "Comidas especiales");
    if (pagina === a) await salirSinGuardar(a); // las recetas siguen en pantalla, y pedirlas otra vez gasta cuota
    await boton(pagina, "Platos cerrados").click();
    // Con dos grupos, cada plato saldría dos veces (una por tarjeta): primero se espera a que llegue, y después se cuenta.
    await expect(pagina.getByText("Segundo plato cerrado", { exact: true }).first()).toBeVisible({ timeout: LLEGA_EN });
    await expect(pagina.getByText("Grupo · 1× cada 2 semanas", { exact: true }), "un solo grupo de platos cerrados").toHaveCount(1);
    for (const plato of ["Huevos con arroz y tomate", "Segundo plato cerrado"]) {
      await expect(pagina.getByText(plato, { exact: true }), `«${plato}», una vez`).toHaveCount(1);
    }
  }
  await expect.poll(async () => {
    const datos = (await leerClave(cuenta.uid, DATOS)) || {};
    const cerrados = (datos.blocks || []).filter((g) => g.category === "cerrado").map((g) => g.id);
    const platos = (datos.ingredients || []).filter((i) => i.category === "cerrado").map((i) => [i.name, i.blockId]).sort();
    return { cerrados, platos };
  }, { timeout: LLEGA_EN }).toEqual({
    cerrados: ["b_cerrados"],
    platos: [["Huevos con arroz y tomate", "b_cerrados"], ["Segundo plato cerrado", "b_cerrados"]],
  });

  await aparatos.comprobarAlFinal();
});

test("S1b, prueba 5 (premium): las estrellas de los informes, de un aparato al otro y sin conexión", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  await darPremium(cuenta.uid);
  for (const pagina of [a, b]) await irA(pagina, "Informes");

  // La estrella de un informe: el botón «Añadir a favoritos» / «Quitar de favoritos» de su tarjeta (la caja más pequeña
  // con su pregunta y una estrella; la lista «Tus favoritos» de arriba repite la pregunta, pero sin estrella).
  const estrella = (pagina, pregunta) =>
    pagina.locator("div")
      .filter({ has: pagina.getByText(pregunta, { exact: true }) })
      .filter({ has: pagina.getByRole("button", { name: /^(Añadir a|Quitar de) favoritos$/ }) })
      .last()
      .getByRole("button", { name: /^(Añadir a|Quitar de) favoritos$/ });
  const PROTEINA = "¿Llegas a la proteína los días que entrenas?";
  const FINDE = "¿Los fines de semana mueven la báscula?";
  const SEMANAS = "¿Las semanas de más volumen bajan más el peso?";
  const favoritosEnElEmulador = async () => {
    const guardado = await leerClave(cuenta.uid, "rueda-de-platos:informes-favoritos-v1");
    return (guardado?.lista || []).length;
  };

  // 1. A marca un informe: B lo ve marcado sin recargar, y arriba, en «Tus favoritos».
  await estrella(a, PROTEINA).click();
  await expect(estrella(a, PROTEINA)).toHaveAttribute("aria-pressed", "true");
  await expect(estrella(b, PROTEINA)).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
  await expect(b.getByText(PROTEINA, { exact: true })).toHaveCount(2);
  await expect.poll(favoritosEnElEmulador, { timeout: LLEGA_EN }).toBe(1);

  // 2. B lo quita: A deja de tenerlo.
  await estrella(b, PROTEINA).click();
  await expect(estrella(a, PROTEINA)).toHaveAttribute("aria-pressed", "false", { timeout: LLEGA_EN });
  await expect(a.getByText(PROTEINA, { exact: true })).toHaveCount(1);
  await expect.poll(favoritosEnElEmulador, { timeout: LLEGA_EN }).toBe(0);

  // 3. A, sin conexión, marca uno; B, con conexión, otro. Al volver la conexión, los dos tienen los dos (una estrella no
  //    pisa a la otra).
  await A.conConexion(false);
  await estrella(a, FINDE).click();
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await estrella(b, SEMANAS).click();
  await expect.poll(favoritosEnElEmulador, { timeout: LLEGA_EN }).toBe(1);
  await A.conConexion(true);
  for (const pagina of [a, b]) {
    await expect(estrella(pagina, FINDE)).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
    await expect(estrella(pagina, SEMANAS)).toHaveAttribute("aria-pressed", "true", { timeout: LLEGA_EN });
  }
  await expect.poll(favoritosEnElEmulador, { timeout: LLEGA_EN }).toBe(2);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});
