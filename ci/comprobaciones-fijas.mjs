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
// - Las librerías, que son copias en librerias/: que nadie las cambie sin que se note y que no se cuele ninguna de otra web. Que
//   cada copia es la oficial lo mira ci/librerias/comparar.mjs, que necesita los paquetes de npm.
//
// Enseña todos los errores (no para en el primero), para arreglarlos de una vez, y sale con código 1 si hay alguno.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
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
    const { imports, scopes } = JSON.parse(m[1]);
    // «scopes» cambia a dónde lleva un nombre según qué archivo lo pida: aquí no se sigue, así que esconderría a dónde va.
    if (scopes) error(pagina, "el importmap lleva «scopes», y estas comprobaciones solo siguen «imports»: podría llevar un nombre a otra web sin que se viera");
    return imports || {};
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
  "index.html": ["auth-bootstrap.jsx", "cargador-ui.js", "app.jsx", "logica/versiones.js", "adaptadores/lucide-react.js"],
  "validacion/index.html": ["validacion/tests.js", "cargador-ui.js", "app.jsx", "adaptadores/lucide-react.js"],
  "privacidad.html": ["logica/i18n.js"],
  "terminos.html": ["logica/i18n.js"],
};

// Con comillas dobles, simples o sin ellas: `src="x"`, `src='x'` y `src=x`. Y en mayúsculas (`<SCRIPT SRC="x">`): para el navegador
// es lo mismo, y lo escrito así no se miraría.
const VALOR = String.raw`(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))`;
const reSrcHref = new RegExp(String.raw`\s(?:src|href)=${VALOR}`, "gi");
const reScriptSrc = new RegExp(String.raw`<script\b[^>]*\ssrc\s*=\s*${VALOR}`, "gi");
const reLinkHref = new RegExp(String.raw`\shref\s*=\s*${VALOR}`, "gi");
const direccionesDe = (texto, re) => [...texto.matchAll(re)].map((m) => m[1] || m[2] || m[3]);

// ---------- Babel ----------
// No lo carga ninguna página con un <script src>: lo trae cargador-ui.js cuando hay algo que transformar (`RUTA_BABEL`), y
// index.html, solo si le ha tocado un cargador de antes, que no sabe (su reserva). Son rutas dentro de un texto, que el recorrido de
// los <script> y de los imports no ve: se leen aquí. Desde un texto entre comillas que nombre a Babel y acabe en `.js`, para que
// una de otra web o de otra carpeta también se vea.
const rutasDeBabel = (codigo) => [...codigo.matchAll(/["'`]([^"'`\s]*babel[^"'`\s]*\.js)["'`]/gi)].map((m) => m[1]);
const CARGADOR = existeExacto("cargador-ui.js") ? leer("cargador-ui.js") : "";
const BABEL_DEL_CARGADOR = (CARGADOR.match(/^export const RUTA_BABEL = "([^"]+)";$/m) || [])[1];
if (!BABEL_DEL_CARGADOR) error("cargador-ui.js", "no se encuentra `export const RUTA_BABEL = \"…\";` (esta comprobación lo lee así)");

