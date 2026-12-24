// Cómo enseña ESLint lo que encuentra (`--format ./ci/eslint-informe.mjs`; documentacion/pruebas-automaticas.md,
// «ESLint»).
//
// - En la consola (en el ordenador y en el registro de GitHub): una línea por hallazgo, `archivo:línea:columna`,
//   error o aviso, el mensaje y la regla, agrupadas por archivo.
// - En GitHub, además, cada error como anotación (en la página de la ejecución; GitHub enseña las 10 primeras de cada
//   paso) y un resumen: los errores uno a uno y los avisos contados por regla, con la lista desplegable. Los avisos no
//   se anotan: con el tope de 10, taparían a los errores, y el resumen ya los trae todos. Así no hace falta abrir el
//   registro para saber qué pasa.
//
// ESLint decide la salida del proceso (con algún error, 1): esto solo escribe.

import { appendFileSync } from "node:fs";
import path from "node:path";

const relativa = (archivo) => path.relative(process.cwd(), archivo).split(path.sep).join("/");
// En los comandos de GitHub, los saltos de línea y algunos signos van escapados.
const escaparDato = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escaparPropiedad = (s) => escaparDato(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
// En la tabla del resumen, una barra vertical partiría la celda, y Markdown se come una barra invertida delante de un
// signo: «Unnecessary escape character: \.» saldría sin la barra, que es justo lo que hay que quitar.
const celda = (s) => String(s).replace(/[\\|]/g, "\\$&").replace(/\n/g, " ");

export default function informe(resultados) {
  const hallazgos = [];
  for (const r of resultados) {
    for (const m of r.messages) {
      hallazgos.push({
        archivo: relativa(r.filePath),
        linea: m.line ?? 1,
        columna: m.column ?? 1,
        error: m.severity === 2,
        regla: m.ruleId ?? (m.fatal ? "error de sintaxis" : "eslint"),
        mensaje: m.message,
      });
    }
  }
  const errores = hallazgos.filter((h) => h.error);
  const avisos = hallazgos.filter((h) => !h.error);

  // ---------- Consola ----------
  const lineas = [];
  let archivoAnterior = null;
  for (const h of hallazgos) {
    if (h.archivo !== archivoAnterior) {
      lineas.push("", h.archivo);
      archivoAnterior = h.archivo;
    }
    lineas.push(`  ${h.linea}:${h.columna}  ${h.error ? "error" : "aviso"}  ${h.mensaje}  (${h.regla})`);
  }
  lineas.push(
    "",
    `ESLint: ${resultados.length} archivos, ${errores.length} ${errores.length === 1 ? "error" : "errores"} y ${avisos.length} ${avisos.length === 1 ? "aviso" : "avisos"}.`,
  );
  if (errores.length) lineas.push("Los errores paran el flujo (y la publicación); los avisos solo se enseñan.");

  // ---------- GitHub ----------
  if (process.env.GITHUB_ACTIONS) {
    for (const h of errores) {
      const props = `file=${escaparPropiedad(h.archivo)},line=${h.linea},col=${h.columna},title=${escaparPropiedad(h.regla)}`;
      lineas.push(`::error ${props}::${escaparDato(h.mensaje)}`);
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
      const r = [`### ESLint: ${errores.length} ${errores.length === 1 ? "error" : "errores"}, ${avisos.length} ${avisos.length === 1 ? "aviso" : "avisos"}`, ""];
      if (errores.length) {
        r.push("Los errores paran el flujo. Cada uno, con lo que hay que hacer:", "", "| Dónde | Regla | Qué pasa |", "|---|---|---|");
        for (const h of errores.slice(0, 100)) r.push(`| \`${h.archivo}:${h.linea}\` | ${celda(h.regla)} | ${celda(h.mensaje)} |`);
        if (errores.length > 100) r.push("", `…y ${errores.length - 100} más (en el registro del paso).`);
        r.push("");
      }
      if (avisos.length) {
        const porRegla = new Map();
        for (const h of avisos) porRegla.set(h.regla, (porRegla.get(h.regla) ?? 0) + 1);
        r.push("Avisos (no paran nada; se repasan cuando toque):", "");
        for (const [regla, n] of [...porRegla].sort((a, b) => b[1] - a[1])) r.push(`- ${regla}: ${n}`);
        r.push("", "<details><summary>Todos los avisos</summary>", "");
        for (const h of avisos) r.push(`- \`${h.archivo}:${h.linea}\` (${h.regla}): ${celda(h.mensaje)}`);
        r.push("", "</details>", "");
      }
      if (!hallazgos.length) r.push("Nada que señalar.", "");
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, r.join("\n") + "\n");
    }
  }
  return lineas.join("\n") + "\n";
}
