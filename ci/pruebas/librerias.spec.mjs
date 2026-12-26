// Las librerías copiadas en librerias/ y el service worker que las guarda (documentacion/arquitectura.md, «Las librerías» y
// «Service worker»). Lo que ninguna otra prueba ve, porque las demás abren siempre un navegador sin nada guardado:
// - abrir con copias de antes en el aparato: las de cuando venían de otras webs, las de otra versión y un adaptador viejo. Es
//   el fallo que obligó a separar adaptadores/ de librerias/: con un adaptador viejo la pantalla se queda en blanco;
// - abrir cuando falta justo la copia que hace falta (el día que se cambia de versión, en la primera apertura manda todavía
//   el service worker de antes, que no la conoce), y que una respuesta mala no se quede guardada para siempre;
// - abrir sin conexión, también después de que el servidor haya contestado con un error en un archivo nuestro.
// Sin sesión y sin Firebase, como arranque.spec.mjs. La bienvenida no usa iconos, así que además se carga la interfaz entera con
// `cargarApp`, que es lo que hace la app al entrar.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import { vigilarErrores } from "./ayudas.mjs";

const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SW = fs.readFileSync(path.join(RAIZ, "sw.js"), "utf8");
const CACHE_NAME = SW.match(/const CACHE_NAME = "([^"]+)"/)[1];
const LIBRERIAS = [...SW.match(/const LIBRERIAS = \[([\s\S]*?)\];/)[1].matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]).sort();
const REACT_DOM = LIBRERIAS.find((r) => r.includes("/react-dom."));

const bienvenida = (page) => page.waitForFunction(() => {
  const raiz = document.getElementById("root");
  return !!raiz && !raiz.querySelector(":scope > .marcador-arranque") && raiz.innerText.trim().length > 0;
}, null, { timeout: 60 * 1000 });

// La interfaz entera, y un icono de los que llegan a cada pantalla (`undefined` si el adaptador no los trae).
const cargarInterfaz = (page) => page.evaluate(async () => {
  const { cargarApp } = await import("cargador-ui");
  const { piezas } = await import("lucide-react");
  const app = await cargarApp();
  return { app: typeof app.default, icono: typeof piezas.ChevronDown };
});
const CARGADA = { app: "function", icono: "object" };

// Lo guardado en el aparato: { nombre de la caché: [rutas desde la raíz de la app, o la dirección entera si es de otra web] }.
const guardado = (page) => page.evaluate(async () => {
  const todo = {};
  for (const nombre of (await caches.keys()).sort()) {
    const peticiones = await (await caches.open(nombre)).keys();
    todo[nombre] = peticiones.map(({ url }) => url.replace(`${location.origin}/`, "")).sort();
  }
  return todo;
});

// Abre la app y espera a que el service worker mande. Se instala al acabar de cargar la página, y para entonces ya tiene
// guardado todo (la instalación espera a las librerías).
async function conServiceWorker(context) {
  const page = await context.newPage();
  await page.goto("./index.html");
  await bienvenida(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60 * 1000 });
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active.state)).toBe("activated");
  return page;
}

test("con copias de antes en el aparato: abre, borra las que ya no se usan y guarda las de ahora", async ({ context }) => {
  // Lo que tiene hoy el aparato de alguien: la caché de los CDN, la de una versión anterior de la app y otra versión de React.
  const antes = await context.newPage();
  await antes.goto("./manifest.json");
  await antes.evaluate(async () => {
    const poner = async (nombre, url) => (await caches.open(nombre)).put(url, new Response("throw new Error('una copia vieja');", { headers: { "Content-Type": "text/javascript" } }));
    await poner("fooddraft-cdn-v2", "https://esm.sh/react@18.3.1");
    await poner("fooddraft-v1", "adaptadores/react.js");
    await poner("fooddraft-librerias", "librerias/react-17.0.0/react.production.min.js");
  });
  await antes.close();

  const page = await conServiceWorker(context);
  const cajas = await guardado(page);
  expect(Object.keys(cajas)).toEqual(["fooddraft-librerias", CACHE_NAME]);
  expect(cajas["fooddraft-librerias"]).toEqual(LIBRERIAS);
  expect(cajas[CACHE_NAME].filter((r) => r.startsWith("librerias/"))).toEqual([]);
});

