// Casos de poner un calentamiento delante en el entreno en curso (logica/entreno-sesion.js, «Series»): sale vacío, las demás series siguen
// con sus valores, y nada de lo que ha escrito la persona o ya ha marcado como hecho se mueve ni se vacía. Los importa validacion/tests.js.
// No forma parte de la app. Los valores esperados se han calculado a mano a partir de las reglas, antes de ejecutar los casos.
//
// Una rutina de press de banca con tres series normales; la última vez se hicieron 41×10, 41×8 y 41×8, que es lo que sale ya escrito.
// Las series se escriben «c» (calentamiento), «n» (normal) o «f» (al fallo), con sus kilos y repeticiones («-», vacío) y «*» si está hecha.
import {
  nuevaSesion, marcarHecha, desmarcar, editarSerie, anadirSerie, quitarSerie, cambiarTipoSerie, terminarSesion,
} from "entreno-sesion";
import { compararConPlan } from "entreno-plan";
import { comparar } from "./sincro-pruebas.js";

const PRESS = "ex_press_banca_barra";
const EMPIEZA = Date.UTC(2026, 11, 27, 12, 0);
const AJUSTES = { precargar: true, descansoSeg: 120, descansoCalentamientoSeg: 60 };
const RUTINA = { id: "rt_1", nombre: "Pecho", ejercicios: [{ ejercicioId: PRESS, descansoSeg: 120, series: [{ tipo: "normal" }, { tipo: "normal" }, { tipo: "normal" }] }] };
const ULTIMA_VEZ = [{ tipo: "normal", kg: 41, reps: 10 }, { tipo: "normal", kg: 41, reps: 8 }, { tipo: "normal", kg: 41, reps: 8 }];

const empezar = (ajustes = AJUSTES) => nuevaSesion({ rutina: RUTINA, ahora: EMPIEZA, ajustes, anteriorDe: () => ULTIMA_VEZ });
const series = (s) => s.ejercicios[0].series;
const inst = (s) => s.ejercicios[0].inst;
const LETRA = { calentamiento: "c", normal: "n", fallo: "f", drop: "d" };
const escrita = (sr) => `${LETRA[sr.tipo]}${sr.kg ?? "-"}x${sr.reps ?? "-"}${sr.hecha ? "*" : ""}`;
const ver = (s) => series(s).map(escrita).join(" ");

// Los pasos, sobre la serie que está en la posición `k`.
const anadir = (s) => anadirSerie(s, inst(s));
const tipo = (s, k, cual) => cambiarTipoSerie(s, inst(s), series(s)[k].id, cual);
const calentar = (s, k = 0) => tipo(s, k, "calentamiento");
const escribir = (s, k, valores) => editarSerie(s, inst(s), series(s)[k].id, valores);
const hacer = (s, k) => marcarHecha(s, inst(s), series(s)[k].id, EMPIEZA, AJUSTES);
const hacerTodas = (s) => series(s).reduce((r, _, k) => hacer(r, k), s);

// Números al azar, pero siempre los mismos (Park-Miller).
function azar(semilla) {
  let n = semilla;
  return (tope) => { n = (n * 48271) % 2147483647; return n % tope; };
}

const TIPOS = ["normal", "calentamiento", "fallo", "drop"];
// Un paso al azar: { s, suyas }. `suyas`, los ids de las series que ha escrito la persona.
function paso(s, suyas, dado) {
  if (!series(s).length) return { s: anadir(s), suyas };
  const k = dado(series(s).length);
  const { id } = series(s)[k];
  const cual = dado(8);
  if (cual < 2) return { s: anadir(s), suyas };
  if (cual < 5) return { s: tipo(s, k, TIPOS[dado(4)]), suyas };
  if (cual === 5) return { s: escribir(s, k, { kg: 100 + dado(50), reps: 1 + dado(9) }), suyas: new Set([...suyas, id]) };
  if (cual === 6) return { s: hacer(s, k), suyas };
  return { s: dado(2) ? desmarcar(s, inst(s), id) : quitarSerie(s, inst(s), id), suyas };
}

