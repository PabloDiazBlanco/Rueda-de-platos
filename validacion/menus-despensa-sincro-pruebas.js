// Casos de la subtarea S4 de R4: los menús (S4a) y, después, la despensa (S4b) pasan al motor de sincronización entre
// aparatos. Diseño: local/auditoria-2026-11/16-r4-s4-menus-despensa.md (no está en el repositorio). Las operaciones de
// logica/menu-operaciones.js sobre documentos pequeños escritos a mano, lo que decide cada pantalla y la app con dos
// aparatos sobre la nube falsa de validacion/sincro-pruebas.js, con **el registro de verdad** (el mismo que crea
// auth-bootstrap.jsx). Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos (las cuentas, en el
// comentario de cada uno).

import { congelar } from "sincro-sellos";
import { aplicarOperacion, leerDocumento, crearRegistro } from "sincro-operaciones";
import { cubre } from "sincro-cola";
import { menuParaExportar, sinCamposTecnicos } from "exportacion";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import {
  MENUS, CLAVES_MENUS, OPERACIONES_MENUS, HISTORY_MAX, migrarMenu, migrarHistorial, entradaActual, selloMaximoMenu,
  opGenerar, opDeshacer, opHueco,
} from "menu-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { comparar, json, T0, MIN, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, resultadoDe, canon } from "./sincro-pruebas.js";

const REG = registroDeLaApp();
const D = CLAVE_DATOS;
const MK = MENUS.completo.menu;
const HK = MENUS.completo.historial;

// Un hueco como los de generateMenu (los campos que pone el generador).
const hueco = (id, extra = {}) => ({ id, week: 1, day: "Lunes", mealType: "Comida", protein: "Pollo", closedDish: null, carbo: "Arroz", verdura: "Brócoli", garbanzos: false, item: null, ...extra });
// Tres menús con dos huecos cada uno (comida y cena) y su entrada del historial.
const entradaMenu = (id, a, b, dia) => ({ id, generatedAt: `2026-11-${dia}T10:00:00.000Z`, slots: [hueco(a), hueco(b, { mealType: "Cena" })] });
const E0 = entradaMenu("e0", "a1", "a2", "20");
const E1 = entradaMenu("e1", "b1", "b2", "21");
const E2 = entradaMenu("e2", "c1", "c2", "22");
const ids = (lista) => (Array.isArray(lista) ? lista.map((x) => x.id).join(",") : String(lista));

// data-v1 con la lista del menú completo marcada (el generador no lo necesita: las operaciones solo reinician la lista).
const datosConLista = (extra = {}) => ({ ...datosNuevos(), listaCompra: { marcados: { arroz: true }, generadoEn: "G0" }, ...extra });

// Una operación como la deja `hacer` en la cola.
const entrada = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REG.clavesDe({ op, args }) || [], estado: "pendiente" });
// Aplica en orden, como la pantalla y la transacción; devuelve los resultados y el estado final.
function aplicar(estados, entradas, ahora = T0 + DIA) {
  let e = congelar({ ...estados });
  const res = [];
  for (const x of entradas) {
    const r = aplicarOperacion(REG, x, e, ahora);
    res.push(r.apartar ? "apartada:" + r.apartar : r.resultado);
    if (!r.apartar) e = r.estados;
  }
  return { e, resultados: res.join(",") };
}
const inicial = (menu = null, historial = null, datos = datosConLista()) => ({ [MK]: menu, [HK]: historial, [D]: datos });
const gen = (id, ent, creada) => entrada(id, "generarMenu", { menu: "completo", entrada: ent }, creada);
const desh = (id, idEntrada, idAnterior, creada) => entrada(id, "deshacerMenu", { menu: "completo", idEntrada, idAnterior }, creada);
const rac = (id, slotId, raciones, creada, todas) => entrada(id, "editarHueco", { menu: "completo", slotId, raciones, ...(todas ? { todas: true } : {}) }, creada);

export function gruposMenusDespensaSincro() {
  return [grupoMenusMigracion(), grupoMenusOperaciones(), grupoMenusPantallas(), grupoMenusDosAparatos()];
}

