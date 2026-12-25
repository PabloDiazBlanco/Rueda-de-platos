// El período en la cuenta (logica/periodo.js, ui/cuerpo/periodo.jsx y Ajustes → Privacidad; documentacion/cuerpo.md, «El período en
// la cuenta»), con dos aparatos de la misma cuenta:
// - la pantalla del permiso, lo que quedaba guardado en el móvil de antes, marcar en los dos, la descarga y retirar el permiso;
// - sin conexión no se da ni se retira nada, tampoco después, al volver la red (una firma que se hiciera sola más tarde no
//   sería lo que la persona ha querido en ese momento);
// - y con el perfil de hombre, que ya no ve la pestaña, se puede seguir borrando.
// En todas: el registro de errores no recibe nada que lo cuente, falle lo que falle, porque solo con llegar diría que ahí se lleva
// el período. Un documento estropeado sí manda el aviso de siempre del motor, que es el mismo para cualquier clave y no dice cuál.

import {
  test, expect, boton, cuentaEnDosAparatos, irA, enLaApp, leerClave, escribirClave, documentosDe, avisosDeError, descargarMisDatos,
  leerCSV, archivoDelZip, hoyEnEspana, masDias, noCruzarMedianoche, DATOS, LLEGA_EN, ABRE_EN, ERRORES_SIN_CONEXION,
} from "./ayudas-app.mjs";

const PERIODO = "rueda-de-platos:periodo-v1";
const PIDE = "Guardar tu período en tu cuenta";
const RETIRAR = "Retirar y borrar el período";

// El alta deja el sexo que viene puesto; aquí se cambia en el servidor, como si se hubiera cambiado en otro aparato.
async function ponerSexo(uid, sexo) {
  const datos = await leerClave(uid, DATOS);
  await escribirClave(uid, DATOS, { ...datos, perfil: { ...datos.perfil, sexo } });
}
// El botón de un día del calendario, por como lo lee un lector de pantalla: «viernes, 25 de diciembre, Regla, Relaciones».
const dia = (pagina, iso, ...marcas) => {
  const fecha = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z"));
  return boton(pagina, [fecha, ...marcas].join(", "));
};
const casilla = (pagina) => pagina.getByRole("checkbox", { name: /^Doy mi consentimiento explícito/ });
const darPermiso = async (pagina) => {
  await casilla(pagina).check();
  await boton(pagina, "Guardar en mi cuenta").click();
};
const firmasDelPeriodo = async (uid) => (await documentosDe(uid, "consentimientos")).filter((id) => id.startsWith("periodo-")).join(" ");
const copiaDelMovil = (pagina, uid) => pagina.evaluate((id) => localStorage.getItem("fooddraft:periodo-v1:" + id), uid);
const ponerCopia = (pagina, uid, regla) =>
  pagina.evaluate(([id, dias]) => localStorage.setItem("fooddraft:periodo-v1:" + id, JSON.stringify({ version: 1, regla: dias, relaciones: [] })), [uid, regla]);

