// El código publicado ya traducido (documentacion/arquitectura.md, «Publicar ya traducido»). En el repositorio codigo-traducido.json
// está vacío, así que las demás pruebas no lo ven: aquí se rellena como al publicar, con ci/traducir.mjs, y se mira que:
// - la app abre y carga la interfaz sin Babel, y lo pide solo cuando compensa;
// - lo traducido en Node es lo mismo que traduce el navegador;
// - con el archivo mal (viejo, cortado, vacío o sin él), abre igual, con Babel, y nunca ejecuta código que no toca;
// - volver atrás funciona: una traducción mala que ya está en los aparatos deja de usarse.
//
// Valen igual con el interruptor de cargador-ui.js (`USAR_TRADUCIDO`) encendido o apagado: cada prueba lo pone como lo necesita. Si
// no, apagarlo para arreglar algo urgente dejaría «Calidad» en rojo, y el arreglo no se podría publicar.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { vigilarErrores } from "./ayudas.mjs";
import { AQUI, RAIZ, leer, CARGADOR, RUTA_BABEL, VERSION_OPCIONES, ARRANQUE, TODOS, comoScript, abrir, cargarInterfaz, hayBabel, guardado, rutasGuardadas, borrarLoGuardado, conTodoGuardado } from "./ayudas-cargador.mjs";

// En otro proceso, como al publicar: Playwright cambia los módulos que importan sus pruebas, y no sería el mismo camino.
const PUBLICADO = (() => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "traducido-"));
  try {
    const destino = path.join(carpeta, "codigo-traducido.json");
    execFileSync(process.execPath, [path.join(AQUI, "../traducir.mjs"), destino], { env: { ...process.env, RAIZ_APP: RAIZ } });
    return JSON.parse(fs.readFileSync(destino, "utf8")).archivos;
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
})();
const copiaDe = (archivos) => structuredClone(archivos);

function cargadorCon({ encendido = true, version = VERSION_OPCIONES }) {
  const cambiado = CARGADOR
    .replace(/^export const USAR_TRADUCIDO = (?:true|false);$/m, `export const USAR_TRADUCIDO = ${encendido}; // de la prueba`)
    .replace(/^const VERSION_OPCIONES = \d+;$/m, `const VERSION_OPCIONES = ${version}; // de la prueba`);
  if (cambiado.split("; // de la prueba").length !== 3) throw new Error("cargador-ui.js ya no tiene la forma que espera esta prueba");
  return cambiado;
}

// La web: el cargador con el interruptor como se diga y codigo-traducido.json con lo que se diga (null: no está). Se puede llamar
// otra vez, como si se publicara otra cosa. Devuelve las veces que se ha pedido el JSON desde esa vez.
async function publicar(context, { archivos = PUBLICADO, cuerpo = JSON.stringify({ archivos }), colgado = false, ...cargador } = {}) {
  const pedidos = { json: 0 };
  await context.unroute("**/cargador-ui.js");
  await context.unroute("**/codigo-traducido.json");
  await context.route("**/cargador-ui.js", comoScript(cargadorCon(cargador)));
  await context.route("**/codigo-traducido.json", (ruta) => {
    pedidos.json++;
    if (colgado) return undefined; // no contesta nunca
    return cuerpo === null ? ruta.fulfill({ status: 404, body: "" }) : ruta.fulfill({ status: 200, contentType: "application/json", body: cuerpo });
  });
  return pedidos;
}

// Cambia unos archivos de la interfaz (un comentario al final). Devuelve cómo quedaría codigo-traducido.json con ellos, con una marca
// en su código para saber si lo que se guarda ha salido de ahí o de Babel.
async function cambiarArchivos(context, rutas) {
  const archivos = copiaDe(PUBLICADO);
  for (const ruta of rutas) {
    const fuente = leer(ruta) + "\n// cambiado\n";
    await context.route(`**/${ruta}`, (r) => r.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: fuente }));
    archivos[ruta].clave = archivos[ruta].clave.replace(/[0-9a-f]{64}$/, createHash("sha256").update(fuente).digest("hex"));
    archivos[ruta].js += "\n// del JSON";
  }
  return archivos;
}

