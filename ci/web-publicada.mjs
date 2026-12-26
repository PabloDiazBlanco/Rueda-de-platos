// La web de verdad, después de publicar (punto 19 de la etapa 5; documentacion/pruebas-automaticas.md, «La web
// publicada»). «Calidad» prueba el commit antes de publicarlo, en una copia; esto mira lo que reciben los usuarios:
// 1. Espera a que index.html traiga una fecha `Last-Modified` de esta publicación.
// 2. Compara cada archivo de la app que sirve la web con el del commit. Uno no está en el commit: codigo-traducido.json, que
//    se genera al publicar. Se genera aquí otra vez, y tiene que salir idéntico.
// 3. Abre las tres páginas sin sesión en la dirección real (pruebas/arranque.spec.mjs).
//
// Lo lanza .github/workflows/web-publicada.yml tras cada publicación, y a mano `npm run publicada` (en ci/) mira lo que
// haya publicado ahora. Solo pide páginas y archivos, como cualquier visita: sin sesión no se lee ni se escribe nada en
// Firebase. No vuelve atrás si algo falla (CLAUDE.md): avisa, y se arregla hacia delante.
//
// Pages deja copias de cada archivo de hasta 10 minutos (`Cache-Control: max-age=600`), y no hay forma de saltárselas:
// ni `?v=<commit>` ni `Cache-Control: no-cache` valen (comprobado el 23-dic-2026: una dirección nunca pedida recibe la
// misma copia, con su misma edad). Así que se piden las direcciones normales, que además son las que abre la gente, y lo
// que no coincide se vuelve a pedir hasta el límite.

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { esDeLaApp } from "./archivos-de-la-app.mjs";
import { publicacionesConExito, enUTC } from "./que-habia-publicado.mjs";
import { traducir } from "./traducir.mjs";
import { alResumen } from "./pruebas/ayudas.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = process.env.RAIZ_APP ? path.resolve(process.env.RAIZ_APP) : path.resolve(AQUI, "..");
// DIRECCION_WEB y LIMITE_SEGUNDOS son solo para las pruebas de este script (web-publicada.test.mjs), que lo lanzan entero
// contra una web de mentira.
const WEB = process.env.DIRECCION_WEB || "https://pablodiazblanco.github.io/Rueda-de-platos/";
// Los 10 minutos de las copias y un margen. Es para la espera y la comparación juntas.
const LIMITE = Number(process.env.LIMITE_SEGUNDOS || 12 * 60) * 1000;
const ENTRE_VUELTAS = 20 * 1000;
const A_LA_VEZ = 8;

const esperarUnPoco = (ms) => new Promise((r) => setTimeout(r, ms));

// Un fallo de la comprobación, con un mensaje para leer tal cual. Cualquier otro error es del propio script.
export class Fallo extends Error {}

// Pide un archivo y devuelve `{ fecha, contenido }`, o `{ problema }` si no llega. Aquí nada se da por perdido: quien
// llama decide si lo vuelve a pedir.
async function pedirArchivo(web, ruta, pedir) {
  try {
    const respuesta = await pedir(web + ruta.split("/").map(encodeURIComponent).join("/"), { signal: AbortSignal.timeout(15 * 1000) });
    const contenido = Buffer.from(await respuesta.arrayBuffer());
    if (respuesta.status !== 200) return { problema: `la web contesta ${respuesta.status}` };
    return { fecha: respuesta.headers.get("last-modified"), contenido };
  } catch (e) {
    return { problema: `no se ha podido descargar (${e.cause?.code || e.message})` };
  }
}

// 1. La espera. Mira la fecha y no el contenido, porque index.html no cambia en todas las publicaciones. De paso vigila
// que la cabecera exista: GitHub no la documenta, y sin ella el registro de errores no sabría de qué publicación es cada
// aviso (`document.lastModified` daría la hora actual).
export async function esperarPublicacion({ web, desde, hasta, pedir = fetch, dormir = esperarUnPoco, pausa = ENTRE_VUELTAS }) {
  for (;;) {
    const { problema, fecha } = await pedirArchivo(web, "index.html", pedir);
    const cuando = new Date(fecha || NaN);
    const legible = !Number.isNaN(cuando.getTime());
    // «>=»: las dos van en segundos.
    if (!problema && legible && cuando >= desde) return cuando;
    if (Date.now() + pausa > hasta) {
      if (problema) throw new Fallo(`index.html: ${problema}.`);
      if (!legible) {
        throw new Fallo(
          `index.html llega ${fecha ? `con una fecha Last-Modified que no se entiende («${fecha}»)` : "sin la cabecera Last-Modified"}. Con ella se sabe de qué publicación es cada aviso del registro de errores: si GitHub Pages ha dejado de mandarla, hay que buscar otra forma.`
        );
      }
      throw new Fallo(
        `La publicación nueva no ha llegado a la web: index.html sigue siendo de las ${enUTC(cuando)}, y esta publicación empezó a las ${enUTC(desde)}.`
      );
    }
    await dormir(pausa);
  }
}

