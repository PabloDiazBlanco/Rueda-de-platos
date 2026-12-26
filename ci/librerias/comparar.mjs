// Cada copia de librerias/ es, byte a byte, el archivo oficial del paquete de npm (documentacion/pruebas-automaticas.md,
// «Las copias de las librerías»). Es lo que impide que alguien cambie una sin que se note: esos archivos se ejecutan con la
// sesión abierta, y nadie va a leer 5 MB de código comprimido en una revisión.
//
// Los paquetes se instalan en esta carpeta con las versiones exactas de package.json y las huellas de package-lock.json (`npm ci
// --ignore-scripts`: solo hacen falta los archivos, y así ningún paquete ejecuta nada al instalarse). La app no usa nada de
// aquí. De paso, GitHub (Dependabot) lee el package-lock.json y avisa si una de estas versiones tiene un fallo de seguridad.
//
// Uso: `npm ci --ignore-scripts && node comparar.mjs`, en esta carpeta. RAIZ_APP dice dónde está el repositorio, si no es este.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "../..");

// Paquete de npm → su carpeta en librerias/ (sin la versión) y de dónde sale cada archivo. Los de Firebase se llaman aquí
// `.min.js` porque CodeQL no analiza los que acaban así: el contenido es el mismo.
const deFirebase = ["app", "auth", "firestore", "functions", "app-check", "messaging", "app-compat", "messaging-compat"];
const COPIAS = {
  react: { carpeta: "react", archivos: { "react.production.min.js": "umd/react.production.min.js", LICENSE: "LICENSE" } },
  "react-dom": { carpeta: "react-dom", archivos: { "react-dom.production.min.js": "umd/react-dom.production.min.js", LICENSE: "LICENSE" } },
  "lucide-react": { carpeta: "lucide-react", archivos: { "lucide-react.min.js": "dist/umd/lucide-react.min.js", LICENSE: "LICENSE" } },
  "@babel/standalone": { carpeta: "babel-standalone", archivos: { "babel.min.js": "babel.min.js", LICENSE: "LICENSE" } },
  firebase: { carpeta: "firebase", archivos: Object.fromEntries(deFirebase.map((n) => [`firebase-${n}.min.js`, `firebase-${n}.js`])) },
};
// Textos de licencia que no vienen en el paquete de su librería (documentacion/arquitectura.md, «Las librerías»). Son los
// únicos archivos que puede haber sin comparar.
const SIN_PAREJA = new Set(["firebase/LICENSE", "firebase/LICENSE-idb", "firebase/LICENSE-re2js", "babel-standalone/LICENCIAS-DE-LO-QUE-LLEVA-DENTRO.txt"]);

const errores = [];
const versiones = JSON.parse(fs.readFileSync(path.join(AQUI, "package.json"), "utf8")).dependencies;
const esperados = new Set();
let iguales = 0;

function comparar(rel, oficial) {
  esperados.add(rel);
  const copia = path.join(RAIZ, rel);
  if (!fs.existsSync(oficial)) errores.push(`${rel}: en el paquete de npm no está ${path.relative(AQUI, oficial)} (¿falta «npm ci --ignore-scripts»?)`);
  else if (!fs.existsSync(copia)) errores.push(`${rel}: no existe`);
  else if (!fs.readFileSync(copia).equals(fs.readFileSync(oficial))) errores.push(`${rel}: no es igual que el oficial (${path.relative(AQUI, oficial)}). Una copia no se toca: se vuelve a copiar del paquete`);
  else iguales++;
}

for (const [paquete, version] of Object.entries(versiones)) {
  const copia = COPIAS[paquete];
  if (!copia) {
    errores.push(`ci/librerias/package.json: «${paquete}» no está en COPIAS de comparar.mjs, así que nadie la compararía`);
    continue;
  }
  const deNpm = path.join(AQUI, "node_modules", paquete);
  const instalada = fs.existsSync(path.join(deNpm, "package.json")) && JSON.parse(fs.readFileSync(path.join(deNpm, "package.json"), "utf8")).version;
  if (instalada !== version) errores.push(`${paquete}: package.json pide la «${version}» (tiene que ser exacta) y está instalada la «${instalada || "ninguna"}»`);
  const carpeta = `librerias/${copia.carpeta}-${version}`;
  for (const [nombre, origen] of Object.entries(copia.archivos)) comparar(`${carpeta}/${nombre}`, path.join(deNpm, origen));
  for (const sin of SIN_PAREJA) if (sin.startsWith(`${copia.carpeta}/`)) esperados.add(`${carpeta}/${sin.split("/")[1]}`);
}
for (const paquete of Object.keys(COPIAS)) if (!versiones[paquete]) errores.push(`ci/librerias/package.json: falta «${paquete}», así que nadie compararía su copia`);

// Y nada más que eso: un archivo de más no lo compararía nadie. Salvo la carpeta de una versión anterior, que se queda una publicación más
// (documentacion/arquitectura.md, «Las librerías»): se comparó cuando se usaba, y que siga igual lo mira ci/comprobaciones-fijas.mjs. Es
// anterior si sw.js no la nombra: con la carpeta nueva en uso y la versión sin cambiar en package.json, sería un error.
const SW = fs.readFileSync(path.join(RAIZ, "sw.js"), "utf8");
const anteriores = new Set();
for (const entrada of fs.readdirSync(path.join(RAIZ, "librerias"), { recursive: true, withFileTypes: true })) {
  if (entrada.isDirectory()) continue;
  const rel = path.relative(RAIZ, path.join(entrada.parentPath, entrada.name)).split(path.sep).join("/");
  const carpeta = rel.split("/").slice(0, 2).join("/");
  if (!esperados.has(rel) && !SW.includes(`${carpeta}/`) && ![...esperados].some((e) => e.startsWith(`${carpeta}/`))) anteriores.add(carpeta);
  else if (!esperados.has(rel)) errores.push(`${rel}: no sale de ningún paquete de ci/librerias/package.json`);
}
for (const rel of esperados) if (!fs.existsSync(path.join(RAIZ, rel)) && !errores.some((e) => e.startsWith(`${rel}:`))) errores.push(`${rel}: no existe`);

const resumen = errores.length ? `${errores.length} error(es).` : `Las ${iguales} copias de librerias/ son iguales, byte a byte, que las de npm.`;
for (const e of errores) console.log(process.env.GITHUB_ACTIONS === "true" ? `::error::${e}` : `ERROR  ${e}`);
for (const c of anteriores) console.log(`  · ${c}: no se compara (sw.js ya no la usa: es de una versión anterior)`);
console.log(resumen);
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, ["### Las copias de las librerías", "", ...errores.map((e) => `- ❌ ${e}`), "", `**${resumen}**`, ""].join("\n"));
}
process.exit(errores.length ? 1 : 0);
