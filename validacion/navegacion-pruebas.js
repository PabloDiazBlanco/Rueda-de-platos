// Casos de la navegación: la pila de pasos (logica/pila-navegacion.js), las cuentas del «atrás» del navegador (logica/historia-pasos.js), las tablas
// de ui/marco/navegacion.js y lo que se cierra con «atrás» (ui/comun/atras.js). Los importa validacion/tests.js. No forma parte de la app. Los
// valores esperados, a mano. El «atrás» de verdad, con el navegador, en ci/pruebas-app/atras.spec.mjs.
import React, { useState } from "react";
import { createRoot } from "../adaptadores/react-dom-client.js";
import {
  TOPE_DE_PASOS, pasoActual, pilaInicial, empezar, entrar, volver, volverA, alInicio, anotar, conScroll,
} from "pila-navegacion";
import { PANTALLA_DE } from "menu-en-uso";
import { CUENTAS_INICIALES, cuentasAlAbrir, queHacer, esToque, alTocar, alPedirIr, alCrear, alLlegar, alVencer } from "historia-pasos";
import { tieneTraduccion, clavesDeIdioma, IDIOMAS_DISPONIBLES } from "i18n";
import * as navegacion from "../ui/marco/navegacion.js";
import { DIBUJOS } from "../ui/inicio/trazos.js";
import { COLOR_ICONO } from "../ui/inicio/tema.js";
import { useAtras, cerrarLaUltima, usePasosAbiertos } from "../ui/comun/atras.js";
import { useHaCambiado } from "../ui/comun/a-medias.js";
import { ConRecuerdo, useRecordado } from "../ui/comun/recordado.js";
import { comparar } from "./sincro-pruebas.js";

const linea = (pila) => pila.map((p) => p.destino + (p.params ? JSON.stringify(p.params) : "")).join(" > ");
// `comparar` mira clave a clave: un valor suelto se le pasa como `{ valor }`.
const enClaves = (x) => (x !== null && typeof x === "object" ? x : { valor: x });
export const caso = (nombre, obtener, esperado) => ({ nombre, ejecutar: async () => comparar(enClaves(await obtener()), enClaves(esperado)) });