test("Período: dar permiso sube lo del móvil, se marca en los dos aparatos, se descarga, y al retirarlo se borra en todas partes", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, B, b } = await cuentaEnDosAparatos(aparatos);
  const avisos = [a, b].map(avisosDeError);
  const hoy = hoyEnEspana();
  await ponerSexo(cuenta.uid, "mujer");
  await ponerCopia(a, cuenta.uid, [hoy]);

  // 1. En los dos sale el permiso en vez del calendario, y sin la casilla no se puede aceptar. Nada se ha guardado aún.
  for (const pagina of [a, b]) {
    await expect(async () => irA(pagina, "Período")).toPass({ timeout: LLEGA_EN });
    await expect(pagina.getByText(PIDE)).toBeVisible();
    await expect(casilla(pagina)).not.toBeChecked();
    await expect(boton(pagina, "Guardar en mi cuenta")).toBeDisabled();
    await expect(dia(pagina, hoy)).toHaveCount(0);
  }
  expect(await leerClave(cuenta.uid, PERIODO)).toBeNull();

  // 2. A acepta: sale el calendario con lo que tenía en el móvil, la copia se quita, y B lo ve sin recargar.
  await darPermiso(a);
  await expect(dia(a, hoy, "Regla")).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(PIDE)).toHaveCount(0);
  await expect.poll(() => copiaDelMovil(a, cuenta.uid), { timeout: LLEGA_EN }).toBeNull();
  await expect(dia(b, hoy, "Regla")).toBeVisible({ timeout: LLEGA_EN });
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1");

  // 3. B marca relaciones hoy y A lo ve. Un día que no ha llegado no se puede marcar (si mañana cae en este mes).
  await boton(b, "Relaciones").click();
  await dia(b, hoy, "Regla").click();
  await expect(dia(a, hoy, "Regla", "Relaciones")).toBeVisible({ timeout: LLEGA_EN });
  const manana = masDias(hoy, 1);
  if (manana.slice(0, 7) === hoy.slice(0, 7)) await expect(dia(a, manana)).toBeDisabled();
  await expect.poll(async () => (await leerClave(cuenta.uid, PERIODO)).dias, { timeout: LLEGA_EN }).toEqual({ [hoy]: { regla: {}, relaciones: {} } });

  // 4. La descarga lo lleva, con la firma.
  const archivos = await descargarMisDatos(a);
  expect(leerCSV(archivoDelZip(archivos, "periodo.csv")).map((f) => f.dato)).toEqual(["regla", "relaciones"]);
  const json = JSON.parse(archivoDelZip(archivos, "datos.json").toString("utf8"));
  expect(json.soloEsteAparato.periodo).toBeNull();
  expect(json.cuenta.consentimientos["periodo-1"].accion).toBe("dar");

  // 5. A lo retira en Ajustes: vacío en el servidor, con su firma, y B vuelve al permiso. El aparato olvida la pantalla. Lo que B
  //    había tocado sin conexión no entra, y se le dice por qué.
  await B.conConexion(false);
  await dia(b, hoy, "Regla", "Relaciones").click();
  await expect(dia(b, hoy, "Regla")).toBeVisible();
  await expect(a.getByText(/^Permiso para guardar tu período dado el \d.* \(versión /)).toBeVisible({ timeout: LLEGA_EN });
  await boton(a, RETIRAR).click();
  await boton(a, "Borrar el período").click();
  await expect(a.getByText("Listo: tu período se ha borrado y tu permiso está retirado.")).toBeVisible({ timeout: LLEGA_EN });
  await B.conConexion(true);
  await expect(b.getByText("No se ha guardado un cambio del período: el permiso se había retirado.")).toBeVisible({ timeout: LLEGA_EN });
  await expect(b.getByText(PIDE)).toBeVisible({ timeout: LLEGA_EN });
  await expect(dia(b, hoy)).toHaveCount(0);
  const guardado = await leerClave(cuenta.uid, PERIODO);
  expect(guardado.permiso.activo).toBe(false);
  // Ni los días ni sus sellos, que llevan la fecha en el nombre.
  expect(guardado.dias).toEqual({});
  expect(Object.keys(guardado._sellos || {})).toEqual([]);
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1 periodo-2");
  expect(await a.evaluate(() => localStorage.getItem("fooddraft:ultima-pantalla"))).not.toContain("cuerpo-periodo");

  // 6. Y se puede volver a dar: una firma nueva y el calendario vacío.
  await darPermiso(b);
  await expect(dia(b, hoy)).toBeVisible({ timeout: LLEGA_EN });
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1 periodo-2 periodo-3");

  expect(avisos.flat()).toEqual([]);
  await aparatos.comprobarAlFinal({ admitidos: { B: ERRORES_SIN_CONEXION } });
});

