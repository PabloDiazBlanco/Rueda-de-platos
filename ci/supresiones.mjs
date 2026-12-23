// La lista de lo viejo de ESLint (ci/eslint-suppressions.json) solo puede encoger (documentacion/pruebas-automaticas.md,
// «Las reglas de Sonar»).
//
// Las reglas de Sonar entraron con la app ya escrita. Lo que marcaban ese día está apuntado en esa lista, por archivo y
// regla, con cuántas veces; lo nuevo sale en rojo. ESLint ya avisa si algo de lo apuntado ha dejado de pasar, pero hay
// tres cosas que no mira, y con cualquiera de ellas la lista dejaría de servir:
// - que alguien apunte lo nuevo en vez de arreglarlo (`--suppress-rule` otra vez): el total de cada regla se compara con
//   el de donde sale la rama (o, en main, con lo publicado). Se compara el total y no cada archivo, para que mover una
//   función vieja de un archivo a otro no obligue a reescribirla. Una regla que entra nueva en esta rama puede traer su
//   propia lista: solo la primera vez;
// - que se apunte una regla de las de siempre: esas no tienen nada viejo pendiente. Lo que se hace a propósito va con su
//   `eslint-disable-next-line` y su porqué, al lado del código;
// - que quede apuntado un archivo que ya no existe: ESLint solo mira los que hay, y si mañana vuelve a haber uno con ese
//   nombre, nacería con permiso.
//
// Solo Node y git, sin dependencias, como comprobaciones-fijas.mjs: corre en el mismo trabajo, que trae toda la historia.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RAIZ_APP, baseDeLaRama } from "./lineas-nuevas.mjs";

const LISTA = "ci/eslint-suppressions.json";
const CONFIGURACION = "ci/eslint.config.mjs";
const PREFIJO = "sonarjs/";

// Cuántas hay apuntadas de cada regla, sumando todos los archivos.
export function totales(lista) {
  const suma = new Map();
  for (const reglas of Object.values(lista)) {
    for (const [regla, { count }] of Object.entries(reglas)) suma.set(regla, (suma.get(regla) ?? 0) + count);
  }
  return suma;
}

// Los archivos en los que hay más apuntadas que antes de una regla: por ahí se empieza a buscar.
function dondeCrece(regla, ahora, antes) {
  return Object.keys(ahora).filter((f) => (ahora[f][regla]?.count ?? 0) > (antes[f]?.[regla]?.count ?? 0));
}

// Qué está mal en la lista. `ahora` y `antes`: el contenido del archivo en la rama y en su base ({} si no estaba);
// `configuracionAntes`: el texto de eslint.config.mjs en la base, para saber qué reglas ya se exigían; `existe(archivo)`.
export function problemas({ ahora, antes, configuracionAntes, existe }) {
  const lista = [];
  for (const archivo of Object.keys(ahora)) {
    if (!existe(archivo)) {
      lista.push(
        `${archivo} ya no existe y sigue en la lista. Si lo has renombrado o movido, cámbiale el nombre también en la lista; ` +
          "si lo has borrado, npm run supresiones:podar lo quita.",
      );
    }
  }
  const totalAntes = totales(antes);
  for (const [regla, total] of totales(ahora)) {
    if (!regla.startsWith(PREFIJO)) {
      lista.push(
        `${regla} no es de las reglas de Sonar, y solo ellas tienen algo viejo apuntado. Arréglalo o, si es a propósito, ` +
          "pon un eslint-disable-next-line con su porqué.",
      );
      continue;
    }
    const nuevaEnLaRama = !configuracionAntes.includes(`"${regla}"`);
    const habia = totalAntes.get(regla) ?? 0;
    if (nuevaEnLaRama || total <= habia) continue;
    lista.push(
      `${regla}: ${total} apuntadas y antes había ${habia} (crece en ${dondeCrece(regla, ahora, antes).join(", ")}). ` +
        "La lista es solo de lo que ya estaba cuando entró la regla: lo nuevo se arregla.",
    );
  }
  return lista;
}

// Un archivo tal como estaba en la base, o null si no estaba. Se mira antes si está: así, un commit que no está en el
// clon da error en vez de parecer «no estaba».
function enLaBase(base, archivo) {
  const git = (...args) => execFileSync("git", args, { cwd: RAIZ_APP, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  return git("ls-tree", "--name-only", base, "--", archivo).trim() ? git("show", `${base}:${archivo}`) : null;
}

function comprobar() {
  const comparar = baseDeLaRama();
  if (!comparar) return { fallos: ["no hay con qué comparar la lista (un clon sin main): hace falta la historia de git."], frase: "" };
  const ahora = JSON.parse(fs.readFileSync(path.join(RAIZ_APP, LISTA), "utf8"));
  const antes = JSON.parse(enLaBase(comparar.base, LISTA) ?? "{}");
  const fallos = problemas({
    ahora,
    antes,
    configuracionAntes: enLaBase(comparar.base, CONFIGURACION) ?? "",
    existe: (archivo) => fs.existsSync(path.join(RAIZ_APP, archivo)),
  });
  const suma = (lista) => [...totales(lista).values()].reduce((a, b) => a + b, 0);
  return { fallos, frase: `Lo viejo apuntado en ${LISTA}: ${suma(ahora)}; en ${comparar.como}: ${suma(antes)}.` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { fallos, frase } = comprobar();
  if (frase) console.log(frase);
  for (const f of fallos) {
    console.log(`ERROR ${LISTA}: ${f}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${LISTA}::${f}`);
  }
  if (fallos.length && process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, ["### La lista de lo viejo de ESLint", "", ...fallos.map((f) => `- ${f}`), ""].join("\n") + "\n");
  }
  if (!fallos.length) console.log("La lista no ha crecido y todo lo que nombra existe.");
  process.exitCode = fallos.length ? 1 : 0;
}