// Los archivos de la app en un commit, con el identificador que git da a su contenido y su tamaño. Salen de git y no de
// la carpeta, que en el ordenador puede tener cambios sin subir.
export function archivosDelCommit(commit, raiz = RAIZ) {
  const git = (...args) => execFileSync("git", args, { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
  let salida;
  try {
    salida = git("ls-tree", "-r", "-l", "-z", "--full-tree", commit);
  } catch {
    throw new Fallo(`Lo publicado es ${commit.slice(0, 7)}, y este clon no lo tiene. Haz «git fetch» y vuelve a lanzarlo.`);
  }
  return salida
    .split("\0")
    .filter(Boolean)
    .map((linea) => /^\d+ blob ([0-9a-f]+) +(\d+)\t([\s\S]+)$/.exec(linea))
    .filter((m) => m && esDeLaApp(m[3]))
    .map(([, id, bytes, ruta]) => ({ ruta, id, bytes: Number(bytes) }));
}

// El identificador que git da a un contenido: el SHA-1 de una cabecera con su tamaño y de todos sus bytes. Si coincide
// con el del commit, los bytes son los mismos.
export function idDeGit(contenido) {
  return createHash("sha1").update(`blob ${contenido.length}\0`).update(contenido).digest("hex");
}

// El contenido de esos archivos: { ruta: bytes }. De una vez, porque uno a uno serían ~180 procesos.
export function contenidosDe(archivos, raiz = RAIZ) {
  const lote = execFileSync("git", ["cat-file", "--batch"], { cwd: raiz, input: archivos.map((a) => a.id).join("\n") + "\n", maxBuffer: 256 * 1024 * 1024 });
  const contenidos = {};
  let desde = 0;
  for (const { ruta, bytes } of archivos) {
    const inicio = lote.indexOf("\n", desde) + 1; // cada uno lleva delante una línea con su identificador y su tamaño
    contenidos[ruta] = lote.subarray(inicio, inicio + bytes);
    desde = inicio + bytes + 1;
  }
  return contenidos;
}

// Los mismos archivos, pero con codigo-traducido.json como se publica y no como está en el commit (vacío). Las fuentes, el
// cargador y Babel salen también del commit, en una carpeta temporal: los de esta carpeta pueden tener cambios sin subir.
export async function comoSePublican(archivos, raiz = RAIZ) {
  const traducido = archivos.find((a) => a.ruta === "codigo-traducido.json");
  if (!traducido) return archivos; // un commit de antes de que existiera
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "commit-"));
  try {
    for (const [ruta, contenido] of Object.entries(contenidosDe(archivos, raiz))) {
      const destino = path.join(carpeta, ruta);
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, contenido);
    }
    const generado = Buffer.from(await traducir(carpeta));
    return archivos.map((a) => (a === traducido ? { ...a, id: idDeGit(generado), bytes: generado.length } : a));
  } finally {
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
}

// 2. La comparación. Cada archivo tiene su propia copia en Pages, así que pueden llegar unos nuevos y otros viejos: cada
// vuelta pide solo los que aún no coinciden.
export async function compararArchivos({ web, archivos, hasta, pedir = fetch, dormir = esperarUnPoco, pausa = ENTRE_VUELTAS, decir = console.log }) {
  if (!archivos.length) throw new Fallo("No hay ningún archivo de la app que comparar: algo va mal en ci/archivos-de-la-app.mjs.");
  let pendientes = archivos;
  for (;;) {
    const distintos = [];
    const cola = [...pendientes];
    await Promise.all(
      Array.from({ length: A_LA_VEZ }, async () => {
        for (let archivo; (archivo = cola.shift()); ) {
          const { problema, contenido, fecha } = await pedirArchivo(web, archivo.ruta, pedir);
          if (problema) distintos.push({ ...archivo, problema });
          else if (idDeGit(contenido) !== archivo.id) {
            distintos.push({
              ...archivo,
              problema: `no es el del commit (la web da ${contenido.length} bytes, con fecha ${fecha || "desconocida"}; el commit tiene ${archivo.bytes})`,
            });
          }
        }
      })
    );
    if (!distintos.length) return archivos.length;
    if (Date.now() + pausa > hasta) {
      const lista = distintos.map((d) => `  - ${d.ruta}: ${d.problema}`).sort();
      throw new Fallo([`${distintos.length} de ${archivos.length} archivos de la web no son los del commit publicado:`, ...lista].join("\n"));
    }
    decir(`  ${distintos.length} de ${archivos.length} todavía no coinciden (copias de Pages de hasta 10 minutos); se vuelven a pedir.`);
    pendientes = distintos;
    await dormir(pausa);
  }
}

