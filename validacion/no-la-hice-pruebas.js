// Casos de «No la hice» y de lo planificado de las comidas (logica/comida-real.js; diseño de los cambios de forma,
// local/auditoria-2026-11/19-cambios-de-forma.md, §3): qué se guarda, quién lo lee, la despensa y dos aparatos a la vez. Los
// importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// El catálogo, por 100 g (kcal, proteína, grasa, carbohidrato): pollo 100, 20, 2, 0 · arroz 350, 7, 1, 78 · pan 250, 8, 2, 50 ·
// brócoli 30 (verdura: no cuenta). La comida: pollo (150 g la ración), arroz (80 g) y brócoli (200 g).
// - Lo que propuso la app, 1,2 raciones de pollo y 1,5 de arroz: 180 g (180, 36, 3,6, 0) + 120 g (420, 8,4, 1,2, 93,6) =
//   600 kcal, 44,4 de proteína, 4,8 de grasa y 93,6 de carbohidrato (PROPUESTO).
// - Lo que queda al bajar el arroz a 0,5 con el botón −: 180 g + 40 g (140, 2,8, 0,4, 31,2) = 320, 38,8, 4 y 31,2 (BAJADO).
import { aplicarOperacion } from "sincro-operaciones";
import { congelar } from "sincro-sellos";
import { registroDeLaApp } from "sincro-registro";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import { claveMesComidas, datosConComidas } from "comidas-meses";
import { despensaVacia } from "despensa";
import { CLAVE_DESPENSA, opComidaConDespensa, opEditar } from "despensa-operaciones";
import { calcularListaNeta } from "lista-compra-neta";
import { mealComponents, mealTotals } from "comida-calculo";
import {
  registroComida, registroNoHecha, huecoDeNoHecha, huecoPropuesto, macrosPlanificadas, fechaDeNoHecha, estaHecha, macrosDe, respuestaDe, indiceRegistros,
  totalesComidaReal, totalesDiaReal, NO_COMI, OTRA_COSA,
} from "comida-real";
import { contarComidasCompletadas, cumplimientoMacrosMes, calcularResumenMensual } from "resumen-mensual";
import { informeCruzadoMes } from "informes";
import { construirSerie } from "cuerpo-series";
import { construirExportacion, filasComidasHechas, CABECERAS } from "exportacion";
import { comparar, MIN, HORA, crearMundo, crearNube, crearAparato, abrir, estadosCola, canon } from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const PK = CLAVE_DESPENSA;
const REG = registroDeLaApp();

const FOODS = [
  { id: "pollo", name: "Pollo", categoria: "proteinas", kcal: 100, prot: 20, fat: 2, carb: 0 },
  { id: "arroz", name: "Arroz", categoria: "carbohidratos", kcal: 350, prot: 7, fat: 1, carb: 78 },
  { id: "pan", name: "Pan", categoria: "panes", kcal: 250, prot: 8, fat: 2, carb: 50 },
  { id: "brocoli", name: "Brócoli", categoria: "vegetales", kcal: 30, prot: 3, fat: 0, carb: 4 },
];
const INGREDIENTES = [
  { id: "i1", name: "Pollo", category: "proteina", foodId: "pollo", gramos: 150 },
  { id: "i2", name: "Arroz", category: "carbo", foodId: "arroz", gramos: 80 },
  { id: "i3", name: "Brócoli", category: "verdura", foodId: "brocoli", gramos: 200 },
  { id: "i4", name: "Tostada", category: "desayuno", composicion: [{ foodId: "pan", gramos: 60 }, { foodId: "pollo", gramos: 40 }] },
];
const DATA = { foods: FOODS, ingredients: INGREDIENTES, comidasCompletadas: {} };
const PROPUESTO = { kcal: 600, prot: 44.4, fat: 4.8, carb: 93.6 };
const BAJADO = { kcal: 320, prot: 38.8, fat: 4, carb: 31.2 };
const ARROZ_BAJADO = { carbo: { antes: 1.5, ahora: 0.5 } };
const CERO = { kcal: 0, prot: 0, fat: 0, carb: 0 };

const hueco = (extra = {}) => ({ id: "m1", week: 1, day: "Lunes", mealType: "Cena", protein: "Pollo", carbo: "Arroz", verdura: "Brócoli", raciones: { protein: 1.2, carbo: 1.5 }, ...extra });
// El mismo hueco en el menú en curso, después de bajar el arroz con el botón −: la ración nueva y la marca del motor (`_t`).
const BAJADO_EN_EL_MENU = hueco({ raciones: { protein: 1.2, carbo: 0.5 }, _g: [1, "g"], _t: { carbo: [2, "x"] } });
// La entrada lleva más comidas, antes y después (la propuesta es la suya, no la primera), y hay otra entrada con un menú viejo.
const historialDe = (generatedAt) => [
  { id: "otra", generatedAt: "2026-01-01T10:00:00.000Z", slots: [{ id: "z9" }] },
  { id: "e1", generatedAt, slots: [hueco({ id: "m0", raciones: { protein: 3, carbo: 3 } }), hueco(), hueco({ id: "m2", raciones: { protein: 2, carbo: 2 } })] },
];
// Un instante en hora local, como `generatedAt` (que se guarda en UTC).
const local = (...a) => new Date(...a).toISOString();
const ANTES = historialDe(local(2026, 11, 1, 10));

// Las cuatro marcas y las de antes, con las macros a mano.
const HECHA = (kcal, extra = {}) => ({ hecha: true, macros: { kcal, prot: kcal / 10, fat: kcal / 100, carb: kcal / 5 }, ...extra });
const NADA = { hecha: false, slotId: "m1", macros: CERO, planificado: PROPUESTO };
const OTRA = { hecha: false, otra: true, slotId: "m1", planificado: PROPUESTO };

export function gruposNoLaHice() {
  return [grupoPlanificado(), grupoRespuestas(), grupoLectores(), grupoDespensa(), grupoDosAparatos()];
}

