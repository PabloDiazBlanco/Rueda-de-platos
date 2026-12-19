// El «corredor de pruebas» de Stryker para validacion/ (15b-4; documentacion/pruebas-automaticas.md, «Cobertura y
// mutación»). Stryker no sabe pasar validacion/: es una página que carga la app en el navegador (con el importmap,
// Babel y React de los CDN) y pinta sus casos. Este complemento hace de puente: por cada cambio («mutante») abre la
// página en Chromium sin pantalla, con ese cambio activo, y le dice a Stryker qué casos han fallado.
//
// Cómo se activa un mutante en el navegador. Stryker no cambia el archivo una vez por mutante: escribe todos los cambios
// a la vez en la copia de logica/, cada uno detrás de un interruptor (`stryMutAct_9fa48("12") ? cambio : original`), y
// el interruptor mira `globalThis.__stryker__.activeMutant`. En Node lo lee de una variable de entorno; en el navegador
// no hay entorno, así que se escribe en la página antes de que cargue nada (`addInitScript`). Así la página carga con el
// mutante activo desde el principio: vale también para los que se ejecutan al cargar el módulo (los «estáticos»).
//
// Cada mutante, en una página recién abierta (un contexto nuevo de Chromium, sin nada guardado): un mutante puede dejar
// datos o temporizadores rotos, y el siguiente no debe heredarlos. Cargar la página cuesta ~2 s; para no pedir a los CDN
// las mismas librerías cientos de veces (y que un CDN lento no parezca un mutante colgado), se guardan en memoria la
// primera vez y se sirven de ahí (`servirCdnDeMemoria`).
//
// Lo que cuenta como «el mutante muere» es lo mismo que pone en rojo «En el navegador» (pruebas/validacion.spec.mjs):
// un caso que falla, la página que no carga, o un error en la consola, una excepción sin capturar o un archivo con 4xx/5xx.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { commonTokens, declareClassPlugin, declareValuePlugin, PluginKind } from "@stryker-mutator/api/plugin";
import { DryRunStatus, MutantRunStatus, TestStatus } from "@stryker-mutator/api/test-runner";

// Los «casos» que no son casos de validacion/ pero también la ponen en rojo. Se declaran en la pasada de prueba (para que
// Stryker los conozca) y matan al mutante que los rompe.
const CASO_CARGA = "validacion/ › la página carga y pinta el resumen";
const CASO_CONSOLA = "validacion/ › la consola sin errores";

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".jsx": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

