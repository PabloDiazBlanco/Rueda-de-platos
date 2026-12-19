// La cobertura de logica/ mientras corre validacion/ (15b-4; documentacion/pruebas-automaticas.md, «Cobertura y
// mutación»). La pide pruebas/validacion.spec.mjs a Chromium y aquí se convierte en lo que interesa: **qué líneas nuevas o
// cambiadas de la rama no ejecuta ningún caso**. Es barato (la misma pasada de validacion/, sin repetir nada) y dice
// dónde mirar: una línea que ningún caso recorre puede estar mal sin que nada se ponga en rojo.
//
// Informa y no bloquea (D5 del punto 15b): una línea sin caso puede estar bien así (un aviso de consola que solo sale
// con datos rotos, por ejemplo). Lo decide la revisión independiente de la subtarea.
//
// Solo los .js de logica/: el JSX de ui/ lo transforma Babel en el navegador, y lo que Chromium mide ahí es el código ya
// transformado, con otras líneas. ui/ lo cubren las pruebas de la app (15b-3).

import fs from "node:fs";
import path from "node:path";
import { RAIZ_APP, baseDeLaRama, cambiosDeLaRama, sinLineasNuevas, esLineaDeCodigo, tramos, tramosEnTexto } from "./lineas-nuevas.mjs";

// Chromium da la cobertura «precisa» de V8 (Playwright la pide con el detalle por bloques): por cada función, una lista
// de tramos del código fuente (desde y hasta, en caracteres) con las veces que se ha ejecutado. Los tramos van unos
// dentro de otros (la función entera, y dentro, un `if` que no se ha cumplido con 0), y vale el más interior. Se pinta
// cada carácter con su cuenta, de los tramos más grandes a los más pequeños, así el interior queda encima.
// Una línea se ha ejecutado si alguno de sus caracteres (sin contar los espacios) tiene una cuenta mayor que 0.
export function lineasEjecutadas(entrada) {
  const fuente = entrada.source || "";
  const cuentas = new Uint32Array(fuente.length);
  const rangos = [];
  for (const funcion of entrada.functions || []) for (const r of funcion.ranges || []) rangos.push(r);
  rangos.sort((a, b) => b.endOffset - b.startOffset - (a.endOffset - a.startOffset));
  for (const r of rangos) cuentas.fill(r.count, Math.max(0, r.startOffset), Math.min(fuente.length, r.endOffset));

  const ejecutadas = new Set();
  let inicio = 0;
  fuente.split("\n").forEach((linea, i) => {
    for (let c = 0; c < linea.length; c++) {
      if (cuentas[inicio + c] > 0 && !/\s/.test(linea[c])) {
        ejecutadas.add(i + 1);
        break;
      }
    }
    inicio += linea.length + 1;
  });
  return ejecutadas;
}

// Junta lo de la rama con lo medido. `entradas` es lo que devuelve `page.coverage.stopJSCoverage()`; `origen`, la
// dirección donde se sirve la raíz del repositorio (http://127.0.0.1:8420). Devuelve:
// { estado: "sin-base" | "sin-cambios" | "medido", como, huecos, archivos: [{ rel, nuevas, sinCaso, cargado }] }
// - `nuevas`: las líneas de código nuevas o cambiadas (sin las vacías, los comentarios y los cierres);
// - `sinCaso`: las de `nuevas` que ningún caso ha ejecutado;
// - `cargado`: si validacion/ ha llegado a cargar el módulo. Si no, todas sus líneas nuevas están sin caso, y el informe
//   lo dice así (un módulo nuevo que no está en el importmap de validacion/ ni lo importa nadie).
export function coberturaDeLaRama(entradas, origen) {
  const comparacion = baseDeLaRama();
  if (!comparacion) return { estado: "sin-base", archivos: [] };
  const { nuevas, huecos } = cambiosDeLaRama(comparacion.base);
  if (!nuevas.size) return { estado: "sin-cambios", como: comparacion.como, huecos, archivos: [] };

  const porArchivo = new Map();
  for (const entrada of entradas) {
    if (!entrada.url.startsWith(origen + "/")) continue;
    // Sin la consulta ni el fragmento: validacion/ pide los módulos por su ruta del importmap, tal cual.
    const rel = decodeURIComponent(new URL(entrada.url).pathname.slice(1));
    // Un mismo archivo puede salir más de una vez (si se pide dos veces): cuenta lo de todas.
    const previas = porArchivo.get(rel);
    const estas = lineasEjecutadas(entrada);
    porArchivo.set(rel, previas ? new Set([...previas, ...estas]) : estas);
  }

  const archivos = [];
  for (const [rel, numeros] of nuevas) {
    const texto = fs.readFileSync(path.join(RAIZ_APP, rel), "utf8").split("\n");
    const deCodigo = numeros.filter((n) => esLineaDeCodigo(texto[n - 1] || ""));
    if (!deCodigo.length) continue;
    const ejecutadas = porArchivo.get(rel);
    archivos.push({
      rel,
      nuevas: deCodigo,
      sinCaso: ejecutadas ? deCodigo.filter((n) => !ejecutadas.has(n)) : deCodigo,
      cargado: !!ejecutadas,
    });
  }
  return { estado: "medido", como: comparacion.como, huecos, archivos };
}

