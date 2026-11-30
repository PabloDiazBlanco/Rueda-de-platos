// Comprobaciones fijas de FoodDraft (15b-1; documentacion/pruebas-automaticas.md): lo que se puede mirar en los
// archivos, sin navegador ni dependencias (solo Node y git). Corre en cada push, en la máquina de GitHub, y también
// a mano: `node ci/comprobaciones-fijas.mjs`, desde cualquier carpeta.
//
// Por qué existe, si ya está validacion/:
// - Las mayúsculas. Windows no distingue `Macros.js` de `macros.js` y GitHub Pages sí: un import mal escrito
//   funciona en el ordenador de Pablo y rompe la app de todos al subir. Aquí se compara letra a letra con lo que hay
//   en disco, así que el fallo sale también ejecutándolo en Windows.
// - Lo que validacion/ no carga: auth-bootstrap.jsx, las páginas legales y la lista de sw.js. Un fallo en sus rutas
//   solo se vería en la app real.
// - CACHE_NAME, que hasta ahora «no lo comprueba nadie» (CLAUDE.md). Si un push añade un archivo que guarda el
//   service worker y no sube CACHE_NAME, el aparato que ya tiene la app no reinstala el service worker y el archivo
//   nuevo no queda guardado para abrir sin conexión (documentacion/arquitectura.md, «Service worker»).
//
// Enseña todos los errores (no para en el primero), para arreglarlos de una vez, y sale con código 1 si hay alguno.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// La raíz del repositorio es la carpeta de encima de ci/. RAIZ_APP la cambia: sirve para ejecutar una copia de ci/
// instalada fuera de OneDrive contra el repositorio (documentacion/pruebas-automaticas.md, «En el ordenador»).
const RAIZ = process.env.RAIZ_APP
  ? path.resolve(process.env.RAIZ_APP)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const errores = [];
const avisos = [];
const hechas = [];
// Un mismo fallo (un import roto en un archivo que cargan dos páginas) se cuenta una vez.
const yaDichos = new Set();
function error(archivo, mensaje) {
  const clave = archivo + "|" + mensaje;
  if (yaDichos.has(clave)) return;
  yaDichos.add(clave);
  errores.push({ archivo, mensaje });
}
function aviso(archivo, mensaje) {
  avisos.push({ archivo, mensaje });
}

function leer(rel) {
  return fs.readFileSync(path.join(RAIZ, rel), "utf8");
}

// ---------- Existencia con las mayúsculas exactas ----------
// fs.existsSync no vale: en Windows (y en macOS) dice que existe aunque las mayúsculas no coincidan. Se recorre la
// ruta carpeta a carpeta y se busca cada nombre tal cual entre lo que hay en disco.
const listados = new Map();
function nombresEn(dirRel) {
  if (!listados.has(dirRel)) {
    let nombres = null;
    try {
      nombres = fs.readdirSync(path.join(RAIZ, dirRel));
    } catch {
      nombres = null;
    }
    listados.set(dirRel, nombres);
  }
  return listados.get(dirRel);
}
function existeExacto(rel) {
  if (rel === "") return true;
  let dir = "";
  for (const parte of rel.split("/")) {
    const nombres = nombresEn(dir);
    if (!nombres || !nombres.includes(parte)) return false;
    dir = dir ? dir + "/" + parte : parte;
  }
  return true;
}
// Si la ruta no existe tal cual pero sí con otras mayúsculas, se dice cuál es la de verdad: es justo el fallo que
// Windows esconde, y verlo escrito ahorra buscarlo.
function rutaConOtrasMayusculas(rel) {
  let dir = "";
  for (const parte of rel.split("/")) {
    const nombres = nombresEn(dir);
    const real = nombres && nombres.find((n) => n.toLowerCase() === parte.toLowerCase());
    if (!real) return null;
    dir = dir ? dir + "/" + real : real;
  }
  return dir;
}
function esArchivo(rel) {
  try {
    return fs.statSync(path.join(RAIZ, rel)).isFile();
  } catch {
    return false;
  }
}

// Ruta relativa (de un import, de un src) → ruta desde la raíz del repositorio, con «/». null si se sale de la raíz.
function resolver(desdeArchivo, ruta) {
  const limpia = ruta.split("#")[0].split("?")[0];
  const unida = path.posix.normalize(path.posix.join(path.posix.dirname(desdeArchivo), limpia));
  if (unida === "..") return null;
  if (unida.startsWith("../")) return null;
  return unida === "." ? "" : unida.replace(/\/$/, "");
}

