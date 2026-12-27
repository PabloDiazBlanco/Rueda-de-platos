// Los textos de cada idioma, en su archivo (logica/i18n.js y logica/i18n-<idioma>.js; documentacion/arquitectura.md, «Los textos, un
// archivo por idioma»). Lo que validacion/ no puede ver, porque los carga todos al empezar: qué se pide para pintar la primera pantalla, qué
// pasa si un archivo tarda o no llega, y que sin conexión se pueda cambiar de idioma. Sin sesión, como arranque.spec.mjs.
import { test, expect } from "@playwright/test";
import { vigilarErrores, conI18nDeAntes } from "./ayudas.mjs";

const ENTRAR = { es: "Iniciar sesión", en: "Sign in", ca: "Inicia la sessió", eu: "Hasi saioa" };
const TITULO = { es: /^Política de privacidad —/, en: /^Privacy policy —/, ca: /^Política de privacitat —/ };

const conIdioma = (context, idioma) => context.addInitScript((id) => {
  if (!localStorage.getItem("fooddraft:idioma")) localStorage.setItem("fooddraft:idioma", id);
}, idioma);
// Los idiomas que pide la página, en orden. Sin service worker: el suyo los pide todos al instalarse, y taparía lo que pide ella.
function apuntarPedidos(page) {
  const pedidos = [];
  page.on("request", (p) => {
    const m = p.url().match(/\/logica\/i18n-(\w+)\.js$/);
    if (m && !pedidos.includes(m[1])) pedidos.push(m[1]);
  });
  return pedidos;
}
const boton = (page, idioma) => page.getByRole("button", { name: ENTRAR[idioma], exact: true });
// En la bienvenida, el botón se llama como el idioma; en las páginas legales, con sus dos letras.
const NOMBRE = { en: /^(English|EN)$/, ca: /^(Català|CA)$/, eu: /^(Euskara|EU)$/ };
const elegir = (page, idioma) => page.getByRole("button", { name: NOMBRE[idioma] });

