// Casos de los ocho fondos del inicio (ui/inicio/fondos.js): sus claves, qué se ve con lo guardado, que los nombres se lean encima, y lo que cambia con
// el fondo en los iconos (la raya de los oscuros y el borde del punto rojo). Los importa validacion/tests.js. No forma parte de la app. Los valores
// esperados, a mano. Lo que se guarda, en apariencia-pruebas.js.
import React from "react";
import { tieneTraduccion, IDIOMAS_DISPONIBLES } from "i18n";
import { FONDOS, FONDO_DE_SERIE, FUERZA_DEL_PUNTO, fondoCon, fondoPuesto, pintura } from "../ui/inicio/fondos.js";
import { COLOR_ICONO } from "../ui/inicio/tema.js";
import { caso, pintar } from "./navegacion-pruebas.js";
import { json } from "./sincro-pruebas.js";

const MENTA = { cual: "menta", dibujos: true };
const NOCHE = { cual: "noche", dibujos: false };

const CLAVES_DE_FONDO = Object.keys(FONDOS);
const IGUAL_QUE_DE_SERIE = [undefined, null, "menta", 7, [], ["cual"], {}, { cual: "" }, { cual: 3 }, { dibujos: "sí" }, { cual: "galaxia", dibujos: true }, { cual: "toString" }];

