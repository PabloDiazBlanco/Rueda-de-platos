// Casos de lo planificado en el entreno (logica/entreno-plan.js; diseño de los cambios de forma,
// local/auditoria-2026-11/19-cambios-de-forma.md, §4): qué se guarda al empezar, que no cambia con nada de lo que se hace después, qué
// cuenta el detalle de un entreno pasado y qué sale en la descarga. Los importa validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// La rutina: press de banca (descanso 105, en superserie con el jalón) con un calentamiento de 20×12 y tres series, 60×10, 60×10 y
// 55×12; jalón al pecho (sin descanso propio: el de los ajustes, 120) con dos de 50×10; y curl con mancuernas, guardado sin series
// (al empezar sale con una vacía). Sin el calentamiento, 3 + 2 + 1 = **6 series previstas**.
// Lo de la última vez: del press, 20×12 de calentamiento, 60×10 y 62,5×8 (una serie menos que la rutina); del jalón, nada; del curl, una
// serie por lados, 14 kg y 10 + 11.
import { congelar, iguales } from "sincro-sellos";
import { aplicarOperacion } from "sincro-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { claveMes } from "entreno-almacen";
import { CLAVE_BORRADOR, CLAVE_INDICE, argsEditarSesion } from "entreno-operaciones";
import {
  nuevaSesion, marcarHecha, desmarcar, editarSerie, anadirSerie, quitarSerie, cambiarTipoSerie, anadirEjercicios, quitarEjercicio, sustituirHoy, reordenar,
  notaEjercicio, pausar, terminarSesion, aplicarARutina, rutinaDesdeSesion,
} from "entreno-sesion";
import { resumenSesion } from "entreno-calculo";
import { compararConPlan, emparejarPlan, seriesDelPlan, sustituidoPor, tienePlan, plantillaSerie } from "entreno-plan";
import { prepararImportacion, construirImportacion } from "entreno-importar";
import {
  construirExportacion, horaLocal, filasEntrenos, filasSeries, filasSeriesPrevistas, archivosExportacion, CABECERAS,
} from "exportacion";
import { comparar as compararValores } from "./sincro-pruebas.js";

// `comparar` mira valores sueltos: los objetos y las listas se le dan escritos, con las claves en orden y lo que falta, dicho.
const escrito = (v) => (v && typeof v === "object"
  ? (Array.isArray(v) ? `[${v.map(escrito).join(", ")}]` : `{${Object.keys(v).sort().map((k) => `${k}: ${escrito(v[k])}`).join(", ")}}`)
  : v === undefined ? "(falta)" : JSON.stringify(v));
const comparar = (obtenido, esperado) => compararValores({ todo: escrito(obtenido) }, { todo: escrito(esperado) });

const PRESS = "ex_press_banca_barra";
const JALON = "ex_jalon_pecho";
const CURL = "ex_curl_mancuernas";
const MULTI = "ex_press_banca_mancuernas";
const EMPIEZA = Date.UTC(2026, 10, 20, 12, 0);
const AJUSTES = { precargar: true, descansoSeg: 120, descansoCalentamientoSeg: 60 };

const RUTINA = congelar({
  id: "rt_1", nombre: "Torso", actualizado: "2026-11-01",
  ejercicios: [
    { ejercicioId: PRESS, descansoSeg: 105, superserie: "ss_1", nota: "agarre abierto", series: [{ tipo: "calentamiento", kg: 20, reps: 12 }, { tipo: "normal", kg: 60, reps: 10 }, { tipo: "normal", kg: 60, reps: 10 }, { tipo: "normal", kg: 55, reps: 12 }] },
    { ejercicioId: JALON, superserie: "ss_1", series: [{ tipo: "normal", kg: 50, reps: 10 }, { kg: 50, reps: 10, seg: null }] },
    { ejercicioId: CURL, descansoSeg: 0, series: [] },
  ],
});
const ULTIMA_VEZ = {
  [PRESS]: [{ tipo: "calentamiento", kg: 20, reps: 12 }, { tipo: "normal", kg: 60, reps: 10 }, { tipo: "normal", kg: 62.5, reps: 8 }],
  [CURL]: [{ tipo: "normal", kg: 14, reps: 10, lados: true, repsIzq: 10, repsDer: 11 }],
};
const empezar = (extra = {}) => nuevaSesion({ rutina: RUTINA, ahora: EMPIEZA, ajustes: AJUSTES, anteriorDe: (id) => ULTIMA_VEZ[id] || [], zona: "Europe/Madrid", ...extra });
const conAjustes = { ajustes: AJUSTES, anteriorDe: (id) => ULTIMA_VEZ[id] || [] };

// Marca hechas unas series (por su posición) del ejercicio que está en el sitio `i`.
const hacer = (s, i, series) => series.reduce((r, k) => marcarHecha(r, s.ejercicios[i].inst, s.ejercicios[i].series[k].id, EMPIEZA, AJUSTES), s);
const terminar = (s) => terminarSesion(s, EMPIEZA + 3600000);
const inst = (s, i) => s.ejercicios[i].inst;

// El plan sin los ids (que son al azar), para poder escribirlo a mano.
const sinIds = (plan) => plan && { ...plan, ejercicios: plan.ejercicios.map(({ inst: _, ...ej }) => ({ ...ej, series: ej.series.map(({ id, ...sr }) => sr) })) };
// «press 2/3+1 | jalon 2/2»: los ejercicios hechos, en el orden en que quedaron, y «falta curl 1» los que no.
const CORTO = { [PRESS]: "press", [JALON]: "jalon", [CURL]: "curl", [MULTI]: "multi" };
function enCorto(s) {
  const c = compararConPlan(s);
  if (!c) return c;
  const cifra = (x) => `${x.hechas}/${x.previstas}+${x.anadidas}`;
  return [
    `todo ${cifra(c)}`, ...s.ejercicios.map((ej) => `${CORTO[ej.ejercicioId]} ${cifra(c.porEjercicio[ej.inst])}`),
    ...c.sinHacer.map((p) => `falta ${CORTO[p.ejercicioId]} ${p.previstas}`),
  ].join(" | ");
}