// Abre y carga la interfaz en una pestaña nueva, y dice si ha hecho falta Babel. Con `espera`, hasta que esté todo guardado.
async function visita(context, { espera = true } = {}) {
  const page = await context.newPage();
  const vigilancia = vigilarErrores(page);
  await abrir(page);
  const enLaBienvenida = await hayBabel(page);
  expect(await cargarInterfaz(page)).toBe("function");
  if (espera) await expect.poll(() => rutasGuardadas(page)).toEqual(TODOS);
  return { page, babel: [enLaBienvenida, await hayBabel(page)], errores: vigilancia.errores };
}
const SIN_BABEL = [false, false];

test.describe("sin service worker, que contestaría él en vez de la prueba", () => {
  test.use({ serviceWorkers: "block" });

  test("lo traducido al publicar es lo mismo que traduce el navegador, archivo por archivo", async ({ context }) => {
    await publicar(context, { cuerpo: "{}" });
    const { page, babel } = await visita(context);
    expect(babel).toEqual([true, true]);
    const delNavegador = Object.fromEntries((await guardado(page)).map(({ ruta, clave, js }) => [ruta, { clave, js }]));
    expect(Object.keys(PUBLICADO).sort()).toEqual(TODOS);
    // Solo los nombres: el código entero de un archivo distinto llenaría el informe.
    expect(TODOS.filter((r) => delNavegador[r].js !== PUBLICADO[r].js || delNavegador[r].clave !== PUBLICADO[r].clave)).toEqual([]);
  });

  test("la primera vez abre sin Babel, con una sola petición, y la siguiente ya no pide nada", async ({ context }) => {
    const pedidos = await publicar(context);
    const { page, babel, errores } = await visita(context);
    expect(babel).toEqual(SIN_BABEL);
    expect(pedidos.json).toBe(1);
    expect(Object.fromEntries((await guardado(page)).map(({ ruta, clave, js }) => [ruta, { clave, js }]))).toEqual(PUBLICADO);
    await page.close();

    const segunda = await visita(context);
    expect(segunda.babel).toEqual(SIN_BABEL);
    expect(pedidos.json).toBe(1);
    expect([...errores, ...segunda.errores]).toEqual([]);
  });

  // Quien abre, ve la bienvenida y entra otro día: ya hay un archivo guardado, y faltan los otros 122.
  test("con solo el arranque guardado, la interfaz se carga sin Babel", async ({ context }) => {
    const pedidos = await publicar(context);
    const primera = await context.newPage();
    await abrir(primera);
    await expect.poll(() => rutasGuardadas(primera)).toEqual([ARRANQUE]);
    await primera.close();
    expect(pedidos.json).toBe(1);

    const page = await context.newPage();
    await abrir(page);
    expect(pedidos.json, "la bienvenida no lo necesita").toBe(1);
    expect(await cargarInterfaz(page)).toBe("function");
    expect(await hayBabel(page)).toBe(false);
    expect(pedidos.json).toBe(2);
  });

  test("sin IndexedDB abre sin Babel, pidiéndolo una vez en cada apertura", async ({ context }) => {
    await context.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
    const pedidos = await publicar(context);
    for (const veces of [1, 2]) {
      const { page, babel } = await visita(context, { espera: false });
      expect(babel).toEqual(SIN_BABEL);
      expect(pedidos.json).toBe(veces);
      await page.close();
    }
  });

  test("tras una publicación pequeña no se pide: lo que cambia lo traduce Babel", async ({ context }) => {
    await publicar(context);
    await (await visita(context)).page.close();
    const cambiados = ["app.jsx", "ui/ajustes/ajustes.jsx", "ui/menu/generando.jsx"];
    const pedidos = await publicar(context, { archivos: await cambiarArchivos(context, cambiados) });
    const { page, babel } = await visita(context);
    expect(babel).toEqual([false, true]);
    expect(pedidos.json).toBe(0);
    await expect.poll(async () => (await guardado(page)).filter((e) => e.clave !== PUBLICADO[e.ruta].clave).map((e) => e.ruta).sort()).toEqual([...cambiados].sort());
    expect((await guardado(page)).filter((e) => e.js.includes("// del JSON"))).toEqual([]);
  });

  test("tras una publicación grande sí se pide, una vez, y casi nada pasa por Babel", async ({ context }) => {
    await publicar(context);
    await (await visita(context)).page.close();
    const cambiados = TODOS.filter((r) => r !== ARRANQUE).slice(0, 20);
    const pedidos = await publicar(context, { archivos: await cambiarArchivos(context, cambiados) });
    const { page } = await visita(context);
    expect(pedidos.json).toBe(1);
    const nuevos = async () => (await guardado(page)).filter((e) => e.clave !== PUBLICADO[e.ruta].clave);
    await expect.poll(async () => (await nuevos()).map((e) => e.ruta).sort()).toEqual([...cambiados].sort());
    // Si Babel llega antes que todas las fuentes, los primeros (hasta el tope, 8) los puede haber traducido él.
    expect((await nuevos()).filter((e) => e.js.includes("// del JSON")).length).toBeGreaterThanOrEqual(cambiados.length - 8);
  });

  // Los primeros esperan a Babel; si mientras tanto se pasa del tope, también ellos salen del JSON, sin traducir ninguno.
  test("si se pasa del tope antes de que llegue Babel, no traduce ninguno", async ({ context }) => {
    await publicar(context);
    await (await visita(context)).page.close();
    const cambiados = TODOS.filter((r) => r !== ARRANQUE).slice(0, 20);
    await publicar(context, { archivos: await cambiarArchivos(context, cambiados) });
    await context.route(`**/${RUTA_BABEL}`, async (ruta) => { await new Promise((r) => setTimeout(r, 3000)); await ruta.continue(); });
    const { page } = await visita(context);
    await expect.poll(async () => (await guardado(page)).filter((e) => e.js.includes("// del JSON")).map((e) => e.ruta).sort()).toEqual([...cambiados].sort());
  });

  test("tras una publicación pequeña, si Babel no llega, se usa lo ya traducido", async ({ context }) => {
    await publicar(context);
    await (await visita(context)).page.close();
    const pedidos = await publicar(context, { archivos: await cambiarArchivos(context, ["app.jsx", "ui/menu/generando.jsx"]) });
    await context.route(`**/${RUTA_BABEL}`, (ruta) => ruta.abort());
    expect((await visita(context)).babel).toEqual(SIN_BABEL);
    expect(pedidos.json).toBe(1);
  });

  test("si codigo-traducido.json no contesta, abre igual, con Babel, y no se espera dos veces", async ({ context }) => {
    const pedidos = await publicar(context, { colgado: true });
    const antes = Date.now();
    const { babel, errores } = await visita(context);
    expect(babel).toEqual([true, true]);
    expect(pedidos.json).toBe(1);
    expect(Date.now() - antes).toBeGreaterThan(10 * 1000);
    expect(errores).toEqual([]);
  });

  // Más de 10 s en total, pero sin parar de llegar: con mala red no hay que dejarlo a medias.
  test("si codigo-traducido.json llega despacio, se espera, sin Babel", async ({ context }) => {
    await publicar(context);
    await context.addInitScript(() => {
      const deVerdad = window.fetch;
      window.fetch = async (url, opciones) => {
        const respuesta = await deVerdad(url, opciones);
        if (!String(url).endsWith("codigo-traducido.json")) return respuesta;
        const bytes = new Uint8Array(await respuesta.arrayBuffer());
        const parte = Math.ceil(bytes.length / 4);
        return new Response(new ReadableStream({
          async start(c) {
            opciones.signal?.addEventListener("abort", () => c.error(opciones.signal.reason));
            for (let i = 0; i < 4; i++) {
              await new Promise((r) => setTimeout(r, 4000));
              c.enqueue(bytes.slice(i * parte, (i + 1) * parte));
            }
            c.close();
          },
        }));
      };
    });
    expect((await visita(context)).babel).toEqual(SIN_BABEL);
  });

  const conCodigo = (js) => () => JSON.stringify({ archivos: { ...PUBLICADO, "app.jsx": { ...PUBLICADO["app.jsx"], js } } });
  const conUnoDeOtraVersion = () => {
    const archivos = copiaDe(PUBLICADO);
    archivos["app.jsx"] = { clave: archivos["app.jsx"].clave.replace(/.$/, (c) => (c === "0" ? "1" : "0")), js: "window.elViejo = true;" };
    return JSON.stringify({ archivos });
  };
  const AVERIAS = [
    ["codigo-traducido.json trae un archivo de otra publicación", conUnoDeOtraVersion, [false, true]],
    ["codigo-traducido.json trae un archivo sin código", conCodigo(undefined), [false, true]],
    ["codigo-traducido.json trae un archivo vacío", conCodigo(""), [false, true]],
    ["codigo-traducido.json llega cortado", () => JSON.stringify({ archivos: PUBLICADO }).slice(0, 5000), [true, true]],
    ["codigo-traducido.json está vacío", () => "", [true, true]],
    ["codigo-traducido.json no es lo que se espera", () => "null", [true, true]],
    ["codigo-traducido.json no está", () => null, [true, true]],
  ];
  for (const [que, cuerpo, conBabel] of AVERIAS) {
    test(`si ${que}, abre igual, con Babel`, async ({ context }) => {
      await publicar(context, { cuerpo: cuerpo() });
      const { page, babel, errores } = await visita(context);
      expect(babel).toEqual(conBabel);
      expect(await page.evaluate(() => window.elViejo), "no se ejecuta el código de otra versión").toBeUndefined();
      expect((await guardado(page)).filter((e) => e.js !== PUBLICADO[e.ruta].js)).toEqual([]);
      expect(errores.filter((e) => !e.includes("codigo-traducido.json"))).toEqual([]);
    });
  }

  // Volver atrás (documentacion/arquitectura.md, «Publicar ya traducido»). La clave es la huella de la fuente, así que una traducción
  // mala se guarda con la clave buena, y se queda.
  const conUnaMala = () => {
    const archivos = copiaDe(PUBLICADO);
    archivos["app.jsx"].js += "\nwindow.laMala = true;";
    return archivos;
  };
  const conOtraVersion = (version) => Object.fromEntries(Object.entries(PUBLICADO).map(([r, { clave, js }]) => [r, { clave: clave.replace(`|opciones-${VERSION_OPCIONES}|`, `|opciones-${version}|`), js }]));
  const seEjecutaLaMala = (page) => page.evaluate(() => !!window.laMala);
  const SALIDAS = [
    ["subir VERSION_OPCIONES, con el fallo arreglado", { encendido: true, archivos: conOtraVersion(VERSION_OPCIONES + 1) }, SIN_BABEL, 1],
    ["apagar el interruptor y subir VERSION_OPCIONES", { encendido: false, archivos: conUnaMala() }, [true, true], 0],
  ];
  for (const [que, cambio, conBabel, veces] of SALIDAS) {
    test(`una traducción mala ya guardada deja de usarse al ${que}`, async ({ context }) => {
      await publicar(context, { archivos: conUnaMala() });
      const mala = await visita(context);
      expect(await seEjecutaLaMala(mala.page)).toBe(true);
      await mala.page.close();

      // Publicar solo el archivo vacío no basta.
      await publicar(context, { cuerpo: "{}" });
      const vacia = await visita(context);
      expect(await seEjecutaLaMala(vacia.page)).toBe(true);
      await vacia.page.close();

      const pedidos = await publicar(context, { ...cambio, version: VERSION_OPCIONES + 1 });
      const buena = await visita(context);
      expect(await seEjecutaLaMala(buena.page)).toBe(false);
      expect(buena.babel).toEqual(conBabel);
      expect(pedidos.json).toBe(veces);
      await expect.poll(async () => (await guardado(buena.page)).filter((e) => !e.clave.includes(`|opciones-${VERSION_OPCIONES + 1}|`)).length).toBe(0);
      await buena.page.close();

      const despues = await visita(context);
      expect(await seEjecutaLaMala(despues.page)).toBe(false);
      expect(despues.babel).toEqual(SIN_BABEL);
      expect(pedidos.json).toBe(veces);
    });
  }

  test("con el interruptor apagado no se pide ni la primera vez, y traduce Babel", async ({ context }) => {
    const pedidos = await publicar(context, { encendido: false });
    expect((await visita(context)).babel).toEqual([true, true]);
    expect(pedidos.json).toBe(0);
  });
});

test("sin conexión: abre sin Babel con lo guardado, y con el Babel del aparato si se ha perdido", async ({ context, browserName }) => {
  test.skip(browserName !== "chromium", "las pruebas con el service worker corren solo en Chromium");
  await publicar(context);
  const page = await conTodoGuardado(context);
  expect(await hayBabel(page), "la primera vez, sin Babel").toBe(false);
  // Recargada con el service worker ya al mando: así tiene también lo que la primera carga pidió antes que él.
  await abrir(page);
  // Lo que contesta la prueba llegaría también sin conexión.
  await context.unrouteAll();
  await context.setOffline(true);
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  expect(await hayBabel(page)).toBe(false);

  await page.goto("./manifest.json");
  await borrarLoGuardado(page);
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  expect(await hayBabel(page)).toBe(true);
});