function grupoPlanificado() {
  return {
    grupo: "Lo planificado de las comidas: lo que propuso la app, al marcar",
    casos: [
      {
        nombre: "«Hecha» después de bajar el arroz: comido 320 kcal, planificado 600, qué ración se cambió y la semana y el día del hueco",
        ejecutar: () => comparar(
          { r: canon(registroComida(DATA, BAJADO_EN_EL_MENU, null, ANTES)) },
          { r: canon({ hecha: true, slotId: "m1", semana: 1, dia: "Lunes", macros: BAJADO, planificado: PROPUESTO, raciones: ARROZ_BAJADO }) }
        ),
      },
      {
        // El pan: 60 g → 150 kcal, 4,8, 1,2 y 30. `antes` lleva lo propuesto (120 g de arroz), no los 40 g que quedaban tras el −.
        nombre: "«Cambié algo»: cada cambio lleva el alimento y los gramos que proponía el menú, también lo que no se comió",
        ejecutar: () => {
          const r = registroComida(DATA, BAJADO_EN_EL_MENU, { carbo: { foodId: "pan", gramos: 60 }, protein: { omitido: true }, verdura: { omitido: true } }, ANTES);
          return comparar(
            { macros: canon(r.macros), planificado: canon(r.planificado), cambios: canon(r.cambios) },
            {
              macros: canon({ kcal: 150, prot: 4.8, fat: 1.2, carb: 30 }), planificado: canon(PROPUESTO),
              cambios: canon({
                carbo: { foodId: "pan", gramos: 60, antes: { foodId: "arroz", gramos: 120 } }, protein: { omitido: true, antes: { foodId: "pollo", gramos: 180 } },
                verdura: { omitido: true, antes: { foodId: "brocoli", gramos: 200 } },
              }),
            }
          );
        },
      },
      {
        // Volver a guardar los cambios ya guardados (con su `antes` dentro) da lo mismo: no se manda otra operación por nada.
        nombre: "Abrir «Cambié algo» y guardar sin tocar nada da el mismo registro",
        ejecutar: () => {
          const r = registroComida(DATA, BAJADO_EN_EL_MENU, { carbo: { foodId: "pan", gramos: 60 } }, ANTES);
          return comparar({ igual: canon(registroComida(DATA, BAJADO_EN_EL_MENU, r.cambios, ANTES)) === canon(r) }, { igual: true });
        },
      },
      {
        // Sin su entrada en el historial: el del menú con la marca de generado y sin raciones cambiadas vale (600); con una ración
        // cambiada, o de antes del motor (sin `_g`, no se sabe si se tocó), no se sabe. Un `_t` vacío es que no se ha tocado nada.
        nombre: "Si el hueco no está en el historial, vale el del menú solo si se sabe que nadie ha tocado sus raciones",
        ejecutar: () => {
          const plan = (h, historial = []) => canon(registroComida(DATA, h, null, historial).planificado);
          const sinHistorial = registroComida(DATA, BAJADO_EN_EL_MENU, { protein: { omitido: true } }, null);
          return comparar(
            {
              intacto: plan(hueco({ _g: [1, "g"] })), vacio: plan(hueco({ _g: [1, "g"], _t: {} })), tocado: plan(BAJADO_EN_EL_MENU), sinMarca: plan(hueco()),
              otraEntrada: plan(BAJADO_EN_EL_MENU, ANTES.slice(0, 1)), raro: plan(BAJADO_EN_EL_MENU, [null, {}, { slots: [null] }]),
              antes: canon(sinHistorial.cambios.protein), hueco: huecoPropuesto(BAJADO_EN_EL_MENU, ANTES).raciones.carbo,
            },
            {
              intacto: canon(PROPUESTO), vacio: canon(PROPUESTO), tocado: "null", sinMarca: "null", otraEntrada: "null", raro: "null",
              antes: canon({ omitido: true, antes: null }), hueco: 1.5,
            }
          );
        },
      },
      {
        // El arroz bajado del todo con el botón − (0 raciones): solo quedan los 180 g de pollo (180, 36, 3,6 y 0). Contaba como una ración
        // entera (80 g: 280 kcal más), en pantalla y en lo guardado. Un plato compuesto a 0, 0; una ración que falta sigue siendo 1 (150 g
        // de pollo y 80 de arroz: 150 + 280 = 430).
        nombre: "0 raciones de un alimento son 0 g y 0 kcal, no una ración entera; sin ración apuntada, una",
        ejecutar: () => {
          const sinArroz = hueco({ raciones: { protein: 1.2, carbo: 0 }, _g: [1, "g"], _t: { carbo: [2, "x"] } });
          const r = registroComida(DATA, sinArroz, null, ANTES);
          const gramosArroz = mealComponents(DATA, sinArroz).find((c) => c.slotKey === "carbo").macros.gramos;
          return comparar(
            {
              macros: canon(r.macros), planificado: canon(r.planificado), gramosArroz,
              tostada: Math.round(mealTotals(DATA, { mealType: "Desayuno", item: "Tostada", raciones: { item: 0 } }).kcal), sinRaciones: Math.round(mealTotals(DATA, hueco({ raciones: undefined })).kcal),
            },
            { macros: canon({ kcal: 180, prot: 36, fat: 3.6, carb: 0 }), planificado: canon(PROPUESTO), gramosArroz: 0, tostada: 0, sinRaciones: 430 }
          );
        },
      },
      {
        // Sin tocar nada no hay `raciones`; subir y volver a dejar la propuesta, tampoco. El arroz sin ración apuntada en lo propuesto (vale
        // 1) y bajado a 0: de 1 a 0. Sin saber qué se propuso, null: no es lo mismo que «no se cambió nada».
        nombre: "Qué raciones se cambiaron con − y +: solo las distintas de lo propuesto, y null si no se sabe",
        ejecutar: () => {
          const de = (h, historial) => { const r = registroComida(DATA, h, null, historial); return "raciones" in r ? canon(r.raciones) : "no está"; };
          const tocado = (raciones) => hueco({ raciones, _g: [1, "g"], _t: { carbo: [2, "x"] } });
          const sinRaciones = [{ id: "e", slots: [hueco({ raciones: undefined })] }];
          return comparar(
            {
              igual: de(tocado({ protein: 1.2, carbo: 1.5 }), ANTES), dos: de(tocado({ protein: 2, carbo: 0 }), ANTES),
              deUna: de(tocado({ carbo: 0 }), sinRaciones), noSeSabe: de(tocado({ carbo: 0 }), []), intacto: de(hueco({ _g: [1, "g"] }), []),
              noHecha: "raciones" in registroNoHecha(DATA, BAJADO_EN_EL_MENU, NO_COMI, { historial: ANTES, fecha: "2026-12-08", hoy: "2026-12-08" }),
            },
            {
              igual: "no está", dos: canon({ protein: { antes: 1.2, ahora: 2 }, carbo: { antes: 1.5, ahora: 0 } }), deUna: canon({ carbo: { antes: 1, ahora: 0 } }),
              noSeSabe: "null", intacto: "no está", noHecha: false,
            }
          );
        },
      },
      {
        // Con garbanzos el arroz va a la mitad: 150 g de pollo (150) + 40 g de arroz (140) + 60 g de los 120 de garbanzos a 240 kcal (144) =
        // 434. Sin ellos en el catálogo no salen ni como línea, y quedarían 290: es null.
        nombre: "Lo planificado con garbanzos: si ya no están en el catálogo, null y no la suma de lo demás",
        ejecutar: () => {
          const con = { ...DATA, foods: [...FOODS, { id: "garb", name: "Garbanzos", categoria: "legumbres", kcal: 240, prot: 8, fat: 3, carb: 30 }], ingredients: [...INGREDIENTES, { id: "i5", name: "Garbanzos", category: "especial", foodId: "garb", gramos: 120 }] };
          const h = hueco({ raciones: {}, garbanzos: true });
          return comparar({ con: macrosPlanificadas(con, h).kcal, sin: macrosPlanificadas(DATA, h) }, { con: 434, sin: null });
        },
      },
      {
        // Tostada: 60 g de pan (150, 4,8, 1,2, 30) + 40 g de pollo (40, 8, 0,8, 0) = 190, 12,8, 2 y 30. Sin el arroz en el catálogo, con
        // el arroz sin gramos, sin el ingrediente o con un alimento de menos en el plato compuesto, la suma de lo que queda sería menos de lo propuesto.
        nombre: "Lo planificado se calcula entero o no se calcula: con algo que falte en el catálogo, null",
        ejecutar: () => {
          const sin = (id) => ({ ...DATA, foods: FOODS.filter((f) => f.id !== id) });
          const tostada = { id: "m2", mealType: "Desayuno", item: "Tostada" };
          return comparar(
            {
              tostada: canon(macrosPlanificadas(DATA, tostada)), sinArroz: canon(macrosPlanificadas(sin("arroz"), hueco())),
              sinPollo: canon(macrosPlanificadas(sin("pollo"), tostada)), sinBrocoli: canon(macrosPlanificadas(sin("brocoli"), hueco())),
              renombrado: canon(macrosPlanificadas(DATA, hueco({ protein: "Pavo" }))), vacio: canon(macrosPlanificadas(DATA, { id: "m3", mealType: "Cena" })),
              sinGramos: canon(macrosPlanificadas({ ...DATA, ingredients: INGREDIENTES.map((i) => (i.id === "i2" ? { ...i, gramos: 0 } : i)) }, hueco())),
              nada: canon(macrosPlanificadas(DATA, null)),
            },
            {
              tostada: canon({ kcal: 190, prot: 12.8, fat: 2, carb: 30 }), sinArroz: "null", sinPollo: "null", sinBrocoli: canon(PROPUESTO), renombrado: "null",
              vacio: "null", sinGramos: "null", nada: "null",
            }
          );
        },
      },
    ],
  };
}