// El informe, para la consola y para el resumen de GitHub (Markdown), y las anotaciones de GitHub: un aviso en cada
// tramo de líneas sin caso, que GitHub enseña en la página de la ejecución y en los cambios de la rama (las 10 primeras
// de cada paso; el resumen las trae todas).
export function informeDeCobertura(resultado) {
  if (resultado.estado === "sin-base") {
    const texto = "Cobertura de lo nuevo: no se ha medido (no hay una rama main en este clon con la que comparar).";
    return { consola: texto, resumen: `### Cobertura de lo nuevo en logica/\n\n⚠️ ${texto}\n\n`, anotaciones: [] };
  }
  if (resultado.estado === "sin-cambios" || !resultado.archivos.length) {
    // Sin líneas nuevas, o con líneas nuevas que solo son comentarios, líneas en blanco o cierres de bloque.
    const texto =
      resultado.estado === "sin-cambios"
        ? `Cobertura de lo nuevo: ${sinLineasNuevas(resultado.huecos, resultado.como)}.`
        : `Cobertura de lo nuevo: lo que cambia la rama en logica/ son solo comentarios, líneas en blanco o cierres de ` +
          `bloque (comparado con ${resultado.como}).${notaDeHuecos(resultado.huecos)}`;
    return { consola: texto, resumen: `### Cobertura de lo nuevo en logica/\n\n${texto}\n\n`, anotaciones: [] };
  }
  const total = resultado.archivos.reduce((s, a) => s + a.nuevas.length, 0);
  const sinCaso = resultado.archivos.reduce((s, a) => s + a.sinCaso.length, 0);
  const cabecera =
    `Cobertura de lo nuevo: ${total - sinCaso} de ${total} líneas nuevas o cambiadas de logica/ las ejecuta algún caso ` +
    `de validacion/ (comparado con ${resultado.como}).${notaDeHuecos(resultado.huecos)}`;
  const filas = resultado.archivos.map((a) => {
    const sin = a.sinCaso.length ? tramosEnTexto(a.sinCaso) : "—";
    const nota = a.cargado ? "" : " (validacion/ no carga este módulo)";
    return { a, sin, nota };
  });
  const consola = [
    cabecera,
    ...filas.map(({ a, sin, nota }) => `  ${a.rel}: ${a.nuevas.length - a.sinCaso.length} / ${a.nuevas.length}${a.sinCaso.length ? `; sin caso: ${sin}` : ""}${nota}`),
  ].join("\n");
  const resumen =
    `### Cobertura de lo nuevo en logica/\n\n${sinCaso ? "⚠️" : "✅"} ${cabecera}\n\n` +
    "| Archivo | Con caso | Líneas sin caso |\n|---|---|---|\n" +
    filas.map(({ a, sin, nota }) => `| \`${a.rel}\` | ${a.nuevas.length - a.sinCaso.length} / ${a.nuevas.length} | ${sin}${nota} |`).join("\n") +
    "\n\n" +
    (sinCaso
      ? "Informa, no bloquea: cada línea sin caso es un sitio donde un fallo no pondría nada en rojo. Se añade el caso " +
        "(con el valor esperado calculado a mano) o se explica en la revisión por qué no hace falta.\n\n"
      : "");
  const anotaciones = [];
  for (const a of resultado.archivos) {
    for (const [desde, hasta] of tramos(a.sinCaso)) {
      anotaciones.push({
        archivo: a.rel,
        desde,
        hasta,
        titulo: "Sin caso en validacion/",
        mensaje: a.cargado
          ? `Ningún caso de validacion/ ejecuta ${desde === hasta ? "esta línea" : `las líneas ${desde}-${hasta}`}, nueva(s) en esta rama.`
          : "validacion/ no carga este módulo: ningún caso ejecuta sus líneas nuevas.",
      });
    }
  }
  return { consola, resumen, anotaciones };
}

// Donde la rama, además, solo quita líneas: no hay línea que medir, y se dice para que lo mire la revisión.
export function notaDeHuecos(huecos) {
  if (!huecos || !huecos.size) return "";
  const donde = [...huecos].map(([rel, lista]) => `${rel} (tras la línea ${lista.join(", ")})`);
  return ` Además, la rama solo quita líneas en ${donde.join("; ")}: ahí no queda línea que medir.`;
}

// En GitHub Actions, una anotación es una línea con un formato fijo en la salida del paso. Los saltos de línea y los
// signos que separan los campos van escapados, como pide GitHub.
export function anotacionDeGitHub(nivel, { archivo, desde, hasta, titulo, mensaje }) {
  const campo = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A").replace(/:/g, "%3A").replace(/,/g, "%2C");
  const datos = String(mensaje).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  return `::${nivel} file=${campo(archivo)},line=${desde},endLine=${hasta},title=${campo(titulo)}::${datos}`;
}
