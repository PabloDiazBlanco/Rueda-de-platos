// La mutación de lo nuevo (15b-4; documentacion/pruebas-automaticas.md, «Cobertura y mutación»). `npm run mutacion` en
// ci/, o el trabajo «Mutación de lo nuevo» de GitHub.
//
// Qué hace: Stryker cambia a propósito, una a una, las líneas de logica/ que trae la rama (un `>=` por `>`, un `&&` por
// `||`, una condición por `true`, el cuerpo de un bloque por uno vacío...) y pasa validacion/ con cada cambio. Si algún caso falla, el cambio
// («mutante») «muere»: los casos lo notan. Si todos siguen en verde, «sobrevive»: ese cambio en el código pasaría sin que
// nada se pusiera en rojo, y casi siempre falta un caso (el ejemplo de siempre: con 30 y 10 años, `edad >= 18` y
// `edad > 18` dan lo mismo; falta el caso de 18 exactos).
//
// Solo lo de la rama: mutar toda logica/ serían miles de mutantes y horas por push (descartado en el plan del 30-nov);
// así son minutos. Por la misma razón, nunca en main: lo de main ya se mutó en su rama.
//
// Informa y no bloquea (D5 del punto 15b): un mutante que sobrevive puede ser equivalente (un cambio que no cambia nada
// de lo que importa) o algo que no merece un caso. Lo mira la revisión independiente de la subtarea, y los casos que
// falten se añaden con el valor esperado calculado a mano, como siempre. Cuando se conozca el nivel normal, se pondrá un
// mínimo. Sí sale en rojo si Stryker no puede trabajar (validacion/ no está en verde sin mutar, por ejemplo): eso no es
// un informe, es que no se ha medido.
//
// Variables:
// - MUTAR: en vez de lo de la rama, lo que se diga (`logica/peso.js`, `logica/peso.js:10-40`, `logica/peso.js:74`;
//   varias separadas por comas; que-mutar.mjs lo comprueba antes). Para conocer el nivel normal de un módulo entero, a
//   mano o desde «Run workflow» sobre una rama.
// - BASE_COMPARACION: con qué se compara (si no, el punto donde la rama sale de main), como en ../lineas-nuevas.mjs.
// - CONCURRENCIA: cuántos navegadores a la vez (cada uno pasa sus mutantes). Por defecto, 2 (la máquina de GitHub tiene
//   4 núcleos, y cada Chromium con la app usa más de uno al cargar).
// - RAIZ_APP: la raíz del repositorio, si ci/ está instalado fuera de OneDrive.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Stryker } from "@stryker-mutator/core";
import { RAIZ_APP } from "../lineas-nuevas.mjs";
import { anotacionDeGitHub, notaDeHuecos } from "../cobertura.mjs";
import { queMutar } from "./que-mutar.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const INFORME = path.join(AQUI, "..", "informe-mutacion");
const MOTIVO = path.join(os.tmpdir(), `motivo-pasada-de-prueba-${process.pid}.txt`);

function alResumen(texto) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto);
}

// El texto original que cambia el mutante, para el informe: las líneas que ocupa, recortadas. En lo que devuelve
// Stryker (el formato común de sus informes), las líneas y las columnas empiezan en 1, y la del final es la primera que
// ya no cuenta: con columnas desde 0 se comía la primera letra («dioma» por «idioma»).
function textoOriginal(rel, ubicacion) {
  try {
    const lineas = fs.readFileSync(path.join(RAIZ_APP, rel), "utf8").split("\n");
    const { start, end } = ubicacion;
    const desde = start.column - 1;
    const hasta = end.column - 1;
    if (start.line === end.line) return lineas[start.line - 1].slice(desde, hasta);
    const trozo = [lineas[start.line - 1].slice(desde), ...lineas.slice(start.line, end.line - 1), lineas[end.line - 1].slice(0, hasta)];
    return trozo.join("\n");
  } catch {
    return "";
  }
}

function corto(texto, maximo = 90) {
  const una = String(texto).replace(/\s+/g, " ").trim();
  return una.length > maximo ? una.slice(0, maximo - 1) + "…" : una;
}