function grupoMenusMigracion() {
  return {
    grupo: "Menús (R4, S4a): la migración, el menú actual y las marcas",
    casos: [
      {
        // La lista suelta: fuera lo que no es un hueco (null, 5); el hueco a1 se queda tal cual; el que no trae id recibe
        // uno derivado («h_…»), el mismo aunque le cambien las raciones (no cuentan) y otro distinto en otra posición. El
        // sobre de R13 da sus huecos; otra forma, una lista vacía; un sobre de la versión 2, el error de versión mayor.
        nombre: "migrarMenu: lista suelta, sobre, otra forma y versión mayor; el id derivado no depende de las raciones",
        ejecutar: () => {
          const sinId = { ...hueco("x"), id: undefined };
          const m = migrarMenu([null, 5, hueco("a1"), sinId]);
          const conRaciones = migrarMenu([hueco("a1"), { ...sinId, raciones: { protein: 2 } }]);
          const otraPosicion = migrarMenu([sinId, hueco("a1")]);
          let mayor = "no";
          try {
            migrarMenu({ version: 2, slots: [] }, MENUS.simple.menu);
          } catch (e) {
            mayor = e.versionMayor ? `versionMayor:${e.info.clave}` : "otro";
          }
          return comparar(
            {
              n: m.length, primero: m[0].id, derivado: /^h_[0-9a-z]+$/.test(m[1].id), igual: conRaciones[1].id === m[1].id,
              otra: otraPosicion[0].id !== m[1].id, sobre: ids(migrarMenu({ version: 1, slots: [hueco("a1")] })),
              otraForma: json(migrarMenu({ otra: 1 })), mayor,
            },
            { n: 2, primero: "a1", derivado: true, igual: true, otra: true, sobre: "a1", otraForma: "[]", mayor: `versionMayor:${MENUS.simple.menu}` }
          );
        },
      },
      {
        // Se quedan E0 y E1: las otras no tienen id, no tienen slots, no son objetos, o se quedan sin ningún hueco (una vacía,
        // y una con solo un null y un 3: no se pueden volver a poner; revisión del código de S4a, S1). E0 es el mismo objeto (no
        // había nada que arreglar). Un menú con el JSON roto se lee como lista vacía (`siIlegible`); data-v1 roto sigue
        // siendo ilegible.
        nombre: "migrarHistorial y leerDocumento: entradas sin id, sin slots o sin huecos fuera; un menú roto no es ilegible y data-v1 sí",
        ejecutar: () => {
          const h = migrarHistorial([E0, { id: "sin" }, null, { slots: [] }, { id: "vacia", slots: [] }, { id: "nulos", slots: [null, 3] }, E1]);
          let datosRoto = "no";
          try {
            leerDocumento(REG.clave(D), D, "{roto");
          } catch (e) {
            datosRoto = e.ilegible ? "ilegible" : "otro";
          }
          return comparar(
            { ids: ids(h), mismo: h[0] === E0, menuRoto: json(leerDocumento(REG.clave(MK), MK, "{roto")), historialRoto: json(leerDocumento(REG.clave(HK), HK, "7")), datosRoto },
            { ids: "e0,e1", mismo: true, menuRoto: "[]", historialRoto: "[]", datosRoto: "ilegible" }
          );
        },
      },
      {
        // El menú de E0 (con marcas) frente a [E1, E0]: su primer hueco es el de E0 → e0. Un menú que no está en el historial
        // → la primera (e1), lo que suponía «Deshacer» antes de S4. Sin menú, o sin historial, ninguna.
        nombre: "entradaActual: por el primer hueco; si no cuadra, la primera del historial; sin menú o sin historial, ninguna",
        ejecutar: () => {
          const conMarcas = E0.slots.map((s) => ({ ...s, _g: [T0, "g"] }));
          return comparar(
            {
              normal: entradaActual(conMarcas, [E1, E0]), noCuadra: entradaActual([hueco("zz")], [E1, E0]),
              sinMenu: entradaActual([], [E1, E0]), sinHistorial: entradaActual(E0.slots, []), nulos: entradaActual(null, null),
            },
            { normal: "e0", noCuadra: "e1", sinMenu: null, sinHistorial: null, nulos: null }
          );
        },
      },
      {
        // Las marcas del menú para el reloj del motor: T0+5 (`_g`), T0+9 (`_t.protein`) y una de dos días por delante (más
        // de 24 h: no cuenta) → T0+9. Sin marcas, 0.
        nombre: "selloMaximoMenu: la más alta de _g y _t, sin las que van más de 24 h por delante",
        ejecutar: () => {
          const m = [{ ...hueco("a1"), _g: [T0 + 5, "g"], _t: { protein: [T0 + 9, "h"], "*": [T0 + 2 * DIA, "x"] } }, hueco("a2")];
          return comparar({ max: selloMaximoMenu(m, T0), sin: selloMaximoMenu(E0.slots, T0) }, { max: T0 + 9, sin: 0 });
        },
      },
    ],
  };
}

