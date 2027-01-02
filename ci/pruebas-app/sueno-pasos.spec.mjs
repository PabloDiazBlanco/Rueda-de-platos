// El sueño de 0 a 24 h y los pasos de otros días (cambios de forma, C4; documentacion/cuerpo.md, «Sueño y pasos»), con la app de
// verdad y dos aparatos. Son las dos preguntas del diseño:
// - ¿una noche de 2 h o de 13 h se guarda y se ve tal cual, también con otro aparato sin actualizar? La copia vieja es la app de
//   ahora con la versión 1 del diario en `logica/versiones.js`: es lo que decide si una copia escribe o se para. Lo que haría su
//   código con las noches (llevarlas a 3 y a 11) está en validacion/sueno-pasos-pruebas.js;
// - ¿se corrige el día que se toca, y solo ese? También con algo a medio escribir y al pasar la medianoche.

import {
  test, expect, cuentaEnDosAparatos, entrar, enLaApp, irA, leerClave, escribirClave, hoyEnEspana, hastaMedianocheEnEspana,
  noCruzarMedianoche, boton, descargarMisDatos, leerCSV, archivoDelZip, LLEGA_EN,
} from "./ayudas-app.mjs";

const DIARIO = "rueda-de-platos:cuerpo-diario-v1";

// Hoy en España y los días de antes: el elemento 0 es hoy, el 1 ayer... (a mediodía UTC, que un cambio de hora no mueve de día).
const diasAtras = (n) => new Date(Date.parse(`${hoyEnEspana()}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
// «Pasos del miércoles, 23 de diciembre»: el día como lo escribe la app.
const enLetra = (fecha) => new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${fecha}T12:00:00Z`));

const hoja = (pagina) => pagina.getByRole("dialog");
async function guardarHoja(pagina) {
  await boton(hoja(pagina), "Guardar").click();
  await expect(hoja(pagina)).toHaveCount(0);
}
// Arrastra con el dedo, no con el ratón: es como se ve si el navegador se queda el gesto para mover la página (`touch-action`).
async function arrastrarConElDedo(pagina, desde, hasta) {
  const cdp = await pagina.context().newCDPSession(pagina);
  const toque = (type, punto) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: punto ? [{ x: punto[0], y: punto[1] }] : [] });
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await toque("touchStart", desde);
  for (let i = 1; i <= 12; i++) await toque("touchMove", [0, 1].map((eje) => desde[eje] + ((hasta[eje] - desde[eje]) * i) / 12));
  await toque("touchEnd");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
}
const barraDeNoche = (pagina, horas) => pagina.getByRole("button", { name: new RegExp(`: ${horas}\\. Toca para corregirla\\.$`) });

