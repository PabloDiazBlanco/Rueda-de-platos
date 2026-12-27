// Babel, solo si hace falta (documentacion/arquitectura.md, «Cómo se carga la interfaz»). Traducir la app es lo que más tarda al
// abrirla, así que lo traducido se guarda en el aparato y, mientras nada cambie, Babel no se carga. Si eso dejara de funcionar,
// la app abriría igual, más despacio y sin ningún error: por eso se mira aquí.
// - al reabrir, ni la bienvenida ni la interfaz cargan Babel, tampoco sin conexión;
// - las mezclas de una publicación: la página de antes con el cargador de ahora, y al revés, también con el cargador viejo
//   que da el service worker cuando se corta esa petición;
// - lo que no se debe guardar (lo traducido con otro Babel) y lo que tiene que volver a intentarse (Babel, si se corta);
// - lo que guardó el cargador de antes sigue valiendo, y una caché que no contesta no deja la app sin abrir.
//
// Aquí codigo-traducido.json está vacío, como en el repositorio: con él relleno, traducido.spec.mjs.
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { vigilarErrores } from "./ayudas.mjs";
import { AQUI, leer, RUTA_BABEL, VERSION_OPCIONES, ARRANQUE, TODOS, comoScript, abrir, cargarInterfaz, hayBabel, clavesGuardadas, rutasGuardadas, borrarLoGuardado, conTodoGuardado } from "./ayudas-cargador.mjs";

// El cargador tal como se publicó hasta diciembre de 2026 (commit 7ca5fa9), sin tocar: exige que Babel ya esté en la página.
const CARGADOR_DE_ANTES = fs.readFileSync(path.join(AQUI, "cargador-ui-de-antes.txt"), "utf8");
// La página de entonces: la de ahora con sus dos etiquetas. No es una copia para que el importmap no se quede viejo.
const PAGINA_DE_ANTES = (() => {
  const conBabel = leer("index.html").replace("</head>", `<script defer src="${RUTA_BABEL}"></script>\n</head>`);
  const pagina = conBabel.replace(/<script type="module">[\s\S]*?<\/script>/, `<script type="text/babel" data-type="module" data-presets="react" src="${ARRANQUE}"></script>`);
  if (pagina === conBabel || !pagina.includes(`defer src="${RUTA_BABEL}"`)) throw new Error("index.html ya no tiene la forma que espera esta prueba");
  return pagina;
})();
const comoPagina = (body) => (ruta) => ruta.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body });

test("al reabrir no se carga Babel, ni en la bienvenida ni en la interfaz, y el arranque sigue guardado", async ({ context }) => {
  await (await conTodoGuardado(context)).close();
  // Dos veces: si la limpieza de la caché se llevara el arranque, la primera iría bien y fallaría la segunda.
  for (const vez of ["segunda", "tercera"]) {
    const page = await context.newPage();
    const vigilancia = vigilarErrores(page);
    const pedido = [];
    page.on("request", (p) => { if (p.url().includes("babel")) pedido.push(p.url()); });
    await abrir(page);
    expect(await hayBabel(page), `${vez} vez: la bienvenida ha cargado Babel`).toBe(false);
    expect(await cargarInterfaz(page)).toBe("function");
    expect(await hayBabel(page), `${vez} vez: la interfaz ha cargado Babel`).toBe(false);
    expect(pedido, `${vez} vez: la página ha pedido Babel`).toEqual([]);
    // Un momento, porque la caché se limpia en segundo plano.
    await page.waitForTimeout(500);
    expect(await rutasGuardadas(page)).toEqual(TODOS);
    expect(vigilancia.errores).toEqual([]);
    await page.close();
  }
});

test("si cambia un archivo se traduce solo ese, y la vez siguiente ya no hace falta Babel", async ({ context }) => {
  await (await conTodoGuardado(context)).close();
  await context.route(`**/${ARRANQUE}`, async (ruta) => ruta.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: leer(ARRANQUE) + "\nwindow.arranqueNuevo = true;\n" }));
  for (const babel of [true, false]) {
    const page = await context.newPage();
    const antes = babel && (await page.goto("./manifest.json"), await clavesGuardadas(page));
    await abrir(page);
    expect(await page.evaluate(() => window.arranqueNuevo), "se ejecuta el archivo nuevo, no el guardado").toBe(true);
    expect(await hayBabel(page)).toBe(babel);
    if (babel) {
      await expect.poll(async () => Object.entries(await clavesGuardadas(page)).filter(([r, clave]) => antes[r] !== clave).map(([r]) => r)).toEqual([ARRANQUE]);
    }
    await page.close();
  }
});