export function gruposEntrenoPlan() {
  return [grupoAlEmpezar(), grupoNoCambia(), grupoComparar(), grupoDescarga()];
}

function grupoAlEmpezar() {
  return {
    grupo: "Lo planificado del entreno: qué se guarda al empezar",
    casos: [
      {
        // El calentamiento y la 1.ª del press salen como en la rutina: sin `propuesto`. La 2.ª, con lo de la última vez (62,5×8). La 3.ª no
        // tiene última vez, y las dos del jalón tampoco: no hay nada escrito, `{}`. El curl, que la rutina no concreta, con sus dos lados.
        nombre: "Con la precarga: lo que decía la rutina y, solo si es distinto, lo que se dejó escrito (vacío si no se escribió nada)",
        ejecutar: () => {
          const s = empezar();
          return comparar({ plan: sinIds(s.plan), zona: s.zona }, {
            plan: {
              nombre: "Torso", precargado: true,
              ejercicios: [
                {
                  ejercicioId: PRESS, descansoSeg: 105, superserie: "ss_1", nota: "agarre abierto",
                  series: [
                    { tipo: "calentamiento", kg: 20, reps: 12 }, { tipo: "normal", kg: 60, reps: 10 },
                    { tipo: "normal", kg: 60, reps: 10, propuesto: { kg: 62.5, reps: 8 } }, { tipo: "normal", kg: 55, reps: 12, propuesto: {} },
                  ],
                },
                { ejercicioId: JALON, descansoSeg: 120, superserie: "ss_1", series: [{ tipo: "normal", kg: 50, reps: 10, propuesto: {} }, { tipo: "normal", kg: 50, reps: 10, propuesto: {} }] },
                { ejercicioId: CURL, descansoSeg: 0, superserie: null, series: [{ tipo: "normal", propuesto: { kg: 14, reps: 10, repsIzq: 10, repsDer: 11, lados: true } }] },
              ],
            },
            zona: "Europe/Madrid",
          });
        },
      },
      {
        // La nota de la sesión sale de la rutina, pero ese día se escribe otra encima, y el entreno se llama de otra forma.
        nombre: "La nota y el nombre de la rutina se quedan en el plan aunque ese día se escriban otros; sin ellos, el campo no va",
        ejecutar: () => {
          const s = empezar();
          const fin = terminarSesion(hacer(notaEjercicio(s, inst(s, 0), "molestia en el hombro"), 0, [1]), EMPIEZA + 3600000, { nombre: "Otro" });
          const sinNada = nuevaSesion({ rutina: { id: "r", nombre: "", ejercicios: [{ ejercicioId: JALON, nota: "", series: [] }] }, ahora: EMPIEZA }).plan;
          return comparar(
            { hoy: [fin.nombre, fin.ejercicios[0].nota], plan: [fin.plan.nombre, ...fin.plan.ejercicios.map((ej) => ej.nota)], sinNada: ["nombre" in sinNada, "nota" in sinNada.ejercicios[0]], sinEjercicios: nuevaSesion({ rutina: { id: "r" }, ahora: EMPIEZA }).plan },
            { hoy: ["Otro", "molestia en el hombro"], plan: ["Torso", "agarre abierto", undefined, undefined], sinNada: [false, false], sinEjercicios: { precargado: false, ejercicios: [] } }
          );
        },
      },
      {
        nombre: "Con la precarga apagada: `precargado: false` y ningún `propuesto`, aunque haya última vez",
        ejecutar: () => {
          const { plan } = empezar({ ajustes: { ...AJUSTES, precargar: false } });
          const series = plan.ejercicios.flatMap((ej) => ej.series);
          return comparar(
            { precargado: plan.precargado, series: series.length, conPropuesto: series.filter((sr) => "propuesto" in sr).length, press: plan.ejercicios[0].series[2].kg },
            { precargado: false, series: 7, conPropuesto: 0, press: 60 }
          );
        },
      },
      {
        // Por lados iguales a los de la rutina (14×10): distinto igualmente, porque la rutina no guarda los lados. Con `lados: false`, no.
        // Y las cuatro medidas: un cardio de 1800 s y 5 km que se precarga con 1800 s y 5,2 km.
        nombre: "Una serie por lados siempre se apunta como propuesta; el tiempo y la distancia también cuentan",
        ejecutar: () => {
          const con = (prevista, ultima) => nuevaSesion({
            rutina: { id: "r", ejercicios: [{ ejercicioId: "e", series: [prevista] }] }, ahora: EMPIEZA, ajustes: AJUSTES, anteriorDe: () => [ultima],
          }).plan.ejercicios[0].series[0].propuesto;
          return comparar({
            lados: con({ kg: 14, reps: 10 }, { kg: 14, reps: 10, lados: true, repsIzq: 10, repsDer: null }),
            sinLados: con({ kg: 14, reps: 10 }, { kg: 14, reps: 10, lados: false, repsIzq: null, repsDer: null }),
            cardio: con({ seg: 1800, km: 5 }, { seg: 1800, km: 5.2 }), igual: con({ seg: 1800, km: 5 }, { seg: 1800, km: 5 }),
            plantilla: plantillaSerie({ id: "x", tipo: "fallo", kg: 0, reps: 8, seg: null, rir: 2, hecha: true }),
          }, {
            lados: { kg: 14, reps: 10, repsIzq: 10, lados: true }, sinLados: undefined, cardio: { seg: 1800, km: 5.2 }, igual: undefined,
            plantilla: { tipo: "fallo", kg: 0, reps: 8 },
          });
        },
      },
      {
        nombre: "Entreno libre: `plan: null`. Sin zona que dar, el campo no va (no se sabe)",
        ejecutar: () => {
          const libre = empezar({ rutina: null });
          const sinZona = empezar({ zona: null });
          return comparar(
            { plan: libre.plan, zona: libre.zona, conCampo: "zona" in sinZona, porDefecto: "zona" in nuevaSesion({ ahora: EMPIEZA }) },
            { plan: null, zona: "Europe/Madrid", conCampo: false, porDefecto: false }
          );
        },
      },
      {
        // Es lo que une el plan con lo hecho: los mismos ids, uno a uno y en orden. Y nada `undefined`, que Firestore no admite.
        nombre: "El plan lleva el `inst` y el `id` de cada serie de la sesión, y nada sin valor (Firestore no lo admite)",
        ejecutar: () => {
          const s = empezar();
          const ids = (ejercicios) => ejercicios.map((ej) => [ej.inst, ...ej.series.map((sr) => sr.id)].join(",")).join("|");
          return comparar(
            { iguales: ids(s.plan.ejercicios) === ids(s.ejercicios), distintos: new Set(ids(s.ejercicios).split(/[,|]/)).size, limpio: iguales(JSON.parse(JSON.stringify(s.plan)), s.plan) },
            { iguales: true, distintos: 10, limpio: true }
          );
        },
      },
      {
        nombre: "Importar: la zona del aparato que importa y sin `plan` (no se sabe qué tocaba)",
        ejecutar: () => {
          const csv = [
            "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe",
            "\"Empuje\",\"Oct 14, 2026, 9:03 AM\",\"Oct 14, 2026, 10:00 AM\",\"\",\"Bench Press (Barbell)\",\"\",\"\",0,normal,70,5,,,",
          ].join("\n");
          const prep = prepararImportacion(csv, { nombres: {}, unidadPeso: "kg", unidadDistancia: "km" });
          const [con] = construirImportacion(prep, { zona: "Atlantic/Canary" }).sesiones;
          const [sin] = construirImportacion(prep, {}).sesiones;
          return comparar({ zona: con.zona, plan: "plan" in con, tiene: tienePlan(con), sinZona: "zona" in sin }, { zona: "Atlantic/Canary", plan: false, tiene: undefined, sinZona: false });
        },
      },
    ],
  };
}