const importmaps = {};
const htmls = {};
const loQueSeCarga = new Set(); // todos los archivos a los que se llega desde alguna página (para las librerías que sobran)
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

  // Las rutas del importmap. Una de otra web se marca más abajo («Nada de otras webs»).
  for (const [nombre, ruta] of Object.entries(mapa)) {
    if (esExterna(ruta)) continue;
    rutasDeImportmaps++;
    comprobarRuta(pagina, ruta, `importmap, «${nombre}»`);
  }

  // Las rutas locales del HTML (src, href y el registro del service worker), fuera del importmap.
  const sinImportmap = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, "");
  const rutasHtml = [
    ...direccionesDe(sinImportmap, reSrcHref),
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
  const deScripts = direccionesDe(sinImportmap, reScriptSrc).filter((r) => !esExterna(r));
  for (const ruta of deScripts) {
    const rel = resolver(pagina, ruta);
    if (rel !== null && existeExacto(rel)) encolar(rel);
  }

  const revisarImports = (archivo, codigo) => {
    for (const { esp, linea } of importsDe(codigo)) {
      // Una dirección entera solo vale si el importmap la lleva a un archivo nuestro: así se buscan entre ellos los de Firebase.
      if (esExterna(esp) && !(esp in mapa)) {
        error(archivo, `import (línea ${linea}): «${esp}» se pide a otra web. Las librerías son copias en librerias/ (documentacion/arquitectura.md, «Las librerías»); si es un archivo de Firebase, falta su línea en el importmap de ${pagina}`);
        continue;
      }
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

  for (const codigo of modulosEnLinea) {
    revisarImports(pagina, codigo);
    // El arranque lo trae el cargador, con fetch: `cargarApp({ entrada: "auth-bootstrap.jsx" })`. Se sigue como un import más.
    for (const [, entrada] of codigo.matchAll(/\bentrada:\s*["'`]([^"'`]+)["'`]/g)) {
      const rel = comprobarRuta(pagina, entrada, "entrada de cargarApp");
      if (rel !== null && esArchivo(rel)) encolar(rel);
    }
  }
  while (pendientes.length) {
    const archivo = pendientes.shift();
    if (!/\.(m?js|jsx)$/.test(archivo)) continue;
    revisarImports(archivo, leer(archivo));
    // cargador-ui.js trae Babel con un <script>, y app.jsx y la interfaz con fetch, no con import: se añaden a lo que carga
    // la página.
    if (archivo === "cargador-ui.js") {
      if (BABEL_DEL_CARGADOR && !esExterna(BABEL_DEL_CARGADOR)) encolar(comprobarRuta(archivo, BABEL_DEL_CARGADOR, "RUTA_BABEL"));
      encolar("app.jsx");
      for (const ruta of ARCHIVOS_UI) if (typeof ruta === "string" && existeExacto(ruta)) encolar(ruta);
    }
  }
  for (const archivo of vistos) loQueSeCarga.add(archivo);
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

// ---------- El código ya traducido ----------
// cargador-ui.js lo pide, y GitHub lo rellena al publicar, en su copia (ci/traducir.mjs). En el repositorio está vacío: uno
// generado a mano se quedaría viejo con el primer cambio, y localhost dejaría de probar lo que traduce Babel.
{
  const ruta = (CARGADOR.match(/^export const RUTA_TRADUCIDO = "([^"]+)";$/m) || [])[1];
  if (!ruta) error("cargador-ui.js", "no se encuentra `export const RUTA_TRADUCIDO = \"…\";` (esta comprobación lo lee así)");
  else if (comprobarRuta("cargador-ui.js", ruta, "RUTA_TRADUCIDO")) {
    if (leer(ruta).trim() !== "{}") error(ruta, "tiene que ser solo `{}`: lo rellena GitHub al publicar, y no se genera ni se sube a mano. Déjalo como estaba con «git checkout»");
    hechas.push(`${ruta}, vacío en el repositorio`);
  }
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
function libreriasDe(codigo) {
  const m = codigo.match(/const LIBRERIAS = \[([\s\S]*?)\];/);
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : null;
}
const CACHE_NAME = cacheNameDe(SW);
const FILES_TO_CACHE = filesToCacheDe(SW);
const LIBRERIAS = libreriasDe(SW);
if (!SW) error("sw.js", "no existe");
else {
  if (!CACHE_NAME) error("sw.js", "no se encuentra `const CACHE_NAME = \"…\"` (esta comprobación lo lee así)");
  if (!FILES_TO_CACHE) error("sw.js", "no se encuentra `const FILES_TO_CACHE = [ … ];` (esta comprobación lo lee así)");
  if (!LIBRERIAS) error("sw.js", "no se encuentra `const LIBRERIAS = [ … ];` (esta comprobación lo lee así)");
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
// Los textos de cada idioma (logica/i18n-<idioma>.js) no van en ningún importmap: los trae logica/i18n.js por su ruta (el porqué, en su
// cabecera). Que existan ya lo mira el recorrido de los imports de cada página; aquí, que estén en FILES_TO_CACHE.
const SIN_NOMBRE_CORTO = /^i18n-[a-z]{2}$/;
{
  const modulos = (nombresEn("logica") || []).filter((n) => n.endsWith(".js")).map((n) => n.slice(0, -3));
  const cacheados = new Set((FILES_TO_CACHE || []).map((r) => resolver("sw.js", r)));
  for (const nombre of modulos) {
    const rel = `logica/${nombre}.js`;
    if (SIN_NOMBRE_CORTO.test(nombre)) {
      if (!cacheados.has(rel)) error("sw.js", `FILES_TO_CACHE: falta "./${rel}"`);
      continue;
    }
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

// ---------- Las librerías ----------
// documentacion/arquitectura.md, «Las librerías»: copias de las oficiales en librerias/<nombre>-<versión>/, y los archivos
// nuestros que las convierten en módulos, en adaptadores/.
function archivosDe(carpeta) {
  const lista = [];
  for (const nombre of nombresEn(carpeta) || []) {
    const rel = `${carpeta}/${nombre}`;
    if (esArchivo(rel)) lista.push(rel);
    else lista.push(...archivosDe(rel));
  }
  return lista;
}
const ADAPTADORES = archivosDe("adaptadores").filter((r) => r.endsWith(".js"));
const DEL_SW = [...SW.matchAll(/importScripts\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
const USADAS = new Set([...loQueSeCarga, ...DEL_SW.map((r) => resolver("sw.js", r))]);
// Al cambiar de versión, la carpeta de antes se queda una publicación más: durante unos minutos GitHub Pages puede dar a alguien la
// página de antes, y sin su carpeta no arrancaría. De una carpeta que ya no usa nadie solo se pide que no esté en LIBRERIAS y que sea
// de lo ya publicado, sin cambiar (abajo, con la base); lo demás se mira en las que se usan (COPIAS).
const carpetaDe = (rel) => rel.split("/").slice(0, 2).join("/");
const EN_USO = new Set([...USADAS].filter((r) => r && r.startsWith("librerias/")).map(carpetaDe));
const TODAS_LAS_COPIAS = archivosDe("librerias").filter((r) => r.endsWith(".js"));
const COPIAS = TODAS_LAS_COPIAS.filter((r) => EN_USO.has(carpetaDe(r)));
const CARPETAS_ANTERIORES = [...new Set(archivosDe("librerias").map(carpetaDe))].filter((c) => !EN_USO.has(c));
if (!COPIAS.length) error("librerias", "no hay ninguna copia: la app no arrancaría");

// Las mismas en todas partes. Si validacion/ cargara otra versión que la app, probaría otra cosa que lo que se publica; si
// sw.js usara otro Firebase que la página, las notificaciones irían con una versión que nadie ha probado.
{
  const enIndex = importmaps["index.html"] || {};
  const enValidacion = importmaps["validacion/index.html"] || {};
  for (const nombre of ["react", "lucide-react"]) {
    // Lo que usa la interfaz. Sin estas dos líneas no habría nada que comparar, y la comprobación pasaría sin mirar.
    if (!(nombre in enIndex)) error("index.html", `importmap: falta «${nombre}»`);
    if (!(nombre in enValidacion)) error("validacion/index.html", `importmap: falta «${nombre}»`);
  }
  for (const [nombre, valor] of Object.entries(enValidacion)) {
    if (!(nombre in enIndex) || valor.startsWith("../logica/")) continue; // los de logica/, arriba
    const aqui = esExterna(valor) ? valor : resolver("validacion/index.html", valor);
    const alli = esExterna(enIndex[nombre]) ? enIndex[nombre] : resolver("index.html", enIndex[nombre]);
    if (aqui !== alli) error("validacion/index.html", `importmap: «${nombre}» es «${aqui}» y en index.html es «${alli}»: validacion/ tiene que probar las mismas librerías que la app`);
  }
  // Babel: uno solo, el del cargador. La carpeta tiene que decir la versión, que es la que va en la clave de lo ya transformado.
  if (BABEL_DEL_CARGADOR && !/^librerias\/babel-standalone-[^/]+\/babel\.min\.js$/.test(BABEL_DEL_CARGADOR)) {
    error("cargador-ui.js", `RUTA_BABEL: «${BABEL_DEL_CARGADOR}» no es librerias/babel-standalone-<versión>/babel.min.js`);
  }
  const deLaReserva = rutasDeBabel(htmls["index.html"] || "");
  if (deLaReserva.length !== 1) {
    error("index.html", `tiene que nombrar a Babel una vez, en la reserva para un cargador de antes, y lo hace ${deLaReserva.length}: sin ella la app no abre a quien reciba esta página con un cargador-ui.js viejo`);
  } else if (BABEL_DEL_CARGADOR && deLaReserva[0] !== BABEL_DEL_CARGADOR) {
    error("index.html", `Babel no es el mismo que en cargador-ui.js: «${deLaReserva[0]}» frente a «${BABEL_DEL_CARGADOR}». Se cambian los dos a la vez`);
  }
  // Con un <script> se cargaría en cada apertura, que es lo que se quitó; y validacion/ podría probar con otro.
  for (const pagina of PAGINAS) {
    const sueltas = [...direccionesDe(htmls[pagina] || "", reScriptSrc).filter((r) => /babel/i.test(r)), ...(pagina === "index.html" ? [] : rutasDeBabel(htmls[pagina] || ""))];
    if (sueltas.length) error(pagina, `carga Babel por su cuenta («${sueltas[0]}»): lo trae cargador-ui.js cuando hace falta`);
  }

  // Un solo Firebase: la versión, del nombre de la carpeta.
  const versiones = new Map();
  const apuntar = (archivo, ruta, que) => {
    const m = ruta.match(/(?:^|\/)librerias\/firebase-([^/]+)\//);
    if (!m) {
      error(archivo, `${que}: «${ruta}» no es de librerias/firebase-<versión>/`);
      return;
    }
    versiones.set(m[1], [...(versiones.get(m[1]) || []), `${archivo} (${que})`]);
  };
  const deFirebase = Object.entries(enIndex).filter(([nombre]) => nombre.startsWith("firebase/") || nombre.includes("/firebasejs/"));
  if (!deFirebase.length) error("index.html", "importmap: no se encuentra ninguna línea de Firebase");
  for (const [nombre, valor] of deFirebase) apuntar("index.html", valor, `«${nombre}»`);
  if (!DEL_SW.length) error("sw.js", "no se encuentra ningún `importScripts(\"…\")` de Firebase: sin él no se enseñan los avisos");
  for (const ruta of DEL_SW) {
    apuntar("sw.js", ruta, "importScripts");
    if (!esExterna(ruta)) comprobarRuta("sw.js", ruta, "importScripts");
  }
  if (versiones.size > 1) {
    const detalle = [...versiones].map(([v, donde]) => `${v} en ${donde.join(", ")}`).join("; ");
    error("sw.js", `Firebase va en versiones distintas: ${detalle}. Tienen que ser la misma`);
  }

  // Los archivos de Firebase se buscan entre ellos por la dirección completa de firebase-app.js en Google, con su versión, y el
  // importmap la lleva a nuestra copia. Si al cambiar de versión se olvidara esa línea, el navegador cargaría un segundo Firebase
  // desde Google: la app fallaría, y además volvería a ejecutar código de otra web.
  let internas = 0;
  for (const rel of COPIAS.filter((r) => r.startsWith("librerias/firebase-"))) {
    const carpeta = path.posix.dirname(rel);
    for (const m of leer(rel).matchAll(/\b(?:from|import)\s*\(?\s*["'](https?:\/\/[^"']+)["']/g)) {
      internas++;
      const esperada = `${carpeta}/${m[1].split("/").pop().replace(/\.js$/, ".min.js")}`;
      const valor = enIndex[m[1]];
      const real = valor && (esExterna(valor) ? valor : resolver("index.html", valor));
      if (real !== esperada) {
        error("index.html", `importmap: ${rel} importa «${m[1]}», y esa dirección ${real ? `lleva a «${real}»` : "no está"}: tiene que llevar a «./${esperada}», o se cargaría un segundo Firebase desde Google`);
      }
    }
  }
  if (!internas) error("librerias", "ningún archivo de Firebase importa firebase-app.js por su dirección: o ya no hace falta la línea del importmap, o ci/comprobaciones-fijas.mjs no la ha sabido leer");
  hechas.push(`librerías: las mismas en index.html y validacion/, un solo Babel (cargador-ui.js y la reserva de index.html) y un solo Firebase (${[...versiones.keys()].join(", ")}; ${internas} imports entre sus archivos)`);
}

// Nada de otras webs: ni el lado derecho de un importmap, ni un <script>, ni una hoja de estilos o una precarga, ni un
// importScripts (los `import`, arriba, siguiendo lo que carga cada página). Lo que sí puede apuntar fuera: el lado izquierdo del
// importmap (la dirección que se cambia por la nuestra), un enlace (`<a>`) y los `preconnect` a Google, que no ejecutan nada.
{
  const fuera = (archivo, direccion, que) => {
    if (esExterna(direccion)) error(archivo, `${que}: «${direccion}» se carga de otra web. Las librerías son copias en librerias/ (documentacion/arquitectura.md, «Las librerías»)`);
  };
  for (const pagina of Object.keys(htmls)) {
    for (const [nombre, valor] of Object.entries(importmaps[pagina])) fuera(pagina, valor, `importmap, «${nombre}»`);
    for (const src of direccionesDe(htmls[pagina], reScriptSrc)) fuera(pagina, src, "<script>");
    for (const [etiqueta] of htmls[pagina].matchAll(/<link\b[^>]*>/gi)) {
      const [href] = direccionesDe(etiqueta, reLinkHref);
      if (href && /\srel\s*=\s*["']?[^"'>]*(?:stylesheet|preload|prefetch)/i.test(etiqueta)) fuera(pagina, href, "<link>");
    }
  }
  for (const ruta of DEL_SW) fuera("sw.js", ruta, "importScripts");
  for (const [archivo, codigo] of [["cargador-ui.js", CARGADOR], ["index.html", htmls["index.html"] || ""]]) {
    for (const ruta of rutasDeBabel(codigo)) fuera(archivo, ruta, "Babel");
  }
  hechas.push("nada se carga de otras webs (importmaps, <script>, <link>, import e importScripts)");
}

// Las listas de sw.js. LIBRERIAS, exactamente los `.js` de las carpetas de librerias/ que se usan: uno de menos no abriría sin conexión, y uno de más haría
// que cada aparato lo descargara (o, si no existe, que el service worker nuevo no se instalara). Los adaptadores, en FILES_TO_CACHE. Y ninguna copia que ya no use nadie:
// cada aparato la descargaría igual.
if (LIBRERIAS && FILES_TO_CACHE) {
  const enLista = LIBRERIAS.map((r) => resolver("sw.js", r));
  for (const rel of COPIAS) if (!enLista.includes(rel)) error("sw.js", `LIBRERIAS: falta «./${rel}»`);
  enLista.forEach((rel, i) => {
    if (!TODAS_LAS_COPIAS.includes(rel)) error("sw.js", `LIBRERIAS: «${LIBRERIAS[i]}» no es un .js de librerias/`);
    else if (!COPIAS.includes(rel)) error("sw.js", `LIBRERIAS: «${LIBRERIAS[i]}» es de una carpeta que ya no usa ninguna página: cada aparato la descargaría para nada`);
    if (enLista.indexOf(rel) !== i) error("sw.js", `LIBRERIAS: «${LIBRERIAS[i]}» está repetido`);
  });
  const deLaApp = FILES_TO_CACHE.map((r) => resolver("sw.js", r));
  for (const rel of ADAPTADORES) if (!deLaApp.includes(rel)) error("sw.js", `FILES_TO_CACHE: falta «./${rel}»`);
  for (const rel of deLaApp) if (rel.startsWith("librerias/")) error("sw.js", `FILES_TO_CACHE: «./${rel}» va en LIBRERIAS, que se guarda aparte`);
  for (const rel of [...COPIAS, ...ADAPTADORES]) {
    if (!USADAS.has(rel)) error(rel, "no lo carga ninguna página ni sw.js: se borra (y de las listas de sw.js)");
  }
  hechas.push(`LIBRERIAS de sw.js: los ${COPIAS.length} archivos de librerias/ que se usan, y los ${ADAPTADORES.length} adaptadores en FILES_TO_CACHE`);
}

// Los iconos. `cargador-ui.js` saca cada uno de la librería por su nombre: uno que no exista no da error al cargar, y al pintarlo
// React falla y la pantalla se queda en blanco. Se mira contra la propia librería, que se ejecuta aparte con un React de mentira
// (solo usa estas dos funciones para preparar los iconos).
{
  const rutaLucide = COPIAS.find((r) => /^librerias\/lucide-react-[^/]+\/lucide-react\.min\.js$/.test(r));
  let piezas = {};
  if (!rutaLucide) error("librerias", "no se encuentra lucide-react-<versión>/lucide-react.min.js");
  else {
    const mundo = vm.createContext({ react: { forwardRef: (f) => f, createElement: () => null } });
    try {
      vm.runInContext(leer(rutaLucide), mundo, { filename: rutaLucide });
      piezas = mundo.LucideReact || {};
    } catch (e) {
      error(rutaLucide, `no se ha podido ejecutar para saber qué iconos tiene: ${e.message}`);
    }
  }
  const usados = new Set();
  const conCargador = new Set(["app.jsx", ...ARCHIVOS_UI]);
  for (const rel of loQueSeCarga) {
    if (!/\.(js|jsx)$/.test(rel) || rel.startsWith("librerias/")) continue;
    for (const m of leer(rel).matchAll(/^[ \t]*(?:import|export)\b([^;"'`]*?)\bfrom\s*["']lucide-react["']/gm)) {
      if (!conCargador.has(rel)) {
        // La librería entera sí: es lo que entrega el adaptador (la usan las pruebas de validacion/).
        if (!/^\s*\{\s*piezas\s*\}\s*$/.test(m[1])) error(rel, "importa iconos sueltos de «lucide-react», y solo pueden app.jsx y ui/: el adaptador no los lleva, los saca cargador-ui.js");
        continue;
      }
      const llaves = m[1].match(/^\s*\{([\s\S]*)\}\s*$/);
      if (!llaves) {
        error(rel, "los iconos se importan sueltos: import { Nombre } from \"lucide-react\"");
        continue;
      }
      for (const trozo of llaves[1].split(",").map((x) => x.trim()).filter(Boolean)) {
        const nombre = trozo.split(/\s+as\s+/)[0];
        usados.add(nombre);
        if (rutaLucide && !(nombre in piezas)) error(rel, `el icono «${nombre}» no existe en ${path.posix.dirname(rutaLucide)}: la pantalla se quedaría en blanco al pintarlo`);
      }
    }
  }
  if (!usados.size) error("ci/comprobaciones-fijas.mjs", "no se ha encontrado ningún icono de lucide-react en la interfaz: esta comprobación no ha sabido leer los import");
  hechas.push(`los ${usados.size} iconos que usa la app existen en la librería`);
}

// ---------- CACHE_NAME y las copias de las librerías, comparados con la base ----------
// - CACHE_NAME sube si se añade un archivo que guarda el service worker: «una vez por push que añada archivos»
//   (CLAUDE.md). Da igual cuántos se añadan: basta con que sea distinto del de la base.
// - Una carpeta de librerias/ que ya no usa ninguna página solo se admite si está igual que en la base (la de la versión anterior, que
//   se queda una publicación más): aviso, para acordarse de borrarla. Si no, nadie la necesita ni la ha comparado con npm.
// - Un `.js` de librerias/ no cambia: cada aparato lo sirve de su copia sin preguntar, así que un cambio con el mismo nombre no
//   llegaría nunca a quien ya lo tiene. Otra versión va en otra carpeta (documentacion/arquitectura.md, «Las librerías»).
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
const comparacion = baseDeComparacion();
let baseValida = false;
if (!comparacion) {
  sinBase(
    BASE_OBLIGATORIA
      ? "no se sabe qué está publicado (BASE_COMPARACION vacía): sin eso no se pueden comprobar CACHE_NAME ni las copias de librerias/"
      : "no se han podido comparar CACHE_NAME ni las copias de librerias/: no hay una rama main con la que comparar"
  );
} else {
  try {
    git("cat-file", "-e", `${comparacion.base}^{commit}`);
    baseValida = true;
  } catch {
    sinBase(`no se pueden comparar CACHE_NAME ni las copias de librerias/: el commit de ${comparacion.como} no está en este clon`);
  }
}
// Apagar el interruptor del código ya traducido sin subir VERSION_OPCIONES dejaría la traducción mala en los aparatos, guardada con la
// clave buena (documentacion/arquitectura.md, «Publicar ya traducido»). Es algo que se haría con prisa: mejor que lo diga esto.
if (baseValida) {
  const de = (codigo) => ({ encendido: /^export const USAR_TRADUCIDO = (true|false);/m.exec(codigo)?.[1], version: /^const VERSION_OPCIONES = (\d+);/m.exec(codigo)?.[1] });
  const ahora = de(CARGADOR);
  if (!ahora.encendido || !ahora.version) error("cargador-ui.js", "no se encuentran `export const USAR_TRADUCIDO = …;` y `const VERSION_OPCIONES = …;` (esta comprobación los lee así)");
  let antes = {};
  try {
    antes = de(git("show", `${comparacion.base}:cargador-ui.js`));
  } catch {
    // No existía en la base.
  }
  if (antes.encendido === "true" && ahora.encendido === "false" && antes.version === ahora.version) {
    error("cargador-ui.js", `se apaga USAR_TRADUCIDO y VERSION_OPCIONES sigue en ${ahora.version}, como en ${comparacion.como}: los aparatos seguirían usando lo que ya tienen guardado. Súbela en uno`);
  }
}
// Sin CACHE_NAME o sin la lista ya hay un error arriba, y no queda nada que comparar.
if (baseValida && CACHE_NAME && FILES_TO_CACHE) {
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

}
if (baseValida) {
  try {
    const cambiadas = git("diff", "--name-only", "--no-renames", "--diff-filter=MT", comparacion.base, "--", "librerias").split("\n").filter((r) => r.endsWith(".js"));
    for (const rel of cambiadas) {
      error(rel, `ha cambiado respecto a ${comparacion.como}: los aparatos que ya lo tienen no volverían a pedirlo. Una copia no se toca; otra versión va en otra carpeta, con su versión en el nombre`);
    }
    const lineas = (...args) => git(...args).split("\n").filter(Boolean);
    const enUsoAntes = new Set((libreriasDe(git("show", `${comparacion.base}:sw.js`)) || []).map((r) => carpetaDe(resolver("sw.js", r))));
    for (const carpeta of CARPETAS_ANTERIORES) {
      const tocados = [...lineas("diff", "--name-only", "--no-renames", comparacion.base, "--", carpeta), ...lineas("ls-files", "--others", "--exclude-standard", "--", carpeta)];
      if (tocados.length) error(carpeta, `no la usa ninguna página ni sw.js, y no está igual que en ${comparacion.como} (${tocados[0]}): solo se puede quedar, tal cual, la carpeta de una versión ya publicada`);
      else if (enUsoAntes.has(carpeta)) aviso(carpeta, "ya no la usa ninguna página. Se queda esta publicación, para quien reciba todavía la página de antes, y se borra en la siguiente");
      else aviso(carpeta, "ya no la usa ninguna página, y en lo publicado tampoco: se puede borrar");
    }
    hechas.push(`librerias/: ${cambiadas.length ? `${cambiadas.length} copia(s) cambiada(s)` : "ninguna copia cambia"} (comparado con ${comparacion.como})`);
  } catch (e) {
    sinBase(`no se han podido comparar las copias de librerias/ con ${comparacion.como}: ${String(e.message).split("\n")[0]}`);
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