test("Período: sin conexión no se da ni se retira nada, ni al volver la red; con perfil de hombre se puede borrar; y uno estropeado no para la app", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, A, a, B, b } = await cuentaEnDosAparatos(aparatos);
  const avisos = [a, b].map(avisosDeError);
  const hoy = hoyEnEspana();
  await ponerSexo(cuenta.uid, "mujer");
  await expect(async () => irA(a, "Período")).toPass({ timeout: LLEGA_EN });

  // 1. A acepta sin conexión: error, y la casilla sigue puesta. Al volver la red no se firma solo.
  await A.conConexion(false);
  await darPermiso(a);
  await expect(a.getByText("No se ha podido guardar. Comprueba la conexión y vuelve a intentarlo.")).toBeVisible({ timeout: LLEGA_EN });
  await A.conConexion(true);
  await a.waitForTimeout(3000); // lo que no tiene que pasar no se puede esperar de otra forma
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("");
  expect(await leerClave(cuenta.uid, PERIODO)).toBeNull();
  await boton(a, "Guardar en mi cuenta").click();
  await expect(dia(a, hoy)).toBeVisible({ timeout: LLEGA_EN });
  await dia(a, hoy).click();
  await expect.poll(async () => (await leerClave(cuenta.uid, PERIODO)).dias, { timeout: LLEGA_EN }).toEqual({ [hoy]: { regla: {} } });

  // 2. Con el perfil de hombre la pestaña no sale, pero en Ajustes se puede retirar. Sin conexión no se borra ni se dice que sí.
  await ponerSexo(cuenta.uid, "hombre");
  await irA(b, "Ajustes");
  await expect(boton(b, RETIRAR)).toBeVisible({ timeout: LLEGA_EN });
  await B.conConexion(false);
  await boton(b, RETIRAR).click();
  await boton(b, "Borrar el período").click();
  await expect(b.getByText("No hemos podido confirmar que se haya borrado. Comprueba la conexión y vuelve a intentarlo.")).toBeVisible({ timeout: LLEGA_EN });
  await B.conConexion(true);
  await b.waitForTimeout(3000);
  expect((await leerClave(cuenta.uid, PERIODO)).permiso.activo).toBe(true);
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1");
  await boton(b, "Borrar el período").click();
  await expect(b.getByText("Listo: tu período se ha borrado y tu permiso está retirado.")).toBeVisible({ timeout: LLEGA_EN });

  // 3. Un aparato que abre la app después, con una copia de antes: se quita sin subir.
  await ponerCopia(b, cuenta.uid, [hoy]);
  await b.reload();
  await enLaApp(b);
  await expect.poll(() => copiaDelMovil(b, cuenta.uid), { timeout: LLEGA_EN }).toBeNull();
  expect((await leerClave(cuenta.uid, PERIODO)).dias).toEqual({});

  expect(avisos.flat()).toEqual([]);

  // 4. El documento estropeado: la app abre igual y solo Período lo dice. Al arreglarse, «Reintentar» lo carga.
  const bueno = await leerClave(cuenta.uid, PERIODO);
  await ponerSexo(cuenta.uid, "mujer");
  await escribirClave(cuenta.uid, PERIODO, "esto no es un período");
  await b.reload();
  await enLaApp(b);
  await expect(async () => irA(b, "Período")).toPass({ timeout: ABRE_EN });
  await expect(b.getByText(/^No se ha podido leer tu período\./)).toBeVisible();
  await escribirClave(cuenta.uid, PERIODO, bueno);
  const reintentar = boton(b, "Reintentar");
  if (await reintentar.isVisible()) await reintentar.click({ timeout: 2000 }).catch(() => {}); // puede haberse arreglado ya solo
  await expect(b.getByText(PIDE)).toBeVisible({ timeout: LLEGA_EN });

  expect([...new Set(avisos.flat().map((aviso) => aviso.codigo))]).toEqual(["motor.ilegible"]);
  expect(JSON.stringify(avisos)).not.toMatch(/per[ií]odo/i);
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION, B: ERRORES_SIN_CONEXION } });
});

// Corta lo que `pagina` manda a la nube cuando es como `patron`: la escritura de una firma («update»; en una lectura su nombre sale en un
// «verify») o la de unos días. Devuelve cuántas veces lo ha cortado y cómo dejar de hacerlo: si no cortara nada, la prueba no
// estaría probando nada.
async function cortar(pagina, patron) {
  const corte = { veces: 0, quitar: () => pagina.unroute(/documents:commit/) };
  await pagina.route(/documents:commit/, (ruta) => {
    if (!patron.test(ruta.request().postData() || "")) return ruta.fallback();
    corte.veces++;
    return ruta.abort("failed");
  });
  return corte;
}
// Lo mismo, pero con una red que ni contesta ni falla: lo deja esperando hasta que se llama a lo que devuelve.
async function retener(pagina, patron) {
  let soltar;
  const suelta = new Promise((r) => { soltar = r; });
  await pagina.route(/documents:commit/, async (ruta) => {
    if (patron.test(ruta.request().postData() || "")) await suelta;
    await ruta.fallback();
  });
  return soltar;
}
const SUBIR_DIAS = /periodo-v1".*regla/;
const QUEDAN = "En este dispositivo quedan días de período de antes que no están en tu cuenta.";
const ultimaDeCuerpo = (pagina) => pagina.evaluate(() => JSON.parse(localStorage.getItem("fooddraft:ultima-pantalla") || "{}").cuerpo);

