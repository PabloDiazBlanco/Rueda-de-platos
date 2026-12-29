// Casos del muñeco: qué opciones hay y cuál toca pintar (logica/avatar.js), y que cada una se dibuja y se distingue de las demás (ui/avatar/). Los importa
// validacion/tests.js. No forma parte de la app. Los valores esperados, a mano. Que una cuenta de antes conserva el suyo, en ci/pruebas-app/avatar.spec.mjs.
import React from "react";
import { OPCIONES, DE_SERIE, alAzar, aspectoPuesto, desdeElAntiguo, esElDeAntes, normalizar, tieneTipo } from "avatar";
import { congelar } from "sincro-sellos";
import { DE_ANTES, PECAS, PELO, PIEL, ROPA, tonoDePelo } from "../ui/avatar/tema.js";
import { caso, pintar } from "./navegacion-pruebas.js";
import { json } from "./sincro-pruebas.js";

// Un aspecto en una línea, para compararlo entero.
const linea = (a) => `${a.piel} ${a.corte} ${a.tipo} ${a.colorPelo} [${a.cara.join(" ")}] ${a.ropa} ${a.colorRopa}`;
const SERIE = "morena media-melena rizado negro [gafas] sudadera verde";
const ANA = { piel: "oscura", corte: "trenzas", tipo: "afro", colorPelo: "azul", cara: ["pecas"], ropa: "tirantes", colorRopa: "morado" };

// ---------- Las opciones ----------
const casosDeLasOpciones = [
  // Escritas otra vez a propósito: hay cuentas con estas palabras guardadas, y cambiar o quitar una les cambiaría el muñeco.
  caso("Las palabras que se guardan son siempre las mismas", () => Object.fromEntries(Object.entries(OPCIONES).map(([campo, cuales]) => [campo, cuales.join(" ")])), {
    piel: "muy-clara clara media morena oscura muy-oscura", corte: "rapado corto media-melena melena coleta mono trenzas cresta", tipo: "liso ondulado rizado afro",
    colorPelo: "negro castano-oscuro castano rubio pelirrojo gris rosa azul", cara: "sombra raya labios colorete pecas barba bigote gafas",
    ropa: "camiseta sudadera tirantes chaqueta", colorRopa: "verde mostaza azul rojo morado gris",
  }),
  caso("Sin nada guardado, o con algo que no es un muñeco, el de serie", () => [undefined, null, "coleta", 7, [], ["piel"], {}, { corte: 3 }].map((x) => linea(normalizar(x))).filter((x) => x !== SERIE).join(", "), ""),
  caso("Lo que se conoce se respeta; lo que no, cada cosa por separado, cae a lo de serie", () => ({
    entero: linea(normalizar(ANA)), aMedias: linea(normalizar({ piel: "clara", ropa: "camiseta" })),
    raro: linea(normalizar({ ...ANA, piel: "verde", tipo: "toString", colorRopa: 2 })),
  }), {
    entero: "oscura trenzas afro azul [pecas] tirantes morado", aMedias: "clara media-melena rizado negro [gafas] camiseta verde",
    raro: "morena trenzas rizado azul [pecas] tirantes verde",
  }),
  caso("En la cara, nada también es una elección; lo que no se conoce se salta y lo repetido cuenta una vez", () => {
    const cara = (x) => normalizar({ ...ANA, cara: x }).cara.join(" ");
    return { nada: cara([]), rara: cara(["gafas", "pendiente", "pecas", "gafas"]), soloRara: cara(["pendiente"]), noEsLista: cara("pecas"), sinCara: cara(undefined) };
  }, { nada: "", rara: "pecas gafas", soloRara: "", noEsLista: "gafas", sinCara: "gafas" }),
  caso("Lo guardado no se toca, ni aunque lleve cosas de una versión más nueva de la app", () => {
    const guardado = congelar({ ...ANA, corte: "rastas", cara: ["pendiente", "pecas"], sombrero: "paja" });
    const pintado = normalizar(guardado);
    return { pintado: json(pintado), guardado: json(guardado), otro: pintado !== guardado };
  }, {
    pintado: json({ ...ANA, corte: "media-melena" }), guardado: json({ ...ANA, corte: "rastas", cara: ["pendiente", "pecas"], sombrero: "paja" }), otro: true,
  }),
  caso("El tipo de pelo se nota con todos los cortes menos rapado", () => OPCIONES.corte.filter((corte) => !tieneTipo(corte)).join(" "), "rapado"),
];