test("sin conexión: abre sin Babel con lo guardado, y con el Babel del aparato si se ha perdido", async ({ context }) => {
  const page = await conTodoGuardado(context);
  // Recargada con el service worker ya al mando: así tiene también lo que la primera carga pidió antes que él.
  await abrir(page);
  await context.setOffline(true);
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  expect(await hayBabel(page)).toBe(false);

  await page.goto("./manifest.json");
  // Se mira aparte porque el navegador podría tenerlo también en su propia caché, y la prueba pasaría sin el service worker.
  expect(await page.evaluate(async (ruta) => !!(await (await caches.open("fooddraft-librerias")).match(ruta)), RUTA_BABEL)).toBe(true);
  await borrarLoGuardado(page);
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  expect(await hayBabel(page)).toBe(true);
});

test("la página de antes con el cargador de ahora: abre, y lo que se guarda sirve después", async ({ context }) => {
  await context.route("**/index.html", comoPagina(PAGINA_DE_ANTES));
  const page = await context.newPage();
  const vigilancia = vigilarErrores(page);
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  // El arranque no: esa página lo traduce por su cuenta.
  await expect.poll(() => rutasGuardadas(page)).toEqual(TODOS.filter((r) => r !== ARRANQUE));

  await context.unroute("**/index.html");
  await abrir(page);
  await page.close();
  const otra = await context.newPage();
  await abrir(otra);
  expect(await cargarInterfaz(otra)).toBe("function");
  expect(await hayBabel(otra)).toBe(false);
  expect(vigilancia.errores).toEqual([]);
});

// Con una pantalla de verdad, que lleva iconos: el cargador de a68cc52 en adelante los entiende, y uno anterior no.
test("la página de ahora con un cargador de antes: abre y pinta la interfaz, y lo que ese guardó vale para el de ahora", async ({ context }) => {
  await context.route("**/cargador-ui.js", comoScript(CARGADOR_DE_ANTES));
  const page = await context.newPage();
  const vigilancia = vigilarErrores(page);
  await abrir(page);
  expect(await page.evaluate(async () => typeof (await import("cargador-ui")).asegurarBabel), "es el de antes").toBe("undefined");
  expect(await cargarInterfaz(page)).toBe("function");
  // El arranque no: el de antes lo borra al limpiar.
  await expect.poll(() => rutasGuardadas(page)).toEqual(TODOS.filter((r) => r !== ARRANQUE));
  const deAntes = await clavesGuardadas(page);
  await page.evaluate(async () => {
    const [{ default: React }, { createRoot }, { cargarApp }] = await Promise.all(["react", "react-dom/client", "cargador-ui"].map((n) => import(n)));
    const { SeccionLicencias } = await cargarApp({ entrada: "ui/ajustes/licencias.jsx" });
    const caja = document.body.appendChild(document.createElement("div"));
    caja.id = "caja";
    createRoot(caja).render(React.createElement(SeccionLicencias, { idioma: "es" }));
  });
  await expect(page.locator("#caja button svg")).toBeVisible();

  // Si el de ahora calculara otra clave, cada móvil lo traduciría todo otra vez al llegarle, sin ningún error.
  await context.unroute("**/cargador-ui.js");
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  // Solo puede cambiar VERSION_OPCIONES, si se ha subido a propósito (el de antes tenía la 1).
  const esperadas = Object.fromEntries(Object.entries(deAntes).map(([r, clave]) => [r, clave.replace("|opciones-1|", `|opciones-${VERSION_OPCIONES}|`)]));
  await expect.poll(() => clavesGuardadas(page)).toEqual({ ...esperadas, [ARRANQUE]: expect.any(String) });
  expect(vigilancia.errores).toEqual([]);
});

// Lo que le pasa a quien no ha abierto la app desde antes de publicarse esto y, al abrirla, se le corta justo esa petición
// (revisión del diseño, I1).
test("se corta la petición del cargador y el service worker da uno de antes: abre, también sin conexión, y se arregla al volver", async ({ context }) => {
  const page = await conTodoGuardado(context);
  await abrir(page);
  await page.goto("./manifest.json");
  await page.evaluate(async (viejo) => {
    const nombre = (await caches.keys()).find((n) => /^fooddraft-v\d+$/.test(n));
    await (await caches.open(nombre)).put("cargador-ui.js", new Response(viejo, { headers: { "Content-Type": "text/javascript" } }));
  }, CARGADOR_DE_ANTES);
  const esElDeAntes = () => page.evaluate(async () => !(await import("cargador-ui")).asegurarBabel);

  await context.route("**/cargador-ui.js", (ruta) => ruta.abort());
  await abrir(page);
  expect(await esElDeAntes()).toBe(true);
  expect(await cargarInterfaz(page)).toBe("function");

  await context.setOffline(true);
  await abrir(page);
  expect(await esElDeAntes()).toBe(true);
  expect(await cargarInterfaz(page)).toBe("function");

  await context.setOffline(false);
  await context.unroute("**/cargador-ui.js");
  await abrir(page);
  expect(await esElDeAntes()).toBe(false);
});

