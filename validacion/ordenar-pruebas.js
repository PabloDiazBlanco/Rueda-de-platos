// Casos de ordenar el inicio: qué se guarda al mover, poner o quitar un icono (logica/inicio-disposicion.js). Qué se pinta con lo guardado, en
// apariencia-pruebas.js, y cómo se reparte en páginas, en ventanas-pruebas.js. Los importa validacion/tests.js. No forma parte de la app. Los valores
// esperados, a mano. Lo que pide un navegador (tocar, arrastrar, el teclado), en ci/pruebas-app/ordenar.spec.mjs.
import { aparienciaDe, opApariencia, opInicioDeSerie, opOrdenar } from "apariencia-operaciones";
import { CLAVE_DATOS } from "datos-operaciones";
import {
  accesosSinPoner, antesDeAlFinal, antesDeOcupar, destinoEn, disposicion, enPaginas, intercambiar, llevarAVentana, mover, ordenEntero, ponerAcceso, quitarAcceso,
  sinVentanasVacias, soltar,
} from "inicio-disposicion";
import { catalogoDelInicio, DE_SERIE } from "../ui/marco/navegacion.js";
import { congelar } from "sincro-sellos";
import { TRES_DE_SERIE, dosAparatos, hacer, valor } from "./apariencia-pruebas.js";
import { caso } from "./navegacion-pruebas.js";
import { canon, estadosCola, json } from "./sincro-pruebas.js";

// Un catálogo de una letra por icono: «C» es una carpeta; «a», «b» y «c», iconos; «p», uno que hoy no se ve (Período); «x», «y» y «z», accesos directos, y
// solo «x» viene de serie; «1», «2» y «3», los de la barra; «d» está dentro de la carpeta. «?», «!» y «=» no las conoce esta copia.
const ICONOS = { C: { carpeta: true }, a: {}, b: {}, c: {}, d: {}, p: {}, x: { acceso: true }, y: { acceso: true }, z: { acceso: true }, 1: {}, 2: {}, 3: {} };
const CATALOGO = { iconos: ICONOS, inicio: [..."Cabcpx"], barra: [..."123"], seVe: (clave) => clave !== "p" };

// Un orden, escrito «ventana/ventana|barra»; `undefined`, nada guardado.
const leer = (texto) => (texto === undefined ? undefined : congelar({ ventanas: texto.split("|")[0].split("/").map((v) => [...v]), barra: [...texto.split("|")[1]] }));
const escribir = ({ ventanas, barra }) => `${ventanas.map((claves) => claves.join("")).join("/")}|${barra.join("")}`;
// Lo que sale de un movimiento: el orden que se guarda, por qué no se puede, o «igual» si no hay nada que guardar.
const sale = ({ orden, motivo }) => (orden ? escribir(sinVentanasVacias(orden)) : motivo || "igual");

const aVentana = (texto, icono, ventana, antesDe) => sale(mover(leer(texto), CATALOGO, icono, { ventana, antesDe }));
const aLaBarra = (texto, icono, antesDe) => sale(mover(leer(texto), CATALOGO, icono, { barra: true, antesDe }));
const cambian = (texto, uno, otro) => sale(intercambiar(leer(texto), CATALOGO, uno, otro));
const poner = (texto, acceso, destino) => sale(ponerAcceso(leer(texto), CATALOGO, acceso, destino));
const quitar = (texto, acceso) => sale(quitarAcceso(leer(texto), CATALOGO, acceso));

