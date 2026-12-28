// Los datos principales (`data-v1`: el perfil, el catálogo...) con dos aparatos y sin conexión: las pruebas 1, 3, 6, 7, 8 y 10
// de la guía de S2b (R4, `data-v1` en el motor), pasadas a código (punto 15b-3b del plan; documentacion/pruebas-automaticas.md,
// «Las pruebas de la app»). Pablo las hacía a mano en localhost:8420 con una ventana normal (A) y una InPrivate (B) con
// la misma cuenta:
// - prueba 1: el perfil cambiado desde los dos, con un formulario abierto en el otro (no se pisan), y el idioma;
// - prueba 3: el catálogo: lo nuevo llega al otro sin recargar; editar algo que el otro acaba de borrar (aviso, y no
//   vuelve); dos campos distintos del mismo alimento (se quedan los dos); un alimento de serie borrado no vuelve;
// - pruebas 6 y 7: abrir sin conexión con un cambio pendiente («Reintentar», y el cambio sale al volver la red), y cerrar
//   sesión con cambios sin enviar («Esperar a que se guarden»);
// - prueba 8: «Descargar mis datos» lleva lo último y no lleva los campos técnicos del motor; sin conexión no descarga nada;
// - prueba 10: «Repetir cuestionario» en uno lleva a los dos al cuestionario (es la misma cuenta), y saltarlo, a la app.
// Además de lo que se ve, cada una mira `data-v1` en el emulador, que a mano se miraba en la consola de Firebase.
// Las demás de S2b están en otros archivos: la 2 y la 9 (premium) en premium.spec.mjs, la 4 en comidas-dos-aparatos.spec.mjs
// (sus pasos 1-3 son la prueba 2 de S5) y la 5 en menus-despensa.spec.mjs. De la 3 no se ha pasado la segunda mitad del paso 6 (un plato sin alimento que se
// llama como uno de los básicos, «Arroz», sigue sin alimento al recargar): lo decide la migración de cada foto, y
// validacion/ prueba justo ese caso («AUTO_LINK no se aplica a un documento que ya va por el motor»).