// Los pasos de una sesión en curso, en el orden en que se pueden dar, cada uno sobre un ejercicio y una serie al azar.
const PASOS = [
  (s, ej, sr) => marcarHecha(s, ej.inst, sr.id, EMPIEZA, AJUSTES), (s, ej, sr) => marcarHecha(s, ej.inst, sr.id, EMPIEZA, AJUSTES),
  (s, ej, sr) => marcarHecha(s, ej.inst, sr.id, EMPIEZA, AJUSTES), (s, ej, sr) => desmarcar(s, ej.inst, sr.id),
  (s, ej, sr) => editarSerie(s, ej.inst, sr.id, { kg: 40, reps: 9 }), (s, ej) => anadirSerie(s, ej.inst), (s, ej, sr) => quitarSerie(s, ej.inst, sr.id),
  (s, ej, sr) => cambiarTipoSerie(s, ej.inst, sr.id, "calentamiento"), (s, ej, sr) => cambiarTipoSerie(s, ej.inst, sr.id, "fallo"),
  (s) => anadirEjercicios(s, [PRESS], conAjustes), (s) => anadirEjercicios(s, [JALON, MULTI], conAjustes), (s, ej) => quitarEjercicio(s, ej.inst),
  (s, ej) => sustituirHoy(s, ej.inst, MULTI), (s) => reordenar(s, 0, s.ejercicios.length - 1), (s, ej) => notaEjercicio(s, ej.inst, "x"), (s) => pausar(s, EMPIEZA),
];
// Números al azar, pero siempre los mismos (Park-Miller).
function azar(semilla) {
  let n = semilla;
  return (tope) => { n = (n * 48271) % 2147483647; return n % tope; };
}