const casosDeMover = [
  caso("Delante del que se diga, o al final de su ventana", () => ({
    delante: aVentana("Cabc|123", "c", 0, "a"), alFinal: aVentana("Cabc|123", "a", 0), alPrincipio: aVentana("Cabc|123", "b", 0, "C"),
  }), { delante: "Ccab|123", alFinal: "Cbca|123", alPrincipio: "bCac|123" }),
  caso("Donde ya estaba, no hay nada que guardar", () =>
    [aVentana("Cabc|123", "b", 0, "c"), aVentana("Cabc|123", "b", 0, "b"), aVentana("Cabc|123", "c", 0), aLaBarra("Cabc|123", "3"), aVentana(undefined, "a", 0, "b"), aVentana("Cab//c|123", "c", 2)].join(" "),
  "igual igual igual igual igual igual"),
  caso("Lo que no se ve se queda en su sitio: Período, y lo que esta copia no conoce", () => ({
    detras: aVentana("Cp?abc|1!23", "c", 0, "a"), elPrimero: aVentana("Cp?abc|1!23", "C", 0), delante: aVentana("Cp?abc|1!23", "a", 0, "C"), aLaBarra: aLaBarra("C?abc|1!p23", "a", "2"),
    dentro: aVentana("Cdabc|123", "c", 0, "a"),
  }), { detras: "Cp?cab|1!23", elPrimero: "p?abcC|1!23", delante: "aCp?bc|1!23", aLaBarra: "C?bc|1!pa23", dentro: "Cdcab|123" }),
  caso("Sin nada guardado se parte de lo de serie, con lo que no se ve en su sitio", () => ({ sin: aVentana(undefined, "c", 0, "C"), conDesconocidos: aVentana("?/!|=", "c", 0, "C") }),
    { sin: "cCabpx|123", conDesconocidos: "cCabpx?/!|123=" }),
  caso("Un icono nuevo, que aún no está en lo guardado, se guarda donde se ve", () =>
    [aVentana("Cb/a|12", "a", 0, "C"), aVentana("Cb/a|12", "c", 0, "b"), aLaBarra("Cabc|12", "3", "1")].join(" "), "aCb/c|123 Ccb/a|123 Cabc|312"),
  caso("De una ventana a otra. La que se queda vacía se va, pero no si le queda algo que no se ve", () => ({
    delante: aVentana("Ca/bc|123", "a", 1, "c"), alFinal: aVentana("Ca/bc|123", "a", 1), vacia: aVentana("Ca/b/c|123", "b", 0, "a"), noDelTodo: aVentana("Ca/bp/c|123", "b", 0, "a"),
  }), { delante: "C/bac|123", alFinal: "C/bca|123", vacia: "Cba/c|123", noDelTodo: "Cba/p/c|123" }),
  caso("A una ventana que se acaba de añadir, que solo está en la pantalla: nace al guardarlo. Sin nada en medio, aunque fuera la segunda vacía", () => ({
    una: aVentana("Cabc|123", "a", 1), laSegunda: aVentana("Cabc|123", "a", 2), laQueEstabaSola: aVentana("Ca/b/c|123", "a", 3), solaALaUltima: aVentana("Ca/b/c|123", "b", 3),
  }), { una: "Cbc/a|123", laSegunda: "Cbc/a|123", laQueEstabaSola: "C/b/c/a|123", solaALaUltima: "Ca/c/b|123" }),
  caso("Hasta que se guarda, la que se queda vacía conserva su puesto, y las demás su número", () => {
    const { orden } = mover(leer("Ca/b/c|123"), CATALOGO, "b", { ventana: 2 });
    return { orden: escribir(orden), numeros: disposicion(orden, CATALOGO).ventanas.map(({ ventana }) => ventana).join(" ") };
  }, { orden: "Ca//cb|123", numeros: "0 2" }),
  // Otro aparato ha añadido las que faltaban mientras aquí se arrastraba. Las que no se ven no cuentan, que tampoco se cuentan en la pantalla.
  caso("Con cinco ventanas ya no nace otra: va a la última", () => ({
    cinco: aVentana("Cy/a/b/c/x|123", "y", 5), cuatro: aVentana("Cy/a/b/cx|123", "y", 4), laSuyaSeVacia: aVentana("C/y/a/b/cx|123", "y", 5), unaSinVerse: aVentana("Cy/a/b/cx/p|123", "y", 5),
  }), { cinco: "C/a/b/c/xy|123", cuatro: "C/a/b/cx/y|123", laSuyaSeVacia: "C/a/b/cx/y|123", unaSinVerse: "C/a/b/cx/p/y|123" }),
  caso("Si el de delante ya no está donde estaba (lo ha movido otro aparato), va con él; y si ya no está en ninguna, al final de la ventana", () => ({
    enOtra: aVentana("Cab/c|123", "a", 0, "c"), enLaBarra: aVentana("Cb/ac|123", "a", 0, "1"), quitado: aVentana("Cb/ac|123", "a", 0, "y"), deLaBarra: aLaBarra("Cab/c|123", "a", "c"),
    enLaPrimera: aVentana("Cab/c|123", "c", 1, "a"),
  }), { enOtra: "Cb/ac|123", enLaBarra: "Cba/c|123", quitado: "Cba/c|123", deLaBarra: "Cb/c|123a", enLaPrimera: "Ccab|123" }),
  caso("Lo que no está, o no se ve, no se mueve", () =>
    ["x", "p", "?", "d", "toString"].map((clave) => aVentana("Cap?bdc|123", clave, 0, "C")).join(" "), "igual igual igual igual igual"),
  caso("Lo demás que lleve lo guardado, de una versión más nueva, se queda", () =>
    json(mover({ ...leer("Cabc|123"), nombres: { 1: "Trabajo" } }, CATALOGO, "a", { ventana: 1 }).orden.nombres), json({ 1: "Trabajo" })),
];