test("lo traducido con otro Babel (el de una página de antes) se usa, pero no se guarda", async ({ page }) => {
  await page.route("**/index.html", comoPagina(PAGINA_DE_ANTES));
  await page.route(`**/${RUTA_BABEL}`, comoScript(leer(RUTA_BABEL) + '\n;Babel.version = "7.0.0";'));
  await abrir(page);
  expect(await page.evaluate(() => window.Babel.version)).toBe("7.0.0");
  expect(await cargarInterfaz(page)).toBe("function");
  await page.waitForTimeout(500);
  expect(await rutasGuardadas(page)).toEqual([]);
});

test("si Babel no llega, se vuelve a pedir la vez siguiente", async ({ page }) => {
  // Una página nuestra que no carga la app. El cargador no importa nada, así que se puede traer solo.
  await page.goto("./manifest.json");
  const pedirlo = () => page.evaluate(async () => {
    const { asegurarBabel } = await import(new URL("cargador-ui.js", location.href).href);
    // Dos a la vez, como al traducir varios archivos: es una sola petición.
    const [uno] = await Promise.allSettled([asegurarBabel(), asegurarBabel()]);
    return uno.status === "fulfilled" ? `Babel ${window.Babel.version}` : uno.reason.message;
  });
  let pedidas = 0;
  page.on("request", (p) => { if (p.url().endsWith(RUTA_BABEL)) pedidas++; });
  const fallo = "No se ha podido cargar Babel";
  await page.route(`**/${RUTA_BABEL}`, (ruta) => ruta.abort());
  expect(await pedirlo()).toBe(fallo);
  await page.unroute(`**/${RUTA_BABEL}`);
  // Una página de error que contesta 200.
  await page.route(`**/${RUTA_BABEL}`, comoScript("/* nada */"));
  expect(await pedirlo()).toBe(fallo);
  await page.unroute(`**/${RUTA_BABEL}`);
  expect(await pedirlo()).toBe(`Babel ${RUTA_BABEL.match(/babel-standalone-([^/]+)\//)[1]}`);
  expect(await pedirlo()).toMatch(/^Babel /);
  expect(pedidas).toBe(3);
});

test("sin IndexedDB abre igual, con Babel", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await abrir(page);
  expect(await cargarInterfaz(page)).toBe("function");
  expect(await hayBabel(page)).toBe(true);
});

// Una base que no contesta: ni al abrirla, ni al leerla, o cuando ya no se la espera (y entonces hay que cerrarla).
for (const como of ["no se abre", "se abre tarde", "no se deja leer"]) {
  test(`si la caché de lo traducido no contesta (${como}), la app abre igual, con Babel`, async ({ page }) => {
    await page.addInitScript((cual) => {
      const LA_NUESTRA = "fooddraft-codigo-transformado";
      const abrirDeVerdad = IDBFactory.prototype.open;
      const leerDeVerdad = IDBObjectStore.prototype.getAll;
      window.abiertas = [];
      IDBFactory.prototype.open = function (nombre, ...resto) {
        if (nombre !== LA_NUESTRA || cual === "no se deja leer") return abrirDeVerdad.call(this, nombre, ...resto);
        const peticion = {};
        if (cual === "se abre tarde") {
          setTimeout(() => {
            const real = abrirDeVerdad.call(this, nombre, ...resto);
            const avisar = (que) => { peticion.result = real.result; peticion[que](); };
            real.onupgradeneeded = () => avisar("onupgradeneeded");
            real.onsuccess = () => { window.abiertas.push(real.result); avisar("onsuccess"); };
          }, 5000);
        }
        return peticion;
      };
      IDBObjectStore.prototype.getAll = function (...resto) {
        if (this.transaction.db.name !== LA_NUESTRA || cual !== "no se deja leer") return leerDeVerdad.apply(this, resto);
        window.abiertas.push(this.transaction.db);
        return {};
      };
    }, como);
    const vigilancia = vigilarErrores(page);
    await abrir(page);
    expect(await hayBabel(page)).toBe(true);
    if (como === "no se abre") expect(await cargarInterfaz(page)).toBe("function");
    else {
      // Una base cerrada no admite más transacciones.
      const estado = () => page.evaluate(() => window.abiertas.map((db) => {
        try {
          db.transaction("codigo");
          return "abierta";
        } catch (e) {
          return e.name;
        }
      }));
      await expect.poll(estado, { timeout: 20 * 1000 }).toEqual(["InvalidStateError"]);
    }
    expect(vigilancia.errores).toEqual([]);
  });
}