function grupoNoCambia() {
  return {
    grupo: "Lo planificado del entreno: nada de lo que se hace después lo cambia",
    casos: [
      {
        // 300 entrenos de 30 pasos al azar. En todos: el plan y la zona siguen siendo los de la salida; las previstas, 6; y hechas + añadidas
        // da la cifra de series de siempre (`resumenSesion`), en el total y en cada ejercicio. Ningún ejercicio del plan sale dos veces:
        // los hechos con su pareja más los que faltan son los 3.
        nombre: "300 entrenos al azar: el plan no cambia y las cuentas cuadran siempre con las de siempre",
        ejecutar: () => {
          const fallos = [];
          for (let i = 1; i <= 300; i++) {
            const al = azar(i * 7919);
            const salida = congelar(empezar());
            let s = salida;
            for (let k = 0; k < 30; k++) {
              const ej = s.ejercicios[al(s.ejercicios.length || 1)] || { inst: "-", series: [] };
              s = PASOS[al(PASOS.length)](s, ej, ej.series[al(ej.series.length || 1)] || { id: "-" });
            }
            const fin = terminar(s);
            const c = compararConPlan(fin);
            const porEj = Object.values(c.porEjercicio);
            const total = resumenSesion(fin, () => ({ tipo: "peso_reps" })).series;
            const unidos = emparejarPlan(fin).filter((p) => p.hecho).map((p) => p.hecho.inst);
            const bien = iguales(fin.plan, salida.plan) && fin.zona === "Europe/Madrid" && c.previstas === 6 && c.hechas + c.anadidas === total
              && porEj.every((x) => x.hechas >= 0 && x.anadidas >= 0 && x.hechas <= x.previstas)
              && new Set(unidos).size === unidos.length && unidos.length + c.sinHacer.length === 3;
            if (!bien) fallos.push(i);
          }
          return comparar({ fallos }, { fallos: [] });
        },
      },
      {
        // El camino entero, con las operaciones de verdad del motor: en curso → terminar → corregir (65 kg en la 1.ª serie normal y fuera la
        // 2.ª). La corrección no manda ni el plan ni la zona, y lo guardado los conserva. Después de quitar la 2.ª, el press queda en 1 de 3.
        nombre: "En la nube: el borrador y el mes guardan plan y zona, y corregir el entreno pasado no los toca",
        ejecutar: () => {
          const REG = registroDeLaApp();
          const MES = claveMes("2026-11");
          const aplicar = (docs, op, args, creada, directa = false) => {
            const x = congelar({ id: op, op, args, creada, claves: REG.clavesDe({ op, args }) || [], estado: "pendiente" });
            const todas = Object.fromEntries((REG.clavesDe(x) || []).map((k) => [k, docs[k] || null]));
            const r = aplicarOperacion(REG, x, congelar(todas), creada, { directa });
            return { ...docs, ...r.estados, resultado: r.resultado };
          };
          const s = hacer(empezar(), 0, [1, 2]);
          const enCurso = aplicar({}, "ponerBorrador", { sesion: s }, EMPIEZA);
          const fin = terminar(s);
          const hecho = aplicar(enCurso, "terminarSesion", { sesion: fin, mes: "2026-11", defs: { [PRESS]: { tipo: "peso_reps" } }, pesoCorporal: 80 }, EMPIEZA + 3600000);
          const guardada = hecho[MES].sesiones[0];
          const corregida = quitarSerie(editarSerie(guardada, inst(fin, 0), fin.ejercicios[0].series[0].id, { kg: 65 }), inst(fin, 0), fin.ejercicios[0].series[1].id);
          const args = argsEditarSesion(guardada, corregida, EMPIEZA + 7200000);
          const despues = aplicar(hecho, "editarSesion", { ...args, mes: "2026-11", meses: ["2026-11"], pesoCorporal: 80 }, EMPIEZA + 7200000, true);
          const final = despues[MES].sesiones[0];
          return comparar({
            resultados: [enCurso.resultado, hecho.resultado, despues.resultado].join(","),
            borrador: iguales(enCurso[CLAVE_BORRADOR].sesion.plan, s.plan), mes: iguales(guardada.plan, s.plan) && guardada.zona,
            manda: Object.keys(args.cambios).join(","), final: iguales(final.plan, s.plan) && final.zona, kg: final.ejercicios[0].series.map((x) => x.kg),
            antes: enCorto(guardada), ahora: enCorto(final), enElIndice: JSON.stringify(despues[CLAVE_INDICE]).includes("precargado"),
          }, {
            resultados: "aplicada,aplicada,aplicada", borrador: true, mes: "Europe/Madrid", manda: "actualizado", final: "Europe/Madrid", kg: [65],
            antes: "todo 2/6+0 | press 2/3+0 | falta jalon 2 | falta curl 1", ahora: "todo 1/6+0 | press 1/3+0 | falta jalon 2 | falta curl 1", enElIndice: false,
          });
        },
      },
      {
        // Empezado en Madrid a las 13:00 de allí (12:00 UTC) y terminado una hora después en Bogotá (UTC−5). Sin tocar la fecha, sigue siendo de
        // Madrid. Si se escriben las 08:15 de Bogotá (13:15 UTC), son las 08:15, no las 14:15 de Madrid, y acaba a las 09:15. La
        // pausa, del minuto 10 al 20, se mueve con él: de 13:25 a 13:35 UTC.
        nombre: "Terminar en otra zona no cambia la del entreno, salvo si se escribe otra fecha: entonces, la de donde se escribe",
        ejecutar: () => {
          const s = { ...hacer(empezar(), 0, [1]), pausas: [{ inicio: "2026-11-20T12:10:00.000Z", fin: "2026-11-20T12:20:00.000Z" }] };
          const con = (opciones) => {
            const fin = terminarSesion(s, EMPIEZA + 3600000, opciones);
            return [fin.zona, horaLocal(fin.inicio, fin.zona), horaLocal(fin.fin, fin.zona)];
          };
          const escrita = "2026-11-20T13:15:00.000Z";
          return comparar({
            sinTocar: con({ zona: "America/Bogota" }), laMisma: con({ zona: "America/Bogota", inicio: s.inicio }), escrita: con({ zona: "America/Bogota", inicio: escrita }),
            noSeSabe: "zona" in terminarSesion(s, EMPIEZA, { zona: null, inicio: escrita }), sinDecir: con({ inicio: escrita })[0],
            pausas: terminarSesion(s, EMPIEZA + 3600000, { inicio: escrita }).pausas,
            plan: iguales(terminarSesion(s, EMPIEZA, { zona: "America/Bogota", inicio: escrita }).plan, s.plan),
          }, {
            sinTocar: ["Europe/Madrid", "2026-11-20 13:00", "2026-11-20 14:00"], laMisma: ["Europe/Madrid", "2026-11-20 13:00", "2026-11-20 14:00"],
            escrita: ["America/Bogota", "2026-11-20 08:15", "2026-11-20 09:15"],
            pausas: [{ inicio: "2026-11-20T13:25:00.000Z", fin: "2026-11-20T13:35:00.000Z" }], noSeSabe: false, sinDecir: "Europe/Madrid", plan: true,
          });
        },
      },
      {
        nombre: "Terminar no inventa plan ni zona en una sesión empezada en una copia vieja, y las rutinas que salen de una sesión no los llevan",
        ejecutar: () => {
          const { plan, zona, ...vieja } = hacer(empezar(), 0, [1]);
          const fin = terminar(vieja);
          const nueva = terminar(hacer(empezar(), 0, [1]));
          return comparar(
            {
              vieja: "plan" in fin || "zona" in fin, compara: compararConPlan(fin),
              rutinas: JSON.stringify([rutinaDesdeSesion(nueva, "Otra"), aplicarARutina(RUTINA, nueva)]).match(/"(plan|zona|propuesto|precargado)"/),
            },
            { vieja: false, compara: null, rutinas: null }
          );
        },
      },
    ],
  };
}