// Un servidor de archivos mínimo para la copia de trabajo de Stryker (la carpeta actual del proceso: Stryker cambia
// a ella antes de crear el corredor). Hace lo mismo que el `http.server` de Python de playwright.config.mjs (los
// archivos tal cual, sin caché) sin depender de Python, y en un puerto libre: Stryker abre varios corredores a la vez.
function servirCarpeta(raiz) {
  const servidor = http.createServer((peticion, respuesta) => {
    let ruta;
    try {
      ruta = decodeURIComponent(new URL(peticion.url, "http://x").pathname);
    } catch {
      respuesta.writeHead(400).end();
      return;
    }
    const archivo = path.join(raiz, ruta);
    // Nada fuera de la carpeta (un «..» en la dirección).
    if (archivo !== raiz && !archivo.startsWith(raiz + path.sep)) {
      respuesta.writeHead(403).end();
      return;
    }
    fs.readFile(archivo, (error, datos) => {
      if (error) {
        respuesta.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado");
        return;
      }
      respuesta.writeHead(200, {
        "Content-Type": TIPOS[path.extname(archivo).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      respuesta.end(datos);
    });
  });
  return new Promise((resolver, rechazar) => {
    servidor.once("error", rechazar);
    servidor.listen(0, "127.0.0.1", () => resolver(servidor));
  });
}

// Lo que se pone en la página antes de que cargue nada: el mutante activo, el tope de ejecuciones (Stryker lo usa para
// cortar los bucles infinitos que crea un mutante) y el gancho de validacion/index.html, que dice qué caso corre (para
// la cobertura de cada caso: qué mutantes recorre), deja pasar solo los casos pedidos y apunta sus resultados.
function prepararPagina({ activo, topeEjecuciones, filtro }) {
  const ns = (window.__stryker__ = window.__stryker__ || {});
  if (activo !== undefined) ns.activeMutant = activo;
  if (topeEjecuciones !== undefined) {
    ns.hitLimit = topeEjecuciones;
    ns.hitCount = 0;
  }
  const incluidos = filtro ? new Set(filtro) : null;
  const gancho = {
    resultados: [],
    terminado: false,
    inicio: 0,
    incluir: incluidos ? (id) => incluidos.has(id) : null,
    antes(id) {
      ns.currentTestId = id;
      gancho.inicio = performance.now();
    },
    despues(id, resultado) {
      ns.currentTestId = undefined;
      const detalle = resultado.error ? `Error al ejecutar: ${resultado.error}` : (resultado.diffs || []).join("\n");
      gancho.resultados.push({ id, ok: !!resultado.ok, detalle, ms: performance.now() - gancho.inicio });
    },
    fin() {
      gancho.terminado = true;
    },
  };
  window.ganchoValidacion = gancho;
}

class CorredorValidacion {
  static inject = [commonTokens.logger];

  constructor(log) {
    this.log = log;
    this.cdn = new Map();
  }

  // Puede recargar la página: es lo que hace con cada mutante.
  capabilities() {
    return { reloadEnvironment: true };
  }

  async init() {
    this.servidor = await servirCarpeta(path.resolve(process.cwd()));
    this.origen = `http://127.0.0.1:${this.servidor.address().port}`;
    this.navegador = await chromium.launch();
  }

  async dispose() {
    await this.navegador?.close().catch(() => {});
    await new Promise((resolver) => (this.servidor ? this.servidor.close(resolver) : resolver()));
  }

  // React, lucide-react y Babel vienen de esm.sh y unpkg. La primera vez se piden de verdad y se guardan; después se
  // sirven de memoria, con su estado y sus cabeceras (las de CORS hacen falta: Babel lleva `integrity` y `crossorigin`).
  // Una redirección también se guarda tal cual: el navegador la sigue y la siguiente dirección pasa otra vez por aquí.
  // Si el CDN falla (no contesta en 9 s, o contesta con un error), se reintenta dos veces más, y si sigue fallando se apunta en
  // `estado.cdnFallido`: esa pasada no dice nada del mutante (la página se quedaría colgada o con un error en la consola,
  // y se contaría como muerto sin serlo), así que sale como «error al ejecutar», que no cuenta en la puntuación.
  async servirCdnDeMemoria(contexto, estado) {
    await contexto.route(/^https:\/\/(esm\.sh|unpkg\.com)\//, async (ruta) => {
      const url = ruta.request().url();
      let guardada = this.cdn.get(url);
      let motivo = "";
      for (let intento = 1; !guardada && intento <= 3; intento++) {
        try {
          // 9 s por intento: los tres caben en el tiempo de un mutante (30 s más lo de sus casos). Con 30 s cada uno, un CDN
          // que no contesta acababa antes en «tiempo agotado» que aquí, y contaba como muerto.
          const respuesta = await ruta.fetch({ maxRedirects: 0, timeout: 9000 });
          const datos = { status: respuesta.status(), headers: respuesta.headers(), body: await respuesta.body() };
          if (datos.status < 400) {
            guardada = datos;
            this.cdn.set(url, guardada);
          } else {
            motivo = `respuesta ${datos.status}`;
          }
        } catch (e) {
          motivo = e.message.split("\n")[0];
        }
      }
      if (!guardada) {
        estado.cdnFallido = estado.cdnFallido || `${url} (${motivo})`;
        await ruta.abort().catch(() => {});
        return;
      }
      await ruta.fulfill(guardada).catch(() => {});
    });
  }

  // Abre validacion/ con el mutante (o sin ninguno, en la pasada de prueba) y espera a que acabe, como mucho `limite` ms.
  async pasar({ activo, topeEjecuciones, filtro, limite }) {
    const contexto = await this.navegador.newContext();
    const errores = [];
    const estado = { cdnFallido: null, primeraExcepcion: null };
    try {
      await this.servirCdnDeMemoria(contexto, estado);
      await contexto.addInitScript(prepararPagina, { activo, topeEjecuciones, filtro });
      const pagina = await contexto.newPage();
      pagina.on("pageerror", (e) => {
        errores.push(`excepción sin capturar: ${e.message}`);
        if (estado.primeraExcepcion === null) estado.primeraExcepcion = Date.now();
      });
      pagina.on("console", (m) => {
        if (m.type() === "error") errores.push(`consola: ${m.text()}`);
      });
      pagina.on("response", (r) => {
        if (r.status() >= 400) errores.push(`respuesta ${r.status()}: ${r.url()}`);
      });

      const inicio = Date.now();
      // Termina al pintar el resumen o «No se pudo cargar…». Si hay una excepción sin capturar y la página lleva 5 s sin
      // apuntar casos nuevos, se corta ahí, como en pruebas/ayudas.mjs (`esperar`): un mutante que rompe la carga de un
      // módulo de logica/ deja la página en «Cargando…» para siempre, y esperar el tiempo entero lo daría por «tiempo
      // agotado», que no es el motivo.
      const espera = (async () => {
        await pagina.goto(`${this.origen}/validacion/index.html`, { timeout: limite });
        let casos = -1;
        let desdeProgreso = Date.now();
        for (;;) {
          const ahora = await pagina.evaluate(() => ({
            fin:
              !!(window.ganchoValidacion && window.ganchoValidacion.terminado) ||
              /^No se pudo cargar/.test(document.getElementById("estado-carga")?.textContent || ""),
            casos: window.ganchoValidacion ? window.ganchoValidacion.resultados.length : 0,
          }));
          if (ahora.fin) return "fin";
          if (ahora.casos !== casos) {
            casos = ahora.casos;
            desdeProgreso = Date.now();
          }
          if (estado.primeraExcepcion !== null && Date.now() - Math.max(estado.primeraExcepcion, desdeProgreso) > 5000) {
            return "excepcion";
          }
          if (estado.cdnFallido) return "cdn";
          await new Promise((resolver) => setTimeout(resolver, 200));
        }
      })();
      // Si la página se cuelga (un bucle infinito deja el navegador sin responder), esta espera la corta desde fuera.
      let temporizador;
      const final = await Promise.race([
        espera.catch((e) => ({ fallo: e })),
        new Promise((resolver) => (temporizador = setTimeout(() => resolver("tiempo"), limite))),
      ]);
      clearTimeout(temporizador);
      if (estado.cdnFallido) return { cdnFallido: estado.cdnFallido, ms: Date.now() - inicio };
      if (final === "tiempo") return { tiempo: true, ms: Date.now() - inicio };
      if (final && final.fallo) return { cargaFallida: `la página no ha llegado a abrirse: ${final.fallo.message}`, errores, ms: Date.now() - inicio };

      // Un momento más, como en pruebas/validacion.spec.mjs, por si algún caso deja algo en marcha que falla después.
      await pagina.waitForTimeout(500);
      const datos = await pagina.evaluate(() => ({
        resultados: window.ganchoValidacion ? window.ganchoValidacion.resultados : [],
        terminado: !!(window.ganchoValidacion && window.ganchoValidacion.terminado),
        estado: document.getElementById("estado-carga")?.textContent || "",
        casosPintados: document.querySelectorAll(".caso").length,
        cobertura: window.__stryker__ ? window.__stryker__.mutantCoverage : undefined,
      }));
      if (estado.cdnFallido) return { cdnFallido: estado.cdnFallido, ms: Date.now() - inicio };
      return {
        resultados: datos.resultados,
        casosPintados: datos.casosPintados,
        cargaFallida: datos.terminado
          ? null
          : final === "excepcion"
            ? `se ha parado tras una excepción sin capturar (la página dice «${datos.estado}»)`
            : datos.estado || "validacion/ no ha terminado",
        cobertura: datos.cobertura,
        errores,
        ms: Date.now() - inicio,
      };
    } finally {
      // Con la página colgada, cerrar el contexto puede no volver nunca: entonces se cierra el navegador entero y se
      // abre otro para el siguiente mutante.
      const cerrado = await Promise.race([
        contexto.close().then(() => true, () => true),
        new Promise((resolver) => setTimeout(() => resolver(false), 10000)),
      ]);
      if (!cerrado) {
        await this.navegador.close().catch(() => {});
        this.navegador = await chromium.launch();
      }
    }
  }

  // Si la pasada de prueba falla, Stryker lo dice en su registro («ERROR DryRunExecutor») y luego lanza un error genérico
  // («Something went wrong in the initial test run»). Para que el resumen de GitHub diga el motivo de verdad, se deja
  // también en el archivo que nombra MOTIVO_PASADA_DE_PRUEBA (lo pone mutar.mjs; el corredor corre en otro proceso).
  async dryRun(opciones) {
    const resultado = await this.pasadaDePrueba(opciones);
    if (resultado.status !== DryRunStatus.Complete && process.env.MOTIVO_PASADA_DE_PRUEBA) {
      try {
        fs.writeFileSync(process.env.MOTIVO_PASADA_DE_PRUEBA, resultado.errorMessage || resultado.reason || "");
      } catch {
        // Solo es para el resumen: el registro ya lo trae.
      }
    }
    return resultado;
  }

  async pasadaDePrueba(opciones) {
    const pasada = await this.pasar({ limite: opciones.timeout });
    if (pasada.cdnFallido) return { status: DryRunStatus.Error, errorMessage: `un CDN no ha respondido: ${pasada.cdnFallido}` };
    if (pasada.tiempo) return { status: DryRunStatus.Timeout, reason: `validacion/ no ha terminado en ${Math.round(opciones.timeout / 1000)} s` };
    if (pasada.cargaFallida) return { status: DryRunStatus.Error, errorMessage: `validacion/ no ha llegado a terminar: ${pasada.cargaFallida}` };
    // Sin el gancho alrededor de cada caso (un cambio en cómo pinta validacion/index.html), la pasada saldría «sin casos»:
    // todo pasaría por estático y casi todo «sobreviviría» sin que nada dijera por qué. Mejor no medir, con el motivo.
    if (!pasada.resultados.length || pasada.resultados.length !== pasada.casosPintados) {
      return {
        status: DryRunStatus.Error,
        errorMessage:
          `validacion/ ha pintado ${pasada.casosPintados} casos y el gancho (window.ganchoValidacion) ha apuntado ` +
          `${pasada.resultados.length}: validacion/index.html tiene que llamar a antes() y despues() alrededor de cada caso`,
      };
    }
    const tests = pasada.resultados.map((r) =>
      r.ok
        ? { id: r.id, name: r.id, status: TestStatus.Success, timeSpentMs: Math.round(r.ms) }
        : { id: r.id, name: r.id, status: TestStatus.Failed, failureMessage: r.detalle || "falla", timeSpentMs: Math.round(r.ms) }
    );
    tests.push({ id: CASO_CARGA, name: CASO_CARGA, status: TestStatus.Success, timeSpentMs: 0 });
    tests.push(
      pasada.errores.length
        ? { id: CASO_CONSOLA, name: CASO_CONSOLA, status: TestStatus.Failed, failureMessage: pasada.errores.join("\n"), timeSpentMs: 0 }
        : { id: CASO_CONSOLA, name: CASO_CONSOLA, status: TestStatus.Success, timeSpentMs: 0 }
    );
    const resultado = { status: DryRunStatus.Complete, tests };
    if (opciones.coverageAnalysis !== "off") resultado.mutantCoverage = pasada.cobertura || { static: {}, perTest: {} };
    return resultado;
  }

  async mutantRun(opciones) {
    const pasada = await this.pasar({
      activo: opciones.activeMutant.id,
      topeEjecuciones: opciones.hitLimit,
      // Los mutantes estáticos (se ejecutan al cargar) se prueban con todos los casos: Stryker no manda filtro.
      filtro: opciones.testFilter,
      limite: opciones.timeout,
    });
    if (pasada.cdnFallido) {
      return { status: MutantRunStatus.Error, errorMessage: `un CDN no ha respondido, y este mutante no se ha podido probar: ${pasada.cdnFallido}` };
    }
    if (pasada.tiempo) return { status: MutantRunStatus.Timeout, reason: `validacion/ no ha terminado en ${Math.round(opciones.timeout / 1000)} s`, duration: pasada.ms };

    const mensajes = [
      ...(pasada.resultados || []).filter((r) => !r.ok).map((r) => r.detalle),
      ...pasada.errores,
      pasada.cargaFallida || "",
    ];
    // El tope de ejecuciones salta con una excepción dentro de un caso: es un bucle sin fin, como un tiempo agotado.
    if (mensajes.some((m) => /Stryker: Hit count limit reached/.test(m))) {
      return { status: MutantRunStatus.Timeout, reason: "el mutante entra en un bucle sin fin (tope de ejecuciones)", duration: pasada.ms };
    }

    const fallan = (pasada.resultados || []).filter((r) => !r.ok);
    const killedBy = fallan.map((r) => r.id);
    if (pasada.cargaFallida) killedBy.push(CASO_CARGA);
    if (pasada.errores.length) killedBy.push(CASO_CONSOLA);
    const nrOfTests = (pasada.resultados || []).length;
    if (killedBy.length) {
      const primero = fallan.length
        ? `${fallan[0].id}: ${fallan[0].detalle || "falla"}`
        : pasada.cargaFallida
          ? `validacion/ no ha terminado: ${pasada.cargaFallida}`
          : pasada.errores[0];
      return { status: MutantRunStatus.Killed, killedBy, failureMessage: primero, nrOfTests, duration: pasada.ms };
    }
    return { status: MutantRunStatus.Survived, nrOfTests, duration: pasada.ms };
  }
}

// Lo que no se muta: la clave de texto de `t(idioma, "clave")`. Cambiarla por "" (lo que hace Stryker con un texto)
// deja una clave que no existe, y eso ya lo marca ESLint (`clave-i18n`: cada clave escrita tal cual existe en los cinco
// diccionarios) en el mismo push. Contarlo aquí sería un «sobrevive» por cada mensaje, sin decir nada nuevo (en
// logica/peso.js, 10). Lo que se pasa a la frase (las variables) sí se muta.
const claveDeTexto = {
  shouldIgnore(ruta) {
    if (!ruta.isStringLiteral() || ruta.listKey !== "arguments" || ruta.key !== 1) return undefined;
    const llamada = ruta.parentPath;
    if (!llamada.isCallExpression() || !llamada.get("callee").isIdentifier({ name: "t" })) return undefined;
    return "la clave de t(idioma, «clave») la comprueba ESLint (clave-i18n)";
  },
};

export const strykerPlugins = [
  declareClassPlugin(PluginKind.TestRunner, "validacion", CorredorValidacion),
  declareValuePlugin(PluginKind.Ignore, "clave-de-texto", claveDeTexto),
];
