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
// Un paso al azar: { s, que, espera }. Cada vez que se escribe, unos kilos que no ha usado nadie: así se sigue lo escrito por la persona aunque
// cambie de `id` (el `id` es de la serie prevista). `espera`: cómo quedarían las series si el paso no hiciera más que lo que se le pide.
function paso(s, dado, kgNuevo) {
  if (!series(s).length) return { s: anadir(s), que: "otro" };
  const k = dado(series(s).length);
  const { id } = series(s)[k];
  const cual = dado(8);
  if (cual < 2) return { s: anadir(s), que: "mirar", espera: series(s) };
  if (cual < 5) {
    const nuevo = TIPOS[dado(4)];
    return { s: tipo(s, k, nuevo), que: "mirar", espera: series(s).map((sr, i) => (i === k ? { ...sr, tipo: nuevo } : sr)) };
  }
  if (cual === 5) return { s: escribir(s, k, { kg: kgNuevo, reps: 1 + dado(9) }), que: "otro" };
  if (cual === 6) return { s: hacer(s, k), que: "otro" };
  return { s: dado(2) ? desmarcar(s, inst(s), id) : quitarSerie(s, inst(s), id), que: "otro" };
}

// Lo que no cumple un paso, dicho; o null. Lo de la persona (lo escrito y lo hecho) sigue igual, con su tipo y en su orden; y los drops y las
// series al fallo, que solo salen de elegirlos a mano, siguen ahí (puede haber alguno más: el que
// estaba apartado y vuelve, o el que se iba a gastar de calentamiento y se queda). Con `puesta`, esos kilos
// los ha copiado la app en una serie añadida: no son de la persona.
const ESCRITO = 1000;
const dePersona = (lista) => lista.filter((sr) => sr.hecha || (sr.kg >= ESCRITO && !sr.puesta)).map(escrita).join(" ");
const cuantos = (lista, cual) => lista.filter((sr) => sr.tipo === cual).length;
function fallaEn({ s, que, espera }) {
  const ahora = series(s);
  if (new Set(ahora.map((sr) => sr.id)).size !== ahora.length) return "dos series con el mismo id";
  if (que === "otro") return null;
  if (dePersona(espera) !== dePersona(ahora)) return `se ha tocado lo de la persona: ${dePersona(espera)} → ${dePersona(ahora)}`;
  const perdido = ["fallo", "drop"].find((x) => cuantos(ahora, x) < cuantos(espera, x));
  return perdido ? `se pierde una serie «${perdido}»: ${espera.map(escrita).join(" ")} → ${ver(s)}` : null;
}

function recorrido(semilla) {
  const dado = azar(semilla);
  let s = empezar();
  for (let i = 0; i < 25; i++) {
    const hecho = paso(s, dado, ESCRITO + i);
    const falla = fallaEn(hecho);
    if (falla) return `semilla ${semilla}, paso ${i}: ${falla}`;
    s = hecho.s;
  }
  return null;
}