function grupoComparar() {
  return {
    grupo: "Lo planificado del entreno: qué se hizo de lo que tocaba",
    casos: [
      {
        // Del press, el calentamiento, la 1.ª y la 3.ª, y una serie añadida: 2 de 3 y +1. Del jalón, las dos. Del curl, nada.
        nombre: "Saltarse una serie de en medio, añadir otra y dejar un ejercicio: 4 de 6, +1 y el curl sin hacer",
        ejecutar: () => {
          let s = hacer(empezar(), 0, [0, 1, 3]);
          s = anadirSerie(s, inst(s, 0));
          s = hacer(hacer(s, 0, [4]), 1, [0, 1]);
          const fin = terminar(s);
          return comparar(
            { corto: enCorto(fin), series: emparejarPlan(fin)[0].series.map((x) => (x.hecha ? 1 : 0)).join(""), hechas: fin.ejercicios.flatMap((ej) => ej.series).map((sr) => (seriesDelPlan(fin).has(sr.id) ? 1 : 0)).join("") },
            { corto: "todo 4/6+1 | press 2/3+1 | jalon 2/2+0 | falta curl 1", series: "1101", hechas: "111011" }
          );
        },
      },
      {
        // La razón de guardar el `id`: saltarse la 2.ª o la 3.ª no es lo mismo, aunque quede el mismo número de series.
        nombre: "Se sabe cuál se saltó, no solo cuántas",
        ejecutar: () => {
          const cuales = (series) => emparejarPlan(terminar(hacer(empezar(), 0, series)))[0].series.map((x) => (x.hecha ? 1 : 0)).join("");
          return comparar({ segunda: cuales([1, 3]), tercera: cuales([1, 2]) }, { segunda: "0101", tercera: "0110" });
        },
      },
      {
        // El curl pasa a press con mancuernas solo hoy: sigue siendo el curl del plan (1 de 1), y no falta. Y si además se añade un curl
        // aparte (una serie, como la última vez), es un añadido.
        nombre: "Un ejercicio sustituido solo hoy cuenta como el que tocaba",
        ejecutar: () => {
          let s = empezar();
          s = hacer(sustituirHoy(s, inst(s, 2), MULTI), 2, [0]);
          const conOtro = hacer(anadirEjercicios(s, [CURL], conAjustes), 3, [0]);
          return comparar({ uno: enCorto(terminar(s)), dos: enCorto(terminar(conOtro)) }, {
            uno: "todo 1/6+0 | multi 1/1+0 | falta press 3 | falta jalon 2", dos: "todo 1/6+1 | multi 1/1+0 | curl 0/0+1 | falta press 3 | falta jalon 2",
          });
        },
      },
      {
        // El jalón, quitado y vuelto a añadir (sin historial, con 3 series): 2 de 2 y +1, y no falta. El press, igual: vuelve con las de la
        // última vez (calentamiento y 2), que se unen en orden, el calentamiento con el calentamiento: 2 de 3.
        nombre: "Quitar un ejercicio y volver a añadirlo no lo saca dos veces, y sus series se unen en orden",
        ejecutar: () => {
          let s = empezar();
          s = anadirEjercicios(quitarEjercicio(quitarEjercicio(s, inst(s, 1)), inst(s, 0)), [JALON, PRESS], conAjustes);
          const fin = terminar(hacer(hacer(s, 1, [0, 1, 2]), 2, [0, 1, 2]));
          const pares = emparejarPlan(fin);
          return comparar(
            { corto: enCorto(fin), por: pares.map((p) => p.por), press: pares[0].series.map((x) => x.hecha && `${x.hecha.tipo} ${x.hecha.kg}`) },
            { corto: "todo 4/6+1 | jalon 2/2+1 | press 2/3+0 | falta curl 1", por: ["orden", "orden", null], press: ["calentamiento 20", "normal 60", "normal 62.5", null] }
          );
        },
      },
      {
        // El press vuelve con el calentamiento y dos series, y se hacen solo las dos: al calentamiento previsto no se le da una normal.
        nombre: "En un ejercicio vuelto a añadir, el calentamiento que no se hizo no se da por hecho",
        ejecutar: () => {
          const s = empezar();
          const fin = terminar(hacer(anadirEjercicios(quitarEjercicio(s, inst(s, 0)), [PRESS], conAjustes), 2, [1, 2]));
          return comparar(emparejarPlan(fin)[0].series.map((x) => x.hecha && x.hecha.kg), [null, 60, 62.5, null]);
        },
      },
      {
        // Así es un entreno en curso: una serie sin marcar no está hecha. Y con el press del plan sin tocar y otro añadido con una serie
        // hecha, cuenta el que se hizo, igual que al terminar (que quita lo no hecho).
        nombre: "Con series sin marcar solo cuentan las hechas, y un ejercicio sin ninguna es como si no estuviera",
        ejecutar: () => {
          const s = empezar();
          const otro = hacer(anadirEjercicios(s, [PRESS], conAjustes), 3, [1]);
          return comparar({ aMedias: enCorto(hacer(s, 0, [1])), otro: enCorto(otro), terminado: enCorto(terminar(otro)) }, {
            aMedias: "todo 1/6+0 | press 1/3+0 | jalon 0/0+0 | curl 0/0+0 | falta jalon 2 | falta curl 1",
            otro: "todo 1/6+0 | press 0/0+0 | jalon 0/0+0 | curl 0/0+0 | press 1/3+0 | falta jalon 2 | falta curl 1",
            terminado: "todo 1/6+0 | press 1/3+0 | falta jalon 2 | falta curl 1",
          });
        },
      },
      {
        // Press → press con mancuernas → press, y dos series: no hubo sustitución. Con un tercero de por medio, el que tocaba sigue siendo el
        // press. Y los que se guardaron antes de este arreglo (se sustituye a sí mismo) tampoco cuentan como sustituidos.
        nombre: "Sustituir y volver al que había no es una sustitución",
        ejecutar: () => {
          const s = empezar();
          const ida = sustituirHoy(s, inst(s, 0), MULTI);
          const vuelta = terminar(hacer(sustituirHoy(ida, inst(s, 0), PRESS), 0, [1, 2]));
          const tercero = sustituirHoy(ida, inst(s, 0), CURL).ejercicios[0];
          return comparar(
            { vuelta: vuelta.ejercicios[0].sustituyeA, corto: enCorto(vuelta), tercero: sustituidoPor(tercero), deAntes: sustituidoPor({ ejercicioId: PRESS, sustituyeA: PRESS }), sinMas: sustituidoPor(s.ejercicios[0]) },
            { vuelta: null, corto: "todo 2/6+0 | press 2/3+0 | falta jalon 2 | falta curl 1", tercero: PRESS, deAntes: null, sinMas: null }
          );
        },
      },
      {
        nombre: "Quitado, vuelto a añadir y sustituido solo hoy: se une por el que sustituía",
        ejecutar: () => {
          let s = empezar();
          s = anadirEjercicios(quitarEjercicio(s, inst(s, 1)), [JALON], conAjustes);
          s = hacer(sustituirHoy(s, inst(s, 2), MULTI), 2, [0]);
          return comparar(enCorto(terminar(s)), "todo 1/6+0 | multi 1/2+0 | falta press 3 | falta curl 1");
        },
      },
      {
        // La rutina con el jalón dos veces (2 y 1 series). Se hace el segundo entero y el primero se quita: el segundo sigue siendo el
        // segundo (por su `inst`), aunque sean el mismo ejercicio, y falta el primero.
        nombre: "El mismo ejercicio dos veces en la rutina: cada uno con el suyo",
        ejecutar: () => {
          const doble = { id: "r", nombre: "x", ejercicios: [{ ejercicioId: JALON, series: [{}, {}] }, { ejercicioId: JALON, series: [{}] }] };
          const s = empezar({ rutina: doble });
          const fin = terminar(hacer(quitarEjercicio(s, inst(s, 0)), 0, [0]));
          return comparar({ corto: enCorto(fin), falta: compararConPlan(fin).sinHacer[0].inst === inst(s, 0) }, { corto: "todo 1/3+0 | jalon 1/1+0 | falta jalon 2", falta: true });
        },
      },
      {
        // La 1.ª normal se hace como calentamiento: no cuenta como hecha. El calentamiento, como normal: es una añadida (no era de las 6).
        nombre: "Una serie que cambia de clase: el calentamiento no cuenta, ni previsto ni hecho",
        ejecutar: () => {
          let s = empezar();
          const [cal, primera] = s.ejercicios[0].series;
          s = cambiarTipoSerie(cambiarTipoSerie(s, inst(s, 0), primera.id, "calentamiento"), inst(s, 0), cal.id, "normal");
          return comparar(enCorto(terminar(hacer(s, 0, [0, 1, 2]))), "todo 1/6+1 | press 1/3+1 | falta jalon 2 | falta curl 1");
        },
      },
      {
        // Una rutina con solo calentamiento: 0 previstas (la pantalla enseña la cifra de siempre).
        nombre: "Sin nada que comparar: libre, sin saber, estropeado o una rutina de solo calentamiento",
        ejecutar: () => {
          const s = hacer(empezar(), 0, [0, 1]);
          const cal = empezar({ rutina: { id: "r", ejercicios: [{ ejercicioId: PRESS, series: [{ tipo: "calentamiento" }] }] } });
          const con = (plan) => ({ ...s, plan });
          return comparar({
            libre: [compararConPlan(con(null)), tienePlan(con(null)), seriesDelPlan(con(null))], sinCampo: [compararConPlan(con(undefined)), tienePlan(con(undefined))],
            roto: [compararConPlan(con({ precargado: true })), tienePlan(con("x")), tienePlan(null)], tiene: tienePlan(s),
            aMedias: compararConPlan({ plan: { ejercicios: [{ inst: "a", ejercicioId: PRESS }] } }).sinHacer, calentamiento: enCorto(terminar(hacer(cal, 0, [0]))),
          }, {
            libre: [null, false, null], sinCampo: [null, undefined], roto: [null, undefined, undefined], tiene: true,
            aMedias: [{ inst: "a", ejercicioId: PRESS, previstas: 0 }], calentamiento: "todo 0/0+0 | press 0/0+0",
          });
        },
      },
    ],
  };
}

