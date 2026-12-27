// Los textos, un archivo por idioma (documentacion/arquitectura.md), con la app abierta: una cuenta en inglés en un aparato que la estrena (en
// español) no enseña la app en español antes de cambiar, y sin conexión se puede pasar a un idioma que ese aparato no había usado. El cambio
// que llega de otro aparato ya lo mira datos-dos-aparatos.spec.mjs. Y dos huecos que encontró la revisión: el idioma cambiado en otra pestaña antes de
// firmar, y la copia de i18n.js de antes, recién publicada la app.
import { test, expect, APP, boton, crearCuentaVerificada, entrar, hacerAlta, irA, leerClave, DATOS, LLEGA_EN, ABRE_EN, ERRORES_SIN_CONEXION } from "./ayudas-app.mjs";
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
  await expect(a.getByRole("heading", { name: "Your account", exact: true })).toBeVisible({ timeout: LLEGA_EN });
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil.idioma, { timeout: LLEGA_EN }).toBe("en");

  // B estrena la cuenta: su navegador está en español. Los textos en inglés tardan, y aun así la app no sale antes en español.
  const B = await aparatos.abrir("B");
  const b = await B.pestana();
  await b.addInitScript(() => {
    window.enEspanol = [];
    new MutationObserver(() => {
      const cabecera = document.querySelector("header, h1");
      if (cabecera && /Tu recetario/.test(cabecera.innerText)) window.enEspanol.push(cabecera.innerText);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await B.contexto.route("**/logica/i18n-en.js", async (ruta) => { await new Promise((ok) => setTimeout(ok, 1500)); await ruta.continue(); });
  await entrar(b, cuenta);
  await expect(b.getByRole("button", { name: "Open menu" })).toBeVisible({ timeout: ABRE_EN });
  expect(await b.evaluate(() => window.enEspanol)).toEqual([]);
  expect(await b.evaluate(() => document.documentElement.lang)).toBe("en");

  // A, sin conexión, pasa a euskera, que nunca había usado: la app ya lo había traído por su cuenta un rato después de abrirse.
  await A.conConexion(false);
  await a.getByRole("button", { name: /English/ }).click();
  await a.getByRole("button", { name: /Euskara/ }).click();
  await expect(a.getByRole("heading", { name: "Zure kontua", exact: true })).toBeVisible();
  await A.conConexion(true);
  await expect.poll(async () => (await leerClave(cuenta.uid, DATOS)).perfil.idioma, { timeout: LLEGA_EN }).toBe("eu");
  await expect.poll(() => b.evaluate(() => document.documentElement.lang), { timeout: LLEGA_EN }).toBe("eu");

  await aparatos.comprobarAlFinal({ admitidos: { A: ERRORES_SIN_CONEXION } });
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
  await expect(b.getByRole("heading", { name: "Your account", exact: true })).toBeVisible({ timeout: LLEGA_EN });
});