// ---------- La pila ----------
// inicio → rutinas → la rutina r1, con la búsqueda y la altura de la lista apuntadas.
function enLaRutina() {
  let pila = empezar(pilaInicial("inicio"), "rutinas", null, []);
  pila = anotar(pila, { buscar: "press", soloPropias: true });
  return entrar(conScroll(pila, 340), "rutina", { id: "r1" });
}
const casosDeLaPila = [
  caso("Al abrir solo está la base, arriba del todo y sin nada apuntado", () => {
    const paso = pasoActual(pilaInicial("inicio"));
    return { pasos: pilaInicial("inicio").length, destino: paso.destino, params: paso.params, recuerdo: paso.recuerdo, scroll: paso.scroll };
  }, { pasos: 1, destino: "inicio", params: null, recuerdo: null, scroll: 0 }),
  caso("Entrar añade un paso y volver lo quita; en la base, volver no hace nada", () => {
    const base = pilaInicial("inicio");
    const dos = entrar(entrar(base, "rutinas"), "rutina", { id: "r1" });
    return { dos: linea(dos), una: linea(volver(dos)), ninguna: linea(volver(volver(dos))), enLaBase: volver(base) === base };
  }, { dos: 'inicio > rutinas > rutina{"id":"r1"}', una: "inicio > rutinas", ninguna: "inicio", enLaBase: true }),
  caso("Volver encuentra la pantalla como estaba: lo que apuntó y su altura", () => {
    const paso = pasoActual(volver(enLaRutina()));
    return { destino: paso.destino, buscar: paso.recuerdo.buscar, soloPropias: paso.recuerdo.soloPropias, scroll: paso.scroll };
  }, { destino: "rutinas", buscar: "press", soloPropias: true, scroll: 340 }),
  caso("Entrar donde ya se está no hace nada; con otros datos, sí", () => {
    const pila = enLaRutina();
    return { misma: entrar(pila, "rutina", { id: "r1" }) === pila, otra: linea(entrar(pila, "rutina", { id: "r2" })) };
  }, { misma: true, otra: 'inicio > rutinas > rutina{"id":"r1"} > rutina{"id":"r2"}' }),
  caso("Una pestaña olvida lo recorrido y deja debajo de dónde cuelga la pantalla", () => {
    const pila = enLaRutina();
    return { raiz: linea(empezar(pila, "despensa", null, [])), colgada: linea(empezar(pila, "proteina", null, ["comidas", "macros"])) };
  }, { raiz: "inicio > despensa", colgada: "inicio > comidas > macros > proteina" }),
  caso("De una pestaña a otra, con los mismos pasos: se cambia", () =>
    linea(empezar(empezar(pilaInicial("inicio"), "peso", null, []), "sueno", null, [])),
  "inicio > sueno"),
  caso("Tocar la pestaña en la que se está no hace nada, aunque la pantalla haya apuntado algo; lo que viene de un aviso, sí", () => {
    const pila = anotar(empezar(pilaInicial("inicio"), "menu", { dia: "2026-12-28" }, ["menus"]), { elegido: "Lunes" });
    const repetir = (opciones) => empezar(pila, "menu", { dia: "2026-12-28" }, ["menus"], opciones);
    const nueva = repetir({ deNuevo: true });
    return { misma: repetir() === pila, deNuevo: linea(nueva), limpia: pasoActual(nueva).recuerdo };
  }, { misma: true, deNuevo: 'inicio > menus > menu{"dia":"2026-12-28"}', limpia: null }),
  caso("La casita quita todo lo que hay encima del inicio, que vuelve por donde iba; en él, no hace nada", () => {
    const base = conScroll(pilaInicial("inicio"), 120);
    const pila = empezar(entrar(entrar(base, "rutinas"), "rutina", { id: "r1" }), "inicio", null, []);
    return { queda: linea(pila), scroll: pasoActual(pila).scroll, yaEstaba: empezar(base, "inicio", null, []) === base };
  }, { queda: "inicio", scroll: 120, yaEstaba: true }),
  caso("Al terminar se corta hasta la pantalla de antes, que vuelve como estaba", () => {
    const pila = entrar(enLaRutina(), "ejercicio", { id: "e1" });
    const cortada = volverA(pila, "rutinas", null, []);
    return { cortada: linea(cortada), scroll: pasoActual(cortada).scroll, buscar: pasoActual(cortada).recuerdo.buscar };
  }, { cortada: "inicio > rutinas", scroll: 340, buscar: "press" }),
  caso("Al terminar, si esa pantalla no está debajo, se abre con lo suyo; y con datos nuevos, la que está se cambia", () => {
    const enElEntreno = empezar(pilaInicial("inicio"), "sesion", { id: "s1" }, ["historial"]);
    return {
      noEsta: linea(volverA(pilaInicial("inicio"), "sesion", { id: "s1" }, ["historial"])),
      conOtros: linea(volverA(entrar(enElEntreno, "ficha", { id: "e1" }), "sesion", { id: "s2" }, ["historial"])),
      conLosMismos: volverA(enElEntreno, "sesion", { id: "s1" }, ["historial"]) === enElEntreno,
      yaAhi: volverA(enElEntreno, "sesion", null, ["historial"]) === enElEntreno,
    };
  }, { noEsta: 'inicio > historial > sesion{"id":"s1"}', conOtros: 'inicio > historial > sesion{"id":"s2"}', conLosMismos: true, yaAhi: true }),
  caso("Si está dos veces, se corta hasta la última", () =>
    linea(volverA(["ficha", "sesion", "ficha", "nota"].reduce((p, d) => entrar(p, d), pilaInicial("inicio")), "ficha", null, [])),
  "inicio > ficha > sesion > ficha"),
  caso("Al terminar en la base, se corta hasta ella, sin poner debajo de dónde cuelga", () =>
    linea(volverA(enLaRutina(), "inicio", null, [])),
  "inicio"),
  caso("Con más de veinte pasos se olvida el más antiguo, nunca la base", () => {
    let pila = pilaInicial("inicio");
    for (let i = 1; i <= 20; i++) pila = entrar(pila, "ficha", { i });
    return { tope: TOPE_DE_PASOS, pasos: pila.length, base: pila[0].destino, segundo: pila[1].params.i, ultimo: pasoActual(pila).params.i };
  }, { tope: 20, pasos: 20, base: "inicio", segundo: 2, ultimo: 20 }),
  caso("Al salir de la app (se repite el alta) queda solo la base, con lo suyo", () => {
    const base = pilaInicial("inicio");
    const pila = entrar(anotar(base, { dia: "Martes" }), "rutinas");
    return { queda: linea(alInicio(pila)), dia: pasoActual(alInicio(pila)).recuerdo.dia, yaEstaba: alInicio(base) === base };
  }, { queda: "inicio", dia: "Martes", yaEstaba: true }),
  caso("Apuntar no cambia la pila de antes", () => {
    const antes = pilaInicial("inicio");
    anotar(antes, { a: 1 });
    conScroll(antes, 50);
    return { recuerdo: antes[0].recuerdo, scroll: antes[0].scroll };
  }, { recuerdo: null, scroll: 0 }),
];

// ---------- Las cuentas del «atrás» ----------
const cuentas = (cambios) => ({ ...CUENTAS_INICIALES, ...cambios });
const toca = (cambios) => {
  const { hacer, a } = queHacer(cuentas(cambios));
  return a === undefined ? hacer : `${hacer} ${a}`;
};
const resumen = ({ cuentas: c, ...lo }) => ({ esta: c.esta, cima: c.cima, tocado: c.tocado, destino: c.destino, repetido: c.repetido, escrita: c.escrita, ...lo });

