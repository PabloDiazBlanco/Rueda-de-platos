// validacion/ sin pantalla (15b-1; documentacion/pruebas-automaticas.md): lo mismo que se hace a mano antes de dar
// algo por bueno (CLAUDE.md, «Verificar antes de dar algo por bueno», pasos 2 y 3), en cada push.
//
// Falla si:
// - validacion/ no llega a cargar («No se pudo cargar app.jsx: …») o se queda a medias (un error de sintaxis o un
//   import roto en logica/ deja la página en «Cargando…», porque validacion/tests.js importa los módulos al cargarse);
// - el contador no dice «X / X casos superados» con los dos números iguales;
// - la consola tiene algún error, hay una excepción sin capturar o algún archivo da 4xx/5xx (ayudas.mjs). Los avisos,
//   el de Babel incluido, no cuentan.
//
// Lo que no hace falta aquí: desregistrar el service worker y vaciar las cachés. Cada ejecución abre un navegador
// nuevo, sin nada guardado, y validacion/ no registra el service worker.
//
// De paso, la cobertura de lo nuevo (15b-4, ../cobertura.mjs): qué líneas nuevas o cambiadas de logica/ en esta rama no
// ejecuta ningún caso. Va al registro, al resumen y como avisos en las líneas; informa y no hace fallar la prueba (D5).

import { test, expect } from "@playwright/test";
import { vigilarErrores, esperar, alResumen } from "./ayudas.mjs";
import { coberturaDeLaRama, informeDeCobertura, anotacionDeGitHub } from "../cobertura.mjs";

// Lo más que se espera al contador. En la máquina de GitHub tarda unos segundos; el margen es para un CDN lento
// (React y Babel vienen de esm.sh y unpkg), no para casos lentos. Tras una excepción sin capturar se corta a los
// pocos segundos (ayudas.mjs, `esperar`).
const LIMITE = 4 * 60 * 1000;

test("validacion/: todos los casos en verde y la consola sin errores", async ({ page, baseURL }) => {
  const vigilancia = vigilarErrores(page);
  // Antes de abrir la página, para contar también lo que se ejecuta al cargar cada módulo. `resetOnNavigation: false`
  // por si algo recarga la página: se suma todo.
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
  await page.goto("/validacion/index.html");

  // Termina de tres formas: con el resumen (al acabar todos los casos), con «No se pudo cargar app.jsx: …», o colgada
  // (sin ninguna de las dos: un error de sintaxis en logica/ la deja en «Cargando…»). En los tres casos sale el informe.
  const espera = await esperar(
    page,
    () => {
      const num = document.querySelector("#resumen .num");
      if (num) return { tipo: "resumen", texto: num.textContent.trim() };
      const estado = document.getElementById("estado-carga");
      if (estado && estado.textContent.startsWith("No se pudo cargar")) return { tipo: "carga", texto: estado.textContent };
      return null;
    },
    vigilancia,
    // El progreso son los casos pintados: validacion/ pinta cada grupo al acabarlo.
    { limite: LIMITE, progreso: () => document.querySelectorAll(".caso").length }
  );
  let final = espera.valor;
  if (!final) {
    const pagina = await page.evaluate(() => ({
      estado: document.getElementById("estado-carga")?.textContent || "",
      casos: document.querySelectorAll(".caso").length,
    }));
    final = {
      tipo: "colgada",
      texto:
        (espera.motivo === "excepcion" ? "se ha parado tras una excepción sin capturar (y ya no avanza)" : `sin terminar en ${LIMITE / 60000} minutos`) +
        `; la página dice «${pagina.estado}» y ha pintado ${pagina.casos} casos`,
    };
  }

  // Un momento más, por si algún caso deja algo en marcha que falla después de pintar el resumen.
  if (final.tipo === "resumen") await page.waitForTimeout(1000);

  const fallos = await page.$$eval(".caso.fail", (casos) =>
    casos.map((c) => {
      const grupo = c.closest(".grupo")?.querySelector("h2")?.textContent || "";
      const nombre = c.querySelector(".nombre")?.textContent || "";
      const detalle = (c.querySelector(".detalle, .error")?.innerText || "").trim();
      return `[${grupo}] ${nombre}${detalle ? "\n      " + detalle.replace(/\n/g, "\n      ") : ""}`;
    })
  );

  let superados = null;
  let total = null;
  const m = final.tipo === "resumen" && final.texto.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m) {
    superados = Number(m[1]);
    total = Number(m[2]);
  }
  const errores = vigilancia.errores;

  // La cobertura, antes de las comprobaciones (que paran la prueba al primer fallo): también sirve con algún caso en
  // rojo. Si algo falla al medirla, se dice y se sigue: es un informe, no una prueba.
  try {
    const entradas = await page.coverage.stopJSCoverage();
    const cobertura = informeDeCobertura(coberturaDeLaRama(entradas, new URL(baseURL).origin));
    console.log("\n" + cobertura.consola);
    if (process.env.GITHUB_ACTIONS) for (const a of cobertura.anotaciones) console.log(anotacionDeGitHub("warning", a));
    alResumen(cobertura.resumen);
  } catch (e) {
    console.log(`\nCobertura de lo nuevo: no se ha podido medir (${e.message}).`);
    alResumen(`### Cobertura de lo nuevo en logica/\n\n⚠️ No se ha podido medir: ${e.message}\n\n`);
  }

  // Un informe que se lea sin abrir nada: el contador, los casos que fallan y los errores de la consola.
  const cabecera = {
    resumen: `validacion/: ${final.texto} casos superados`,
    carga: `validacion/ no ha llegado a cargar: ${final.texto}`,
    colgada: `validacion/ no ha terminado: ${final.texto}`,
  }[final.tipo];
  const informe = [
    cabecera,
    ...(fallos.length ? ["", `Casos que fallan (${fallos.length}):`, ...fallos.map((f) => "  - " + f)] : []),
    ...(errores.length ? ["", `Errores en la consola (${errores.length}):`, ...errores.map((e) => "  - " + e)] : []),
  ].join("\n");
  console.log(informe);

  const bien = final.tipo === "resumen" && superados === total && total > 0 && !errores.length;
  alResumen(
    `### validacion/ en el navegador\n\n${bien ? "✅" : "❌"} ${cabecera}` +
      `${errores.length ? `, ${errores.length} error(es) en la consola` : ", consola sin errores"}\n\n` +
      (bien ? "" : "```\n" + informe + "\n```\n")
  );

  expect(final.tipo, informe).toBe("resumen");
  expect(total, informe).toBeGreaterThan(0);
  expect(superados, informe).toBe(total);
  expect(errores, informe).toEqual([]);
});
