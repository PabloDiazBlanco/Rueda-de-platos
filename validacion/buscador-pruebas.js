// Casos del buscador de apps: el gesto y la rueda con los que se abre (logica/gestos.js, ui/comun/deslizar.js), lo más usado (logica/mas-usado.js,
// ui/estado/mas-usado.js) y qué se encuentra (ui/inicio/indice.js). Los importa validacion/tests.js. No forma parte de la app. Los valores esperados, a mano. El
// panel, con el navegador y un deslizamiento de verdad, en ci/pruebas-app/buscador.spec.mjs.
import React from "react";
import { porDondeEmpieza, RECORRIDO, ruedaGastada, SE_HA_MOVIDO, sentidoDelGesto, sumarRueda } from "gestos";
import { clavesDeIdioma, IDIOMAS_DISPONIBLES, t, tieneTraduccion } from "i18n";
import { apuntarUso, masUsados, seCuenta } from "mas-usado";
import { fechaISO } from "peso";
import { AJUSTES } from "../ui/ajustes/indice.js";
import { useDeslizar, useSinImpulso } from "../ui/comun/deslizar.js";
import { apuntarIcono, iconosMasUsados } from "../ui/estado/mas-usado.js";
import { buscarEnLaApp, gruposDeLaApp, iconosDeLaApp, partesDeLaApp } from "../ui/inicio/indice.js";
import { DESTINOS_NAV, ICONOS } from "../ui/marco/navegacion.js";
import { caso, pintar } from "./navegacion-pruebas.js";
import { json } from "./sincro-pruebas.js";

const h = React.createElement;
const lista = (cosas) => cosas.join(" ");
const IDIOMAS = IDIOMAS_DISPONIBLES.map(({ key }) => key);

// ---------- El dedo ----------
const DESDE = { x: 100, y: 500 };
const hacia = (x, y) => sentidoDelGesto(DESDE, { x: DESDE.x + x, y: DESDE.y + y });

// Un dedo sobre un componente que escucha, con los eventos que manda el navegador: `[tipo, x, y, resto]`. Devuelve cuántas veces se ha cumplido.
const Escucha = ({ puede, alDeslizar }) => { useDeslizar("arriba", alDeslizar, puede); return null; };
async function conEventos(eventos, puede = () => true) {
  let veces = 0;
  await pintar(h(Escucha, { puede, alDeslizar: () => { veces++; } }), () => {
    for (const [tipo, x, y, resto] of eventos) {
      document.dispatchEvent(new PointerEvent("pointer" + tipo, { bubbles: true, isPrimary: true, pointerId: 1, pointerType: "touch", clientX: x, clientY: y, ...resto }));
    }
  });
  return veces;
}
const OTRO_DEDO = { isPrimary: false, pointerId: 2 };
const RATON = { pointerType: "mouse" };

// Uno o más dedos dentro de una caja con `useSinImpulso`, que lleva dentro una lista que se desplaza a lo alto y otra que no. `[tipo, dentro de qué, ...dedos]`.
// Devuelve, de cada movimiento, si la página se lo ha quedado. Con un `Event` normal: en un ordenador, Safari no sabe crear un `TouchEvent`.
function Frenada({ puede }) {
  const caja = React.useRef(null);
  useSinImpulso(caja, puede);
  const listaDe = (alto) => h("div", { style: { height: 50, overflowY: "auto" } }, h("p", { style: { height: alto, margin: 0 } }));
  return h("div", { ref: caja }, h("i"), listaDe(200), listaDe(20));
}
const LARGA = "div div:nth-of-type(1) p";
const CORTA = "div div:nth-of-type(2) p";
async function frenando(eventos, puede = () => true) {
  const suyos = [];
  await pintar(h(Frenada, { puede }), (_, caja) => {
    document.body.append(caja); // suelta no mide nada, y la lista larga no se desplazaría
    for (const [tipo, donde, ...dedos] of eventos) {
      const evento = Object.assign(new Event("touch" + tipo, { bubbles: true, cancelable: true }), { touches: dedos.map(([clientX, clientY]) => ({ clientX, clientY })) });
      caja.querySelector(donde).dispatchEvent(evento);
      if (tipo === "move") suyos.push(evento.defaultPrevented ? "sí" : "no");
    }
    caja.remove();
  });
  return lista(suyos);
}