const casosDeLaBarra = [
  caso("A la barra, si hay hueco: delante de otro o al final. Lo que no se ve no ocupa", () => ({
    delante: aLaBarra("Cabc|123", "a", "2"), alFinal: aLaBarra("Cabc|123", "a"), laQuinta: aLaBarra("Cabc|123xp?", "a"), llena: aLaBarra("Cabc|123xy", "a"), dentroDeLaLlena: aLaBarra("Cabc|123xy", "1", "x"),
  }), { delante: "Cbc|1a23", alFinal: "Cbc|123a", laQuinta: "Cbc|123xp?a", llena: "llena", dentroDeLaLlena: "Cabc|231xy" }),
  caso("Una carpeta no va a la barra, ni con hueco ni en el sitio de otro", () => [aLaBarra("Cabc|123", "C"), aLaBarra("Cabc|123xy", "C"), cambian("Cabc|123", "C", "1"), cambian("Cabc|123", "2", "C")].join(" "),
    "carpeta carpeta carpeta carpeta"),
  caso("De la barra a una ventana, mientras quede alguno que se vea", () => ({
    una: aVentana("Cabc|123", "1", 0, "a"), aOtra: aVentana("Cabc|123", "3", 1), elUltimo: aVentana("Cabc23|1", "1", 0), conUnoSinVerse: aVentana("Cabc23|1p?", "1", 0),
  }), { una: "C1abc|23", aOtra: "Cabc/3|12", elUltimo: "vacia", conUnoSinVerse: "vacia" }),
  // Solo pasa con algo guardado por otra versión: que no deje mover nada más sería peor.
  // Hoy no puede pasar, que las carpetas no van a la barra; pero sin ninguna ventana no habría a dónde volver a llevarlos.
  caso("Con todos los iconos en la barra queda una ventana vacía, la última", () =>
    json(disposicion(leer("//|12"), { iconos: { 1: {}, 2: {} }, inicio: [], barra: ["1", "2"], seVe: () => true })), json({ ventanas: [{ ventana: 2, claves: [] }], barra: ["1", "2"] })),
  caso("Con la barra ya vacía, lo de las ventanas se mueve igual, y se le puede poner uno", () => [aVentana("Cabc123|", "a", 0), aLaBarra("Cabc123|", "a")].join(" "), "Cbc123a| Cbc123|a"),
];

