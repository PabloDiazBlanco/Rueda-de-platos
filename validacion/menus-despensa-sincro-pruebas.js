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
import { menuParaExportar, sinCamposTecnicos, despensaParaExportar } from "exportacion";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import { claveMesComidas } from "comidas-meses";
import {
  MENUS, CLAVES_MENUS, OPERACIONES_MENUS, HISTORY_MAX, migrarMenu, migrarHistorial, entradaActual, selloMaximoMenu,
  opGenerar, opDeshacer, opHueco,
} from "menu-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { despensaVacia } from "despensa";
import {
  CLAVE_DESPENSA, migrarDespensaMotor, podarDespensa, selloMaximoDespensa, opAnadir, opEditar, opFicha, opQuitar, opComprar,
  opDesComprar, opLimpieza, opComidaConDespensa,
} from "despensa-operaciones";
import { comparar, json, T0, MIN, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, resultadoDe, canon } from "./sincro-pruebas.js";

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
  return [
    grupoMenusMigracion(), grupoMenusOperaciones(), grupoMenusPantallas(), grupoMenusDosAparatos(),
    grupoDespensaMigracion(), grupoDespensaCantidades(), grupoDespensaCompras(), grupoDespensaDosClaves(), grupoDespensaPantallas(), grupoDespensaDosAparatos(),
    grupoDespensaRonda1(), grupoDespensaDosAparatosRonda1(),
  ];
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
        // Las cuatro operaciones de los menús están en el registro de la app y tocan las claves de su menú: generar y deshacer,
        // el menú, el historial y data-v1; la fecha, los dos primeros; las raciones, solo el menú. Las del simple, las suyas.
        nombre: "El registro: las claves de cada operación de los menús",
        ejecutar: () => {
          const c = (op, args) => json(REG.clavesDe({ op, args }));
          const S = MENUS.simple;
          return comparar(
            {
              n: Object.keys(OPERACIONES_MENUS).length, claves: Object.keys(CLAVES_MENUS).length, generar: c("generarMenu", { menu: "completo" }),
              deshacerSimple: c("deshacerMenu", { menu: "simple" }), hueco: c("editarHueco", { menu: "completo" }), fecha: c("ponerInicioMenu", { menu: "completo" }), otro: c("generarMenu", { menu: "otro" }),
            },
            { n: 4, claves: 4, generar: json([MK, HK, D]), fecha: json([MK, HK]), deshacerSimple: json([S.menu, S.historial, D]), hueco: json([MK]), otro: "null" }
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

// ==================== S4b: la despensa ====================

const PK = CLAVE_DESPENSA;
const AR = "f_arroz_basmati"; // carbohidratos: va a la despensa por defecto y con cantidad
const PA = "f_pasta";
const F = "2026-11-29";
const s = (min) => T0 + min * MIN; // horas de las operaciones, en minutos desde T0
// Desde R4 · S5b, marcar y desmarcar una comida tocan también el mes de su fecha (noviembre de 2026, sin documento en estos
// casos), así que lo que se aplica lo lleva. Una cuenta nueva (`datosNuevos()`) está en la versión 2: la marca va al mes, y la
// despensa se comporta igual (es lo que miran estos casos). Los que parten de una comida marcada antes de S5 (una marca con su
// sello en data-v1) usan `datosV1`, como era data-v1 hasta entonces: la marca, en data-v1.
const KMP = claveMesComidas("2026-11");
const datosV1 = () => ({ ...datosNuevos(), version: 1, comidasCompletadas: {} });
const it = (id, gramos, zona = "nevera", foodId = AR) => ({ id, foodId, zona, gramos });
const desp = (items, extra = {}) => ({ ...despensaVacia(), items, ...extra });
const estP = (P, datos = datosNuevos()) => ({ [PK]: P, [D]: datos, [KMP]: null });
const g = (e, id) => {
  const i = e[PK] && e[PK].items.find((x) => x.id === id);
  return i ? i.gramos : "—";
};
const rec = (id, item, gramos, creada) => entrada(id, "editarArticulo", { id: item, cambios: { gramos }, fecha: F }, creada);
const COMIDA = { hecha: true, slotId: "s1" };
const com = (id, gramos, creada, desde = null, foodId = AR) =>
  entrada(id, "ponerComidaConDespensa", { fecha: F, tipo: "Comida", registro: { ...COMIDA, n: gramos }, descuento: { slotId: "s1", necesidades: [{ foodId, gramos }] }, desde }, creada);
const qcom = (id, creada) => entrada(id, "quitarComidaConDespensa", { fecha: F, tipo: "Comida" }, creada);
const pdesp = (id, nombre, args, creada) => entrada(id, nombre, { fecha: F, ...args }, creada);
const ambos = (P, a, b) => [aplicar(estP(P), a), aplicar(estP(P), b)];

function grupoDespensaMigracion() {
  return {
    grupo: "Despensa (R4, S4b): la migración y las marcas",
    casos: [
      {
        // Una entrada sin id recibe uno derivado («i_…»), el mismo las dos veces (determinista, sin uid()); no se le pone
        // `actualizado` (sin `hoy`); se conservan `_sellos` y `_aplicadas`. Una versión mayor lanza con la clave; lo que no es
        // un objeto, una despensa vacía.
        nombre: "migrarDespensaMotor: determinista, sin `hoy`, conserva lo técnico; versión mayor con su clave",
        ejecutar: () => {
          const g1 = { version: 1, items: [{ foodId: AR, zona: "nevera", gramos: 200 }], _sellos: { a: [1, "x"] }, _aplicadas: [["o", [1, "o"], null, 0]] };
          const m1 = migrarDespensaMotor(g1);
          const m2 = migrarDespensaMotor(g1);
          let mayor = "no";
          try {
            migrarDespensaMotor({ version: 2, items: [] });
          } catch (e) {
            mayor = e.versionMayor ? e.info.clave : "otro";
          }
          return comparar(
            { id: /^i_[0-9a-z]+$/.test(m1.items[0].id), igual: m1.items[0].id === m2.items[0].id, actualizado: "actualizado" in m1.items[0], tecnicos: !!m1._sellos && m1._aplicadas.length, mayor, vacia: json(migrarDespensaMotor([1])) },
            { id: true, igual: true, actualizado: false, tecnicos: 1, mayor: PK, vacia: json(despensaVacia()) }
          );
        },
      },
      {
        // 305 movimientos → la poda deja los 300 últimos (el primero que queda es el sexto, f5). Con 300, el mismo documento.
        // selloMaximo: `_sellos` hasta T0+5, una fila de T0+9 y otra dos días por delante (no cuenta) → T0+9.
        nombre: "podarDespensa recorta _aplicadas a 300 por número; selloMaximoDespensa mira también los movimientos",
        ejecutar: () => {
          const filas = (n) => Array.from({ length: n }, (_, i) => ["f" + i, [T0, "f" + i], null, 0]);
          const P = desp([], { _aplicadas: filas(305) });
          const podado = podarDespensa(P, T0);
          const igual = desp([], { _aplicadas: filas(300) });
          const conSellos = desp([], { _sellos: { a: [T0 + 5, "a"] }, _aplicadas: [["x", [T0 + 9, "x"], null, 0], ["y", [T0 + 2 * DIA, "y"], null, 0]] });
          return comparar(
            { n: podado._aplicadas.length, primero: podado._aplicadas[0][0], mismo: podarDespensa(igual, T0) === igual, max: selloMaximoDespensa(conSellos, T0) },
            { n: 300, primero: "f5", mismo: true, max: T0 + 9 }
          );
        },
      },
    ],
  };
}

function grupoDespensaCantidades() {
  return {
    grupo: "Despensa (R4, S4b): recuentos y movimientos",
    casos: [
      {
        // x 500. Recuento 300 a las 10:00 y una comida de 80 g a las 10:30. Recuento primero: 300 y la comida (posterior)
        // descuenta: 220. Comida primero: 420; el recuento pone 300 más los movimientos posteriores a él (−80): 220.
        // Comida a las 9:00 y recuento a las 10:00: el recuento ya la incluía: 300 en los dos órdenes.
        nombre: "Recuento y descuento en los dos órdenes: 220 si la comida es posterior, 300 si es anterior (reglas 1 y 4)",
        ejecutar: () => {
          const P = desp([it("x", 500)]);
          const [a1, a2] = ambos(P, [rec("r", "x", 300, s(10)), com("d", 80, s(10.5))], [com("d", 80, s(10.5)), rec("r", "x", 300, s(10))]);
          const [b1, b2] = ambos(P, [com("d", 80, s(9)), rec("r", "x", 300, s(10))], [rec("r", "x", 300, s(10)), com("d", 80, s(9))]);
          return comparar({ a: `${g(a1.e, "x")},${g(a2.e, "x")}`, b: `${g(b1.e, "x")},${g(b2.e, "x")}`, r: a1.resultados }, { a: "220,220", b: "300,300", r: "aplicada,aplicada" });
        },
      },
      {
        // I1 de la revisión del diseño: x (nevera) 80 y y (despensa) 500. La comida de las 13:00 (80 g) y, a las 13:30, x
        // recontada a 0 (se acabó con esa comida) o quitada (R2-M4). En los dos órdenes, x 0 (o quitada) e y 500: la comida no
        // vuelve a descontar de y. Antes del arreglo, el reparto (que salta las entradas a 0) la sacaba de y: 420.
        nombre: "Por alimento: una entrada recontada a 0 o quitada después de comer no hace descontar de otra (I1, R2-M4)",
        ejecutar: () => {
          const P = desp([it("x", 80, "nevera"), it("y", 500, "despensa")]);
          const quitar = pdesp("q", "quitarArticulo", { id: "x" }, s(13.5));
          const [r1, r2] = ambos(P, [rec("r", "x", 0, s(13.5)), com("d", 80, s(13))], [com("d", 80, s(13)), rec("r", "x", 0, s(13.5))]);
          const [q1, q2] = ambos(P, [quitar, com("d", 80, s(13))], [com("d", 80, s(13)), quitar]);
          const v = (x) => `${g(x.e, "x")}|${g(x.e, "y")}`;
          return comparar({ recontada: `${v(r1)},${v(r2)}`, quitada: `${v(q1)},${v(q2)}` }, { recontada: "0|500,0|500", quitada: "—|500,—|500" });
        },
      },
      {
        // R2-S1: x (nevera) 50 e y (despensa) 500; comida de 80 g a las 13:00; x recontada a 0 a las 13:30. Comida primero:
        // 50 de x y 30 de y, y el recuento deja x en 0: 0|470 (lo correcto). Recuento primero: se salta el arroz entero: 0|500
        // (de menos). Con varias entradas, depende del orden (límite conocido).
        nombre: "Un descuento repartido entre dos entradas depende del orden: 0|470 o 0|500 (R2-S1)",
        ejecutar: () => {
          const P = desp([it("x", 50, "nevera"), it("y", 500, "despensa")]);
          const [r1, r2] = ambos(P, [com("d", 80, s(13)), rec("r", "x", 0, s(13.5))], [rec("r", "x", 0, s(13.5)), com("d", 80, s(13))]);
          return comparar({ v: `${g(r1.e, "x")}|${g(r1.e, "y")},${g(r2.e, "x")}|${g(r2.e, "y")}` }, { v: "0|470,0|500" });
        },
      },
      {
        // x 500. «Hecha» a las 13:00 (−80), recuento a las 14:00 (300) y desmarcar a las 15:00: no se devuelve (el recuento
        // ya daba por comido el arroz): 300. Con el recuento llegando el último (desmarcar antes de verlo): la devolución +80
        // lleva la hora de la comida (13:00), así que el recuento no se la suma: 300 (R2-M1).
        nombre: "Marcar, recontar y desmarcar: 300 en los dos órdenes; la devolución lleva la hora de la comida (R2-M1)",
        ejecutar: () => {
          const P = desp([it("x", 500)]);
          const [a, b] = ambos(P, [com("d", 80, s(13)), rec("r", "x", 300, s(14)), qcom("q", s(15))], [com("d", 80, s(13)), qcom("q", s(15)), rec("r", "x", 300, s(14))]);
          return comparar({ v: `${g(a.e, "x")},${g(b.e, "x")}`, consumo: json(a.e[PK].consumos) }, { v: "300,300", consumo: "{}" });
        },
      },
      {
        // R2-M2: «Hecha» 13:00 (−80), recuento 14:00 (300), «Cambié algo» 15:00 (se comieron 60, `desde` = la comida de las
        // 13:00). Sin compactar: 300. Compactada (solo «Cambié algo», con el `desde` que se veía), con el recuento antes o
        // después: 300. Sin `desde` (la hora propia, 15:00) daría 240: se comprueba también.
        nombre: "«Cambié algo» después de un recuento: 300 con la cola compactada o sin compactar; sin `desde`, 240 (R2-M2)",
        ejecutar: () => {
          const P = desp([it("x", 500)]);
          const desde = [s(13), "d1"];
          const sin = aplicar(estP(P), [com("d1", 80, s(13)), rec("r", "x", 300, s(14)), com("d2", 60, s(15), desde)]);
          const [c1, c2] = ambos(P, [rec("r", "x", 300, s(14)), com("d2", 60, s(15), desde)], [com("d2", 60, s(15), desde), rec("r", "x", 300, s(14))]);
          const sinDesde = aplicar(estP(P), [com("d1", 80, s(13)), rec("r", "x", 300, s(14)), com("d2", 60, s(15))]);
          return comparar({ v: `${g(sin.e, "x")},${g(c1.e, "x")},${g(c2.e, "x")}`, sinDesde: g(sinDesde.e, "x") }, { v: "300,300,300", sinDesde: 240 });
        },
      },
      {
        // Dos «añadir arroz» (500 g a la despensa) sin verse: el primero crea n1; el segundo encuentra n1 al aplicarse y le
        // suma: 1000 en una entrada. Repetidos (respuesta perdida): hechas. Crear no es un recuento (regla 6): el segundo,
        // aunque sea de las 1:00 y n1 se creara a las 2:00, se suma.
        nombre: "Dos «añadir arroz» sin verse cuentan los dos (una entrada, 1000 g); repetidos, hechas (R3-I2, regla 6)",
        ejecutar: () => {
          const an = (id, idNuevo, creada) => pdesp(id, "anadirArticulo", { foodId: AR, zona: "despensa", conCantidad: true, gramos: 500, idNuevo }, creada);
          const { e, resultados } = aplicar(estP(desp([])), [an("a2", "n2", s(2)), an("a1", "n1", s(1)), an("a1", "n1", s(1)), an("a2", "n2", s(2))]);
          return comparar({ resultados, items: e[PK].items.map((i) => `${i.id}:${i.gramos}`).join(",") }, { resultados: "aplicada,aplicada,hecha,hecha", items: "n2:1000" });
        },
      },
      {
        // Un movimiento (+50) que llega con cinco días de retraso a una despensa con 300 movimientos: se aplica (350), la poda
        // por número deja 300 con el suyo el último, y repetido tras una respuesta perdida da hecha: no suma dos veces. Con
        // una poda por edad se habría quitado al escribirlo.
        nombre: "Un movimiento que llega días tarde y se repite no suma dos veces (poda por número)",
        ejecutar: () => {
          const filas = Array.from({ length: 300 }, (_, i) => ["f" + i, [T0, "f" + i], null, 0]);
          const P = desp([it("x", 300)], { _aplicadas: filas });
          const m = pdesp("m", "moverArticulo", { id: "x", gramos: 50 }, T0 - 5 * DIA);
          const r1 = aplicar(estP(P), [m]);
          const podado = podarDespensa(r1.e[PK], T0 + DIA);
          const r2 = aplicar(estP(podado), [m]);
          return comparar({ r: `${r1.resultados}|${podado._aplicadas.length}|${podado._aplicadas[299][0]}|${r2.resultados}|${g(r2.e, "x")}` }, { r: "aplicada|300|m|hecha|350" });
        },
      },
      {
        // M6 de la revisión del diseño: una fila de +500 de un aparato con la hora tres días por delante. Un recuento de 300
        // no se la vuelve a sumar (cuenta como hora 0): 300. (Si contara, saldrían 800 en cada recuento hasta que la hora real
        // la alcanzara.)
        nombre: "Un movimiento con la hora más de 24 h por delante no se vuelve a sumar al recontar (M6)",
        ejecutar: () => {
          const P = desp([it("x", 800)], { _aplicadas: [["m", [T0 + 3 * DIA, "m"], "x", 500]] });
          return comparar({ x: g(aplicar(estP(P), [rec("r", "x", 300, s(1))], s(1)).e, "x") }, { x: 300 });
        },
      },
      {
        // M5 de la revisión del diseño: los botones de la ficha son un movimiento. x 300; −50 a las 14:00 (250) y llega
        // después la comida de las 13:00 (−80): 170. Con un recuento de 250 a las 14:00, la comida (anterior) se saltaría.
        nombre: "Los botones de la ficha (moverArticulo) no borran un descuento que llega tarde: 170 (M5)",
        ejecutar: () => {
          const P = desp([it("x", 300)]);
          return comparar({ x: g(aplicar(estP(P), [pdesp("m", "moverArticulo", { id: "x", gramos: -50 }, s(14)), com("d", 80, s(13))]).e, "x") }, { x: 170 });
        },
      },
      {
        // x (nevera, 200) pasa a la despensa, donde ya está y (300): se juntan (x fuera con su sello, y 500). Repetida tras
        // una respuesta perdida: x ya no está, pero la quitó esta misma operación → hecha, sin aviso (M3).
        nombre: "Juntar al cambiar de zona y su respuesta perdida: hecha, sin aviso (M3)",
        ejecutar: () => {
          const P = desp([it("x", 200, "nevera"), it("y", 300, "despensa")]);
          const z = pdesp("z", "editarArticulo", { id: "x", cambios: { zona: "despensa" } }, s(1));
          const { e, resultados } = aplicar(estP(P), [z, z]);
          return comparar({ resultados, items: e[PK].items.map((i) => `${i.id}:${i.gramos}`).join(","), sello: !!e[PK]._sellos["items.x"] }, { resultados: "aplicada,hecha", items: "y:500", sello: true });
        },
      },
    ],
  };
}

function grupoDespensaCompras() {
  const conf = (menu, creada) => pdesp("c" + creada, "confirmarMenu", { menuId: menu, slotIds: [menu], hoy: F }, creada);
  const compra = (id, confirmado, creada) => pdesp(id, "comprar", { fila: { key: AR, foodId: AR, sinCantidad: false, comprar: 500 }, zona: "despensa", confirmado }, creada);
  const descompra = (id, confirmado, creada) => pdesp(id, "desComprar", { key: AR, confirmado }, creada);
  const conCompraDeB = () => desp([it("x", 800, "despensa")], { menuConfirmadoId: "m2", compras: { [AR]: { itemId: "x", delta: 500, creado: false, _t: [s(4), "b"] } }, _sellos: { [`compras.${AR}`]: [s(4), "b"], compras: [s(3), "c"], menuConfirmadoId: [s(3), "c"] } });
  return {
    grupo: "Despensa (R4, S4b): la compra, la confirmación y la limpieza",
    casos: [
      {
        // D3: x 300 con el menú m1 confirmado. Un tachado sin red de la lista de m1 (a las 3) llega después de que el otro
        // aparato confirmara m2 (a las 5): el arroz entra en casa (800) sin tachar nada en la lista nueva.
        nombre: "Tachar en una lista que ya no está: lo comprado entra en casa sin tachar nada (D3)",
        ejecutar: () => {
          const P = desp([it("x", 300, "despensa")], { menuConfirmadoId: "m1" });
          const { e, resultados } = aplicar(estP(P), [conf("m2", s(5)), compra("a", "m1", s(3))]);
          return comparar({ resultados, x: g(e, "x"), compras: json(e[PK].compras) }, { resultados: "aplicada,aplicada", x: 800, compras: "{}" });
        },
      },
      {
        // S2 del diseño: B confirmó m2 y tachó el arroz (a las 4: x 800 y la fila). El tachado de A en la lista de m1, más
        // nuevo (a las 5), ve la fila ya tachada: hecha, una sola compra (800).
        nombre: "Tachar el mismo alimento en la lista vieja y en la nueva: una sola compra",
        ejecutar: () => {
          const { e, resultados } = aplicar(estP(conCompraDeB()), [compra("a", "m1", s(5))]);
          return comparar({ resultados, x: g(e, "x") }, { resultados: "hecha", x: 800 });
        },
      },
      {
        // M7 y R2-M3: destachar el arroz en la lista de m1 (A, a las 5) con m2 confirmado. Con la compra de B ya hecha: hecha,
        // y no la deshace (800). Si llega antes que el tachado de B (a las 4): hecha **sin sellar**, así que el tachado de B
        // entra después (300 → 800, con su fila).
        nombre: "Destachar en una lista que ya no es la de ahora: hecha, sin tocar el stock ni bloquear la lista nueva (M7, R2-M3)",
        ejecutar: () => {
          const r1 = aplicar(estP(conCompraDeB()), [descompra("a", "m1", s(5))]);
          const antesDeB = desp([it("x", 300, "despensa")], { menuConfirmadoId: "m2", _sellos: { compras: [s(3), "c"], menuConfirmadoId: [s(3), "c"] } });
          const r2 = aplicar(estP(antesDeB), [descompra("a", "m1", s(5)), compra("b", "m2", s(4))]);
          return comparar({ r1: `${r1.resultados}|${g(r1.e, "x")}`, r2: `${r2.resultados}|${g(r2.e, "x")}|${Object.keys(r2.e[PK].compras).join(",")}` }, { r1: "hecha|800", r2: `hecha,aplicada|800|${AR}` });
        },
      },
      {
        // m1 confirmado (sello a la 1) con una fila tachada. Confirmar m1 otra vez (a las 3): solo sella (la fila se queda).
        // «Quitar la confirmación» de las 2, que llega después: hecha (la de las 3 es más nueva). Sigue m1 con su fila.
        nombre: "Confirmar el confirmado solo sella; una «quitar confirmación» más vieja que llega después no gana",
        ejecutar: () => {
          const P = desp([it("x", 800, "despensa")], { menuConfirmadoId: "m1", compras: { [AR]: { itemId: "x", delta: 500, creado: false } }, _sellos: { menuConfirmadoId: [s(1), "c"] } });
          const { e, resultados } = aplicar(estP(P), [conf("m1", s(3)), pdesp("q", "quitarConfirmacion", {}, s(2))]);
          return comparar({ resultados, conf: e[PK].menuConfirmadoId, filas: Object.keys(e[PK].compras).length }, { resultados: "aplicada,hecha", conf: "m1", filas: 1 });
        },
      },
      {
        // Limpieza: añadir «Lejía» (l1), tacharla (pon true), la misma repetida (hecha), vaciar las compradas que se veían
        // ([l1]: fuera) y tacharla otra vez (ya no está: descartada).
        nombre: "La lista de limpieza: «pon» en vez de alternar, vaciar lo que se veía comprado",
        ejecutar: () => {
          const pon = pdesp("p", "ponerLimpieza", { id: "l1", comprado: true }, s(2));
          const { e, resultados } = aplicar(estP(desp([])), [
            pdesp("a", "anadirLimpieza", { id: "l1", nombre: "  Lejía " }, s(1)), pon, pon,
            pdesp("v", "quitarLimpiezaComprada", { ids: ["l1"] }, s(3)), pdesp("p2", "ponerLimpieza", { id: "l1", comprado: false }, s(4)),
          ]);
          return comparar({ resultados, n: e[PK].limpieza.length }, { resultados: "aplicada,aplicada,hecha,aplicada,descartada", n: 0 });
        },
      },
    ],
  };
}

function grupoDespensaDosClaves() {
  return {
    grupo: "Despensa (R4, S4b): marcar una comida y borrar un alimento (data-v1 y la despensa a la vez)",
    casos: [
      {
        // La comida tiene un «quitar» de las 20:00 (sello en data-v1). Una marca atrasada de las 10:00 con descuento pierde:
        // hecha, y la despensa no se descuenta (x 500). Nunca queda descontada una comida no marcada.
        nombre: "Una marca atrasada que pierde contra un «quitar» más nuevo no descuenta la despensa",
        ejecutar: () => {
          const datos = { ...datosV1(), _sellos: { [`comidas.${F}.Comida`]: [s(20), "q"] } };
          const { e, resultados } = aplicar(estP(desp([it("x", 500)]), datos), [com("d", 80, s(10))]);
          return comparar({ resultados, x: g(e, "x") }, { resultados: "hecha", x: 500 });
        },
      },
      {
        // La pantalla no ve el consumo (aún no ha llegado su foto) pero sí la marca: manda igualmente la que toca las dos
        // claves. En el servidor, con el consumo de 80 g de x (420), desmarcar lo devuelve: 500.
        nombre: "Desmarcar sin ver el consumo: se manda la de dos claves y en el servidor se devuelve",
        ejecutar: () => {
          const conMarca = { ...datosV1(), comidasCompletadas: { [F]: { Comida: COMIDA } }, _sellos: { [`comidas.${F}.Comida`]: [s(10), "d"] } };
          const o = opComidaConDespensa(conMarca, desp([it("x", 500)]), null, { fecha: F, tipo: "Comida", registro: null });
          const servidor = desp([it("x", 420)], { consumos: { [F]: { Comida: { slotId: "s1", items: [{ itemId: "x", foodId: AR, zona: "nevera", gramos: 80 }], _t: [s(10), "d"] } } } });
          const { e } = aplicar(estP(servidor, conMarca), [entrada("q", o.nombre, o.args, s(12))]);
          return comparar({ op: o.nombre, x: g(e, "x"), consumos: json(e[PK].consumos) }, { op: "quitarComidaConDespensa", x: 500, consumos: "{}" });
        },
      },
      {
        // Compactar (`cubre`): «Cambié algo» quita la «Hecha» pendiente de la misma comida; desmarcar quita la marca.
        nombre: "Compactar: «Cambié algo» sobre «Hecha» y desmarcar sobre marcar",
        ejecutar: () => comparar(
          { cambie: cubre(REG, com("d2", 60, s(15)), com("d1", 80, s(13))), desmarcar: cubre(REG, qcom("q", s(14)), com("d1", 80, s(13))), otra: cubre(REG, com("d2", 60, s(15)), rec("r", "x", 1, s(13))) },
          { cambie: true, desmarcar: true, otra: false }
        ),
      },
      {
        // Borrar el arroz del catálogo: se van x (con su sello), su fila de la compra y sus líneas de lo descontado; se quedan
        // z (pasta), su fila y su línea. Repetida: hecha (quitarAlimento ya no gana). Sin despensa guardada, no se escribe.
        nombre: "Borrar un alimento lo quita de la despensa en la misma operación; repetida, hecha; sin despensa, no la crea",
        ejecutar: () => {
          const P = desp([it("x", 300), it("z", 200, "despensa", PA)], {
            compras: { [AR]: { itemId: "x", delta: 100 }, [PA]: { itemId: "z", delta: 100 } },
            consumos: { [F]: { Comida: { slotId: "s1", items: [{ itemId: "x", foodId: AR, gramos: 50 }, { itemId: "z", foodId: PA, gramos: 50 }] } } },
          });
          const q = entrada("b", "quitarAlimentoConDespensa", { id: AR }, s(1));
          const { e, resultados } = aplicar(estP(P), [q, q]);
          const sin = aplicarOperacion(REG, q, congelar(estP(null)), T0 + DIA);
          return comparar(
            {
              resultados, items: e[PK].items.map((i) => i.id).join(","), compras: Object.keys(e[PK].compras).join(","),
              consumo: e[PK].consumos[F].Comida.items.map((x) => x.foodId).join(","), sello: !!e[PK]._sellos["items.x"], sinDespensa: `${sin.resultado}|${sin.estados[PK]}`,
            },
            { resultados: "aplicada,hecha", items: "z", compras: PA, consumo: PA, sello: true, sinDespensa: "aplicada|null" }
          );
        },
      },
    ],
  };
}

function grupoDespensaPantallas() {
  const datos = datosNuevos();
  const food = (id) => datos.foods.find((f) => f.id === id);
  return {
    grupo: "Despensa (R4, S4b): lo que manda cada pantalla",
    casos: [
      {
        // Arroz (carbohidratos): a la despensa, con cantidad, gramos redondeados. Ensalada (vegetales): a la nevera, sin
        // cantidad. Con una zona elegida, esa.
        nombre: "opAnadir: zona por defecto y cantidad según la carpeta del alimento que se ve",
        ejecutar: () => {
          const a = opAnadir(food(AR), { gramos: 499.6 }, { idNuevo: "n1", fecha: F });
          const v = opAnadir(food("f_ensalada"), {}, { idNuevo: "n2", fecha: F });
          const z = opAnadir(food(AR), { zona: "congelador", gramos: 10 }, { idNuevo: "n3", fecha: F });
          return comparar(
            { a: json(a.args), v: json(v.args), z: z.args.zona, nada: json(opAnadir(null, {}, { idNuevo: "n", fecha: F })) },
            {
              a: json({ foodId: AR, zona: "despensa", conCantidad: true, gramos: 500, idNuevo: "n1", fecha: F }),
              v: json({ foodId: "f_ensalada", zona: "nevera", conCantidad: false, tengo: true, idNuevo: "n2", fecha: F }), z: "congelador", nada: "null",
            }
          );
        },
      },
      {
        // La ficha, abierta con x a 30 g en la nevera: −50 y +50 (el campo enseña 50: los botones no bajan de 0) → movimiento
        // de +20 (la diferencia, no la suma de lo pulsado, que es 0); escrito 120 → recuento; botones a 0 y congelador →
        // primero el movimiento (−30) y después la zona; sin cambios → nada. Desde la lista, unos gramos iguales a los que se
        // ven → nada.
        nombre: "opFicha y opEditar: botones → movimiento (la diferencia), escrito → recuento, el movimiento antes que la zona",
        ejecutar: () => {
          const antes = it("x", 30, "nevera");
          const P = desp([antes]);
          const f = (v) => json(opFicha(P, antes, v, { fecha: F }).map((o) => [o.nombre, o.args.gramos ?? o.args.cambios]));
          return comparar(
            {
              botones: f({ gramos: 50, escrito: false, zona: "nevera" }), escrito: f({ gramos: 120, escrito: true, zona: "nevera" }),
              zona: f({ gramos: 0, escrito: false, zona: "congelador" }), nada: f({ gramos: 30, escrito: false, zona: "nevera" }),
              lista: json(opEditar(P, "x", { gramos: 30 }, undefined, { fecha: F })),
            },
            {
              botones: json([["moverArticulo", 20]]), escrito: json([["editarArticulo", { gramos: 120 }]]),
              zona: json([["moverArticulo", -30], ["editarArticulo", { zona: "congelador" }]]), nada: "[]", lista: "null",
            }
          );
        },
      },
      {
        // Tachar: la zona del alimento y la lista que se ve (`confirmado`); ya tachada → nada. Destachar: con `confirmado`;
        // sin fila → nada. Limpieza: «lejía» ya pendiente (sin distinguir mayúsculas) → nada; comprada → a pendiente; nueva →
        // añadir.
        nombre: "opComprar, opDesComprar y opLimpieza: la lista que se ve; nada si ya está así",
        ejecutar: () => {
          const fila = { key: AR, foodId: AR, sinCantidad: false, comprar: 300 };
          const P = desp([], { menuConfirmadoId: "m1", limpieza: [{ id: "l1", nombre: "Lejía", comprado: false }, { id: "l2", nombre: "Bayetas", comprado: true }] });
          const tachada = { ...P, compras: { [AR]: { itemId: "x", delta: 300 } } };
          return comparar(
            {
              comprar: json(opComprar(P, fila, food(AR), { fecha: F }).args), ya: json(opComprar(tachada, fila, food(AR), { fecha: F })),
              des: json(opDesComprar(tachada, fila, { fecha: F }).args), desSin: json(opDesComprar(P, fila, { fecha: F })),
              pendiente: json(opLimpieza(P, "lejía", { idNuevo: "n", fecha: F })), comprada: json(opLimpieza(P, "bayetas", { idNuevo: "n", fecha: F })),
              nueva: json(opLimpieza(P, "Papel", { idNuevo: "n", fecha: F })),
            },
            {
              comprar: json({ fila, zona: "despensa", confirmado: "m1", fecha: F }), ya: "null", des: json({ key: AR, confirmado: "m1", fecha: F }), desSin: "null",
              pendiente: "null", comprada: json({ nombre: "ponerLimpieza", args: { id: "l2", comprado: false, fecha: F } }),
              nueva: json({ nombre: "anadirLimpieza", args: { id: "n", nombre: "Papel", fecha: F } }),
            }
          );
        },
      },
      {
        // Marcar con el menú confirmado: descuento con su hueco; sin confirmar: sin descuento. `desde`: el `_t` del consumo que
        // se ve; uno de antes de S4 (sin `_t`) → hora 0 (R3-S1); sin consumo → null. Lo mismo que ya está → nada; desmarcar
        // sin marca → nada.
        nombre: "opComidaConDespensa: descuento solo confirmado; `desde` del consumo que se ve (hora 0 si es de antes de S4)",
        ejecutar: () => {
          const meal = { id: "s1", mealType: "Comida", protein: null, carbo: null, verdura: null, closedDish: null, item: null };
          const menu = [meal];
          const conf = desp([], { menuConfirmadoId: "s1" });
          const reg = { hecha: true, slotId: "s1" };
          const o = (P, d = datos, r = reg) => opComidaConDespensa(d, P, menu, { fecha: F, tipo: "Comida", registro: r, meal });
          const con = (c) => ({ ...conf, consumos: { [F]: { Comida: c } } });
          const marcado = { ...datos, comidasCompletadas: { [F]: { Comida: reg } } };
          return comparar(
            {
              confirmado: json(o(conf).args.descuento), sinConfirmar: json(o(desp([])).args.descuento), sinConsumo: json(o(conf).args.desde),
              conT: json(o(con({ slotId: "s1", items: [], _t: [5, "x"] })).args.desde), antiguo: json(o(con({ slotId: "s1", items: [] })).args.desde),
              igual: json(o(conf, marcado)), desmarcarSin: json(o(conf, datos, null)),
            },
            {
              confirmado: json({ slotId: "s1", necesidades: [] }), sinConfirmar: "null", sinConsumo: "null", conT: json([5, "x"]), antiguo: json([0, ""]),
              igual: "null", desmarcarSin: "null",
            }
          );
        },
      },
    ],
  };
}

function grupoDespensaDosAparatos() {
  async function dos(P, datos = datosNuevos()) {
    const m = crearMundo();
    const nube = crearNube(m);
    nube.escribirACiegas(D, JSON.stringify(datos));
    if (P) nube.escribirACiegas(PK, JSON.stringify(P));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const claves = [D, PK];
    const a = await abrir(m, A, { registro: REG }, claves);
    const b = await abrir(m, B, { registro: REG }, claves);
    return { m, nube, A, B, a, b };
  }
  const hacer = (p, o) => (o ? p.motor.hacer(o.nombre, o.args).resultado : "nada");
  const marcar = (p, gramos) => p.motor.hacer("ponerComidaConDespensa", { fecha: F, tipo: "Comida", registro: COMIDA, descuento: { slotId: "s1", necesidades: [{ foodId: AR, gramos }] }, desde: null }).resultado;
  const gn = (doc, id) => {
    const i = doc && doc.items.find((x) => x.id === id);
    return i ? i.gramos : "—";
  };
  const avisos = (p) => p.avisos.map((x) => `${x.tipo}:${x.op}`).join(",");
  return {
    grupo: "Despensa (R4, S4b): la app con dos aparatos",
    casos: [
      {
        // x 300 (despensa), menú s1 confirmado. A, sin red en el súper, tacha arroz (+500) y pasta (no hay: la crea con 400).
        // B marca la comida (−80 de arroz). Al volver la red: 300 + 500 − 80 = 720, la pasta, las dos filas tachadas; lo mismo
        // en los dos y en la nube, sin avisos ni nada en las colas.
        nombre: "El súper sin red en uno mientras el otro marca una comida: todo cuenta (720)",
        ejecutar: async () => {
          const datos = datosNuevos();
          const { m, nube, A, a, b } = await dos(desp([it("x", 300, "despensa")], { menuConfirmadoId: "s1" }), datos);
          A.desconectar();
          const f = (id) => datos.foods.find((x) => x.id === id);
          hacer(a, opComprar(a.motor.valor(PK), { key: AR, foodId: AR, sinCantidad: false, comprar: 500 }, f(AR), { fecha: F }));
          hacer(a, opComprar(a.motor.valor(PK), { key: PA, foodId: PA, sinCantidad: false, comprar: 400 }, f(PA), { fecha: F }));
          await m.avanzar(MIN);
          marcar(b, 80);
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          const ver = (doc) => `${gn(doc, "x")}|${doc.items.filter((i) => i.foodId === PA).map((i) => i.gramos).join(",")}|${Object.keys(doc.compras).sort().join(",")}`;
          return comparar(
            { nube: ver(nube.doc(PK)), a: ver(a.motor.valor(PK)), b: ver(b.motor.valor(PK)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { nube: `720|400|${[AR, PA].sort().join(",")}`, a: `720|400|${[AR, PA].sort().join(",")}`, b: `720|400|${[AR, PA].sort().join(",")}`, colas: "", avisos: "" }
          );
        },
      },
      {
        // x 500. A, sin red, recuenta 300. Un minuto después B marca la comida (−80). Al volver la red, el recuento (anterior)
        // se aplica con el movimiento posterior: 220 en la nube y en los dos.
        nombre: "Recuento sin red contra un descuento con red: 220 en los dos",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos(desp([it("x", 500)]));
          A.desconectar();
          hacer(a, opEditar(a.motor.valor(PK), "x", { gramos: 300 }, undefined, { fecha: F }));
          await m.avanzar(MIN);
          marcar(b, 80);
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar({ v: `${gn(nube.doc(PK), "x")}|${gn(a.motor.valor(PK), "x")}|${gn(b.motor.valor(PK), "x")}`, colas: estadosCola(a) + estadosCola(b) }, { v: "220|220|220", colas: "" });
        },
      },
      {
        // A, sin red, recuenta x; B la quita. Al volver la red, el recuento se descarta con el aviso de D-R4-2 en A, y x no
        // vuelve.
        nombre: "Recontar sin red una entrada que el otro ha quitado: descartada, con el aviso",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dos(desp([it("x", 500)]));
          A.desconectar();
          hacer(b, opQuitar("x", { fecha: F }));
          await m.avanzar(10000);
          hacer(a, opEditar(a.motor.valor(PK), "x", { gramos: 300 }, undefined, { fecha: F }));
          A.conectar();
          await m.avanzar(10000);
          return comparar({ x: `${gn(nube.doc(PK), "x")}|${gn(a.motor.valor(PK), "x")}`, avisos: avisos(a) + "/" + avisos(b) }, { x: "—|—", avisos: "descartada:editarArticulo/" });
        },
      },
    ],
  };
}

// ---------- Arreglos de la revisión del código de S4b, ronda 1 ----------

function grupoDespensaRonda1() {
  // Una marca de comida hecha con una copia de antes de S4b: la marca va por el motor (desde S2, con su sello) y el descuento
  // iba por el camino de antes (el consumo, sin `_t`).
  const marcaVieja = () => ({ ...datosV1(), comidasCompletadas: { [F]: { Comida: COMIDA } }, _sellos: { [`comidas.${F}.Comida`]: [s(10), "o"] } });
  const consumoViejo = (x = 420) => desp([it("x", x)], { consumos: { [F]: { Comida: { slotId: "s1", items: [{ itemId: "x", foodId: AR, zona: "nevera", gramos: 80 }] } } } });
  const conf = { menuConfirmadoId: "m1", _sellos: { menuConfirmadoId: [s(1), "c"], compras: [s(1), "c"] } };
  const tacha = (id, creada, fila = { key: AR, foodId: AR, sinCantidad: false, comprar: 500 }, zona = "despensa") => pdesp(id, "comprar", { fila, zona, confirmado: "m1" }, creada);
  const destacha = (id, creada, key = AR) => pdesp(id, "desComprar", { key, confirmado: "m1" }, creada);
  return {
    grupo: "Despensa (R4, S4b): lo de antes de S4b, destachar, `tengo` con su sello y las repetidas",
    casos: [
      {
        // I1: una comida marcada con la copia de antes (x 420, consumo de 80 g sin `_t`). Desmarcar sin ningún recuento: se
        // devuelve, como antes (500). Con un recuento hecho con S4b en medio (300, a las 11): no (300).
        nombre: "Desmarcar una comida marcada antes de S4b: se devuelve sin recuento (500); con un recuento de S4b, no (300) (I1)",
        ejecutar: () => {
          const sin = aplicar(estP(consumoViejo(), marcaVieja()), [qcom("q", s(12))]);
          const con = aplicar(estP(consumoViejo(), marcaVieja()), [rec("r", "x", 300, s(11)), qcom("q", s(12))]);
          return comparar({ sin: g(sin.e, "x"), con: g(con.e, "x"), consumo: json(sin.e[PK].consumos) }, { sin: 500, con: 300, consumo: "{}" });
        },
      },
      {
        // I1: «Cambié algo» (se comieron 60 g) sobre esa comida, con `desde` hora 0 (opComidaConDespensa, R3-S1): se devuelven
        // los 80 y se descuentan los 60 (440); desmarcar después devuelve los 60 (500). Con un recuento de S4b antes (300):
        // ni se devuelve ni se descuenta (300).
        nombre: "«Cambié algo» sobre una comida marcada antes de S4b: 440 y, al desmarcar, 500; con un recuento de S4b, 300 (I1)",
        ejecutar: () => {
          const cambie = com("d2", 60, s(15), [0, ""]);
          const sin = aplicar(estP(consumoViejo(), marcaVieja()), [cambie]);
          const tras = aplicar(estP(sin.e[PK], sin.e[D]), [qcom("q", s(16))]);
          const con = aplicar(estP(consumoViejo(), marcaVieja()), [rec("r", "x", 300, s(12)), cambie]);
          return comparar({ v: `${g(sin.e, "x")},${g(tras.e, "x")},${g(con.e, "x")}` }, { v: "440,500,300" });
        },
      },
      {
        // I1: una fila tachada con la copia de antes (x 800, compra de 500 sin `_t`). Destachar sin recuento: se resta (300).
        // Si la compra había creado la entrada (x 500, creado): se queda en 0 y se quita. Con un recuento de S4b (700, a las
        // 4) antes de destachar: no se resta (700).
        nombre: "Destachar una fila tachada antes de S4b: se resta sin recuento (300, o la entrada fuera si la creó); con recuento, no (I1)",
        ejecutar: () => {
          const fila = (creado, x) => desp([it("x", x, "despensa")], { ...conf, compras: { [AR]: { itemId: "x", delta: 500, creado } } });
          const sin = aplicar(estP(fila(false, 800)), [destacha("d", s(5))]);
          const creada = aplicar(estP(fila(true, 500)), [destacha("d", s(5))]);
          const con = aplicar(estP(fila(false, 800)), [rec("r", "x", 700, s(4)), destacha("d", s(5))]);
          return comparar({ v: `${g(sin.e, "x")},${g(creada.e, "x")},${g(con.e, "x")}`, filas: Object.keys(sin.e[PK].compras).length }, { v: "300,—,700", filas: 0 });
        },
      },
      {
        // Destachar por el camino normal (M3): x 300, tachar +500 (a las 2: 800) y destachar (a las 3: 300); repetido, hecha;
        // un tachado más viejo (a las 2,5) que llega después del destachado, hecha (300). Tachar, recontar (700 a las 2,5) y
        // destachar (a las 3): la compra es anterior al recuento, no se resta (700).
        nombre: "Destachar: deshace la compra; repetido y un tachado más viejo, hechas; tachar, recontar y destachar no resta (M3)",
        ejecutar: () => {
          const P = desp([it("x", 300, "despensa")], conf);
          const a = aplicar(estP(P), [tacha("t", s(2)), destacha("d", s(3)), destacha("d", s(3)), tacha("t2", s(2.5))]);
          const b = aplicar(estP(P), [tacha("t", s(2)), rec("r", "x", 700, s(2.5)), destacha("d", s(3))]);
          return comparar({ a: `${a.resultados}|${g(a.e, "x")}`, b: g(b.e, "x") }, { a: "aplicada,aplicada,hecha,hecha|300", b: 700 });
        },
      },
      {
        // Destachar lo que creó la compra (M3): sin arroz en casa, tachar crea `t:0` con 500 y destachar lo quita; una verdura
        // sin entrada, igual; una verdura apagada (v, «se acabó»), tachar pone `tengo` y destachar lo quita.
        nombre: "Destachar lo que creó la compra (gramos y verdura) y una verdura apagada (M3)",
        ejecutar: () => {
          const ens = { key: "f_ensalada", foodId: "f_ensalada", sinCantidad: true, comprar: 0 };
          const gramos = aplicar(estP(desp([], conf)), [tacha("t", s(2)), destacha("d", s(3))]);
          const verdura = aplicar(estP(desp([], conf)), [tacha("t", s(2), ens, "nevera"), destacha("d", s(3), "f_ensalada")]);
          const apagada = aplicar(estP(desp([{ id: "v", foodId: "f_ensalada", zona: "nevera", tengo: false }], conf)), [tacha("t", s(2), ens, "nevera")]);
          const tras = aplicar(estP(apagada.e[PK]), [destacha("d", s(3), "f_ensalada")]);
          return comparar(
            { gramos: gramos.e[PK].items.length, verdura: verdura.e[PK].items.length, apagada: `${apagada.e[PK].items[0].tengo},${tras.e[PK].items[0].tengo}` },
            { gramos: 0, verdura: 0, apagada: "true,false" }
          );
        },
      },
      {
        // M1: lechuga v «se acabó» a las 10 (sello). Un tachado de las 9, sin red, que llega después: no la pone a «tengo» (la
        // fila sí se apunta) y el sello no va hacia atrás. Y al revés: v «tengo» a las 10 y un destachado de las 8 de una
        // compra de las 5: la fila se quita, pero `tengo` se queda.
        nombre: "`tengo` con su sello: una compra o un destachado más viejos no deshacen un «se acabó» o un «tengo» más nuevo (M1)",
        ejecutar: () => {
          const ens = { key: "f_ensalada", foodId: "f_ensalada", sinCantidad: true, comprar: 0 };
          const acabada = desp([{ id: "v", foodId: "f_ensalada", zona: "nevera", tengo: false }], { ...conf, _sellos: { ...conf._sellos, "items.v.tengo": [s(10), "b"] } });
          const a = aplicar(estP(acabada), [tacha("t", s(9), ens, "nevera")]).e[PK];
          const tengo = desp([{ id: "v", foodId: "f_ensalada", zona: "nevera", tengo: true }], {
            ...conf, compras: { f_ensalada: { itemId: "v", creado: false, _t: [s(5), "t"] } }, _sellos: { ...conf._sellos, "items.v.tengo": [s(10), "b"], "compras.f_ensalada": [s(5), "t"] },
          });
          const b = aplicar(estP(tengo), [destacha("d", s(8), "f_ensalada")]).e[PK];
          return comparar(
            { a: `${a.items[0].tengo}|${json(a._sellos["items.v.tengo"])}|${!!a.compras.f_ensalada}`, b: `${b.items[0].tengo}|${!!b.compras.f_ensalada}` },
            { a: `false|${json([s(10), "b"])}|true`, b: "true|false" }
          );
        },
      },
      {
        // S1: la marca ya es de esta operación (su sello en data-v1) pero la despensa que se ve aún no tiene sus movimientos
        // (la foto de data-v1 llegó antes): se vuelve a hacer la parte de la despensa (500 → 420, aplicada). Con sus movimientos
        // ya en `_aplicadas`: hecha. Igual al desmarcar. Todo dentro de la hora siguiente (`ahora`, un minuto después).
        // R2-I1: la misma «d» reenviada **dos días después**, con sus filas ya podadas y sin el consumo (se confirmó otro menú;
        // x 420): hecha, x 420 (sin la ventana de una hora, 340: descontada dos veces).
        nombre: "Marcar o desmarcar repetidas vuelven a hacer lo de la despensa si lo que se ve aún no lo tiene, solo en la hora siguiente (S1, R2-I1)",
        ejecutar: () => {
          const conSuMarca = { ...datosV1(), comidasCompletadas: { [F]: { Comida: { ...COMIDA, n: 80 } } }, _sellos: { [`comidas.${F}.Comida`]: [s(10), "d"] } };
          const vieja = aplicar(estP(desp([it("x", 500)]), conSuMarca), [com("d", 80, s(10))], s(11));
          const yaEsta = aplicar(estP(vieja.e[PK], conSuMarca), [com("d", 80, s(10))], s(11));
          const sinMarca = { ...datosV1(), comidasCompletadas: { [F]: {} }, _sellos: { [`comidas.${F}.Comida`]: [s(12), "q"] } };
          const desm = aplicar(estP(vieja.e[PK], sinMarca), [qcom("q", s(12))], s(13));
          const filas = Array.from({ length: 300 }, (_, i) => ["f" + i, [s(20), "f" + i], null, 0]);
          const diasDespues = aplicar(estP(desp([it("x", 420)], { _aplicadas: filas }), conSuMarca), [com("d", 80, s(10))], s(10) + 2 * DIA);
          return comparar(
            { v: `${vieja.resultados}|${g(vieja.e, "x")}|${yaEsta.resultados}|${desm.resultados}|${g(desm.e, "x")}`, diasDespues: `${diasDespues.resultados}|${g(diasDespues.e, "x")}` },
            { v: "aplicada|420|hecha|aplicada|500", diasDespues: "hecha|420" }
          );
        },
      },
      {
        // M2: la despensa vacía; la comida (80 g de arroz, a las 10) llega antes que la compra de arroz hecha sin red a las 5
        // (1360 g). La comida no descuenta nada (consumo vacío) y la compra suma entera: 1360 (lo real, 1280). Límite conocido.
        nombre: "Una comida marcada antes de que lleguen las compras sin red, con la despensa vacía, no descuenta (M2, límite)",
        ejecutar: () => {
          const fila = { key: AR, foodId: AR, sinCantidad: false, comprar: 1360 };
          const { e } = aplicar(estP(desp([], conf)), [com("d", 80, s(10)), tacha("t", s(5), fila)]);
          return comparar({ v: `${e[PK].items.map((i) => i.gramos).join(",")}|${e[PK].consumos[F].Comida.items.length}` }, { v: "1360|0" });
        },
      },
      {
        // La exportación (M3): sin despensa, una vacía (como antes); con campos técnicos (`_sellos`, `_aplicadas`, `_t` de un
        // consumo y de una compra), sinCamposTecnicos no deja ninguno y conserva lo demás.
        nombre: "La exportación de la despensa: vacía si no hay; sin campos técnicos (M3)",
        ejecutar: () => {
          const P = desp([it("x", 300)], { _sellos: { a: [1, "x"] }, _aplicadas: [["o", [1, "o"], "x", 0]], compras: { [AR]: { itemId: "x", delta: 5, _t: [1, "t"] } }, consumos: { [F]: { Comida: { slotId: "s1", items: [], _t: [1, "t"] } } } });
          const limpia = sinCamposTecnicos(despensaParaExportar(P));
          return comparar(
            { vacia: json(despensaParaExportar(null)), tecnicos: /"_(sellos|aplicadas|t)"/.test(json(limpia)), compra: json(limpia.compras[AR]) },
            { vacia: json(despensaVacia()), tecnicos: false, compra: json({ itemId: "x", delta: 5 }) }
          );
        },
      },
    ],
  };
}

function grupoDespensaDosAparatosRonda1() {
  return {
    grupo: "Despensa (R4, S4b): dos aparatos, más casos (ronda 1 de la revisión)",
    casos: [
      {
        // M3: A, sin red, añade arroz a la nevera (entrada nueva); B borra el arroz del catálogo. Al volver la red, la entrada
        // de A se queda en el documento (no hay data-v1 en la operación de añadir) y el arroz ya no está en el catálogo: la
        // pantalla no la enseña (useDespensa).
        nombre: "Borrar un alimento mientras el otro lo añade sin red: la entrada se queda en el documento sin alimento (M3)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(D, JSON.stringify(datosNuevos()));
          nube.escribirACiegas(PK, JSON.stringify(desp([it("z", 200, "despensa", PA)])));
          const A = crearAparato(m, nube, { nombre: "a" });
          const a = await abrir(m, A, { registro: REG }, [D, PK]);
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG }, [D, PK]);
          A.desconectar();
          a.motor.hacer("anadirArticulo", { foodId: AR, zona: "nevera", conCantidad: true, gramos: 500, idNuevo: "n1", fecha: F });
          b.motor.hacer("quitarAlimentoConDespensa", { id: AR });
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { despensa: nube.doc(PK).items.map((i) => `${i.id}:${i.foodId}`).join(","), enCatalogo: nube.doc(D).foods.some((f) => f.id === AR), colas: estadosCola(a) + estadosCola(b) },
            { despensa: `z:${PA},n1:${AR}`, enCatalogo: false, colas: "" }
          );
        },
      },
      {
        // M3, reloj adelantado menos de 24 h de punta a punta: A va 2 horas adelantado y suma 500 a x (500 → 1000; la fila
        // lleva su hora, T0+2h). B ve la foto y su reloj del motor adopta esa hora (selloMaximoDespensa mira `_aplicadas`), así
        // que su recuento de 300 es posterior al movimiento y no se lo vuelve a sumar: 300 (sin eso, 800).
        nombre: "Reloj adelantado menos de 24 h: un recuento hecho después de ver el movimiento no se lo vuelve a sumar (M3)",
        ejecutar: async () => {
          const m = crearMundo();
          const nube = crearNube(m);
          nube.escribirACiegas(D, JSON.stringify(datosNuevos()));
          nube.escribirACiegas(PK, JSON.stringify(desp([it("x", 500)])));
          const a = await abrir(m, crearAparato(m, nube, { nombre: "a", desfase: 2 * HORA }), { registro: REG }, [D, PK]);
          const b = await abrir(m, crearAparato(m, nube, { nombre: "b" }), { registro: REG }, [D, PK]);
          a.motor.hacer("moverArticulo", { id: "x", gramos: 500, fecha: F });
          await m.avanzar(10000);
          const vioB = b.motor.valor(PK).items[0].gramos;
          b.motor.hacer("editarArticulo", { id: "x", cambios: { gramos: 300 }, fecha: F });
          await m.avanzar(10000);
          return comparar({ vioB, nube: nube.doc(PK).items[0].gramos, a: a.motor.valor(PK).items[0].gramos }, { vioB: 1000, nube: 300, a: 300 });
        },
      },
    ],
  };
}
