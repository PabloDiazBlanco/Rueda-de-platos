// Casos del esfuerzo de un entreno («¿Cómo de duro fue?»), que pasa del 1-5 (`esfuerzo`) al 1-10 de cuarto en cuarto (`esfuerzo10`) sin
// convertir ni reescribir lo de antes (logica/entreno-sesion.js, `esfuerzoDe`): qué se lee de cada sesión, qué se guarda al terminar, que el
// campo sobrevive a migrar, corregir, sincronizar y a una copia vieja de la app, y qué sale en los informes y en la descarga. Los importa
// validacion/tests.js. No forma parte de la app.
// Los valores esperados se han calculado a mano a partir de la regla (el nuevo si vale; si no, el viejo × 2; si no, null), antes de ejecutarlos.
import { congelar } from "sincro-sellos";
import { aplicarOperacion } from "sincro-operaciones";
import { registroDeLaApp } from "sincro-registro";
import { claveMes, migrarMes, migrarBorrador } from "entreno-almacen";
import { CLAVE_BORRADOR, CLAVE_INDICE, argsEditarSesion, opPonerBorrador, defsDeSesion } from "entreno-operaciones";
import { nuevaSesion, terminarSesion, esfuerzoDe, esfuerzoAGuardar } from "entreno-sesion";
import { prepararImportacion, construirImportacion } from "entreno-importar";
import { construirSerie, valores, variable, porCategoria, relacion } from "cuerpo-series";
import { INFORMES } from "informes";
import { construirExportacion, filasEntrenos, CABECERAS } from "exportacion";
import { comparar } from "./sincro-pruebas.js";

const PRESS = "ex_press_banca_barra";
const NOV = "2026-11";
const EMPIEZA = Date.UTC(2026, 10, 19, 12, 0);
const DEFS = { [PRESS]: { tipo: "peso_reps", pareja: false, unilateral: false } };
const json = JSON.stringify;

// Una sesión terminada el día `dia` («2026-11-19»), a mediodía UTC, con una serie de 100 × 5.
const ses = (id, dia, extra = {}) => ({
  id, nombre: "Empuje", rutinaId: null, inicio: `${dia}T12:00:00.000Z`, fin: `${dia}T13:00:00.000Z`, pausas: [], esfuerzo: null, nota: "", gimnasio: null,
  origen: "app", lote: null, actualizado: EMPIEZA,
  ejercicios: [{ inst: `${id}_e`, ejercicioId: PRESS, series: [{ id: `${id}_s`, tipo: "normal", kg: 100, reps: 5, seg: null, km: null, rir: null, hecha: true }] }],
  ...extra,
});
const enCurso = (extra = {}) => ({ ...ses("X", "2026-11-19"), fin: null, descanso: null, ...extra });
const serieDe = (sesiones, hoy, extra = {}) => construirSerie({ data: {}, sesiones, ejercicioDe: () => null, pesoCorporal: 80, hoy, inicioSemana: 1, ...extra });

// Aplica una operación de la app como lo hace el motor y devuelve los documentos.
function aplicar(docs, operacion, creada, { directa = false } = {}) {
  const REG = registroDeLaApp();
  const entrada = congelar({ id: `o${creada}`, op: operacion.op, args: operacion.args, creada, claves: REG.clavesDe(operacion) || [], estado: "pendiente" });
  const todos = { ...docs };
  (REG.clavesDe(entrada) || []).forEach((c) => { if (!(c in todos)) todos[c] = null; });
  const r = aplicarOperacion(REG, entrada, congelar(todos), creada, { directa });
  return { resultado: r.resultado, docs: r.estados };
}
const terminar = (sesion) => ({ op: "terminarSesion", args: { sesion, mes: NOV, defs: defsDeSesion(sesion, () => DEFS[PRESS]), pesoCorporal: 80 } });
const corregir = (antes, despues, ahora) => ({ op: "editarSesion", args: { ...argsEditarSesion(antes, despues, ahora), mes: NOV, meses: [NOV], pesoCorporal: 80 } });