const casosDeIntercambiar = [
  caso("Cada uno al sitio del otro, en la misma ventana, en otra o en la barra, aunque esté llena o tenga uno solo", () => ({
    misma: cambian("Cap?b/c|123", "a", "b"), otra: cambian("Cap?b/c|123", "a", "c"), carpeta: cambian("Cap?b/c|123", "C", "c"), barra: cambian("Cap?b/c|123", "1", "a"),
    llena: cambian("Cabc|123xy", "a", "x"), uno: cambian("Cabc23|1", "a", "1"), enLaBarra: cambian("Cabc|123", "1", "3"),
  }), {
    misma: "Cbp?a/c|123", otra: "Ccp?b/a|123", carpeta: "cap?b/C|123", barra: "C1p?b/c|a23", llena: "Cxbc|123ay", uno: "C1bc23|a", enLaBarra: "Cabc|321",
  }),
  caso("Consigo mismo, o con uno que no está o no se ve, nada", () => ["a", "x", "p", "?"].map((otro) => `${cambian("Cap?bc|123", "a", otro)} ${cambian("Cap?bc|123", otro, "a")}`).join(" "),
    "igual igual igual igual igual igual igual igual"),
];

const casosDeLosAccesos = [
  caso("Se pone donde se diga, una sola vez, y solo si es un acceso directo", () => ({
    alFinal: poner("Cabc|123", "x", { ventana: 0 }), delante: poner("Cap?bc|123", "y", { ventana: 0, antesDe: "b" }), enOtra: poner("Cabc|123", "z", { ventana: 1 }), barra: poner("Cabc|123", "x", { barra: true }),
    llena: poner("Cabc|123xy", "z", { barra: true }), yaEsta: poner("Cabcx|123", "x", { ventana: 0, antesDe: "a" }), enLaBarra: poner("Cabc|123x", "x", { ventana: 0 }),
    noLoSon: ["a", "d", "?", "toString"].map((clave) => poner("Cabc|123", clave, { ventana: 0 })).join(" "),
  }), {
    alFinal: "Cabcx|123", delante: "Cap?ybc|123", enOtra: "Cabc/z|123", barra: "Cabc|123x", llena: "llena", yaEsta: "igual", enLaBarra: "igual", noLoSon: "igual igual igual igual",
  }),
  caso("Se quita de donde esté, y nada más: ni un icono, ni una carpeta, ni el último de la barra", () => ({
    ventana: quitar("Cap?xbc|123", "x"), suVentana: quitar("Cabc/x|123", "x"), barra: quitar("Cabc|12x3", "x"), deSerie: quitar(undefined, "x"), elUltimo: quitar("Cabc123|x", "x"),
    noEsta: quitar("Cabc|123", "x"), noLoSon: ["a", "C", "1", "p", "?"].map((clave) => quitar("Cap?bc|123", clave)).join(" "),
  }), { ventana: "Cap?bc|123", suVentana: "Cabc|123", barra: "Cabc|123", deSerie: "Cabcp|123", elUltimo: "vacia", noEsta: "igual", noLoSon: "igual igual igual igual igual" }),
  caso("El que se quita no vuelve solo, y es el que se ofrece para poner", () => {
    const { orden } = quitarAcceso(undefined, CATALOGO, "x");
    return { pintado: json(disposicion(orden, CATALOGO).ventanas), sin: accesosSinPoner(orden, CATALOGO).join(""), deSerie: accesosSinPoner(undefined, CATALOGO).join(""), enLaBarra: accesosSinPoner(leer("Czabc|1y"), CATALOGO).join("") };
  }, { pintado: json([{ ventana: 0, claves: ["C", "a", "b", "c"] }]), sin: "xyz", deSerie: "yz", enLaBarra: "x" }),
];

// ---------- A qué sitio de los que se ven ----------
// Un catálogo de iconos normales, sin nada escondido, para ver dónde caen en las páginas.
const LETRAS = "abcdefghijklmnopqrs";
const SUELTAS = { iconos: Object.fromEntries([...LETRAS, "1"].map((letra) => [letra, {}])), inicio: [...LETRAS], barra: ["1"], seVe: () => true };
const repartir = (orden, porPagina) => ({ paginas: enPaginas(disposicion(orden, SUELTAS).ventanas, porPagina), porPagina });
const pintadas = ({ paginas }) => paginas.map(({ ventana, claves }) => `${ventana}:${claves.join("")}`).join(" ");

