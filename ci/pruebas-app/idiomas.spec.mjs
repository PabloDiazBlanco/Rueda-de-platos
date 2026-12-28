// Los textos, un archivo por idioma (documentacion/arquitectura.md), con la app abierta: una cuenta en inglés en un aparato que la estrena (en
// español) no enseña la app en español antes de cambiar, y sin conexión se puede pasar a un idioma que ese aparato no había usado. El cambio
// que llega de otro aparato ya lo mira datos-dos-aparatos.spec.mjs. Y dos huecos que encontró la revisión: el idioma cambiado en otra pestaña antes de
// firmar, y la copia de i18n.js de antes, recién publicada la app.
import { test, expect, APP, boton, crearCuentaVerificada, entrar, enLaApp, hacerAlta, irA, leerClave, DATOS, LLEGA_EN, ABRE_EN, ERRORES_SIN_CONEXION } from "./ayudas-app.mjs";
import { conI18nDeAntes } from "../pruebas/ayudas.mjs";

test("Un aparato nuevo abre en el idioma de la cuenta, y sin conexión se cambia a otro que no se había usado", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await entrar(a, cuenta);
  await hacerAlta(a);
  await irA(a, "Ajustes");
  await a.getByRole("button", { name: /Español/ }).click();
  await a.getByRole("button", { name: /English/ }).click();
  await expect(a.getByRole("heading", { name: "Settings", exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil.idioma, { timeout: LLEGA_EN }).toBe("en");

  // B estrena la cuenta: su navegador está en español. Los textos en inglés tardan, y aun así la app no sale antes en español.
  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await b.addInitScript(() => {
    window.enEspanol = [];
    new MutationObserver(() => {
      const cabecera = document.querySelector("header, h1");
      if (cabecera && /Guardado/.test(cabecera.innerText)) window.enEspanol.push(cabecera.innerText);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await B.contexto.route("**/logica/i18n-en.js", async (ruta) => { await new Promise((ok) => setTimeout(ok, 1500)); await ruta.continue(); });
  await entrar(b, cuenta);
  await expect(b.getByRole("button", { name: "Settings", exact: true })).toBeVisible({ timeout: ABRE_EN });
  expect(await b.evaluate(() => window.enEspanol)).toEqual([]);
  expect(await b.evaluate(() => document.documentElement.lang)).toBe("en");

  // A, sin conexión, pasa a euskera, que nunca había usado: la app ya lo había traído por su cuenta un rato después de abrirse.
  await A.conConexion(false);
  await a.getByRole("button", { name: /English/ }).click();
  await a.getByRole("button", { name: /Euskara/ }).click();
  await expect(a.getByRole("heading", { name: "Ezarpenak", exact: true })).toBeVisible();
  await A.conConexion(true);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil.idioma, { timeout: LLEGA_EN }).toBe("eu");
  await expect.poll(() => b.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe("eu");

  // C, con el euskera guardado, y su archivo sin contestar: se espera una vez (al arrancar) y no otra en cada pantalla hasta abrir la app.
  const C = await aparatos.abrir("C", { serviceWorkers: "block" });
  const c = await C.pestana();
  await c.addInitScript(() => localStorage.setItem("fooddraft:idioma", "eu"));
  let modo = "cuelga";
  await C.contexto.route("**/logica/i18n-eu.js", (ruta) => {
    if (modo === "cuelga") return undefined;
    return modo === "falla" ? ruta.abort() : ruta.continue();
  });
  await entrar(c, cuenta);
  const desde = Date.now();
  await enLaApp(c);
  expect(Date.now() - desde).toBeLessThan(6000);
  // Y si falla al abrir y luego se puede traer, la app cambia sola, sin tocar nada.
  modo = "falla";
  await c.reload();
  await enLaApp(c);
  modo = "llega";
  await expect.poll(() => c.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe("eu");
  await expect(c.getByRole("button", { name: "Ajustes", exact: true })).toHaveCount(0);

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION, C: [/ERR_FAILED/] } });
});

test("«Antes de empezar» sale en el idioma elegido en otra pestaña; y con la copia de i18n.js de antes, la app abre", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A");
  const a = await A.pestana();
  await a.goto(APP);
  await expect(boton(a, "Iniciar sesión")).toBeVisible({ timeout: ABRE_EN });
  await a.evaluate(() => localStorage.setItem("fooddraft:idioma", "en")); // lo que hace el selector de la política, en otra pestaña
  await boton(a, "Iniciar sesión").click();
  await a.getByPlaceholder("Email").fill(cuenta.email);
  await a.getByPlaceholder("Contraseña").fill(cuenta.clave);
  await boton(a, "Iniciar sesión").click();
  await expect(a.getByText("Before you start").first()).toBeVisible({ timeout: ABRE_EN });
  await expect(a.getByText("Antes de empezar")).toHaveCount(0);

  // El alta, en español y con el i18n.js de cuando los cinco idiomas iban juntos.
  const B = await aparatos.abrir("B", { serviceWorkers: "block" });
  await conI18nDeAntes(B.contexto);
  const b = await B.pestana();
  await entrar(b, cuenta);
  await hacerAlta(b);
  await irA(b, "Ajustes");
  await b.getByRole("button", { name: /Español/ }).click();
  await b.getByRole("button", { name: /English/ }).click();
  await expect(b.getByRole("heading", { name: "Settings", exact: true })).toBeVisible({ timeout: LLEGA_EN });
});

test("«Antes de empezar»: si los textos llegan mientras se rellena, no cambia de idioma a medias", async ({ aparatos }) => {
  const cuenta = await crearCuentaVerificada();
  const A = await aparatos.abrir("A", { serviceWorkers: "block" });
  const a = await A.pestana();
  await a.addInitScript(() => localStorage.setItem("fooddraft:idioma", "en"));
  let soltar;
  const frenado = new Promise((ok) => { soltar = ok; });
  await A.contexto.route("**/logica/i18n-en.js", async (ruta) => { await frenado; await ruta.continue(); });
  await entrar(a, cuenta);
  await expect(a.getByText("Antes de empezar")).toBeVisible({ timeout: ABRE_EN });
  const llega = a.waitForResponse("**/logica/i18n-en.js");
  soltar();
  await llega;
  await a.waitForTimeout(500);
  await a.getByPlaceholder("Ej: 1995").fill("1990");
  await expect(a.getByText("Antes de empezar")).toBeVisible();
  await expect(boton(a, "Cerrar sesión")).toBeVisible();
  await a.getByRole("checkbox", { name: /acepto los términos de uso/ }).check();
  await a.getByRole("checkbox", { name: /datos de salud/ }).check();
  await boton(a, "Continuar").click();
  await expect(a.getByPlaceholder("cm")).toBeVisible({ timeout: ABRE_EN });
  await expect(a.getByRole("button", { name: "Next", exact: true })).toBeVisible(); // ya firmado, en el suyo
});