// La luminancia y el contraste de WCAG 2, y un color con transparencia puesto encima de otro. Los colores, de 0 a 255.
const aRGB = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const encima = (de, color, alfa) => de.map((c, i) => c * (1 - alfa) + color[i] * alfa);
const luminancia = (rgb) => [0.2126, 0.7152, 0.0722].reduce((suma, peso, i) => {
  const c = rgb[i] / 255;
  return suma + peso * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
}, 0);
const contraste = (a, b) => {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
};
const TINTA = "#2b2b26"; // --ink, el de los nombres en los claros
// Todo lo que puede caer detrás de una letra: cada color liso del fondo, con cualquier combinación de los que lo cubren a medias y de los dibujitos.
function detrasDeLasLetras({ capas, trazo, fuerza }) {
  const lisos = [...capas.matchAll(/#[0-9a-f]{6}(?![0-9a-f])/g)].map(([hex]) => aRGB(hex));
  const aMedias = [...capas.matchAll(/#[0-9a-f]{8}/g)].map(([hex]) => [aRGB(hex), parseInt(hex.slice(7), 16) / 255]);
  return [...aMedias, [aRGB(trazo), fuerza]].reduce((todos, [color, alfa]) => [...todos, ...todos.map((de) => encima(de, color, alfa))], lisos);
}
// `fuerza`: la de la letra; la de los puntos de las páginas, que llevan su mismo color, es menor.
const peorContraste = (cual, fuerza = 1) => {
  const letra = aRGB(FONDOS[cual].oscuro ? "#ffffff" : TINTA);
  return Math.min(...detrasDeLasLetras(FONDOS[cual]).map((de) => contraste(encima(de, letra, fuerza), de)));
};

// Los puntos no están en esa cuenta porque son motas: todo lo que pasa de aquí, en px desde el centro, taparía el trazo de una letra. `lleno` es hasta
// dónde van con toda su fuerza, y `borrado`, dónde dejan de verse.
const TOPE_DE_UN_PUNTO = { lleno: 1, borrado: 2 };
const puntosDe = (cual) => [...FONDOS[cual].puntos.matchAll(/radial-gradient\(#[0-9a-f]{8} ([\d.]+)px, transparent ([\d.]+)px\)/g)].map(([, lleno, borrado]) => ({ lleno: +lleno, borrado: +borrado }));

// La raya de los iconos en los oscuros. Lo que mide, en px; y su color puesto encima del del icono, contra todo lo que puede haber detrás.
const grosorDeLaRaya = (cual) => +/^inset 0 0 0 ([\d.]+)px /.exec(pintura({ cual, dibujos: true }).borde)[1];
function peorRaya(cual) {
  const [, fuerza] = /rgba\(255,255,255,([\d.]+)\)$/.exec(pintura({ cual, dibujos: true }).borde);
  const rayas = Object.values(COLOR_ICONO).map((color) => encima(aRGB(color), [255, 255, 255], +fuerza));
  return Math.min(...rayas.flatMap((raya) => detrasDeLasLetras(FONDOS[cual]).map((de) => contraste(raya, de))));
}

// El inicio pintado de verdad con una carpeta y un icono suelto, los dos con su punto rojo: el color del borde de cada punto, y cuántos cuadrados llevan
// una raya por dentro.
const enElInicio = (Pantalla, cual) => pintar(React.createElement(Pantalla, {
  destino: "inicio",
  ctx: {
    idioma: "es", data: { perfil: { sexo: "mujer" } }, premium: { sabido: true, active: true }, irAlIcono: () => {}, avisos: { despensa: true }, apariencia: { fondo: { cual, dibujos: true } },
    ordenar: { activo: false, inicio: { ventanas: [{ ventana: 0, claves: ["nutricion", "que-tengo"] }], barra: [] }, deIcono: () => null, vista: { current: null } },
  },
}), (_, caja) => ({
  bordes: [...caja.querySelectorAll('[data-marca="aviso"]')].map((punto) => punto.style.borderColor).join(" y "),
  rayas: [...caja.querySelectorAll("button span")].filter((pieza) => pieza.style.boxShadow.includes("inset")).length,
}));

const casosDeLosFondos = ({ Pantalla }) => [
  // Van en la cuenta: cambiar una dejaría a quien la eligió con el de serie.
  caso("Los ocho, con claves que no cambian nunca, y con su nombre en los cinco idiomas", () => ({
    claves: CLAVES_DE_FONDO.join(" "), deSerie: json(FONDO_DE_SERIE),
    sinNombre: IDIOMAS_DISPONIBLES.flatMap(({ key }) => CLAVES_DE_FONDO.filter((cual) => !tieneTraduccion(key, "ajustes.fondo." + cual)).map((cual) => `${key}:${cual}`)).join(" "),
  }), { claves: "crema menta azulejo mantel tarde cielo gimnasio noche", deSerie: json({ cual: "crema", dibujos: true }), sinNombre: "" }),
  caso("Lo guardado que falta, que no tiene sentido o que esta copia no conoce se ve como lo de serie", () => ({
    malos: IGUAL_QUE_DE_SERIE.filter((x) => json(fondoPuesto(x)) !== json(FONDO_DE_SERIE)).length, bueno: json(fondoPuesto(NOCHE)), sinDibujos: json(fondoPuesto({ cual: "galaxia", dibujos: false })),
  }), { malos: 0, bueno: json(NOCHE), sinDibujos: json({ cual: "crema", dibujos: false }) }),
  caso("Al tocar algo se guarda entero, sin perder lo que no se ha tocado; y si ya se ve así, no se guarda", () => ({
    primero: json(fondoCon(undefined, { cual: "menta" })), dibujos: json(fondoCon(MENTA, { dibujos: false })), yaEsta: fondoCon(MENTA, { cual: "menta" }), deSerie: fondoCon(null, { cual: "crema" }),
    vuelta: json(fondoCon(MENTA, { cual: "crema" })), roto: json(fondoCon("abc", { dibujos: false })),
    // Los dibujitos, con un fondo de una versión más nueva: el fondo sigue siendo el suyo.
    masNuevo: json(fondoCon({ cual: "galaxia", dibujos: true, brillo: 2 }, { dibujos: false })),
  }), {
    primero: json(MENTA), dibujos: json({ cual: "menta", dibujos: false }), yaEsta: null, deSerie: null, vuelta: json({ cual: "crema", dibujos: true }),
    roto: json({ cual: "crema", dibujos: false }), masNuevo: json({ brillo: 2, cual: "galaxia", dibujos: false }),
  }),
  // Blanco sobre negro, 21; y el gris #767676 sobre blanco es el ejemplo de siempre: 4,54.
  caso("Los nombres de los iconos se leen en los ocho, también encima de un dibujito: 4,5 a 1 o más", () => ({
    cuenta: contraste([0, 0, 0], [255, 255, 255]).toFixed(2), gris: contraste(aRGB("#767676"), aRGB("#ffffff")).toFixed(2),
    noSeLeen: CLAVES_DE_FONDO.filter((cual) => !(peorContraste(cual) >= 4.5)).join(" "),
  }), { cuenta: "21.00", gris: "4.54", noSeLeen: "" }),
  // Blanco al 50 % sobre negro es (127,5, 127,5, 127,5), y son 5,28.
  caso("Los puntos de las páginas que no se están viendo se distinguen en los ocho, también encima de un dibujito: 3 a 1 o más", () => ({
    cuenta: contraste(encima([0, 0, 0], [255, 255, 255], 0.5), [0, 0, 0]).toFixed(2), noSeVen: CLAVES_DE_FONDO.filter((cual) => !(peorContraste(cual, FUERZA_DEL_PUNTO) >= 3)).join(" "),
  }), { cuenta: "5.28", noSeVen: "" }),
  caso("La letra es blanca solo en los dos oscuros; los dibujitos, una imagen más que se pone o se quita", () => {
    const [con, sin] = [true, false].map((dibujos) => CLAVES_DE_FONDO.map((cual) => pintura({ cual, dibujos })));
    return {
      blanca: CLAVES_DE_FONDO.filter((_, i) => con[i].letra === "#fff" && con[i].sombra !== "none").join(" "), oscura: con.filter((p) => p.letra === "var(--ink)" && p.sombra === "none").length,
      conDibujos: con.filter((p, i) => p.background.endsWith(", " + sin[i].background) && p.background.startsWith('url("data:image/svg+xml,')).length,
      sinDibujos: sin.filter((p) => !p.background.includes("url(")).length,
    };
  }, { blanca: "gimnasio noche", oscura: 6, conDibujos: 8, sinDibujos: 8 }),
  // Una imagen mal escrita no da ningún error: simplemente no sale. 8 columnas y 15 filas, con las del borde repetidas al otro lado.
  caso("La imagen de los dibujitos está bien escrita: 120 puestos, y cada uno es uno de los doce", () => {
    const [, codificada] = /^url\("data:image\/svg\+xml,([^"]*)"\)/.exec(pintura(FONDO_DE_SERIE).background);
    const svg = new DOMParser().parseFromString(decodeURIComponent(codificada), "image/svg+xml");
    const puestos = [...svg.querySelectorAll("use")];
    return {
      error: svg.querySelectorAll("parsererror").length, puestos: puestos.length, sinDibujo: puestos.filter((u) => !svg.getElementById(u.getAttribute("href").slice(1))).length,
      distintos: new Set(puestos.map((u) => u.getAttribute("href"))).size, valido: CSS.supports("background", pintura(FONDO_DE_SERIE).background),
    };
  }, { error: 0, puestos: 120, sinDibujo: 0, distintos: 12, valido: true }),
  // `hay` los cuenta aparte: uno escrito de otra manera no lo encontraría `puntosDe`, y se quedaría sin medir.
  caso("Los puntos de Gimnasio y las estrellas de Noche son motas: llenas hasta 1 px del centro, y a los 2 ya no se ven", () => {
    const conPuntos = CLAVES_DE_FONDO.filter((cual) => FONDOS[cual].puntos);
    return {
      cuales: conPuntos.join(" "), medidos: conPuntos.map((cual) => puntosDe(cual).length).join(" "), hay: conPuntos.map((cual) => FONDOS[cual].puntos.split("gradient(").length - 1).join(" "),
      grandes: conPuntos.filter((cual) => puntosDe(cual).some(({ lleno, borrado }) => lleno > TOPE_DE_UN_PUNTO.lleno || borrado >= TOPE_DE_UN_PUNTO.borrado)).join(" "),
      porOtroLado: CLAVES_DE_FONDO.filter((cual) => FONDOS[cual].capas.includes("radial-gradient")).join(" "),
    };
  }, { cuales: "gimnasio noche", medidos: "2 2", hay: "2 2", grandes: "", porOtroLado: "" }),
  // El de las pesas (#36424b) sobre Gimnasio (#3a3d38): 1,07 a 1 sin raya. Con blanco al 50 % encima queda en (154,5, 160,5, 165), y son 4,20.
  // Eso, si mide un píxel entero: una más fina la pinta el navegador a medias, y se ve menos de lo que dice su color.
  // La carpeta, que es de papel claro, no la necesita: en el inicio de la prueba la lleva solo el icono suelto.
  caso("En los dos oscuros, una raya separa los iconos del fondo: 3 a 1 o más con todos sus colores, también sobre un dibujito. En los claros no hay", async () => ({
    sinRaya: contraste(aRGB(COLOR_ICONO.pesas), aRGB("#3a3d38")).toFixed(2), conRaya: contraste([154.5, 160.5, 165], aRGB("#3a3d38")).toFixed(2),
    llevan: (await Promise.all(CLAVES_DE_FONDO.map(async (cual) => `${cual}:${(await enElInicio(Pantalla, cual)).rayas}`))).filter((x) => !x.endsWith(":0")).join(" "),
    pocoClara: ["gimnasio", "noche"].filter((cual) => !(peorRaya(cual) >= 3)).join(" "), muyFina: ["gimnasio", "noche"].filter((cual) => !(grosorDeLaRaya(cual) >= 1)).join(" "),
  }), { sinRaya: "1.07", conRaya: "4.20", llevan: "gimnasio:1 noche:1", pocoClara: "", muyFina: "" }),
  // Crema (#f1ede0) y Noche (#1e3448), a mano; los demás, el suyo (`detras`), que tiene que estar entre lo más claro y lo más oscuro de lo que se pinta.
  caso("El borde del punto rojo es del color de lo que tiene detrás, en un icono suelto y en una carpeta", async () => {
    const bordes = {};
    for (const cual of CLAVES_DE_FONDO) bordes[cual] = (await enElInicio(Pantalla, cual)).bordes;
    const suyo = (cual) => `rgb(${aRGB(FONDOS[cual].detras).join(", ")})`;
    const noSeParece = (cual) => {
      const tonos = detrasDeLasLetras({ ...FONDOS[cual], fuerza: 0 }).map(luminancia);
      const el = luminancia(aRGB(FONDOS[cual].detras));
      return el < Math.min(...tonos) - 1e-9 || el > Math.max(...tonos) + 1e-9;
    };
    return {
      crema: bordes.crema, noche: bordes.noche, otroColor: CLAVES_DE_FONDO.filter((cual) => bordes[cual] !== `${suyo(cual)} y ${suyo(cual)}`).join(" "),
      noSeParece: CLAVES_DE_FONDO.filter(noSeParece).join(" "),
    };
  }, { crema: "rgb(241, 237, 224) y rgb(241, 237, 224)", noche: "rgb(30, 52, 72) y rgb(30, 52, 72)", otroColor: "", noSeParece: "" }),
  caso("Los ocho son CSS que el navegador entiende", () => CLAVES_DE_FONDO.filter((cual) => !CSS.supports("background", pintura({ cual, dibujos: true }).background)).join(" "), ""),
];

export const gruposFondos = (mod) => [{ grupo: "El inicio a tu gusto: los fondos", casos: casosDeLosFondos(mod) }];
