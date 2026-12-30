// Casos de cambiar el muñeco: qué se guarda al tocar cada cosa (logica/avatar.js y logica/apariencia-operaciones.js), qué pasa con dos aparatos, cuándo se
// guarda el de serie (ui/estado/perfil.js) y la pantalla para elegirlo (ui/avatar/editor.jsx). Los importa validacion/tests.js. No forma parte de la app. Los
// valores esperados, a mano. Las opciones y los dibujos, en avatar-pruebas.js; lo que pide un navegador, en ci/pruebas-app/avatar.spec.mjs.
import React from "react";
import { aparienciaDe, opApariencia, opAspecto, opAspectoDeSerie } from "apariencia-operaciones";
import { aspectoCon, aspectoPuesto, conCosaDeLaCara, DE_SERIE, desdeElAntiguo, formaDeAspecto, OPCIONES } from "avatar";
import { CLAVE_DATOS } from "datos-operaciones";
import { construirExportacion } from "exportacion";
import { IDIOMAS_DISPONIBLES, tSinCortes } from "i18n";
import { aplicarOperacion } from "sincro-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { congelar } from "sincro-sellos";
import { usePerfil } from "../ui/estado/perfil.js";
import { dosAparatos, hacer, valor } from "./apariencia-pruebas.js";
import { caso, pintar } from "./navegacion-pruebas.js";
import { canon, estadosCola, json, T0 } from "./sincro-pruebas.js";

// Un aspecto en una línea, para compararlo entero.
const linea = (a) => (a ? `${a.piel} ${a.corte} ${a.tipo} ${a.colorPelo} [${a.cara.join(" ")}] ${a.ropa} ${a.colorRopa}` : "nada");
const ANA = { piel: "oscura", corte: "trenzas", tipo: "afro", colorPelo: "azul", cara: ["pecas"], ropa: "tirantes", colorRopa: "morado" };
// El de alguien que lo ha elegido en otro aparato, con una versión más nueva de la app.
const DEL_FUTURO = { ...ANA, corte: "rastas", cara: ["pendiente", "pecas"], sombrero: "paja" };

