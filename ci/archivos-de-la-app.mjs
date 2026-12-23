// Qué archivos del repositorio son de la app y tienen que llegar a la web tal cual, byte a byte
// (documentacion/pruebas-automaticas.md). Está en un solo sitio porque lo miran dos comprobaciones que tienen que
// hablar de lo mismo:
// - «Lo de la app llega tal cual a la web» (.github/workflows/calidad.yml), antes de publicar: que Jekyll no los deja
//   fuera ni los cambia. Usa este archivo como programa: escribe la lista separada por el carácter nulo;
// - ci/web-publicada.mjs, después de publicar: que la web de verdad sirve los de ese commit.
//
// Los .md no están: Jekyll los convierte en .html, así que no llegan iguales a propósito.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXTENSIONES = [".html", ".js", ".jsx", ".json", ".svg", ".css"];
// Lo versionado que no es parte de la web, o que está en ella sin que la app lo use (functions/ va aparte).
const FUERA = ["ci/", ".github/", ".claude/", "functions/"];

export function esDeLaApp(ruta) {
  return EXTENSIONES.some((e) => ruta.endsWith(e)) && !FUERA.some((c) => ruta.startsWith(c));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lista = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter(esDeLaApp);
  process.stdout.write(lista.map((ruta) => ruta + "\0").join(""));
}