// Un navegador de mentira con las cuentas de verdad: las entradas (cada una con su número), en cuál se está y si se ha tocado la página
// después del último «atrás». `mal` cuenta las entradas creadas sin tocar, que es lo que haría que Chrome sacara de la app.
function navegadorFalso(alAtras) {
  let c = cuentasAlAbrir(null);
  let entradas = [0];
  let i = 0;
  let activada = false;
  const n = { mal: 0, fuera: false };
  function cuadrar() {
    const { hacer, a } = queHacer(c);
    if (hacer === "crear") {
      if (!activada) n.mal += 1;
      c = alCrear(c);
      entradas = [...entradas.slice(0, i + 1), c.esta];
      i += 1;
      cuadrar();
    } else if (hacer === "ir") {
      const saltos = a - c.esta;
      c = alPedirIr(c, a);
      i += saltos;
      llegar();
    }
  }
  function llegar() {
    const r = alLlegar(c, entradas[i]);
    c = r.cuentas;
    if (r.numerar) entradas[i] = c.esta;
    if (r.atras) alAtras(n);
    cuadrar();
  }
  n.querer = (quiere) => { c = { ...c, quiere }; cuadrar(); };
  n.tocar = () => { activada = true; c = alTocar(c); cuadrar(); };
  n.atras = () => {
    activada = false;
    if (i === 0) { n.fuera = true; return; }
    i -= 1;
    llegar();
  };
  // Un cambio de «#»: borra las de delante y deja una sin número. `quiere`: lo que hace falta después, si el aviso ha cambiado de pantalla.
  n.almohadilla = (quiere = c.quiere) => {
    entradas = [...entradas.slice(0, i + 1), null];
    i += 1;
    c = { ...c, quiere };
    llegar();
  };
  n.estado = () => `${i} de ${entradas.length - 1}`;
  return n;
}