// ---------- Lo que se guarda ----------
const casosDeLoQueSeGuarda = [
  caso("Se guarda entero, y solo cambia lo tocado: desde el de serie, desde los de antes y desde uno elegido", () => ({
    deSerie: linea(aspectoCon(undefined, undefined, { corte: "melena" })), deAntes: linea(aspectoCon(undefined, "mujer", { piel: "oscura" })), quitado: linea(aspectoCon(null, "hombre", { cara: ["barba"] })),
    elegido: linea(aspectoCon(ANA, "mujer", { ropa: "chaqueta" })), dosCosas: linea(aspectoCon(ANA, "mujer", { piel: "oscura", colorRopa: "gris" })),
  }), {
    deSerie: "morena melena rizado negro [gafas] sudadera verde", deAntes: "oscura coleta liso negro [] camiseta verde", quitado: "clara corto liso negro [barba] camiseta verde",
    elegido: "oscura trenzas afro azul [pecas] chaqueta morado", dosCosas: "oscura trenzas afro azul [pecas] tirantes gris",
  }),
  // El de antes se pinta con su dibujo de entonces: guardarlo al tocar lo que ya tiene se lo cambiaría sin haber elegido nada.
  caso("Tocar lo que ya se ve puesto no guarda nada, tampoco con los de antes ni con el de serie", () => [
    aspectoCon(ANA, "mujer", { corte: "trenzas" }), aspectoCon(ANA, "mujer", { cara: ["pecas"] }), aspectoCon(undefined, "mujer", { ropa: "camiseta" }), aspectoCon(undefined, "hombre", { cara: [] }),
    aspectoCon(undefined, undefined, { cara: ["gafas"] }), aspectoCon({ ...ANA, cara: ["gafas", "pecas"] }, "mujer", { cara: ["pecas", "gafas"] }), aspectoCon(ANA, "mujer", { ...ANA }), aspectoCon(DEL_FUTURO, "mujer", { corte: "media-melena" }),
  ].map(linea).join(", "), Array(8).fill("nada").join(", ")),
  caso("De la cara se llevan varias: tocar una la pone, y tocarla otra vez la quita", () => ({
    pone: conCosaDeLaCara(["pecas"], "gafas").join(" "), quita: conCosaDeLaCara(["pecas", "gafas", "barba"], "gafas").join(" "), laUltima: conCosaDeLaCara(["pecas"], "pecas").length,
    unaMas: linea(aspectoCon({ ...ANA, cara: ["pecas", "gafas"] }, "mujer", { cara: ["pecas", "gafas", "barba"] })), otraEnSuLugar: linea(aspectoCon(ANA, "mujer", { cara: ["barba"] })),
    ninguna: linea(aspectoCon(ANA, "mujer", { cara: [] })),
  }), {
    pone: "pecas gafas", quita: "pecas barba", laUltima: 0, unaMas: "oscura trenzas afro azul [pecas gafas barba] tirantes morado", otraEnSuLugar: "oscura trenzas afro azul [barba] tirantes morado",
    ninguna: "oscura trenzas afro azul [] tirantes morado",
  }),
  caso("Al raparse, el tipo de pelo se queda guardado, y vuelve con el siguiente corte", () => {
    const rapado = aspectoCon(ANA, "mujer", { corte: "rapado" });
    return { rapado: linea(rapado), despues: linea(aspectoCon(rapado, "mujer", { corte: "melena" })) };
  }, { rapado: "oscura rapado afro azul [pecas] tirantes morado", despues: "oscura melena afro azul [pecas] tirantes morado" }),
  caso("Lo de una versión más nueva no se pierde al cambiar otra cosa, ni en la cara; y lo guardado no se toca", () => {
    const guardado = congelar(structuredClone(DEL_FUTURO)), con = (cambios) => json(aspectoCon(guardado, "mujer", cambios));
    return {
      piel: con({ piel: "media" }), unaCosaMas: con({ cara: ["pecas", "gafas"] }), sinNada: con({ cara: [] }), otroCorte: con({ corte: "corto" }), igual: json(guardado) === json(DEL_FUTURO),
    };
  }, {
    piel: json({ ...DEL_FUTURO, piel: "media" }), unaCosaMas: json({ ...DEL_FUTURO, cara: ["pecas", "gafas", "pendiente"] }), sinNada: json({ ...DEL_FUTURO, cara: ["pendiente"] }),
    otroCorte: json({ ...DEL_FUTURO, corte: "corto" }), igual: true,
  }),
  // Sin arreglarlo, la operación no lo aceptaría y esa cuenta no podría cambiar su muñeco nunca más.
  caso("Lo que falta o está estropeado se completa con lo que se veía, y ya se puede guardar", () => {
    const roto = { piel: "oscura", corte: 3, tipo: "", colorPelo: null, cara: ["pecas", 4], colorRopa: ["gris"] };
    const arreglado = aspectoCon(roto, "mujer", { piel: "clara" }), sinLista = aspectoCon({ ...ANA, cara: "pecas" }, "mujer", { cara: ["barba"] });
    return { arreglado: linea(arreglado), sinLista: linea(sinLista), antes: formaDeAspecto(roto), ahora: formaDeAspecto(arreglado) && formaDeAspecto(sinLista) };
  }, { arreglado: "clara media-melena rizado negro [pecas] sudadera verde", sinLista: "oscura trenzas afro azul [barba] tirantes morado", antes: false, ahora: true }),
];