export function gruposEsfuerzo() {
  return [grupoLeer(), grupoGuardar(), grupoInformes()];
}

function grupoLeer() {
  return {
    grupo: "Esfuerzo del 1 al 10: qué se lee de cada sesión",
    casos: [
      {
        // 4 de 5 → 8; 1 → 2; 5 → 10. 7,25 → 7,25. Los dos (4 y 7): manda el nuevo, 7. Ninguno, sin campos o sin sesión → null.
        nombre: "Solo el viejo, al doble; solo el nuevo, tal cual; los dos, el nuevo; ninguno, null",
        ejecutar: () => comparar(
          {
            viejo: esfuerzoDe({ esfuerzo: 4 }), viejoMin: esfuerzoDe({ esfuerzo: 1 }), viejoMax: esfuerzoDe({ esfuerzo: 5 }),
            nuevo: esfuerzoDe({ esfuerzo: null, esfuerzo10: 7.25 }), nuevoMin: esfuerzoDe({ esfuerzo10: 1 }), nuevoMax: esfuerzoDe({ esfuerzo10: 10 }),
            dos: esfuerzoDe({ esfuerzo: 4, esfuerzo10: 7 }), ninguno: esfuerzoDe({ esfuerzo: null }), sinCampos: esfuerzoDe({}), sinSesion: esfuerzoDe(null),
          },
          { viejo: 8, viejoMin: 2, viejoMax: 10, nuevo: 7.25, nuevoMin: 1, nuevoMax: 10, dos: 7, ninguno: null, sinCampos: null, sinSesion: null }
        ),
      },
      {
        // Del nuevo no valen 0, 0,75, 10,25, NaN, un texto, true ni una lista: se mira el viejo (3 → 6). Del viejo no valen 0, 6, −1, un texto ni NaN.
        nombre: "Valores raros: un nuevo que no vale deja paso al viejo, y un viejo que no vale es «sin contestar»",
        ejecutar: () => comparar(
          {
            nuevos: [0, 0.75, 10.25, NaN, "7", true, [7], null, undefined].map((x) => esfuerzoDe({ esfuerzo: 3, esfuerzo10: x })).join(","),
            viejos: [0, 6, -1, "4", NaN, true, undefined].map((x) => String(esfuerzoDe({ esfuerzo: x }))).join(","),
          },
          { nuevos: "6,6,6,6,6,6,6,6,6", viejos: "null,null,null,null,null,null,null" }
        ),
      },
      {
        // El importador deja `esfuerzo` en null (el RPE de Hevy va a cada serie como RIR, no al entreno).
        nombre: "Un entreno importado no tiene esfuerzo",
        ejecutar: () => {
          const csv = [
            "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe",
            "\"Empuje\",\"Oct 14, 2026, 9:03 AM\",\"Oct 14, 2026, 10:00 AM\",\"\",\"Bench Press (Barbell)\",\"\",\"\",0,normal,70,5,,,8",
          ].join("\n");
          const [s] = construirImportacion(prepararImportacion(csv, { nombres: {}, unidadPeso: "kg", unidadDistancia: "km" }), {}).sesiones;
          return comparar({ esfuerzo: esfuerzoDe(s), campo: "esfuerzo10" in s }, { esfuerzo: null, campo: false });
        },
      },
    ],
  };
}