const previstas = (s) => { const { previstas: p, hechas, anadidas } = compararConPlan(terminarSesion(hacerTodas(s), EMPIEZA + 3600000)); return `${hechas}/${p}+${anadidas}`; };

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
        nombre: "Al terminar, las tres series previstas constan hechas y ninguna añadida: también con el calentamiento ya escrito, la primera vez o sin precargar",
        ejecutar: () => comparar(
          {
            anadirAntes: previstas(calentar(anadir(empezar()))), anadirDespues: previstas(anadir(calentar(empezar()))),
            escrito: previstas(anadir(escribir(calentar(empezar()), 0, { kg: 20, reps: 15 }))),
            sinPrecargar: previstas(calentar(anadir(empezar({ ...AJUSTES, precargar: false })))),
            primeraVez: previstas(calentar(anadir(nuevaSesion({ rutina: RUTINA, ahora: EMPIEZA, ajustes: AJUSTES, anteriorDe: () => [] })))),
          },
          { anadirAntes: "3/3+0", anadirDespues: "3/3+0", escrito: "3/3+0", sinPrecargar: "3/3+0", primeraVez: "3/3+0" }
        ),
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
        // El drop preparado al final no es un hueco libre: la que se aparta es la primera, que vuelve al añadir otra serie.
        nombre: "Una serie añadida a la que se le ha elegido el tipo (drop, al fallo) no se gasta como calentamiento",
        ejecutar: () => {
          const conTipo = (cual) => calentar(tipo(anadir(empezar()), 3, cual));
          return comparar(
            { drop: ver(conTipo("drop")), fallo: ver(conTipo("fallo")), otraMas: ver(anadir(conTipo("drop"))) },
            { drop: "c-x- n41x8 n41x8 d41x8", fallo: "c-x- n41x8 n41x8 f41x8", otraMas: "c-x- n41x10 n41x8 n41x8 d41x8" }
          );
        },
      },
      {
        nombre: "Deshacerlo cuando la siguiente ya es de la persona: esa no se mueve, y la que vuelve se rellena como una añadida",
        ejecutar: () => {
          const s = calentar(anadir(empezar()));
          return comparar(
            { alFallo: ver(tipo(tipo(s, 1, "fallo"), 0, "normal")), escrita: ver(tipo(escribir(s, 1, { kg: 45 }), 0, "normal")), hecha: ver(tipo(hacer(s, 1), 0, "normal")) },
            { alFallo: "n41x8 f41x10 n41x8 n41x8", escrita: "n41x8 n45x10 n41x8 n41x8", hecha: "n41x8 n41x10* n41x8 n41x8" }
          );
        },
      },
      {
        // Un calentamiento con un solo dato, o puesto «por lados», ya es de la persona: la serie que vuelve no se lo lleva.
        nombre: "Con un solo dato escrito en el calentamiento, o «por lados», se queda en él al añadir la serie",
        ejecutar: () => {
          const con = (valores) => series(anadir(escribir(calentar(empezar()), 0, valores)));
          const dos = (lista, c) => `${lista[0].tipo} ${lista[0][c]} | ${lista[1].tipo} ${lista[1].kg}x${lista[1].reps} ${lista[1].lados || ""}`.trim();
          return comparar(
            { kg: dos(con({ kg: 20 }), "kg"), reps: dos(con({ reps: 15 }), "reps"), seg: dos(con({ seg: 60 }), "seg"), km: dos(con({ km: 1 }), "km"), rir: dos(con({ rir: 5 }), "rir"), lados: dos(con({ lados: true }), "lados") },
            { kg: "calentamiento 20 | normal 41x10", reps: "calentamiento 15 | normal 41x10", seg: "calentamiento 60 | normal 41x10", km: "calentamiento 1 | normal 41x10", rir: "calentamiento 5 | normal 41x10", lados: "calentamiento true | normal 41x10" }
          );
        },
      },
      {
        nombre: "Un calentamiento puesto «por lados», sin nada escrito, no se los deja a la serie que vuelve al deshacerlo",
        ejecutar: () => {
          const deshecho = (s) => { const d = tipo(escribir(s, 0, { lados: true }), 0, "normal"); return `${ver(d)}, por lados: ${series(d).filter((sr) => sr.lados).length}`; };
          return comparar({ sola: deshecho(calentar(empezar())), conAnadida: deshecho(calentar(anadir(empezar()))) }, { sola: "n41x10 n41x8 n41x8, por lados: 0", conAnadida: "n41x10 n41x8 n41x8 n41x8, por lados: 0" });
        },
      },
      {
        // La primera vez que se hace el ejercicio no hay nada que precargar: la serie que vuelve no se cuela delante de las que ya se han escrito.
        nombre: "Si empezaron vacías y ya hay otras escritas, la añadida va al final con sus números, y el plan las cuenta",
        ejecutar: () => {
          const vacias = calentar(empezar({ ...AJUSTES, precargar: false }));
          const escritas = anadir([1, 2].reduce((s, i) => escribir(s, i, { kg: 60, reps: 8 }), escribir(vacias, 0, { kg: 20, reps: 12 })));
          return comparar({ escritas: ver(escritas), plan: previstas(escritas), sinEscribir: ver(anadir(vacias)) }, { escritas: "c20x12 n60x8 n60x8 n60x8", plan: "3/3+0", sinEscribir: "c-x- n-x- n-x- n-x-" });
        },
      },
      {
        nombre: "Una serie por lados y una de cardio se apartan y vuelven con todo lo suyo",
        ejecutar: () => {
          const ida = (anterior) => {
            const s = nuevaSesion({ rutina: RUTINA, ahora: EMPIEZA, ajustes: AJUSTES, anteriorDe: () => [anterior] });
            const con = ({ kg, reps, seg, km, lados, repsIzq, repsDer }) => [kg, reps, seg, km, lados, repsIzq, repsDer].map((x) => x ?? "-").join(" ");
            return `${con(series(calentar(s))[0])} | ${con(series(anadir(calentar(s)))[1])}`;
          };
          return comparar(
            { lados: ida({ tipo: "normal", kg: 12, reps: 8, lados: true, repsIzq: 8, repsDer: 9 }), cardio: ida({ tipo: "normal", seg: 1200, km: 4 }) },
            { lados: "- - - - - - - | 12 8 - - true 8 9", cardio: "- - - - - - - | - - 1200 4 - - -" }
          );
        },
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
        nombre: "300 recorridos al azar: añadir y cambiar de tipo no tocan ni desordenan lo escrito por la persona, lo hecho o el tipo elegido a mano",
        ejecutar: () => comparar({ falla: Array.from({ length: 300 }, (_, i) => recorrido(i + 1)).find(Boolean) || "ninguno" }, { falla: "ninguno" }),
      },
    ],
  }];
}