function grupoMenusOperaciones() {
  const t = (s) => T0 + s * 1000;
  return {
    grupo: "Menús (R4, S4a): las operaciones",
    casos: [
      {
        // Sin menú: g1 (t1) pone E1 con su `_g`, la entrada e1 en el historial y la lista vacía con el generatedAt de E1.
        // Repetida (el mismo sello) → hecha. Una más vieja (g0, t0,5, con E0) → hecha, y E0 no entra en el historial (D1).
        nombre: "generarMenu: pone el menú, la entrada y la lista; repetida o más vieja que el menú, hecha (sin entrar en el historial)",
        ejecutar: () => {
          const { e, resultados } = aplicar(inicial(), [gen("g1", E1, t(1)), gen("g1", E1, t(1)), gen("g0", E0, t(0.5))]);
          return comparar(
            {
              resultados, menu: ids(e[MK]), g: json(e[MK].map((s) => s._g)), historial: ids(e[HK]), marcasEnHistorial: "_g" in e[HK][0].slots[0],
              lista: json(e[D].listaCompra), selloLista: json(e[D]._sellos.listaCompra),
            },
            {
              resultados: "aplicada,hecha,hecha", menu: "b1,b2", g: json([[t(1), "g1"], [t(1), "g1"]]), historial: "e1", marcasEnHistorial: false,
              lista: json({ marcados: {}, generadoEn: E1.generatedAt }), selloLista: json([t(1), "g1"]),
            }
          );
        },
      },
      {
        // Nueve menús seguidos (e1…e9, cada uno más nuevo): la nueva va siempre la primera y el historial se queda en 8
        // (HISTORY_MAX), sin la más vieja (e1).
        nombre: "generarMenu: la entrada nueva la primera y el historial recortado a 8",
        ejecutar: () => {
          const entradas = [];
          for (let i = 1; i <= 9; i++) entradas.push(gen("g" + i, entradaMenu("e" + i, "s" + i + "a", "s" + i + "b", "2" + i), t(i)));
          const { e, resultados } = aplicar(inicial(), entradas);
          return comparar({ max: HISTORY_MAX, resultados, historial: ids(e[HK]), menu: ids(e[MK]) }, { max: 8, resultados: Array(9).fill("aplicada").join(","), historial: "e9,e8,e7,e6,e5,e4,e3,e2", menu: "s9a,s9b" });
        },
      },
      {
        // E1 (t1) y E2 (t2); deshacer d1 (t3, e2 → e1): el menú vuelve a b1,b2 con el `_g` de d1, el historial a [e1] y la
        // lista al generatedAt de E1. Repetida → hecha. Otro «deshacer e2 → e1» (d2, t4, del otro aparato) ya no encuentra e2
        // en el historial → hecha (ya deshecho; sin aviso: no es descartada).
        nombre: "deshacerMenu: vuelve al anterior; repetida, hecha; lo ya deshecho en el otro aparato, hecha y sin aviso",
        ejecutar: () => {
          const { e, resultados } = aplicar(inicial(), [gen("g1", E1, t(1)), gen("g2", E2, t(2)), desh("d1", "e2", "e1", t(3)), desh("d1", "e2", "e1", t(3)), desh("d2", "e2", "e1", t(4))]);
          return comparar(
            { resultados, menu: ids(e[MK]), g: json(e[MK][0]._g), historial: ids(e[HK]), lista: e[D].listaCompra.generadoEn },
            { resultados: "aplicada,aplicada,aplicada,hecha,hecha", menu: "b1,b2", g: json([t(3), "d1"]), historial: "e1", lista: E1.generatedAt }
          );
        },
      },
      {
        // Con E0 (t1) y E1 (t2) puestos: un deshacer de t1,5 es más viejo que el menú → hecha. Si otro aparato generó E2
        // (t2,5) sin que este lo viera, un deshacer de t3 «e1 → e0» gana, e1 sigue en el historial, pero el menú ya es e2 →
        // descartada (aviso de D-R4-2). Con el historial sin e0, deshacer e1 → e0 → descartada.
        nombre: "deshacerMenu: más vieja que el menú, hecha; el menú ya no es el que se quería deshacer, o falta el anterior, descartada",
        ejecutar: () => {
          const base = aplicar(inicial(), [gen("g0", E0, t(1)), gen("g1", E1, t(2))]).e;
          const vieja = aplicar(base, [desh("dx", "e1", "e0", t(1.5))]).resultados;
          const otro = aplicar(base, [gen("g2", E2, t(2.5)), desh("dy", "e1", "e0", t(3))]);
          const sinAnterior = aplicar({ ...base, [HK]: base[HK].filter((x) => x.id !== "e0") }, [desh("dz", "e1", "e0", t(3))]).resultados;
          return comparar({ vieja, otro: otro.resultados, menuOtro: ids(otro.e[MK]), sinAnterior }, { vieja: "hecha", otro: "aplicada,descartada", menuOtro: "c1,c2", sinAnterior: "descartada" });
        },
      },
      {
        // E1 puesto en t1. h1 (t2) protein 1,5 → aplicada. h0 (t1,5) protein 2: más nueva que el menú pero no que la ración →
        // hecha. h2 (t2,5) carbo 0,5 → aplicada. Restablecer t1 (t2,4): gana a «*» (no había); quita protein (su sello, t2,
        // es más viejo) y deja carbo (t2,5, más nuevo) → aplicada. h3 (t2,3) protein 3: gana a la ración (t2) pero no a «*»
        // (t2,4) → hecha. hx (t3) en un hueco que no está → descartada. Se genera E2 (t5): h4 (t4) sobre b1, que ya no está
        // pero es más vieja que el menú → hecha (no descartada).
        nombre: "editarHueco: un sello por ración, restablecer con «*», hueco que no está (descartada) y cambio más viejo que el menú (hecha)",
        ejecutar: () => {
          const { e, resultados } = aplicar(inicial(), [
            gen("g1", E1, t(1)), rac("h1", "b1", { protein: 1.5 }, t(2)), rac("h0", "b1", { protein: 2 }, t(1.5)), rac("h2", "b1", { carbo: 0.5 }, t(2.5)),
          ]);
          const tras = aplicar(e, [rac("t1", "b1", {}, t(2.4), true), rac("h3", "b1", { protein: 3 }, t(2.3)), rac("hx", "zz", { protein: 1 }, t(3))]);
          const final = aplicar(tras.e, [gen("g2", E2, t(5)), rac("h4", "b1", { protein: 1 }, t(4))]);
          return comparar(
            {
              antes: resultados, racionesAntes: canon(e[MK][0].raciones), tras: tras.resultados, racionesTras: canon(tras.e[MK][0].raciones),
              asterisco: json(tras.e[MK][0]._t["*"]), final: final.resultados, otroHueco: json(tras.e[MK][1].raciones || null),
            },
            {
              antes: "aplicada,aplicada,hecha,aplicada", racionesAntes: canon({ carbo: 0.5, protein: 1.5 }), tras: "aplicada,hecha,descartada",
              racionesTras: canon({ carbo: 0.5 }), asterisco: json([t(2.4), "t1"]), final: "aplicada,hecha", otroHueco: "null",
            }
          );
        },
      },
      {
        // E0 (t1) y E1 (t2); deshacer (t3) vuelve a poner E0: su hueco a1 existe otra vez, pero un cambio de raciones de t2,5
        // es anterior al menú puesto (t3) → hecha. Y una `generarMenu` de E1 con otro id de operación (t4), con e1 ya en el
        // historial: pone el menú pero no reescribe el historial (no está entre lo que cambia: el motor solo escribe eso).
        nombre: "Raciones más viejas que un menú vuelto a poner (con el hueco existiendo), y generar con la entrada ya en el historial",
        ejecutar: () => {
          const { e } = aplicar(inicial(), [gen("g0", E0, t(1)), gen("g1", E1, t(2)), desh("d1", "e1", "e0", t(3))]);
          const raciones = aplicar(e, [rac("h1", "a1", { protein: 2 }, t(2.5))]).resultados;
          const conE1 = { ...e, [HK]: [E1, ...e[HK]] };
          const r = aplicarOperacion(REG, gen("g9", E1, t(4)), congelar(conE1), T0 + DIA);
          return comparar(
            { raciones, resultado: r.resultado, menu: ids(r.estados[MK]), historialIntacto: r.estados[HK] === conE1[HK] },
            { raciones: "hecha", resultado: "aplicada", menu: "b1,b2", historialIntacto: true }
          );
        },
      },
      {
        // Repetidas con la foto de data-v1 aún sin llegar (revisión del código de S4b, S1): el menú ya es el de g1 (su `_g`)
        // pero data-v1 sigue con la lista de antes (G0, con el arroz tachado). Repetir g1 vuelve a poner la lista vacía de
        // E1 (aplicada, solo data-v1); con data-v1 ya al día (su sello), hecha. Igual deshacer (d1, que volvió a E0: la lista de E0).
        nombre: "generarMenu y deshacerMenu repetidas vuelven a poner la lista si lo que se ve aún no la tiene; si ya la tiene, hecha",
        ejecutar: () => {
          const tras = aplicar(inicial(), [gen("g1", E1, t(1))]).e;
          const fotoVieja = { ...tras, [D]: datosConLista() };
          const r1 = aplicarOperacion(REG, gen("g1", E1, t(1)), congelar(fotoVieja), T0 + DIA);
          const r2 = aplicarOperacion(REG, gen("g1", E1, t(1)), congelar(tras), T0 + DIA);
          const conD = aplicar(inicial(), [gen("g0", E0, t(1)), gen("g1", E1, t(2)), desh("d1", "e1", "e0", t(3))]).e;
          const r3 = aplicarOperacion(REG, desh("d1", "e1", "e0", t(3)), congelar({ ...conD, [D]: datosConLista() }), T0 + DIA);
          return comparar(
            { r1: `${r1.resultado}|${json(r1.estados[D].listaCompra)}|${r1.estados[MK] === fotoVieja[MK]}`, r2: r2.resultado, r3: `${r3.resultado}|${r3.estados[D].listaCompra.generadoEn}` },
            { r1: `aplicada|${json({ marcados: {}, generadoEn: E1.generatedAt })}|true`, r2: "hecha", r3: `aplicada|${E0.generatedAt}` }
          );
        },
      },
      {
        // La lista de data-v1 tiene un reinicio más nuevo (una `reiniciarLista` de una cola de antes de S4, t9): g1 (t1)
        // pone el menú y la entrada, pero no toca data-v1 (sigue GX, el mismo documento).
        nombre: "generarMenu con un reinicio de la lista más nuevo: el menú se pone y la lista se queda",
        ejecutar: () => {
          const d = datosConLista({ listaCompra: { marcados: { pan: true }, generadoEn: "GX" }, _sellos: { listaCompra: [t(9), "r9"] } });
          const { e, resultados } = aplicar(inicial(null, null, d), [gen("g1", E1, t(1))]);
          return comparar({ resultados, menu: ids(e[MK]), lista: e[D].listaCompra.generadoEn, mismo: e[D] === d || json(e[D]) === json(d) }, { resultados: "aplicada", menu: "b1,b2", lista: "GX", mismo: true });
        },
      },
      {
        // Un menú de antes de S4 (lista suelta sin marcas) con el historial [E1, E0]: la pantalla manda «e1 → e0» y se
        // aplica (sin `_g`, el menú es «hora 0»). Con un menú que no está en el historial, «Deshacer» va de la primera a la
        // segunda, como antes de S4.
        nombre: "Un menú de antes de S4: deshacer funciona por el primer hueco, o desde la primera del historial si no cuadra",
        ejecutar: () => {
          const o = opDeshacer("completo", E1.slots, [E1, E0]);
          const r = aplicar(inicial(E1.slots, [E1, E0]), [entrada("d1", o.nombre, o.args, t(1))]);
          const noCuadra = opDeshacer("completo", [hueco("zz")], [E1, E0]);
          return comparar(
            { args: json([o.args.idEntrada, o.args.idAnterior]), resultados: r.resultados, menu: ids(r.e[MK]), historial: ids(r.e[HK]), noCuadra: json([noCuadra.args.idEntrada, noCuadra.args.idAnterior]) },
            { args: json(["e1", "e0"]), resultados: "aplicada", menu: "a1,a2", historial: "e0", noCuadra: json(["e1", "e0"]) }
          );
        },
      },
    ],
  };
}

