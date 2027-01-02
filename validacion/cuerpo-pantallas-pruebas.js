// Casos de lo que enseñan las pantallas de Sueño, Pasos y Peso y el aro del calendario: lo que se suele andar, los tonos de los 30 días, «Tus pesadas» y los días
// que faltan. Los importa validacion/tests.js. No forma parte de la app. Los valores esperados se han calculado a mano antes de ejecutar los casos.
import { comoSiempre, loQueSuelesAndar, tramoDeSueno } from "cuerpo-diario";
import { circulosDePesadas, comoVaElCiclo } from "peso";
import { diasHastaLaPrevista } from "periodo";
import { caso } from "./navegacion-pruebas.js";

const lista = (x) => x.join(" ");

// ---------- Pasos y Sueño ----------
const HOY = "2027-01-10";
const conPasos = (...pasos) => pasos.map((p, i) => ({ fecha: `2027-01-0${i + 1}`, pasos: p }));
const casosDeDias = [
  // 5000 + 7000 + 6000 + 8000 + 7049 = 33.049; entre 5, 6609,8.
  caso("Lo que sueles andar: la media de los días de antes, a centenas; ni el de hoy ni los vacíos cuentan", () => ({
    media: loQueSuelesAndar(conPasos(5000, 7000, 6000, 8000, 7049), HOY),
    conHoy: loQueSuelesAndar([...conPasos(5000, 7000, 6000, 8000, 7049), { fecha: HOY, pasos: 20000 }], HOY),
    conVacios: loQueSuelesAndar([...conPasos(5000, null, 7000, 6000, 8000, 7049), { fecha: "2027-01-08" }], HOY),
  }), { media: 6600, conHoy: 6600, conVacios: 6600 }),
  caso("Con menos de cinco días no se sabe, y un día de 0 pasos sí es un día", () => ({
    cuatro: loQueSuelesAndar(conPasos(5000, 7000, 6000, 8000), HOY), cuatroYHoy: loQueSuelesAndar([...conPasos(5000, 7000, 6000, 8000), { fecha: HOY, pasos: 6000 }], HOY),
    conUnCero: loQueSuelesAndar(conPasos(5000, 7000, 6000, 8000, 0), HOY), nada: loQueSuelesAndar([], HOY),
  }), { cuatro: null, cuatroYHoy: null, conUnCero: 5200, nada: null }),
  // Un 20 % arriba o abajo de 5000: de 4000 a 6000.
  caso("Menos, lo de siempre o más: hasta un 20 % de diferencia es lo de siempre", () => lista([0, 3999, 4000, 5000, 6000, 6001].map((n) => comoSiempre(n, 5000))), "0 0 1 1 1 2"),
  caso("Sin saber lo de siempre, ningún día es ni más ni menos", () => lista([0, 30000].map((n) => comoSiempre(n, null))), "1 1"),
  caso("El tono de una noche cambia a las 6 y a las 7 horas", () => lista([0, 5.75, 6, 6.75, 7, 14].map(tramoDeSueno)), "0 0 1 1 2 2"),
];