// ---------- La operación ----------
const D = CLAVE_DATOS;
const DOC = { version: 2, perfil: { nombre: "Ana", sexo: "mujer" }, perfilOnboardingDone: true };
function guardar(aspecto) {
  const r = aplicarOperacion(registroDeLaApp(), congelar({ id: "a1", op: "editarApariencia", args: { cambios: { aspecto } }, creada: T0 }), { [D]: congelar(DOC) }, T0);
  return r.estados ? r.estados[D] : r.apartar;
}
const casosDeLaOperacion = [
  caso("Se guarda con su sello lo que tiene su forma, también con palabras y campos que esta copia no conoce", () => {
    const { apariencia, _sellos } = guardar(DEL_FUTURO);
    return { apariencia: canon(apariencia), sellos: canon(_sellos) };
  }, { apariencia: canon({ aspecto: DEL_FUTURO }), sellos: canon({ "apariencia.aspecto": [T0, "a1"] }) }),
  caso("Uno a medias o sin su forma no se guarda, falle el campo que falle: la operación se aparta", () => {
    const sinUno = Object.keys(OPCIONES).map((campo) => ({ ...ANA, [campo]: undefined })), malPuesto = Object.keys(OPCIONES).map((campo) => ({ ...ANA, [campo]: 3 }));
    const malos = [...sinUno, ...malPuesto, { ...ANA, piel: "" }, { ...ANA, piel: ["clara"] }, { ...ANA, cara: "pecas" }, { ...ANA, cara: ["pecas", ""] }, { ...ANA, cara: ["pecas", 1] }, "trenzas", [ANA], 5];
    return { cuantos: malos.length, guardados: malos.filter((malo) => guardar(malo) !== "lanza").length };
  }, { cuantos: 22, guardados: 0 }),
  caso("La pantalla manda uno entero, sobre lo que hay en ese momento; y lo que ya estaba puesto, nada", () => ({
    deAntes: canon(opAspecto({ perfil: { avatar: "mujer" } }, { corte: "corto" })), elegido: canon(opAspecto({ perfil: { avatar: "mujer" }, apariencia: { aspecto: ANA } }, { corte: "corto" })),
    sinPerfil: linea(opAspecto({ perfil: null }, { corte: "corto" }).args.cambios.aspecto), sinDatos: linea(opAspecto(null, { corte: "corto" }).args.cambios.aspecto),
    igual: opAspecto({ apariencia: { aspecto: ANA } }, { corte: "trenzas" }),
  }), {
    deAntes: canon({ nombre: "editarApariencia", args: { cambios: { aspecto: { piel: "clara", corte: "corto", tipo: "liso", colorPelo: "negro", cara: [], ropa: "camiseta", colorRopa: "verde" } } } }),
    elegido: canon({ nombre: "editarApariencia", args: { cambios: { aspecto: { ...ANA, corte: "corto" } } } }),
    sinPerfil: "morena corto rizado negro [gafas] sudadera verde", sinDatos: "morena corto rizado negro [gafas] sudadera verde", igual: null,
  }),
  caso("Al estrenar el perfil se guarda el de serie, si es el que se ve porque no hay otro", () => ({
    nada: canon(opAspectoDeSerie({ perfil: { sexo: "mujer" } })), quitado: linea(opAspectoDeSerie({ perfil: {}, apariencia: { aspecto: null } }).args.cambios.aspecto), raro: linea(opAspectoDeSerie({ perfil: { avatar: "robot" } }).args.cambios.aspecto),
    elegido: opAspectoDeSerie({ perfil: {}, apariencia: { aspecto: ANA } }), igualAlDeSerie: opAspectoDeSerie({ perfil: {}, apariencia: { aspecto: { ...DE_SERIE } } }), deAntes: opAspectoDeSerie({ perfil: { avatar: "mujer" } }),
  }), {
    nada: canon({ nombre: "editarApariencia", args: { cambios: { aspecto: { piel: "morena", corte: "media-melena", tipo: "rizado", colorPelo: "negro", cara: ["gafas"], ropa: "sudadera", colorRopa: "verde" } } } }),
    quitado: "morena media-melena rizado negro [gafas] sudadera verde", raro: "morena media-melena rizado negro [gafas] sudadera verde", elegido: null, igualAlDeSerie: null, deAntes: null,
  }),
  caso("Al descargar los datos sale tal cual", () => json(construirExportacion({ ahora: T0, datos: guardar(DEL_FUTURO) }).datos.apariencia), json({ aspecto: DEL_FUTURO })),
];