import {
  test, expect, cuentaEnDosAparatos, irA, boton, campo, filaCon, botonIcono, indicadorGuardado, enLaApp, dejarListaSinConexion, leerClave,
  descargarMisDatos, archivoDelZip, pendientesEnLaCola, DATOS, LLEGA_EN, AVISO_DESCARTADA, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const NOMBRE = "¿Cómo te llamas?";
const SE_GUARDARA = "Se guardará al volver la conexión";

// El perfil guardado en el emulador (o undefined).
const perfilEnElEmulador = async (uid) => (await leerClave(uid, DATOS))?.perfil;

// Los alimentos del catálogo en el emulador que se llaman así (`foods` de data-v1; `ingredients` son los ingredientes de
// los platos, que se enlazan a ellos: documentacion/diccionario-datos.md).
const alimentosEnElEmulador = async (uid, nombre) =>
  ((await leerClave(uid, DATOS))?.foods || []).filter((f) => f.name === nombre);

// Guarda el nombre en Perfil (la pantalla tiene que estar abierta).
async function guardarNombre(pagina, nombre) {
  await pagina.getByPlaceholder(NOMBRE).fill(nombre);
  await boton(pagina, "Guardar cambios").click();
}

test("S2b, prueba 1: el perfil desde dos aparatos, con el formulario abierto en el otro, y el idioma", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  await irA(a, "Tus datos");
  await irA(b, "Tus datos");
  await expect(a.getByPlaceholder("kg")).toHaveValue("75");

  // 1. B se pone un kilo más y guarda: «Guardado» en B, y el emulador lo tiene.
  await b.getByPlaceholder("kg").fill("76");
  await boton(b, "Guardar cambios").click();
  await expect(indicadorGuardado(b)).toHaveText("Guardado", { timeout: LLEGA_EN });
  await expect.poll(async () => (await perfilEnElEmulador(cuenta.uid))?.peso, { timeout: LLEGA_EN }).toBe(76);

  // 2. A tenía el formulario abierto desde antes: sigue enseñando 75 (un formulario abierto no se pone al día con lo que
  //    llega, a propósito). Cambia solo el nombre y guarda.
  await expect(a.getByPlaceholder("kg")).toHaveValue("75");
  await guardarNombre(a, "Ana");
  await expect.poll(async () => (await perfilEnElEmulador(cuenta.uid))?.nombre, { timeout: LLEGA_EN }).toBe("Ana");

  // 3. Lo de A no ha pisado lo de B (antes de S2, A habría devuelto el peso a 75): en el emulador y en los dos aparatos,
  //    al volver a abrir Perfil, el nombre de A y el peso de B.
  expect((await perfilEnElEmulador(cuenta.uid)).peso).toBe(76);
  for (const pagina of [a, b]) {
    await irA(pagina, "Ajustes");
    await irA(pagina, "Tus datos");
    await expect(pagina.getByPlaceholder(NOMBRE)).toHaveValue("Ana", { timeout: LLEGA_EN });
    await expect(pagina.getByPlaceholder("kg")).toHaveValue("76");
  }

  // 4. El idioma: B pasa a inglés en Ajustes, y A también, sin recargar. Después B vuelve a español, y A con él.
  await irA(b, "Ajustes");
  await b.getByRole("button", { name: /Español/ }).click();
  await b.getByRole("button", { name: /English/ }).click();
  await expect(a.getByRole("heading", { name: "Your details", exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await b.getByRole("button", { name: /English/ }).click();
  await b.getByRole("button", { name: /Español/ }).click();
  await expect(a.getByRole("heading", { name: "Tus datos", exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await expect.poll(async () => (await perfilEnElEmulador(cuenta.uid))?.idioma, { timeout: LLEGA_EN }).toBe("es");

  await aparatos.comprobarAlFinal();
});

test("S2b, prueba 3: el catálogo en dos aparatos, también editar lo que el otro acaba de borrar", async ({ aparatos }) => {
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const vegetales = (pagina) => pagina.getByRole("button", { name: /Vegetales/ });
  for (const pagina of [a, b]) {
    await irA(pagina, "Catálogo");
    await vegetales(pagina).click();
  }
  const kcal = (pagina) => campo(pagina, /^calorías \(kcal\)$/i);
  const fibra = (pagina) => campo(pagina, /^fibra \(g\)$/i);
  const prueba = /Prueba S2$/;

  // 1. A crea «Prueba S2» en Vegetales, con 100 kcal: B lo ve sin recargar.
  await boton(a, "Nuevo alimento").click();
  await a.getByPlaceholder("Ej: Pechuga de pollo (cruda)").fill("Prueba S2");
  await campo(a, /^categoría$/i).selectOption({ label: "🥗 Vegetales" });
  await kcal(a).fill("100");
  await boton(a, "Guardar").click();
  await expect(b.getByText(prueba)).toBeVisible({ timeout: LLEGA_EN });
  await expect.poll(async () => (await alimentosEnElEmulador(cuenta.uid, "Prueba S2")).length, { timeout: LLEGA_EN }).toBe(1);

  // 2. A abre su editor y cambia las kcal a 120, sin guardar todavía. B lo borra.
  await botonIcono(filaCon(a, prueba, "pencil"), "pencil").click();
  await kcal(a).fill("120");
  await botonIcono(filaCon(b, prueba, "trash2"), "trash2").click();
  await boton(b, "Eliminar alimento").click();
  await expect(b.getByText(prueba)).toHaveCount(0);
  await expect.poll(async () => (await alimentosEnElEmulador(cuenta.uid, "Prueba S2")).length, { timeout: LLEGA_EN }).toBe(0);

  // 3. A guarda: el aviso de que lo que editaba se había borrado, y «Prueba S2» no vuelve en ninguno (antes, A lo habría
  //    vuelto a crear). Se mira unos segundos después, para dar tiempo a que vuelva si fuera a volver.
  await boton(a, "Guardar").click();
  await expect(a.getByText(AVISO_DESCARTADA)).toBeVisible({ timeout: LLEGA_EN });
  await a.waitForTimeout(3000);
  await expect(a.getByText(prueba)).toHaveCount(0);
  await expect(b.getByText(prueba)).toHaveCount(0);
  expect(await alimentosEnElEmulador(cuenta.uid, "Prueba S2")).toEqual([]);

  // 4. Dos campos distintos del mismo alimento, cada uno en un aparato: A cambia la fibra del tomate y B sus kcal, con los
  //    dos editores abiertos a la vez. Se quedan los dos cambios, en los dos aparatos y en el emulador.
  const tomate = /Tomate \(crudo\)$/;
  const tarjetaTomate = (pagina) => filaCon(pagina, tomate, "pencil").locator("xpath=..");
  await botonIcono(filaCon(a, tomate, "pencil"), "pencil").click();
  await botonIcono(filaCon(b, tomate, "pencil"), "pencil").click();
  await fibra(a).fill("2.5");
  await kcal(b).fill("30");
  await boton(a, "Guardar").click();
  await boton(b, "Guardar").click();
  for (const pagina of [a, b]) {
    await expect(tarjetaTomate(pagina)).toContainText("kcal 30", { timeout: LLEGA_EN });
    await expect(tarjetaTomate(pagina)).toContainText("fibra 2.5g", { timeout: LLEGA_EN });
  }
  const [tomateGuardado] = await alimentosEnElEmulador(cuenta.uid, "Tomate (crudo)");
  expect({ kcal: tomateGuardado.kcal, fibra: tomateGuardado.fibra }).toEqual({ kcal: 30, fibra: 2.5 });

  // 5. Un alimento de serie borrado no vuelve al recargar (antes de S2 volvía): A borra el tomate y se recargan los dos.
  await botonIcono(filaCon(a, tomate, "trash2"), "trash2").click();
  await boton(a, "Eliminar alimento").click();
  await expect.poll(async () => (await alimentosEnElEmulador(cuenta.uid, "Tomate (crudo)")).length, { timeout: LLEGA_EN }).toBe(0);
  for (const pagina of [a, b]) {
    await pagina.reload();
    await enLaApp(pagina);
    await irA(pagina, "Catálogo");
    await vegetales(pagina).click();
    await expect(pagina.getByText(/Ensalada variada/)).toBeVisible();
    await expect(pagina.getByText(tomate)).toHaveCount(0);
  }

  await aparatos.comprobarAlFinal();
});

test("S2b, pruebas 6 y 7: abrir sin conexión con un cambio pendiente, y cerrar sesión con cambios sin enviar", async ({ aparatos }) => {
  const { cuenta, A, a, b } = await cuentaEnDosAparatos(aparatos);
  await dejarListaSinConexion(a);

  // Prueba 6. 1. A, sin conexión, cambia el nombre: se guardará al volver la conexión.
  await irA(a, "Tus datos");
  await A.conConexion(false);
  await guardarNombre(a, "Sin red");
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });

  // 2. A se recarga, todavía sin conexión: la app no puede leer los datos del servidor y lo dice, con «Reintentar», como
  //    siempre (D-R4-8: sin la foto del servidor no se da nada por cargado). Antes, el cambio tiene que estar ya en la cola
  //    del aparato: recargar en el mismo instante en que sale el indicador lo perdió una vez en Actions (pendientesEnLaCola).
  await expect.poll(async () => (await pendientesEnLaCola(a)).some((c) => c.op === "editarPerfil" && c.args?.cambios?.nombre === "Sin red"), {
    timeout: LLEGA_EN,
    message: "el nombre nuevo no ha llegado a la cola del aparato",
  }).toBe(true);
  await a.reload();
  await expect(a.getByText("No se han podido cargar tus datos")).toBeVisible({ timeout: LLEGA_EN });

  // 3. Con la conexión de vuelta, «Reintentar»: la app se abre con el nombre nuevo, que ha esperado en el aparato y sale
  //    ahora; llega al emulador y a B.
  await A.conConexion(true);
  await boton(a, "Reintentar").click();
  await enLaApp(a);
  await expect.poll(async () => (await perfilEnElEmulador(cuenta.uid))?.nombre, { timeout: LLEGA_EN }).toBe("Sin red");
  await irA(a, "Tus datos");
  await expect(a.getByPlaceholder(NOMBRE)).toHaveValue("Sin red");
  await irA(b, "Tus datos");
  await expect(b.getByPlaceholder(NOMBRE)).toHaveValue("Sin red", { timeout: LLEGA_EN });

  // Prueba 7. 1. A, sin conexión, cambia el nombre otra vez e intenta cerrar sesión: la app avisa de que hay cambios sin
  //    guardar y ofrece esperar.
  await A.conConexion(false);
  await guardarNombre(a, "Antes de salir");
  await expect(indicadorGuardado(a)).toHaveText(SE_GUARDARA, { timeout: LLEGA_EN });
  await irA(a, "Ajustes");
  await boton(a, "Cerrar sesión").click();
  await expect(a.getByText("Hay cambios sin guardar")).toBeVisible();
  await expect(boton(a, "Cerrar sesión igualmente")).toBeVisible();

  // 2. «Esperar a que se guarden»: sin conexión, lo dice; con la conexión de vuelta, el cambio sale y la sesión se cierra
  //    sola. El nombre está en el emulador y en B (que lo ve al volver a abrir Perfil).
  await boton(a, "Esperar a que se guarden").click();
  await expect(a.getByText("Sin conexión: se guardarán cuando vuelva, y entonces se cerrará la sesión.")).toBeVisible();
  await A.conConexion(true);
  await expect(boton(a, "Iniciar sesión")).toBeVisible({ timeout: LLEGA_EN });
  expect((await perfilEnElEmulador(cuenta.uid)).nombre).toBe("Antes de salir");
  await irA(b, "Ajustes");
  await irA(b, "Tus datos");
  await expect(b.getByPlaceholder(NOMBRE)).toHaveValue("Antes de salir", { timeout: LLEGA_EN });

  // A estuvo sin conexión dos veces a propósito: las peticiones cortadas por no tener red son lo esperado.
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("S2b, prueba 8: «Descargar mis datos» lleva lo último, sin los campos del motor, y sin conexión no descarga nada", async ({ aparatos }) => {
  const { A, a } = await cuentaEnDosAparatos(aparatos);

  // 1. Con conexión, A cambia el nombre y descarga enseguida: el ZIP ya lo lleva. El formato es el 3 (desde el
  //    historial de decisiones, que va en datos.json y en su tabla), sin ningún `_sellos` (campos técnicos del motor) y sin
  //    cambios apartados.
  await irA(a, "Tus datos");
  await guardarNombre(a, "Para descargar");
  const zip = await descargarMisDatos(a);
  const texto = archivoDelZip(zip, "datos.json").toString("utf8");
  const exportado = JSON.parse(texto);
  expect(exportado.versionFormato).toBe(4);
  expect(Object.values(exportado.datos.decisiones.peso)).toEqual([75]);
  expect(archivoDelZip(zip, "decisiones.csv").toString("utf8")).toMatch(/\npeso,\d{4}-\d{2}-\d{2},75\r\n/);
  expect(exportado.datos.perfil.nombre).toBe("Para descargar");
  expect(texto).not.toContain("_sellos");
  expect(exportado.soloEsteAparato.cambiosSinGuardar).toEqual([]);

  // 2. Sin conexión, otro cambio y otra descarga: la app no puede leer todo del servidor, lo dice y no descarga nada (una
  //    exportación a medias presentada como completa sería peor que un error).
  await A.conConexion(false);
  await irA(a, "Tus datos");
  await guardarNombre(a, "Sin descargar");
  await irA(a, "Ajustes");
  let descargas = 0;
  a.on("download", () => descargas++);
  await boton(a, "Descargar una copia de mis datos").click();
  await expect(a.getByText(/No se han podido leer todos tus datos/)).toBeVisible({ timeout: LLEGA_EN });
  expect(descargas).toBe(0);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("S2b, prueba 10: «Repetir cuestionario» en un aparato lleva a los dos al cuestionario, y saltarlo los devuelve", async ({ aparatos }) => {
  const { a, b } = await cuentaEnDosAparatos(aparatos);
  const cuestionario = (pagina) => pagina.getByText("A tu manera, sin esfuerzo", { exact: true });

  // 1. A repite el cuestionario desde Ajustes: B también pasa a él, sin recargar.
  await irA(a, "Ajustes");
  await boton(a, "Repetir cuestionario").click();
  await boton(a, "Sí, repetir cuestionario").click();
  await expect(cuestionario(a)).toBeVisible({ timeout: LLEGA_EN });
  await expect(cuestionario(b)).toBeVisible({ timeout: LLEGA_EN });

  // 2. A lo salta entero: los dos vuelven a la app.
  await boton(a, "Saltar todo").click();
  for (const pagina of [a, b]) {
    await enLaApp(pagina);
    await expect(cuestionario(pagina)).toHaveCount(0);
  }

  await aparatos.comprobarAlFinal();
});