// Cuatro entrenos para la descarga, con ids a mano:
// - «v1», empezado en Bogotá (UTC−5) a las 00:30 UTC del 20 de noviembre: allí, las 19:30 del 19; acabó una hora después. Del press se
//   hizo la 1.ª normal, sustituida la barra por mancuernas, y una añadida de 40×15; el calentamiento y la 2.ª, no. El jalón se quitó y se
//   volvió a añadir, y quedó delante. El curl no se hizo.
// - «v2», con la precarga apagada, sin zona; «v3», libre y con una zona que no existe; «v4», de antes de todo esto.
const aLas = (h) => new Date(2026, 10, 21, h, 0).toISOString(); // hora de este aparato
const hecha = (id, kg, reps, tipo = "normal") => ({ id, tipo, kg, reps, seg: null, km: null, rir: null, hecha: true });
const suelto = (id) => [{ inst: "z", ejercicioId: PRESS, sustituyeA: null, nota: "", series: [hecha(id, 60, 10)] }];
const VIAJE = [
  {
    id: "v1", nombre: "Torso", rutinaId: "rt_1", inicio: "2026-11-20T00:30:00.000Z", fin: "2026-11-20T01:30:00.000Z", pausas: [], origen: "app", zona: "America/Bogota",
    plan: {
      nombre: "Torso A", precargado: true,
      ejercicios: [
        { inst: "i1", ejercicioId: PRESS, descansoSeg: 105, superserie: "ss_1", nota: "agarre abierto", series: [{ id: "c1", tipo: "calentamiento", kg: 20, reps: 12 }, { id: "n1", tipo: "normal", kg: 60, reps: 10, propuesto: { kg: 62.5, reps: 8 } }, { id: "n2", tipo: "normal", kg: 60, reps: 10, propuesto: {} }] },
        { inst: "i2", ejercicioId: JALON, descansoSeg: 0, superserie: null, series: [{ id: "j1", tipo: "normal", kg: 50, reps: 10, propuesto: {} }] },
        { inst: "i3", ejercicioId: CURL, descansoSeg: null, superserie: null, series: [{ id: "u1", tipo: "normal", seg: 30, km: 0.5, propuesto: { kg: 14, reps: 10, repsIzq: 10, repsDer: 11, lados: true } }] },
      ],
    },
    ejercicios: [
      { inst: "i9", ejercicioId: JALON, sustituyeA: null, nota: "", series: [hecha("x1", 52, 9)] },
      { inst: "i1", ejercicioId: MULTI, sustituyeA: PRESS, nota: "", series: [hecha("x2", 40, 15), hecha("n1", 61, 7, "fallo")] },
    ],
  },
  { id: "v2", inicio: aLas(10), fin: aLas(11), pausas: [], plan: { precargado: false, ejercicios: [{ inst: "z", ejercicioId: PRESS, series: [{ id: "s2", tipo: "normal", kg: 60, reps: 10 }] }] }, ejercicios: suelto("s2") },
  { id: "v3", inicio: aLas(12), fin: aLas(13), pausas: [], plan: null, zona: "Luna/Mar", ejercicios: suelto("s3") },
  { id: "v4", inicio: aLas(14), fin: aLas(15), pausas: [], ejercicios: suelto("s4") },
];
const expViaje = () => construirExportacion({ ahora: EMPIEZA, idioma: "es", cuenta: {}, datos: {}, menus: {}, cuerpo: {}, entreno: { meses: [{ sesiones: VIAJE }] } });
// Una fila con el nombre de cada columna, sin las vacías.
const conNombres = (cabecera, fila) => Object.fromEntries(cabecera.map((c, i) => [c, fila[i]]).filter(([, v]) => v !== null));