const casosDeLaHistoria = [
  caso("Qué toca hacer, según lo que hace falta, dónde se está y si se ha tocado", () => ({
    igual: toca({ quiere: 1, esta: 1, cima: 1 }),
    sobra: toca({ quiere: 0, esta: 2, cima: 2 }),
    faltaYHayDelante: toca({ quiere: 2, esta: 0, cima: 1 }),
    faltaYSobranDelante: toca({ quiere: 1, esta: 0, cima: 3 }),
    faltaTocado: toca({ quiere: 1, tocado: true }),
    faltaSinTocar: toca({ quiere: 1 }),
    enMarcha: toca({ quiere: 0, esta: 2, cima: 2, destino: 1, tocado: true }),
  }), {
    igual: "nada", sobra: "ir 0", faltaYHayDelante: "ir 1", faltaYSobranDelante: "ir 1", faltaTocado: "crear", faltaSinTocar: "esperar",
    enMarcha: "esperar",
  }),
  caso("Escape y las teclas que no escriben nada no cuentan como toque; un dedo o una letra, sí", () => ({
    dedo: esToque({ type: "pointerup" }), letra: esToque({ type: "keydown", key: "a" }), intro: esToque({ type: "keydown", key: "Enter" }),
    ninguna: ["Escape", "Alt", "AltGraph", "Control", "Shift", "Meta"].some((key) => esToque({ type: "keydown", key })),
  }), { dedo: true, letra: true, intro: true, ninguna: false }),
  caso("Al recargar en la tercera entrada se sabe dónde se está, y sin número se empieza en la primera", () => ({
    tercera: `${cuentasAlAbrir(2).esta} de ${cuentasAlAbrir(2).cima}`, sinNumero: `${cuentasAlAbrir(null).esta} de ${cuentasAlAbrir(null).cima}`,
    tocado: cuentasAlAbrir(2).tocado, siguiente: queHacer(cuentasAlAbrir(2)).a,
  }), { tercera: "2 de 2", sinNumero: "0 de 0", tocado: false, siguiente: 0 }),
  caso("Crear una entrada borra las de delante", () => {
    const c = alCrear(cuentas({ quiere: 2, esta: 1, cima: 4, tocado: true }));
    return `${c.esta} de ${c.cima}`;
  }, "2 de 2"),
  caso("Un «atrás» de la persona: deshace una cosa y el toque de antes ya no cuenta", () =>
    resumen(alLlegar(cuentas({ quiere: 2, esta: 2, cima: 2, tocado: true }), 1)),
  { esta: 1, cima: 2, tocado: false, destino: null, repetido: false, escrita: false, atras: true, numerar: false }),
  caso("Lo que ha pedido la app no es un «atrás», y el toque sigue contando", () =>
    resumen(alLlegar(cuentas({ quiere: 0, esta: 2, cima: 2, tocado: true, destino: 0 }), 0)),
  { esta: 0, cima: 2, tocado: true, destino: null, repetido: false, escrita: false, atras: false, numerar: false }),
  caso("Un «atrás» de la persona mientras la app se movía: cuenta el de la persona", () =>
    resumen(alLlegar(cuentas({ quiere: 1, esta: 1, cima: 2, destino: 2 }), 0)),
  { esta: 0, cima: 2, tocado: false, destino: null, repetido: false, escrita: false, atras: true, numerar: false }),
  caso("«Adelante» no deshace nada: se volverá a donde se estaba", () => {
    const llegada = alLlegar(cuentas({ quiere: 0, esta: 0, cima: 2 }), 1);
    return { atras: llegada.atras, luego: queHacer(llegada.cuentas).a };
  }, { atras: false, luego: 0 }),
  caso("Un cambio de «#» es una entrada más, que sobra: se vuelve a la de debajo, y si lo hace antes la persona, cuenta", () => {
    const enLaAlmohadilla = alLlegar(cuentas({ quiere: 1, esta: 1, cima: 3, tocado: true, destino: 0 }), null);
    return { ...resumen(enLaAlmohadilla), luego: toca(enLaAlmohadilla.cuentas), alVolver: alLlegar(enLaAlmohadilla.cuentas, 1).atras };
  }, { esta: 2, cima: 2, tocado: false, destino: null, repetido: false, escrita: false, atras: false, numerar: true, luego: "ir 1", alVolver: true }),
  // Cuatro entradas (0 a 3) y la de la «#», la 4. La pantalla del aviso pide una sola: se retrocede de la 4 a la 1.
  caso("Un aviso por la «#» en el tercer paso lleva a su pantalla, sin ningún «atrás» de más", () => {
    const conAviso = (llega) => {
      let atras = 0;
      const n = navegadorFalso(() => { atras += 1; });
      for (let k = 1; k <= 3; k++) { n.tocar(); n.querer(k); }
      llega(n);
      return `${n.estado()}, ${atras} atrás, ${n.mal} sin tocar`;
    };
    return { aLaVez: conAviso((n) => n.almohadilla(1)), despues: conAviso((n) => { n.almohadilla(); n.querer(1); }), quieta: conAviso((n) => n.almohadilla()) };
  }, { aLaVez: "1 de 4, 0 atrás, 0 sin tocar", despues: "1 de 4, 0 atrás, 0 sin tocar", quieta: "3 de 4, 0 atrás, 0 sin tocar" }),
  caso("Si no contesta y se está de más, se escribe el número y no se insiste; una respuesta tarde no es un «atrás»", () => {
    const vencida = alVencer(cuentas({ quiere: 0, esta: 2, cima: 2, destino: 0 }), 2);
    return { ...resumen(vencida), tarde: alLlegar(vencida.cuentas, 0).atras, trasTocar: alTocar(vencida.cuentas).escrita };
  }, { esta: 0, cima: 0, tocado: false, destino: null, repetido: false, escrita: true, escribir: true, tarde: false, trasTocar: false }),
  caso("Si no contesta, pero ya se está donde se quería, no se escribe nada ni hace falta más", () => {
    const vencida = alVencer(cuentas({ quiere: 1, esta: 3, cima: 3, destino: 1 }), 1);
    return { esta: vencida.cuentas.esta, escribir: vencida.escribir, luego: queHacer(vencida.cuentas).hacer };
  }, { esta: 1, escribir: false, luego: "nada" }),
  caso("Tras escribir el número, un «atrás» de verdad sigue contando", () =>
    alLlegar(cuentas({ quiere: 1, esta: 1, cima: 1, escrita: true }), 0).atras,
  true),
  caso("Y si la de debajo lleva ese mismo número, volver a ella también, en cuanto se ha tocado", () => {
    const vencida = alVencer(cuentas({ quiere: 1, esta: 2, cima: 2, destino: 1 }), 2).cuentas;
    return { sinTocar: alLlegar(vencida, 1).atras, tocado: alLlegar(alTocar(vencida), 1).atras };
  }, { sinTocar: false, tocado: true }),
  caso("Si no contesta y se está de menos, se intenta una vez más y después se dan por perdidas las de delante", () => {
    const primera = alVencer(cuentas({ quiere: 1, esta: 0, cima: 1, destino: 1 }), 0);
    const otraVez = queHacer(primera.cuentas);
    const segunda = alVencer(alPedirIr(primera.cuentas, otraVez.a), 0);
    return {
      primera: `${primera.cuentas.esta} de ${primera.cuentas.cima}`, reintento: `${otraVez.hacer} ${otraVez.a}`, repetido: primera.cuentas.repetido,
      segunda: `${segunda.cuentas.esta} de ${segunda.cuentas.cima}`, luego: queHacer(segunda.cuentas).hacer,
      alTocar: queHacer(alTocar(segunda.cuentas)).hacer, limpio: segunda.cuentas.repetido, escribir: primera.escribir || segunda.escribir,
    };
  }, { primera: "0 de 1", reintento: "ir 1", repetido: true, segunda: "0 de 0", luego: "esperar", alTocar: "crear", limpio: false, escribir: false }),
  caso("Tres pasos y tres «atrás»: uno por paso, y el cuarto sale de la app", () => {
    let abiertos = 0;
    const n = navegadorFalso(() => { abiertos -= 1; n.querer(abiertos); });
    for (let k = 1; k <= 3; k++) { n.tocar(); abiertos = k; n.querer(k); }
    const alLlegarAlTercero = n.estado();
    const quedan = [1, 2, 3].map(() => { n.atras(); return abiertos; }).join(" ");
    const antes = n.fuera;
    n.atras();
    return { alLlegarAlTercero, quedan, antes, fuera: n.fuera, mal: n.mal };
  }, { alLlegarAlTercero: "3 de 3", quedan: "2 1 0", antes: false, fuera: true, mal: 0 }),
  caso("Un formulario a medias que no se deja cerrar aguanta cinco «atrás» sin crear ninguna entrada", () => {
    const n = navegadorFalso(() => n.querer(1));
    n.tocar();
    n.querer(1);
    for (let k = 0; k < 5; k++) n.atras();
    return { fuera: n.fuera, estado: n.estado(), mal: n.mal };
  }, { fuera: false, estado: "1 de 1", mal: 0 }),
  caso("Lo que se abre solo, sin tocar, no crea la entrada hasta el siguiente toque", () => {
    const n = navegadorFalso(() => {});
    n.querer(1);
    const sinTocar = n.estado();
    n.tocar();
    return { sinTocar, tocada: n.estado(), mal: n.mal };
  }, { sinTocar: "0 de 0", tocada: "1 de 1", mal: 0 }),
];

