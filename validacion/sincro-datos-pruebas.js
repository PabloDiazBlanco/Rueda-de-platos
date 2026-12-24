// Casos de las operaciones de los datos principales (data-v1) para el motor de sincronización entre aparatos (R4,
// subtarea S2a). Las operaciones están en logica/datos-operaciones.js; el diseño, en
// local/auditoria-2026-11/13-r4-diseno-sincronizacion.md (§5.1, §5.6 y §5.13), y el motor, en
// documentacion/sincronizacion.md. Los importa validacion/tests.js. No forma parte de la app.
//
// Dos clases de casos, como los de Cuerpo (validacion/sincro-pruebas.js, de donde salen la nube falsa y los aparatos):
// - **cada operación sobre un documento pequeño escrito a mano**, aplicada como lo hacen la transacción y la pantalla
//   (`aplicarOperacion`): determinista, idempotente (repetida, «hecha»), descartada cuando falta lo que edita, y el
//   cambio hecho más tarde gana aunque llegue antes el otro;
// - **dos aparatos con el registro de data-v1 sobre la nube falsa**: lo que pasa de verdad cuando los dos cambian a la
//   vez, con y sin conexión.
// Aquí se monta un registro solo con `data-v1` (se escribieron en S2a, antes de que entrara en el de la app); los casos con
// el registro de la app, el que crea auth-bootstrap.jsx, están en validacion/sincro-pantallas-pruebas.js (S2b). Desde R4 · S5b
// `ponerComida` y `quitarComida` no son de data-v1 sino del área de las comidas por meses (logica/comidas-meses.js), que con
// data-v1 en la versión 1 (la de todos los documentos de estos casos) escribe en él con la lógica de siempre: el registro lleva
// también esa área, y lo que se aplica lleva el mes de las comidas de estos casos (noviembre de 2026, sin documento).
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos (las cuentas, en el
// comentario de cada uno).

import { congelar, iguales } from "sincro-sellos";
import { crearRegistro, aplicarOperacion } from "sincro-operaciones";
import { juntarAreas } from "sincro-registro";
import { PATRONES_COMIDAS, OPERACIONES_COMIDAS_MESES, claveMesComidas } from "comidas-meses";
import { cubre } from "sincro-cola";
import { migrateData } from "migraciones";
import { FOODS_SEED } from "datos-iniciales";
import {
  CLAVE_DATOS, CLAVES_DATOS, OPERACIONES_DATOS, migrarDatos, podarDatos, datosNuevos, cambiosEntre, argsPonerPesada,
  argsCerrarCiclo,
} from "datos-operaciones";
import {
  comparar, json, T0, MIN, HORA, DIA, crearMundo, crearNube, crearAparato, abrir, estadosCola, escriturasDe, canon,
} from "./sincro-pruebas.js";

const D = CLAVE_DATOS;
const REGD = crearRegistro(juntarAreas([
  { area: "datos", claves: CLAVES_DATOS, operaciones: OPERACIONES_DATOS },
  { area: "comidas", claves: {}, patrones: PATRONES_COMIDAS, operaciones: OPERACIONES_COMIDAS_MESES },
]));
const KM = claveMesComidas("2026-11");
const F = "2026-11-19";
const F2 = "2026-11-20";
const entradaD = (id, op, args, creada) => congelar({ id, op, args, creada, claves: REGD.clavesDe({ op, args }) || [], estado: "pendiente" });
// Aplica unas entradas en orden sobre un documento de data-v1 (null = no existe) y devuelve lo que queda y cada resultado.
function aplicarD(doc, entradas, ahora = T0 + HORA) {
  let e = { [D]: congelar(doc), [KM]: null };
  const res = [];
  for (const x of entradas) {
    const r = aplicarOperacion(REGD, x, e, ahora);
    if (r.apartar) {
      res.push("apartada:" + r.apartar);
      continue;
    }
    res.push(r.resultado);
    e = r.estados;
  }
  return { doc: e[D], resultados: res.join(",") };
}

// Un perfil completo. Su metabolismo basal (Mifflin-St Jeor, mujer): 10 × 60 + 6,25 × 165 − 5 × edad − 161. Con el
// año 2026 (edad 36): 600 + 1031,25 − 180 − 161 = 1290,25 → 1290.
const ANA = { nombre: "Ana", sexo: "mujer", anioNacimiento: 1990, altura: 165, peso: 60, palBase: "escritorio", entrenamientos: [], objetivo: "mantenimiento", calibracionKcal: 0 };
const P0 = { id: "p0", fecha: "2026-11-10", peso: 81, atipico: false, motivo: "" };
const pesoBase = (extra = {}) => ({ vecesSemana: 3, duracionSemanas: 3, cicloInicio: "2026-11-10", entradas: [P0], historial: [], recordatorioDescartadoFecha: null, historialCiclos: [], pausas: [], ...extra });
const pesadas = (ps) => ps.map((p) => `${p.id}:${p.peso}`).join(",");

// Un ciclo de peso listo para cerrarse, en definición, con calibración −100. Pesadas normales a los días 0, 7 y 14 (81,
// 79,5 y 78) y una atípica (85, viaje), que no cuenta. Regresión: Σx = 21, Σy = 238,5, Σxy = 0 + 556,5 + 1092 = 1648,5,
// Σx² = 245; pendiente = (3 × 1648,5 − 21 × 238,5) / (3 × 245 − 21²) = −63 / 294 = −0,2143 kg/día → −1,5 kg/semana; peso
// medio 79,5 → −1,5 / 79,5 = −1,886792 %/semana. En definición, más de 1,5 % → «accion», ajuste sugerido +200 kcal.
// Con el peso del perfil a 78 (la última normal), hombre de 1990 en 2026: 10 × 78 + 6,25 × 180 − 180 + 5 = 1730.
const PERFIL_CIERRE = { sexo: "hombre", anioNacimiento: 1990, altura: 180, peso: 80, palBase: "escritorio", entrenamientos: [], objetivo: "definicion", calibracionKcal: -100 };
const ENTRADAS_CIERRE = [
  { id: "a1", fecha: "2026-10-29", peso: 81, atipico: false, motivo: "" },
  { id: "a2", fecha: "2026-11-05", peso: 79.5, atipico: false, motivo: "" },
  { id: "a3", fecha: "2026-11-12", peso: 78, atipico: false, motivo: "" },
  { id: "a4", fecha: "2026-11-18", peso: 85, atipico: true, motivo: "Viaje" },
];
const docCierre = () => ({
  version: 1,
  perfil: PERFIL_CIERRE,
  perfilOnboardingDone: true,
  pesoTracking: {
    vecesSemana: 3, duracionSemanas: 3, cicloInicio: "2026-10-29", entradas: ENTRADAS_CIERRE,
    historial: [{ id: "v1", fecha: "2026-10-01", peso: 82, atipico: false, motivo: "" }], recordatorioDescartadoFecha: "2026-11-18",
    historialCiclos: [{ inicio: "2026-10-08", fin: "2026-10-29", pctSemana: -0.5, nivel: "optimo", ajusteKcalAplicado: 0, pesoActualizado: false, pausas: [] }],
    pausas: [{ inicio: "2026-11-01", fin: "2026-11-03", motivo: "" }, { inicio: "2026-11-15", fin: null, motivo: "viaje" }],
  },
});
const ARGS_CIERRE = { cicloInicio: "2026-10-29", fecha: F, ajusteKcal: 200, pesoNuevo: 78, objetivo: "definicion", anio: 2026 };
const redondear = (x) => (typeof x === "number" ? Math.round(x * 1e6) / 1e6 : x);

export function gruposSincronizacionDatos() {
  return [grupoPerfilYPeso(), grupoCatalogoComidasListas(), grupoDatosDosAparatos()];
}

function grupoPerfilYPeso() {
  return {
    grupo: "Sincronización (R4, S2a): perfil, alta y peso como operaciones",
    casos: [
      {
        // e1 cambia solo el nombre: el peso de antes se queda, y los objetivos se recalculan con el año de la operación
        // (2026 → 1290). Repetida (respuesta perdida), hecha. e0, el nombre hecho antes en otro aparato, pierde (hecha).
        // e2, el peso, también hecho antes, pero es otro campo: se queda, con el año 2027 (edad 37):
        // 10 × 62 + 1031,25 − 185 − 161 = 1305,25 → 1305.
        nombre: "editarPerfil: solo lo cambiado, cada campo con su sello; objetivos con el año de la operación; repetida o del mismo campo hecha antes, en silencio",
        ejecutar: () => {
          const x = aplicarD({ version: 1, perfil: ANA, objetivos: { kcal: 1 } }, [entradaD("e1", "editarPerfil", { cambios: { nombre: "Ana B." }, anio: 2026 }, T0)]);
          const y = aplicarD(x.doc, [
            entradaD("e1", "editarPerfil", { cambios: { nombre: "Ana B." }, anio: 2026 }, T0),
            entradaD("e0", "editarPerfil", { cambios: { nombre: "Viejo" }, anio: 2026 }, T0 - 5),
            entradaD("e2", "editarPerfil", { cambios: { peso: 62 }, anio: 2027 }, T0 - 3),
          ]);
          const p = y.doc.perfil;
          return comparar(
            { r1: x.resultados, bmr1: x.doc.objetivos.bmr, r2: y.resultados, perfil: `${p.nombre}|${p.peso}|${p.calibracionKcal}`, bmr2: y.doc.objetivos.bmr, sellos: canon(y.doc._sellos) },
            { r1: "aplicada", bmr1: 1290, r2: "hecha,hecha,aplicada", perfil: "Ana B.|62|0", bmr2: 1305, sellos: canon({ "perfil.nombre": [T0, "e1"], "perfil.peso": [T0 - 3, "e2"] }) }
          );
        },
      },
      {
        // f1 cambia de fase: la calibración vuelve a 0 aunque su sello sea más nuevo (es una regla, no un dato), y el 500
        // que mandaba la pantalla se ignora (savePerfil tampoco lo aceptaba); el sello de la calibración se queda como
        // estaba (f1 es más vieja). f2, sin cambio de fase, la deja en −100. f3 crea el perfil de quien saltó el alta,
        // con la calibración a 0 y sin objetivos (le faltan datos). f4 la pone a 0 en un perfil que no la tenía. f5 solo
        // traía la calibración: no cambia nada.
        nombre: "editarPerfil: cambiar de fase pone la calibración a 0; sin cambio, se queda; la de la pantalla se ignora; crea el perfil si falta",
        ejecutar: () => {
          const def = { version: 1, perfil: { ...ANA, objetivo: "definicion", calibracionKcal: -100 }, _sellos: { "perfil.calibracionKcal": [T0 + 10, "x"] } };
          const a = aplicarD(def, [entradaD("f1", "editarPerfil", { cambios: { objetivo: "volumen", calibracionKcal: 500 }, anio: 2026 }, T0)]);
          const b = aplicarD(def, [entradaD("f2", "editarPerfil", { cambios: { nombre: "Z" }, anio: 2026 }, T0 + 20)]);
          const c = aplicarD({ version: 1 }, [entradaD("f3", "editarPerfil", { cambios: { nombre: "Nuevo", idioma: "en" }, anio: 2026 }, T0)]);
          const d = aplicarD({ version: 1, perfil: { nombre: "A" } }, [entradaD("f4", "editarPerfil", { cambios: { idioma: "ca" }, anio: 2026 }, T0)]);
          const e = aplicarD(def, [entradaD("f5", "editarPerfil", { cambios: { calibracionKcal: 300 }, anio: 2026 }, T0 + 30)]);
          return comparar(
            {
              a: `${a.resultados}|${a.doc.perfil.objetivo}|${a.doc.perfil.calibracionKcal}|${json(a.doc._sellos["perfil.calibracionKcal"])}`,
              b: b.doc.perfil.calibracionKcal, c: canon(c.doc.perfil), cObjetivos: json(c.doc.objetivos), d: canon(d.doc.perfil), e: e.resultados,
            },
            {
              a: `aplicada|volumen|0|${json([T0 + 10, "x"])}`, b: -100, c: canon({ nombre: "Nuevo", idioma: "en", calibracionKcal: 0 }), cObjetivos: "null",
              d: canon({ nombre: "A", idioma: "ca", calibracionKcal: 0 }), e: "hecha",
            }
          );
        },
      },
      {
        // El alta, en orden: g1 pone el perfil (sin perfil: se aplica) y sus objetivos (1290); repetida, su sello dice que
        // ya está (hecha, sin aviso); g2, de otro aparato, encuentra perfil: descartada (lo rellenado allí no se guarda). e0,
        // un cambio hecho antes que g1, pierde ante el sello del perfil entero. s1, saltar con perfil puesto, no hace nada.
        // t1 termina el alta con su lista de ingredientes; repetida, hecha; t2, otra que llega con el alta terminada,
        // descartada; c1 (saltar el cuestionario) con el alta terminada, hecha. r1 repite el cuestionario; t0, un final
        // hecho antes de r1 que llega después, ya está superado (hecha); ei, un cambio de ingrediente hecho antes de que el
        // cuestionario rehiciera la lista, pierde ante ella. Aparte: saltar el perfil y saltar el cuestionario con el alta
        // en marcha, se aplican.
        nombre: "El alta: el perfil inicial solo si no hay perfil; terminar el cuestionario solo con el alta en marcha; repetidas, en silencio; lo hecho antes, superado",
        ejecutar: () => {
          const PA = { nombre: "Ana", sexo: "mujer", anioNacimiento: 1990, altura: 165, peso: 60, palBase: "escritorio", entrenamientos: [], objetivo: "mantenimiento", idioma: "es" };
          const ING = [{ id: "i1", name: "Arroz", category: "carbo" }];
          const x = aplicarD({ version: 1, perfilOnboardingDone: false }, [
            entradaD("g1", "guardarPerfilInicial", { perfil: PA, anio: 2026 }, T0),
            entradaD("g1", "guardarPerfilInicial", { perfil: PA, anio: 2026 }, T0),
            entradaD("g2", "guardarPerfilInicial", { perfil: { ...PA, nombre: "Otra" }, anio: 2026 }, T0 + 5),
            entradaD("e0", "editarPerfil", { cambios: { nombre: "X" }, anio: 2026 }, T0 - 1),
            entradaD("s1", "saltarPerfil", {}, T0 + 6),
            entradaD("t1", "terminarAltaConCatalogo", { ingredientes: ING }, T0 + 10),
            entradaD("t1", "terminarAltaConCatalogo", { ingredientes: ING }, T0 + 10),
            entradaD("t2", "terminarAltaConCatalogo", { ingredientes: [{ id: "i9", name: "Nada" }] }, T0 + 12),
            entradaD("c1", "saltarCatalogoAlta", {}, T0 + 13),
            entradaD("r1", "repetirCuestionario", {}, T0 + 20),
            entradaD("t0", "terminarAltaConCatalogo", { ingredientes: [] }, T0 + 15),
            entradaD("ei", "editarIngrediente", { id: "i1", cambios: { name: "Arroz integral" } }, T0 + 8),
          ]);
          const solo = aplicarD({ version: 1, perfilOnboardingDone: false }, [entradaD("s2", "saltarPerfil", {}, T0)]);
          const cat = aplicarD({ version: 1, perfil: PA, perfilOnboardingDone: false }, [entradaD("c2", "saltarCatalogoAlta", {}, T0)]);
          return comparar(
            {
              r: x.resultados, nombre: x.doc.perfil.nombre, alta: x.doc.perfilOnboardingDone, ingredientes: canon(x.doc.ingredients), bmr: x.doc.objetivos.bmr,
              solo: `${solo.resultados}|${solo.doc.perfilOnboardingDone}`, cat: `${cat.resultados}|${cat.doc.perfilOnboardingDone}|${json(cat.doc.ingredients)}`,
            },
            {
              r: "aplicada,hecha,descartada,hecha,hecha,aplicada,hecha,descartada,hecha,aplicada,hecha,hecha", nombre: "Ana", alta: false,
              ingredientes: canon(ING), bmr: 1290, solo: "aplicada|true", cat: "aplicada|true|null",
            }
          );
        },
      },
      {
        // La bienvenida de la primera vez (watchForFirstProfileCompletion, auth-bootstrap.jsx) toma el sello del alta como
        // «el alta ya se hizo alguna vez» (revisión de arreglo-escucha-alta, M2 y S2): si otra operación lo pusiera sin
        // terminarla, las cuentas nuevas dejarían de verla sin que nada avisara. Una cuenta nueva que guarda su perfil
        // inicial (g1) y lo edita (e1), con el alta aún en marcha, no lo tiene: g1 sella `perfil` y e1 `perfil.nombre`.
        // Saltar el cuestionario (c1) termina el alta y sí lo pone.
        nombre: "El sello del alta solo lo ponen las operaciones que la terminan, la saltan o la repiten (la bienvenida de la primera vez depende de eso)",
        ejecutar: () => {
          const PA = { nombre: "Ana", sexo: "mujer", anioNacimiento: 1990, altura: 165, peso: 60, palBase: "escritorio", entrenamientos: [], objetivo: "mantenimiento", idioma: "es" };
          const conSelloDelAlta = (d) => !!d._sellos && Object.prototype.hasOwnProperty.call(d._sellos, "perfilOnboardingDone");
          const x = aplicarD({ version: 1, perfilOnboardingDone: false }, [
            entradaD("g1", "guardarPerfilInicial", { perfil: PA, anio: 2026 }, T0),
            entradaD("e1", "editarPerfil", { cambios: { nombre: "Bea" }, anio: 2026 }, T0 + 1),
          ]);
          const y = aplicarD(x.doc, [entradaD("c1", "saltarCatalogoAlta", {}, T0 + 2)]);
          return comparar(
            {
              enMarcha: `${x.resultados}|${x.doc.perfilOnboardingDone}|${conSelloDelAlta(x.doc)}`,
              terminada: `${y.resultados}|${y.doc.perfilOnboardingDone}|${conSelloDelAlta(y.doc)}`,
            },
            { enMarcha: "aplicada,aplicada|false|false", terminada: "aplicada|true|true" }
          );
        },
      },
      {
        // §5.3 y R3-M1: el portátil, sin conexión, apunta 80,2 a las 7:00 (id pA); el móvil, 80,5 a las 8:00 (id pB), del
        // mismo día. Si llega antes el móvil: pB entra (paso 4) y lo del portátil, por fecha (paso 2), se compara con el
        // sello de pB (8:00): pierde. Si llega antes el portátil: pA entra, y lo del móvil, por fecha, gana al sello de pA
        // (7:00): sustituye el peso pero se queda con el id pA (y con el sello del móvil); repetir lo del portátil (por id,
        // paso 1) ve ese sello más nuevo y no hace nada. En los dos órdenes, 80,5 y una sola pesada de ese día.
        nombre: "ponerPesada: la de las 7:00 que llega después de la de las 8:00 no la pisa; en el otro orden, la de las 8:00 se queda con el id de la que estaba",
        ejecutar: () => {
          const movil = entradaD("m1", "ponerPesada", { id: "pB", fecha: F, peso: 80.5, atipico: false, motivo: "" }, T0 + HORA);
          const portatil = entradaD("t1", "ponerPesada", { id: "pA", fecha: F, peso: 80.2, atipico: false, motivo: "" }, T0);
          const o1 = aplicarD({ version: 1, pesoTracking: pesoBase() }, [movil, portatil]);
          const o2 = aplicarD({ version: 1, pesoTracking: pesoBase() }, [portatil, movil, portatil]);
          return comparar(
            { r1: o1.resultados, e1: pesadas(o1.doc.pesoTracking.entradas), r2: o2.resultados, e2: pesadas(o2.doc.pesoTracking.entradas), sello: json(o2.doc._sellos["pesadas.pA"]) },
            { r1: "aplicada,hecha", e1: "p0:81,pB:80.5", r2: "aplicada,aplicada,hecha", e2: "p0:81,pA:80.5", sello: json([T0 + HORA, "m1"]) }
          );
        },
      },
      {
        // Un ciclo cerrado del 1 al 19 de noviembre y ninguno abierto. q1, del día 10 (antes del cierre): va al historial,
        // en su sitio por fecha (entre el 1 y el 15), sin abrir ciclo (paso 3). q2, del 15: ya hay una de ese día en el
        // historial (h2), se sustituye y se queda su id. q3, del 19 (el mismo día del cierre): va al ciclo nuevo y lo abre
        // (paso 4). q4, del 15 pero hecha antes que q2: pierde ante el sello de h2. Aparte, dos pesadas del mismo día (una
        // en el historial y otra en el ciclo abierto): corregir la del ciclo por su id no toca la otra, y conserva lo que
        // una versión más nueva le haya añadido (`fuente`).
        nombre: "ponerPesada: una de antes de un cierre va al ciclo cerrado; el día del cierre, al nuevo; dos del mismo día, cada una por su id",
        ejecutar: () => {
          const cerrado = pesoBase({ cicloInicio: null, entradas: [], historial: [{ id: "h1", fecha: "2026-11-01", peso: 82 }, { id: "h2", fecha: "2026-11-15", peso: 81 }], historialCiclos: [{ inicio: "2026-11-01", fin: F }] });
          const x = aplicarD({ version: 1, pesoTracking: cerrado }, [
            entradaD("q1", "ponerPesada", { id: "q1", fecha: "2026-11-10", peso: 81.5 }, T0),
            entradaD("q2", "ponerPesada", { id: "q2", fecha: "2026-11-15", peso: 80.9 }, T0 + 1),
            entradaD("q3", "ponerPesada", { id: "q3", fecha: F, peso: 80.7 }, T0 + 2),
            entradaD("q4", "ponerPesada", { id: "q4", fecha: "2026-11-15", peso: 99 }, T0 - 1),
          ]);
          const dos = pesoBase({ cicloInicio: F, entradas: [{ id: "e1", fecha: F, peso: 80.4, atipico: false, motivo: "", fuente: "bascula" }], historial: [{ id: "h1", fecha: F, peso: 80 }], historialCiclos: [{ inicio: "2026-11-01", fin: F }] });
          const y = aplicarD({ version: 1, pesoTracking: dos }, [entradaD("r1", "ponerPesada", { id: "e1", fecha: F, peso: 80.6 }, T0)]);
          const pt = x.doc.pesoTracking;
          return comparar(
            {
              r: x.resultados, historial: pesadas(pt.historial), entradas: pesadas(pt.entradas), cicloInicio: pt.cicloInicio,
              ry: y.resultados, e1: canon(y.doc.pesoTracking.entradas), h1: pesadas(y.doc.pesoTracking.historial),
            },
            {
              r: "aplicada,aplicada,aplicada,hecha", historial: "h1:82,q1:81.5,h2:80.9", entradas: "q3:80.7", cicloInicio: F,
              ry: "aplicada", e1: canon([{ id: "e1", fecha: F, peso: 80.6, atipico: false, motivo: "", fuente: "bascula" }]), h1: "h1:80",
            }
          );
        },
      },
      {
        // Un ciclo abierto con la pesada del 1. El aparato A apunta el 21 (80,4) y el 22 (80,2); llega tarde la del 20
        // (79,0), apuntada por B sin conexión: va al ciclo (paso 4) **en su sitio por fecha**, no al final, y el ciclo
        // sigue empezando el 1. Así lo que la pantalla toma como la pesada más reciente (la última de la lista) es la del
        // 22: es la que ofrece argsCerrarCiclo como peso del perfil (80,2, no 79).
        nombre: "ponerPesada: una que llega tarde al ciclo abierto va en su sitio por fecha, y al cerrar se ofrece la más reciente",
        ejecutar: () => {
          const uno = { id: "p1", fecha: "2026-11-01", peso: 81, atipico: false, motivo: "" };
          const x = aplicarD({ version: 1, pesoTracking: pesoBase({ cicloInicio: "2026-11-01", entradas: [uno] }) }, [
            entradaD("a21", "ponerPesada", { id: "p21", fecha: "2026-11-21", peso: 80.4 }, T0 + 2 * DIA),
            entradaD("a22", "ponerPesada", { id: "p22", fecha: "2026-11-22", peso: 80.2 }, T0 + 3 * DIA),
            entradaD("b20", "ponerPesada", { id: "p20", fecha: "2026-11-20", peso: 79 }, T0 + DIA),
          ], T0 + 3 * DIA);
          const pt = x.doc.pesoTracking;
          const args = argsCerrarCiclo(x.doc, { aplicarKcal: false, actualizarPeso: true }, { fecha: "2026-11-23", anio: 2026 });
          return comparar(
            { r: x.resultados, entradas: pt.entradas.map((p) => p.fecha.slice(8)).join(","), cicloInicio: pt.cicloInicio, pesoNuevo: args.pesoNuevo },
            { r: "aplicada,aplicada,aplicada", entradas: "01,20,21,22", cicloInicio: "2026-11-01", pesoNuevo: 80.2 }
          );
        },
      },
      {
        // x1 cierra con lo aceptado (+200 y el peso 78): calibración −100 + 200 = 100, peso 78, objetivos con él (1730),
        // las pesadas al historial (detrás de v1), la pausa abierta cerrada el día del cierre, el aviso de pesarse olvidado
        // y el resumen arriba del todo (cuentas de la tendencia en la cabecera). Repetida, y la misma desde otro aparato
        // (x2), hechas: ya hay un ciclo con ese inicio. Una pesada del mismo día abre el ciclo siguiente; x3, el mismo
        // ciclo cerrado otro día desde otro aparato que no vio el cierre, también hecha (ya está cerrado). x4, el cierre de
        // un ciclo que nunca ha existido, se descarta. Los datos de x1 son los que da argsCerrarCiclo con lo que se ve; sin
        // aceptar nada, ajuste 0 y sin peso.
        nombre: "cerrarCiclo: con lo aceptado; repetido o desde otro aparato (también otro día), en silencio; el de un ciclo que no existe, descartado",
        ejecutar: () => {
          const x = aplicarD(docCierre(), [
            entradaD("x1", "cerrarCiclo", ARGS_CIERRE, T0),
            entradaD("x1", "cerrarCiclo", ARGS_CIERRE, T0),
            entradaD("x2", "cerrarCiclo", ARGS_CIERRE, T0 + 1),
            entradaD("n1", "ponerPesada", { id: "n1", fecha: F, peso: 78.2 }, T0 + 2),
            entradaD("x3", "cerrarCiclo", { ...ARGS_CIERRE, fecha: F2 }, T0 + 3),
            entradaD("x4", "cerrarCiclo", { ...ARGS_CIERRE, cicloInicio: "2026-09-01", fecha: F2 }, T0 + 4),
          ]);
          const pt = x.doc.pesoTracking;
          const c = pt.historialCiclos[0];
          return comparar(
            {
              r: x.resultados, perfil: `${x.doc.perfil.calibracionKcal}|${x.doc.perfil.peso}|${x.doc.objetivos.bmr}`,
              historial: pt.historial.map((p) => p.id).join(","), entradas: pesadas(pt.entradas), cicloInicio: pt.cicloInicio, ciclos: pt.historialCiclos.length,
              resumen: canon({ ...c, pctSemana: redondear(c.pctSemana) }), recordatorio: pt.recordatorioDescartadoFecha, pausas: json(pt.pausas),
              args: canon(argsCerrarCiclo(docCierre(), { aplicarKcal: true, actualizarPeso: true }, { fecha: F, anio: 2026 })),
              argsSin: canon(argsCerrarCiclo(docCierre(), { aplicarKcal: false, actualizarPeso: false }, { fecha: F, anio: 2026 })),
            },
            {
              r: "aplicada,hecha,hecha,aplicada,hecha,descartada", perfil: "100|78|1730", historial: "v1,a1,a2,a3,a4", entradas: "n1:78.2", cicloInicio: F, ciclos: 2,
              resumen: canon({
                inicio: "2026-10-29", fin: F, pctSemana: -1.886792, nivel: "accion", ajusteKcalAplicado: 200, pesoActualizado: true,
                pausas: [{ inicio: "2026-11-01", fin: "2026-11-03", motivo: "" }, { inicio: "2026-11-15", fin: F, motivo: "viaje" }],
              }),
              recordatorio: null, pausas: "[]", args: canon(ARGS_CIERRE), argsSin: canon({ ...ARGS_CIERRE, ajusteKcal: 0, pesoNuevo: null }),
            }
          );
        },
      },
      {
        // R3-M5: el cierre (hecho a T0, aceptado en definición con +200) y un cambio a mantenimiento en otro aparato.
        // a1/a2: el cambio de fase se hizo **después** (T0 + 5): si llega antes, la calibración ya se decidió después del
        // cierre y este no la toca; si llega después, el cierre suma (100) y el cambio la pone a 0. En los dos órdenes: 0,
        // y el resumen dice que el ajuste se aplicó (200). b1: el cambio se hizo **antes** (T0 − 5) y el que cerró no lo
        // vio: no suma (la fase ya no es la aceptada) y el resumen dice 0. ida y vuelta: a volumen y otra vez a definición
        // después del cierre: la calibración se queda a 0, aunque la fase vuelva a ser la aceptada. igual: guardar la misma
        // fase después del cierre no toca la calibración, así que el cierre suma: −100 + 200 = 100. El nivel sale siempre
        // con la fase aceptada («accion»).
        nombre: "cerrarCiclo tras un cambio de fase en otro aparato (R3-M5): no suma la calibración, y queda a 0 llegue antes uno u otro",
        ejecutar: () => {
          const fase = (id, objetivo, creada) => entradaD(id, "editarPerfil", { cambios: { objetivo }, anio: 2026 }, creada);
          const cierre = entradaD("x", "cerrarCiclo", ARGS_CIERRE, T0);
          const ver = (r) => `${r.resultados}|${r.doc.perfil.calibracionKcal}|${r.doc.pesoTracking.historialCiclos[0].ajusteKcalAplicado}|${r.doc.pesoTracking.historialCiclos[0].nivel}`;
          return comparar(
            {
              a1: ver(aplicarD(docCierre(), [fase("p", "mantenimiento", T0 + 5), cierre])),
              a2: ver(aplicarD(docCierre(), [cierre, fase("p", "mantenimiento", T0 + 5)])),
              b1: ver(aplicarD(docCierre(), [fase("q", "mantenimiento", T0 - 5), cierre])),
              vuelta: ver(aplicarD(docCierre(), [fase("v1", "volumen", T0 + 5), fase("v2", "definicion", T0 + 6), cierre])),
              igual: ver(aplicarD(docCierre(), [fase("s", "definicion", T0 + 5), cierre])),
            },
            {
              a1: "aplicada,aplicada|0|200|accion", a2: "aplicada,aplicada|0|200|accion", b1: "aplicada,aplicada|0|0|accion",
              vuelta: "aplicada,aplicada,aplicada|0|200|accion", igual: "aplicada,aplicada|100|200|accion",
            }
          );
        },
      },
      {
        // u1 pausa; u2, otra con la pausa abierta, hecha; u3 reanuda; u1 repetida tras reanudar, hecha (la última decisión
        // sobre la pausa es u3); u0, una pausa hecha antes de u3 que llega después, hecha; u4, reanudar sin pausa abierta,
        // hecha; u5 pausa otra vez. Al cerrar el ciclo (z1) se cierra la pausa abierta; una pausa hecha antes del cierre que
        // llega después (u6) ya no la vuelve a abrir.
        nombre: "pausarCiclo y reanudarCiclo: la pausa es un solo dato y se queda la última decisión; repetidas o atrasadas, en silencio; cerrar el ciclo también decide",
        ejecutar: () => {
          const base = { version: 1, pesoTracking: pesoBase({ cicloInicio: "2026-11-01", entradas: [] }) };
          const x = aplicarD(base, [
            entradaD("u1", "pausarCiclo", { fecha: "2026-11-10", motivo: "viaje" }, T0),
            entradaD("u2", "pausarCiclo", { fecha: "2026-11-11", motivo: "" }, T0 + 2),
            entradaD("u3", "reanudarCiclo", { fecha: "2026-11-14" }, T0 + 4),
            entradaD("u1", "pausarCiclo", { fecha: "2026-11-10", motivo: "viaje" }, T0),
            entradaD("u0", "pausarCiclo", { fecha: "2026-11-12", motivo: "" }, T0 + 3),
            entradaD("u4", "reanudarCiclo", { fecha: "2026-11-15" }, T0 + 5),
            entradaD("u5", "pausarCiclo", { fecha: "2026-11-16" }, T0 + 6),
          ]);
          const y = aplicarD(x.doc, [
            entradaD("z1", "cerrarCiclo", { cicloInicio: "2026-11-01", fecha: F, ajusteKcal: 0, pesoNuevo: null, objetivo: null, anio: 2026 }, T0 + 10),
            entradaD("u6", "pausarCiclo", { fecha: "2026-11-18" }, T0 + 8),
          ]);
          return comparar(
            { r: x.resultados, pausas: canon(x.doc.pesoTracking.pausas), ry: y.resultados, abiertas: json(y.doc.pesoTracking.pausas), archivadas: canon(y.doc.pesoTracking.historialCiclos[0].pausas) },
            {
              r: "aplicada,hecha,aplicada,hecha,hecha,hecha,aplicada",
              pausas: canon([{ inicio: "2026-11-10", fin: "2026-11-14", motivo: "viaje" }, { inicio: "2026-11-16", fin: null, motivo: "" }]),
              ry: "aplicada,hecha", abiertas: "[]",
              archivadas: canon([{ inicio: "2026-11-10", fin: "2026-11-14", motivo: "viaje" }, { inicio: "2026-11-16", fin: F, motivo: "" }]),
            }
          );
        },
      },
      {
        // k1 pone 2 pesadas a la semana; k2, de otro aparato y hecha antes, cambia las semanas (otro campo: se queda) y las
        // pesadas (pierde ante k1). k3 intenta cambiar las pesadas por «configuración»: lanza (se aparta). d1 cierra el
        // aviso de hoy; d0, uno hecho antes, pierde.
        nombre: "configurarPeso campo a campo (lo que no es configuración, apartado) y descartarRecordatorio con su sello",
        ejecutar: () => {
          const x = aplicarD({ version: 1, pesoTracking: pesoBase() }, [
            entradaD("k1", "configurarPeso", { cambios: { vecesSemana: 2 } }, T0),
            entradaD("k2", "configurarPeso", { cambios: { duracionSemanas: 4, vecesSemana: 3 } }, T0 - 5),
            entradaD("k3", "configurarPeso", { cambios: { entradas: [] } }, T0 + 1),
            entradaD("d1", "descartarRecordatorio", { fecha: F }, T0 + 2),
            entradaD("d0", "descartarRecordatorio", { fecha: "2026-11-18" }, T0 + 1),
          ]);
          const pt = x.doc.pesoTracking;
          return comparar(
            { r: x.resultados, config: `${pt.vecesSemana}|${pt.duracionSemanas}|${pt.recordatorioDescartadoFecha}|${pesadas(pt.entradas)}` },
            { r: "aplicada,aplicada,apartada:lanza,aplicada,hecha", config: `2|4|${F}|p0:81` }
          );
        },
      },
      {
        // argsPonerPesada (lo que decide la pantalla desde S2b, como addPesoEntrada): con una pesada de ese día en el ciclo,
        // su id (para corregirla); sin ella, el nuevo. cambiosEntre: solo lo distinto (sin mirar el orden de los campos de
        // dentro) y lo que deja de estar.
        nombre: "Para las pantallas: argsPonerPesada corrige la pesada de hoy; cambiosEntre da solo lo cambiado y lo quitado",
        ejecutar: () => {
          const data = { pesoTracking: pesoBase({ entradas: [P0, { id: "hoy", fecha: F, peso: 80, atipico: false, motivo: "" }] }) };
          const conHoy = argsPonerPesada(data, { peso: 79.9, atipico: true, motivo: "Viaje" }, { fecha: F, idNuevo: "nuevo" });
          const sinHoy = argsPonerPesada(data, { peso: 79.9 }, { fecha: F2, idNuevo: "nuevo" });
          const dif = cambiosEntre({ a: 1, b: { x: 1, y: 2 }, c: 3, d: undefined, g: 7 }, { a: 1, b: { y: 2, x: 1 }, c: 4, e: 5, f: undefined });
          return comparar(
            { conHoy: canon(conHoy), sinHoy: canon(sinHoy), cambios: canon(dif.cambios), quitar: dif.quitar.join(",") },
            {
              conHoy: canon({ id: "hoy", fecha: F, peso: 79.9, atipico: true, motivo: "Viaje" }), sinHoy: canon({ id: "nuevo", fecha: F2, peso: 79.9, atipico: false, motivo: "" }),
              cambios: canon({ c: 4, e: 5 }), quitar: "g",
            }
          );
        },
      },
    ],
  };
}

function grupoCatalogoComidasListas() {
  return {
    grupo: "Sincronización (R4, S2a): catálogo, comidas, listas y la migración de data-v1",
    casos: [
      {
        // k1 crea B (repetida: el id ya está, hecha). k2 sube A a 120 kcal y le quita la sal. k3, hecha antes que k2,
        // traía kcal (pierde) y el nombre (otro campo: se queda). k4 quita A: sale de la lista y se desvincula del
        // ingrediente i1 (i2 usa B y no se toca). k5 edita A después de quitarlo: descartada (aviso de D-R4-2). k6, crear A
        // otra vez con una operación hecha antes del borrado, no la trae de vuelta. k4 repetida, hecha. k7 intenta cambiar
        // el id: lanza.
        nombre: "Alimentos: crear (repetida, en silencio), editar solo lo cambiado y quitar un campo; quitar desvincula los ingredientes; editar lo quitado, descartada",
        ejecutar: () => {
          const cat = { version: 1, foods: [{ id: "f_a", name: "A", kcal: 100, sal: 1 }], ingredients: [{ id: "i1", name: "Plato", foodId: "f_a", gramos: 100 }, { id: "i2", name: "Otro", foodId: "f_b" }], rules: [] };
          const x = aplicarD(cat, [
            entradaD("k1", "crearAlimento", { alimento: { id: "f_b", name: "B", kcal: 50 } }, T0),
            entradaD("k1", "crearAlimento", { alimento: { id: "f_b", name: "B", kcal: 50 } }, T0),
            entradaD("k2", "editarAlimento", { id: "f_a", cambios: { kcal: 120 }, quitar: ["sal"] }, T0 + 1),
            entradaD("k3", "editarAlimento", { id: "f_a", cambios: { kcal: 90, name: "A2" } }, T0),
          ]);
          const y = aplicarD(x.doc, [
            entradaD("k4", "quitarAlimento", { id: "f_a" }, T0 + 5),
            entradaD("k5", "editarAlimento", { id: "f_a", cambios: { kcal: 1 } }, T0 + 6),
            entradaD("k6", "crearAlimento", { alimento: { id: "f_a", name: "A otra vez" } }, T0 + 4),
            entradaD("k4", "quitarAlimento", { id: "f_a" }, T0 + 5),
            entradaD("k7", "editarAlimento", { id: "f_b", cambios: { id: "f_c" } }, T0 + 7),
          ]);
          return comparar(
            { r1: x.resultados, a: canon(x.doc.foods.find((f) => f.id === "f_a")), r2: y.resultados, foods: canon(y.doc.foods), ingredientes: canon(y.doc.ingredients) },
            {
              r1: "aplicada,hecha,aplicada,aplicada", a: canon({ id: "f_a", name: "A2", kcal: 120 }),
              r2: "aplicada,descartada,hecha,hecha,apartada:lanza", foods: canon([{ id: "f_b", name: "B", kcal: 50 }]),
              ingredientes: canon([{ id: "i1", name: "Plato", gramos: 100 }, { id: "i2", name: "Otro", foodId: "f_b" }]),
            }
          );
        },
      },
      {
        // Ingredientes, reglas y bloques, con las mismas reglas: editar (j1), quitar (j2), editar lo quitado (j3,
        // descartada), crear (j4); una regla creada, editada y quitada (j5-j7); un bloque editado (j8) y uno que no existe
        // (j9, descartada); quitar otra vez la regla con una operación más nueva deja su sello (j10, aplicada).
        nombre: "Ingredientes, reglas y bloques: crear, editar y quitar con sus sellos; editar lo que no está, descartada",
        ejecutar: () => {
          const cat = { version: 1, ingredients: [{ id: "i1", name: "Plato", foodId: "f_a", gramos: 100 }, { id: "i2", name: "Otro" }], rules: [], blocks: [{ id: "b1", name: "Bloque", cicloFrecuencia: 1 }] };
          const x = aplicarD(cat, [
            entradaD("j1", "editarIngrediente", { id: "i1", cambios: { gramos: 150 } }, T0),
            entradaD("j2", "quitarIngrediente", { id: "i2" }, T0 + 1),
            entradaD("j3", "editarIngrediente", { id: "i2", cambios: { name: "Ya no" } }, T0 + 2),
            entradaD("j4", "crearIngrediente", { ingrediente: { id: "i3", name: "Nuevo", category: "proteina", active: true } }, T0 + 3),
            entradaD("j5", "crearRegla", { regla: { id: "r1", itemIds: ["i1", "i3"], level: "baja" } }, T0 + 4),
            entradaD("j6", "editarRegla", { id: "r1", cambios: { level: "alta" } }, T0 + 5),
            entradaD("j7", "quitarRegla", { id: "r1" }, T0 + 6),
            entradaD("j8", "editarBloque", { id: "b1", cambios: { cicloFrecuencia: 2 } }, T0 + 7),
            entradaD("j9", "editarBloque", { id: "bx", cambios: { cicloFrecuencia: 3 } }, T0 + 8),
            entradaD("j10", "quitarRegla", { id: "r1" }, T0 + 9),
          ]);
          return comparar(
            { r: x.resultados, ingredientes: canon(x.doc.ingredients), reglas: json(x.doc.rules), bloques: canon(x.doc.blocks), sello: json(x.doc._sellos["rules.r1"]) },
            {
              r: "aplicada,aplicada,descartada,aplicada,aplicada,aplicada,aplicada,aplicada,descartada,aplicada",
              ingredientes: canon([{ id: "i1", name: "Plato", foodId: "f_a", gramos: 150 }, { id: "i3", name: "Nuevo", category: "proteina", active: true }]),
              reglas: "[]", bloques: canon([{ id: "b1", name: "Bloque", cicloFrecuencia: 2 }]), sello: json([T0 + 9, "j10"]),
            }
          );
        },
      },
      {
        // Sin sellos, la migración hace lo de siempre: completa la semilla (43 alimentos) y enlaza «Salmón» con f_salmon
        // (150 g). Con el motor: q1 quita f_salmon (y lo desvincula de s1), q2 deja la pechuga de pollo sin sal (la semilla
        // la tiene), q3 le quita el alimento a otro ingrediente de AUTO_LINK («Atún»). Al migrar otra vez, nada de eso
        // vuelve: f_salmon no se repone, la sal no se completa, y ni «Salmón» ni «Atún» se enlazan (AUTO_LINK no se aplica a
        // un documento que ya va por el motor). La poda de 400 días se lleva un sello cualquiera y el del ingrediente, pero
        // no los dos de la semilla. Y migrateData no cambia lo que recibe (congelado, lanzaría).
        nombre: "La semilla: lo quitado con el motor no vuelve con la migración (alimento, campo y enlace automático), ni a los 400 días; migrateData no toca lo recibido",
        ejecutar: () => {
          const g0 = migrarDatos({ version: 1, foods: [], ingredients: [{ id: "s1", name: "Salmón" }, { id: "s2", name: "Atún" }] });
          const x = aplicarD(g0, [
            entradaD("q1", "quitarAlimento", { id: "f_salmon" }, T0),
            entradaD("q2", "editarAlimento", { id: "f_pechuga_pollo", cambios: {}, quitar: ["sal"] }, T0 + 1),
            entradaD("q3", "editarIngrediente", { id: "s2", cambios: {}, quitar: ["foodId", "gramos"] }, T0 + 2),
          ]);
          const m = migrarDatos(x.doc);
          const podado = podarDatos({ ...m, _sellos: { ...m._sellos, "perfil.nombre": [T0, "z"] } }, T0 + 401 * DIA);
          let lanza = "no";
          try {
            migrateData(congelar({ perfil: { nombre: "A" }, pesoTracking: { entradas: [] }, foods: [{ id: "f_atun", name: "Atún" }], ingredients: [{ id: "s", name: "Salmón" }] }));
          } catch (e) {
            lanza = String(e && e.message);
          }
          const ing = (doc, id) => doc.ingredients.find((i) => i.id === id);
          return comparar(
            {
              antes: `${g0.foods.length}|${ing(g0, "s1").foodId}|${ing(g0, "s1").gramos}|${ing(g0, "s2").foodId}`, r: x.resultados,
              salmon: m.foods.some((f) => f.id === "f_salmon"), sal: json(m.foods.find((f) => f.id === "f_pechuga_pollo").sal),
              s1: json(ing(m, "s1").foodId), s2: json(ing(m, "s2").foodId), podado: Object.keys(podado._sellos).sort().join(","),
              hoy: migrateData({ version: 1, foods: [] }).data.foods.some((f) => f.id === "f_salmon"), lanza,
            },
            {
              antes: `${FOODS_SEED.length}|f_salmon|150|f_atun`, r: "aplicada,aplicada,aplicada", salmon: false, sal: "null", s1: "null", s2: "null",
              podado: "foods.f_pechuga_pollo.sal,foods.f_salmon", hoy: true, lanza: "no",
            }
          );
        },
      },
      {
        // «Salmón» (un nombre de AUTO_LINK, como los que crea el cuestionario) enlazado con un alimento propio. Al borrar
        // el propio, el ingrediente se queda sin alimento (con sus 120 g) y la migración de cada foto no lo vuelve a
        // enlazar con el salmón de la semilla (ni le pone sus 150 g). Sin `_sellos` (lo guardado antes del motor), AUTO_LINK
        // hace lo de siempre.
        nombre: "AUTO_LINK no se aplica a un documento que ya va por el motor: borrar un alimento propio no enlaza el ingrediente con el de la semilla",
        ejecutar: () => {
          const g0 = migrarDatos({ version: 1, foods: [{ id: "f_mio", name: "Salmón salvaje", kcal: 180 }], ingredients: [{ id: "i1", name: "Salmón", foodId: "f_mio", gramos: 120 }] });
          const x = aplicarD(g0, [entradaD("q1", "quitarAlimento", { id: "f_mio" }, T0)]);
          const m = migrarDatos(x.doc);
          const antes = migrateData({ version: 1, foods: [], ingredients: [{ id: "i1", name: "Salmón", gramos: 120 }] }).data.ingredients[0];
          return comparar(
            { r: x.resultados, tras: canon(m.ingredients[0]), sinMotor: `${antes.foodId}|${antes.gramos}` },
            { r: "aplicada", tras: canon({ id: "i1", name: "Salmón", gramos: 120 }), sinMotor: "f_salmon|150" }
          );
        },
      },
      {
        // Ids que faltan (lo guardado hace mucho o a mano): se derivan del contenido y la posición, iguales cada vez que se
        // migra (la pantalla y la transacción dan el mismo), distintos para dos objetos iguales en sitios distintos. Una
        // pesada sin id se corrige por su fecha y se queda con el id derivado. La migración del motor es determinista,
        // conserva `_sellos` y lo desconocido, y con una versión mayor lanza el error de versiones (R12).
        nombre: "La migración del motor: determinista, ids derivados de lo guardado, conserva _sellos y lo desconocido, versión mayor bloquea",
        ejecutar: () => {
          const sinIds = { version: 1, foods: [{ name: "Sin id", kcal: 1 }, { name: "Sin id", kcal: 1 }], pesoTracking: pesoBase({ cicloInicio: F, entradas: [{ fecha: F, peso: 80 }] }), _sellos: { "perfil.nombre": [1, "a"] }, otro: 3 };
          const m1 = migrarDatos(sinIds);
          const m2 = migrarDatos(sinIds);
          const propios = m1.foods.filter((f) => f.name === "Sin id").map((f) => f.id);
          const idPesada = m1.pesoTracking.entradas[0].id;
          const y = aplicarD(m1, [entradaD("w1", "ponerPesada", { id: "nuevo", fecha: F, peso: 79.8 }, T0)]);
          let mayor = "no lanza";
          try {
            migrarDatos({ version: 3, foods: [] });
          } catch (e) {
            mayor = e && e.versionMayor ? "versionMayor" : String(e && e.message);
          }
          return comparar(
            {
              igual: iguales(m1, m2), ids: `${propios[0].startsWith("f_mig0_")}|${propios[1].startsWith("f_mig1_")}|${propios[0] !== propios[1]}`,
              pesada: idPesada.startsWith("mig0_"), corregida: pesadas(y.doc.pesoTracking.entradas) === `${idPesada}:79.8`,
              conserva: `${json(m1._sellos)}|${m1.otro}`, mayor, claves: REGD.clavesFijas().join(","),
            },
            { igual: true, ids: "true|true|true", pesada: true, corregida: true, conserva: `${json({ "perfil.nombre": [1, "a"] })}|3`, mayor: "versionMayor", claves: D }
          );
        },
      },
      {
        // Una cuenta sin data-v1 en el servidor: la operación parte de los datos con que empieza la app (la semilla, el
        // seguimiento de peso vacío y las listas) y los crea con su cambio. Y están todas las operaciones de las 24 llamadas de
        // hoy (más las que separan crear de editar). Desde R4 · S5b la cuenta nueva nace en la versión 2, sin
        // `comidasCompletadas` (las comidas van a su mes), y `ponerComida`/`quitarComida` ya no están en OPERACIONES_DATOS
        // (son del área de las comidas por meses, con el mismo nombre).
        nombre: "Cuenta nueva: la primera operación crea data-v1 con los datos de partida; el registro tiene todas las operaciones",
        ejecutar: () => {
          const x = aplicarD(null, [entradaD("s", "saltarPerfil", {}, T0)]);
          const n = datosNuevos();
          return comparar(
            {
              r: x.resultados, doc: `${x.doc.version}|${x.doc.foods.length}|${x.doc.perfilOnboardingDone}|${json(x.doc.comidasCompletadas)}|${!!x.doc.pesoTracking}|${json(x.doc.listaCompraSimple)}`,
              nuevos: iguales(n, datosNuevos()), ops: Object.keys(OPERACIONES_DATOS).sort().join(","),
            },
            {
              r: "aplicada", doc: `2|${FOODS_SEED.length}|true|null|true|${json({ marcados: {}, generadoEn: null })}`, nuevos: true,
              ops: [
                "cerrarCiclo", "configurarPeso", "crearAlimento", "crearBloque", "crearIngrediente", "crearMiembro", "crearPlatoCerrado", "crearRegla",
                "descartarRecordatorio", "editarAlimento", "editarBloque", "editarGrupo", "editarIngrediente", "editarPerfil", "editarRegla",
                "guardarPerfilInicial", "marcarFila", "pausarCiclo", "ponerDecisionesAlDia", "ponerPesada", "quitarAlimento", "quitarBloque",
                "quitarIngrediente", "quitarRegla", "reanudarCiclo", "reiniciarLista", "repetirCuestionario", "saltarCatalogoAlta", "saltarPerfil",
                "terminarAltaConCatalogo",
              ].join(","),
            }
          );
        },
      },
      {
        // c1 marca la comida y c2 la cena (datos distintos). c3 desmarca la comida; c4, una marca hecha antes de c3 que llega
        // después, no la vuelve a marcar. c3 repetida, hecha. c5 desmarca un día sin nada: queda `{}`, como hoy (y no cuenta
        // ninguna comida).
        nombre: "Comidas: poner y quitar con sello por día y tipo; una marca atrasada no gana a un «quitar» más nuevo",
        ejecutar: () => {
          const x = aplicarD({ version: 1, comidasCompletadas: {} }, [
            entradaD("c1", "ponerComida", { fecha: F, tipo: "Comida", registro: { hecha: true, slotId: "s1", macros: { kcal: 500 } } }, T0),
            entradaD("c2", "ponerComida", { fecha: F, tipo: "Cena", registro: { hecha: true } }, T0 + 1),
            entradaD("c3", "quitarComida", { fecha: F, tipo: "Comida" }, T0 + 5),
            entradaD("c4", "ponerComida", { fecha: F, tipo: "Comida", registro: { hecha: true } }, T0 + 2),
            entradaD("c3", "quitarComida", { fecha: F, tipo: "Comida" }, T0 + 5),
            entradaD("c5", "quitarComida", { fecha: F2, tipo: "Desayuno" }, T0 + 6),
          ]);
          return comparar(
            { r: x.resultados, comidas: canon(x.doc.comidasCompletadas) },
            { r: "aplicada,aplicada,aplicada,hecha,hecha,aplicada", comidas: canon({ [F]: { Cena: { hecha: true } }, [F2]: {} }) }
          );
        },
      },
      {
        // La lista del menú G1. l1 y l2 tachan; l3 destacha l1; l1 repetida, hecha. z1 la reinicia para G2 (otro menú). l4,
        // una marca de la lista de G1 que llega tarde, descartada (aviso). z0, un reinicio hecho antes de z1 que llega
        // después, hecha. l5 tacha en G2. z2 vuelve a G1 (deshacer el menú). l7, una marca de G1 hecha antes de ese
        // reinicio, no vuelve aunque el menú sea el mismo (hecha). Una lista que no existe lanza. La otra lista no se toca.
        nombre: "Lista de la compra: marcar es «pon» o «quita» por fila; reiniciarla gana a lo atrasado; una marca de otro menú, descartada",
        ejecutar: () => {
          const L = "listaCompraSimple";
          const fila = (id, g, f, marcada, creada) => entradaD(id, "marcarFila", { lista: L, generadoEn: g, fila: f, marcada }, creada);
          const x = aplicarD({ version: 1, listaCompra: { marcados: { x: true }, generadoEn: "C1" }, [L]: { marcados: {}, generadoEn: "G1" } }, [
            fila("l1", "G1", "f_arroz", true, T0),
            fila("l2", "G1", "f_pasta", true, T0 + 1),
            fila("l3", "G1", "f_arroz", false, T0 + 2),
            fila("l1", "G1", "f_arroz", true, T0),
            entradaD("z1", "reiniciarLista", { lista: L, generadoEn: "G2" }, T0 + 30),
            fila("l4", "G1", "f_huevos", true, T0 + 25),
            entradaD("z0", "reiniciarLista", { lista: L, generadoEn: "G0" }, T0 + 27),
            fila("l5", "G2", "f_pasta", true, T0 + 40),
            entradaD("z2", "reiniciarLista", { lista: L, generadoEn: "G1" }, T0 + 50),
            fila("l7", "G1", "f_leche", true, T0 + 28),
            entradaD("l8", "marcarFila", { lista: "otra", generadoEn: "G1", fila: "f_x", marcada: true }, T0 + 60),
          ]);
          return comparar(
            { r: x.resultados, lista: canon(x.doc[L]), otra: canon(x.doc.listaCompra) },
            {
              r: "aplicada,aplicada,aplicada,hecha,aplicada,descartada,hecha,aplicada,aplicada,hecha,apartada:lanza",
              lista: canon({ marcados: {}, generadoEn: "G1" }), otra: canon({ marcados: { x: true }, generadoEn: "C1" }),
            }
          );
        },
      },
      {
        // Compactar la cola (§5.4): una operación nueva sustituye a una pendiente solo si cubre todos sus datos. El nombre
        // del perfil dos veces, sí; nombre y peso, no; dos cambios de fase, no (cada uno pone la calibración a 0); la misma
        // pesada (id y día), sí, y otra, no; la misma fila de la misma lista, sí, y de otro menú, no; poner y quitar la
        // misma comida, sí; un alimento con más campos cubre al de menos, no al revés; quitar un campo cubre al que lo
        // cambiaba; reiniciar la lista y cerrar el ciclo nunca se compactan.
        nombre: "Compactar: solo cuando la nueva cubre todos los datos de la vieja (y nunca dos cambios de fase, reinicios ni cierres)",
        ejecutar: () => {
          const c = (n, v) => cubre(REGD, entradaD("n", n[0], n[1], T0 + 10), entradaD("v", v[0], v[1], T0));
          const perfil = (cambios) => ["editarPerfil", { cambios, anio: 2026 }];
          const pesada = (id, peso) => ["ponerPesada", { id, fecha: F, peso }];
          const fila = (g) => ["marcarFila", { lista: "listaCompraSimple", generadoEn: g, fila: "f_arroz", marcada: true }];
          return comparar(
            {
              nombre: c(perfil({ nombre: "B" }), perfil({ nombre: "A" })), nombrePeso: c(perfil({ peso: 70 }), perfil({ nombre: "A" })),
              fase: c(perfil({ objetivo: "volumen" }), perfil({ objetivo: "definicion" })),
              pesada: c(pesada("p", 80), pesada("p", 81)), otraPesada: c(pesada("q", 80), pesada("p", 81)),
              fila: c(fila("G1"), fila("G1")), otroMenu: c(fila("G2"), fila("G1")),
              comida: c(["quitarComida", { fecha: F, tipo: "Comida" }], ["ponerComida", { fecha: F, tipo: "Comida", registro: { hecha: true } }]),
              masCampos: c(["editarAlimento", { id: "f_a", cambios: { kcal: 1, prot: 2 } }], ["editarAlimento", { id: "f_a", cambios: { kcal: 3 } }]),
              menosCampos: c(["editarAlimento", { id: "f_a", cambios: { prot: 2 } }], ["editarAlimento", { id: "f_a", cambios: { kcal: 3, prot: 1 } }]),
              quitarCampo: c(["editarAlimento", { id: "f_a", cambios: {}, quitar: ["sal"] }], ["editarAlimento", { id: "f_a", cambios: { sal: 1 } }]),
              reinicio: c(["reiniciarLista", { lista: "listaCompraSimple", generadoEn: "G2" }], ["reiniciarLista", { lista: "listaCompraSimple", generadoEn: "G1" }]),
              cierre: c(["cerrarCiclo", ARGS_CIERRE], ["cerrarCiclo", ARGS_CIERRE]),
            },
            {
              nombre: true, nombrePeso: false, fase: false, pesada: true, otraPesada: false, fila: true, otroMenu: false, comida: true,
              masCampos: true, menosCampos: false, quitarCampo: true, reinicio: false, cierre: false,
            }
          );
        },
      },
    ],
  };
}

function grupoDatosDosAparatos() {
  // Dos aparatos con la misma cuenta y un registro con data-v1 (el de la app lo lleva desde S2b). `doc` es lo que ya hay
  // en la nube (null: una cuenta nueva, sin data-v1).
  async function dosDatos(doc) {
    const m = crearMundo();
    const nube = crearNube(m);
    if (doc) nube.escribirACiegas(D, JSON.stringify(doc));
    const A = crearAparato(m, nube, { nombre: "a" });
    const B = crearAparato(m, nube, { nombre: "b" });
    const a = await abrir(m, A, { registro: REGD }, [D]);
    const b = await abrir(m, B, { registro: REGD }, [D]);
    return { m, nube, A, B, a, b };
  }
  const valor = (p) => p.motor.valor(D);
  const avisos = (p) => p.avisos.map((x) => `${x.tipo}:${x.op}`).join(",");
  const escriturasDel = (nube, aparato) => nube.escrituras.filter((x) => x.aparato === aparato).length;
  const conPerfil = (extra = {}) => ({ version: 1, perfil: ANA, perfilOnboardingDone: true, ...extra });
  return {
    grupo: "Sincronización (R4, S2a): data-v1 con dos aparatos",
    casos: [
      {
        // A, sin conexión, cambia el nombre; una hora después B cambia el peso (59). Al volver A se quedan los dos, y los
        // objetivos de la nube y de las dos pantallas salen del perfil final: 10 × 59 + 1031,25 − 180 − 161 = 1280,25 →
        // 1280. Sin avisos y con las dos colas vacías.
        nombre: "El perfil desde dos aparatos: campos distintos se quedan los dos y los objetivos salen del perfil final",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dosDatos(conPerfil());
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("editarPerfil", { cambios: { nombre: "Ana A" }, anio: 2026 });
          await m.avanzar(HORA);
          b.motor.hacer("editarPerfil", { cambios: { peso: 59 }, anio: 2026 });
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(10000);
          const ver = (x) => `${x.perfil.nombre}|${x.perfil.peso}|${x.objetivos.bmr}`;
          return comparar(
            { nube: ver(nube.doc(D)), a: ver(valor(a)), b: ver(valor(b)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            { nube: "Ana A|59|1280", a: "Ana A|59|1280", b: "Ana A|59|1280", colas: "", avisos: "" }
          );
        },
      },
      {
        // La misma pesada desde dos aparatos con lo que decidirá la pantalla (argsPonerPesada): A, sin conexión, apunta
        // 80,2 a las 8:00 (no ve ninguna de hoy: id nuevo pa1); B, a las 9:00, 80,5 (pb1). Al volver A, lo suyo pierde por
        // fecha ante pb1 (hecha más tarde): 80,5 y una sola pesada de hoy en la nube y en las dos pantallas, y A no escribe
        // nada.
        nombre: "La pesada de hoy desde dos aparatos con la cola: gana la hecha más tarde, una sola pesada del día y sin escribir de más",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dosDatos(conPerfil({ pesoTracking: pesoBase() }));
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("ponerPesada", argsPonerPesada(valor(a), { peso: 80.2 }, { fecha: F, idNuevo: "pa1" }));
          await m.avanzar(HORA);
          b.motor.hacer("ponerPesada", argsPonerPesada(valor(b), { peso: 80.5 }, { fecha: F, idNuevo: "pb1" }));
          await m.avanzar(5000);
          const antes = pesadas(valor(a).pesoTracking.entradas);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            {
              antes, nube: pesadas(nube.doc(D).pesoTracking.entradas), a: pesadas(valor(a).pesoTracking.entradas), b: pesadas(valor(b).pesoTracking.entradas),
              escriturasA: escriturasDel(nube, "a"), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b),
            },
            { antes: "p0:81,pa1:80.2", nube: "p0:81,pb1:80.5", a: "p0:81,pb1:80.5", b: "p0:81,pb1:80.5", escriturasA: 0, colas: "", avisos: "" }
          );
        },
      },
      {
        // B, sin conexión, apunta la pesada del 19 (en su pantalla, al ciclo abierto). A cierra el ciclo el 20. Al volver B,
        // su pesada es de antes del cierre: va al historial, detrás de la del 18, y no abre otro ciclo.
        nombre: "Una pesada apuntada sin conexión antes de que el otro aparato cierre el ciclo va al ciclo cerrado, sin abrir otro",
        ejecutar: async () => {
          const { m, nube, B, a, b } = await dosDatos(docCierre());
          B.desconectar();
          await m.avanzar(0);
          b.motor.hacer("ponerPesada", argsPonerPesada(valor(b), { peso: 77.9 }, { fecha: F, idNuevo: "pb1" }));
          await m.avanzar(MIN);
          a.motor.hacer("cerrarCiclo", argsCerrarCiclo(valor(a), { aplicarKcal: false, actualizarPeso: false }, { fecha: F2, anio: 2026 }));
          await m.avanzar(5000);
          const antes = `${valor(b).pesoTracking.cicloInicio}|${valor(b).pesoTracking.entradas.length}`;
          B.conectar();
          await m.avanzar(10000);
          const ver = (x) => `${x.pesoTracking.cicloInicio}|${pesadas(x.pesoTracking.entradas)}|${x.pesoTracking.historial.map((p) => p.id).join(",")}|${x.pesoTracking.historialCiclos[0].fin}`;
          return comparar(
            { antes, nube: ver(nube.doc(D)), a: ver(valor(a)), b: ver(valor(b)), colas: estadosCola(a) + estadosCola(b), avisos: avisos(a) + avisos(b) },
            {
              antes: "2026-10-29|5", nube: `null||v1,a1,a2,a3,a4,pb1|${F2}`, a: `null||v1,a1,a2,a3,a4,pb1|${F2}`, b: `null||v1,a1,a2,a3,a4,pb1|${F2}`,
              colas: "", avisos: "",
            }
          );
        },
      },
      {
        // R3-M5 con dos aparatos: A se queda sin conexión; B pasa a mantenimiento (eso pone la calibración a 0). A, que no
        // lo ha visto, cierra el ciclo aceptando +200 en definición. Al volver A: el ciclo se cierra, la calibración sigue a
        // 0 y el resumen dice que no se aplicó ningún ajuste.
        nombre: "Cierre aceptado con la fase de antes que llega después de un cambio de fase en el otro aparato: cierra sin sumar la calibración (R3-M5)",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dosDatos(docCierre());
          A.desconectar();
          await m.avanzar(0);
          b.motor.hacer("editarPerfil", { cambios: { objetivo: "mantenimiento" }, anio: 2026 });
          await m.avanzar(MIN);
          a.motor.hacer("cerrarCiclo", argsCerrarCiclo(valor(a), { aplicarKcal: true, actualizarPeso: false }, { fecha: F, anio: 2026 }));
          await m.avanzar(5000);
          const antesA = valor(a).perfil.calibracionKcal;
          A.conectar();
          await m.avanzar(10000);
          const ver = (x) => `${x.perfil.objetivo}|${x.perfil.calibracionKcal}|${x.pesoTracking.cicloInicio}|${x.pesoTracking.historialCiclos[0].ajusteKcalAplicado}`;
          return comparar(
            { antesA, nube: ver(nube.doc(D)), a: ver(valor(a)), b: ver(valor(b)), colas: estadosCola(a) + estadosCola(b) },
            { antesA: 100, nube: "mantenimiento|0|null|0", a: "mantenimiento|0|null|0", b: "mantenimiento|0|null|0", colas: "" }
          );
        },
      },
      {
        // A, sin conexión, cambia las kcal del plato X y marca la comida; B borra X. Al volver A: la marca se queda (otro
        // dato), el cambio de X se descarta y A recibe el aviso de D-R4-2 (una vez); X no vuelve.
        nombre: "Editar un alimento que el otro aparato ha borrado: se descarta con el aviso de D-R4-2, y lo demás de la misma tanda se guarda",
        ejecutar: async () => {
          const { m, nube, A, a, b } = await dosDatos(conPerfil({ foods: [{ id: "f_x", name: "X", kcal: 100, categoria: "proteinas" }] }));
          A.desconectar();
          await m.avanzar(0);
          a.motor.hacer("editarAlimento", { id: "f_x", cambios: { kcal: 120 } });
          a.motor.hacer("ponerComida", { fecha: F, tipo: "Comida", registro: { hecha: true } });
          await m.avanzar(MIN);
          b.motor.hacer("quitarAlimento", { id: "f_x" });
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(10000);
          const ver = (x) => `${x.foods.some((f) => f.id === "f_x")}|${json(x.comidasCompletadas[F])}`;
          return comparar(
            { nube: ver(nube.doc(D)), a: ver(valor(a)), b: ver(valor(b)), avisosA: avisos(a), avisosB: avisos(b), colas: estadosCola(a) + estadosCola(b) },
            { nube: `false|${json({ Comida: { hecha: true } })}`, a: `false|${json({ Comida: { hecha: true } })}`, b: `false|${json({ Comida: { hecha: true } })}`, avisosA: "descartada:editarAlimento", avisosB: "", colas: "" }
          );
        },
      },
      {
        // La lista de G1: A, sin conexión, tacha el arroz; B, la pasta. Al volver A, las dos tachadas. Después A, otra vez
        // sin conexión, tacha los huevos y B genera otro menú (reinicia la lista para G2). Al volver A, su marca es de la
        // lista de antes: descartada con aviso, y la lista queda vacía para G2 en todos.
        nombre: "La lista de la compra en dos aparatos: filas distintas se quedan las dos; una marca de la lista de antes de un menú nuevo, descartada",
        ejecutar: async () => {
          const L = "listaCompraSimple";
          const { m, nube, A, a, b } = await dosDatos(conPerfil({ [L]: { marcados: {}, generadoEn: "G1" } }));
          const marcar = (p, g, fila) => p.motor.hacer("marcarFila", { lista: L, generadoEn: g, fila, marcada: true });
          A.desconectar();
          await m.avanzar(0);
          marcar(a, "G1", "f_arroz");
          await m.avanzar(MIN);
          marcar(b, "G1", "f_pasta");
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(10000);
          const ver = (x) => `${x[L].generadoEn}:${Object.keys(x[L].marcados).sort().join(",")}`;
          const juntas = `${ver(nube.doc(D))}/${ver(valor(a))}/${ver(valor(b))}`;
          A.desconectar();
          await m.avanzar(0);
          marcar(a, "G1", "f_huevos");
          await m.avanzar(MIN);
          b.motor.hacer("reiniciarLista", { lista: L, generadoEn: "G2" });
          await m.avanzar(5000);
          A.conectar();
          await m.avanzar(10000);
          return comparar(
            { juntas, fin: `${ver(nube.doc(D))}/${ver(valor(a))}/${ver(valor(b))}`, avisosA: avisos(a), colas: estadosCola(a) + estadosCola(b) },
            { juntas: "G1:f_arroz,f_pasta/G1:f_arroz,f_pasta/G1:f_arroz,f_pasta", fin: "G2:/G2:/G2:", avisosA: "descartada:marcarFila", colas: "" }
          );
        },
      },
      {
        // El cierre se escribe, la respuesta se pierde y Firestore repite la transacción: la segunda vez ya hay un ciclo con
        // ese inicio (hecha). La calibración se suma una sola vez (−100 + 200 = 100), una escritura, sin aviso.
        nombre: "Respuesta perdida al cerrar el ciclo: el ajuste se suma una sola vez, una escritura y sin aviso",
        ejecutar: async () => {
          const { m, nube, a } = await dosDatos(docCierre());
          nube.perderRespuesta = "repetir";
          a.motor.hacer("cerrarCiclo", argsCerrarCiclo(valor(a), { aplicarKcal: true, actualizarPeso: false }, { fecha: F, anio: 2026 }));
          await m.avanzar(5000);
          const d = nube.doc(D);
          return comparar(
            { nube: `${d.perfil.calibracionKcal}|${d.pesoTracking.historialCiclos.length}`, a: valor(a).perfil.calibracionKcal, escrituras: escriturasDe(nube, D), avisos: avisos(a), cola: estadosCola(a) },
            { nube: "100|2", a: 100, escrituras: 1, avisos: "", cola: "" }
          );
        },
      },
      {
        // Una cuenta nueva (sin data-v1) en dos aparatos a la vez en el alta: B, sin conexión, termina el asistente de
        // perfil («Otra»); A, con conexión, también («Ana»), y su operación crea el documento con los datos de partida. Al
        // volver B, ya hay perfil: lo suyo se descarta (aviso) y todos ven el de A, con el alta aún sin terminar. El documento
        // nace en la versión 2 desde R4 · S5b (una cuenta nueva ya guarda las comidas por meses).
        nombre: "El alta en dos aparatos a la vez en una cuenta nueva: el primer perfil que llega se queda; el otro se descarta con aviso",
        ejecutar: async () => {
          const { m, nube, B, a, b } = await dosDatos(null);
          const PA = { nombre: "Ana", sexo: "mujer", anioNacimiento: 1990, altura: 165, peso: 60, palBase: "escritorio", entrenamientos: [], objetivo: "mantenimiento", idioma: "es" };
          const inicial = `${json(valor(a))}|${json(valor(b))}`;
          B.desconectar();
          await m.avanzar(0);
          b.motor.hacer("guardarPerfilInicial", { perfil: { ...PA, nombre: "Otra" }, anio: 2026 });
          await m.avanzar(MIN);
          a.motor.hacer("guardarPerfilInicial", { perfil: PA, anio: 2026 });
          await m.avanzar(5000);
          B.conectar();
          await m.avanzar(10000);
          const d = nube.doc(D);
          const ver = (x) => `${x.perfil.nombre}|${!!x.perfilOnboardingDone}`;
          return comparar(
            { inicial, nube: `${ver(d)}|${d.foods.length}|${d.version}`, a: ver(valor(a)), b: ver(valor(b)), avisosB: avisos(b), avisosA: avisos(a), colas: estadosCola(a) + estadosCola(b) },
            { inicial: "null|null", nube: `Ana|false|${FOODS_SEED.length}|2`, a: "Ana|false", b: "Ana|false", avisosB: "descartada:guardarPerfilInicial", avisosA: "", colas: "" }
          );
        },
      },
      {
        // Un data-v1 de antes (sin versión, sin la semilla, comidas como `true`): abrir y recibir no escriben nada. La
        // primera operación lo escribe ya migrado (versión 1, la semilla, la comida como registro) junto con su cambio, y
        // el otro aparato lo ve igual.
        nombre: "Migraciones dentro de la transacción: un documento de antes no se reescribe al abrir; la primera operación lo escribe ya migrado",
        ejecutar: async () => {
          const { m, nube, a, b } = await dosDatos({ foods: [], comidasCompletadas: { [F]: { Comida: true } }, perfil: ANA, perfilOnboardingDone: true });
          await m.avanzar(10000);
          const alAbrir = escriturasDe(nube, D);
          a.motor.hacer("ponerComida", { fecha: F, tipo: "Cena", registro: { hecha: true } });
          await m.avanzar(5000);
          const d = nube.doc(D);
          return comparar(
            { alAbrir, escrituras: escriturasDe(nube, D), nube: `${d.version}|${d.foods.length}|${canon(d.comidasCompletadas[F])}`, b: canon(valor(b).comidasCompletadas[F]) },
            { alAbrir: 0, escrituras: 1, nube: `1|${FOODS_SEED.length}|${canon({ Comida: { hecha: true }, Cena: { hecha: true } })}`, b: canon({ Comida: { hecha: true }, Cena: { hecha: true } }) }
          );
        },
      },
      {
        // Por qué la migración respeta lo quitado: A borra el salmón de la semilla. La operación se confirma y sale de la
        // cola en cuanto la foto del servidor ya no cambiaría nada con ella; si la migración volviera a poner el salmón al
        // leer esa foto, reaparecería en pantalla a los pocos segundos. No reaparece, ni en A ni en B, tampoco pasados unos
        // minutos (la confirmada no vuelve a enviarse), y se ha escrito una sola vez.
        nombre: "Borrar un alimento de la semilla: no reaparece al confirmarse (la migración de cada foto no lo repone) y no se reenvía",
        ejecutar: async () => {
          const { m, nube, a, b } = await dosDatos(conPerfil());
          const hay = (x) => x.foods.some((f) => f.id === "f_salmon");
          const antes = hay(valor(a));
          a.motor.hacer("quitarAlimento", { id: "f_salmon" });
          await m.avanzar(10000);
          const pronto = `${hay(valor(a))}|${hay(valor(b))}|${hay(nube.doc(D))}|${estadosCola(a)}`;
          await m.avanzar(5 * MIN);
          return comparar(
            { antes, pronto, despues: `${hay(valor(a))}|${hay(valor(b))}`, escrituras: escriturasDe(nube, D) },
            { antes: true, pronto: "false|false|false|", despues: "false|false", escrituras: 1 }
          );
        },
      },
    ],
  };
}
