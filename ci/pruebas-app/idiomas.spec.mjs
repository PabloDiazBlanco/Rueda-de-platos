// Los textos, un archivo por idioma (documentacion/arquitectura.md), con la app abierta: una cuenta en inglés en un aparato que la estrena (en
// español) no enseña la app en español antes de cambiar, y sin conexión se puede pasar a un idioma que ese aparato no había usado. El cambio
// que llega de otro aparato ya lo mira datos-dos-aparatos.spec.mjs.
import { test, expect, crearCuentaVerificada, entrar, hacerAlta, irA, leerClave, DATOS, LLEGA_EN, ABRE_EN, ERRORES_SIN_CONEXION } from "./ayudas-app.mjs";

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