// ---------- El de cada persona ----------
const casosDeQuienEs = [
  caso("Los dos de antes se deducen de lo que se eligió en el alta: la coleta y el pelo corto, y lo demás igual", () => ({
    mujer: linea(desdeElAntiguo("mujer")), hombre: linea(desdeElAntiguo("hombre")), otros: [undefined, null, "", "Mujer", "toString"].map(desdeElAntiguo).filter((x) => x !== null).length,
  }), { mujer: "clara coleta liso negro [] camiseta verde", hombre: "clara corto liso negro [] camiseta verde", otros: 0 }),
  caso("Manda el elegido; sin él, el de antes; y sin ninguno de los dos, el de serie", () => ({
    elegido: linea(aspectoPuesto(ANA, "mujer")), aMedias: linea(aspectoPuesto({ piel: "clara" }, "mujer")),
    deAntes: linea(aspectoPuesto(undefined, "mujer")), quitado: linea(aspectoPuesto(null, "hombre")), estropeado: linea(aspectoPuesto(["x"], "hombre")), unTexto: linea(aspectoPuesto("trenzas", "mujer")),
    ninguno: aspectoPuesto(undefined, undefined) === DE_SERIE, raro: aspectoPuesto(undefined, "robot") === DE_SERIE,
  }), {
    elegido: "oscura trenzas afro azul [pecas] tirantes morado", aMedias: "clara media-melena rizado negro [gafas] sudadera verde",
    deAntes: "clara coleta liso negro [] camiseta verde", quitado: "clara corto liso negro [] camiseta verde", estropeado: "clara corto liso negro [] camiseta verde",
    unTexto: "clara coleta liso negro [] camiseta verde", ninguno: true, raro: true,
  }),
  // Si se notara por lo que lleva dentro, quien eligiera esa misma combinación en la pantalla nueva vería el dibujo de antes.
  caso("El de antes se reconoce por ser él, no por parecerse: con cualquier cambio, o elegido igual, ya no lo es", () => ({
    losDos: ["mujer", "hombre"].map((x) => esElDeAntes(aspectoPuesto(undefined, x))).join(" "), siempreElMismo: new Set([1, 2, 3].map(() => desdeElAntiguo("mujer"))).size === 1,
    copiado: esElDeAntes({ ...desdeElAntiguo("mujer") }), elegidoIgual: esElDeAntes(aspectoPuesto({ ...desdeElAntiguo("hombre") }, "hombre")), deSerie: esElDeAntes(DE_SERIE), nada: esElDeAntes(null),
  }), { losDos: "true true", siempreElMismo: true, copiado: false, elegidoIgual: false, deSerie: false, nada: false }),
  // Los comparte toda la app: cambiar uno por error se lo cambiaría a todas las pantallas.
  caso("El de serie y los de antes no se pueden cambiar, tampoco lo de la cara", () =>
    [DE_SERIE, desdeElAntiguo("mujer"), desdeElAntiguo("hombre")].every((a) => Object.isFrozen(a) && Object.isFrozen(a.cara)), true),
];

// ---------- Al azar ----------
// Un sorteo que da siempre los mismos números, en orden, y cuenta cuántos se han pedido.
function sorteoCon(numeros) {
  let i = 0;
  const sorteo = () => numeros[i++ % numeros.length];
  sorteo.pedidos = () => i;
  return sorteo;
}
const casosDelAzar = [
  // Piel 0,99 × 6 = 5,94: la 5. Corte 0: el 0. Tipo 0,5 × 4: el 2. Color 0,25 × 8: el 2. En la cara salen los que están por debajo de 0,22: el primero, el
  // cuarto (0,21; el tercero, con 0,22 justo, no) y el séptimo. Ropa 0,75 × 4: la 3. Color 0,34 × 6 = 2,04: el 2.
  caso("Con un sorteo fijo sale siempre el mismo, y cada cosa tiene el suyo", () => {
    const sorteo = sorteoCon([0.99, 0, 0.5, 0.25, 0.1, 0.5, 0.22, 0.21, 0.9, 0.9, 0, 0.9, 0.75, 0.34]);
    return { sale: linea(alAzar(sorteo)), sorteos: sorteo.pedidos() };
  }, { sale: "muy-oscura rapado rizado castano [sombra colorete bigote] chaqueta azul", sorteos: 14 }),
  caso("En los extremos también sale uno entero: el primero de cada lista, con todo en la cara, y el último, sin nada", () => ({
    primero: linea(alAzar(() => 0)), ultimo: linea(alAzar(() => 0.999999)),
  }), {
    primero: "muy-clara rapado liso negro [sombra raya labios colorete pecas barba bigote gafas] camiseta verde", ultimo: "muy-oscura cresta afro azul [] chaqueta gris",
  }),
];