test("Período: con la red cortada en medio, la copia del móvil lo dice y sube al volver, y un borrado a medias se firma al abrir Ajustes", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const avisos = [a, b].map(avisosDeError);
  const hoy = hoyEnEspana();
  await ponerSexo(cuenta.uid, "mujer");
  await ponerCopia(a, cuenta.uid, [hoy]);
  for (const pagina of [a, b]) await expect(async () => irA(pagina, "Período")).toPass({ timeout: LLEGA_EN });
  expect(await ultimaDeCuerpo(b)).toBe("cuerpo-periodo");

  // 1. El permiso entra y la copia no: el calendario sale vacío, pero dice que esos días siguen en el móvil.
  const subida = await cortar(a, SUBIR_DIAS);
  await darPermiso(a);
  await expect(a.getByText(QUEDAN)).toBeVisible({ timeout: ABRE_EN });
  expect(subida.veces).toBeGreaterThan(0);
  expect(await copiaDelMovil(a, cuenta.uid)).not.toBeNull();
  expect((await leerClave(cuenta.uid, PERIODO)).dias).toEqual({});
  await subida.quitar();
  await a.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(dia(a, hoy, "Regla")).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(QUEDAN)).toHaveCount(0);
  expect(await copiaDelMovil(a, cuenta.uid)).toBeNull();

  // 2. Se borra y se corta la firma: no se dice que sí, aunque los días ya no estén. Los dos aparatos olvidan que lo último fue Período.
  await irA(a, "Ajustes");
  const firma = await cortar(a, /"update":\{"name":"[^"]*periodo-2"/);
  await boton(a, RETIRAR).click();
  await boton(a, "Borrar el período").click();
  await expect(a.getByText("No hemos podido confirmar que se haya borrado. Comprueba la conexión y vuelve a intentarlo.")).toBeVisible({ timeout: ABRE_EN });
  expect(firma.veces).toBeGreaterThan(0);
  expect((await leerClave(cuenta.uid, PERIODO)).dias).toEqual({});
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1");
  for (const pagina of [a, b]) await expect.poll(() => ultimaDeCuerpo(pagina), { timeout: LLEGA_EN }).toBeUndefined();
  await boton(a, "Cancelar").click();

  // 3. Al volver a abrir Ajustes con la red bien, la firma que faltaba. Pasar por Período sin permiso tampoco se recuerda.
  await firma.quitar();
  await irA(a, "Período");
  await expect(a.getByText(PIDE)).toBeVisible();
  expect(await ultimaDeCuerpo(a)).toBeUndefined();
  await irA(a, "Ajustes");
  await expect.poll(() => firmasDelPeriodo(cuenta.uid), { timeout: LLEGA_EN }).toBe("periodo-1 periodo-2");

  expect(avisos.flat()).toEqual([]);
  await aparatos.comprobarAlFinal({ admitidos: { A: [/ERR_FAILED/, ...ERRORES_SIN_CONEXION] } });
});

