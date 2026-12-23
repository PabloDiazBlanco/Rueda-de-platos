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
    let nombres;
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

function git(...args) {
  return execFileSync("git", args, { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

// ---------- Lo que se sube: los nombres que guarda git ----------
// En Windows, el disco no basta. Con `core.ignorecase` (lo normal allí), si se cambia `modal.jsx` por `Modal.jsx` en el
// Explorador, git sigue guardando `modal.jsx`: en el disco todo cuadra, y en GitHub (que recibe lo de git) no. Por
// eso, cuando hay git, una ruta tiene que estar también entre lo que se sube: lo versionado más lo nuevo que no está
// en .gitignore, con sus mayúsculas exactas. En la máquina de GitHub las dos cosas coinciden siempre.
const enGit = (() => {
  try {
    const lista = [
      ...git("ls-files", "-z").split("\0"),
      ...git("ls-files", "-z", "--others", "--exclude-standard").split("\0"),
    ].filter(Boolean);
    const conjunto = new Set();
    for (const ruta of lista) {
      // También cada carpeta por la que pasa, para poder preguntar por una carpeta («ui/comun»).
      const partes = ruta.split("/");
      for (let i = 1; i <= partes.length; i++) conjunto.add(partes.slice(0, i).join("/"));
    }
    return conjunto;
  } catch {
    return null; // Sin git (una copia suelta): solo se mira el disco.
  }
})();
function enGitConOtrasMayusculas(rel) {
  if (!enGit) return null;
  const buscada = rel.toLowerCase();
  for (const ruta of enGit) if (ruta.toLowerCase() === buscada) return ruta;
  return null;
}

// Ruta relativa (de un import, de un src) → ruta desde la raíz del repositorio, con «/». null si se sale de la raíz.
function resolver(desdeArchivo, ruta) {
  const limpia = ruta.split("#")[0].split("?")[0];
  // Sin la barra final: «./» es la carpeta de la raíz, igual que «.».
  const unida = path.posix.normalize(path.posix.join(path.posix.dirname(desdeArchivo), limpia)).replace(/\/$/, "");
  if (unida === "..") return null;
  if (unida.startsWith("../")) return null;
  return unida === "." ? "" : unida;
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
  if (existeExacto(rel)) {
    if (!enGit || rel === "" || enGit.has(rel)) return rel;
    const enGitEs = enGitConOtrasMayusculas(rel);
    error(
      archivo,
      enGitEs
        ? `${que}: «${ruta}» está así en disco, pero git lo guarda como «${enGitEs}», y eso es lo que llega a GitHub. En Windows, un cambio solo de mayúsculas no llega a git: hazlo con «git mv»`
        : `${que}: «${ruta}» está en disco, pero no se sube (está en .gitignore)`
    );
    return null;
  }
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
// - import("x") con el texto escrito tal cual, también entre comillas invertidas si no lleva `${…}` (los dinámicos con
//   una variable, como el de cargador-ui.js, no se pueden comprobar sin ejecutar; los cubre validacion/), salvo en una
//   línea de comentario.
// Lo que no ve: un import que no empieza la línea (detrás de otra instrucción en la misma línea). La app no escribe
// así, y para que un fallo de este lector no se salte media comprobación en silencio, más abajo se mira que el
// recorrido de cada página llegue a sus archivos clave.
function importsDe(codigo) {
  const encontrados = [];
  const lineaDe = (indice) => codigo.slice(0, indice).split("\n").length;
  const reEstatico = /^[ \t]*(?:import|export)\b[^;"'`]*?\bfrom\s*(["'])([^"'\n]+)\1/gm;
  const reEfecto = /^[ \t]*import\s*(["'])([^"'\n]+)\1/gm;
  const reDinamico = /\bimport\(\s*(["'`])([^"'`\n$]+)\1\s*\)/g;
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

// Los archivos a los que tiene que llegar el recorrido de cada página. Si no llega, o la página ha dejado de cargarlos
// (y entonces la app no arrancaría), o este script no ha sabido leer algún import: en los dos casos hay que mirarlo,
// porque el resto de la comprobación de esa página se habría saltado en silencio.
const CLAVE_DE_CADA_PAGINA = {
  "index.html": ["auth-bootstrap.jsx", "cargador-ui.js", "app.jsx", "logica/versiones.js"],
  "validacion/index.html": ["validacion/tests.js", "cargador-ui.js", "app.jsx"],
  "privacidad.html": ["logica/i18n.js"],
  "terminos.html": ["logica/i18n.js"],
};

// Comillas dobles o simples: `src="x"` y `src='x'`. Y en mayúsculas (`<SCRIPT SRC="x">`): para el navegador es lo mismo, y
// sin la «i» lo escrito así no se miraría.
const reSrcHref = /\s(?:src|href)=(["'])([^"']+)\1/gi;
const reScriptSrc = /<script[^>]*\ssrc=(["'])([^"']+)\1/gi;

const importmaps = {};
const htmls = {};
let rutasDeImportmaps = 0;
for (const pagina of PAGINAS) {
  if (!existeExacto(pagina)) {
    error(pagina, "la página no existe");
    continue;
  }
  const html = leer(pagina);
  htmls[pagina] = html;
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
    ...[...sinImportmap.matchAll(reSrcHref)].map((m) => m[2]),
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
  const deScripts = [...sinImportmap.matchAll(reScriptSrc)].map((m) => m[2]).filter((r) => !esExterna(r));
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
  for (const clave of CLAVE_DE_CADA_PAGINA[pagina] || []) {
    if (!vistos.has(clave)) {
      error(pagina, `siguiendo lo que carga la página no se llega a «${clave}»: o la página ya no lo carga (y no arrancaría), o ci/comprobaciones-fijas.mjs no ha sabido leer algún import y se ha saltado parte de la comprobación`);
    }
  }
}
hechas.push(`importmaps de ${PAGINAS.length} páginas (${rutasDeImportmaps} rutas locales) y lo que carga cada una`);

// ---------- manifest.json ----------
// Lo lee el navegador al instalar la app: el icono y la página de inicio, con las mismas mayúsculas que todo lo demás.
if (existeExacto("manifest.json")) {
  try {
    const manifest = JSON.parse(leer("manifest.json"));
    for (const campo of ["start_url", "scope"]) {
      if (typeof manifest[campo] === "string") comprobarRuta("manifest.json", manifest[campo], campo);
    }
    for (const icono of manifest.icons || []) {
      if (icono && typeof icono.src === "string" && !esExterna(icono.src)) comprobarRuta("manifest.json", icono.src, "icons[].src");
    }
    hechas.push("manifest.json (página de inicio e iconos)");
  } catch (e) {
    error("manifest.json", `no se puede leer como JSON: ${e.message}`);
  }
}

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
function cacheCdnDe(codigo) {
  const m = codigo.match(/const CACHE_CDN = "([^"]+)"/);
  return m ? m[1] : null;
}
const CACHE_CDN = cacheCdnDe(SW);
if (!SW) error("sw.js", "no existe");
else {
  if (!CACHE_NAME) error("sw.js", "no se encuentra `const CACHE_NAME = \"…\"` (esta comprobación lo lee así)");
  if (!FILES_TO_CACHE) error("sw.js", "no se encuentra `const FILES_TO_CACHE = [ … ];` (esta comprobación lo lee así)");
  if (!CACHE_CDN) error("sw.js", "no se encuentra `const CACHE_CDN = \"…\"` (esta comprobación lo lee así)");
  // sw.js es el único archivo de la app que es un script normal (no un módulo ni JSX), así que Node puede mirar su
  // sintaxis sin ejecutarlo. Ninguna otra prueba lo carga: la página que lo registra se traga el fallo
  // (index.html, `.catch(() => resolve(null))`). Con un error de sintaxis, el service worker nuevo no se instala y
  // la app deja de actualizarse sola para quien la tiene instalada. Para los módulos de logica/ no sirve (Node los
  // daría por buenos con errores que el navegador no acepta): esos los cubren validacion/ y el arranque.
  try {
    execFileSync(process.execPath, ["--check", path.join(RAIZ, "sw.js")], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    const detalle = String(e.stderr || e.message).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 4).join(" · ");
    error("sw.js", `no es JavaScript válido (node --check): ${detalle}`);
  }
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

// ---------- Las librerías de los CDN: las mismas en todas partes ----------
// CLAUDE.md, «Otra versión de una librería»: los dos importmaps a la vez (y Babel y el Firebase de sw.js), y sube
// CACHE_CDN. Si validacion/ cargara otra versión que la app, probaría otra cosa que lo que se publica; si sw.js usara
// otro Firebase que la página, las notificaciones irían con una versión que nadie ha probado.
function importmapCallado(html) {
  const m = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  try {
    return (m && JSON.parse(m[1]).imports) || {};
  } catch {
    return {};
  }
}
function babelDe(html) {
  for (const m of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = m[0].match(/\ssrc=(["'])([^"']+)\1/i);
    if (!src || !src[2].includes("@babel/standalone")) continue;
    const integrity = m[0].match(/\sintegrity=(["'])([^"']+)\1/i);
    return { src: src[2], integrity: integrity ? integrity[2] : null };
  }
  return null;
}
const reImportScripts = /importScripts\(\s*["']([^"']+)["']\s*\)/g;
// Todas las direcciones de los CDN que usa la app: las de los importmaps, los <script> de fuera y los importScripts.
function direccionesCdn(paginas, sw) {
  const dirs = new Set();
  for (const html of Object.values(paginas)) {
    for (const valor of Object.values(importmapCallado(html))) if (esExterna(valor)) dirs.add(valor);
    for (const m of html.matchAll(reScriptSrc)) if (esExterna(m[2])) dirs.add(m[2]);
  }
  for (const m of sw.matchAll(reImportScripts)) dirs.add(m[1]);
  return dirs;
}
{
  const enIndex = importmaps["index.html"] || {};
  const enValidacion = importmaps["validacion/index.html"] || {};
  for (const [nombre, valor] of Object.entries(enValidacion)) {
    if (esExterna(valor) && nombre in enIndex && enIndex[nombre] !== valor) {
      error("validacion/index.html", `importmap: «${nombre}» es «${valor}» y en index.html es «${enIndex[nombre]}»: validacion/ tiene que probar las mismas librerías que la app`);
    }
  }
  const babelIndex = htmls["index.html"] && babelDe(htmls["index.html"]);
  const babelValidacion = htmls["validacion/index.html"] && babelDe(htmls["validacion/index.html"]);
  if (!babelIndex) error("index.html", "no se encuentra el <script> de Babel (@babel/standalone)");
  if (!babelValidacion) error("validacion/index.html", "no se encuentra el <script> de Babel (@babel/standalone)");
  if (babelIndex && babelValidacion && babelIndex.src !== babelValidacion.src) {
    error("validacion/index.html", `Babel no es el mismo que en index.html: «${babelValidacion.src}» frente a «${babelIndex.src}». Se cambian los dos a la vez`);
  } else if (babelIndex && babelValidacion && babelIndex.integrity !== babelValidacion.integrity) {
    error("validacion/index.html", `el integrity de Babel no es el mismo que en index.html («${babelValidacion.integrity}» frente a «${babelIndex.integrity}»). Se cambian los dos a la vez`);
  }
  const versionesFirebase = new Map();
  const apuntarFirebase = (direccion, donde) => {
    const m = direccion.match(/firebasejs\/([^/]+)\//);
    if (!m) return;
    if (!versionesFirebase.has(m[1])) versionesFirebase.set(m[1], []);
    versionesFirebase.get(m[1]).push(donde);
  };
  for (const [nombre, valor] of Object.entries(enIndex)) apuntarFirebase(valor, `index.html («${nombre}»)`);
  for (const m of SW.matchAll(reImportScripts)) apuntarFirebase(m[1], "sw.js (importScripts)");
  if (versionesFirebase.size > 1) {
    const detalle = [...versionesFirebase].map(([v, donde]) => `${v} en ${donde.join(", ")}`).join("; ");
    error("sw.js", `Firebase va en versiones distintas: ${detalle}. Tienen que ser la misma`);
  }
  hechas.push("librerías de los CDN: las mismas en index.html y validacion/ (también Babel), y un solo Firebase");
}

// ---------- CACHE_NAME y CACHE_CDN, comparados con la base ----------
// - CACHE_NAME sube si se añade un archivo que guarda el service worker: «una vez por push que añada archivos»
//   (CLAUDE.md). Da igual cuántos se añadan: basta con que sea distinto del de la base.
// - CACHE_CDN sube si cambia alguna dirección de los CDN: si no, las copias de la versión vieja se quedan para siempre
//   en cada aparato (documentacion/arquitectura.md, «Service worker»).
// La base:
// - en una rama, el punto donde sale de main: todo lo que la rama trae;
// - en main (lo pone el flujo de GitHub en BASE_COMPARACION, con BASE_OBLIGATORIA), lo que está publicado ahora en
//   Pages. No vale «lo que había antes del push»: si un push se quedó en rojo y otro lo tapa, o se cancela uno que
//   esperaba en cola, o se fuerza un push, el archivo nuevo ya no sería «nuevo» y se publicaría sin subir CACHE_NAME.
//   En main, si no se sabe qué hay publicado, es un error: no se publica a ciegas.
// Se mira la carpeta tal como está (también lo no guardado en un commit), para que a mano avise antes del commit.
const BASE_OBLIGATORIA = process.env.BASE_OBLIGATORIA === "1";
function sinBase(mensaje) {
  (BASE_OBLIGATORIA ? error : aviso)("sw.js", mensaje);
}
function baseDeComparacion() {
  const dada = (process.env.BASE_COMPARACION || "").trim();
  if (dada && !/^0+$/.test(dada)) {
    return { base: dada, como: `${process.env.BASE_DESCRIPCION || "la base dada"} (${dada.slice(0, 7)})` };
  }
  // En main, buscar con merge-base daría el propio main: no compararía nada.
  if (BASE_OBLIGATORIA) return null;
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
const comparacion = CACHE_NAME && FILES_TO_CACHE && CACHE_CDN ? baseDeComparacion() : null;
let baseValida = false;
if (CACHE_NAME && FILES_TO_CACHE && CACHE_CDN) {
  if (!comparacion) {
    sinBase(
      BASE_OBLIGATORIA
        ? "no se sabe qué está publicado (BASE_COMPARACION vacía): sin eso no se pueden comprobar CACHE_NAME ni CACHE_CDN"
        : "no se han podido comparar CACHE_NAME ni CACHE_CDN: no hay una rama main con la que comparar"
    );
  } else {
    try {
      git("cat-file", "-e", `${comparacion.base}^{commit}`);
      baseValida = true;
    } catch {
      sinBase(`no se pueden comparar CACHE_NAME ni CACHE_CDN: el commit de ${comparacion.como} no está en este clon`);
    }
  }
}
if (baseValida) {
  const enBase = (rel) => {
    try {
      return git("show", `${comparacion.base}:${rel}`);
    } catch {
      return ""; // No existía en la base.
    }
  };
  const swAntes = enBase("sw.js");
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
      const antes = cacheNameDe(swAntes);
      if (antes === CACHE_NAME) {
        error("sw.js", `se añaden archivos que guarda el service worker (${nuevosGuardados.join(", ")}) y CACHE_NAME sigue en «${CACHE_NAME}», como en ${comparacion.como}: súbelo en uno`);
      }
      hechas.push(`CACHE_NAME: ${nuevosGuardados.length} archivo(s) nuevo(s) que guarda el service worker, y CACHE_NAME ${antes === CACHE_NAME ? "sin subir" : `pasa de «${antes}» a «${CACHE_NAME}»`} (comparado con ${comparacion.como})`);
    } else {
      hechas.push(`CACHE_NAME: no se añade ningún archivo que guarde el service worker (comparado con ${comparacion.como})`);
    }
  } catch (e) {
    sinBase(`no se ha podido comparar CACHE_NAME con ${comparacion.como}: ${String(e.message).split("\n")[0]}`);
  }

  const paginasAntes = {};
  for (const pagina of PAGINAS) paginasAntes[pagina] = enBase(pagina);
  const antes = direccionesCdn(paginasAntes, swAntes);
  const ahora = direccionesCdn(htmls, SW);
  // Solo cuenta lo que desaparece: es lo que deja copias viejas en cada aparato, y un cambio de versión siempre quita la
  // dirección vieja. Añadir una librería sin quitar nada no deja nada que podar, y subir CACHE_CDN tiene su coste: vacía
  // la caché de los CDN, y la primera apertura sin conexión tras la actualización falla (comentario de sw.js).
  const quitadas = [...antes].filter((d) => !ahora.has(d));
  if (quitadas.length) {
    const cdnAntes = cacheCdnDe(swAntes);
    if (cdnAntes === CACHE_CDN) {
      const muestra = quitadas.slice(0, 6).join(", ") + (quitadas.length > 6 ? `… (${quitadas.length} en total)` : "");
      error("sw.js", `dejan de usarse direcciones de los CDN (${muestra}), seguramente por otra versión de una librería, y CACHE_CDN sigue en «${CACHE_CDN}», como en ${comparacion.como}: súbelo en uno para que cada aparato borre las copias viejas`);
    }
    hechas.push(`CACHE_CDN: dejan de usarse ${quitadas.length} dirección(es) de los CDN, y CACHE_CDN ${cdnAntes === CACHE_CDN ? "sin subir" : `pasa de «${cdnAntes}» a «${CACHE_CDN}»`}`);
  } else {
    hechas.push(`CACHE_CDN: no deja de usarse ninguna dirección de los CDN (comparado con ${comparacion.como})`);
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