const casosDelGesto = [
  caso("Con 60 px basta y con 59 no, hacia arriba y hacia abajo; quieto, nada", () => ({
    recorrido: RECORRIDO, arriba: hacia(0, -60), casiArriba: hacia(0, -59), abajo: hacia(0, 60), casiAbajo: hacia(0, 59), quieto: hacia(0, 0),
  }), { recorrido: 60, arriba: "arriba", casiArriba: null, abajo: "abajo", casiAbajo: null, quieto: null }),
  // 60 a lo alto admite 30 a lo ancho; 200, 100.
  caso("El doble de alto que de ancho, hacia los dos lados: en diagonal no es ninguno", () => ({
    justo: hacia(30, -60), pasado: hacia(31, -60), otroLado: hacia(-30, -60), otroPasado: hacia(-31, -60), largo: hacia(100, 200), largoPasado: hacia(-101, 200), deLado: hacia(300, -60),
  }), { justo: "arriba", pasado: null, otroLado: "arriba", otroPasado: null, largo: "abajo", largoPasado: null, deLado: null }),
  caso("Se cumple al soltar, una vez, y se mira dónde se suelta", async () => ({
    alMover: await conEventos([["down", 100, 500], ["move", 100, 300]]),
    alSoltar: await conEventos([["down", 100, 500], ["move", 100, 300], ["up", 100, 300]]),
    arrepentido: await conEventos([["down", 100, 500], ["move", 100, 300], ["up", 100, 480]]),
    haciaAbajo: await conEventos([["down", 100, 300], ["up", 100, 500]]),
    dosSeguidos: await conEventos([["down", 100, 500], ["up", 100, 300], ["down", 100, 500], ["up", 100, 300]]),
    soltarSinMas: await conEventos([["up", 100, 300]]),
  }), { alMover: 0, alSoltar: 1, arrepentido: 0, haciaAbajo: 0, dosSeguidos: 2, soltarSinMas: 0 }),
  caso("Un segundo dedo lo anula, y si el móvil se queda con el dedo, no es de nadie; el ratón no desliza, y un lápiz sí", async () => ({
    dosDedos: await conEventos([["down", 100, 500], ["down", 200, 500, OTRO_DEDO], ["up", 200, 500, OTRO_DEDO], ["up", 100, 300]]),
    otroQueSube: await conEventos([["down", 100, 500], ["up", 200, 300, OTRO_DEDO]]),
    cancelado: await conEventos([["down", 100, 500], ["cancel", 100, 400], ["up", 100, 300]]),
    raton: await conEventos([["down", 100, 500, RATON], ["up", 100, 300, RATON]]),
    lapiz: await conEventos([["down", 100, 500, { pointerType: "pen" }], ["up", 100, 300, { pointerType: "pen" }]]),
  }), { dosDedos: 0, otroQueSube: 0, cancelado: 0, raton: 0, lapiz: 1 }),
  caso("Solo si se podía al empezar y se sigue pudiendo al soltar", async () => {
    const contestando = (...respuestas) => conEventos([["down", 100, 500], ["up", 100, 300]], () => respuestas.shift());
    return { siempre: await contestando(true, true), alEmpezarNo: await contestando(false, true), alSoltarNo: await contestando(true, false) };
  }, { siempre: 1, alEmpezarNo: 0, alSoltarNo: 0 }),
  caso("Por dónde empieza un dedo: con menos de 6 px no se sabe; en diagonal justa, a lo alto", () => {
    const de = (x, y) => porDondeEmpieza(DESDE, { x: DESDE.x + x, y: DESDE.y + y });
    return { hacenFalta: SE_HA_MOVIDO, quieto: de(0, 0), temblor: de(5, -5), alto: de(0, -6), bajo: de(5, 6), lado: de(6, 5), otroLado: de(-6, 0), diagonal: de(-20, 20), casi: de(21, 20) };
  }, { hacenFalta: 6, quieto: null, temblor: null, alto: "alto", bajo: "alto", lado: "lado", otroLado: "lado", diagonal: "alto", casi: "lado" }),
  caso("Sin impulso: la página se queda con un dedo que empieza a lo alto, hasta que se levanta; con el de lado, no, aunque se tuerza", async () => ({
    aLoAlto: await frenando([["start", "i", [100, 500]], ["move", "i", [100, 497]], ["move", "i", [100, 490]], ["move", "i", [100, 400]], ["move", "i", [300, 400]]]),
    deLado: await frenando([["start", "i", [100, 500]], ["move", "i", [120, 500]], ["move", "i", [120, 300]]]),
    elSiguiente: await frenando([["start", "i", [100, 500]], ["move", "i", [120, 500]], ["start", "i", [100, 500]], ["move", "i", [100, 480]]]),
    sinPoner: await frenando([["move", "i", [100, 400]]]),
  }), { aLoAlto: "no sí sí sí", deLado: "no no", elSiguiente: "no sí", sinPoner: "no" }),
  caso("Pero no con dos dedos, ni si la página se desplaza, ni dentro de algo que se desplaza a lo alto", async () => {
    const subir = (donde) => [["start", donde, [100, 500]], ["move", donde, [100, 400]]];
    return {
      dosDedos: await frenando([["start", "i", [100, 500], [200, 500]], ["move", "i", [100, 400], [200, 600]]]),
      elSegundoDespues: await frenando([...subir("i"), ["start", "i", [100, 400], [200, 500]], ["move", "i", [100, 300], [200, 600]], ["move", "i", [100, 200]]]),
      elSegundoFuera: await frenando([...subir("i"), ["move", "i", [100, 300], [200, 600]], ["move", "i", [100, 200]]]), // solo se sabe de él al mover
      siSeDesplaza: await frenando(subir("i"), () => false), sinPreguntar: await frenando(subir("i"), null),
      enUnaLista: await frenando(subir(LARGA)), enUnaQueCabe: await frenando(subir(CORTA)),
    };
  }, { dosDedos: "no", elSegundoDespues: "sí no no", elSegundoFuera: "sí no no", siSeDesplaza: "no", sinPreguntar: "no", enUnaLista: "no", enUnaQueCabe: "sí" }),
];

