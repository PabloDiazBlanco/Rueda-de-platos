// Qué líneas de logica/ trae una rama (15b-4; documentacion/pruebas-automaticas.md, «Cobertura y mutación»). Lo usan
// la cobertura (pruebas/validacion.spec.mjs: qué líneas nuevas no ejecuta ningún caso) y la mutación (mutacion/mutar.mjs:
// qué líneas se mutan). Las dos miran solo lo que cambia la rama, no toda la app: la idea de Pablo para el punto 15b es
// que cada subtarea responda de lo suyo, y mutar toda logica/ en cada push serían horas.
//
// Solo Node y git, sin dependencias, como comprobaciones-fijas.mjs.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
// La raíz del repositorio, como en playwright.config.mjs: la carpeta de encima de ci/, o RAIZ_APP si ci/ está instalado
// fuera de OneDrive (donde `npm ci` choca con los `.bin` de solo lectura).
export const RAIZ_APP = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "..");

// Lo que se mira: los módulos de cálculo de logica/ (solo .js: no hay otra cosa ahí). Fuera, logica/i18n-<idioma>.js: son los
// diccionarios de los cinco idiomas, solo texto. Cada texto nuevo sería una línea «sin caso» y un mutante que sobrevive
// (ningún caso compara la traducción de una frase), y el informe se llenaría de ruido en cada rama que añade una clave.
// Que las claves existan en los cinco ya lo mira ESLint (`clave-i18n`).
export const FUERA = new Set(["es", "en", "ca", "gl", "eu"].map((idioma) => `logica/i18n-${idioma}.js`));
export function seMira(rel) {
  return rel.startsWith("logica/") && rel.endsWith(".js") && !rel.slice("logica/".length).includes("/") && !FUERA.has(rel);
}