function grupoMenusPantallas() {
  return {
    grupo: "Menús (R4, S4a): lo que manda cada pantalla",
    casos: [
      {
        // opGenerar quita las marcas de los huecos que recibe; con un menú que no existe o sin huecos, nada. opDeshacer: del
        // menú actual (e1) a la siguiente (e0); sin siguiente, o sin menú, nada.
        nombre: "opGenerar y opDeshacer: sin marcas en lo que se manda; nada si no hay a dónde volver",
        ejecutar: () => {
          const g = opGenerar("completo", [{ ...hueco("a1"), _g: [1, "x"], _t: { protein: [1, "x"] } }], { id: "e9", generatedAt: "G9" });
          const conMarcas = E1.slots.map((s) => ({ ...s, _g: [T0, "g"] }));
          return comparar(
            {
              g: json(g), otro: json(opGenerar("otro", [hueco("a1")], { id: "e9", generatedAt: "G9" })), vacio: json(opGenerar("completo", [], { id: "e9", generatedAt: "G9" })),
              d: json(opDeshacer("completo", conMarcas, [E1, E0])), sinSiguiente: json(opDeshacer("completo", conMarcas, [E1])), sinMenu: json(opDeshacer("completo", null, [E1, E0])),
            },
            {
              g: json({ nombre: "generarMenu", args: { menu: "completo", entrada: { id: "e9", generatedAt: "G9", slots: [hueco("a1")] } } }), otro: "null", vacio: "null",
              d: json({ nombre: "deshacerMenu", args: { menu: "completo", idEntrada: "e1", idAnterior: "e0" } }), sinSiguiente: "null", sinMenu: "null",
            }
          );
        },
      },
      {
        // El hueco b1 tiene protein 1,5. El detalle manda el objeto entero: { protein 1,5, carbo 2 } → solo carbo; lo mismo
        // que hay → nada; {} → restablecer (todas); { carbo 2 } → carbo y quitar protein; un hueco que no se ve → nada; {} en un
        // hueco sin raciones → nada.
        nombre: "opHueco: solo las raciones que cambian; {} es restablecer; nada si no cambia o el hueco no se ve",
        ejecutar: () => {
          const m = [{ ...hueco("b1"), raciones: { protein: 1.5 } }, hueco("b2")];
          const h = (slot, raciones) => json(opHueco("completo", m, slot, { raciones }));
          const args = (x) => json({ nombre: "editarHueco", args: { menu: "completo", slotId: "b1", ...x } });
          return comparar(
            {
              una: h("b1", { protein: 1.5, carbo: 2 }), igual: h("b1", { protein: 1.5 }), todas: h("b1", {}), quitar: h("b1", { carbo: 2 }),
              otro: h("zz", { protein: 1 }), sinRaciones: h("b2", {}),
            },
            {
              una: args({ raciones: { carbo: 2 } }), igual: "null", todas: args({ raciones: {}, todas: true }), quitar: args({ raciones: { carbo: 2, protein: null } }),
              otro: "null", sinRaciones: "null",
            }
          );
        },
      },
      {
        // Compactar (`cubre`, logica/sincro-cola.js, con el registro de la app): «+» otra vez sobre la misma ración quita la
        // anterior; una {carbo} no quita una {carbo, protein} (se perdería protein); restablecer tras restablecer, sí; las del
        // simple no quitan las del completo (otra clave).
        nombre: "editarHueco se compacta por ración: la misma ración sí, una que cubre menos no, y el simple no toca el completo",
        ejecutar: () => {
          const r = (id, menu, raciones, creada, todas) => entrada(id, "editarHueco", { menu, slotId: "b1", raciones, ...(todas ? { todas: true } : {}) }, creada);
          const c = (n, v) => cubre(REG, n, v);
          return comparar(
            {
              misma: c(r("n", "completo", { carbo: 3 }, T0 + 2), r("v", "completo", { carbo: 2 }, T0 + 1)),
              menos: c(r("n", "completo", { carbo: 3 }, T0 + 2), r("v", "completo", { carbo: 2, protein: 1 }, T0 + 1)),
              todas: c(r("n", "completo", {}, T0 + 2, true), r("v", "completo", {}, T0 + 1, true)),
              otroMenu: c(r("n", "simple", { carbo: 3 }, T0 + 2), r("v", "completo", { carbo: 2 }, T0 + 1)),
            },
            { misma: true, menos: false, todas: true, otroMenu: false }
          );
        },
      },
      {
        // «Descargar mis datos» (ui/ajustes/exportar.js) lee cada menú con leerDocumento y lo pasa por menuParaExportar: un
        // menú roto (`siIlegible`, lista vacía) sale null; un historial con basura, []; lo que no existe, null y []; y con
        // marcas del motor, sinCamposTecnicos (lo que hace construirExportacion) no deja ni `_g` ni `_t`.
        nombre: "La exportación de los menús: roto → null, historial con basura → [], sin nada → null y [], sin campos técnicos",
        ejecutar: () => {
          const roto = menuParaExportar(leerDocumento(REG.clave(MK), MK, "{roto"), leerDocumento(REG.clave(HK), HK, JSON.stringify([1, null, { id: "x" }])));
          const conMarcas = E1.slots.map((s) => ({ ...s, _g: [T0, "g"], _t: { protein: [T0, "h"] }, raciones: { protein: 1.5 } }));
          const limpio = sinCamposTecnicos(menuParaExportar(conMarcas, [E1]));
          return comparar(
            { roto: json(roto), nada: json(menuParaExportar(null, null)), sinTecnicos: !/"_(g|t)"/.test(json(limpio)), raciones: json(limpio.menu[0].raciones) },
            { roto: json({ menu: null, historial: [] }), nada: json({ menu: null, historial: [] }), sinTecnicos: true, raciones: json({ protein: 1.5 }) }
          );
        },
      },
      {
        // `siIlegible` también en `motor.leer` (una clave que no se escucha se lee del servidor en una transacción): con la
        // definición de la clave de los menús en una clave de plantilla de prueba, un texto roto da [] y no «ilegible».
        nombre: "siIlegible en motor.leer: un menú roto leído del servidor da una lista vacía",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas("prueba:menu-1", "{roto");
          const registro = crearRegistro({ patrones: [{ patron: /^prueba:menu-[0-9]+$/, def: CLAVES_MENUS[MK] }] });
          const p = crearAparato(m, nube, { nombre: "a" }).pestana({ registro });
          p.motor.iniciar();
          await m.avanzar(0);
          const r = await p.motor.leer(["prueba:menu-1"]);
          return comparar({ valor: json(r.valores["prueba:menu-1"]), incompletas: r.incompletas.length }, { valor: "[]", incompletas: 0 });
        },
      },
      {
        // Las tres operaciones de los menús están en el registro de la app y tocan las claves de su menú: generar y deshacer,
        // el menú, el historial y data-v1; las raciones, solo el menú. Las del simple, las suyas.
        nombre: "El registro: las claves de cada operación de los menús",
        ejecutar: () => {
          const c = (op, args) => json(REG.clavesDe({ op, args }));
          const S = MENUS.simple;
          return comparar(
            {
              n: Object.keys(OPERACIONES_MENUS).length, claves: Object.keys(CLAVES_MENUS).length, generar: c("generarMenu", { menu: "completo" }),
              deshacerSimple: c("deshacerMenu", { menu: "simple" }), hueco: c("editarHueco", { menu: "completo" }), otro: c("generarMenu", { menu: "otro" }),
            },
            { n: 3, claves: 4, generar: json([MK, HK, D]), deshacerSimple: json([S.menu, S.historial, D]), hueco: json([MK]), otro: "null" }
          );
        },
      },
    ],
  };
}