test.describe("sin service worker", () => {
  test.use({ serviceWorkers: "block" });

  test("para la primera pantalla solo se pide el idioma de la persona, y el español", async ({ browser, baseURL }) => {
    for (const [idioma, esperados] of [["es", ["es"]], ["en", ["en", "es"]], ["eu", ["es", "eu"]]]) {
      const context = await browser.newContext({ baseURL, serviceWorkers: "block" });
      await conIdioma(context, idioma);
      const page = await context.newPage();
      const pedidos = apuntarPedidos(page);
      // Todo lo que se llega a pintar: con otro idioma, nada puede salir antes en español.
      await page.addInitScript(() => {
        window.pintado = [];
        new MutationObserver(() => {
          const raiz = document.getElementById("root");
          if (raiz && !raiz.querySelector(":scope > .marcador-arranque") && raiz.innerText.trim()) window.pintado.push(raiz.innerText);
        }).observe(document, { childList: true, subtree: true, characterData: true });
      });
      await page.goto("./index.html");
      await expect(boton(page, idioma)).toBeVisible({ timeout: 60000 });
      expect([...pedidos].sort(), idioma).toEqual(esperados);
      if (idioma !== "es") expect((await page.evaluate(() => window.pintado)).filter((x) => /Iniciar sesión|Cargando/.test(x))).toEqual([]);
      await context.close();
    }
  });

  test("al cambiar de idioma, la pantalla espera a sus textos y manda el último elegido", async ({ page, context }) => {
    await conIdioma(context, "es");
    let soltar;
    const frenado = new Promise((ok) => { soltar = ok; });
    await page.route("**/logica/i18n-en.js", async (ruta) => { await frenado; await ruta.continue(); });
    const errores = vigilarErrores(page).errores;

    for (const [ruta, visible] of [
      ["./index.html", (idioma) => boton(page, idioma)],
      ["./privacidad.html", (idioma) => page.getByRole("heading", { level: 1, name: TITULO[idioma] })],
    ]) {
      await page.goto(ruta);
      await expect(visible("es")).toBeVisible({ timeout: 60000 });
      await elegir(page, "en").click();
      await expect(visible("es")).toBeVisible();
      await elegir(page, "ca").click();
      await expect(visible("ca")).toBeVisible();
      if (ruta === "./privacidad.html") soltar();
      await page.waitForTimeout(500);
      await expect(visible("ca")).toBeVisible();
      await page.evaluate(() => localStorage.setItem("fooddraft:idioma", "es"));
    }
    expect(errores.filter((e) => !/app-?check|recaptcha/i.test(e))).toEqual([]);
  });

  test("recién publicada, con la copia de i18n.js de antes, la app y las páginas legales abren y cambian de idioma", async ({ page, context }) => {
    await conIdioma(context, "en");
    await conI18nDeAntes(page);
    await page.goto("./index.html");
    await expect(boton(page, "en")).toBeVisible({ timeout: 60000 });
    await elegir(page, "ca").click();
    await expect(boton(page, "ca")).toBeVisible();
    for (const legal of ["./privacidad.html", "./terminos.html"]) {
      await page.goto(legal);
      await expect(page.locator("html")).toHaveAttribute("lang", "ca");
      await elegir(page, "eu").click();
      await expect(page.locator("html")).toHaveAttribute("lang", "eu");
      await elegir(page, "ca").click();
    }
  });

  test("si el archivo no contesta, la app abre en español, y cambia sola cuando llega", async ({ page, context }) => {
    await conIdioma(context, "en");
    let soltar;
    const frenado = new Promise((ok) => { soltar = ok; });
    await page.route("**/logica/i18n-en.js", async (ruta) => { await frenado; await ruta.continue(); });
    const legal = await context.newPage();
    await legal.route("**/logica/i18n-en.js", async (ruta) => { await frenado; await ruta.continue(); });
    await Promise.all([page.goto("./index.html", { waitUntil: "commit" }), legal.goto("./privacidad.html", { waitUntil: "commit" })]);
    await expect(boton(page, "es")).toBeVisible({ timeout: 60000 });
    const titulo = (idioma) => legal.getByRole("heading", { level: 1, name: TITULO[idioma] });
    await expect(titulo("es")).toBeVisible();
    await expect.poll(() => legal.evaluate(() => [...document.querySelectorAll("[data-i18n-html]")].every((el) => el.innerHTML.trim().length > 0)), { timeout: 15000 }).toBe(true);
    soltar();
    await expect(boton(page, "en")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(titulo("en")).toBeVisible();
  });

  test("si los textos fallan al abrir, al pulsar ese mismo idioma se vuelven a pedir", async ({ page, context }) => {
    await conIdioma(context, "en");
    let falla = true;
    await page.route("**/logica/i18n-en.js", (ruta) => (falla ? ruta.abort() : ruta.continue()));
    await page.goto("./index.html");
    await expect(boton(page, "es")).toBeVisible({ timeout: 60000 });
    falla = false;
    await elegir(page, "en").click();
    await expect(boton(page, "en")).toBeVisible();
  });

  test("si la petición falla, la siguiente vuelve a tener su plazo entero", async ({ page, context }) => {
    await conIdioma(context, "es");
    let falla = true;
    await page.route("**/logica/i18n-en.js", async (ruta) => {
      if (falla) return ruta.abort();
      await new Promise((ok) => setTimeout(ok, 300));
      return ruta.continue();
    });
    await page.goto("./privacidad.html");
    const traer = (tope) => page.evaluate(async (ms) => (await import("i18n")).cargarIdiomaConTope("en", ms), tope);
    expect(await traer(200)).toBe(false);
    await page.waitForTimeout(400); // el plazo de la primera ya ha vencido
    falla = false;
    expect(await traer(10000)).toBe(true);
  });

  test("si los textos no llegan, la página sale en español y no se queda a medias", async ({ page, context }) => {
    await conIdioma(context, "en");
    await page.route("**/logica/i18n-en.js", (ruta) => ruta.abort());
    await page.goto("./index.html");
    await expect(boton(page, "es")).toBeVisible({ timeout: 60000 });
    await elegir(page, "ca").click();
    await expect(boton(page, "ca")).toBeVisible();
    await page.evaluate(() => localStorage.setItem("fooddraft:idioma", "en"));
    await page.goto("./privacidad.html");
    await expect(page.getByRole("heading", { level: 1, name: TITULO.es })).toBeVisible();
    expect(await page.evaluate(() => [...document.querySelectorAll("[data-i18n-html]")].every((el) => el.innerHTML.trim().length > 0))).toBe(true);
  });
});

test("sin conexión se puede cambiar a un idioma que no se había usado nunca", async ({ page, context }) => {
  await conIdioma(context, "es");
  await page.goto("./index.html");
  await expect(boton(page, "es")).toBeVisible({ timeout: 60000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  await context.setOffline(true);
  await page.reload();
  await expect(boton(page, "es")).toBeVisible({ timeout: 60000 });
  for (const idioma of ["eu", "en", "ca"]) {
    await elegir(page, idioma).click();
    await expect(boton(page, idioma)).toBeVisible();
  }
});