const casosDelSitio = [
  caso("Para quedarse en el sitio de otro: detrás de él si viene de delante, porque los demás corren un puesto; si no, delante", () => {
    const en = (icono, otro) => String(antesDeOcupar([..."abcde"], icono, otro));
    return { haciaDelante: en("a", "c"), alUltimo: en("a", "e"), alSiguiente: en("a", "b"), haciaAtras: en("d", "b"), deOtraVentana: en("z", "c"), aSuSitio: en("c", "c") };
  }, { haciaDelante: "d", alUltimo: "null", alSiguiente: "c", haciaAtras: "b", deOtraVentana: "c", aSuSitio: "c" }),
  caso("El último de una página: si está llena, en el sitio del último, venga de delante, de detrás o de otra ventana; si no, al final de su ventana", () => {
    const paginas = enPaginas([{ ventana: 0, claves: [..."abcdefghij"] }, { ventana: 1, claves: [..."klmn"] }, { ventana: 2, claves: [] }], 4); // abcd efgh ij / klmn / nada
    const en = (icono, cual) => String(antesDeAlFinal(paginas, cual, icono, 4));
    return {
      deDelante: en("a", 1), deDetras: en("i", 1), deOtraVentana: en("k", 1), deLaBarra: en("1", 1), deEllaMisma: en("e", 1), elUltimoDeElla: en("h", 1),
      conSitio: en("a", 2), llenaYUltima: en("a", 3), dentroDeLaUltima: en("k", 3), vacia: en("a", 4),
    };
  }, { deDelante: "i", deDetras: "h", deOtraVentana: "h", deLaBarra: "h", deEllaMisma: "i", elUltimoDeElla: "h", conSitio: "null", llenaYUltima: "n", dentroDeLaUltima: "null", vacia: "null" }),
  caso("Llevarlo a una página llena empuja el último a la siguiente; si la siguiente es de otra ventana, nace una en medio", () => {
    const orden = leer("abcd/efg/hijklmnopqrs|1");
    const { paginas } = repartir(orden, 4);
    const conUnaVacia = { paginas: [...paginas, { ventana: 3, claves: [] }], porPagina: 4 };
    const llevar = (icono, cual) => pintadas(repartir(llevarAVentana(orden, SUELTAS, icono, conUnaVacia, cual).orden, 4));
    return { naceUna: llevar("e", 0), conSitio: llevar("a", 1), deLaMisma: llevar("h", 3), laVacia: llevar("a", 5) };
  }, {
    naceUna: "0:abce 0:d 1:fg 2:hijk 2:lmno 2:pqrs", conSitio: "0:bcd 1:efga 2:hijk 2:lmno 2:pqrs", deLaMisma: "0:abcd 1:efg 2:ijkl 2:mnoh 2:pqrs", laVacia: "0:bcd 1:efg 2:hijk 2:lmno 2:pqrs 3:a",
  }),
  caso("Al arrastrar, a donde iría si se soltara encima de otro, en el hueco de la barra o después del último", () => {
    const paginas = enPaginas([{ ventana: 0, claves: [..."abcdef"] }, { ventana: 1, claves: [..."ghi"] }], 4); // abcd ef / ghi
    const vista = { paginas, porPagina: 4, barra: [..."123"] };
    const en = (icono, sitio) => json(destinoEn(sitio, icono, vista));
    return {
      misma: en("a", { pagina: 0, icono: "c" }), pasaDePagina: en("a", { pagina: 1, icono: "e" }), otraVentana: en("a", { pagina: 2, icono: "h" }), alFinal: en("a", { pagina: 2 }), llena: en("g", { pagina: 0 }),
      barra: en("a", { barra: true, icono: "2" }), dentroDeLaBarra: en("1", { barra: true, icono: "2" }), hueco: en("a", { barra: true }), deLaBarra: en("1", { pagina: 1, icono: "f" }),
    };
  }, {
    misma: json({ ventana: 0, antesDe: "d" }), pasaDePagina: json({ ventana: 0, antesDe: "f" }), otraVentana: json({ ventana: 1, antesDe: "h" }), alFinal: json({ ventana: 1, antesDe: null }), llena: json({ ventana: 0, antesDe: "d" }),
    barra: json({ barra: true, antesDe: "2", por: "2" }), dentroDeLaBarra: json({ barra: true, antesDe: "3", por: "2" }), hueco: json({ barra: true }), deLaBarra: json({ ventana: 0, antesDe: "f" }),
  }),
  caso("Y al soltarlo en la barra: con hueco se mete delante; llena, se cambia por el que hay debajo; una carpeta, nunca", () => {
    const en = (texto, icono) => sale(soltar(leer(texto), CATALOGO, icono, { barra: true, antesDe: "2", por: "2" }));
    return { hueco: en("Cabc|123", "a"), llena: en("Cabc|123xy", "a"), carpeta: en("Cabc|123xy", "C"), sinNadie: sale(soltar(leer("Cabc|123xy"), CATALOGO, "a", { barra: true })) };
  }, { hueco: "Cbc|1a23", llena: "C2bc|1a3xy", carpeta: "carpeta", sinNadie: "llena" }),
  // Cada icono a cada página, con pantallas de una fila y de dos.
  caso("Vaya de donde vaya a donde vaya, queda el último de la página que se ha tocado, y los demás, en el mismo orden", () => {
    const orden = leer("abcdefghij/klmn/opqrs|1");
    const mal = [];
    for (const porPagina of [4, 8]) {
      const reparto = repartir(orden, porPagina);
      for (const icono of LETRAS) for (let cual = 0; cual < reparto.paginas.length; cual++) {
        const { orden: queda } = llevarAVentana(orden, SUELTAS, icono, reparto, cual);
        const { ventana } = reparto.paginas[cual];
        const enSuVentana = (r) => r.paginas.filter((pagina) => pagina.ventana === ventana).map(({ claves }) => claves);
        const puesto = cual - reparto.paginas.findIndex((pagina) => pagina.ventana === ventana);
        const despues = repartir(queda || orden, porPagina);
        const sinEl = (r) => r.paginas.flatMap(({ claves }) => claves).filter((clave) => clave !== icono).join("");
        const suya = enSuVentana(despues)[puesto];
        if (suya[suya.length - 1] !== icono || sinEl(despues) !== sinEl(reparto)) mal.push(`${icono}→${cual} (${porPagina})`);
      }
    }
    return mal.join(" ");
  }, ""),
];