// ---------- La rueda ----------
// Gira la rueda, que estaba quieta: `[ms, y, resto]`. Devuelve en qué giros se ha abierto, contando desde 1.
function girando(...giros) {
  let cuenta = ruedaGastada(0);
  return lista(giros.flatMap(([timeStamp, deltaY, resto], i) => {
    const giro = sumarRueda(cuenta, { deltaX: 0, deltaY, deltaMode: 0, ctrlKey: false, timeStamp, ...resto });
    cuenta = giro.cuenta;
    return giro.abre ? [i + 1] : [];
  }));
}
const CONTROL = { ctrlKey: true };

const casosDeLaRueda = [
  caso("Una muesca del ratón basta; 59 no llegan, y hacia arriba no es", () => ({
    muesca: girando([1000, 100]), justo: girando([1000, 60]), casi: girando([1000, 59]), arriba: girando([1000, -100]),
  }), { muesca: "1", justo: "1", casi: "", arriba: "" }),
  // 25 + 25 + 25: con el tercero se pasa de 60.
  caso("Poco a poco se suma, y lo que se desanda se resta", () => ({
    seguidos: girando([1000, 25], [1016, 25], [1032, 25]), aMedias: girando([1000, 25], [1016, 25]), desandado: girando([1000, 50], [1016, -30], [1032, 39]), yOtroPoco: girando([1000, 50], [1016, -30], [1032, 40]),
  }), { seguidos: "3", aMedias: "", desandado: "", yOtroPoco: "3" }),
  caso("Tras una pausa de 200 ms se empieza de cero", () => ({
    seguido: girando([1000, 40], [1199, 40]), conPausa: girando([1000, 40], [1200, 40]), deNuevo: girando([1000, 40], [1200, 40], [1300, 40]),
  }), { seguido: "2", conPausa: "", deNuevo: "3" }),
  caso("De lado no es: el doble de alto que de ancho, contando todo lo girado", () => ({
    deLado: girando([1000, 60, { deltaX: 100 }]), justo: girando([1000, 60, { deltaX: 30 }]), pasado: girando([1000, 60, { deltaX: -31 }]),
    sumado: girando([1000, 30, { deltaX: 20 }], [1016, 30, { deltaX: 20 }]), yHaciaAbajo: girando([1000, 30, { deltaX: 20 }], [1016, 30, { deltaX: 20 }], [1032, 30]),
  }), { deLado: "", justo: "1", pasado: "", sumado: "", yHaciaAbajo: "3" }),
  caso("Con Control se amplía la página: no cuenta, ni lo que llega justo después", () => ({
    control: girando([1000, 300, CONTROL]), alSoltarlo: girando([1000, 300, CONTROL], [1100, 100]), masTarde: girando([1000, 300, CONTROL], [1200, 100]),
    enMedio: girando([1000, 40], [1016, 5, CONTROL], [1032, 40]),
  }), { control: "", alSoltarlo: "", masTarde: "2", enMedio: "" }),
  // La inercia de un panel táctil: sigue llegando cada 50 ms. Hasta que no pare 200, nada.
  caso("La inercia no vuelve a abrirlo, dure lo que dure, hasta que la rueda se queda quieta", () => {
    const inercia = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [1000 + 50 * n, 100]);
    return { inercia: girando([1000, 100], ...inercia), quieta: girando([1000, 100], ...inercia, [1600, 100]), casi: girando([1000, 100], ...inercia, [1599, 100]) };
  }, { inercia: "1", quieta: "1 10", casi: "1" }),
  caso("Venía girando de antes (se acaba de llegar al inicio, o de cerrar algo): se espera a que pare", () => ({ seguia: girando([199, 100]), paro: girando([200, 100]) }), { seguia: "", paro: "1" }),
  // En líneas, tres por muesca y 20 px cada una: 60. En páginas, una entera.
  caso("Las medidas de otros navegadores: por líneas y por páginas", () => ({
    muesca: girando([1000, 3, { deltaMode: 1 }]), dosLineas: girando([1000, 2, { deltaMode: 1 }]), deLado: girando([1000, 3, { deltaMode: 1, deltaX: 2 }]), pagina: girando([1000, 1, { deltaMode: 2 }]),
  }), { muesca: "1", dosLineas: "", deLado: "", pagina: "1" }),
];

