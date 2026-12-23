// Qué commit estaba publicado a una hora (punto 19 de la etapa 5; documentacion/pruebas-automaticas.md, «La web
// publicada»): `node ci/que-habia-publicado.mjs 2026-12-23T13:55:41Z`. Solo Node, sin dependencias.
//
// Para qué: un aviso del registro de errores dice de qué publicación es por su hora (`publicacion`), que es la fecha
// `Last-Modified` con la que Pages sirve los archivos. GitHub guarda cada publicación con su commit y su hora, así que
// no hace falta poner una etiqueta de git en cada una (y dar permiso de escritura al flujo que publica).
//
// La regla: el commit es el de la última publicación **que acabó con éxito** creada antes de esa hora. Pages pone la
// fecha mientras publica (entre que se crea la publicación y que termina), y entre sus servidores varía un par de
// segundos: por eso se busca la anterior y no la hora exacta. Una que falló no cuenta: daría un commit que nunca llegó
// a la web.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORIO = process.env.GITHUB_REPOSITORY || "PabloDiazBlanco/Rueda-de-platos";
const POR_PAGINA = 100;

// Una consulta a la API de GitHub. El repositorio es público: no hace falta token, pero sin él GitHub solo deja 60
// consultas por hora desde la misma conexión. En Actions va el del flujo (GH_TOKEN), que solo puede leer.
// GITHUB_API_URL la pone Actions con la dirección de siempre; las pruebas, con la de su GitHub de mentira.
export async function pedirAGitHub(ruta, { dormir = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  let fallo;
  for (let intento = 1; intento <= 3; intento++) {
    if (intento > 1) await dormir(3000);
    let respuesta;
    try {
      respuesta = await fetch(`${api}/repos/${REPOSITORIO}/${ruta}`, {
        headers: { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(20 * 1000),
      });
      if (respuesta.ok) return await respuesta.json();
    } catch (e) {
      fallo = `no se ha podido hablar con GitHub (${e.cause?.code || e.message})`;
      continue;
    }
    if (!token && (respuesta.status === 403 || respuesta.status === 429)) {
      throw new Error(
        "GitHub no contesta a más consultas sin identificarse (60 por hora). Espera un rato, o pon antes un token en GH_TOKEN (el de «gh auth token»)."
      );
    }
    fallo = `GitHub ha contestado ${respuesta.status} a «${ruta}»`;
    if (respuesta.status < 500) break; // Pedirlo otra vez daría lo mismo.
  }
  throw new Error(fallo);
}

// Las publicaciones que acabaron con éxito, de la más nueva a la más vieja (GitHub las da en ese orden), una a una para
// no preguntar por el estado de más de cien. `antesDe` (una fecha) se salta las creadas después.
//
// El estado que cuenta es que **alguna vez** llegara a «success»: cuando otra publicación la sustituye, su último
// estado pasa a ser «inactive». Una que falló o se canceló nunca lo tuvo.
//
// GitHub borra los estados a los ~90 días (visto el 23-dic-2026: hasta la del 24 de septiembre solo queda el «inactive»,
// puesto más tarde). Al llegar a una así no se sigue buscando hacia atrás: puede ser justo la que se busca, y se daría
// otra. Para los avisos de error sobra: se guardan 30 días.
export async function* publicacionesConExito({ antesDe = null, pedir = pedirAGitHub } = {}) {
  for (let pagina = 1; ; pagina++) {
    const lista = await pedir(`deployments?environment=github-pages&per_page=${POR_PAGINA}&page=${pagina}`);
    for (const { id, sha, created_at } of lista) {
      const creada = new Date(created_at);
      if (antesDe && creada > antesDe) continue;
      const estados = await pedir(`deployments/${id}/statuses?per_page=100`);
      const exito = estados.find((e) => e.state === "success");
      if (estados.length && estados.every((e) => e.state === "inactive")) {
        throw new Error(
          `No se puede saber: GitHub solo guarda unos 90 días cómo acabó cada publicación, y la siguiente que tocaría mirar es más vieja (${sha.slice(0, 7)}, creada a las ${enUTC(creada)}).`
        );
      }
      if (exito) yield { commit: sha, creada, terminada: new Date(exito.created_at) };
    }
    if (lista.length < POR_PAGINA) return;
  }
}

// La hora que se da a mano: como la del registro (2026-12-23T13:55:41Z), como la de la cabecera Last-Modified (Wed, 23
// Dec 2026 13:55:41 GMT) o sin zona (2026-12-23 14:55), que es la de este ordenador. Nada más: `new Date` acepta casi
// cualquier texto y adivina, y una hora mal entendida daría otro commit sin que se notara.
export function leerHora(texto) {
  const iso = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:\d\d)?$/.exec(texto);
  const esCabecera = /^[A-Z][a-z]{2}, \d\d [A-Z][a-z]{2} \d{4} \d\d:\d\d:\d\d GMT$/.test(texto);
  if (!iso && !esCabecera) return null;
  // Un día que no existe (el 31 de febrero), `new Date` lo pasa al mes siguiente en vez de rechazarlo.
  if (iso) {
    const dia = new Date(`${iso[1]}T00:00:00Z`);
    if (Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== iso[1]) return null;
  }
  const fecha = new Date(iso ? `${iso[1]}T${iso[2]}${iso[3] || ""}` : texto);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export function enUTC(fecha) {
  return fecha.toISOString().slice(0, 19) + "Z";
}

function titulo(commit) {
  try {
    const raiz = path.dirname(fileURLToPath(import.meta.url));
    return execFileSync("git", ["log", "-1", "--format=%s", commit], { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return ""; // Este clon no lo tiene: con el enlace basta.
  }
}

async function principal() {
  const texto = process.argv.slice(2).join(" ").trim();
  const hora = leerHora(texto);
  if (!hora) {
    throw new Error(
      `${texto ? `No entiendo la hora «${texto}».` : "Falta la hora."} Uso: node ci/que-habia-publicado.mjs 2026-12-23T13:55:41Z (sin la Z final, es la hora de este ordenador)`
    );
  }
  if (hora > new Date()) throw new Error(`${enUTC(hora)} todavía no ha llegado (ahora son las ${enUTC(new Date())}): no se sabe qué habrá publicado.`);

  const { value: publicacion } = await publicacionesConExito({ antesDe: hora }).next();
  if (!publicacion) throw new Error("GitHub no guarda ninguna publicación con éxito anterior a las " + enUTC(hora) + ".");
  const { commit, creada, terminada } = publicacion;
  const nombre = titulo(commit);
  console.log(`A las ${enUTC(hora)} (${hora.toLocaleString("es-ES")} en este ordenador) estaba publicado:`);
  console.log(`  ${commit.slice(0, 7)}${nombre ? `  ${nombre}` : ""}`);
  console.log(`  publicado de ${enUTC(creada)} a ${enUTC(terminada)}`);
  console.log(`  https://github.com/${REPOSITORIO}/commit/${commit}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
