// Qué se muta (15b-4; documentacion/pruebas-automaticas.md, «Cobertura y mutación»). Aparte de mutar.mjs y sin
// dependencias (solo Node y git): el trabajo de GitHub lo pregunta antes de instalar ci/ y Chromium (hay-que-mutar.mjs),
// y si no hay nada que mutar, se ahorra ese minuto en cada push de una rama que no toca logica/.

import fs from "node:fs";
import path from "node:path";
import { RAIZ_APP, baseDeLaRama, cambiosDeLaRama, sinLineasNuevas, tramos } from "../lineas-nuevas.mjs";

// Lo que se puede pedir en MUTAR: un módulo de logica/ entero (`logica/peso.js`), un tramo (`logica/peso.js:10-40`) o una
// línea (`logica/peso.js:74`, que se pasa a Stryker como `:74-74`: Stryker solo entiende tramos). Se comprueba antes de
// lanzar nada: con una ruta mal escrita o una línea sola, Stryker avisaba de que no encontraba nada, mutaba cero y la
// ejecución salía en verde diciendo «no da ningún mutante», y quien lo había lanzado para medir un módulo creía que ya
// estaba medido. La ruta, con sus mayúsculas exactas (como en GitHub Pages: `logica/Peso.js` no es `logica/peso.js`).
export function leerMutar(dado) {
  const patrones = [];
  const errores = [];
  const enLogica = new Set(fs.readdirSync(path.join(RAIZ_APP, "logica")));
  const trozos = dado.split(",").map((p) => p.trim()).filter(Boolean);
  // Solo comas y espacios: no pide nada. Mejor decirlo que medir lo de la rama sin que quien lo lanzó lo sepa.
  if (!trozos.length) errores.push(`«${dado}»: no pide ningún archivo`);
  for (const trozo of trozos) {
    const m = trozo.match(/^logica\/([^/:]+\.js)(?::(\d+)(?:-(\d+))?)?$/);
    if (!m) {
      errores.push(`«${trozo}»: no es «logica/archivo.js», «logica/archivo.js:desde-hasta» ni «logica/archivo.js:línea»`);
      continue;
    }
    const [, nombre, desde, hasta] = m;
    if (!enLogica.has(nombre)) {
      const parecido = [...enLogica].find((n) => n.toLowerCase() === nombre.toLowerCase());
      errores.push(`«${trozo}»: no hay ningún logica/${nombre}${parecido ? ` (¿logica/${parecido}?)` : ""}`);
      continue;
    }
    if (desde === undefined) {
      patrones.push(`logica/${nombre}`);
      continue;
    }
    const a = Number(desde);
    const b = hasta === undefined ? a : Number(hasta);
    if (a < 1 || b < a) {
      errores.push(`«${trozo}»: el tramo tiene que ir de una línea a otra igual o mayor, desde la 1`);
      continue;
    }
    // Un tramo que empieza después del final no da ningún mutante, y el resumen preguntaría si son comentarios.
    const total = fs.readFileSync(path.join(RAIZ_APP, "logica", nombre), "utf8").replace(/\n$/, "").split("\n").length;
    if (a > total) {
      errores.push(`«${trozo}»: logica/${nombre} tiene ${total} líneas`);
      continue;
    }
    patrones.push(`logica/${nombre}:${a}-${b}`);
  }
  return { patrones, errores };
}

// Devuelve { patrones, como, explicacion, error }:
// - `patrones`: lo que se pasa a Stryker (vacío: nada que mutar, y `explicacion` dice por qué);
// - `error`: MUTAR mal escrito (no se puede medir lo pedido: la ejecución sale en rojo).
// Lo de la rama se muta por tramos de líneas nuevas («logica/x.js:12-15»). Stryker solo coge un mutante si cabe entero en
// un tramo: un cambio de una sola línea dentro de una función no muta la función entera.
export function queMutar() {
  const dado = (process.env.MUTAR || "").trim();
  if (dado) {
    const { patrones, errores } = leerMutar(dado);
    if (errores.length) return { patrones: [], error: `MUTAR no se entiende:\n  - ${errores.join("\n  - ")}` };
    return { patrones, como: `lo pedido en MUTAR (${dado})`, pedido: true };
  }
  const comparacion = baseDeLaRama();
  if (!comparacion) {
    return { patrones: [], explicacion: "no se ha medido (no hay una rama main en este clon con la que comparar)", sinBase: true };
  }
  const { nuevas, huecos } = cambiosDeLaRama(comparacion.base);
  const patrones = [];
  for (const [rel, numeros] of nuevas) {
    for (const [desde, hasta] of tramos(numeros)) patrones.push(`${rel}:${desde}-${hasta}`);
  }
  if (!patrones.length) return { patrones, explicacion: `${sinLineasNuevas(huecos, comparacion.como)}. Nada que mutar` };
  return { patrones, como: `las líneas nuevas o cambiadas de logica/ (comparado con ${comparacion.como})`, huecos };
}