// 3. Las páginas, con la misma prueba de arranque que «Calidad», pero en la dirección real (playwright.config.mjs).
function abrirPaginas(web) {
  const playwright = path.join(AQUI, "node_modules", "@playwright", "test", "cli.js");
  if (!fs.existsSync(playwright)) {
    throw new Fallo("Falta abrir las páginas: Playwright no está instalado en esta carpeta (documentacion/pruebas-automaticas.md, «En el ordenador»).");
  }
  const { status } = spawnSync(process.execPath, [playwright, "test"], { cwd: AQUI, stdio: "inherit", env: { ...process.env, WEB_PUBLICADA: web } });
  if (status !== 0) throw new Fallo("Alguna página no arranca bien en la web de verdad: el detalle está arriba, en cada «arranque de…».");
}

// Qué publicación toca comprobar.
// - A mano (sin COMMIT): la última con éxito.
// - En el flujo, la del commit de esa ejecución de «Calidad». Si la última con éxito es de otro commit, hay que
//   distinguir dos casos: si este también se publicó, es que ya hay otra más nueva (`relevo`) y esta comprobación no
//   vale; si no, GitHub aún no la ha apuntado como terminada, y se pregunta otra vez. Lo mismo si GitHub no contesta: un
//   corte de unos segundos no dice nada de la web. A mano no se insiste: quien lo lanza ve el motivo al momento.
export async function buscarPublicacion({ commit, listar = publicacionesConExito, dormir = esperarUnPoco, intentos = 6 }) {
  for (let intento = 1; ; intento++) {
    let ultima = null;
    let motivo = commit ? `GitHub no dice que ${commit.slice(0, 7)} se haya publicado con éxito.` : "GitHub no guarda ninguna publicación con éxito.";
    try {
      for await (const publicacion of listar()) {
        ultima ??= publicacion;
        if (!commit || publicacion.commit === commit) return { ...publicacion, relevo: ultima.commit === publicacion.commit ? null : ultima.commit };
        // Este commit se acaba de publicar: si no está entre las últimas, no hace falta mirar meses de publicaciones.
        if (ultima.creada - publicacion.creada > 30 * 24 * 60 * 60 * 1000) break;
      }
    } catch (e) {
      motivo = `No se ha podido saber qué hay publicado: ${e.message}`;
    }
    if (!commit || intento >= intentos) throw new Fallo(`${motivo} La web no se ha comprobado.`);
    await dormir(10 * 1000);
  }
}

function avisarRelevo(commit, relevo) {
  const mensaje = `Ya hay una publicación más nueva (${relevo.slice(0, 7)}) que la de ${commit.slice(0, 7)}: esta comprobación no vale. La nueva tiene la suya.`;
  console.log(process.env.GITHUB_ACTIONS ? `::notice title=Web publicada::${mensaje}` : mensaje);
  alResumen(`### Web publicada\n\n${mensaje}\n`);
}

async function principal() {
  const { commit, creada, relevo } = await buscarPublicacion({ commit: process.env.COMMIT || null });
  // El límite cuenta desde aquí: si GitHub ha tardado en contestar, no se le quita tiempo a la espera de las copias.
  const inicio = Date.now();
  const hasta = inicio + LIMITE;
  const tardado = () => `${Math.round((Date.now() - inicio) / 1000)} s`;
  if (relevo) return avisarRelevo(commit, relevo);
  console.log(`Publicado: ${commit.slice(0, 7)}, a las ${enUTC(creada)}. Se comprueba ${WEB}`);
  try {
    const archivos = await comoSePublican(archivosDelCommit(commit));
    const fecha = await esperarPublicacion({ web: WEB, desde: creada, hasta });
    console.log(`1. index.html ya es de esta publicación (${enUTC(fecha)}). ${tardado()}`);
    const cuantos = await compararArchivos({ web: WEB, archivos, hasta });
    console.log(`2. Los ${cuantos} archivos de la app son los del commit. ${tardado()}`);
    alResumen(`### Web publicada\n\n✅ ${commit.slice(0, 7)}: index.html es de las ${enUTC(fecha)} y los ${cuantos} archivos de la app son los del commit (${tardado()}).\n\n`);
    console.log("3. Las páginas, sin sesión:");
    abrirPaginas(WEB);
    console.log(`Todo bien: la web es la de ${commit.slice(0, 7)} y arranca. ${tardado()}`);
  } catch (e) {
    if (!(e instanceof Fallo)) throw e;
    // Si mientras tanto ha llegado otra publicación, los archivos ya son de la nueva y el fallo no dice nada.
    const ahora = await buscarPublicacion({ commit }).catch(() => null);
    if (ahora?.relevo) return avisarRelevo(commit, ahora.relevo);
    throw e;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => {
    // Un fallo de la comprobación se lee tal cual; uno del script, con su pila.
    const texto = e instanceof Fallo ? e.message : e.stack;
    console.error(texto);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Web publicada::${texto.replaceAll("%", "%25").replaceAll("\n", "%0A")}`);
    alResumen(`### Web publicada\n\n❌ No está bien.\n\n\`\`\`\n${texto}\n\`\`\`\n`);
    process.exitCode = 1;
  });
}