function grupoRespuestas() {
  const HOY = "2026-12-08"; // martes
  const AYER = "2026-12-07"; // lunes
  const guardarEn = (h, opciones) => registroNoHecha(DATA, h, NO_COMI, opciones);
  const guardar = (respuesta, fecha, historial = ANTES, h = BAJADO_EN_EL_MENU) => registroNoHecha(DATA, h, respuesta, { historial, fecha, hoy: HOY });
  return {
    grupo: "«No la hice»: qué se guarda, y para qué día",
    casos: [
      {
        nombre: "«No comí» guarda 0 kcal; «Comí otra cosa», ninguna cifra de lo comido. Las dos, lo planificado (600) y su hueco",
        ejecutar: () => comparar(
          { nada: canon(guardar(NO_COMI, HOY)), otra: canon(guardar(OTRA_COSA, HOY)) },
          {
            nada: canon({ hecha: false, slotId: "m1", semana: 1, dia: "Lunes", macros: CERO, planificado: PROPUESTO }),
            otra: canon({ hecha: false, otra: true, slotId: "m1", semana: 1, dia: "Lunes", planificado: PROPUESTO }),
          }
        ),
      },
      {
        // El menú del 6 a las 23:30 ya estaba el 7. El del 8 no, y el del 7 no se sabe si es de antes o de después de esa cena: la
        // respuesta se guarda sin decir de qué comida era. Para hoy, el menú que se ve vale siempre.
        nombre: "Ayer con un menú generado hoy, o ayer mismo: se guarda que no comió, sin inventar qué tocaba",
        ejecutar: () => {
          const con = (fecha, ...cuando) => guardar(NO_COMI, fecha, historialDe(local(...cuando)));
          const sinSaber = canon({ hecha: false, slotId: null, semana: null, dia: null, macros: CERO, planificado: null });
          const otraSinSaber = guardar(OTRA_COSA, AYER, historialDe(local(2026, 11, 8, 9)));
          return comparar(
            {
              anteayer: canon([con(AYER, 2026, 11, 6, 23, 30).slotId, con(AYER, 2026, 11, 6, 23, 30).planificado]), ayer: canon(con(AYER, 2026, 11, 7, 0, 5)),
              hoy: canon(con(AYER, 2026, 11, 8, 9)), deHoy: con(HOY, 2026, 11, 8, 9).slotId, otra: canon(otraSinSaber),
            },
            {
              anteayer: canon(["m1", PROPUESTO]), ayer: sinSaber, hoy: sinSaber, deHoy: "m1",
              otra: canon({ hecha: false, otra: true, slotId: null, semana: null, dia: null, planificado: null }),
            }
          );
        },
      },
      {
        // Sin entrada en el historial, la fecha del menú es la de su marca `_g` (cuándo se puso). Sin nada, no se sabe.
        nombre: "Ayer, sin su entrada en el historial: la fecha del menú sale de la marca del motor, y sin ella no se sabe",
        ejecutar: () => {
          const puesto = (...cuando) => guardar(NO_COMI, AYER, [], hueco({ _g: [new Date(...cuando).getTime(), "g"] })).slotId;
          return comparar(
            {
              antes: puesto(2026, 11, 5, 12), hoy: puesto(2026, 11, 8, 9), sinMarca: guardar(NO_COMI, AYER, [], hueco()).slotId,
              sinFecha: guardar(NO_COMI, AYER, historialDe(null), hueco()).slotId, fechaRota: guardar(NO_COMI, AYER, historialDe("nada"), hueco()).slotId,
            },
            { antes: "m1", hoy: null, sinMarca: null, sinFecha: null, fechaRota: null }
          );
        },
      },
      {
        // Los días de diciembre de 2026: el 14 es lunes, el 19 sábado, el 20 domingo y el 21 lunes. Un menú puesto a partir del martes 15 puede ser
        // para la semana del 21: el sábado y el domingo de esa semana no se sabe si ya se usaba. El del lunes 14, sí. Entre semana vale siempre
        // el que se ve, y el domingo 27, el del 19 ya es de antes de su lunes (el 21).
        nombre: "El fin de semana en que se hizo el menú no se sabe si la comida era la de ese día o la de la semana siguiente",
        ejecutar: () => {
          const D19 = [2026, 11, 19, 12];
          const de = (day, fecha, hoy, ...cuando) => guardarEn(hueco({ day }), { historial: [{ id: "e", generatedAt: local(...cuando), slots: [hueco({ day })] }], fecha, hoy }).slotId;
          return comparar(
            {
              lunesPorAyer: de("Domingo", "2026-12-20", "2026-12-21", ...D19), domingo: de("Domingo", "2026-12-20", "2026-12-20", ...D19), sabado: de("Sábado", "2026-12-19", "2026-12-19", ...D19),
              domingoPorAyer: de("Sábado", "2026-12-19", "2026-12-20", 2026, 11, 15, 9), delLunes: de("Domingo", "2026-12-20", "2026-12-21", 2026, 11, 14, 9), deAntes: de("Domingo", "2026-12-20", "2026-12-21", 2026, 11, 11, 9),
              viernes: de("Viernes", "2026-12-18", "2026-12-18", 2026, 11, 18, 9), siguiente: de("Domingo", "2026-12-27", "2026-12-28", ...D19),
              sinFecha: guardarEn(hueco({ day: "Sábado" }), { historial: [], fecha: "2026-12-19", hoy: "2026-12-19" }).slotId,
            },
            { lunesPorAyer: null, domingo: null, sabado: null, domingoPorAyer: null, delLunes: "m1", deAntes: "m1", viernes: "m1", siguiente: "m1", sinFecha: "m1" }
          );
        },
      },
      {
        // El menú A es del día 1. El 8 se generó otro y el 11 (viernes) se deshizo: vuelve A, con su `_g` del 11. La cena del jueves 10 era del
        // otro. La del viernes, ya de A; y el lunes 14, la del domingo 13 no se sabe (A se puso esa semana, pasado el lunes).
        nombre: "Después de «Deshacer», el menú cuenta desde que se volvió a poner, no desde que se generó",
        ejecutar: () => {
          const de = (day, fecha, hoy) => guardarEn(hueco({ day, _g: [new Date(2026, 11, 11, 9).getTime(), "d"] }), { historial: ANTES, fecha, hoy }).slotId;
          return comparar({ ayer: de("Jueves", "2026-12-10", "2026-12-11"), hoy: de("Viernes", "2026-12-11", "2026-12-11"), domingo: de("Domingo", "2026-12-13", "2026-12-14"), despues: de("Lunes", "2026-12-14", "2026-12-15") }, { ayer: null, hoy: "m1", domingo: null, despues: "m1" });
        },
      },
      {
        // Ayer (lunes 7) se marcó con un menú de ese mismo día, y hoy no se sabría de qué comida era: lo guardado ayer lo dice. No vale si era la
        // cena de otro día, ni si no decía cuál. Aunque hoy sí se sepa de qué es la comida abierta (`seSabe`), manda lo guardado: puede estar
        // abierta la de la otra semana (la 1, cuando se marcó la 2). Con una «Hecha» de otro día, la abierta (`abierta`).
        nombre: "Corregir lo marcado ayer conserva de qué comida era y lo planificado; si no lo decía, sigue sin saberse",
        ejecutar: () => {
          const historial = historialDe(local(2026, 11, 7, 9));
          const antes = { hecha: true, slotId: "viejo", semana: 2, dia: "Lunes", macros: BAJADO, planificado: { kcal: 430 } };
          const de = (anterior, h = historial) => { const r = registroNoHecha(DATA, BAJADO_EN_EL_MENU, OTRA_COSA, { historial: h, fecha: AYER, hoy: HOY, anterior }); return canon([r.slotId, r.semana, r.dia, r.planificado]); };
          const nada = canon([null, null, null, null]);
          return comparar(
            {
              hecha: de(antes), noHecha: de({ hecha: false, slotId: "viejo", semana: 2, dia: "Lunes", planificado: null }), otroDia: de({ ...antes, dia: "Jueves" }), vieja: de({ hecha: true }), marca: de(true),
              sinHueco: de({ hecha: false, otra: true, slotId: null, semana: null, dia: null, planificado: null }), seSabe: de(antes, ANTES), abierta: de({ ...antes, dia: "Jueves" }, ANTES),
              nulo: huecoDeNoHecha(DATA, BAJADO_EN_EL_MENU, { historial, fecha: AYER, hoy: HOY }),
            },
            { hecha: canon(["viejo", 2, "Lunes", { kcal: 430 }]), noHecha: canon(["viejo", 2, "Lunes", null]), otroDia: nada, vieja: nada, marca: nada, sinHueco: nada, seSabe: canon(["viejo", 2, "Lunes", { kcal: 430 }]), abierta: canon(["m1", 1, "Lunes", PROPUESTO]), nulo: null }
          );
        },
      },
      {
        // El 8-dic-2026 es martes; el 1-ene-2027, viernes: ayer es el jueves 31, de otro mes y otro año.
        nombre: "El día sale de la comida abierta: la de hoy, hoy; la de ayer, ayer; las demás, ninguno",
        ejecutar: () => {
          const NOMBRES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
          const nombre = (f) => NOMBRES[new Date(f + "T12:00:00").getDay()];
          const de = (day, hoy) => fechaDeNoHecha({ day }, hoy, nombre);
          return comparar(
            { hoy: de("Martes", HOY), ayer: de("Lunes", HOY), manana: de("Miércoles", HOY), anteayer: de("Domingo", HOY), anio: de("Jueves", "2027-01-01") },
            { hoy: HOY, ayer: AYER, manana: null, anteayer: null, anio: "2026-12-31" }
          );
        },
      },
      {
        // Dos preguntas distintas. Lo de antes de este cambio (`true`, un registro sin macros) sigue como estaba.
        nombre: "estaHecha, macrosDe y respuestaDe con cada marca, y con las de antes",
        ejecutar: () => {
          const tres = (r) => canon([estaHecha(r), macrosDe(r), respuestaDe(r)]);
          return comparar(
            {
              hecha: tres(HECHA(500)), nada: tres(NADA), otra: tres(OTRA), otraConMacros: tres({ ...OTRA, macros: CERO }), sinMarcar: tres(undefined), quitada: tres(null),
              vieja: tres(true), sinMacros: tres({ hecha: true }), textoSuelto: tres("si"),
            },
            {
              hecha: canon([true, { kcal: 500, prot: 50, fat: 5, carb: 100 }, null]), nada: canon([false, CERO, "no_comi"]), otra: canon([false, null, "otra_cosa"]),
              otraConMacros: canon([false, null, "otra_cosa"]), sinMarcar: canon([false, null, null]), quitada: canon([false, null, null]),
              vieja: canon([true, null, null]), sinMacros: canon([true, null, null]), textoSuelto: canon([true, null, null]),
            }
          );
        },
      },
    ],
  };
}