// ---------- Los dibujos ----------
const LISO = { piel: "clara", corte: "corto", tipo: "liso", colorPelo: "rosa", cara: [], ropa: "camiseta", colorRopa: "azul" };
const CONTEXTO = {
  idioma: "es", entrar: () => {}, data: { perfil: { sexo: "mujer", idioma: "es" } },
  cuerpo: { periodo: { doc: null, permiso: { activo: false }, completarRetirada: async () => {} } },
};
// Lo que se pinta de cada aspecto. Se mira en la portada de Ajustes, que enseña la cabeza de cada uno pero lleva dentro el muñeco entero.
const pintados = (Pantalla, aspectos, mirar) => {
  const pantalla = (aspecto) => React.createElement(Pantalla, { destino: "ajustes", ctx: { ...CONTEXTO, apariencia: { aspecto } } });
  return pintar(pantalla(aspectos[0]), async (repintar, caja) => {
    const vistos = [];
    for (const aspecto of aspectos) {
      await repintar(pantalla(aspecto));
      vistos.push(mirar(caja.querySelector("[data-cuerpo]").closest("svg"), aspecto));
    }
    return vistos;
  });
};
const dibujo = (svg) => svg.innerHTML;
const distintos = async (Pantalla, aspectos) => new Set(await pintados(Pantalla, aspectos, dibujo)).size;

const PEINADOS = OPCIONES.corte.flatMap((corte) => OPCIONES.tipo.map((tipo) => ({ ...LISO, corte, tipo })));
// ¿Hay pelo en ese punto? `cual`: «delante» o «detras». Se pregunta al navegador, que rellena el trazo como al pintarlo.
const lienzo = document.createElement("canvas").getContext("2d");
function peloEn(svg, cual, puntos) {
  const trazos = [...svg.querySelectorAll(`[data-cuerpo] > path[fill="${PELO[LISO.colorPelo]}"]`)].map((p) => p.getAttribute("d"));
  const d = cual === "delante" ? trazos[trazos.length - 1] : trazos.length > 1 ? trazos[0] : "";
  const trazo = new Path2D(d);
  return puntos.filter(([x, y]) => lienzo.isPointInPath(trazo, x, y)).length;
}
const nombre = ({ corte, tipo }) => `${corte} ${tipo}`;

// Lo que se distinguen dos colores a la vista (la distancia en CIELAB): por debajo de 10 cuesta verlos separados.
function enLab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883]
    .map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const distancia = (a, b) => Math.hypot(...enLab(a).map((v, i) => v - enLab(b)[i]));