test("C4: una noche de 2 h y otra de 13 h se guardan y se ven tal cual, y un aparato sin actualizar se para y no las toca", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const [hoy, ayer, anteayer] = [0, 1, 2].map(diasAtras);

  // 1. Una noche de 3 h de antes, en un diario de la versión 1, y un aparato sin actualizar (C), abierto y funcionando.
  const deAntes = { sueno: { horas: 3, calidad: 2 } };
  await escribirClave(cuenta.uid, DIARIO, { version: 1, dias: { [anteayer]: deAntes } });
  const C = await aparatos.abrir("C", { serviceWorkers: "block" });
  let cambiado = 0;
  await C.contexto.route(/\/logica\/versiones\.js/, async (ruta) => {
    const respuesta = await ruta.fetch();
    const texto = (await respuesta.text()).replace(/cuerpoDiario: 2\b/, () => { cambiado++; return "cuerpoDiario: 1"; });
    await ruta.fulfill({ response: respuesta, body: texto });
  });
  const c = await C.pestana();
  await entrar(c, cuenta);
  await enLaApp(c);
  expect(cambiado, "la copia vieja tiene que cargar con la versión 1").toBeGreaterThan(0);
  await irA(c, "Pasos");
  await expect(c.getByLabel("Pasos de hoy")).toBeVisible();

  // 2. Abrir la app y mirar el sueño no escribe nada: el diario sigue en la 1. La noche de 3 h se ve como estaba.
  for (const pagina of [a, b]) {
    await irA(pagina, "Sueño");
    await expect(barraDeNoche(pagina, "3 h")).toBeVisible({ timeout: LLEGA_EN });
  }
  await a.waitForTimeout(2000);
  expect(await leerClave(cuenta.uid, DIARIO)).toEqual({ version: 1, dias: { [anteayer]: deAntes } });

  // 3. A apunta 2 h anoche y, tocando la barra de ayer, 13 h. Se guardan tal cual, en la versión 2, y B las ve en sus barras.
  const horas = a.getByLabel("Horas dormidas");
  await expect(horas).toHaveAttribute("min", "0");
  await expect(horas).toHaveAttribute("max", "14");
  //    Antes, la bola del arco se arrastra con el dedo hasta más abajo de la punta derecha: llega a las 14.
  await a.evaluate(() => window.scrollTo(0, 0));
  const bola = await a.locator(".arco-agarre").boundingBox();
  const centro = [bola.x + bola.width / 2, bola.y + bola.height / 2];
  await arrastrarConElDedo(a, centro, [centro[0] + 320, centro[1] + 220]);
  await expect(horas).toHaveValue("14");
  await horas.fill("2");
  //    Con un doble toque: el segundo cae donde han subido las barras, y no abre la hoja de otra noche.
  await boton(a, "Apuntar anoche").dblclick();
  await a.waitForTimeout(600);
  await expect(hoja(a)).toHaveCount(0);
  await a.getByRole("button", { name: `${enLetra(ayer)}: sin apuntar. Toca para corregirla.` }).click();
  await hoja(a).getByLabel("Horas dormidas").fill("13");
  await guardarHoja(a);
  await expect(barraDeNoche(b, "2 h")).toBeVisible({ timeout: LLEGA_EN });
  await expect(barraDeNoche(b, "13 h")).toBeVisible({ timeout: LLEGA_EN });
  const noches = { [anteayer]: deAntes, [ayer]: { sueno: { horas: 13, calidad: 2 } }, [hoy]: { sueno: { horas: 2, calidad: 2 } } };
  await expect.poll(async () => { const d = await leerClave(cuenta.uid, DIARIO); return { version: d.version, dias: d.dias }; }, { timeout: LLEGA_EN })
    .toEqual({ version: 2, dias: noches });

  // 4. C se para con «Actualiza FoodDraft» y no escribe: unos segundos después, y al volver a abrirlo, el diario sigue igual.
  await expect(c.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  const guardado = await leerClave(cuenta.uid, DIARIO);
  await c.reload();
  await expect(c.getByText("Actualiza FoodDraft", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await c.waitForTimeout(3000);
  expect(await leerClave(cuenta.uid, DIARIO)).toEqual(guardado);

  // 5. En la descarga de B: las tres, y la de 3 h de antes, con su aviso de que pudo ser un recorte.
  const filas = leerCSV(archivoDelZip(await descargarMisDatos(b), "sueno-pasos.csv"));
  expect(filas.map((f) => [f.fecha, f.sueno_horas, f.sueno_posible_recorte])).toEqual([[anteayer, "3", "1"], [ayer, "13", "0"], [hoy, "2", "0"]]);

  await aparatos.comprobarAlFinal();
});

test("C4: los pasos se corrigen en el día que se toca, y solo en ese, también a medio escribir y al pasar la medianoche", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const [hoy, ayer, anteayer] = [0, 1, 2].map(diasAtras);
  const dias = async () => (await leerClave(cuenta.uid, DIARIO))?.dias;
  const barra = (pagina, fecha) => pagina.getByRole("group", { name: "Pasos de la última semana" }).getByRole("button", { name: `${enLetra(fecha)}: ` });
  const campo = (pagina, fecha) => pagina.getByLabel(fecha ? `Pasos del ${enLetra(fecha)}` : "Pasos de hoy", { exact: true });
  for (const pagina of [a, b]) await irA(pagina, "Pasos");

  const enHoja = (pagina, fecha) => campo(hoja(pagina), fecha);

  // 1. A, que aún no tiene ningún día, suma mil a hoy: salen las barras. Escribe 5000 y, sin salir del campo, toca la de anteayer. El toque no
  //    quita el cursor del campo, como en un iPhone (`click()` desde la página). Lo escrito va a hoy, y la hoja es de anteayer, vacía.
  await a.getByRole("button", { name: "Mil pasos más" }).click();
  await expect(campo(a)).toHaveValue(/^1[.,]?000$/);
  await campo(a).fill("5000");
  await barra(a, anteayer).evaluate((elBoton) => elBoton.click());
  await expect(enHoja(a, anteayer)).toHaveValue("");
  await expect.poll(dias, { timeout: LLEGA_EN }).toEqual({ [hoy]: { pasos: 5000 } });

  // 2. Anteayer, escrito y con Enter, que guarda y cierra; y ayer, con «+1000», que no se guarda hasta «Guardar». Cada número, en su día, y el de hoy sigue arriba.
  await enHoja(a, anteayer).fill("4321");
  await enHoja(a, anteayer).press("Enter");
  await expect.poll(dias, { timeout: LLEGA_EN }).toEqual({ [anteayer]: { pasos: 4321 }, [hoy]: { pasos: 5000 } });
  await expect(hoja(a)).toHaveCount(0);
  await barra(a, ayer).click();
  await hoja(a).getByRole("button", { name: "Mil pasos más" }).click();
  await expect(enHoja(a, ayer)).toHaveValue(/^1[.,]?000$/);
  expect((await dias())[ayer]).toBeUndefined();
  await guardarHoja(a);
  await expect(campo(a)).toHaveValue(/^5[.,]?000$/);
  const pasos = { [anteayer]: { pasos: 4321 }, [ayer]: { pasos: 1000 }, [hoy]: { pasos: 5000 } };
  await expect.poll(dias, { timeout: LLEGA_EN }).toEqual(pasos);

  // 3. B lo ve sin recargar y corrige anteayer. A, que tiene abierta la hoja de ese día, lo recibe. Los otros dos no cambian.
  await expect(barra(b, ayer)).toHaveAccessibleName(/: 1[.,]?000\. Toca para corregirlos\.$/, { timeout: LLEGA_EN });
  for (const pagina of [a, b]) await barra(pagina, anteayer).click();
  await expect(enHoja(b, anteayer)).toHaveValue(/^4[.,]?321$/);
  await enHoja(b, anteayer).fill("8000");
  await guardarHoja(b);
  await expect(enHoja(a, anteayer)).toHaveValue(/^8[.,]?000$/, { timeout: LLEGA_EN });
  await a.keyboard.press("Escape"); // sin nada tocado, se cierra sin preguntar
  await expect(hoja(a)).toHaveCount(0);
  await expect.poll(dias, { timeout: LLEGA_EN }).toEqual({ ...pasos, [anteayer]: { pasos: 8000 } });

  // 4. La medianoche, en B: a las 23:59:55, con 6500 a medio escribir en «Pasos de hoy». Cinco segundos después ese día ya no es hoy:
  //    el título lo dice, lo escrito sigue en el campo y, al salir, va al día en que se empezó. El día nuevo se queda sin dato.
  await expect(campo(b)).toHaveValue(/^5[.,]?000$/);
  await b.clock.setSystemTime(new Date(Date.now() + hastaMedianocheEnEspana() - 5000));
  await b.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // al volver a la app se mira la hora
  await campo(b).fill("6500");
  await expect(b.getByRole("heading", { name: `Pasos del ${enLetra(hoy)}` })).toBeVisible({ timeout: LLEGA_EN });
  await expect(campo(b, hoy)).toHaveValue("6500");
  await campo(b, hoy).press("Tab");
  await expect.poll(dias, { timeout: LLEGA_EN }).toEqual({ [anteayer]: { pasos: 8000 }, [ayer]: { pasos: 1000 }, [hoy]: { pasos: 6500 } });
  await b.getByRole("button", { name: "‹ Volver a hoy" }).click();
  await expect(campo(b)).toHaveValue("");

  await aparatos.comprobarAlFinal();
});

test("C4: cambiar solo la cara no confirma las horas, el cursor en el campo no deja pasos viejos, y por la mañana se apunta en el día nuevo", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const [manana, hoy, ayer, anteayer] = [-1, 0, 1, 2].map(diasAtras);
  const dia = async (fecha) => (await leerClave(cuenta.uid, DIARIO))?.dias?.[fecha];
  const campo = (pagina) => pagina.getByLabel("Pasos de hoy", { exact: true });
  const masMil = (pagina) => pagina.getByRole("button", { name: "Mil pasos más" });

  // 1. Una noche de 3 h de antes, que pudo ser de 2. Otra cara, sin mover las horas: sigue sin la marca. Moviéndolas, queda dicho.
  await escribirClave(cuenta.uid, DIARIO, { version: 1, dias: { [ayer]: { sueno: { horas: 3, calidad: 2 } }, [anteayer]: { sueno: { horas: 11, calidad: 2 } } } });
  await irA(a, "Sueño");
  const horas = (pagina) => hoja(pagina).getByLabel("Horas dormidas");
  await barraDeNoche(a, "3 h").click({ timeout: LLEGA_EN });
  await hoja(a).getByRole("radio", { name: "Bien", exact: true }).click();
  await guardarHoja(a);
  await expect.poll(() => dia(ayer), { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 3, calidad: 8 } });
  await barraDeNoche(a, "3 h").click();
  await horas(a).fill("4");
  await horas(a).fill("3");
  await guardarHoja(a);
  await expect.poll(() => dia(ayer), { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 3, calidad: 8, sinRecorte: true } });

  //    Los dos extremos: arriba dice «14 h o más», y una noche en blanco se guarda como 0 y se ve como 0.
  await barraDeNoche(a, "3 h").click();
  await horas(a).fill("14");
  await expect(hoja(a).getByText("14 h o más", { exact: true })).toBeVisible();
  await horas(a).fill("0");
  await guardarHoja(a);
  await expect.poll(() => dia(ayer), { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 0, calidad: 8 } });
  //    Borrarla y volver a apuntarla sí apunta (sale la noche de anteayer).
  await barraDeNoche(a, "0 h").click();
  await boton(hoja(a), "Borrar esta noche").click();
  await expect.poll(() => dia(ayer), { timeout: LLEGA_EN }).toBeUndefined();
  const barraDe = (pagina, fecha) => pagina.getByRole("button", { name: new RegExp(`^${enLetra(fecha)}: .* Toca para corregirla`) });
  await barraDe(a, ayer).click();
  await expect(hoja(a).getByText("11 h", { exact: true })).toBeVisible();
  await guardarHoja(a);
  await expect.poll(() => dia(ayer), { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 11, calidad: 2, sinRecorte: true } });

  //    A elige solo la cara de la de anteayer y B, entretanto, corrige sus horas: se quedan las horas de B y la cara de A.
  await irA(b, "Sueño");
  for (const pagina of [a, b]) await barraDe(pagina, anteayer).click();
  await hoja(a).getByRole("radio", { name: "Bien", exact: true }).click();
  await horas(b).fill("2");
  await guardarHoja(b);
  await expect(hoja(a).getByText("2 h", { exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await guardarHoja(a);
  await expect.poll(() => dia(anteayer), { timeout: LLEGA_EN }).toEqual({ sueno: { horas: 2, calidad: 8 } });

  //    El cielo, que nadie ha tocado, propone ahora la última noche corregida (la de ayer), y salir de la pantalla no pregunta nada.
  for (const pagina of [a, b]) await expect(pagina.getByLabel("Horas dormidas")).toHaveValue("11");

  // 2. A tiene el cursor en el campo, sin haber escrito nada, y B apunta 9000. El campo de A se pone al día y +1000 suma a los 9000
  //    (el toque no quita el cursor, como en un iPhone).
  for (const pagina of [a, b]) await irA(pagina, "Pasos");
  await campo(a).focus();
  await campo(b).fill("9000");
  await campo(b).press("Tab");
  await expect(campo(a)).toHaveValue(/^9[.,]?000$/, { timeout: LLEGA_EN });
  await expect(campo(a)).toBeFocused();
  await masMil(a).evaluate((boton) => boton.click());
  await expect.poll(() => dia(hoy), { timeout: LLEGA_EN }).toEqual({ pasos: 10000 });

  // 3. Con algo escrito, en cambio, lo de B no le cambia el número a A: llega a su barra, y al salir del campo queda lo de A.
  await campo(a).fill("1234");
  await expect(campo(b)).toHaveValue(/^10[.,]?000$/, { timeout: LLEGA_EN });
  await campo(b).fill("8000");
  await campo(b).press("Tab");
  await expect(a.getByRole("button", { name: new RegExp(`^${enLetra(hoy)}: 8[.,]?000\\. `) })).toBeVisible({ timeout: LLEGA_EN });
  await expect(campo(a)).toHaveValue("1234");
  await campo(a).press("Tab");
  await expect.poll(() => dia(hoy), { timeout: LLEGA_EN }).toEqual({ pasos: 1234 });

  // 4. Las dos pantallas abiertas y sin nada a medias hasta el día siguiente (A, en los pasos; B, en Sueño, con la noche ya apuntada).
  //    Al volver a la app están en el día nuevo, y lo que se apunta va a ese.
  await irA(b, "Sueño");
  await boton(b, "Apuntar anoche").click();
  await expect(boton(b, "Cambiar")).toBeVisible();
  await expect.poll(async () => !!(await dia(hoy)).sueno, { timeout: LLEGA_EN }).toBe(true);
  const alAcabarElDia = await dia(hoy);
  for (const pagina of [a, b]) {
    await pagina.clock.setSystemTime(new Date(Date.now() + hastaMedianocheEnEspana() + 60000));
    await pagina.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  }
  await expect(campo(a)).toHaveValue("");
  await masMil(a).click();
  await boton(b, "Apuntar anoche").click();
  await expect.poll(async () => { const d = await dia(manana); return { pasos: d?.pasos, noche: !!d?.sueno }; }, { timeout: LLEGA_EN }).toEqual({ pasos: 1000, noche: true });
  expect(await dia(hoy)).toEqual(alAcabarElDia);

  await aparatos.comprobarAlFinal();
});