// Comprueba una ruta local y dice qué pasa si no está. `que` explica de dónde sale (para el mensaje). `desde` es el
// archivo desde el que se lee la ruta, si no es el mismo que se nombra en el mensaje: las entradas de
// ui/archivos.json, por ejemplo, van desde la raíz (las piden sw.js y el cargador), no desde ui/.
function comprobarRuta(archivo, ruta, que, desde = archivo) {
  if (ruta.startsWith("/")) {
    // En GitHub Pages la app vive en /Rueda-de-platos/: una ruta que empieza por «/» apunta fuera de ella.
    error(archivo, `${que}: «${ruta}» empieza por «/» y en GitHub Pages saldría de la carpeta de la app; usa una ruta relativa`);
    return null;
  }
  const rel = resolver(desde, ruta);
  if (rel === null) {
    error(archivo, `${que}: «${ruta}» sale de la carpeta del repositorio`);
    return null;
  }
  if (existeExacto(rel)) return rel;
  const otra = rutaConOtrasMayusculas(rel);
  if (otra) {
    error(archivo, `${que}: «${ruta}» no existe tal cual; en disco es «${otra}». Windows no nota la diferencia de mayúsculas, GitHub Pages sí`);
  } else {
    error(archivo, `${que}: «${ruta}» no existe`);
  }
  return null;
}

function esExterna(ruta) {
  return /^(https?:)?\/\//.test(ruta) || /^(data|mailto|blob):/.test(ruta);
}
function esRelativa(esp) {
  return esp.startsWith("./") || esp.startsWith("../") || esp.startsWith("/");
}