function grupoLectores() {
  // Cuatro días de diciembre con cuatro comidas al día. El 7: 500 + 800 + 300 y la cena «No comí» = 1600 kcal. El 8, lo mismo con «Comí
  // otra cosa». El 9, todo hecho: 500 + 800 + 300 + 400 = 2000. El 10, solo la cena, «No comí».
  const tres = { Desayuno: HECHA(500), Comida: HECHA(800), Merienda: HECHA(300) };
  const cc = {
    "2026-12-07": { ...tres, Cena: NADA }, "2026-12-08": { ...tres, Cena: OTRA }, "2026-12-09": { ...tres, Cena: HECHA(400) }, "2026-12-10": { Cena: NADA },
  };
  const perfil = { repartoComidas: { Desayuno: 0.25, Comida: 0.35, Merienda: 0.1, Cena: 0.3 } };
  const serie = (comidas) => construirSerie({ data: { perfil, comidasCompletadas: comidas }, hoy: "2026-12-10" });
  return {
    grupo: "«No la hice»: los totales del día, del mes, del menú y de la exportación",
    casos: [
      {
        // Comidas hechas: 3 de 4 = 75 % con las dos respuestas. HECHA da un décimo de las kcal en proteína: 160 g, 200 g.
        nombre: "La serie de cada día: 500 + 800 + 300 y «No comí» son 1600 kcal; con «Comí otra cosa» no se sabe; las dos, 75 % de comidas hechas",
        ejecutar: () => {
          const s = serie(cc);
          const d = (f) => { const x = s.dias.find((y) => y.fecha === f); return `${x.kcal}|${x.prot}|${x.hechas}`; };
          return comparar(
            { nada: d("2026-12-07"), otra: d("2026-12-08"), todo: d("2026-12-09"), soloCena: d("2026-12-10") },
            { nada: "1600|160|75", otra: "null|null|75", todo: "2000|200|100", soloCena: "null|null|0" }
          );
        },
      },
      {
        // El primer día de uso es el 8, con solo un «No la hice»: desde ahí un día sin marcar es un 0 %, y el de antes no tiene dato.
        nombre: "Marcar «No la hice» también es usar la app: cuenta como primer día",
        ejecutar: () => {
          const s = serie({ "2026-12-08": { Cena: OTRA } });
          const h = (f) => s.dias.find((x) => x.fecha === f).hechas;
          return comparar({ lunes: h("2026-12-07"), martes: h("2026-12-08"), miercoles: h("2026-12-09") }, { lunes: null, martes: 0, miercoles: 0 });
        },
      },
      {
        // Hechas: 3 + 3 + 4 + 0 = 10, de 4 × 10 días = 40: el 25 %. Se juzgan el 7 y el 9; el 8 no se sabe, y al 10 le faltan comidas.
        // Con 180 g de proteína de objetivo, el 90 % son 162: el 9 (200 g) llega y el 7 (160 g) no: 50 %.
        nombre: "El mes: las no hechas no cuentan como completadas; «No comí» se juzga con lo comido y «Comí otra cosa» no se juzga",
        ejecutar: () => {
          const r = calcularResumenMensual({ perfil, comidasCompletadas: cc }, "2026-12", new Date(2026, 11, 10, 12));
          const c = cumplimientoMacrosMes(cc, "2026-12", { kcal: 2000, prot: 180, carb: 100, fat: 10 }, Object.keys(perfil.repartoComidas));
          return comparar(
            { n: contarComidasCompletadas(cc, "2026-12"), pct: r.porcentaje, dias: c.dias, sinDetalle: c.sinDetalle, incompletos: c.incompletos, prot: c.prot.pct, carb: c.carb.pct },
            { n: 10, pct: 25, dias: 2, sinDetalle: 1, incompletos: 1, prot: 50, carb: 100 }
          );
        },
      },
      {
        // Diciembre hasta el 10, sin entrenos: (75 + 75 + 100 + 0) / 10 días = 25 %.
        nombre: "La constancia del informe cruzado cuenta solo las hechas",
        ejecutar: () => {
          const r = informeCruzadoMes({ data: { perfil, comidasCompletadas: cc }, sesionesMes: [], sesionesMesAnterior: [], ejercicioDe: () => null, mesISO: "2026-12", hoy: "2026-12-10" });
          return comparar({ sin: r.constancia.sinEntreno }, { sin: 25 });
        },
      },
      {
        // Marcada el 7-dic. El 20 hace 13 días: 0. El 21 hace 14, el menú ha dado la vuelta: las suyas, 600. «Comí otra cosa», 600 siempre.
        // Con las dos cenas del día (la otra, sin marcar): 0 + 600 y una comida no comida.
        nombre: "En el menú, «No comí» pone la comida a 0 durante 14 días; después el mismo menú es otra vuelta. «Comí otra cosa» no la cambia",
        ejecutar: () => {
          const con = (r) => ({ ...DATA, comidasCompletadas: { "2026-12-07": { Cena: r } } });
          const menu = [hueco(), hueco({ id: "m2" })];
          const dia = (r, hoy) => { const x = totalesDiaReal(con(r), menu, 1, "Lunes", hoy); return `${Math.round(x.kcal)}|${x.cambiadas}|${x.noComidas}`; };
          const una = totalesComidaReal(con(NADA), hueco(), indiceRegistros(con(NADA).comidasCompletadas, "2026-12-08"));
          const x = totalesComidaReal(con(OTRA), hueco(), indiceRegistros(con(OTRA).comidasCompletadas, "2026-12-08"));
          const deLaOtra = `${Math.round(x.kcal)}|${x.noComida}|${x.cambiada}|${x.otraCosa}`;
          return comparar(
            { dia0: dia(NADA, "2026-12-07"), dia13: dia(NADA, "2026-12-20"), dia14: dia(NADA, "2026-12-21"), otra: dia(OTRA, "2026-12-08"), una: `${una.kcal}|${una.noComida}|${una.cambiada}|${una.otraCosa}`, laOtra: deLaOtra },
            { dia0: "600|0|1", dia13: "600|0|1", dia14: "1200|0|0", otra: "1200|0|0", una: "0|true|false|false", laOtra: "600|false|false|true" }
          );
        },
      },
      {
        // Pollo y arroz a 0 raciones: 0 kcal, y se sabe. El hueco vacío («+ +»), uno con solo la verdura (no cuenta) y uno cuyos platos ya no están
        // en el catálogo también suman 0, pero no hay ninguna cifra que enseñar. Sin tocar nada, 150 + 280 = 430. «No comí» es 0 aunque falte todo.
        nombre: "Una comida con todo a 0 raciones enseña 0 kcal; un hueco vacío o sin datos, ninguna cifra",
        ejecutar: () => {
          const de = (h, comidas = {}) => { const x = totalesComidaReal({ ...DATA, comidasCompletadas: comidas }, h, indiceRegistros(comidas, "2026-12-08")); return `${Math.round(x.kcal)}|${x.conCifra}`; };
          const vacio = { protein: null, carbo: null, verdura: null, raciones: {} };
          return comparar(
            {
              aCero: de(hueco({ raciones: { protein: 0, carbo: 0 } })), normal: de(hueco({ raciones: {} })), vacio: de(hueco(vacio)), verdura: de(hueco({ ...vacio, verdura: "Brócoli" })),
              sinDatos: de(hueco({ protein: "Pavo", carbo: "Quinoa", raciones: { protein: 2 } })), noComi: de(hueco(vacio), { "2026-12-07": { Cena: NADA } }),
            },
            { aCero: "0|true", normal: "430|true", vacio: "0|false", verdura: "0|false", sinDatos: "0|false", noComi: "0|true" }
          );
        },
      },
      {
        // La vuelta anterior: con cambios el 1-nov y «No comí» el 15-nov. El 1-dic ninguna de las dos es de esta vuelta: las del menú. Y si
        // se comió con cambios después de un «No comí», manda lo último.
        nombre: "Manda la última marca de cada comida; un «No comí» de la vuelta anterior no deja ver lo de antes",
        ejecutar: () => {
          const cambiada = { hecha: true, slotId: "m1", macros: BAJADO, cambios: { protein: { omitido: true } } };
          const de = (comidas, hoy) => { const x = totalesDiaReal({ ...DATA, comidasCompletadas: comidas }, [hueco()], 1, "Lunes", hoy); return `${Math.round(x.kcal)}|${x.cambiadas}|${x.noComidas}`; };
          return comparar(
            {
              vieja: de({ "2026-11-01": { Cena: cambiada }, "2026-11-15": { Cena: NADA } }, "2026-12-01"),
              despues: de({ "2026-11-29": { Cena: NADA }, "2026-11-30": { Cena: cambiada } }, "2026-12-01"),
              // Lo que no dice de qué comida era (de antes de B1+B3, o un «No la hice» de ayer sin saber cuál) no entra.
              sinHueco: indiceRegistros({ "2026-11-30": { Desayuno: true, Comida: { hecha: true }, Merienda: null, Cena: { ...NADA, slotId: null } } }, "2026-12-01").size,
            },
            { vieja: "600|0|0", despues: "420|1|0", sinHueco: 0 }
          );
        },
      },
      {
        // Las columnas nuevas, al final. «No comí»: hecha 0 y macros a 0; «Comí otra cosa»: macros vacías. `con_cambios`, solo en las hechas.
        nombre: "comidas-hechas: la respuesta, la semana y el día del menú y lo previsto; lo que no se sabe, vacío",
        ejecutar: () => {
          const r = registroComida(DATA, BAJADO_EN_EL_MENU, null, ANTES);
          const deHoy = { historial: ANTES, fecha: "2026-12-08", hoy: "2026-12-08" };
          const exp = construirExportacion({
            ahora: 0,
            datos: { comidasCompletadas: { "2026-12-08": {
              Desayuno: registroNoHecha(DATA, hueco(), NO_COMI, { historial: [], fecha: "2026-12-08", hoy: "2026-12-09" }), Comida: registroNoHecha(DATA, hueco(), OTRA_COSA, deHoy),
              Merienda: registroNoHecha(DATA, hueco(), NO_COMI, deHoy), Cena: r,
            } } },
          });
          return comparar(
            { cabecera: CABECERAS.comidasHechas.join(";"), filas: filasComidasHechas(exp).map((f) => f.join(";")).join("\n"), json: canon(exp.datos.comidasCompletadas["2026-12-08"].Cena) },
            {
              cabecera: "fecha;comida;hecha;kcal;prot_g;grasa_g;carb_g;con_cambios;id_menu;respuesta;semana_menu;dia_menu;kcal_prevista;prot_prevista_g;grasa_prevista_g;carb_prevista_g;extras",
              filas: [
                "2026-12-08;Desayuno;0;0;0;0;0;;;no_comi;;;;;;;", "2026-12-08;Comida;0;;;;;;m1;otra_cosa;1;Lunes;600;44.4;4.8;93.6;",
                "2026-12-08;Merienda;0;0;0;0;0;;m1;no_comi;1;Lunes;600;44.4;4.8;93.6;", "2026-12-08;Cena;1;320;38.8;4;31.2;0;m1;;1;Lunes;600;44.4;4.8;93.6;",
              ].join("\n"),
              json: canon(r),
            }
          );
        },
      },
    ],
  };
}