// ---------- Lo que se cierra con «atrás» ----------
// Los componentes se pintan de verdad, en una caja fuera de la página. Sin JSX: esta página carga los archivos tal cual.
const h = React.createElement;
// Sus efectos se ejecutan después que los de lo que lleva dentro: cuando avisa, todo está pintado y apuntado.
function Pintado({ alPintar, children }) {
  React.useEffect(alPintar);
  return children;
}
// `probar(pinta, caja)`: con todo pintado; `pinta` lo cambia por otra cosa.
export async function pintar(elemento, probar = () => {}) {
  const caja = document.createElement("div");
  const raiz = createRoot(caja);
  const pinta = (que) => new Promise((listo) => { raiz.render(h(Pintado, { alPintar: () => listo() }, que)); });
  await pinta(elemento);
  try {
    return await probar(pinta, caja);
  } finally {
    await pinta(null); // lo desmonta todo, y espera a que se dé de baja
    raiz.unmount();
  }
}
const sinPregunta = () => { throw new Error("no tenía que preguntar"); };

const casosDeAtras = [
  caso("Dos piezas que se abren a la vez: «atrás» cierra la de dentro, y después la de fuera", async () => {
    const orden = [];
    function Dentro() { useAtras(() => orden.push("dentro")); return null; }
    function Fuera({ conDentro }) { useAtras(() => orden.push("fuera")); return conDentro ? h(Dentro) : null; }
    await pintar(h(Fuera, { conDentro: true }), async (repintar) => {
      cerrarLaUltima(sinPregunta);
      await repintar(h(Fuera, { conDentro: false }));
      cerrarLaUltima(sinPregunta);
    });
    return { orden: orden.join(" "), quedan: cerrarLaUltima(sinPregunta) };
  }, { orden: "dentro fuera", quedan: false }),
  caso("Con cambios pregunta antes de cerrar, y con el estado de ahora; sin ellos, no", async () => {
    const hecho = [];
    function Ventana({ texto }) { useAtras(() => hecho.push("cierra " + texto), { hayCambios: useHaCambiado({ texto }) }); return null; }
    await pintar(h(Ventana, { texto: "a" }), async (repintar) => {
      cerrarLaUltima(sinPregunta);
      await repintar(h(Ventana, { texto: "b" }));
      cerrarLaUltima((cerrar) => { hecho.push("pregunta"); cerrar(); });
      await repintar(h(Ventana, { texto: "a" }));
      cerrarLaUltima(sinPregunta);
    });
    return hecho.join(", ");
  }, "cierra a, pregunta, cierra b, cierra a"),
  caso("Los pasos se suman: el paso 4 del alta son tres «atrás», y una ventana inactiva o la pregunta, ninguno", async () => {
    const visto = [];
    function Contador() { visto.push(usePasosAbiertos()); return null; }
    function Pieza(opciones) { useAtras(() => {}, opciones); return null; }
    await pintar(h("div", null, h(Contador), h(Pieza, { cuantas: 3 }), h(Pieza, {}), h(Pieza, { activo: false }), h(Pieza, { cuantas: 0 })));
    return visto[visto.length - 1];
  }, 4),
  caso("Lo que recuerda una pantalla sale al volver a montarla, y no al abrirla de nuevas", async () => {
    let apuntado = null;
    const visto = [];
    const anotar_ = (datos) => { apuntado = { ...apuntado, ...datos }; };
    function Lista() {
      const [buscar, setBuscar] = useRecordado("buscar", "");
      const [otro] = useState("no se recuerda");
      React.useEffect(() => { visto.push(buscar); if (!buscar) setBuscar("press"); }, [buscar, setBuscar]);
      return otro;
    }
    const conPaso = (recuerdo) => h(ConRecuerdo, { value: { leer: () => recuerdo, anotar: anotar_ } }, h(Lista));
    await pintar(conPaso(null));
    const primera = visto.splice(0).join("|");
    await pintar(conPaso(apuntado));
    return { primera, alVolver: visto.join("|") };
  }, { primera: "|press", alVolver: "press" }),
  caso("Una pieza que se quita y se vuelve a poner sin salir de la pantalla sigue como estaba, y la de otro nombre empieza de cero", async () => {
    let apuntado = null;
    const visto = [];
    // El mismo valor durante toda la visita, como el que da useNavegacion: lo que cambia es lo que devuelve `leer`.
    const paso = { leer: () => apuntado, anotar: (datos) => { apuntado = { ...apuntado, ...datos }; } };
    function Lista({ de, elegir }) {
      const [semana, setSemana] = useRecordado("semana-" + de, () => 1);
      React.useEffect(() => { if (elegir) setSemana(elegir); }, [elegir, setSemana]);
      React.useEffect(() => { visto.push(`${de} ${semana}`); }, [de, semana]);
      return null;
    }
    const pantalla = (de, elegir) => h(ConRecuerdo, { value: paso }, h(Lista, { key: de, de, elegir }));
    await pintar(pantalla("completo", 2), async (repintar) => {
      await repintar(pantalla("simple"));
      await repintar(pantalla("completo"));
    });
    return visto.join(", ");
  }, "completo 1, completo 2, simple 1, completo 2"),
];