function grupoMenusDosAparatos() {
  // Dos aparatos con la misma cuenta y el registro de la app. `docs`: lo que ya hay en la nube (texto o valor).
  async function dos(docs = {}) {
    const m = crearMundo();
    const nube = crearNube(m);
    const todos = { [D]: datosConLista(), ...docs };
    for (const [clave, v] of Object.entries(todos)) if (v !== undefined) nube.escribirACiegas(clave, typeof v === "string" ? v : JSON.stringify(v));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const claves = [D, MK, HK];
    const a = await abrir(m, A, { registro: REG }, claves);
    const b = await abrir(m, B, { registro: REG }, claves);
    return { m, nube, A, B, a, b };
  }
  const hacer = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
  const avisos = (p) => p.avisos.map((x) => `${x.tipo}:${x.op}`).join(",");
  const generar = (p, ent) => hacer(p, opGenerar("completo", ent.slots, { id: ent.id, generatedAt: ent.generatedAt }));
  const deshacer = (p) => hacer(p, opDeshacer("completo", p.motor.valor(MK), p.motor.valor(HK)));
  return {
    grupo: "Menús (R4, S4a): la app con dos aparatos",
    casos: [
      {
        // A genera E1: B ve el menú, el historial y la lista reiniciada sin recargar; una sola transacción (menú, historial
        // y data-v1) y las colas vacías.
        nombre: "Generar en uno y verlo en el otro sin recargar (menú, historial y lista)",
        ejecutar: async () => {
          const { m, nube, a, b } = await dos();
          const r = generar(a, E1);
          await m.avanzar(10000);
          return comparar(
            { r, b: `${ids(b.motor.valor(MK))}|${ids(b.motor.valor(HK))}|${b.motor.valor(D).listaCompra.generadoEn}`, nube: ids(nube.doc(MK)), transacciones: nube.llamadas, colas: estadosCola(a) + estadosCola(b) },
            { r: "aplicada", b: `b1,b2|e1|${E1.generatedAt}`, nube: "b1,b2", transacciones: 1, colas: "" }
          );
        },
      },
      {
        // §2 del diseño (la primera fila): en la nube, E0. A no recibe sus fotos (retenidas): genera E1, que sale y queda
        // confirmada esperando la foto, y lo deshace (e1 → e0), que también sale. Al llegar las fotos (el menú de E0 con el `_g`
        // del deshacer y el historial [e0]), aplicar `generarMenu` E1 sobre ellas ya no cambia nada (más vieja que el menú): sale
        // de la cola, también pasados los 3 minutos en que una confirmada que sigue cambiando algo se vuelve a enviar. E1 no
        // vuelve al historial.
        nombre: "La confirmada de un menú ya deshecho sale de la cola y no vuelve a meterlo en el historial",
        ejecutar: async () => {
          const { m, nube, A, a } = await dos({ [MK]: E0.slots, [HK]: [E0] });
          A.retenerFotos = true;
          const r1 = generar(a, E1);
          await m.avanzar(5000);
          const r2 = deshacer(a);
          await m.avanzar(5000);
          A.soltarFotos();
          await m.avanzar(4 * MIN);
          return comparar(
            { r: `${r1},${r2}`, menu: ids(nube.doc(MK)), historial: ids(nube.doc(HK)), cola: estadosCola(a), ve: ids(a.motor.valor(HK)) },
            { r: "aplicada,aplicada", menu: "a1,a2", historial: "e0", cola: "", ve: "e0" }
          );
        },
      },
      {
        // En la nube, E0. B, sin conexión, genera EB; un minuto después A genera EA (con red). Al volver la red, el de B es
        // más viejo que el menú: hecha, sin entrar en el historial (D1). Queda EA en los dos, historial [ea, e0], sin avisos.
        nombre: "Los dos generan sin verse: se queda el más nuevo y el otro no entra en el historial",
        ejecutar: async () => {
          const EA = entradaMenu("ea", "x1", "x2", "23");
          const EB = entradaMenu("eb", "y1", "y2", "23");
          const { m, nube, B, a, b } = await dos({ [MK]: E0.slots, [HK]: [E0] });
          B.desconectar();
          generar(b, EB);
          await m.avanzar(MIN);
          generar(a, EA);
          await m.avanzar(10000);
          B.conectar();
          await m.avanzar(10000);
          return comparar(
            { nube: `${ids(nube.doc(MK))}|${ids(nube.doc(HK))}`, b: `${ids(b.motor.valor(MK))}|${ids(b.motor.valor(HK))}`, colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { nube: "x1,x2|ea,e0", b: "x1,x2|ea,e0", colas: "", avisos: "" }
          );
        },
      },
      {
        // En la nube, E1 con el historial [E1, E0]. B se queda sin conexión. A deshace (e1 → e0, con red). Un minuto después
        // B, sin haberlo visto, también: su operación es **más nueva** que la de A, así que gana al `_g` del menú, pero ya no
        // encuentra e1 en el historial → hecha (ya deshecho), sin aviso (M2 de la revisión del diseño).
        nombre: "Los dos deshacen sin verse: el segundo, más nuevo, da hecha y no sale ningún aviso",
        ejecutar: async () => {
          const { m, nube, B, a, b } = await dos({ [MK]: E1.slots, [HK]: [E1, E0] });
          B.desconectar();
          const ra = deshacer(a);
          await m.avanzar(MIN);
          const rb = deshacer(b);
          await m.avanzar(10000);
          B.conectar();
          await m.avanzar(10000);
          return comparar(
            { r: `${ra},${rb}`, nube: `${ids(nube.doc(MK))}|${ids(nube.doc(HK))}`, avisos: avisos(a) + avisos(b), colas: estadosCola(a) + estadosCola(b) },
            { r: "aplicada,aplicada", nube: "a1,a2|e0", avisos: "", colas: "" }
          );
        },
      },
      {
        // En la nube, E1 con [E1, E0]. A, sin conexión. B genera E2 (con red). Un minuto después, A (que no ha visto E2)
        // deshace e1 → e0: al volver la red gana al `_g` de E2 (es más nueva), e1 sigue en el historial, pero el menú ya es
        // e2 → descartada, con el aviso en A. Queda E2, historial [e2, e1, e0].
        nombre: "Deshacer sin ver un menú generado antes en el otro aparato: descartada, con el aviso",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos({ [MK]: E1.slots, [HK]: [E1, E0] });
          A.desconectar();
          generar(b, E2);
          await m.avanzar(MIN);
          deshacer(a);
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { nube: `${ids(nube.doc(MK))}|${ids(nube.doc(HK))}`, avisos: avisos(a) + "/" + avisos(b), colas: estadosCola(a) + estadosCola(b) },
            { nube: "c1,c2|e2,e1,e0", avisos: "descartada:deshacerMenu/", colas: "" }
          );
        },
      },
      {
        // En la nube, E1 (lista suelta, sin marcas). A, sin conexión, pone carbo 2 en b1; B pone protein 1,5 en b1. Al volver
        // la red se quedan las dos (un sello por ración).
        nombre: "Raciones del mismo hueco en los dos sin verse: se quedan las dos",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos({ [MK]: E1.slots, [HK]: [E1] });
          A.desconectar();
          hacer(a, opHueco("completo", a.motor.valor(MK), "b1", { raciones: { carbo: 2 } }));
          hacer(b, opHueco("completo", b.motor.valor(MK), "b1", { raciones: { protein: 1.5 } }));
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { nube: canon(nube.doc(MK)[0].raciones), a: canon(a.motor.valor(MK)[0].raciones), colas: estadosCola(a) + estadosCola(b) },
            { nube: canon({ carbo: 2, protein: 1.5 }), a: canon({ carbo: 2, protein: 1.5 }), colas: "" }
          );
        },
      },
      {
        // Un menú con el JSON roto en la nube: la app abre (el motor lo da vacío, `siIlegible`) y generar escribe encima. Un
        // menú de una versión más nueva de la app sí bloquea: cargar da el error de versión mayor.
        nombre: "Un menú dañado no bloquea la app y generar escribe encima; uno de una versión más nueva sí bloquea",
        ejecutar: async () => {
          const { m, nube, a } = await dos({ [MK]: "{roto" });
          const vio = json(a.motor.valor(MK));
          generar(a, E1);
          await m.avanzar(10000);
          const m2 = crearMundo();
          const nube2 = crearNube(m2);
          nube2.escribirACiegas(MK, JSON.stringify({ version: 2, slots: [] }));
          const p = crearAparato(m2, nube2, { nombre: "c" }).pestana({ registro: REG });
          p.motor.iniciar();
          await m2.avanzar(0);
          const mayor = await resultadoDe(p.motor.cargar(MK));
          return comparar({ vio, nube: ids(nube.doc(MK)), mayor }, { vio: "[]", nube: "b1,b2", mayor: "versionMayor" });
        },
      },
    ],
  };
}