// ---------- Lo más usado ----------
const HOY = "2026-12-28";
// Iconos de juguete, en el orden de la app: cada uno lleva a su sitio, menos «b2», que va al de «b».
const JUGUETES = ["a", "b", "b2", "c", "d", "e"].map((clave) => ({ clave, destino: clave[0] }));
const fila = (usos, iconos = JUGUETES) => lista(masUsados(usos, { hoy: HOY, iconos }).map(({ clave }) => clave || "¿?")); // sin clave se vería como «no hay fila»
const deLaApp = (usos) => fila(usos, Object.entries(ICONOS).map(([clave, icono]) => ({ clave, ...icono })));

const casosDeLoMasUsado = [
  caso("Apuntar: el primero, otro más del mismo, y otro distinto", () => {
    const uno = apuntarUso(null, "compra", HOY);
    const dos = apuntarUso(uno, "compra", HOY);
    return { uno: json(uno), dos: json(dos), otro: json(apuntarUso(dos, "a-menu-hoy", HOY)), noTocaElDeAntes: json(uno) };
  }, { uno: '{"2026-12-28":{"compra":1}}', dos: '{"2026-12-28":{"compra":2}}', otro: '{"2026-12-28":{"compra":2,"a-menu-hoy":1}}', noTocaElDeAntes: '{"2026-12-28":{"compra":1}}' }),
  // Catorce días con el de hoy: del 15 al 28.
  caso("Al apuntar se quita lo de hace más de 14 días, y lo de un día que aún no ha llegado", () =>
    json(apuntarUso({ "2026-12-14": { a: 9 }, "2026-12-15": { b: 1 }, "2026-12-29": { c: 5 } }, "d", HOY)), '{"2026-12-15":{"b":1},"2026-12-28":{"d":1}}'),
  caso("Para la fila cuentan los mismos 14 días", () => ({
    dentro: fila({ "2026-12-15": { a: 1, b: 1, c: 1 } }), fuera: fila({ "2026-12-14": { a: 1, b: 1, c: 1 } }), futuro: fila({ "2026-12-29": { a: 1, b: 1, c: 1 } }), hoy: fila({ [HOY]: { a: 1, b: 1, c: 1 } }),
  }), { dentro: "a b c", fuera: "", futuro: "", hoy: "a b c" }),
  // a: 1 + 1 = 2; c: 3; d: 1.
  caso("Los más abiertos primero, sumando los días, y cuatro como mucho", () => ({
    sumados: fila({ "2026-12-20": { a: 1, d: 1 }, "2026-12-21": { a: 1, c: 3 } }), cuatro: fila({ [HOY]: { a: 1, b: 2, c: 3, d: 4, e: 5 } }),
  }), { sumados: "c a d", cuatro: "e d c b" }),
  caso("A igualdad, el que se abrió hace menos; y si no, el primero en la app", () => ({
    reciente: fila({ "2026-12-20": { a: 2 }, "2026-12-27": { c: 2 }, "2026-12-26": { d: 2 } }), suUltimoDia: fila({ "2026-12-27": { d: 1 }, "2026-12-20": { d: 1, a: 1 }, "2026-12-26": { a: 1, c: 2 } }),
    mismoDia: fila({ [HOY]: { d: 1, c: 1, a: 1 } }),
  }), { reciente: "c d a", suUltimoDia: "d a c", mismoDia: "a c d" }),
  caso("Con menos de tres sitios distintos no hay fila", () => ({
    ninguno: fila({}), dos: fila({ [HOY]: { a: 5, b: 5 } }), tresPeroDos: fila({ [HOY]: { a: 5, b: 5, b2: 5 } }), tres: fila({ [HOY]: { a: 5, b: 5, b2: 5, c: 1 } }),
  }), { ninguno: "", dos: "", tresPeroDos: "", tres: "a b c" }),
  caso("De dos que llevan al mismo sitio sale el más abierto: Peso y su acceso, Menús y «Menú de hoy»", () => ({
    peso: deLaApp({ [HOY]: { peso: 1, "a-peso": 3, compra: 2, pasos: 1 } }), menus: deLaApp({ [HOY]: { menus: 1, "a-menu-hoy": 3, compra: 2, pasos: 1 } }),
  }), { peso: "a-peso compra pasos", menus: "a-menu-hoy compra pasos" }),
  caso("Una clave que ya no existe se salta, y no cuenta para llegar a tres", () => ({
    sobra: fila({ [HOY]: { viejo: 9, a: 1, b: 1, c: 1 } }), falta: fila({ [HOY]: { viejo: 9, a: 1, b: 1 } }),
  }), { sobra: "a b c", falta: "" }),
  // «constructor» es también algo que tienen todos los objetos de JavaScript.
  caso("El icono Constructor se cuenta como los demás", () => {
    const usos = apuntarUso(apuntarUso(null, "constructor", HOY), "constructor", HOY);
    return { usos: json(usos), fila: deLaApp({ [HOY]: { constructor: 2, compra: 1, pasos: 1 } }) };
  }, { usos: '{"2026-12-28":{"constructor":2}}', fila: "constructor compra pasos" }),
  caso("Lo guardado que no se entiende se da por vacío, y se puede seguir apuntando", () => {
    const basura = [null, 7, "texto", [], [1, 2], { otro: 1 }, { [HOY]: null }, { [HOY]: 3 }, { [HOY]: "ab" }, { [HOY]: { a: "3", b: -1, c: 0.5, d: 0, e: null } }];
    return { filas: basura.map((x) => fila(x)).join(""), alApuntar: [...new Set(basura.map((x) => json(apuntarUso(x, "a", HOY))))].join(" ") };
  }, { filas: "", alApuntar: '{"2026-12-28":{"a":1}}' }),
  caso("Período no se cuenta ni sale nunca, aunque estuviera apuntado; las carpetas, tampoco", () => ({
    noSeCuentan: lista(Object.keys(ICONOS).filter((clave) => !seCuenta(ICONOS[clave]))), fila: deLaApp({ [HOY]: { periodo: 9, nutricion: 9, compra: 1, pasos: 1, menus: 1 } }),
  }), { noSeCuentan: "nutricion fitdraft cuerpo periodo", fila: "menus compra pasos" }),
  caso("En el aparato: con la clave de la cuenta, sin mezclar dos, y Período no deja nada escrito", () => {
    const antes = window.cuentaId;
    const clave = (uid) => `fooddraft:mas-usado:${uid}`;
    const abrir = (uid, ...claves) => { window.cuentaId = uid; claves.forEach((c) => apuntarIcono({ clave: c, ...ICONOS[c] })); };
    const filaDe = (uid) => { window.cuentaId = uid; return lista(iconosMasUsados(iconosDeLaApp({ sexo: "mujer" })).map((i) => i.clave)); };
    try {
      abrir("prueba-uno", "periodo");
      const conPeriodo = localStorage.getItem(clave("prueba-uno"));
      abrir("prueba-uno", "compra", "pasos", "compra", "menus");
      abrir("prueba-dos", "platos");
      const guardado = localStorage.getItem(clave("prueba-uno"));
      localStorage.setItem(clave("prueba-tres"), "{a medias");
      const rotoSinFila = filaDe("prueba-tres");
      abrir("prueba-tres", "platos");
      return {
        conPeriodo, guardado: guardado === json({ [fechaISO(new Date())]: { compra: 2, pasos: 1, menus: 1 } }) || guardado, uno: filaDe("prueba-uno"), dos: filaDe("prueba-dos"),
        rotoSinFila, seRehace: localStorage.getItem(clave("prueba-tres")) === json({ [fechaISO(new Date())]: { platos: 1 } }),
      };
    } finally {
      ["prueba-uno", "prueba-dos", "prueba-tres"].forEach((uid) => localStorage.removeItem(clave(uid)));
      window.cuentaId = antes;
    }
  }, { conPeriodo: null, guardado: true, uno: "compra menus pasos", dos: "", rotoSinFila: "", seRehace: true }),
];

