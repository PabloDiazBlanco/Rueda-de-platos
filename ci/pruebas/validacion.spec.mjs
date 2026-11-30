// validacion/ sin pantalla (15b-1; documentacion/pruebas-automaticas.md): lo mismo que se hace a mano antes de dar
// algo por bueno (CLAUDE.md, «Verificar antes de dar algo por bueno», pasos 2 y 3), en cada push.
//
// Falla si:
// - validacion/ no llega a cargar (un import roto, un error de sintaxis en app.jsx o en ui/);
// - el contador no dice «X / X casos superados» con los dos números iguales;
// - la consola tiene algún error o hay una excepción sin capturar. El aviso de Babel («You are using the in-browser
//   Babel transformer…») es un aviso, no un error, así que no cuenta; ningún otro aviso cuenta tampoco.
//
// Lo que no hace falta aquí: desregistrar el service worker y vaciar las cachés. Cada ejecución abre un navegador
// nuevo, sin nada guardado, y validacion/ no registra el service worker.

import fs from "node:fs";
import { test, expect } from "@playwright/test";

test("validacion/: todos los casos en verde y la consola sin errores", async ({ page }) => {
  const errores = [];
  page.on("console", (mensaje) => {
    if (mensaje.type() !== "error") return;
    const { url, lineNumber } = mensaje.location();
    errores.push(`consola: ${mensaje.text()}${url ? `  (${url}:${lineNumber})` : ""}`);
  });
  page.on("pageerror", (e) => errores.push(`excepción sin capturar: ${e.message}`));
  // Un 404 sale en la consola como «Failed to load resource», sin decir cuál: aquí se apunta la dirección, que es lo
  // que hace falta para arreglarlo (casi siempre, unas mayúsculas que no coinciden).
  page.on("response", (respuesta) => {
    if (respuesta.status() >= 400) errores.push(`respuesta ${respuesta.status()}: ${respuesta.url()}`);
  });

  await page.goto("/validacion/index.html");

  // Termina de dos formas: con el resumen (al acabar todos los casos) o con «No se pudo cargar app.jsx: …».
  const final = await (
    await page.waitForFunction(
      () => {
        const num = document.querySelector("#resumen .num");
        if (num) return { tipo: "resumen", texto: num.textContent.trim() };
        const estado = document.getElementById("estado-carga");
        if (estado && estado.textContent.startsWith("No se pudo cargar")) return { tipo: "carga", texto: estado.textContent };
        return null;
      },
      null,
      { timeout: 4 * 60 * 1000, polling: 250 }
    )
  ).jsonValue();

  // Un momento más, por si algún caso deja algo en marcha que falla después de pintar el resumen.
  await page.waitForTimeout(1000);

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

  // Un informe que se lea sin abrir nada: el contador, los casos que fallan y los errores de la consola.
  const informe = [
    final.tipo === "carga" ? `validacion/ no ha llegado a cargar: ${final.texto}` : `validacion/: ${final.texto} casos superados`,
    ...(fallos.length ? ["", `Casos que fallan (${fallos.length}):`, ...fallos.map((f) => "  - " + f)] : []),
    ...(errores.length ? ["", `Errores en la consola (${errores.length}):`, ...errores.map((e) => "  - " + e)] : []),
  ].join("\n");
  console.log(informe);

  if (process.env.GITHUB_STEP_SUMMARY) {
    const bien = final.tipo === "resumen" && superados === total && total > 0 && !errores.length;
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### validacion/ en el navegador\n\n${bien ? "✅" : "❌"} ${final.tipo === "carga" ? "no ha llegado a cargar" : `**${final.texto}** casos superados`}` +
        `${errores.length ? `, ${errores.length} error(es) en la consola` : ", consola sin errores"}\n\n` +
        (bien ? "" : "```\n" + informe + "\n```\n")
    );
  }

  expect(final.tipo, informe).toBe("resumen");
  expect(total, informe).toBeGreaterThan(0);
  expect(superados, informe).toBe(total);
  expect(errores, informe).toEqual([]);
});