function grupoGuardar() {
  return {
    grupo: "Esfuerzo del 1 al 10: qué se guarda, y que no se pierde",
    casos: [
      {
        // Al cuarto más cercano: 7,3 → 7,25; 7,4 → 7,5; 1,1 → 1. Fuera de 1-10, al extremo: 0 → 1; 12 → 10. Lo que no es un número, null.
        nombre: "Lo elegido se guarda de cuarto en cuarto y dentro de 1-10",
        ejecutar: () => comparar(
          { v: [7.25, 7.3, 7.4, 1.1, 0, 12, 10].map(esfuerzoAGuardar).join(","), nada: [null, undefined, NaN, "7", Infinity].map((x) => String(esfuerzoAGuardar(x))).join(",") },
          { v: "7.25,7.25,7.5,1,1,10,10", nada: "null,null,null,null,null" }
        ),
      },
      {
        // Contestado: `esfuerzo10` 7,25 y `esfuerzo` null (una copia vieja lo ve sin contestar). Sin contestar (null) o sin decir nada, el campo no va.
        nombre: "Terminar: lo contestado va en el campo nuevo y el viejo queda en null; sin contestar, no se guarda nada",
        ejecutar: () => {
          const s = nuevaSesion({ ahora: EMPIEZA });
          const ver = (t) => `${t.esfuerzo}|${"esfuerzo10" in t ? t.esfuerzo10 : "(sin campo)"}|${esfuerzoDe(t)}`;
          return comparar(
            {
              alEmpezar: ver(s), con: ver(terminarSesion(s, EMPIEZA, { esfuerzo10: 7.25 })), sin: ver(terminarSesion(s, EMPIEZA, { esfuerzo10: null })),
              nada: ver(terminarSesion(s, EMPIEZA)),
              // Una sesión que ya traía respuesta: sin decir nada se queda; quitarla no deja ver la de antes.
              traia: ver(terminarSesion({ ...s, esfuerzo10: 6 }, EMPIEZA)), quitada: ver(terminarSesion({ ...s, esfuerzo: 4, esfuerzo10: 6 }, EMPIEZA, { esfuerzo10: null })),
            },
            {
              alEmpezar: "null|(sin campo)|null", con: "null|7.25|7.25", sin: "null|(sin campo)|null", nada: "null|(sin campo)|null",
              traia: "null|6|6", quitada: "null|(sin campo)|null",
            }
          );
        },
      },
      {
        // Ninguna migración lo toca ni cambia nada (`changed` false): ni el nuevo ni el viejo, que no se convierte.
        nombre: "Las migraciones del mes y del borrador lo dejan como está, y no convierten el viejo",
        ejecutar: () => {
          const doc = congelar({ version: 1, mes: NOV, sesiones: [ses("A", "2026-11-19", { esfuerzo10: 7.25 }), ses("B", "2026-11-20", { esfuerzo: 4 })] });
          const m = migrarMes(doc, NOV);
          const b = migrarBorrador(congelar({ version: 1, sesion: enCurso({ esfuerzo10: 3.5 }), actualizado: 1 }));
          return comparar(
            { mes: json(m.valor) === json(doc), cambiaMes: m.changed, campos: m.valor.sesiones.map((s) => `${s.esfuerzo}/${s.esfuerzo10}`).join(","), borrador: b.valor.sesion.esfuerzo10, cambiaBorrador: b.changed },
            { mes: true, cambiaMes: false, campos: "null/7.25,4/undefined", borrador: 3.5, cambiaBorrador: false }
          );
        },
      },
      {
        // El editor del historial (también el de una copia vieja) copia la sesión entera y manda solo lo cambiado: el nombre. El esfuerzo no va
        // en la operación, y sigue en la sesión del mes.
        nombre: "Corregir un entreno, también desde una copia vieja, no toca el esfuerzo",
        ejecutar: () => {
          const A = ses("A", "2026-11-19", { esfuerzo10: 7.25 });
          const B = ses("B", "2026-11-20", { esfuerzo: 4 });
          const docs = { [claveMes(NOV)]: { version: 1, mes: NOV, sesiones: [A, B] } };
          const op1 = corregir(A, { ...A, nombre: "Pecho" }, EMPIEZA + 10);
          const r1 = aplicar(docs, op1, EMPIEZA + 10, { directa: true });
          const r2 = aplicar(r1.docs, corregir(B, { ...B, nombre: "Espalda" }, EMPIEZA + 20), EMPIEZA + 20, { directa: true });
          return comparar(
            { manda: Object.keys(op1.args.cambios).sort().join(","), r: `${r1.resultado},${r2.resultado}`, queda: r2.docs[claveMes(NOV)].sesiones.map((s) => `${s.nombre}:${s.esfuerzo}:${s.esfuerzo10}:${esfuerzoDe(s)}`).join(" ") },
            { manda: "actualizado,nombre", r: "aplicada,aplicada", queda: "Pecho:null:7.25:7.25 Espalda:4:undefined:8" }
          );
        },
      },
      {
        // Un aparato lo termina con 7,25 y llega al mes. Otro, atrasado, con la misma sesión y las mismas series, la termina con la app vieja (4):
        // no la sustituye (D4: solo con más series hechas). Con una serie más, gana la suya entera, con su 4 → 8.
        nombre: "Dos aparatos, uno con la app vieja: queda la respuesta de la sesión que se queda, sin mezclar escalas",
        ejecutar: () => {
          const curso = enCurso();
          const puesto = aplicar({}, opPonerBorrador(null, curso, EMPIEZA), EMPIEZA);
          const nueva = terminarSesion(curso, EMPIEZA + 100, { esfuerzo10: 7.25 });
          const r1 = aplicar(puesto.docs, terminar(nueva), EMPIEZA + 100);
          const vieja = { ...terminarSesion(curso, EMPIEZA + 200), esfuerzo: 4 };
          const r2 = aplicar(r1.docs, terminar(vieja), EMPIEZA + 200);
          const [ej] = vieja.ejercicios;
          const conMas = { ...vieja, ejercicios: [{ ...ej, series: [...ej.series, { ...ej.series[0], id: "X_s2" }] }] };
          const r3 = aplicar(r1.docs, terminar(conMas), EMPIEZA + 200);
          const ver = (r) => r.docs[claveMes(NOV)].sesiones.map((s) => `${s.esfuerzo}/${s.esfuerzo10}=${esfuerzoDe(s)}`).join(" ");
          return comparar(
            { uno: ver(r1), dos: ver(r2), mas: ver(r3), enCurso: r1.docs[CLAVE_BORRADOR].sesion, indice: !!r1.docs[CLAVE_INDICE] },
            { uno: "null/7.25=7.25", dos: "null/7.25=7.25", mas: "4/undefined=8", enCurso: null, indice: true }
          );
        },
      },
    ],
  };
}