const casosDeLosDibujos = ({ Pantalla }) => [
  caso("Cada color de las listas tiene el suyo, y no sobra ninguno", () => ({
    piel: Object.keys(PIEL).join(" ") === OPCIONES.piel.join(" "), pelo: Object.keys(PELO).join(" ") === OPCIONES.colorPelo.join(" "),
    ropa: Object.keys(ROPA).join(" ") === OPCIONES.colorRopa.join(" "), pecas: Object.keys(PECAS).join(" ") === OPCIONES.piel.join(" "),
  }), { piel: true, pelo: true, ropa: true, pecas: true }),
  // Siete cortes por cuatro tipos, y rapado, que es igual con los cuatro.
  caso("Los 32 peinados se dibujan, sin nada a medias, y son 29 distintos", async () => {
    const todos = await pintados(Pantalla, PEINADOS, dibujo);
    return { cuantos: todos.length, distintos: new Set(todos).size, aMedias: todos.filter((x) => /NaN|undefined|null|Infinity/.test(x)).length };
  }, { cuantos: 32, distintos: 29, aMedias: 0 }),
  // La cabeza va de -38,6 a -21,4; los ojos están en -29,2 y la boca, en -25.
  caso("Todos los peinados tapan lo alto de la cabeza y ninguno, los ojos ni la boca", async () => {
    const vistos = await pintados(Pantalla, PEINADOS, (svg, a) => ({ cual: nombre(a), arriba: peloEn(svg, "delante", [[0, -38]]), cara: peloEn(svg, "delante", [[-3.1, -29.2], [3.1, -29.2], [0, -25]]) }));
    return { sinPelo: vistos.filter((v) => !v.arriba).map((v) => v.cual).join(", "), tapada: vistos.filter((v) => v.cara).map((v) => v.cual).join(", ") };
  }, { sinPelo: "", tapada: "" }),
  // A 10 del centro, a los lados del cuello (-23) y del pecho (-16): el borde de la melena lisa, que es la más estrecha, va de 9,9 a 10,7. La coleta, que
  // solo cae por la derecha, un poco más afuera.
  caso("Lo que cae por detrás cae hasta donde toca y por donde toca, con los cuatro tipos", async () => {
    const lados = (x, y) => [[-x, y], [x, y]];
    const cuanto = async (corte, puntos) => (await pintados(Pantalla, PEINADOS.filter((a) => a.corte === corte), (svg) => peloEn(svg, "detras", puntos))).join(" ");
    return {
      corto: await cuanto("corto", lados(10, -23)), media: await cuanto("media-melena", lados(10, -23)), mediaAbajo: await cuanto("media-melena", lados(10, -16)),
      melena: await cuanto("melena", [...lados(10, -23), ...lados(10, -16)]), trenzas: await cuanto("trenzas", [...lados(10, -23), ...lados(10, -16)]),
      coleta: await cuanto("coleta", [[12.8, -24.5]]), coletaOtroLado: await cuanto("coleta", [[-12.8, -24.5]]),
    };
  }, { corto: "0 0 0 0", media: "2 2 2 2", mediaAbajo: "0 0 0 0", melena: "4 4 4 4", trenzas: "4 4 4 4", coleta: "1 1 1 1", coletaOtroLado: "0 0 0 0" }),
  caso("Cada cosa de la cara, cada prenda y cada color cambian el dibujo", async () => {
    const con = (campo, valores) => distintos(Pantalla, valores.map((valor) => ({ ...LISO, [campo]: valor })));
    return {
      cara: await con("cara", [[], ...OPCIONES.cara.map((cosa) => [cosa]), OPCIONES.cara]), ropa: await con("ropa", OPCIONES.ropa),
      piel: await con("piel", OPCIONES.piel), colorPelo: await con("colorPelo", OPCIONES.colorPelo), colorRopa: await con("colorRopa", OPCIONES.colorRopa),
    };
  }, { cara: 10, ropa: 4, piel: 6, colorPelo: 8, colorRopa: 6 }),
  caso("En las 48 parejas de piel y pelo, el pelo se distingue de la cara; y las pecas, en las seis pieles", () => {
    const parejas = OPCIONES.piel.flatMap((piel) => OPCIONES.colorPelo.map((pelo) => [`${piel} ${pelo}`, distancia(PIEL[piel], tonoDePelo(pelo, piel))]));
    return { parejas: parejas.length, juntos: parejas.filter(([, d]) => d < 12).map(([cual]) => cual).join(", "), pecas: OPCIONES.piel.filter((piel) => distancia(PIEL[piel], PECAS[piel]) < 12).join(" ") };
  }, { parejas: 48, juntos: "", pecas: "" }),
  // Lo mueve ui/entreno/gimnasio.jsx, que busca estas marcas. Fuera de `data-cuerpo`, una pieza se quedaría quieta mientras lo demás anda.
  caso("El gimnasio lo puede hacer andar: la sombra, dos piernas y el cuerpo, con todo lo demás dentro", async () => {
    const vistos = await pintados(Pantalla, [...PEINADOS, DE_SERIE, desdeElAntiguo("mujer"), desdeElAntiguo("hombre")], (svg) =>
      [...svg.children].map((el) => (el.hasAttribute("data-cuerpo") ? "cuerpo" : el.dataset.pierna || el.tagName)).join(" "));
    return { cuantos: vistos.length, piezas: [...new Set(vistos)].join(", ") };
  }, { cuantos: 35, piezas: "ellipse a b cuerpo" }),
  caso("Los de antes salen con su dibujo y sus colores de entonces; en cuanto cambian algo, con los de ahora", async () => {
    const [mujer, hombre, cambiado] = await pintados(Pantalla, [desdeElAntiguo("mujer"), desdeElAntiguo("hombre"), { ...desdeElAntiguo("mujer") }], (svg) => ({
      deEntonces: svg.querySelectorAll(`[fill="${DE_ANTES.piel}"]`).length, deAhora: svg.querySelectorAll(`[fill="${PIEL.clara}"]`).length,
      pelo: svg.querySelectorAll(`[data-cuerpo] [fill="${DE_ANTES.pelo}"]`).length, goma: svg.querySelectorAll(`[fill="${DE_ANTES.goma}"]`).length,
    }));
    return { mujer: json(mujer), hombre: json(hombre), cambiado: json(cambiado) };
  }, {
    // La cabeza y las dos manos; el pelo, con la coleta o sin ella. En el de ahora, además, los dos brazos.
    mujer: json({ deEntonces: 3, deAhora: 0, pelo: 2, goma: 1 }), hombre: json({ deEntonces: 3, deAhora: 0, pelo: 1, goma: 0 }), cambiado: json({ deEntonces: 0, deAhora: 5, pelo: 0, goma: 1 }),
  }),
];

export const gruposAvatar = (mod) => [{ grupo: "El muñeco", casos: [...casosDeLasOpciones, ...casosDeQuienEs, ...casosDelAzar, ...casosDeLosDibujos(mod)] }];