// Lo que no cumple un paso, dicho; o null. Escribir y quitar cambian lo suyo a propósito: se miran añadir y cambiar de tipo.
function fallaEn(antes, despues, suyas) {
  const ahora = new Map(series(despues).map((sr) => [sr.id, sr]));
  if (ahora.size !== series(despues).length) return "dos series con el mismo id";
  const intocables = series(antes).filter((sr) => sr.hecha || suyas.has(sr.id));
  const mal = intocables.find((sr) => !ahora.has(sr.id) || ahora.get(sr.id).kg !== sr.kg || ahora.get(sr.id).reps !== sr.reps || ahora.get(sr.id).hecha !== sr.hecha);
  if (mal) return `se ha tocado ${escrita(mal)}: ${ver(antes)} → ${ver(despues)}`;
  const orden = (s) => series(s).filter((sr) => intocables.some((x) => x.id === sr.id)).map((sr) => sr.id).join();
  return orden(antes) === orden(despues) ? null : `cambia el orden: ${ver(antes)} → ${ver(despues)}`;
}

function recorrido(semilla) {
  const dado = azar(semilla);
  let estado = { s: empezar(), suyas: new Set() };
  for (let i = 0; i < 25; i++) {
    const antes = estado.s;
    const cuantas = series(antes).length;
    estado = paso(antes, estado.suyas, dado);
    const cambio = series(estado.s).length - cuantas;
    const esEscribir = series(estado.s).some((sr) => estado.suyas.has(sr.id) && !series(antes).some((x) => x.id === sr.id && x.kg === sr.kg && x.reps === sr.reps));
    if (cambio < 0 || esEscribir) continue;
    const sinCambioDeHecha = series(antes).every((sr) => (series(estado.s).find((x) => x.id === sr.id) || sr).hecha === sr.hecha);
    const falla = sinCambioDeHecha ? fallaEn(antes, estado.s, estado.suyas) : null;
    if (falla) return `semilla ${semilla}, paso ${i}: ${falla}`;
  }
  return null;
}