// En Markdown, dentro de una tabla: sin barras verticales ni comillas invertidas sueltas. Las barras invertidas se quedan
// como están (CodeQL pide escaparlas): entre comillas invertidas Markdown las enseña tal cual, y `\d` saldría `\\d`.
function celda(texto) {
  return "`" + corto(texto).replace(/`/g, "'").replace(/\|/g, "\\|") + "`";
}

const ESTADOS = {
  Killed: "muere",
  Timeout: "muere (tiempo agotado)",
  Survived: "sobrevive",
  NoCoverage: "sin caso que lo recorra",
  RuntimeError: "error al ejecutar",
  CompileError: "no compila",
  Ignored: "ignorado",
};

async function principal() {
  const plan = queMutar();
  const { patrones, como } = plan;
  if (plan.error) throw new Error(plan.error);
  if (!patrones.length) {
    const texto = `Mutación de lo nuevo: ${plan.explicacion}.`;
    console.log(texto);
    alResumen(`### Mutación de lo nuevo en logica/\n\n${plan.sinBase ? "⚠️ " : ""}${texto}\n\n`);
    return 0;
  }
  console.log(`Mutación de lo nuevo: ${como}.\n  ${patrones.join("\n  ")}\n`);

  // Stryker trabaja en una copia de la app (su «sandbox»), y el corredor la sirve: tiene que llevar todo lo que carga
  // validacion/ (la app, ui/, logica/, validacion/ y los dos archivos de configuración que lee un caso: firebase.json y
  // functions/package.json). Lo demás no hace falta y solo hace la copia lenta.
  process.chdir(RAIZ_APP);
  fs.rmSync(INFORME, { recursive: true, force: true });
  process.env.MOTIVO_PASADA_DE_PRUEBA = MOTIVO;
  const stryker = new Stryker({
    plugins: [path.join(AQUI, "corredor-validacion.mjs")],
    testRunner: "validacion",
    // Las claves de texto de t(): las comprueba ESLint (corredor-validacion.mjs, `claveDeTexto`).
    ignorers: ["clave-de-texto"],
    // Stryker pregunta a cada caso qué mutantes recorre (el gancho de validacion/index.html dice qué caso corre). Con eso,
    // cada mutante se prueba solo con los casos que pasan por él, y uno que no recorre ninguno sale «sin caso» sin
    // gastar una pasada.
    coverageAnalysis: "perTest",
    mutate: patrones,
    ignorePatterns: [
      "/local",
      "/.claude",
      "/ci",
      "/.github",
      "/documentacion",
      "/functions/*",
      "!/functions/package.json",
      "*.pdf",
      "*.md",
    ],
    // Fuera del repositorio (y de OneDrive): la copia se crea y se borra en cada ejecución.
    tempDirName: path.join(os.tmpdir(), "stryker-fooddraft"),
    cleanTempDir: "always",
    // Stryker añade `// @ts-nocheck` a los archivos de TypeScript; aquí no hay.
    disableTypeChecks: false,
    concurrency: Number(process.env.CONCURRENCIA || 2),
    // Cada pasada carga la app entera (~2 s) además de los casos: el margen de serie (5 s) se queda corto en una máquina
    // cargada. Un mutante que de verdad se cuelga (un bucle sin fin) lo corta antes el tope de ejecuciones.
    timeoutMS: 30000,
    timeoutFactor: 2,
    dryRunTimeoutMinutes: 5,
    // D5: informa, no bloquea. Los umbrales solo colorean el informe.
    thresholds: { high: 80, low: 60, break: null },
    // El HTML para leerlo (cada mutante sobre su línea, con los casos que lo matan) y el JSON para mirarlo con un script.
    reporters: ["html", "json", "progress"],
    htmlReporter: { fileName: path.join(INFORME, "index.html") },
    jsonReporter: { fileName: path.join(INFORME, "mutantes.json") },
    fileLogLevel: "off",
    logLevel: process.env.STRYKER_LOG || "info",
  });

  const mutantes = await stryker.runMutationTest();
  console.log(informe(mutantes, plan));
  // Si los que no se han podido probar (un CDN caído en un navegador, que se lleva enseguida un mutante tras otro) son
  // más que los probados, la puntuación de arriba casi no mide nada: es el «no se ha podido medir» de D5, en rojo.
  const sinProbar = mutantes.filter((m) => m.status === "RuntimeError").length;
  const probados = mutantes.filter((m) => ["Killed", "Timeout", "Survived"].includes(m.status)).length;
  if (sinProbar > probados) {
    const texto =
      `Mutación de lo nuevo: no se ha podido medir: ${sinProbar} mutantes no se han podido probar y solo ${probados} sí ` +
      "(casi siempre, un CDN que no responde). Se vuelve a lanzar.";
    console.error(texto);
    alResumen(`❌ ${texto}\n\n`);
    return 1;
  }
  return 0;
}

function informe(mutantes, { como, pedido, huecos }) {
  const relativo = (f) => path.relative(RAIZ_APP, path.resolve(RAIZ_APP, f)).split(path.sep).join("/");
  const cuenta = {};
  for (const m of mutantes) cuenta[m.status] = (cuenta[m.status] || 0) + 1;
  const muertos = (cuenta.Killed || 0) + (cuenta.Timeout || 0);
  const vivos = (cuenta.Survived || 0) + (cuenta.NoCoverage || 0);
  const validos = muertos + vivos;
  const puntuacion = validos ? Math.round((1000 * muertos) / validos) / 10 : null;

  const sobreviven = mutantes
    .filter((m) => m.status === "Survived" || m.status === "NoCoverage")
    .map((m) => ({ ...m, rel: relativo(m.fileName) }))
    .sort((a, b) => a.rel.localeCompare(b.rel) || a.location.start.line - b.location.start.line);

  // Sin ningún mutante válido: lo que cambia son comentarios, textos de t() o líneas sin nada que cambiar. Con MUTAR, es
  // raro (un tramo de comentarios): se avisa, para que no parezca medido.
  const cabecera =
    (validos
      ? `Mutación de lo nuevo: ${muertos} de ${validos} mutantes mueren (${String(puntuacion).replace(".", ",")} %), ${como}.`
      : pedido
        ? `Mutación de lo nuevo: lo pedido no da ningún mutante que probar (${como}): ¿es un tramo de comentarios?`
        : `Mutación de lo nuevo: las líneas de la rama no dan ningún mutante que probar (${como}).`) + notaDeHuecos(huecos);
  const desglose = Object.entries(cuenta)
    .map(([estado, n]) => `${n} ${ESTADOS[estado] || estado}`)
    .join(", ");

  const lineas = [cabecera, desglose ? `  (${desglose})` : ""];
  for (const m of sobreviven) {
    const original = textoOriginal(m.rel, m.location);
    lineas.push(
      `  ${m.rel}:${m.location.start.line}  ${ESTADOS[m.status]}  ${m.mutatorName}: «${corto(original, 60)}» → «${corto(m.replacement ?? "", 60)}»`
    );
  }

  alResumen(
    `### Mutación de lo nuevo en logica/\n\n${sobreviven.length || (pedido && !validos) ? "⚠️" : "✅"} ${cabecera}\n\n` +
      (desglose ? `${desglose}.\n\n` : "") +
      (cuenta.RuntimeError
        ? `⚠️ ${cuenta.RuntimeError} mutante(s) no se han podido probar (un CDN no ha respondido, o validacion/ no ha ` +
          "podido abrirse): no cuentan en la puntuación. Si son muchos, se vuelve a lanzar.\n\n"
        : "") +
      (sobreviven.length
        ? "Informa, no bloquea (D5). Cada mutante que sobrevive es un cambio en el código que ningún caso nota: se " +
          "añade el caso (con el valor esperado calculado a mano) o se explica en la revisión por qué no hace falta " +
          "(un mutante equivalente, por ejemplo). El detalle, en el artefacto **informe-mutacion**.\n\n" +
          "| Dónde | Qué | Cambio | Por |\n|---|---|---|---|\n" +
          sobreviven
            .map(
              (m) =>
                `| \`${m.rel}:${m.location.start.line}\` | ${ESTADOS[m.status]} | ${m.mutatorName} | ${celda(textoOriginal(m.rel, m.location))} → ${celda(m.replacement ?? "")} |`
            )
            .join("\n") +
          "\n\n"
        : "")
  );
  if (process.env.GITHUB_ACTIONS) {
    for (const m of sobreviven) {
      console.log(
        anotacionDeGitHub("warning", {
          archivo: m.rel,
          desde: m.location.start.line,
          hasta: m.location.end.line,
          titulo: m.status === "NoCoverage" ? "Mutante sin caso que lo recorra" : "Mutante que sobrevive",
          mensaje: `${m.mutatorName}: «${corto(textoOriginal(m.rel, m.location), 80)}» → «${corto(m.replacement ?? "", 80)}» y validacion/ sigue en verde.`,
        })
      );
    }
  }
  return lineas.filter(Boolean).join("\n");
}

principal().then(
  (codigo) => process.exit(codigo),
  (e) => {
    let motivo = "";
    try {
      motivo = fs.readFileSync(MOTIVO, "utf8").trim();
      fs.rmSync(MOTIVO, { force: true });
    } catch {
      // Sin archivo: no ha fallado la pasada de prueba, sino otra cosa (el error de Stryker lo dice).
    }
    console.error(`Mutación de lo nuevo: Stryker no ha podido terminar: ${e && e.stack ? e.stack : e}`);
    const porque = motivo ? `la pasada sin mutar no ha salido bien: ${motivo}` : String(e && e.message ? e.message : e).split("\n")[0];
    alResumen(`### Mutación de lo nuevo en logica/\n\n❌ Stryker no ha podido terminar: ${porque}\n\n`);
    process.exit(1);
  }
);