// ---------- Lo que se encuentra ----------
const MUJER = { sexo: "mujer" };
const HOMBRE = { sexo: "hombre" };
const TODO = { avisosSinLlegar: true, periodo: true };
const NADA = {};
const busca = (texto, { idioma = "es", perfil = MUJER, hay = NADA } = {}) => buscarEnLaApp(texto, idioma, { perfil, hay }).map(({ id }) => id);
const primero = (texto, idioma) => busca(texto, { idioma })[0] || "nada";
const todos = (perfil, hay = TODO) => partesDeLaApp("es", { perfil, hay }).flat();
const uno = (id) => todos(MUJER).find((cosa) => cosa.id === id);
// Lo que se escribiría para buscarlo: su nombre, como se ve.
const nombreA = (idioma, clave) => t(idioma, clave).replaceAll("\u00AD", "");

const casosDelIndice = [
  caso("Todo icono se encuentra por su nombre, en los cinco idiomas; un acceso que se llama como su app, en ella", () => lista(IDIOMAS.flatMap((idioma) =>
    iconosDeLaApp(MUJER).filter(({ clave, etiqueta, destino }) => {
      const ids = busca(nombreA(idioma, etiqueta), { idioma });
      return !ids.includes(clave) && !ids.some((id) => ICONOS[id] && ICONOS[id].destino === destino && ICONOS[id].dibujo === ICONOS[clave].dibujo);
    }).map(({ clave }) => `${idioma}:${clave}`))), ""),
  caso("Y es el primero, salvo que otro empiece igual: las apps van delante de lo demás", () => ({
    es: lista(["compra", "platos", "combinaciones", "progreso", "peso", "sueño", "constructor", "premium", "ajustes"].map((x) => primero(x, "es"))),
    combinaciones: lista([["es", "combinaciones"], ["en", "combinations"], ["ca", "combinacions"], ["gl", "combinacións"], ["eu", "konbinazioak"]].map(([i, x]) => primero(x, i))),
  }), { es: "compra platos combinaciones progreso peso sueno constructor premium ajustes", combinaciones: "combinaciones combinaciones combinaciones combinaciones combinaciones" }),
  // Las que no tienen icono: todas las de la tabla menos el inicio, las tres que necesitan saber cuál y las de los iconos. El de Menús no cuenta: lleva al menú
  // que se use, y el completo y el simple se encuentran cada uno por su nombre.
  caso("Toda pantalla que se puede abrir sin más se encuentra por su nombre, en los cinco idiomas", () => {
    const conIcono = Object.values(ICONOS).filter(({ menuDeHoy }) => !menuDeHoy).map(({ destino }) => destino);
    const sueltas = Object.keys(DESTINOS_NAV).filter((d) => !["inicio", "entreno-rutina", "entreno-ejercicio", "entreno-sesion", ...conIcono].includes(d));
    return {
      cuantas: sueltas.length, sinEncontrar: lista(IDIOMAS.flatMap((idioma) => sueltas.filter((d) => !busca(nombreA(idioma, DESTINOS_NAV[d].titulo), { idioma }).includes("pantalla-" + d)).map((d) => `${idioma}:${d}`))),
      deMas: lista(todos(MUJER).filter(({ id }) => id.startsWith("pantalla-")).filter(({ destino }) => !sueltas.includes(destino)).map(({ id }) => id)),
    };
  }, { cuantas: 29, sinEncontrar: "", deMas: "" }),
  caso("«Período» y «regla» encuentran la app solo a quien la ve; a los demás, ni la app ni su pantalla", () => {
    const palabras = { es: ["período", "regla"], en: ["period", "menstruation"], ca: ["període", "regla"], gl: ["período", "regra"], eu: ["hilekoa", "menstruazioa"] };
    const van = (perfil) => Object.entries(palabras).flatMap(([idioma, dos]) => dos.map((texto) =>
      buscarEnLaApp(texto, idioma, { perfil, hay: NADA }).filter(({ icono, destino }) => (icono ? icono.destino : destino) === "cuerpo-periodo").length));
    const estaEn = (perfil) => gruposDeLaApp("es", perfil).some(({ iconos }) => iconos.some(({ soloMujer }) => soloMujer));
    // Ni nada que lo delate. «regla» está dentro de «arreglar», que es una de las palabras de «Recalcular récords»: en español y en catalán, eso y nada más.
    const loDemas = (perfil) => lista(IDIOMAS.flatMap((idioma) => busca(palabras[idioma][1], { idioma, perfil }).map((id) => `${idioma}:${id}`)));
    return { conHombre: loDemas(HOMBRE), sinNada: loDemas(null), mujer: lista(van(MUJER)), hombre: lista(van(HOMBRE)), sinPerfil: lista(van(null)), aLaVista: [estaEn(MUJER), estaEn(HOMBRE), estaEn(null)].join() };
  }, { conHombre: "es:ajuste-recalcular ca:ajuste-recalcular", sinNada: "es:ajuste-recalcular ca:ajuste-recalcular", mujer: "1 1 1 1 1 1 1 1 1 1", hombre: "0 0 0 0 0 0 0 0 0 0", sinPerfil: "0 0 0 0 0 0 0 0 0 0", aLaVista: "true,false,false" }),
  caso("Con otras palabras: el súper, la nevera, el congelador, dormir, andar, la báscula", () => ({
    es: lista(["súper", "nevera", "congelador", "regla", "dormir", "andar", "báscula", "recetas"].map((x) => primero(x, "es"))),
    en: lista(["groceries", "fridge", "freezer", "menstruation", "sleeping", "walk", "scale"].map((x) => primero(x, "en"))), ca: lista(["súper", "nevera", "congelador", "regla", "dormir", "caminar", "bàscula"].map((x) => primero(x, "ca"))),
    gl: lista(["súper", "neveira", "conxelador", "regra", "durmir", "camiñar", "báscula"].map((x) => primero(x, "gl"))), eu: lista(["supermerkatua", "hozkailua", "izozkailua", "hilerokoa", "lo", "ibili", "baskula"].map((x) => primero(x, "eu"))),
  }), {
    es: "compra que-tengo que-tengo periodo sueno pasos peso que-cocino", en: "compra que-tengo que-tengo periodo sueno pasos peso", ca: "compra que-tengo que-tengo periodo sueno pasos peso",
    gl: "compra que-tengo que-tengo periodo sueno pasos peso", eu: "compra que-tengo que-tengo periodo sueno pasos peso",
  }),
  // «peso»: la app; «Objetivo y actividad», por sus otras palabras («perder peso»); el acceso; y en Ajustes, las unidades antes que el recordatorio.
  caso("El orden: las apps, las pantallas, los accesos y los ajustes", () => lista(busca("peso", { hay: TODO })), "peso pantalla-perfil-peso-progresion pantalla-actividad-diaria a-peso ajuste-peso ajuste-pesaje"),
  caso("Dónde está cada uno y a dónde lleva", () => {
    const de = (id) => { const { apartado, destino, params, dibujo } = uno(id); return [apartado, destino, params && params.ajuste, dibujo].filter(Boolean).join(" | "); };
    return { compra: de("compra"), acceso: de("a-peso"), perfil: de("perfil"), proteina: de("pantalla-proteina"), simple: de("pantalla-menu-simple"), etapas: de("pantalla-perfil-etapas"), fondo: de("pantalla-ajustes-fondo"), peso: de("ajuste-peso"), dibujos: de("ajuste-dibujos") };
  }, {
    compra: "Nutrición | compra", acceso: "Accesos directos | peso", perfil: "General | perfil", proteina: "Tus platos | proteina | platos", simple: "Menús | menu-simple | menu", etapas: "Perfil | perfil-etapas | perfil",
    fondo: "Ajustes › Pantalla de inicio | ajustes-fondo | ajustes", peso: "Ajustes › FitDraft | ajustes-fitdraft | peso | ajustes", dibujos: "Ajustes › Pantalla de inicio › Fondo | ajustes-fondo | dibujos | ajustes",
  }),
  caso("Un ajuste que es todo su apartado sale una vez, y se encuentra con las palabras de los dos", () => ({
    idioma: lista(busca("idioma")), ingles: primero("English", "eu"), tapiz: lista(busca("papel tapiz")), quitados: lista(Object.keys(AJUSTES).filter((clave) => !uno("ajuste-" + clave))),
  }), { idioma: "pantalla-ajustes-idioma", ingles: "pantalla-ajustes-idioma", tapiz: "pantalla-ajustes-fondo", quitados: "idioma fondo" }),
  caso("Los ajustes que no están siempre, solo cuando están; y ninguna cosa sale dos veces", () => {
    const ids = todos(MUJER).map(({ id }) => id);
    return { conTodo: lista(ids.filter((id) => !todos(MUJER, NADA).some((cosa) => cosa.id === id))), repetidos: ids.length - new Set(ids).size };
  }, { conTodo: "ajuste-recibir-aqui ajuste-periodo", repetidos: 0 }),
  caso("Con nada escrito o con algo que no está, nada", () => ({ nada: busca("").length, espacios: busca("  ").length, noEsta: busca("helicóptero").length }), { nada: 0, espacios: 0, noEsta: 0 }),
  caso("Los grupos, sin escribir nada: cada área entera, los generales y los accesos que no se llaman como su app", () =>
    Object.fromEntries(gruposDeLaApp("es", MUJER).map(({ clave, iconos }) => [clave, lista(iconos.map((icono) => icono.clave))])), {
    nutricion: "menus que-tengo compra que-cocino platos combinaciones catalogo", fitdraft: "entrenar rutinas ejercicios historial progreso", cuerpo: "peso sueno pasos",
    informes: "informes cruzados constructor", general: "periodo premium perfil avatar ajustes ayuda", accesos: "a-menu-hoy a-empezar-entreno a-peso a-sueno a-compra a-rutinas a-pasos",
  }),
  caso("Y en ese orden, con los accesos al final", () => lista(gruposDeLaApp("es", null).map(({ clave }) => clave)), "nutricion fitdraft cuerpo informes general accesos"),
  caso("Todos los textos están en los cinco idiomas, y las otras palabras son justo las de las apps y las pantallas", () => {
    const claves = clavesDeIdioma("es").filter((k) => k.startsWith("buscar.") || k.startsWith("buscador."));
    const deCada = claves.filter((k) => k.startsWith("buscar.")).map((k) => k.slice("buscar.".length));
    const hacenFalta = todos(MUJER).filter(({ id, icono }) => (icono ? !icono.acceso : id.startsWith("pantalla-"))).map(({ id }) => id.replace("pantalla-", ""));
    return {
      sinTraducir: lista(IDIOMAS.flatMap((idioma) => claves.filter((k) => !tieneTraduccion(idioma, k)).map((k) => `${idioma}:${k}`))),
      faltan: lista(hacenFalta.filter((k) => !deCada.includes(k))), sobran: lista(deCada.filter((k) => !hacenFalta.includes(k))), cuantas: deCada.length,
    };
  }, { sinTraducir: "", faltan: "", sobran: "", cuantas: 53 }),
];

export const gruposBuscador = () => [
  { grupo: "Buscador de apps: el dedo", casos: casosDelGesto },
  { grupo: "Buscador de apps: la rueda", casos: casosDeLaRueda },
  { grupo: "Buscador de apps: lo más usado", casos: casosDeLoMasUsado },
  { grupo: "Buscador de apps: lo que se encuentra", casos: casosDelIndice },
];