// ---------- Las tablas ----------
// La descripción se escribe a mano (ver la cabecera de ui/marco/navegacion.js): estas pruebas son lo que evita que una pantalla nueva se quede sin
// título, sin barra o sin forma de llegar a ella.
const lista = (claves) => claves.join(", ");
const repetidos = (claves) => claves.filter((c, i) => claves.indexOf(c) !== i);

// Prefijos de las claves de i18n creadas para la navegación y el módulo de entreno (anexo B
// del plan): todas deben existir en los cinco idiomas, porque en pantalla una que falte no se nota. También las de
// «Antes de empezar» (consentimientos y edad mínima, etapa 2 de la auditoría) y las de la política de privacidad: un
// texto legal que cae al español en otro idioma no informa a quien consiente.
const PREFIJOS_NUEVOS = [
  "area.", "barra.", "cabecera.", "inicio.", "entreno.", "musculo.", "equipo.",
  "tipoEjercicio.", "tipoSerie.", "cuerpo.", "feedback.ejercicio", "fitdraft.", "antesDeEmpezar.",
  "perfilView.anioFueraDeRango", "ajustes.", "privacidad.", "foto.", "premiumView.pendiente",
  "premiumView.avisoMetodos", "exportacion.", "avisoPolitica.", "pantalla.", "salir.", "compra.", "listaCompra.", "informes.", "etapas.", "avatar.",
];

const MUJER = { sexo: "mujer" };
const HOMBRE = { sexo: "hombre" };