// ---------- La despensa ----------
// Como la pantalla: con lo que se ve (la despensa y las comidas) y el menú confirmado o no. 500 g de arroz y 600 de pollo en casa; la
// comida (hueco()) lleva 120 g de arroz y 180 de pollo: al marcarla «Hecha» quedan 380 y 420.
const F = "2026-11-29";
const KM = claveMesComidas(F.slice(0, 7));
const MENU = [hueco(), hueco({ id: "m2", day: "Martes" })];
const enCasa = (extra = {}) => ({ ...despensaVacia(), menuConfirmadoId: "m1", items: [{ id: "a", foodId: "arroz", zona: "despensa", gramos: 500 }, { id: "p", foodId: "pollo", zona: "nevera", gramos: 600 }], ...extra });
const gramos = (P) => (P ? P.items.map((i) => i.gramos).join("|") : "—");
const REGISTRO = { hecha: () => registroComida(DATA, hueco(), null, ANTES), nada: () => ({ ...NADA, semana: 1, dia: "Lunes" }), otra: () => ({ ...OTRA, semana: 1, dia: "Lunes" }), quitar: () => null };
const opDe = (comidas, P, cual, registro = REGISTRO[cual]()) => opComidaConDespensa(
  { ...DATA, comidasCompletadas: comidas }, P, MENU, { fecha: F, tipo: "Cena", registro, meal: MENU[0], cambios: (registro && registro.cambios) || null }
);

