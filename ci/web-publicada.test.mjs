// Pruebas de lo que mira la web publicada (web-publicada.mjs y que-habia-publicado.mjs), con una web y un GitHub de
// mentira: `npm run test:publicada`, o `node --test ci/web-publicada.test.mjs` sin instalar nada. Corren en cada push.
//
// Hacen falta porque el flujo web-publicada.yml solo se ejecuta después de publicar: si dejara de ver un fallo, saldría
// siempre en verde y nadie lo notaría. Cada caso rompe algo a propósito y mira que se diga, y con qué palabras.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { esDeLaApp } from "./archivos-de-la-app.mjs";
import { publicacionesConExito, leerHora } from "./que-habia-publicado.mjs";
import { Fallo, archivosDelCommit, buscarPublicacion, compararArchivos, esperarPublicacion, idDeGit } from "./web-publicada.mjs";
import { esDeAppCheck } from "./pruebas/ayudas.mjs";

const WEB = "https://ejemplo.test/app/";
const FECHA = "Wed, 23 Dec 2026 13:55:41 GMT";
const DESDE = new Date("2026-12-23T13:55:26Z");
const dormir = async () => {};
// Una sola vuelta (el límite ya ha pasado), o las que hagan falta, sin esperar de verdad entre ellas.
const YA = { hasta: 0, pausa: 1, dormir };
const CON_TIEMPO = { hasta: Date.now() + 60 * 1000, pausa: 1, dormir };

function archivo(ruta, texto) {
  const contenido = Buffer.from(texto);
  return { ruta, id: idDeGit(contenido), bytes: contenido.length };
}
// Una web que da, para cada ruta, su texto (o una lista: uno por petición, y el último para siempre), o un estado.
function webFalsa(archivos, { fecha = FECHA } = {}) {
  const pedidos = [];
  const pedir = async (url) => {
    const ruta = decodeURIComponent(url.slice(WEB.length));
    pedidos.push(ruta);
    let dado = archivos[ruta];
    if (Array.isArray(dado)) dado = dado.length > 1 ? dado.shift() : dado[0];
    if (dado instanceof Error) throw dado;
    if (dado === undefined) return new Response("no está", { status: 404 });
    return new Response(dado, { status: 200, headers: fecha ? { "last-modified": fecha } : {} });
  };
  return { pedir, pedidos };
}

test("la espera: vale la fecha de esta publicación, también la del mismo segundo", async () => {
  const { pedir } = webFalsa({ "index.html": "hola" });
  assert.equal((await esperarPublicacion({ web: WEB, desde: DESDE, pedir, ...YA })).toISOString(), "2026-12-23T13:55:41.000Z");
  await esperarPublicacion({ web: WEB, desde: new Date(FECHA), pedir, ...YA });
});

test("la espera: si index.html sigue siendo de antes, falla y dice de cuándo es", async () => {
  const { pedir } = webFalsa({ "index.html": "hola" });
  await assert.rejects(esperarPublicacion({ web: WEB, desde: new Date("2026-12-23T15:00:00Z"), pedir, ...YA }), (e) => {
    assert.ok(e instanceof Fallo);
    assert.match(e.message, /sigue siendo de las 2026-12-23T13:55:41Z, y esta publicación empezó a las 2026-12-23T15:00:00Z/);
    return true;
  });
});

test("la espera: sin la cabecera, con una fecha ilegible o con un error, falla y lo dice", async () => {
  const casos = [
    [webFalsa({ "index.html": "hola" }, { fecha: null }), /sin la cabecera Last-Modified/],
    [webFalsa({ "index.html": "hola" }, { fecha: "ayer" }), /no se entiende \(«ayer»\)/],
    [webFalsa({}), /la web contesta 404/],
    [webFalsa({ "index.html": new Error("sin red") }), /no se ha podido descargar \(sin red\)/],
  ];
  for (const [{ pedir }, mensaje] of casos) {
    await assert.rejects(esperarPublicacion({ web: WEB, desde: DESDE, pedir, ...YA }), mensaje);
  }
});

test("la espera: sigue preguntando hasta que llega la nueva", async () => {
  const fechas = ["Wed, 23 Dec 2026 09:59:53 GMT", "Wed, 23 Dec 2026 09:59:53 GMT", FECHA];
  const pedir = async () => new Response("hola", { headers: { "last-modified": fechas.shift() } });
  await esperarPublicacion({ web: WEB, desde: DESDE, pedir, ...CON_TIEMPO });
  assert.equal(fechas.length, 0);
});