// ---------- Nada se pierde ----------
const RAROS = [undefined, null, "x", [], {}, { ventanas: "x" }, { ventanas: [null, "C", ["a", 7, {}, "", "a"]], barra: "1" }, leer("//|"), leer("?/!|="), leer("Cab/?/p|1Cxyz23"), leer("p?C/a//cpb|3p1"), leer("dC/x|")];
const plano = ({ ventanas, barra }) => [...ventanas.flat(), ...barra];

const casosDeNoPerderNada = [
  caso("Lo que no puede ser una clave no se queda en lo guardado", () => json(ordenEntero({ ventanas: [["C", 7, "", null, "a"], "b"], barra: ["1", {}] }, CATALOGO)),
    json({ ventanas: [["C", "a", "b", "c"], []], barra: ["1", "2", "3"] })),
  caso("Lo guardado, entero, se pinta igual que antes de ordenar, y leerlo otra vez no lo cambia", () =>
    RAROS.filter((orden) => {
      const entero = ordenEntero(orden, CATALOGO);
      return json(disposicion(entero, CATALOGO)) !== json(disposicion(orden, CATALOGO)) || json(ordenEntero(entero, CATALOGO)) !== json(entero);
    }).length, 0),
  // Cada icono delante de cada uno, en las ventanas y en la barra, y cambiado por cada uno: con todas las formas raras de arriba.
  caso("Muévase lo que se mueva, no se pierde ni se repite ninguna clave, y las demás siguen en el mismo orden", () => {
    const mal = [];
    for (const orden of RAROS) {
      const antes = plano(ordenEntero(orden, CATALOGO));
      for (const uno of antes) for (const otro of antes) {
        const queda = [mover(orden, CATALOGO, uno, { ventana: 0, antesDe: otro }), mover(orden, CATALOGO, uno, { barra: true, antesDe: otro })].filter((r) => r.orden).map((r) => plano(r.orden));
        const { orden: cambiado } = intercambiar(orden, CATALOGO, uno, otro);
        if (queda.some((claves) => json(claves.filter((c) => c !== uno)) !== json(antes.filter((c) => c !== uno)) || claves.length !== antes.length)) mal.push(`mover ${uno} ${otro}`);
        if (cambiado && json([...plano(cambiado)].sort()) !== json([...antes].sort())) mal.push(`cambiar ${uno} ${otro}`);
      }
    }
    return mal.join(" ");
  }, ""),
  caso("Con los iconos de verdad: quien no ve Período ordena los suyos, y si un día lo ve, sale en su sitio", () => {
    const catalogo = (sexo) => catalogoDelInicio({ sexo });
    const { orden } = mover(undefined, catalogo("hombre"), "premium", { ventana: 0, antesDe: "nutricion" });
    const pintado = (sexo) => disposicion(orden, catalogo(sexo)).ventanas[0].claves.join(" ");
    return { hombre: pintado("hombre"), mujer: pintado("mujer"), barra: orden.barra.join(" ") === DE_SERIE.barra.join(" ") };
  }, {
    hombre: "premium nutricion fitdraft cuerpo informes a-menu-hoy a-empezar-entreno", mujer: "premium nutricion fitdraft cuerpo informes periodo a-menu-hoy a-empezar-entreno", barra: true,
  }),
];