// La página se queda parada más que el tope de la caché (un móvil que cambia de app mientras abre): al volver, la respuesta de la
// base ya estaba esperando, y hay que atenderla antes de darla por perdida (revisión de la parte 1, M5).
for (const donde of ["open", "getAll"]) {
  test(`si la página se queda parada con la caché a medio leer (${donde}), al volver usa lo guardado, sin Babel`, async ({ context }) => {
    const antes = await context.newPage();
    await abrir(antes);
    await expect.poll(() => rutasGuardadas(antes)).toEqual([ARRANQUE]);
    await antes.close();
    const page = await context.newPage();
    await page.addInitScript((cual) => {
      const clase = cual === "open" ? IDBFactory : IDBObjectStore;
      const deVerdad = clase.prototype[cual];
      clase.prototype[cual] = function (...resto) {
        const peticion = deVerdad.apply(this, resto);
        const nombre = cual === "open" ? resto[0] : this.transaction.db.name;
        if (nombre === "fooddraft-codigo-transformado" && !window.parada) {
          window.parada = true;
          const hasta = performance.now() + 3500;
          while (performance.now() < hasta); // sin soltar la página
        }
        return peticion;
      };
    }, donde);
    await abrir(page);
    expect(await page.evaluate(() => window.parada)).toBe(true);
    expect(await hayBabel(page)).toBe(false);
  });
}

test.describe("sin service worker, que daría su copia de Babel", () => {
  test.use({ serviceWorkers: "block" });

  test("si Babel no llega al cargar la interfaz, el fallo no señala a ningún archivo que lo esperaba, y se puede repetir", async ({ page }) => {
    await abrir(page);
    await expect.poll(() => rutasGuardadas(page)).toEqual([ARRANQUE]);
    await page.route(`**/${RUTA_BABEL}`, (ruta) => ruta.abort());
    await abrir(page); // con el arranque guardado, llega a la bienvenida sin Babel
    const fallo = await page.evaluate(async () => {
      const [{ cargarApp, archivosDeLaApp }, { prepararAviso }] = await Promise.all([import("cargador-ui"), import("registro-errores")]);
      const e = await cargarApp().then(() => null, (x) => x);
      const entorno = { base: new URL("./", document.baseURI).href, archivos: archivosDeLaApp() };
      return { mensaje: e.message, archivo: e.archivo, lugar: prepararAviso("app.cargar", e, {}, entorno).lugar };
    });
    expect(fallo).toEqual({ mensaje: "No se ha podido cargar Babel", archivo: null, lugar: expect.stringMatching(/^cargador-ui\.js:\d+:\d+$/) });
    await page.unroute(`**/${RUTA_BABEL}`);
    expect(await cargarInterfaz(page)).toBe("function");
  });
});

// El registro de errores solo cuenta un fallo suelto si sabe de qué archivo nuestro es, y lo saca de la pila.
test("un fallo en auth-bootstrap.jsx dice su archivo, también con lo guardado", async ({ context }) => {
  await context.route(`**/${ARRANQUE}`, async (ruta) => ruta.fulfill({
    status: 200, contentType: "text/plain; charset=utf-8", body: leer(ARRANQUE) + '\nwindow.fallaElArranque = () => { throw new TypeError("a propósito"); };\n',
  }));
  for (const babel of [true, false]) {
    const page = await context.newPage();
    const avisos = [];
    page.on("console", (m) => { if (m.text().startsWith("Registro de errores (aquí no se envía): ")) avisos.push(JSON.parse(m.text().split("se envía): ")[1])); });
    await abrir(page);
    expect(await hayBabel(page)).toBe(babel);
    await page.evaluate(() => { setTimeout(window.fallaElArranque, 0); });
    await expect.poll(() => avisos.length).toBe(1);
    expect(avisos[0]).toMatchObject({ codigo: "app.excepcion", causa: "TypeError", lugar: expect.stringMatching(/^auth-bootstrap\.jsx:\d+:\d+$/) });
    if (babel) await expect.poll(() => rutasGuardadas(page)).toEqual([ARRANQUE]);
    await page.close();
  }
});