export function gruposSeriesCalentamiento() {
  return [{
    grupo: "Entreno: poner un calentamiento delante",
    casos: [
      {
        nombre: "Añadir una serie y pasar la primera a calentamiento: sale vacío y las demás conservan lo suyo",
        ejecutar: () => comparar({ series: ver(calentar(anadir(empezar()))) }, { series: "c-x- n41x10 n41x8 n41x8" }),
      },
      {
        nombre: "En el otro orden (primero el calentamiento y luego la serie), lo mismo",
        ejecutar: () => {
          const solo = calentar(empezar());
          return comparar({ solo: ver(solo), con: ver(anadir(solo)) }, { solo: "c-x- n41x8 n41x8", con: "c-x- n41x10 n41x8 n41x8" });
        },
      },
      {
        // Las tres del plan son las tres de verdad, en los dos órdenes: el calentamiento es la que se añadió, y no cuenta.
        nombre: "Al terminar, las tres series previstas constan hechas y ninguna añadida",
        ejecutar: () => {
          const cuenta = (s) => { const { previstas, hechas, anadidas } = compararConPlan(terminarSesion(hacerTodas(s), EMPIEZA + 3600000)); return `${hechas}/${previstas}+${anadidas}`; };
          return comparar(
            { anadirAntes: cuenta(calentar(anadir(empezar()))), anadirDespues: cuenta(anadir(calentar(empezar()))) },
            { anadirAntes: "3/3+0", anadirDespues: "3/3+0" }
          );
        },
      },
      {
        nombre: "Deshacerlo (el calentamiento, otra vez a normal) devuelve lo que había",
        ejecutar: () => comparar(
          { conAnadida: ver(tipo(calentar(anadir(empezar())), 0, "normal")), sinAnadida: ver(tipo(calentar(empezar()), 0, "normal")), alFallo: ver(tipo(calentar(empezar()), 0, "fallo")) },
          { conAnadida: "n41x10 n41x8 n41x8 n41x8", sinAnadida: "n41x10 n41x8 n41x8", alFallo: "f41x10 n41x8 n41x8" }
        ),
      },
      {
        nombre: "Dos calentamientos delante: los dos vacíos, y las tres de siempre detrás",
        ejecutar: () => {
          const juntas = calentar(calentar(anadir(anadir(empezar()))), 1);
          const deUnaEnUna = calentar(anadir(calentar(anadir(empezar()))), 1);
          return comparar({ juntas: ver(juntas), deUnaEnUna: ver(deUnaEnUna) }, { juntas: "c-x- c-x- n41x10 n41x8 n41x8", deUnaEnUna: "c-x- c-x- n41x10 n41x8 n41x8" });
        },
      },
      {
        nombre: "Lo que ha escrito la persona no se vacía ni se mueve: solo cambia el tipo",
        ejecutar: () => comparar(
          { primera: ver(calentar(anadir(escribir(empezar(), 0, { kg: 20, reps: 12 })))), anadida: ver(calentar(escribir(anadir(empezar()), 3, { kg: 45, reps: 5 }))) },
          // En la segunda, la añadida es suya: se queda la última, y el calentamiento es la primera, vacía.
          { primera: "c20x12 n41x8 n41x8 n41x8", anadida: "c-x- n41x8 n41x8 n45x5" }
        ),
      },
      {
        nombre: "Una serie hecha no se vacía al pasarla a calentamiento, y las hechas de antes se quedan en su sitio",
        ejecutar: () => comparar(
          { hecha: ver(calentar(anadir(hacer(empezar(), 0)))), enMedio: ver(calentar(anadir(hacer(empezar(), 0)), 1)) },
          { hecha: "c41x10* n41x8 n41x8 n41x8", enMedio: "n41x10* c-x- n41x8 n41x8" }
        ),
      },
      {
        // Con la 41×8 ya hecha, la serie nueva va al final: delante quedaría por encima de lo que ya se ha hecho.
        nombre: "Con una serie de verdad hecha tras el calentamiento, la nueva va al final",
        ejecutar: () => comparar({ series: ver(anadir(hacer(calentar(empezar()), 1))) }, { series: "c-x- n41x8* n41x8 n41x8" }),
      },
      {
        nombre: "El calentamiento ya escrito o hecho se queda como está al añadir la serie que faltaba",
        ejecutar: () => comparar(
          { escrito: ver(anadir(escribir(calentar(empezar()), 0, { kg: 20, reps: 15 }))), hecho: ver(anadir(hacer(escribir(calentar(empezar()), 0, { kg: 20, reps: 15 }), 0))) },
          { escrito: "c20x15 n41x10 n41x8 n41x8", hecho: "c20x15* n41x10 n41x8 n41x8" }
        ),
      },
      {
        nombre: "Sin precargar no hay nada escrito: cuatro vacías, la primera de calentamiento",
        ejecutar: () => comparar({ series: ver(calentar(anadir(empezar({ ...AJUSTES, precargar: false })))) }, { series: "c-x- n-x- n-x- n-x-" }),
      },
      {
        nombre: "Un entreno empezado con la app de antes (sin marcas) no se vacía: solo cambia el tipo",
        ejecutar: () => {
          const s = empezar();
          const vieja = { ...s, ejercicios: [{ ...s.ejercicios[0], series: series(s).map(({ puesta: _, ...sr }) => sr) }] };
          return comparar({ series: ver(calentar(vieja)) }, { series: "c41x10 n41x8 n41x8" });
        },
      },
      {
        nombre: "Al terminar no queda ninguna marca en lo guardado",
        ejecutar: () => {
          const fin = terminarSesion(hacerTodas(calentar(anadir(calentar(empezar())), 1)), EMPIEZA + 3600000);
          const campos = [...new Set(fin.ejercicios[0].series.flatMap(Object.keys))].sort().join(" ");
          return comparar({ campos }, { campos: "hecha id kg km reps rir seg tipo" });
        },
      },
      {
        nombre: "300 recorridos al azar: añadir y cambiar de tipo no tocan ni desordenan lo escrito por la persona o lo hecho",
        ejecutar: () => comparar({ falla: Array.from({ length: 300 }, (_, i) => recorrido(i + 1)).find(Boolean) || "ninguno" }, { falla: "ninguno" }),
      },
    ],
  }];
}
