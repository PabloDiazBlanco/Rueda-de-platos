// Ayudas de las pruebas de cargador-ui.js (babel.spec.mjs y traducido.spec.mjs): abrir la app y cargar la interfaz, si se ha
// cargado Babel y qué hay guardado ya traducido en el aparato. No es una prueba.
//
// «Sin Babel» es que no exista `window.Babel`. En la red no se puede mirar sin más: el service worker lo descarga al instalarse,
// para poder abrir sin conexión.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

export const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "../..");
export const leer = (ruta) => fs.readFileSync(path.join(RAIZ, ruta), "utf8");

export const CARGADOR = leer("cargador-ui.js");
export const RUTA_BABEL = CARGADOR.match(/^export const RUTA_BABEL = "([^"]+)";$/m)[1];
export const VERSION_OPCIONES = Number(CARGADOR.match(/^const VERSION_OPCIONES = (\d+);$/m)[1]);
export const ARRANQUE = "auth-bootstrap.jsx";
// Los archivos que se traducen: el arranque, app.jsx y los de ui/.
export const TODOS = [ARRANQUE, "app.jsx", ...JSON.parse(leer("ui/archivos.json"))].sort();

export const comoScript = (body) => (ruta) => ruta.fulfill({ status: 200, contentType: "text/javascript; charset=utf-8", body });

export async function abrir(page) {
  await page.goto("./index.html");
  await page.waitForFunction(() => {
    const raiz = document.getElementById("root");
    return !!raiz && !raiz.querySelector(":scope > .marcador-arranque") && raiz.innerText.trim().length > 0;
  }, null, { timeout: 60 * 1000 });
}
export const cargarInterfaz = (page) => page.evaluate(async () => typeof (await (await import("cargador-ui")).cargarApp()).default);
export const hayBabel = (page) => page.evaluate(() => typeof window.Babel !== "undefined");

// Lo guardado en el aparato, tal cual: [{ ruta, clave, js }].
export const guardado = (page) => page.evaluate(() => new Promise((ok, mal) => {
  const abierta = indexedDB.open("fooddraft-codigo-transformado", 1);
  abierta.onupgradeneeded = () => abierta.result.createObjectStore("codigo", { keyPath: "ruta" });
  abierta.onerror = () => mal(abierta.error);
  abierta.onsuccess = () => {
    const db = abierta.result;
    const todo = db.transaction("codigo").objectStore("codigo").getAll();
    todo.onsuccess = () => { db.close(); ok(todo.result); };
    todo.onerror = () => { db.close(); mal(todo.error); };
  };
}));
export const clavesGuardadas = async (page) => Object.fromEntries((await guardado(page)).map((e) => [e.ruta, e.clave]));
export const rutasGuardadas = async (page) => Object.keys(await clavesGuardadas(page)).sort();

export const borrarLoGuardado = (page) => page.evaluate(() => new Promise((ok, mal) => {
  const r = indexedDB.deleteDatabase("fooddraft-codigo-transformado");
  r.onsuccess = ok;
  r.onerror = r.onblocked = mal;
}));

// Una pestaña que ha abierto la app, cargado la interfaz y guardado lo traducido, con el service worker ya al mando.
export async function conTodoGuardado(context) {
  const page = await context.newPage();
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  await expect.poll(() => rutasGuardadas(page)).toEqual(TODOS);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60 * 1000 });
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active.state)).toBe("activated");
  return page;
}