// ---------- Leer los imports de un archivo de código ----------
// Sin analizador de JavaScript (no hay dependencias): expresiones regulares sobre las formas que usa la app.
// - import … from "x" y export … from "x", empezando la línea (así no se cuentan los que salen en un comentario, que
//   empiezan por «//» o «*»). El trozo entre «import» y «from» puede ocupar varias líneas (imports largos).
// - import "x" (solo por su efecto).
// - import("x") con el texto escrito tal cual (los dinámicos con una variable, como el de cargador-ui.js, no se
//   pueden comprobar sin ejecutar; los cubre validacion/), salvo en una línea de comentario.
function importsDe(codigo) {
  const encontrados = [];
  const lineaDe = (indice) => codigo.slice(0, indice).split("\n").length;
  const reEstatico = /^[ \t]*(?:import|export)\b[^;"'`]*?\bfrom\s*(["'])([^"'\n]+)\1/gm;
  const reEfecto = /^[ \t]*import\s*(["'])([^"'\n]+)\1/gm;
  const reDinamico = /\bimport\(\s*(["'])([^"'\n]+)\1\s*\)/g;
  for (const re of [reEstatico, reEfecto]) {
    for (const m of codigo.matchAll(re)) encontrados.push({ esp: m[2], linea: lineaDe(m.index) });
  }
  for (const m of codigo.matchAll(reDinamico)) {
    const inicioLinea = codigo.lastIndexOf("\n", m.index) + 1;
    const antes = codigo.slice(inicioLinea, m.index);
    if (antes.includes("//") || /^\s*(\*|\/\*)/.test(antes)) continue;
    encontrados.push({ esp: m[2], linea: lineaDe(m.index) });
  }
  return encontrados;
}

// ---------- Las páginas y lo que carga cada una ----------
// Cada página tiene su importmap, y un nombre corto solo funciona si está en el de la página que carga el archivo.
// Por eso se sigue, página a página, todo lo que carga: sus <script>, los imports de cada archivo (relativos o por
// nombre corto) y, si llega a cargador-ui.js, app.jsx y los archivos de ui/archivos.json, que el cargador trae con
// fetch. Así se sabe, por ejemplo, que logica/i18n.js también lo cargan las páginas legales: si un día importara
// otro módulo, tendría que estar también en sus importmaps.
const PAGINAS = ["index.html", "validacion/index.html", "privacidad.html", "terminos.html"];

function importmapDe(pagina, html) {
  const m = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  if (!m) return {};
  try {
    return JSON.parse(m[1]).imports || {};
  } catch (e) {
    error(pagina, `el importmap no es JSON válido: ${e.message}`);
    return {};
  }
}

function leerArchivosUi() {
  let lista;
  try {
    lista = JSON.parse(leer("ui/archivos.json"));
  } catch (e) {
    error("ui/archivos.json", `no se puede leer como JSON: ${e.message}`);
    return [];
  }
  if (!Array.isArray(lista)) {
    error("ui/archivos.json", "tiene que ser una lista de rutas");
    return [];
  }
  return lista;
}
const ARCHIVOS_UI = leerArchivosUi();

const importmaps = {};
let rutasDeImportmaps = 0;
for (const pagina of PAGINAS) {
  if (!existeExacto(pagina)) {
    error(pagina, "la página no existe");
    continue;
  }
  const html = leer(pagina);
  const mapa = importmapDe(pagina, html);
  importmaps[pagina] = mapa;

  // Las rutas del importmap (las locales; las de los CDN no se pueden mirar aquí).
  for (const [nombre, ruta] of Object.entries(mapa)) {
    if (esExterna(ruta)) continue;
    rutasDeImportmaps++;
    comprobarRuta(pagina, ruta, `importmap, «${nombre}»`);
  }

  // Las rutas locales del HTML (src, href y el registro del service worker), fuera del importmap.
  const sinImportmap = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, "");
  const rutasHtml = [
    ...[...sinImportmap.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]),
    ...[...sinImportmap.matchAll(/serviceWorker\.register\(\s*["']([^"']+)["']/g)].map((m) => m[1]),
  ];
  for (const ruta of rutasHtml) {
    if (esExterna(ruta) || ruta.startsWith("#")) continue;
    comprobarRuta(pagina, ruta, "enlace o script");
  }

  // Lo que carga la página, siguiendo los imports.
  const pendientes = []; // { archivo, codigo? }
  const vistos = new Set();
  const encolar = (rel) => {
    if (rel && !vistos.has(rel)) {
      vistos.add(rel);
      pendientes.push(rel);
    }
  };
  // Los <script type="module"> escritos en la propia página: sus imports se miran como si fueran un archivo más.
  const modulosEnLinea = [...sinImportmap.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const deScripts = [...sinImportmap.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).filter((r) => !esExterna(r));
  for (const ruta of deScripts) {
    const rel = resolver(pagina, ruta);
    if (rel !== null && existeExacto(rel)) encolar(rel);
  }

  const revisarImports = (archivo, codigo) => {
    for (const { esp, linea } of importsDe(codigo)) {
      if (esExterna(esp)) continue;
      if (esRelativa(esp)) {
        const rel = comprobarRuta(archivo, esp, `import (línea ${linea})`);
        if (rel !== null && esArchivo(rel)) encolar(rel);
        continue;
      }
      // Nombre corto: tiene que estar en el importmap de esta página.
      if (!(esp in mapa)) {
        error(archivo, `import (línea ${linea}): «${esp}» no está en el importmap de ${pagina}, que carga este archivo`);
        continue;
      }
      const destino = mapa[esp];
      if (esExterna(destino)) continue;
      const rel = resolver(pagina, destino);
      if (rel !== null && existeExacto(rel) && esArchivo(rel)) encolar(rel);
    }
  };

  for (const codigo of modulosEnLinea) revisarImports(pagina, codigo);
  while (pendientes.length) {
    const archivo = pendientes.shift();
    if (!/\.(m?js|jsx)$/.test(archivo)) continue;
    revisarImports(archivo, leer(archivo));
    // cargador-ui.js trae app.jsx y la interfaz con fetch, no con import: se añaden a lo que carga la página.
    if (archivo === "cargador-ui.js") {
      encolar("app.jsx");
      for (const ruta of ARCHIVOS_UI) if (typeof ruta === "string" && existeExacto(ruta)) encolar(ruta);
    }
  }
}
hechas.push(`importmaps de ${PAGINAS.length} páginas (${rutasDeImportmaps} rutas locales) y lo que carga cada una`);

// ---------- ui/archivos.json ----------
// Cada entrada existe con sus mayúsculas, ninguna repetida, y todo archivo .js/.jsx de ui/ está en la lista (el
// cargador y sw.js solo conocen los de la lista: uno fuera no se carga ni se guarda para abrir sin conexión).
{
  const vistas = new Set();
  for (const ruta of ARCHIVOS_UI) {
    if (typeof ruta !== "string") {
      error("ui/archivos.json", `una entrada no es un texto: ${JSON.stringify(ruta)}`);
      continue;
    }
    if (vistas.has(ruta)) error("ui/archivos.json", `«${ruta}» está repetido`);
    vistas.add(ruta);
    if (!ruta.startsWith("ui/")) error("ui/archivos.json", `«${ruta}» no está dentro de ui/`);
    comprobarRuta("ui/archivos.json", ruta, "entrada", "index.html");
  }
  const enDisco = [];
  const recorrer = (dirRel) => {
    for (const nombre of nombresEn(dirRel) || []) {
      const rel = dirRel + "/" + nombre;
      if (fs.statSync(path.join(RAIZ, rel)).isDirectory()) recorrer(rel);
      else if (/\.(js|jsx)$/.test(nombre)) enDisco.push(rel);
    }
  };
  recorrer("ui");
  for (const rel of enDisco) {
    if (!vistas.has(rel)) error("ui/archivos.json", `falta «${rel}»: sin estar en la lista, ni el cargador lo carga ni sw.js lo guarda`);
  }
  hechas.push(`ui/archivos.json (${ARCHIVOS_UI.length} archivos)`);
}

// ---------- FILES_TO_CACHE y CACHE_NAME de sw.js ----------
const SW = existeExacto("sw.js") ? leer("sw.js") : "";
function cacheNameDe(codigo) {
  const m = codigo.match(/const CACHE_NAME = "([^"]+)"/);
  return m ? m[1] : null;
}
function filesToCacheDe(codigo) {
  const m = codigo.match(/const FILES_TO_CACHE = \[([\s\S]*?)\];/);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : null;
}
const CACHE_NAME = cacheNameDe(SW);
const FILES_TO_CACHE = filesToCacheDe(SW);
if (!SW) error("sw.js", "no existe");
else {
  if (!CACHE_NAME) error("sw.js", "no se encuentra `const CACHE_NAME = \"…\"` (esta comprobación lo lee así)");
  if (!FILES_TO_CACHE) error("sw.js", "no se encuentra `const FILES_TO_CACHE = [ … ];` (esta comprobación lo lee así)");
}
for (const ruta of FILES_TO_CACHE || []) {
  if (ruta === "./") continue;
  comprobarRuta("sw.js", ruta, "FILES_TO_CACHE");
}
if (FILES_TO_CACHE) hechas.push(`FILES_TO_CACHE de sw.js (${FILES_TO_CACHE.length} rutas)`);

// ---------- Cada módulo de logica/, registrado en sus tres sitios ----------
// CLAUDE.md, «Archivo nuevo: dónde se registra». Un módulo sin registrar hace que deje de cargar todo lo que lo
// importa (en la app o en validacion/), y fuera de FILES_TO_CACHE no abre sin conexión hasta pedirse una vez.
{
  const modulos = (nombresEn("logica") || []).filter((n) => n.endsWith(".js")).map((n) => n.slice(0, -3));
  const cacheados = new Set((FILES_TO_CACHE || []).map((r) => resolver("sw.js", r)));
  for (const nombre of modulos) {
    const rel = `logica/${nombre}.js`;
    const enIndex = importmaps["index.html"] && importmaps["index.html"][nombre];
    if (enIndex !== `./${rel}`) {
      error("index.html", enIndex
        ? `importmap: «${nombre}» apunta a «${enIndex}» y tendría que ser «./${rel}»`
        : `importmap: falta «"${nombre}": "./${rel}"»`);
    }
    const enValidacion = importmaps["validacion/index.html"] && importmaps["validacion/index.html"][nombre];
    if (enValidacion !== `../${rel}`) {
      error("validacion/index.html", enValidacion
        ? `importmap: «${nombre}» apunta a «${enValidacion}» y tendría que ser «../${rel}»`
        : `importmap: falta «"${nombre}": "../${rel}"»`);
    }
    if (FILES_TO_CACHE && !cacheados.has(rel)) error("sw.js", `FILES_TO_CACHE: falta «./${rel}»`);
  }
  hechas.push(`registro de los ${modulos.length} módulos de logica/ (dos importmaps y FILES_TO_CACHE)`);
}

// ---------- CACHE_NAME sube si se añade un archivo que guarda el service worker ----------
// Se compara con la base: en una rama, el punto donde sale de main (todo lo que la rama añade); en un push a main,
// lo que había antes del push (BASE_COMPARACION, que pone el flujo de GitHub). «Una vez por push que añada
// archivos» (CLAUDE.md): da igual cuántos se añadan, basta con que CACHE_NAME sea distinto del de la base.
// Se mira la carpeta tal como está (también lo no guardado en un commit), para que a mano avise antes del commit.
function git(...args) {
  return execFileSync("git", args, { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function baseDeComparacion() {
  const dada = (process.env.BASE_COMPARACION || "").trim();
  if (dada && !/^0+$/.test(dada)) return { base: dada, como: `antes de este push (${dada.slice(0, 7)})` };
  for (const rama of ["origin/main", "main"]) {
    try {
      const base = git("merge-base", "HEAD", rama);
      return { base, como: `donde esta rama sale de ${rama} (${base.slice(0, 7)})` };
    } catch {
      // Esa rama no existe aquí: se prueba la siguiente.
    }
  }
  return null;
}
if (CACHE_NAME && FILES_TO_CACHE) {
  const comparacion = baseDeComparacion();
  if (!comparacion) {
    aviso("sw.js", "no se ha podido comparar CACHE_NAME: no hay una rama main con la que comparar");
  } else {
    try {
      const nuevos = [
        ...git("diff", "--name-only", "--no-renames", "--diff-filter=A", comparacion.base).split("\n"),
        ...git("ls-files", "--others", "--exclude-standard").split("\n"),
      ].filter(Boolean);
      const guardados = new Set([
        ...FILES_TO_CACHE.map((r) => resolver("sw.js", r)),
        ...ARCHIVOS_UI.filter((r) => typeof r === "string"),
      ]);
      const nuevosGuardados = [...new Set(nuevos.filter((r) => guardados.has(r)))];
      if (nuevosGuardados.length) {
        const antes = cacheNameDe(git("show", `${comparacion.base}:sw.js`));
        if (antes === CACHE_NAME) {
          error("sw.js", `se añaden archivos que guarda el service worker (${nuevosGuardados.join(", ")}) y CACHE_NAME sigue en «${CACHE_NAME}», como ${comparacion.como}: súbelo en uno`);
        }
        hechas.push(`CACHE_NAME: ${nuevosGuardados.length} archivo(s) nuevo(s) que guarda el service worker, y CACHE_NAME ${antes === CACHE_NAME ? "sin subir" : `pasa de «${antes}» a «${CACHE_NAME}»`}`);
      } else {
        hechas.push(`CACHE_NAME: no se añade ningún archivo que guarde el service worker (comparado con ${comparacion.como})`);
      }
    } catch (e) {
      aviso("sw.js", `no se ha podido comparar CACHE_NAME con ${comparacion.como}: ${String(e.message).split("\n")[0]}`);
    }
  }
}

// ---------- Resultado ----------
const enGitHub = process.env.GITHUB_ACTIONS === "true";
// En GitHub, cada error sale también como anotación (se ve en el resumen de la ejecución, junto al archivo).
const anotar = (tipo, { archivo, mensaje }) => {
  if (enGitHub) console.log(`::${tipo} file=${archivo}::${mensaje.replace(/\n/g, " ")}`);
};

console.log("Comprobaciones fijas de FoodDraft\n");
for (const h of hechas) console.log(`  · ${h}`);
console.log("");
for (const a of avisos) {
  console.log(`AVISO  ${a.archivo}: ${a.mensaje}`);
  anotar("warning", a);
}
for (const e of errores) {
  console.log(`ERROR  ${e.archivo}: ${e.mensaje}`);
  anotar("error", e);
}
const resumen = errores.length
  ? `${errores.length} error(es): hay que arreglarlos antes de subir.`
  : "Todo en orden.";
console.log((errores.length || avisos.length ? "\n" : "") + resumen);

if (enGitHub && process.env.GITHUB_STEP_SUMMARY) {
  const lineas = ["### Comprobaciones fijas", "", ...hechas.map((h) => `- ${h}`), ""];
  for (const a of avisos) lineas.push(`- ⚠️ \`${a.archivo}\`: ${a.mensaje}`);
  for (const e of errores) lineas.push(`- ❌ \`${e.archivo}\`: ${e.mensaje}`);
  lineas.push("", `**${resumen}**`, "");
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lineas.join("\n"));
}

process.exit(errores.length ? 1 : 0);