test("Período: con la ventana de borrar abierta mientras otro aparato lo retira y lo vuelve a dar, no se borra lo nuevo sin decirlo", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a, b } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  await ponerSexo(cuenta.uid, "mujer");
  await expect(async () => irA(a, "Período")).toPass({ timeout: LLEGA_EN });
  await darPermiso(a);
  await expect(dia(a, hoy)).toBeVisible({ timeout: LLEGA_EN });
  await irA(a, "Ajustes");
  await boton(a, RETIRAR).click();

  await irA(b, "Ajustes");
  await boton(b, RETIRAR).click({ timeout: LLEGA_EN });
  await boton(b, "Borrar el período").click();
  await expect(b.getByText("Listo: tu período se ha borrado y tu permiso está retirado.")).toBeVisible({ timeout: LLEGA_EN });
  await irA(b, "Período");
  await darPermiso(b);
  await dia(b, hoy).click({ timeout: LLEGA_EN });
  await expect.poll(async () => (await leerClave(cuenta.uid, PERIODO)).dias, { timeout: LLEGA_EN }).toEqual({ [hoy]: { regla: {} } });
  // A tiene que haber visto ya el permiso nuevo: es entonces cuando mandar «el de ahora» borraría lo de B.
  await expect(a.getByText(/^Permiso para guardar tu período dado el/)).toBeVisible({ timeout: LLEGA_EN });
  await a.waitForTimeout(2000);

  await boton(a, "Borrar el período").click();
  await expect(a.getByText(/^No se ha borrado: en otro dispositivo se acaba de volver a dar permiso\./)).toBeVisible({ timeout: LLEGA_EN });
  expect((await leerClave(cuenta.uid, PERIODO)).dias).toEqual({ [hoy]: { regla: {} } });
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1 periodo-2 periodo-3");

  // La segunda vez, con una red que ni contesta ni falla: a los 20 s lo dice y deja cerrar la ventana. Aquel intento sigue, y al
  // contestar el servidor sale «borrado» con la ventana ya cerrada.
  const soltar = await retener(a, /./);
  await boton(a, "Borrar el período").click();
  await expect(boton(a, "Borrando…")).toBeDisabled();
  await expect(a.getByText(/^No hemos podido confirmar que se haya borrado\./)).toBeVisible({ timeout: 25 * 1000 });
  await expect(boton(a, "Cancelar")).toHaveCount(0); // ya no se puede cancelar: se borrará cuando conteste
  await a.getByText("Cerrar", { exact: true }).click();
  await expect(a.getByText("¿Borrar tu período?")).toHaveCount(0);
  expect((await leerClave(cuenta.uid, PERIODO)).dias).toEqual({ [hoy]: { regla: {} } });
  soltar();
  await expect(a.getByText("Listo: tu período se ha borrado y tu permiso está retirado.")).toBeVisible({ timeout: LLEGA_EN });
  expect((await leerClave(cuenta.uid, PERIODO)).dias).toEqual({});
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("Período: si la subida de lo del móvil ni contesta ni falla, a los 20 s se dice, y el aviso se quita al subir", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a } = await cuentaEnDosAparatos(aparatos);
  const hoy = hoyEnEspana();
  await ponerSexo(cuenta.uid, "mujer");
  await ponerCopia(a, cuenta.uid, [hoy]);
  await expect(async () => irA(a, "Período")).toPass({ timeout: LLEGA_EN });
  const soltar = await retener(a, SUBIR_DIAS);
  await darPermiso(a);
  await expect(dia(a, hoy)).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(QUEDAN)).toBeVisible({ timeout: 25 * 1000 });
  soltar();
  await expect(dia(a, hoy, "Regla")).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(QUEDAN)).toHaveCount(0);
  expect(await copiaDelMovil(a, cuenta.uid)).toBeNull();
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});

test("Período: si al dar permiso la red ni contesta ni falla, a los 20 s se dice que tarda, y al contestar sale el calendario", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const { cuenta, a } = await cuentaEnDosAparatos(aparatos);
  const TARDA = "Está tardando un poco más de lo normal…";
  await ponerSexo(cuenta.uid, "mujer");
  await expect(async () => irA(a, "Período")).toPass({ timeout: LLEGA_EN });
  const soltar = await retener(a, /./);
  await darPermiso(a);
  await expect(boton(a, "Guardando…")).toBeDisabled();
  await expect(a.getByText(TARDA)).toHaveCount(0); // recién pulsado, todavía no
  await expect(a.getByText(TARDA)).toBeVisible({ timeout: 25 * 1000 });
  await expect(boton(a, "Guardando…")).toBeDisabled(); // se sigue esperando: no se da por fallado
  soltar();
  await expect(dia(a, hoyEnEspana())).toBeVisible({ timeout: LLEGA_EN });
  await expect(a.getByText(TARDA)).toHaveCount(0);
  expect(await firmasDelPeriodo(cuenta.uid)).toBe("periodo-1");
  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
});