// Una persona con un aparato: cada paso es lo que toca («hecha», «nada», «otra», «quitar») o un recuento del arroz en gramos, a horas
// seguidas. Devuelve el estado y los gramos (arroz|pollo) después de cada paso.
function pasos(P, lista) {
  let e = { [D]: congelar(datosNuevos()), [PK]: congelar(P), [KM]: null };
  const vistos = [];
  lista.forEach((paso, i) => {
    const creada = Date.parse(`${F}T10:00:00Z`) + i * HORA;
    const comidas = datosConComidas(e[D], [e[KM]], creada).comidasCompletadas;
    const o = typeof paso === "number" ? opEditar(e[PK], "a", { gramos: paso }, undefined, { fecha: F }) : opDe(comidas, e[PK], paso);
    if (o) {
      const r = aplicarOperacion(REG, congelar({ id: `o${i}`, op: o.nombre, args: o.args, creada, claves: REG.clavesDe({ op: o.nombre, args: o.args }), estado: "pendiente" }), e, creada);
      e = r.estados;
    }
    vistos.push(gramos(e[PK]));
  });
  return { e, vistos: vistos.join(" "), marca: ((e[KM] && e[KM].comidasCompletadas[F]) || {}).Cena };
}

function grupoDespensa() {
  return {
    grupo: "«No la hice» y la despensa: devuelve lo descontado y no descuenta nada",
    casos: [
      {
        nombre: "De «Hecha» a «No comí» y a «Comí otra cosa»: vuelve todo (500 y 600); de nuevo «Hecha», se descuenta; y al quitarla, vuelve",
        ejecutar: () => {
          const r = pasos(enCasa(), ["hecha", "nada", "otra", "hecha", "quitar"]);
          return comparar({ vistos: r.vistos, consumos: canon(r.e[PK].consumos), marca: r.marca === undefined }, { vistos: "380|420 500|600 500|600 380|420 500|600", consumos: "{}", marca: true });
        },
      },
      {
        nombre: "«No la hice» de una comida sin marcar no toca la despensa, y quitarla tampoco",
        ejecutar: () => {
          const r = pasos(enCasa(), ["nada"]);
          return comparar(
            { vistos: pasos(enCasa(), ["nada", "quitar"]).vistos, marca: canon(r.marca), consumo: canon({ ...r.e[PK].consumos[F].Cena, _t: 0 }) },
            { vistos: "500|600 500|600", marca: canon(REGISTRO.nada()), consumo: canon({ slotId: "m1", items: [], _t: 0 }) }
          );
        },
      },
      {
        // El recuento (300 g de arroz) es posterior a «No la hice» y anterior a «Hecha»: descuenta de lo recontado, 300 − 120 = 180. Si
        // «Hecha» heredara la hora de «No la hice», el recuento la taparía y se quedaría en 300.
        nombre: "«No la hice», un recuento y «Hecha»: se descuenta del recuento (180)",
        ejecutar: () => comparar({ vistos: pasos(enCasa(), ["nada", 300, "hecha"]).vistos }, { vistos: "500|600 300|600 180|420" }),
      },
      {
        // Al revés, corregir una «Hecha» sigue usando su hora: el recuento ya la incluía, y no se devuelve el arroz (300). El pollo, sí.
        nombre: "«Hecha», un recuento y «No la hice»: lo recontado se queda (300) y lo demás vuelve",
        ejecutar: () => comparar({ vistos: pasos(enCasa(), ["hecha", 300, "nada"]).vistos }, { vistos: "380|420 300|420 300|600" }),
      },
      {
        // Sin confirmar y sin nada descontado, no se toca. Con algo descontado de cuando estaba confirmado, se devuelve igual.
        nombre: "Con el menú sin confirmar: nada que descontar, pero lo descontado antes se devuelve",
        ejecutar: () => {
          const P = enCasa({ menuConfirmadoId: null });
          const hecha = pasos(enCasa(), ["hecha"]);
          const sinConfirmar = { ...hecha.e[PK], menuConfirmadoId: null };
          const o = opDe({ [F]: { Cena: hecha.marca } }, sinConfirmar, "nada");
          return comparar(
            { sin: canon(opDe({}, P, "nada").args.descuento), con: canon(o.args.descuento), hecha: canon(opDe({}, P, "hecha").args.descuento) },
            { sin: "null", con: canon({ slotId: "m1", necesidades: [] }), hecha: "null" }
          );
        },
      },
      {
        // El consumo es el que saca una comida de la lista de la compra. La cena no hecha del lunes ya no hace falta: quedan los 120 g de
        // la del martes. Sin saber qué comida era (ayer, con un menú de hoy), las dos siguen pendientes: 240 g.
        nombre: "La lista de la compra deja de contar la comida no hecha, salvo que no se sepa cuál era",
        ejecutar: () => {
          const necesito = (registro) => {
            const o = opDe({}, enCasa(), null, registro);
            const e = { [D]: datosNuevos(), [PK]: enCasa(), [KM]: null };
            const r = aplicarOperacion(REG, congelar({ id: "x", op: o.nombre, args: o.args, creada: 1e12, claves: REG.clavesDe({ op: o.nombre, args: o.args }), estado: "pendiente" }), e, 1e12);
            return calcularListaNeta(DATA, MENU, "todo", r.estados[PK]).find((f) => f.foodId === "arroz").necesito;
          };
          return comparar({ sabida: necesito(REGISTRO.nada()), sinSaber: necesito({ ...REGISTRO.nada(), slotId: null }) }, { sabida: 120, sinSaber: 240 });
        },
      },
      {
        nombre: "Volver a tocar la misma respuesta no manda nada; cambiar de una a otra, sí",
        ejecutar: () => {
          const comidas = { [F]: { Cena: REGISTRO.nada() } };
          return comparar({ igual: canon(opDe(comidas, enCasa(), "nada")), otra: opDe(comidas, enCasa(), "otra").nombre }, { igual: "null", otra: "ponerComidaConDespensa" });
        },
      },
      {
        // Una operación hecha con la app de antes (sin semana, día ni planificado), que espera en la cola: se guarda tal cual, sin inventar.
        nombre: "Una operación vieja de la cola, sin los datos nuevos, se aplica igual y lo que falta sigue faltando",
        ejecutar: () => {
          const vieja = { hecha: true, slotId: "m1", macros: BAJADO };
          const args = { fecha: F, tipo: "Cena", registro: vieja, descuento: { slotId: "m1", necesidades: [{ foodId: "arroz", gramos: 40 }] }, desde: null };
          const e = { [D]: datosNuevos(), [PK]: enCasa(), [KM]: null };
          const r = aplicarOperacion(REG, congelar({ id: "x", op: "ponerComidaConDespensa", args, creada: 1e12, claves: REG.clavesDe({ op: "ponerComidaConDespensa", args }), estado: "pendiente" }), e, 1e12);
          const exp = construirExportacion({ ahora: 0, datos: { comidasCompletadas: r.estados[KM].comidasCompletadas } });
          return comparar(
            { marca: canon(r.estados[KM].comidasCompletadas[F].Cena), casa: gramos(r.estados[PK]), fila: filasComidasHechas(exp)[0].join(";") },
            { marca: canon(vieja), casa: "460|600", fila: `${F};Cena;1;320;38.8;4;31.2;0;m1;;;;;;;;` }
          );
        },
      },
    ],
  };
}