function casosDeLasTablas(destinos, { DESTINOS_NAV, BARRAS, ICONOS, DE_SERIE, BASE, antepasadosDe, pestanaDe, barraDe, tituloDe, iconosDe, conCandado, marcasDe }) {
  const CLAVES = Object.keys(ICONOS);
  const PESTANAS = BARRAS.flatMap((b) => b.pestanas);
  const COLOCADOS = [...DE_SERIE.inicio, ...Object.values(DE_SERIE.carpetas).flat(), ...DE_SERIE.barra];
  const claveDeBarra = (destino) => (barraDe(destino) || { clave: null }).clave;
  const donde = (destino) => `${claveDeBarra(destino)} ${pestanaDe(destino)} ${antepasadosDe(destino).join(">")}`.trim();
  const queSeVe = (claves, perfil) => iconosDe(claves, perfil).map((i) => i.clave);
  return [
    caso("Toda pantalla está descrita, y todo lo descrito es una pantalla", () => ({
      sinDescribir: lista(destinos.filter((d) => !DESTINOS_NAV[d])),
      inexistentes: lista([...Object.keys(DESTINOS_NAV), ...CLAVES.filter((c) => !ICONOS[c].carpeta).map((c) => ICONOS[c].destino), BASE].filter((d) => !destinos.includes(d))),
    }), { sinDescribir: "", inexistentes: "" }),
    caso("De quién cuelga cada una: existe, no da vueltas y acaba en una pantalla que no cuelga de ninguna", () => ({
      malPadre: lista(Object.keys(DESTINOS_NAV).filter((d) => DESTINOS_NAV[d].padre && !DESTINOS_NAV[DESTINOS_NAV[d].padre])),
      conLasDosCosas: lista(Object.keys(DESTINOS_NAV).filter((d) => DESTINOS_NAV[d].padre && DESTINOS_NAV[d].pestana)),
      // `antepasadosDe` no acabaría nunca con una vuelta: se recorre a mano, con tope.
      conVueltas: lista(Object.keys(DESTINOS_NAV).filter((d) => {
        let actual = d;
        for (let i = 0; i < 10 && actual; i++) actual = DESTINOS_NAV[actual].padre;
        return !!actual;
      })),
    }), { malPadre: "", conLasDosCosas: "", conVueltas: "" }),
    // El Menú simple no tiene icono fijo: lo abre el de Menús cuando es el que se usa, y «Completo / Simple», arriba en los dos.
    caso("Se puede llegar desde el inicio a toda pantalla que no cuelga de otra: con su icono o con su pestaña", () => {
      const abribles = [...COLOCADOS, ...PESTANAS].flatMap((c) => (ICONOS[c].menuDeHoy ? Object.values(PANTALLA_DE) : ICONOS[c].destino));
      return lista(Object.keys(DESTINOS_NAV).filter((d) => d !== BASE && !DESTINOS_NAV[d].padre && !abribles.includes(d)));
    }, ""),
    caso("Los iconos: los que se colocan existen y no se repiten, ninguno se queda sin sitio y todos tienen su dibujo y su color", () => ({
      desconocidos: lista([...COLOCADOS, ...PESTANAS].filter((c) => !ICONOS[c])),
      repetidos: lista([...repetidos(COLOCADOS), ...repetidos(PESTANAS)]),
      sinSitio: lista(CLAVES.filter((c) => !COLOCADOS.includes(c) && !PESTANAS.includes(c) && !ICONOS[c].acceso)), // esos los pone la persona
      sinDibujo: lista(CLAVES.filter((c) => !ICONOS[c].carpeta && !DIBUJOS[ICONOS[c].dibujo])),
      sinColor: lista(CLAVES.filter((c) => !ICONOS[c].carpeta && !COLOR_ICONO[ICONOS[c].dibujo])),
      carpetas: lista(CLAVES.filter((c) => ICONOS[c].carpeta)) === lista(Object.keys(DE_SERIE.carpetas)),
    }), { desconocidos: "", repetidos: "", sinSitio: "", sinDibujo: "", sinColor: "", carpetas: true }),
    // Se guardarán en la cuenta (el orden que elija cada persona): cambiar una descolocaría el inicio de quien ya la tenga. Una nueva se añade aquí.
    caso("Las claves de los iconos no cambian nunca", () => lista(CLAVES), "nutricion, fitdraft, cuerpo, menus, que-tengo, compra, que-cocino, platos, combinaciones, catalogo, "
      + "entrenar, rutinas, ejercicios, historial, progreso, peso, sueno, pasos, periodo, informes, cruzados, constructor, premium, perfil, avatar, ajustes, ayuda, a-menu-hoy, a-empezar-entreno, "
      + "a-peso, a-sueno, a-compra, a-que-tengo, a-rutinas, a-progreso, a-historial, a-ejercicios, a-pasos"),
    caso("Los accesos directos: once, los únicos con clave de «a-», y cada uno lleva a la pantalla de un icono", () => ({
      cuantos: CLAVES.filter((c) => ICONOS[c].acceso).length, malLlamados: lista(CLAVES.filter((c) => c.startsWith("a-") !== !!ICONOS[c].acceso)),
      perdidos: lista(CLAVES.filter((c) => ICONOS[c].acceso && !CLAVES.some((d) => !ICONOS[d].acceso && ICONOS[d].destino === ICONOS[c].destino))),
    }), { cuantos: 11, malLlamados: "", perdidos: "" }),
    caso("Período solo se ve con perfil de mujer, y sin él los demás corren un sitio", () => ({
      mujer: lista(queSeVe(DE_SERIE.inicio, MUJER)), hombre: lista(queSeVe(DE_SERIE.inicio, HOMBRE)), sinPerfil: queSeVe(["periodo"], null).length,
    }), {
      mujer: "nutricion, fitdraft, cuerpo, informes, periodo, premium, a-menu-hoy, a-empezar-entreno",
      hombre: "nutricion, fitdraft, cuerpo, informes, premium, a-menu-hoy, a-empezar-entreno", sinPerfil: 0,
    }),
    caso("Cada icono se llama como su pantalla, salvo los que dicen otra cosa", () => lista(iconosDe(["menus", "a-menu-hoy", "cuerpo"], HOMBRE).map((i) => i.etiqueta)),
      "barra.menus, inicio.menuDeHoy, area.cuerpo"),
    caso("El candado: solo en lo premium, y solo cuando ya se sabe que no se tiene", () => ({
      no: conCandado(ICONOS.peso, { active: false, sabido: true }), si: conCandado(ICONOS.peso, { active: true, sabido: true }),
      aunNoSeSabe: conCandado(ICONOS.peso, { active: false, sabido: false }), gratis: conCandado(ICONOS.sueno, { active: false, sabido: true }),
      cuales: lista(CLAVES.filter((c) => conCandado(ICONOS[c], { active: false, sabido: true }))),
    }), { no: true, si: false, aunNoSeSabe: false, gratis: false, cuales: "que-cocino, peso, cruzados, constructor, a-peso" }),
    caso("Lo que lleva encima cada uno: el punto rojo, solo si hay algo que avisar y es de los suyos; y si es un acceso directo", () => {
      const con = (clave, avisos) => Object.entries(marcasDe(ICONOS[clave], { avisos, premium: { active: false, sabido: true } })).filter(([, puesta]) => puesta).map(([marca]) => marca).join(" ");
      return { hay: con("a-que-tengo", { despensa: true }), noHay: con("a-que-tengo", { despensa: false }), suIcono: con("que-tengo", { despensa: true }), deOtro: con("compra", { despensa: true }), peso: con("a-peso", {}) };
    }, { hay: "acceso aviso", noHay: "acceso", suIcono: "aviso", deOtro: "", peso: "acceso candado" }),
    caso("Las pestañas: cinco como mucho, y cada una resalta la suya", () => ({
      desconocidas: lista(Object.values(DESTINOS_NAV).map((d) => d.pestana).filter((p) => p && !PESTANAS.includes(p))),
      malResaltada: lista(PESTANAS.filter((c) => !DE_SERIE.barra.includes(c) && pestanaDe(ICONOS[c].destino) !== c)),
      demasiadas: lista(BARRAS.filter((b) => b.pestanas.length > 5).map((b) => b.clave)),
    }), { desconocidas: "", malResaltada: "", demasiadas: "" }),
    caso("Algunas conocidas: su barra, su pestaña, de quién cuelgan y su título", () => ({
      inicio: donde("inicio"), proteina: donde("proteina"), menu: donde("menu"), simple: donde("menu-simple"), peso: donde("perfil-peso"),
      // Sin barra: el perfil y lo suyo, y Período, que va suelto.
      ajustes: donde("ajustes"), objetivos: donde("perfil-objetivos"), periodo: donde("cuerpo-periodo"),
      // Raíces sin pestaña propia: resaltan la de Platos, donde están sus tarjetas, y no llevan nada debajo.
      cocinar: donde("cocinar"), limpieza: donde("compra-limpieza"), informe: donde("informes-entreno"), titulo: tituloDe("entreno-rutina"),
    }), {
      inicio: "general null", proteina: "nutricion platos config-root>macros-root", menu: "nutricion menus", simple: "nutricion menus", peso: "cuerpo peso",
      ajustes: "null null", objetivos: "null null perfil", periodo: "null null",
      cocinar: "nutricion platos", limpieza: "nutricion compra compra", informe: "informes informes informes", titulo: "pantalla.rutina",
    }),
    caso("Traducciones completas de lo nuevo (navegación y prefijos nuevos, cinco idiomas)", () => {
      const deNavegacion = [...Object.values(DESTINOS_NAV).map((d) => d.titulo), ...[...BARRAS, ...iconosDe(CLAVES, MUJER)].map((x) => x.etiqueta)];
      const porPrefijo = clavesDeIdioma("es").filter((k) => PREFIJOS_NUEVOS.some((p) => k.startsWith(p)));
      const claves = [...new Set([...deNavegacion, ...porPrefijo])];
      return lista(IDIOMAS_DISPONIBLES.flatMap(({ key }) => claves.filter((clave) => !tieneTraduccion(key, clave)).map((clave) => `${key}:${clave}`)));
    }, ""),
  ];
}

// Las pantallas que existen salen de la interfaz ya cargada (app.jsx); sus tablas son un archivo sin JSX y se leen directamente.
export const gruposNavegacion = ({ DESTINOS }) => [
  { grupo: "Navegación", casos: casosDeLasTablas(DESTINOS, navegacion) },
  { grupo: "Navegación: los pasos dados", casos: casosDeLaPila },
  { grupo: "Navegación: el «atrás» del navegador", casos: casosDeLaHistoria },
  { grupo: "Navegación: lo que se cierra con «atrás»", casos: casosDeAtras },
];