test("con un adaptador viejo guardado: se usa el de ahora, y las librerías salen del aparato sin preguntar", async ({ context }) => {
  await (await conServiceWorker(context)).close();
  const page = await context.newPage();
  await page.goto("./manifest.json");
  await page.evaluate(async (nombre) => {
    const cache = await caches.open(nombre);
    for (const ruta of ["adaptadores/react.js", "adaptadores/lucide-react.js"]) {
      await cache.put(ruta, new Response("export const piezas = {}; export default {};", { headers: { "Content-Type": "text/javascript" } }));
    }
  }, CACHE_NAME);

  // Las peticiones que salen de verdad a la red son las del service worker; las de la página las contesta él.
  const aLaRed = [];
  context.on("request", (p) => { if (p.serviceWorker()) aLaRed.push(new URL(p.url()).pathname); });
  const vigilancia = vigilarErrores(page);
  await page.goto("./index.html");
  await bienvenida(page);
  expect(await cargarInterfaz(page)).toEqual(CARGADA);
  expect(vigilancia.errores).toEqual([]);
  expect(aLaRed, "el service worker ha preguntado por los adaptadores").toEqual(expect.arrayContaining(["/adaptadores/react.js", "/adaptadores/lucide-react.js"]));
  expect(aLaRed.filter((r) => r.includes("/librerias/")), "librerías pedidas a la red teniéndolas guardadas").toEqual([]);
});

test("sin la copia que hace falta: la pide a la red y la guarda; si la red contesta mal, no se queda guardado", async ({ context }) => {
  await (await conServiceWorker(context)).close();
  const page = await context.newPage();
  const quitar = async () => {
    await page.goto("./manifest.json");
    expect(await page.evaluate(async (ruta) => (await caches.open("fooddraft-librerias")).delete(ruta), REACT_DOM)).toBe(true);
  };
  const estaGuardada = async () => (await guardado(page))["fooddraft-librerias"].includes(REACT_DOM);

  // Un 503, y una página de error que contesta 200: la app no puede arrancar, pero la vez siguiente sí.
  await quitar();
  const malas = [{ status: 503, contentType: "text/javascript", body: "" }, { status: 200, contentType: "text/html", body: "<p>Vuelve luego</p>" }];
  for (const mala of malas) {
    let pedidas = 0;
    await context.route(`**/${REACT_DOM}`, (ruta) => { pedidas++; return ruta.fulfill(mala); });
    await page.goto("./index.html");
    await expect.poll(() => pedidas, { message: `la respuesta mala (${mala.status}) ha llegado a pedirse` }).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect(await estaGuardada(), `una respuesta mala (${mala.status}, ${mala.contentType}) no se guarda`).toBe(false);
    await context.unroute(`**/${REACT_DOM}`);
  }

  const vigilancia = vigilarErrores(page);
  await page.goto("./index.html");
  await bienvenida(page);
  await expect.poll(estaGuardada).toBe(true);
  expect(vigilancia.errores).toEqual([]);
});

test("sin conexión: abre y carga la interfaz con lo guardado", async ({ context }) => {
  await (await conServiceWorker(context)).close();
  await context.setOffline(true);
  const page = await context.newPage();
  const vigilancia = vigilarErrores(page);
  await page.goto("./index.html");
  await bienvenida(page);
  expect(await cargarInterfaz(page)).toEqual(CARGADA);
  // Lo ya traducido no se guarda para abrir sin conexión: si no llega, traduce el Babel del aparato.
  expect(vigilancia.errores.filter((e) => !/ERR_INTERNET_DISCONNECTED|codigo-traducido\.json/.test(e))).toEqual([]);
});

test("un error del servidor en un archivo nuestro no borra la copia buena; lo nuevo y correcto, sí la sustituye", async ({ context }) => {
  await (await conServiceWorker(context)).close();
  const page = await context.newPage();
  // Un adaptador, porque sin él no hay React: con el error guardado, la app no abriría sin conexión. El otro, uno que ha cambiado.
  const NUEVO = fs.readFileSync(path.join(RAIZ, "logica/comun.js"), "utf8") + "\n// lo nuevo";
  await context.route("**/adaptadores/react.js", (ruta) => ruta.fulfill({ status: 503, contentType: "text/html", body: "Vuelve luego" }));
  await context.route("**/logica/comun.js", (ruta) => ruta.fulfill({ status: 200, contentType: "text/javascript", body: NUEVO }));
  await page.goto("./manifest.json");
  const estados = await page.evaluate(() => Promise.all(["adaptadores/react.js", "logica/comun.js"].map(async (r) => (await fetch(r)).status)));
  expect(estados, "la página recibe lo que contesta el servidor").toEqual([503, 200]);
  const deLaCopia = (ruta) => page.evaluate(async (r) => (await caches.match(r)).text(), ruta);
  await expect.poll(() => deLaCopia("logica/comun.js")).toBe(NUEVO);
  await page.waitForTimeout(500);
  expect(await deLaCopia("adaptadores/react.js")).toContain("export default React");

  await context.unrouteAll();
  await context.setOffline(true);
  await page.goto("./index.html");
  await bienvenida(page);
  expect(await cargarInterfaz(page)).toEqual(CARGADA);
});