// ---------- Peso ----------
const pesada = (fecha, atipico = false) => ({ id: fecha, fecha, peso: 80, atipico, motivo: "" });
const CINCO = ["2026-12-21", "2026-12-23", "2026-12-25", "2026-12-28", "2026-12-30"].map((f) => pesada(f, f === "2026-12-25"));
const TRES_SEMANAS = { vecesSemana: 3, duracionSemanas: 3, cicloInicio: "2026-12-21", entradas: CINCO, pausas: [] };
const el = (fecha) => new Date(fecha + "T12:00:00");
const resumen = (cambios, fecha) => { const c = comoVaElCiclo({ ...TRES_SEMANAS, ...cambios }, el(fecha)); return `${c.empezado ? "empezado" : "sin empezar"}, quedan ${c.quedan}, ${c.listo ? "listo" : "aún no"}${c.pausa ? ", en pausa" : ""}`; };
const estados = (entradas, esperadas, hoy) => lista(circulosDePesadas(entradas, esperadas, hoy).map((c) => c.estado + (c.esHoy && c.estado !== "hoy" ? "*" : "")));
const casosDePeso = [
  // Del 21 de diciembre al 1 de enero van 11 días de 21. La pausa cerrada suma 3; la abierta el 30, 2 hasta ese día.
  caso("Los días que quedan, y los de pausa no cuentan", () => ({
    normal: resumen({}, "2027-01-01"), pausaCerrada: resumen({ pausas: [{ inicio: "2026-12-24", fin: "2026-12-27", motivo: "" }] }, "2027-01-01"),
    enPausa: resumen({ pausas: [{ inicio: "2026-12-30", fin: null, motivo: "Viaje" }] }, "2027-01-01"), sinEmpezar: resumen({ cicloInicio: null, entradas: [] }, "2027-01-01"),
  }), { normal: "empezado, quedan 10, aún no", pausaCerrada: "empezado, quedan 13, aún no", enPausa: "empezado, quedan 12, aún no, en pausa", sinEmpezar: "sin empezar, quedan 21, aún no" }),
  caso("Se ve a las tres semanas justas, y con una sola pesada hay que esperar a otra", () => ({
    laVispera: resumen({}, "2027-01-10"), elDia: resumen({}, "2027-01-11"), despues: resumen({}, "2027-02-01"), unaSola: resumen({ entradas: CINCO.slice(0, 1) }, "2027-02-01"),
  }), { laVispera: "empezado, quedan 1, aún no", elDia: "empezado, quedan 0, listo", despues: "empezado, quedan 0, listo", unaSola: "empezado, quedan 0, aún no" }),
  caso("Se esperan las veces por semana por las semanas", () => lista([[2, 2], [3, 3], [3, 4]].map(([vecesSemana, duracionSemanas]) => comoVaElCiclo({ ...TRES_SEMANAS, vecesSemana, duracionSemanas }, el("2027-01-01")).esperadas)), "4 9 12"),
  caso("Los círculos: las hechas, la de hoy y las que faltan", () => ({
    sinHoy: estados(CINCO, 9, "2027-01-01"), conHoy: estados(CINCO, 6, "2026-12-30"), primera: estados([], 4, "2027-01-01"),
  }), { sinHoy: "hecha hecha rara hecha hecha hoy falta falta falta", conHoy: "hecha hecha rara hecha hecha* falta", primera: "hoy falta falta falta" }),
  caso("Quien se pesa más de la cuenta tiene un círculo por cada pesada, y el de hoy", () => ({ sinHoy: estados(CINCO, 4, "2027-01-01"), conHoy: estados(CINCO, 4, "2026-12-30") }), { sinHoy: "hecha hecha rara hecha hecha hoy", conHoy: "hecha hecha rara hecha hecha*" }),
];

// ---------- El calendario ----------
const casosDelAro = [
  caso("Los días que faltan: también de un año a otro, 0 el mismo día y ninguno si ya pasó", () =>
    [["2027-01-26", "2027-01-01"], ["2027-01-01", "2026-12-31"], ["2027-01-26", "2027-01-26"], ["2027-01-26", "2027-01-27"]].map(([fecha, hoy]) => diasHastaLaPrevista({ fecha, ciclo: 29 }, hoy)), [25, 1, 0, null]),
  caso("Sin previsión, ninguno", () => diasHastaLaPrevista(null, "2027-01-01"), null),
];

export const gruposPantallasDeCuerpo = () => [
  { grupo: "Cuerpo: lo que sueles andar y los tonos de los 30 días", casos: casosDeDias },
  { grupo: "Cuerpo: «Tus pesadas» y los días que quedan", casos: casosDePeso },
  { grupo: "Cuerpo: los días que faltan en el calendario", casos: casosDelAro },
];
