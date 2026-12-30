// El historial de decisiones (`decisiones` de data-v1, logica/decisiones.js) en la app de verdad: qué se apunta con cada cambio, que
// abrir la app no escribe de más, dos aparatos en zonas horarias distintas y «Tus etapas» en Perfil. Las reglas de cada fecha se
// prueban una a una en validacion/ (decisiones-pruebas.js); aquí, que la app las usa: los formularios, el alta, abrir y volver.

import {
  test, expect, crearCuentaVerificada, entrar, enLaApp, hacerAlta, irA, boton, leerClave, escribirClave, noCruzarMedianoche, hoyEnEspana,
  pendientesEnLaCola, DATOS, LLEGA_EN,
} from "./ayudas-app.mjs";

const MADRID = "Europe/Madrid";
const TOKIO = "Asia/Tokyo";
const datos = (uid) => leerClave(uid, DATOS);
const decisiones = async (uid) => (await datos(uid))?.decisiones;

// Lo que hace el navegador al dejar la app en segundo plano y volver a ella.
async function salirYVolver(pagina) {
  for (const estado of ["hidden", "visible"]) {
    await pagina.evaluate((v) => {
      Object.defineProperty(document, "visibilityState", { value: v, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, estado);
  }
}
const haceDias = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
// La lista de «Tus etapas» y el botón de una de ellas.
const tarjeta = (pagina) => pagina.getByRole("main").getByRole("list").first();
const etapa = (pagina, nombre) => tarjeta(pagina).getByRole("button", { name: new RegExp(`^${nombre}`) });

test("Historial de decisiones: el alta y cada cambio con su fecha, en los dos aparatos, y «Tus etapas»", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const hoy = hoyEnEspana();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. El alta lo apunta todo con la fecha de hoy, no con «no se sabe».
  await expect.poll(async () => (await decisiones(cuenta.uid))?.objetivo, { timeout: LLEGA_EN }).toEqual({ [hoy]: "mantenimiento" });
  const alta = await decisiones(cuenta.uid);
  expect(alta.peso).toEqual({ [hoy]: 75 });
  expect(alta.objetivos[hoy].kcal).toBe((await datos(cuenta.uid)).objetivos.kcal);

  // 2. Una cuenta con historia: se deja en el emulador una definición de hace meses, y se abre la app en los dos aparatos.
  const guardado = await datos(cuenta.uid);
  await escribirClave(cuenta.uid, DATOS, {
    ...guardado,
    decisiones: {
      ...guardado.decisiones,
      objetivo: { inicio: "definicion", "2026-03-02": "mantenimiento" },
      peso: { inicio: 80, "2026-02-10": 78, [hoy]: 75 },
    },
  });
  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await entrar(b, cuenta);
  await enLaApp(b);

  // 3. A cambia a volumen en «Objetivo y actividad»: B lo ve en «Tus etapas» sin recargar, con las tres etapas.
  await irA(b, "Tus etapas");
  await expect(etapa(b, "Mantenimiento")).toContainText("Desde el 2 mar 2026");
  await irA(a, "Objetivo y actividad");
  await a.getByRole("button", { name: /^Volumen limpio/ }).click();
  await boton(a, "Guardar cambios").click();
  await expect(etapa(b, "Volumen limpio")).toBeVisible({ timeout: LLEGA_EN });
  await expect(tarjeta(b).getByRole("button")).toHaveCount(3);
  const kcal = (await datos(cuenta.uid)).objetivos.kcal;
  await expect(etapa(b, "Volumen limpio")).toContainText(new RegExp(`${String(kcal).replace(/(\d)(\d{3})$/, "$1.?$2")} kcal/día`));

  // 4. De la más antigua no se sabe el comienzo, y lo dice. Al tocarla, el cambio de peso de febrero.
  await expect(etapa(b, "Definición conservadora")).toContainText("Hasta el 1 mar 2026; no se sabe desde cuándo");
  await expect(etapa(b, "Definición conservadora")).toContainText("80 → 78 kg de referencia");
  await etapa(b, "Definición conservadora").click();
  await expect(tarjeta(b)).toContainText("10 feb 2026 · Peso de referencia: 78 kg (antes, 80 kg)");

  // 5. Y en el emulador, el cambio con la fecha de hoy, sin tocar lo de antes.
  expect((await decisiones(cuenta.uid)).objetivo).toEqual({ inicio: "definicion", "2026-03-02": "mantenimiento", [hoy]: "volumen" });
  await aparatos.comprobarAlFinal();
});

test("Historial de decisiones: abrir la app con el reloj muy atrasado no toca lo que ya había", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await expect.poll(async () => !!(await decisiones(cuenta.uid))?.zona, { timeout: LLEGA_EN }).toBe(true);
  const guardado = await datos(cuenta.uid);
  await escribirClave(cuenta.uid, DATOS, {
    ...guardado,
    decisiones: { ...guardado.decisiones, objetivo: { "2026-01-10": "volumen", [haceDias(60)]: "definicion", [hoyEnEspana()]: "mantenimiento" } },
  });
  const antes = JSON.stringify(await decisiones(cuenta.uid));

  // Otro aparato, 120 días atrasado y en otra zona: solo entra en la cuenta, y vuelve a la app una vez.
  const B = await aparatos.abrir("B", { timezoneId: TOKIO });
  const b = await B.pestana();
  await b.clock.setSystemTime(new Date(Date.now() - 120 * 86400000));
  await entrar(b, cuenta);
  await enLaApp(b);
  await salirYVolver(b);
  await b.waitForTimeout(4000);
  expect(await pendientesEnLaCola(b)).toEqual([]);
  expect(JSON.stringify(await decisiones(cuenta.uid))).toBe(antes);
  await aparatos.comprobarAlFinal();
});

test("Historial de decisiones: abrir la app no escribe de más, y dos aparatos en zonas distintas no se contestan", async ({ aparatos }) => {
  await noCruzarMedianoche();
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);

  // 1. Al terminar el alta ya está la zona, sin esperar a la próxima vez que se abra. `_sellos` dice quién la puso y cuándo.
  const zona = async () => Object.values((await decisiones(cuenta.uid))?.zona || {}).at(-1);
  const sello = async () => JSON.stringify((await datos(cuenta.uid))._sellos["decisiones.zona"]);
  await expect.poll(zona, { timeout: LLEGA_EN }).toBe(MADRID);
  const enMadrid = await sello();

  // 2. Volver otra vez y recargar en la misma zona no escribe nada: el documento sigue exactamente igual.
  const antes = JSON.stringify(await datos(cuenta.uid));
  await salirYVolver(a);
  await a.reload();
  await enLaApp(a);
  await a.waitForTimeout(3000);
  expect(await pendientesEnLaCola(a)).toEqual([]);
  expect(JSON.stringify(await datos(cuenta.uid))).toBe(antes);

  // 3. B se abre en Tokio: apunta su zona. A lo recibe y no contesta, aunque la suya sea otra.
  const B = await aparatos.abrir("B", { timezoneId: TOKIO });
  const b = await B.pestana();
  await entrar(b, cuenta);
  await enLaApp(b);
  await expect.poll(zona, { timeout: LLEGA_EN }).toBe(TOKIO);
  const enTokio = await sello();
  expect(enTokio).not.toBe(enMadrid);
  await a.waitForTimeout(4000);
  expect(await sello()).toBe(enTokio);

  // 4. Solo al volver a A se apunta otra vez Madrid, y B tampoco contesta.
  await salirYVolver(a);
  await expect.poll(zona, { timeout: LLEGA_EN }).toBe(MADRID);
  const otraVez = await sello();
  await b.waitForTimeout(4000);
  expect(await sello()).toBe(otraVez);
  await aparatos.comprobarAlFinal();
});