// ---------- Con dos aparatos ----------
const cambiarEn = (p, cambios) => hacer(p, opAspecto(valor(p), cambios));
const loDe = (doc) => linea(aparienciaDe(doc).aspecto);
const casosConDosAparatos = [
  // B lo cambia sin conexión un segundo después que A, y sale más tarde: se queda entero el de B, que partía del de los dos. No es la mezcla.
  caso("Los dos lo cambian a la vez: se queda entero el del que lo hizo más tarde, y el fondo que puso el otro, también", async () => {
    const { mundo, nube, B, a, b } = await dosAparatos({ ...DOC, apariencia: { aspecto: ANA } });
    B.desconectar();
    hacer(a, opApariencia(valor(a), { fondo: { cual: "menta", dibujos: true } }));
    cambiarEn(a, { corte: "cresta", colorPelo: "rosa" });
    await mundo.avanzar(1000);
    cambiarEn(b, { ropa: "chaqueta" });
    const enB = loDe(valor(b));
    B.conectar();
    await mundo.avanzar(10000);
    return { enB, nube: loDe(nube.doc(D)), a: loDe(valor(a)), b: loDe(valor(b)), fondo: aparienciaDe(valor(b)).fondo.cual, colas: estadosCola(a) + estadosCola(b) };
  }, Object.fromEntries([...["enB", "nube", "a", "b"].map((donde) => [donde, "oscura trenzas afro azul [pecas] chaqueta morado"]), ["fondo", "menta"], ["colas", ""]])),
  caso("Probando varios sin conexión, espera solo el último, y al volver se escribe una vez", async () => {
    const { mundo, nube, A, a, escritas } = await dosAparatos({ ...DOC, perfil: { ...DOC.perfil, avatar: "mujer" } });
    A.desconectar();
    for (const cambios of [{ corte: "cresta" }, { colorPelo: "azul" }, { cara: ["gafas"] }, { corte: "mono" }]) {
      cambiarEn(a, cambios);
      await mundo.avanzar(100);
    }
    const enCola = estadosCola(a);
    A.conectar();
    await mundo.avanzar(10000);
    return { enCola, escritas: escritas(), nube: loDe(nube.doc(D)), elDeAntes: nube.doc(D).perfil.avatar };
  }, { enCola: "editarApariencia:pendiente", escritas: 1, nube: "clara mono liso azul [gafas] camiseta verde", elDeAntes: "mujer" }),
  // Lo que hace la app de antes en cuanto escribe algo: pone en `perfil.avatar` el que le parece por el sexo. Por eso se guarda el de serie al estrenar el perfil.
  caso("Aunque una copia vieja de la app ponga después un `perfil.avatar`, se sigue viendo el de serie que se guardó", () => {
    const op = opAspectoDeSerie(DOC), { aspecto } = op.args.cambios;
    return { conEl: linea(aspectoPuesto(aspecto, "mujer")), sinEl: linea(aspectoPuesto(undefined, "mujer")) };
  }, { conEl: "morena media-melena rizado negro [gafas] sudadera verde", sinEl: "clara coleta liso negro [] camiseta verde" }),
];