// ---------- Guardado, y con dos aparatos ----------
const DOC = { version: 2, perfil: { nombre: "Ana" } };
const MENTA = { cual: "menta", dibujos: true };
// Mover en un aparato, como lo hace la app (ui/estado/apariencia.js). Devuelve si ha guardado algo.
function ordenarEn(p, movimiento) {
  const { operacion } = opOrdenar(valor(p), CATALOGO, movimiento);
  hacer(p, operacion);
  return !!operacion;
}
const alSitioDe = (icono, antesDe) => (orden, catalogo) => mover(orden, catalogo, icono, { ventana: 0, antesDe });
const aBarra = (icono) => (orden, catalogo) => mover(orden, catalogo, icono, { barra: true });
const elOrden = (doc) => escribir(aparienciaDe(doc).orden);

const casosConDosAparatos = [
  caso("Lo que se guarda: el orden entero, sin las ventanas que se quedan vacías. Si no se puede o no cambia nada, ninguna operación", () => {
    const con = (texto, movimiento) => opOrdenar({ apariencia: { orden: leer(texto), fondo: MENTA } }, CATALOGO, movimiento);
    const movido = con("Ca/b/c|123", (orden, catalogo) => mover(orden, catalogo, "b", { ventana: 2 }));
    return {
      operacion: json(movido.operacion), orden: escribir(movido.orden), carpeta: json(con("Cabc|123", aBarra("C"))), igual: json(con("Cabc|123", alSitioDe("a", "b"))),
      sinDatos: escribir(opOrdenar(null, CATALOGO, aBarra("a")).operacion.args.cambios.orden),
    };
  }, {
    operacion: json({ nombre: "editarApariencia", args: { cambios: { orden: { ventanas: [["C", "a"], ["c", "b"]], barra: ["1", "2", "3"] } } } }), orden: "Ca//cb|123",
    carpeta: json({ motivo: "carpeta", operacion: null }), igual: json({ operacion: null }), sinDatos: "Cbcpx|123a",
  }),
  caso("Dejar cada icono donde estaba y tocar lo que no se puede no escribe nada, y no queda ni el campo", async () => {
    const { mundo, nube, a, b, escritas } = await dosAparatos(DOC);
    const guardan = [alSitioDe("a", "b"), alSitioDe("x"), aBarra("3"), aBarra("C")].map((movimiento) => ordenarEn(a, movimiento));
    await mundo.avanzar(10000);
    return { guardan: guardan.join(" "), escritas: escritas(), colas: estadosCola(a) + estadosCola(b), hay: "apariencia" in nube.doc(CLAVE_DATOS) };
  }, { guardan: "false false false false", escritas: 0, colas: "", hay: false }),
  // A pone «c» delante de todo. B, sin conexión y un poco después, baja «b» a la barra: no ha visto lo de A, y se queda entero lo suyo.
  caso("Cada uno mueve uno sin ver lo del otro: queda entero lo del último, sin perder ni repetir ninguno. Y lo siguiente se hace ya sobre eso", async () => {
    const { mundo, nube, B, a, b } = await dosAparatos(DOC);
    B.desconectar();
    ordenarEn(a, alSitioDe("c", "C"));
    await mundo.avanzar(1000);
    ordenarEn(b, aBarra("b"));
    const enB = elOrden(valor(b));
    B.conectar();
    await mundo.avanzar(10000);
    const losTres = [nube.doc(CLAVE_DATOS), valor(a), valor(b)].map(elOrden).join(" ");
    ordenarEn(a, alSitioDe("c", "C"));
    await mundo.avanzar(10000);
    return { enB, losTres, despues: elOrden(valor(b)) };
  }, { enB: "Cacpx|123b", losTres: "Cacpx|123b Cacpx|123b Cacpx|123b", despues: "cCapx|123b" }),
  // Se decide con lo que se ve («a», delante de «c»), y antes de soltarlo llega lo de B, que ha puesto «c» en otra ventana: va detrás de él.
  caso("Si a mitad de arrastrar llega el orden del otro aparato, el icono se mueve sobre el nuevo", async () => {
    const { mundo, a, b } = await dosAparatos(DOC);
    const alSoltar = alSitioDe("a", "c");
    ordenarEn(b, (orden, catalogo) => mover(orden, catalogo, "c", { ventana: 1 }));
    await mundo.avanzar(10000);
    const llegado = elOrden(valor(a));
    ordenarEn(a, alSoltar);
    await mundo.avanzar(10000);
    return { llegado, despues: elOrden(valor(b)) };
  }, { llegado: "Cabpx/c|123", despues: "Cbpx/ac|123" }),
  caso("Un acceso puesto sin conexión y el fondo cambiado en el otro se quedan los dos; y volver a como estaba gana a mover iconos antes, sin conexión", async () => {
    const { mundo, nube, A, a, b } = await dosAparatos(DOC);
    A.desconectar();
    ordenarEn(a, (orden, catalogo) => ponerAcceso(orden, catalogo, "y", { ventana: 0, antesDe: "a" }));
    hacer(b, opApariencia(valor(b), { fondo: MENTA }));
    await mundo.avanzar(1000);
    A.conectar();
    await mundo.avanzar(10000);
    const { fondo } = aparienciaDe(valor(a));
    const losDos = `${elOrden(nube.doc(CLAVE_DATOS))} ${json(fondo)}`;
    A.desconectar();
    ordenarEn(a, alSitioDe("c", "C"));
    ordenarEn(a, aBarra("b"));
    await mundo.avanzar(1000);
    hacer(b, opInicioDeSerie(valor(b)));
    await mundo.avanzar(1000);
    A.conectar();
    await mundo.avanzar(10000);
    return { losDos, deSerie: [nube.doc(CLAVE_DATOS), valor(a), valor(b)].map((doc) => canon(aparienciaDe(doc))).join(" "), colas: estadosCola(a) + estadosCola(b) };
  }, { losDos: `Cyabcpx|123 ${json(MENTA)}`, deSerie: TRES_DE_SERIE, colas: "" }),
];

export const gruposOrdenar = () => [
  { grupo: "Ordenar el inicio: mover un icono", casos: casosDeMover },
  { grupo: "Ordenar el inicio: la barra", casos: casosDeLaBarra },
  { grupo: "Ordenar el inicio: intercambiar dos", casos: casosDeIntercambiar },
  { grupo: "Ordenar el inicio: los accesos directos", casos: casosDeLosAccesos },
  { grupo: "Ordenar el inicio: a qué sitio de los que se ven", casos: casosDelSitio },
  { grupo: "Ordenar el inicio: no se pierde nada", casos: casosDeNoPerderNada },
  { grupo: "Ordenar el inicio: lo que se guarda, y con dos aparatos", casos: casosConDosAparatos },
];