function git(...args) {
  return execFileSync("git", args, { cwd: RAIZ_APP, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
}

// La base con la que se compara:
// - BASE_COMPARACION, si se da (a mano, o desde el flujo de GitHub);
// - si no, el punto donde la rama sale de main (origin/main en GitHub, main en el ordenador). En main, ese punto es el
//   propio main: no hay nada nuevo que medir. Lo de main ya se midió en su rama antes de fusionarla (Pablo fusiona
//   avanzando main, sin commit de fusión), y la mutación ni siquiera corre allí.
// Devuelve null si no hay con qué comparar (un clon sin historia, sin main): quien llama lo dice y no mide nada.
export function baseDeLaRama() {
  const dada = (process.env.BASE_COMPARACION || "").trim();
  if (dada && !/^0+$/.test(dada)) {
    // Por su identificador completo: a mano se puede dar «main~3» o una etiqueta, y el informe dice qué commit era.
    let base = dada;
    try {
      base = git("rev-parse", "--verify", `${dada}^{commit}`).trim();
    } catch {
      // No está en este clon: git dará el error al comparar, con su motivo.
    }
    return { base, como: `la base dada (${base.slice(0, 7)})` };
  }
  for (const rama of ["origin/main", "main"]) {
    try {
      const base = git("merge-base", "HEAD", rama).trim();
      return { base, como: `donde la rama sale de ${rama} (${base.slice(0, 7)})` };
    } catch {
      // Esa rama no está en este clon: se prueba la siguiente.
    }
  }
  return null;
}

// Lee la salida de `git diff -U0` y devuelve, por archivo:
// - `nuevas`: los números de línea (del archivo tal como está ahora) que se añaden o cambian. Con -U0, cada trozo dice
//   «@@ -a,b +c,d @@»: d líneas nuevas desde la c (sin «,d», una sola);
// - `huecos`: dónde la rama solo quita líneas (d = 0): la c es la línea de ahora que queda justo antes del hueco. Quitar
//   una línea también cambia lo que hace el código (una guarda `if (…) return;`, un sumando), pero ya no hay línea que
//   medir ni que mutar: se dice en el informe, para que no parezca que la rama no toca logica/.
export function leerDiff(texto) {
  const nuevas = new Map();
  const huecos = new Map();
  let archivo = null;
  let origen = null;
  for (const linea of texto.split("\n")) {
    if (linea.startsWith("--- ")) {
      origen = linea.slice(4).trim().replace(/^a\//, "");
      continue;
    }
    if (linea.startsWith("+++ ")) {
      const destino = linea.slice(4).trim();
      archivo = destino === "/dev/null" ? null : destino.replace(/^b\//, "");
      // Un módulo borrado entero (`+++ /dev/null`): un hueco «0» del archivo de antes, que el informe dice como «borra».
      if (!archivo && origen && origen !== "/dev/null") huecos.set(origen, [0]);
      continue;
    }
    const trozo = archivo && linea.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (!trozo) continue;
    const desde = Number(trozo[1]);
    const cuantas = trozo[2] === undefined ? 1 : Number(trozo[2]);
    if (cuantas === 0) {
      if (!huecos.has(archivo)) huecos.set(archivo, []);
      huecos.get(archivo).push(desde);
      continue;
    }
    if (!nuevas.has(archivo)) nuevas.set(archivo, new Set());
    for (let n = desde; n < desde + cuantas; n++) nuevas.get(archivo).add(n);
  }
  return { nuevas, huecos };
}

// Lo que cambia la rama en logica/ respecto a la base:
// - `nuevas`: Map «logica/x.js» → números de línea nuevos o cambiados, ordenados;
// - `huecos`: Map «logica/x.js» → líneas tras las que la rama solo quita (ver `leerDiff`).
// Cómo se compara:
// - con la carpeta tal como está (también lo que aún no está en un commit), como comprobaciones-fijas.mjs: a mano,
//   avisa antes del commit; en GitHub, la carpeta es el commit;
// - un módulo nuevo que git aún no conoce cuenta entero. También uno movido con `mv` sin `git add`: git aún no sabe que
//   es el mismo (en GitHub, con todo en un commit, sí lo sabe);
// - con la detección de renombrados (`-M`, puesta aquí y no dejada a la configuración del ordenador): mover un archivo
//   sin cambiarlo no trae líneas nuevas (mover un módulo de logica/ solo cambia sus registros, CLAUDE.md), y si se cambia
//   algo al moverlo, solo cuenta lo cambiado. Los prefijos `a/` y `b/` también van fijos: con `diff.noprefix` o
//   `diff.mnemonicPrefix` en la configuración de git, las rutas saldrían de otra forma y no se leería ninguna línea.
export function cambiosDeLaRama(base) {
  const salida = git(
    "diff", "-U0", "-M", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/", base, "--", "logica/"
  );
  const { nuevas, huecos } = leerDiff(salida);
  for (const rel of git("ls-files", "--others", "--exclude-standard", "--", "logica/").split("\n").filter(Boolean)) {
    const texto = fs.readFileSync(path.join(RAIZ_APP, rel), "utf8");
    nuevas.set(rel, new Set(texto.split("\n").map((_, i) => i + 1)));
  }
  const ordenado = (mapa, convertir) =>
    new Map(
      [...mapa]
        .filter(([rel]) => seMira(rel))
        .map(([rel, valor]) => [rel, convertir(valor)])
        .filter(([, lista]) => lista.length)
        .sort(([a], [b]) => a.localeCompare(b))
    );
  return {
    nuevas: ordenado(nuevas, (numeros) => [...numeros].sort((a, b) => a - b)),
    huecos: ordenado(huecos, (lista) => [...lista].sort((a, b) => a - b)),
  };
}

// Lo que se dice cuando la rama no añade ni cambia líneas de logica/: si solo quita alguna, dónde.
// «en logica/x.js (al principio, tras la línea 40)», o «borra logica/x.js» si el archivo ya no existe (un módulo quitado
// entero no deja líneas en el diff del lado nuevo).
export function dondeSeQuita(rel, lista) {
  if (!fs.existsSync(path.join(RAIZ_APP, rel))) return `borra ${rel}`;
  const sitios = lista.map((n) => (n === 0 ? "al principio" : `tras la línea ${n}`));
  return `en ${rel} (${sitios.join(", ")})`;
}

export function sinLineasNuevas(huecos, como) {
  const donde = [...huecos].map(([rel, lista]) => dondeSeQuita(rel, lista));
  return donde.length
    ? `la rama no añade ni cambia líneas de logica/, solo quita: ${donde.join("; ")}. No queda línea que medir ` +
        `(comparado con ${como}). Lo quitado lo mira la revisión`
    : `la rama no añade ni cambia líneas de logica/ (comparado con ${como})`;
}

// Agrupa números de línea seguidos en tramos [desde, hasta]: 3,4,5,9 → [3,5],[9,9].
export function tramos(numeros) {
  const lista = [];
  for (const n of numeros) {
    const ultimo = lista[lista.length - 1];
    if (ultimo && n === ultimo[1] + 1) ultimo[1] = n;
    else lista.push([n, n]);
  }
  return lista;
}

// Escribe los tramos como se leen: «12-15, 40, 52-53».
export function tramosEnTexto(numeros) {
  return tramos(numeros)
    .map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`))
    .join(", ");
}

// ¿La línea tiene código que se ejecuta? Las que no (en blanco, solo un comentario, o solo el cierre de un bloque: «}»,
// «});», «]») no se cuentan: no dicen nada de si un caso pasa por ahí, y un cierre sin ejecutar ya sale con la línea que
// abre su bloque. Es una lectura por líneas, no un analizador: una línea de en medio de un comentario /* … */ que no
// empieza por «*» contaría como código. La app escribe los comentarios con «//», así que no pasa.
export function esLineaDeCodigo(texto) {
  const t = texto.trim();
  if (!t) return false;
  if (t.startsWith("//") || t.startsWith("/*") || t.startsWith("*")) return false;
  return !/^[\s})\];,]*$/.test(t);
}
