// Casos de las páginas del inicio: cuántas filas de iconos caben y cómo se reparten (logica/inicio-disposicion.js). Qué iconos hay y en qué orden, en
// apariencia-pruebas.js. Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano. Lo que pide una pantalla de verdad
// (medir, pasar de página, girar el móvil), en ci/pruebas-app/ventanas.spec.mjs y pasar-pagina.spec.mjs.
import { disposicion, enPaginas, filasQueCaben, iconosPorPagina, paginaDe } from "inicio-disposicion";
import { catalogoDelInicio, DE_SERIE } from "../ui/marco/navegacion.js";
import { caso } from "./navegacion-pruebas.js";
import { json } from "./sincro-pruebas.js";

// Cada ventana, sus iconos seguidos: `ventanas("abc", "de")` son dos, la 0 y la 1. Y lo que sale, «0:abc 0:d 1:e»: de qué ventana es cada página y qué lleva.
const ventanas = (...cada) => cada.map((iconos, ventana) => ({ ventana, claves: [...iconos] }));
const enLinea = (paginas) => paginas.map(({ ventana, claves }) => `${ventana}:${claves.join("")}`).join(" ");
const reparto = (porPagina, ...cada) => enLinea(enPaginas(ventanas(...cada), porPagina));

const LETRAS = "abcdefghijklmnopqrstuvwxy"; // 25

const casosDeLasPaginas = [
  // Filas de 95 con 17 de hueco: cuatro piden 4 × 95 + 3 × 17 = 431, y una, 95.
  caso("Cuántas filas caben: enteras, con un hueco entre cada dos y ninguno después de la última", () => {
    const caben = (alto) => filasQueCaben({ alto, fila: 95, hueco: 17 });
    return { justas: caben(431), porUnPelo: caben(430.5), deSobra: caben(542), cinco: caben(543), una: caben(95), ninguna: caben(94.9), sinSitio: caben(0), menosQueNada: caben(-60) };
  }, { justas: 4, porUnPelo: 3, deSobra: 4, cinco: 5, una: 1, ninguna: 0, sinSitio: 0, menosQueNada: 0 }),
  caso("Cuatro por fila. Si no cabe ninguna se pinta una, o a esos iconos no se llegaría", () =>
    [0, 1, 2, 5].map(iconosPorPagina).join(" "), "4 4 8 20"),
  caso("Lo que no cabe pasa a otra página: ocho justos son una, y nueve, dos", () => ({
    justo: reparto(8, "abcdefgh"), unoDeMas: reparto(8, "abcdefghi"), sobra: reparto(8, "abc"), unaFila: reparto(4, "abcdefghi"),
  }), { justo: "0:abcdefgh", unoDeMas: "0:abcdefgh 0:i", sobra: "0:abc", unaFila: "0:abcd 0:efgh 0:i" }),
  caso("Cada ventana empieza página, aunque la de antes acabe con sitio; y una vacía es una página vacía", () => ({
    dos: reparto(4, "abcde", "fg"), vacia: reparto(4, "ab", "", "c"), sola: reparto(4, ""), ninguna: enPaginas([], 4).length,
  }), { dos: "0:abcd 0:e 1:fg", vacia: "0:ab 1: 2:c", sola: "0:", ninguna: 0 }),
  // Con cualquier pantalla, de una fila a siete.
  caso("Repartir y volver a juntar no pierde ningún icono, no repite ninguno y no cambia el orden ni la ventana de nadie", () => {
    const guardadas = ventanas(LETRAS, "1234", "", "56789");
    const juntas = (paginas) => guardadas.map(({ ventana }) => paginas.filter((p) => p.ventana === ventana).flatMap((p) => p.claves).join("")).join("/");
    const cada = [1, 2, 3, 4, 5, 6, 7].map((filas) => enPaginas(guardadas, iconosPorPagina(filas)));
    return {
      distintas: cada.filter((paginas) => juntas(paginas) !== `${LETRAS}/1234//56789`).length,
      grandes: cada.filter((paginas, i) => paginas.some((p) => p.claves.length > 4 * (i + 1))).length,
      cuantas: cada.map((paginas) => paginas.length).join(" "),
    };
  }, { distintas: 0, grandes: 0, cuantas: "11 7 6 5 5 5 4" }),
  // De los nueve guardados, siete a la vista: con cuatro por página, dos páginas y ningún hueco en medio.
  caso("Con Período escondido, o con un icono que esta copia no conoce, en medio: ni hueco ni página de más, y al verse vuelve a su sitio", () => {
    const orden = { ventanas: [["nutricion", "periodo", "fitdraft", "del-futuro", "cuerpo", "informes", "a-menu-hoy", "a-empezar-entreno", "premium"]], barra: DE_SERIE.barra };
    const con = (sexo) => enPaginas(disposicion(orden, catalogoDelInicio({ sexo })).ventanas, 4).map(({ claves }) => claves.join(" ")).join(" / ");
    return { sinVerlo: con("hombre"), viendolo: con("mujer") };
  }, {
    sinVerlo: "nutricion fitdraft cuerpo informes / a-menu-hoy a-empezar-entreno premium",
    viendolo: "nutricion periodo fitdraft cuerpo / informes a-menu-hoy a-empezar-entreno premium",
  }),
  caso("Una cuenta nueva: sus ocho iconos, en una sola página desde que caben dos filas", () => {
    const { ventanas: deSerie } = disposicion(undefined, catalogoDelInicio({ sexo: "mujer" }));
    return { con: [2, 3, 5].map((filas) => json(enPaginas(deSerie, iconosPorPagina(filas)).map((p) => p.claves.length))).join(" "), una: enPaginas(deSerie, iconosPorPagina(1)).length };
  }, { con: "[8] [8] [8]", una: 2 }),
];

const casosDeRecordarla = [
  caso("Se vuelve a la página de su icono, esté donde esté: al girar cambia de número, y al girar otra vez es la misma de antes", () => {
    const recuerdo = { ventana: 0, icono: "i" }; // la segunda, con ocho por página
    const en = (porPagina) => paginaDe(enPaginas(ventanas(LETRAS), porPagina), recuerdo);
    return { como: en(8), tumbado: en(4), alto: en(20), otraVez: en(8) };
  }, { como: 1, tumbado: 2, alto: 0, otraVez: 1 }),
  caso("Si su icono ya no está, la primera página de su ventana; si tampoco está su ventana, la primera de todas", () => {
    const paginas = enPaginas([{ ventana: 0, claves: [..."abcde"] }, { ventana: 2, claves: [..."fghij"] }], 4); // 0:abcd 0:e 2:fghi 2:j
    return {
      nada: paginaDe(paginas, null), icono: paginaDe(paginas, { ventana: 2, icono: "j" }), deOtraVentana: paginaDe(paginas, { ventana: 2, icono: "e" }),
      deLaPrimera: paginaDe(paginas, { ventana: 2, icono: "a" }),
      sinIcono: paginaDe(paginas, { ventana: 2, icono: "z" }), eraVacia: paginaDe(paginas, { ventana: 2, icono: null }), sinVentana: paginaDe(paginas, { ventana: 1, icono: "z" }),
    };
  }, { nada: 0, icono: 3, deOtraVentana: 1, deLaPrimera: 0, sinIcono: 2, eraVacia: 2, sinVentana: 0 }),
];

export const gruposVentanas = () => [
  { grupo: "Las páginas del inicio: qué cabe en cada una", casos: casosDeLasPaginas },
  { grupo: "Las páginas del inicio: volver a la que se estaba mirando", casos: casosDeRecordarla },
];