// ---------- Cuándo se estrena el perfil ----------
// `perfil`: el que hay antes. Devuelve cuántas veces se ha pedido guardar el muñeco, y detrás de qué.
async function alHacer(perfil, resultado, que) {
  const hecho = [];
  const datos = { actual: () => ({ ...DOC, perfil }), hacer: (nombre) => { hecho.push(nombre); return resultado; }, apuntarDecisiones: () => {} };
  let devuelto = null;
  function Usa() {
    const acciones = usePerfil(datos, { alCrear: () => hecho.push("muñeco") });
    React.useEffect(() => { devuelto = que(acciones); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return null;
  }
  await pintar(React.createElement(Usa));
  return `${hecho.join(" ")} | ${devuelto}`;
}
const NUEVO = { nombre: "Ana", sexo: "mujer" };
const casosDelEstreno = [
  caso("El muñeco se guarda detrás del perfil que se estrena, y solo si el perfil se ha guardado", async () => ({
    alta: await alHacer(null, "aplicada", (p) => p.guardarPerfilInicial(NUEVO)), otroAparato: await alHacer(null, "descartada", (p) => p.guardarPerfilInicial(NUEVO)),
    altaSaltada: await alHacer(null, "aplicada", (p) => p.savePerfil(NUEVO, null)), sinPoder: await alHacer(null, "bloqueado", (p) => p.savePerfil(NUEVO, null)),
    yaHabia: await alHacer({ nombre: "A" }, "aplicada", (p) => p.savePerfil(NUEVO, { nombre: "A" })), sinCambios: await alHacer(NUEVO, "aplicada", (p) => p.savePerfil(NUEVO, NUEVO)),
    saltar: await alHacer(null, "aplicada", (p) => p.skipPerfil()),
  }), {
    alta: "guardarPerfilInicial muñeco | aplicada", otroAparato: "guardarPerfilInicial | descartada", altaSaltada: "editarPerfil muñeco | aplicada", sinPoder: "editarPerfil | bloqueado",
    yaHabia: "editarPerfil | aplicada", sinCambios: " | hecha", saltar: "saltarPerfil | aplicada",
  }),
];

// ---------- La pantalla ----------
const CUANTAS = { piel: "6", corte: "8", tipo: "4", colorPelo: "8", cara: "8", ropa: "4 6" };
// La pantalla pintada con ese aspecto. `probar(tocar, caja, mandado)`: tocar un botón por su nombre, y lo último que ha mandado guardar.
function enLaPantalla(Pantalla, aspecto, idioma, probar) {
  const mandado = [];
  const pantalla = () => React.createElement(Pantalla, { destino: "avatar", ctx: { idioma, apariencia: { aspecto, cambiarAspecto: (cambios) => mandado.push(cambios) } } });
  return pintar(pantalla(), async (repintar, caja) => {
    const nombreDe = (boton) => boton.getAttribute("aria-label") || boton.textContent;
    const tocar = async (nombre) => {
      [...caja.querySelectorAll("button")].find((b) => nombreDe(b) === nombre).click();
      await repintar(pantalla());
    };
    const grupos = () => [...caja.querySelectorAll('[role="group"]')].map((grupo) => [...grupo.querySelectorAll("button")]);
    return probar({ tocar, caja, mandado, grupos, nombreDe });
  });
}
const casosDeLaPantalla = ({ Pantalla }) => [
  ...IDIOMAS_DISPONIBLES.map(({ key: idioma }) => caso(`Cada apartado con sus opciones, cada una con su nombre, distinto, y solo la puesta marcada (${idioma})`, () =>
    enLaPantalla(Pantalla, ANA, idioma, async ({ tocar, grupos, nombreDe }) => {
      const cuantas = {}, nombres = [], puestas = [];
      for (const apartado of Object.keys(CUANTAS)) {
        await tocar(tSinCortes(idioma, "avatar.apartado." + apartado));
        const [, ...opciones] = grupos();
        cuantas[apartado] = opciones.map((botones) => botones.length).join(" ");
        nombres.push(...opciones.flat().map(nombreDe));
        // La marca es un dibujo dentro del botón: las tarjetas llevan además el muñeco.
        const marcadas = opciones.flat().filter((b) => b.querySelector('span[aria-hidden="true"] svg'));
        const apretadas = opciones.flat().filter((b) => b.getAttribute("aria-pressed") === "true");
        puestas.push(...(json(marcadas.map(nombreDe)) === json(apretadas.map(nombreDe)) ? apretadas.map(nombreDe) : ["no casan en " + apartado]));
      }
      const esperadas = Object.keys(OPCIONES).flatMap((campo) => [ANA[campo]].flat().map((opcion) => tSinCortes(idioma, `avatar.${campo}.${opcion}`)));
      return { cuantas: json(cuantas), repetidos: nombres.length - new Set(nombres).size, sinTraducir: nombres.filter((n) => !n || n.includes("avatar.")).length, cortes: nombres.filter((n) => n.includes("\u00AD")).length, puestas: puestas.join(", ") === esperadas.join(", ") };
    }), { cuantas: json(CUANTAS), repetidos: 0, sinTraducir: 0, cortes: 0, puestas: true })),
  caso("Tocar una opción manda solo eso; en la cara, todo lo que se queda puesto", () => enLaPantalla(Pantalla, { ...ANA, cara: ["pecas", "gafas"] }, "es", async ({ tocar, mandado }) => {
    for (const nombre of ["Cresta", "Piel", "Piel muy oscura", "Color", "Pelo rosa", "Cara", "Barba", "Gafas", "Ropa", "Chaqueta", "Ropa mostaza"]) await tocar(nombre);
    return json(mandado);
  }), json([{ corte: "cresta" }, { piel: "muy-oscura" }, { colorPelo: "rosa" }, { cara: ["pecas", "gafas", "barba"] }, { cara: ["pecas"] }, { ropa: "chaqueta" }, { colorRopa: "mostaza" }])),
  caso("«Al azar» manda uno entero, y dice cómo ha quedado", () => enLaPantalla(Pantalla, ANA, "es", async ({ tocar, caja, mandado }) => {
    const dice = () => caja.querySelector('[role="status"]').textContent;
    const antes = dice();
    await tocar("Al azar");
    const despues = dice();
    await tocar("Cresta");
    return { antes, despues, luego: dice(), entero: formaDeAspecto(mandado[0]) && Object.keys(mandado[0]).join(" ") === Object.keys(OPCIONES).join(" ") };
  }), { antes: "", despues: "Piel oscura, Trenzas, Afro, Pelo azul, Pecas, Tirantes, Ropa morada", luego: "", entero: true }),
  caso("Con el rapado no sale el apartado del tipo, ni se dice; y si se estaba en él, se ven los cortes", async () => {
    const apartados = (aspecto) => enLaPantalla(Pantalla, aspecto, "es", ({ grupos, nombreDe, caja }) => `${grupos()[0].map(nombreDe).join(" ")} | ${caja.querySelector('[role="img"]').getAttribute("aria-label")}`);
    return { rapado: await apartados({ ...ANA, corte: "rapado" }), conPelo: await apartados(ANA) };
  }, {
    rapado: "Piel Corte Color Cara Ropa | Tu avatar: Piel oscura, Rapado, Pelo azul, Pecas, Tirantes, Ropa morada",
    conPelo: "Piel Corte Tipo Color Cara Ropa | Tu avatar: Piel oscura, Trenzas, Afro, Pelo azul, Pecas, Tirantes, Ropa morada",
  }),
  // Arriba, con el pelo de entonces (`#3a3d38`, solo suyo); en las ocho tarjetas, con los dibujos de ahora.
  caso("Quien sigue con el de antes lo ve arriba con su dibujo, y en las opciones, como quedaría", () => enLaPantalla(Pantalla, desdeElAntiguo("mujer"), "es", ({ caja, mandado }) => {
    const deEntonces = (donde) => caja.querySelectorAll(`${donde} [data-cuerpo] path[fill="#3a3d38"]`).length > 0;
    return { arriba: deEntonces('[role="img"]'), opciones: deEntonces('[role="group"]'), dibujos: caja.querySelectorAll('[role="group"] [data-cuerpo]').length, guardado: mandado.length };
  }), { arriba: true, opciones: false, dibujos: 8, guardado: 0 }),
];

export const gruposElegirAvatar = (mod) => [{ grupo: "Elegir el muñeco", casos: [...casosDeLoQueSeGuarda, ...casosDeLaOperacion, ...casosConDosAparatos, ...casosDelEstreno, ...casosDeLaPantalla(mod)] }];