test("la comparación: todo igual, también con tildes y espacios en la ruta", async () => {
  const { pedir } = webFalsa({ "app.jsx": "uno", "ui/año nuevo.js": "dos ñ" });
  const archivos = [archivo("app.jsx", "uno"), archivo("ui/año nuevo.js", "dos ñ")];
  assert.equal(await compararArchivos({ web: WEB, archivos, pedir, ...YA }), 2);
});

test("la comparación: un solo byte distinto, un 404 y un archivo sin red salen los tres, cada uno con su motivo", async () => {
  const { pedir } = webFalsa({ "bien.js": "igual", "cambiado.js": "abd", "sin-red.js": new Error("cortado") });
  const archivos = [archivo("bien.js", "igual"), archivo("cambiado.js", "abc"), archivo("falta.js", "x"), archivo("sin-red.js", "x")];
  await assert.rejects(compararArchivos({ web: WEB, archivos, pedir, ...YA }), (e) => {
    assert.ok(e instanceof Fallo);
    assert.match(e.message, /^3 de 4 archivos/);
    assert.match(e.message, /cambiado\.js: no es el del commit \(la web da 3 bytes/);
    assert.match(e.message, /falta\.js: la web contesta 404/);
    assert.match(e.message, /sin-red\.js: no se ha podido descargar \(cortado\)/);
    assert.doesNotMatch(e.message, /bien\.js/);
    return true;
  });
});

test("la comparación: lo que llega viejo se vuelve a pedir, y solo eso", async () => {
  const { pedir, pedidos } = webFalsa({ "a.js": "a", "b.js": ["viejo", "viejo", "b"] });
  const archivos = [archivo("a.js", "a"), archivo("b.js", "b")];
  assert.equal(await compararArchivos({ web: WEB, archivos, pedir, decir: () => {}, ...CON_TIEMPO }), 2);
  assert.deepEqual(pedidos, ["a.js", "b.js", "b.js", "b.js"]);
});

test("la comparación: sin archivos que comparar no es un «todo bien»", async () => {
  await assert.rejects(compararArchivos({ web: WEB, archivos: [], ...YA }), Fallo);
});

test("los archivos del commit: con el identificador de git, y sin ci/, functions/ ni los .md", () => {
  const archivos = archivosDelCommit("HEAD");
  const rutas = archivos.map((a) => a.ruta);
  for (const ruta of ["index.html", "app.jsx", "sw.js", "ui/archivos.json", "icon.svg", "logica/i18n.js"]) assert.ok(rutas.includes(ruta), ruta);
  assert.ok(!rutas.some((r) => r.startsWith("ci/") || r.startsWith("functions/") || r.startsWith(".") || r.endsWith(".md")));
  assert.throws(() => archivosDelCommit("0123456789012345678901234567890123456789"), /este clon no lo tiene/);
  assert.equal(idDeGit(Buffer.from("año\n")), execFileSync("git", ["hash-object", "--stdin"], { input: "año\n", encoding: "utf8" }).trim());
  assert.ok(esDeLaApp("validacion/tests.js") && !esDeLaApp("ci/x.mjs") && !esDeLaApp(".claude/launch.json"));
});

// Un GitHub de mentira: las publicaciones, de la más nueva a la más vieja, con sus estados (el último, primero).
const PUBLICACIONES = [
  { id: 5, sha: "eeeeeee5", created_at: "2026-12-23T12:00:00Z", estados: ["failure", "in_progress"] },
  { id: 4, sha: "ddddddd4", created_at: "2026-12-23T11:00:00Z", estados: ["success", "in_progress"] },
  { id: 3, sha: "ccccccc3", created_at: "2026-12-23T10:00:00Z", estados: ["inactive", "error", "in_progress"] },
  { id: 2, sha: "bbbbbbb2", created_at: "2026-12-23T09:00:00Z", estados: ["inactive", "success", "in_progress"] },
];
const github = (publicaciones) => async (ruta) => {
  const estados = /^deployments\/(\d+)\/statuses/.exec(ruta);
  if (estados) return publicaciones.find((p) => p.id === Number(estados[1])).estados.map((state) => ({ state, created_at: "2026-12-23T12:30:00Z" }));
  const [, porPagina, pagina] = /per_page=(\d+)&page=(\d+)/.exec(ruta).map(Number);
  return publicaciones.slice((pagina - 1) * porPagina, pagina * porPagina);
};
async function primera(antesDe, publicaciones = PUBLICACIONES) {
  const { value } = await publicacionesConExito({ antesDe: antesDe && new Date(antesDe), pedir: github(publicaciones) }).next();
  return value ? value.commit : null;
}

test("qué había publicado: la última con éxito, nunca una que falló", async () => {
  assert.equal(await primera("2026-12-23T12:10:00Z"), "ddddddd4"); // La de las 12:00 falló.
  assert.equal(await primera("2026-12-23T10:30:00Z"), "bbbbbbb2"); // La de las 10:00 también, y la sustituyó otra.
  assert.equal(await primera("2026-12-23T11:00:00Z"), "ddddddd4"); // El mismo segundo cuenta.
  assert.equal(await primera("2026-12-23T10:59:59Z"), "bbbbbbb2");
  assert.equal(await primera("2026-12-23T08:00:00Z"), null);
  assert.equal(await primera(null), "ddddddd4");
});

test("qué había publicado: si GitHub ya ha borrado cómo acabó, no da otra más vieja: dice que no se sabe", async () => {
  const vieja = { id: 1, sha: "aaaaaaa1", created_at: "2026-09-24T11:42:19Z", estados: ["inactive"] };
  assert.equal(await primera("2026-12-23T09:30:00Z", [...PUBLICACIONES, vieja]), "bbbbbbb2");
  await assert.rejects(primera("2026-12-23T08:00:00Z", [...PUBLICACIONES, vieja]), /No se puede saber.*aaaaaaa/);
  // Una recién creada, todavía sin ningún estado, solo es una que aún no ha terminado.
  assert.equal(await primera(null, [{ ...vieja, id: 6, estados: [] }, ...PUBLICACIONES]), "ddddddd4");
});

test("qué había publicado: sigue buscando en la segunda página", async () => {
  const fallidas = Array.from({ length: 130 }, (_, i) => ({ ...PUBLICACIONES[0], id: 1000 - i }));
  assert.equal(await primera(null, [...fallidas, PUBLICACIONES[3]]), "bbbbbbb2");
});

test("qué hora se ha pedido: con zona, la de la cabecera y la de este ordenador; lo demás no se adivina", () => {
  assert.equal(leerHora("2026-12-23T13:55:41Z").toISOString(), "2026-12-23T13:55:41.000Z");
  assert.equal(leerHora("2026-12-23T14:55+01:00").toISOString(), "2026-12-23T13:55:00.000Z");
  assert.equal(leerHora(FECHA).toISOString(), "2026-12-23T13:55:41.000Z");
  assert.equal(leerHora("2026-12-23 14:55").getTime(), new Date(2026, 11, 23, 14, 55).getTime());
  for (const malo of ["", "ayer", "2026-12-23", "23/12/2026 14:55", "2026-02-31T10:00:00Z", "2026-13-01T10:00Z", "2026-12-23T25:00Z"]) assert.equal(leerHora(malo), null, malo);
});

test("qué publicación se comprueba: la del commit, y si ya hay otra más nueva, lo dice", async () => {
  const listar = () => publicacionesConExito({ pedir: github(PUBLICACIONES) });
  assert.equal((await buscarPublicacion({ commit: null, listar, dormir })).commit, "ddddddd4");
  assert.equal((await buscarPublicacion({ commit: "ddddddd4", listar, dormir })).relevo, null);
  assert.equal((await buscarPublicacion({ commit: "bbbbbbb2", listar, dormir })).relevo, "ddddddd4");
  // Una que falló, o que GitHub aún no ha apuntado: nunca es un «ya hay otra más nueva», que saldría en verde.
  await assert.rejects(buscarPublicacion({ commit: "eeeeeee5", listar, dormir }), /no dice que eeeeeee se haya publicado/);
});

test("App Check: solo se toleran sus errores de consola y las respuestas de sus servidores", () => {
  const si = [
    "consola: requestStorageAccess: Permission denied.  (https://www.google.com/recaptcha/api2/anchor?k=x:258)",
    "consola: FirebaseError: AppCheck: ReCAPTCHA error. (appCheck/recaptcha-error).",
    "respuesta 403: https://content-firebaseappcheck.googleapis.com/v1/projects/x:exchangeRecaptchaV3Token",
  ];
  const no = [
    "consola: TypeError: x is not a function  (https://pablodiazblanco.github.io/Rueda-de-platos/app.jsx:1)",
    "excepción sin capturar: appCheck is not defined",
    "respuesta 404: https://pablodiazblanco.github.io/Rueda-de-platos/logica/appcheck.js",
    "respuesta 500: https://esm.sh/react@18",
  ];
  for (const e of si) assert.equal(esDeAppCheck(e), true, e);
  for (const e of no) assert.equal(esDeAppCheck(e), false, e);
});