function grupoDosAparatos() {
  async function dos() {
    const m = crearMundo();
    const nube = crearNube(m);
    nube.escribirACiegas(D, JSON.stringify(datosNuevos()));
    nube.escribirACiegas(PK, JSON.stringify(enCasa()));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REG }, [D, PK]);
    const b = await abrir(m, B, { registro: REG }, [D, PK]);
    // El mes de la comida se escucha mientras una pantalla lo usa, como hace useDatos.
    for (const p of [a, b]) p.motor.usar(KM);
    await m.avanzar(1000);
    const toca = (p, cual) => {
      const comidas = datosConComidas(p.motor.valor(D), [p.motor.valor(KM)], m.ahora()).comidasCompletadas;
      const o = opDe(comidas, p.motor.valor(PK), cual);
      return o ? p.motor.hacer(o.nombre, o.args).resultado : "nada";
    };
    const cena = (doc) => { const x = doc && doc.comidasCompletadas[F] && doc.comidasCompletadas[F].Cena; return x ? respuestaDe(x) || "hecha" : "sin marcar"; };
    const ver = () => [nube.doc.bind(nube), a.motor.valor.bind(a.motor), b.motor.valor.bind(b.motor)].map((de) => `${cena(de(KM))} ${gramos(de(PK))}`);
    return { m, A, a, b, toca, ver, colas: () => estadosCola(a) + estadosCola(b) };
  }
  const enTodos = (x) => canon([x, x, x]);
  return {
    grupo: "«No la hice» con dos aparatos",
    casos: [
      {
        // A marca «Hecha» y le llega a B, que la pasa a «No comí» sin conexión en A. Al volver: «No comí» y todo en casa.
        nombre: "«Hecha» en uno y «No comí» en el otro: gana lo último y la despensa recupera lo descontado, en los dos",
        ejecutar: async () => {
          const { m, A, a, b, toca, ver, colas } = await dos();
          toca(a, "hecha");
          await m.avanzar(10000);
          const primero = canon(ver());
          A.desconectar();
          toca(b, "nada");
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar({ primero, final: canon(ver()), colas: colas() }, { primero: enTodos("hecha 380|420"), final: enTodos("no_comi 500|600"), colas: "" });
        },
      },
      {
        // B no ha visto la «Hecha» de A cuando marca «Comí otra cosa» (está sin conexión, un minuto después): su operación lleva la lista
        // vacía aunque no vea ningún consumo, y al llegar devuelve lo que descontó A.
        nombre: "«Hecha» en uno sin que el otro la vea, y «Comí otra cosa» en el otro después: se devuelve igual",
        ejecutar: async () => {
          const { m, A, a, b, toca, ver, colas } = await dos();
          A.desconectar();
          toca(a, "hecha");
          await m.avanzar(MIN);
          toca(b, "otra");
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar({ final: canon(ver()), colas: colas() }, { final: enTodos("otra_cosa 500|600"), colas: "" });
        },
      },
      {
        // Lo mismo, con «Hecha» después de «No comí»: gana «Hecha» y se descuenta una vez.
        nombre: "«No comí» sin conexión y «Hecha» en el otro después: queda hecha y descontada una sola vez",
        ejecutar: async () => {
          const { m, A, a, b, toca, ver, colas } = await dos();
          A.desconectar();
          toca(a, "nada");
          await m.avanzar(MIN);
          toca(b, "hecha");
          await m.avanzar(10000);
          A.conectar();
          await m.avanzar(10000);
          return comparar({ final: canon(ver()), colas: colas() }, { final: enTodos("hecha 380|420"), colas: "" });
        },
      },
      {
        // Sin conexión, en el mismo aparato: hecha, no comí y quitarla. Al volver, sin marca y todo en casa.
        nombre: "Varios toques sin conexión: al volver queda el último",
        ejecutar: async () => {
          const { m, A, a, toca, ver, colas } = await dos();
          A.desconectar();
          for (const x of ["hecha", "nada", "otra"]) { toca(a, x); await m.avanzar(1000); }
          const antes = ver()[1];
          A.conectar();
          await m.avanzar(10000);
          const otra = canon(ver());
          toca(a, "quitar");
          await m.avanzar(10000);
          return comparar({ antes, otra, final: canon(ver()), colas: colas() }, { antes: "otra_cosa 500|600", otra: enTodos("otra_cosa 500|600"), final: enTodos("sin marcar 500|600"), colas: "" });
        },
      },
    ],
  };
}