function grupoDescarga() {
  return {
    grupo: "Lo planificado del entreno: la descarga de los datos",
    casos: [
      {
        // Las 04:59 UTC son en Bogotá las 23:59 del día antes, y las 05:00, las 00:00 (no «24:00»). En Madrid, el 25 de octubre de 2026 a
        // las 00:30 UTC son las 02:30 (aún verano) y a la 01:30 UTC, las 02:30 otra vez (ya invierno).
        nombre: "La hora local, con la zona del entreno: medianoche, cambio de hora y zonas que no existen",
        ejecutar: () => comparar({
          antes: horaLocal("2026-11-20T04:59:59.000Z", "America/Bogota"), medianoche: horaLocal(Date.UTC(2026, 10, 20, 5, 0), "America/Bogota"),
          verano: horaLocal("2026-10-25T00:30:00.000Z", "Europe/Madrid"), invierno: horaLocal("2026-10-25T01:30:00.000Z", "Europe/Madrid"),
          rara: horaLocal(new Date(2026, 0, 5, 7, 3).getTime(), "Luna/Mar"), sinHora: horaLocal(null, "America/Bogota"), mala: horaLocal("ayer", "America/Bogota"),
        }, {
          antes: "2026-11-19 23:59", medianoche: "2026-11-20 00:00", verano: "2026-10-25 02:30", invierno: "2026-10-25 02:30", rara: "2026-01-05 07:03", sinHora: "", mala: "",
        }),
      },
      {
        nombre: "`entrenos`: la hora de donde se hizo, su zona y si había plan (1), era libre (0) o no se sabe (vacío)",
        ejecutar: () => {
          const filas = filasEntrenos(expViaje()).map((f) => conNombres(CABECERAS.entrenos, f));
          return comparar(filas.map((f) => [f.sesion_id, f.inicio_local, f.fin_local, f.inicio_utc, f.zona, f.con_plan]), [
            ["v1", "2026-11-19 19:30", "2026-11-19 20:30", "2026-11-20T00:30:00.000Z", "America/Bogota", 1],
            ["v2", "2026-11-21 10:00", "2026-11-21 11:00", aLas(10), undefined, 1],
            ["v3", "2026-11-21 12:00", "2026-11-21 13:00", aLas(12), "Luna/Mar", 0],
            ["v4", "2026-11-21 14:00", "2026-11-21 15:00", aLas(14), undefined, undefined],
          ]);
        },
      },
      {
        // El jalón vuelto a añadir se une por orden: su serie estaba prevista. De las del press, la añadida (x2) no.
        nombre: "`series`: cuáles estaban previstas (1), cuáles se añadieron (0) y cuándo no se sabe (vacío)",
        ejecutar: () => {
          const filas = filasSeries(expViaje(), "es").map((f) => conNombres(CABECERAS.series, f));
          return comparar(filas.map((f) => [f.sesion_id, f.inicio_local, f.kg, f.prevista]), [
            ["v1", "2026-11-19 19:30", 52, 1], ["v1", "2026-11-19 19:30", 40, 0], ["v1", "2026-11-19 19:30", 61, 1],
            ["v2", "2026-11-21 10:00", 60, 1], ["v3", "2026-11-21 12:00", 60, 0], ["v4", "2026-11-21 14:00", 60, undefined],
          ]);
        },
      },
      {
        // Lo escrito: si no hay `propuesto`, lo de la rutina; con `{}` o la precarga apagada, nada. `orden_ejercicio_hecho` y `serie_hecha`
        // son las de la tabla `series`: la 1.ª del press se hizo la 2.ª del segundo ejercicio.
        nombre: "`series-previstas`: una fila por serie del plan, con lo de la rutina, lo que se dejó escrito y lo que se hizo",
        ejecutar: () => {
          const filas = filasSeriesPrevistas(expViaje(), "es");
          const comun = { sesion_id: "v1", inicio_local: "2026-11-19 19:30", rutina: "Torso A", tipo_ejercicio: "peso_reps", precargado: 1 };
          const press = { ...comun, orden_ejercicio: 1, ejercicio_id: PRESS, ejercicio: "Press de banca con barra", superserie: "ss_1", descanso_seg: 105, nota_rutina: "agarre abierto" };
          return comparar({ anchos: [...new Set(filas.map((f) => f.length))], filas: filas.map((f) => conNombres(CABECERAS.seriesPrevistas, f)) }, {
            anchos: [33],
            filas: [
              { ...press, serie: 1, tipo_serie: "calentamiento", kg: 20, reps: 12, kg_escrito: 20, reps_escrito: 12, hecha: 0 },
              {
                ...press, serie: 2, tipo_serie: "normal", kg: 60, reps: 10, kg_escrito: 62.5, reps_escrito: 8,
                hecha: 1, unida_por: "id", ejercicio_id_hecho: MULTI, orden_ejercicio_hecho: 2, serie_hecha: 2, tipo_serie_hecha: "fallo", kg_hecho: 61, reps_hecho: 7,
              },
              { ...press, serie: 3, tipo_serie: "normal", kg: 60, reps: 10, hecha: 0 },
              {
                ...comun, orden_ejercicio: 2, ejercicio_id: JALON, ejercicio: "Jalón al pecho (polea)", descanso_seg: 0, serie: 1, tipo_serie: "normal", kg: 50, reps: 10,
                hecha: 1, unida_por: "orden", ejercicio_id_hecho: JALON, orden_ejercicio_hecho: 1, serie_hecha: 1, tipo_serie_hecha: "normal", kg_hecho: 52, reps_hecho: 9,
              },
              {
                ...comun, orden_ejercicio: 3, ejercicio_id: CURL, ejercicio: "Curl con mancuernas", serie: 1, tipo_serie: "normal", segundos: 30, km: 0.5,
                kg_escrito: 14, reps_escrito: 10, reps_izq_escrito: 10, reps_der_escrito: 11, hecha: 0,
              },
              {
                sesion_id: "v2", inicio_local: "2026-11-21 10:00", orden_ejercicio: 1, ejercicio_id: PRESS, ejercicio: "Press de banca con barra", tipo_ejercicio: "peso_reps",
                serie: 1, tipo_serie: "normal", kg: 60, reps: 10, precargado: 0,
                hecha: 1, unida_por: "id", ejercicio_id_hecho: PRESS, orden_ejercicio_hecho: 1, serie_hecha: 1, tipo_serie_hecha: "normal", kg_hecho: 60, reps_hecho: 10,
              },
            ],
          });
        },
      },
      {
        // «exp_1» es un ejercicio propio; «exp_9» ya no está en el catálogo (sale su id, sin tipo). De las tres series del primero, una está
        // dañada y otra sin marcar: la hecha es la 1.ª de `series`. Sin hora de fin no hay duración, y no es 0.
        nombre: "Ejercicios propios, uno que ya no está, series sin marcar y un entreno sin hora de fin",
        ejecutar: () => {
          const previsto = (donde, ejercicioId, ids) => ({ inst: donde, ejercicioId, series: ids.map((id) => ({ id, tipo: "normal", kg: 30 })) });
          const sesion = {
            id: "v5", inicio: aLas(9), fin: null, plan: { precargado: false, ejercicios: [previsto("i1", "exp_1", ["p0", "p1"]), previsto("i2", "exp_9", ["p2"])] },
            ejercicios: [{ inst: "i1", ejercicioId: "exp_1", series: [null, { ...hecha("p0", 30, 8), hecha: false }, hecha("p1", 30, 8)] }],
          };
          const exp = construirExportacion({
            ahora: EMPIEZA, idioma: "es", cuenta: {}, datos: {}, menus: {}, cuerpo: {},
            entreno: { catalogo: { propios: [{ id: "exp_1", nombre: "Mi remo", tipo: "peso_reps" }] }, meses: [{ sesiones: [sesion] }] },
          });
          const previstas = filasSeriesPrevistas(exp, "es").map((f) => conNombres(CABECERAS.seriesPrevistas, f));
          return comparar(
            {
              previstas: previstas.map((f) => [f.ejercicio, f.tipo_ejercicio, f.hecha, f.serie_hecha]), series: filasSeries(exp, "es").length,
              duracion: conNombres(CABECERAS.entrenos, filasEntrenos(exp)[0]).duracion_seg,
            },
            { previstas: [["Mi remo", "peso_reps", 0, undefined], ["Mi remo", "peso_reps", 1, 1], ["exp_9", undefined, 0, undefined]], series: 1, duracion: undefined }
          );
        },
      },
      {
        nombre: "`datos.json` lleva el plan y la zona tal cual, y cada tabla tiene tantas columnas como su cabecera",
        ejecutar: () => {
          const exp = expViaje();
          const csv = archivosExportacion(exp, "es").find((a) => a.nombre === "series-previstas.csv").contenido.split("\r\n");
          return comparar(
            { igual: iguales(exp.entreno.sesiones[0], VIAJE[0]), sinCampo: "plan" in exp.entreno.sesiones[3], lineas: csv.filter(Boolean).length, series: filasSeries(exp, "es")[0].length - CABECERAS.series.length, entrenos: filasEntrenos(exp)[0].length - CABECERAS.entrenos.length },
            { igual: true, sinCampo: false, lineas: 7, series: 0, entrenos: 0 }
          );
        },
      },
    ],
  };
}