function grupoInformes() {
  return {
    grupo: "Esfuerzo del 1 al 10: los informes y la descarga",
    casos: [
      {
        // Semana del lunes 16-nov: lunes, uno de antes con 4 (→ 8); miércoles, uno nuevo con 7,25; viernes, uno sin contestar (no cuenta).
        // Media: (8 + 7,25) / 2 = 7,625. Semana del 23: el martes, dos el mismo día, 3 de antes (→ 6) y 9 → 7,5.
        nombre: "Una semana con entrenos de antes y de ahora se promedia en una sola escala",
        ejecutar: () => {
          const s = serieDe([
            ses("a", "2026-11-16", { esfuerzo: 4 }), ses("b", "2026-11-18", { esfuerzo10: 7.25 }), ses("c", "2026-11-20"),
            ses("d", "2026-11-24", { esfuerzo: 3 }), ses("e", "2026-11-24", { esfuerzo10: 9 }),
          ], "2026-11-25");
          const dia = (f) => s.dias.find((d) => d.fecha === f).esfuerzo;
          const sem = valores(s, "esfuerzo", "semana");
          return comparar(
            { d16: dia("2026-11-16"), d18: dia("2026-11-18"), d20: dia("2026-11-20"), d24: dia("2026-11-24"), sem1: sem[0].valor, n1: sem[0].n, sem2: sem[1].valor, unidad: variable("esfuerzo").unidad },
            { d16: 8, d18: 7.25, d20: null, d24: 7.5, sem1: 7.625, n1: 2, sem2: 7.5, unidad: "/10" }
          );
        },
      },
      {
        // 14 días con 4, 5, 4, 5… de 5 tras dormir 7 y 8 horas: la pista es r = 1 con los de antes, y la misma con 8, 10, 8, 10… en el campo
        // nuevo: doblar todos no cambia la relación. Por categoría (todos son días con entreno), la media es 9 en los dos.
        nombre: "Doblar los de antes no cambia las pistas: la relación no depende de la escala",
        ejecutar: () => {
          const dias = Array.from({ length: 14 }, (_, i) => `2026-11-${String(i + 2).padStart(2, "0")}`);
          const diario = { version: 1, dias: Object.fromEntries(dias.map((f, i) => [f, { sueno: { horas: 7 + (i % 2), calidad: 5 } }])) };
          const con = (campo, valor) => serieDe(dias.map((f, i) => ses(`s${i}`, f, { [campo]: valor(i) })), "2026-11-15", { diario });
          const antes = con("esfuerzo", (i) => 4 + (i % 2));
          const ahora = con("esfuerzo10", (i) => 8 + 2 * (i % 2));
          const ver = (s) => { const r = relacion(s, "sueno", "esfuerzo", "dia", Infinity); return `${r.r}|${r.n}|${r.pista.fuerza}|${porCategoria(s, "entreno", "esfuerzo")[1].media}`; };
          return comparar({ antes: ver(antes), ahora: ver(ahora) }, { antes: "1|14|clara|9", ahora: "1|14|clara|9" });
        },
      },
      {
        // Sin mínimo ni umbral propio de la escala: «¿Rindo más con más hidratos?» compara medias. 15 días con las comidas marcadas (100 y 200 g
        // alternos); del 2.º al 15.º, un entreno: tras 200 g, 4 de antes (8); tras 100 g, 6,5 nuevo. Mediana 150 → 8 con ≥ 150 g y 6,5 con menos.
        nombre: "El informe de hidratos y esfuerzo mezcla entrenos de antes y de ahora en la escala de 10",
        ejecutar: () => {
          const dias = Array.from({ length: 15 }, (_, i) => `2026-11-${String(i + 2).padStart(2, "0")}`);
          const hidr = (i) => (i % 2 ? 200 : 100);
          const comida = (g) => ({ Comida: { hecha: true, macros: { kcal: 1000, prot: 50, carb: g, fat: 20 } } });
          const data = { perfil: { repartoComidas: { Comida: 1 } }, comidasCompletadas: Object.fromEntries(dias.map((f, i) => [f, comida(hidr(i))])) };
          const sesiones = dias.slice(1).map((f, k) => ses(`s${k}`, f, hidr(k) === 200 ? { esfuerzo: 4 } : { esfuerzo10: 6.5 }));
          const r = INFORMES.find((x) => x.id === "ce-hidr").calc(serieDe(sesiones, "2026-11-16", { data }), { semanas: 4 });
          return comparar({ alto: r.cifras.alto, bajo: r.cifras.bajo, umbral: r.cifras.umbral, basta: r.suficiente }, { alto: 8, bajo: 6.5, umbral: 150, basta: true });
        },
      },
      {
        // La columna de siempre, tal cual (solo la tienen los de antes); la nueva, la última, todos del 1 al 10.
        nombre: "La descarga: la columna de siempre no cambia, y la nueva, al final, lleva todos en la misma escala",
        ejecutar: () => {
          const sesiones = [ses("a", "2026-11-16", { esfuerzo: 4 }), ses("b", "2026-11-17", { esfuerzo10: 7.25 }), ses("c", "2026-11-18"), ses("d", "2026-11-19", { esfuerzo: 4, esfuerzo10: 7 })];
          const filas = filasEntrenos(construirExportacion({ ahora: EMPIEZA, datos: {}, entreno: { meses: [{ version: 1, mes: NOV, sesiones }], cola: [] } }));
          const i = CABECERAS.entrenos.indexOf("esfuerzo");
          return comparar(
            { ultima: CABECERAS.entrenos[CABECERAS.entrenos.length - 1], sitio: i, ancho: filas.every((f) => f.length === CABECERAS.entrenos.length), esfuerzos: filas.map((f) => `${f[i]}/${f[f.length - 1]}`).join(" ") },
            { ultima: "esfuerzo_sobre_10", sitio: 8, ancho: true, esfuerzos: "4/8 null/7.25 null/null 4/7" }
          );
        },
      },
    ],
  };
}
