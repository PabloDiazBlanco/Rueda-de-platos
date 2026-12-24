// ---------- Entreno: lo planificado frente a lo hecho ----------
// Módulo de lógica pura (sin JSX, sin React). Diseño: local/auditoria-2026-11/19-cambios-de-forma.md, §4.
//
// El problema: al terminar un entreno solo se guardan las series hechas, y la rutina de la que salió se puede cambiar después. A los
// dos meses no se puede contestar «¿qué tocaba ese día y qué se hizo?»: una serie que se saltó no deja rastro. Por eso la sesión
// lleva desde que se empieza una copia de lo que tocaba, que ya no cambia:
//   plan: { nombre?, precargado, ejercicios: [{ inst, ejercicioId, descansoSeg, superserie, nota?,
//                                               series: [{ id, tipo, kg?, reps?, seg?, km?, propuesto? }] }] }
// - `nombre`, el de la rutina: el del entreno se puede cambiar, y la rutina, borrar. `nota`, la del ejercicio en la rutina («agarre
//   abierto»): la de la sesión sale de ella, pero ese día se puede escribir otra encima. Los dos, solo si los hay;
// - `series` es lo que decía la rutina (un número que no decía, no está);
// - `propuesto`, lo que la app dejó escrito al precargar, **solo si es distinto** de lo que decía la rutina. Vacío (`{}`) quiere decir
//   que no dejó nada escrito: pasa la primera vez que se hace una rutina, porque se precarga lo de la última vez y no la rutina. Sin
//   eso, no llevar `propuesto` diría «le puso 60 kg delante» de alguien que tuvo que teclearlos;
// - `precargado: false`: la precarga estaba apagada y no había nada escrito en ninguna;
// - `inst` y el `id` de cada serie son los de la sesión: con ellos se sabe qué se hizo de lo que tocaba aunque se reordene, se
//   sustituya un ejercicio solo hoy o se salte la 3.ª serie en vez de la 4.ª.
//
// `plan: null` es un entreno libre: no tocaba nada. **Sin el campo no se sabe** (es de antes de este cambio, importado o empezado en
// una copia vieja de la app), y no es lo mismo.

const NUMEROS = ["kg", "reps", "seg", "km"];
const hay = (v) => v !== null && v !== undefined;
const esTrabajo = (serie) => serie.tipo !== "calentamiento";

// Una serie como plantilla: su tipo y los números que tenga.
export function plantillaSerie(serie) {
  const p = { tipo: serie.tipo || "normal" };
  NUMEROS.forEach((c) => { if (hay(serie[c])) p[c] = serie[c]; });
  return p;
}

// ---------- Al empezar ----------

function propuestoEn(serie, prevista) {
  const { tipo, ...escrito } = plantillaSerie(serie);
  const igual = NUMEROS.every((c) => escrito[c] === prevista[c]);
  if (serie.lados !== true) return igual ? {} : { propuesto: escrito };
  // Una serie unilateral se precarga con sus dos lados, que la rutina no guarda: siempre es distinto.
  ["repsIzq", "repsDer"].forEach((c) => { if (hay(serie[c])) escrito[c] = serie[c]; });
  return { propuesto: { ...escrito, lados: true } };
}

// El plan de un entreno que empieza con una rutina. `ejercicios`: los de la sesión recién creada a partir de los suyos, en el mismo orden
// (con sus series ya precargadas, si se precarga).
export function planDeRutina(rutina, ejercicios, precargado) {
  const deRutina = rutina.ejercicios || [];
  return {
    ...(rutina.nombre ? { nombre: rutina.nombre } : {}),
    precargado,
    ejercicios: ejercicios.map((ej, i) => ({
      inst: ej.inst,
      ejercicioId: ej.ejercicioId,
      descansoSeg: ej.descansoSeg,
      superserie: ej.superserie,
      ...(deRutina[i].nota ? { nota: deRutina[i].nota } : {}),
      series: ej.series.map((serie, k) => {
        const prevista = plantillaSerie(((deRutina[i].series || [])[k]) || {});
        return { id: serie.id, ...prevista, ...(precargado ? propuestoEn(serie, prevista) : {}) };
      }),
    })),
  };
}

// ---------- Al mirarlo después ----------

// Si la sesión tenía algo previsto: true, false (entreno libre) o undefined (no se sabe).
export function tienePlan(sesion) {
  const plan = sesion ? sesion.plan : undefined;
  if (plan === null) return false;
  return plan && Array.isArray(plan.ejercicios) ? true : undefined;
}

// A cuál sustituyó ese día un ejercicio, o null. Quien sustituía y volvía al que había dejaba guardado que se sustituía a sí mismo
// (`sustituirHoy` ya no lo hace, pero esos entrenos siguen ahí): no es una sustitución.
export const sustituidoPor = (ej) => (ej.sustituyeA && ej.sustituyeA !== ej.ejercicioId ? ej.sustituyeA : null);

const listaDe = (x) => (Array.isArray(x) ? x : []);
const hechasDe = (ej) => listaDe(ej.series).filter((sr) => sr && sr.hecha);

// Con qué ejercicio hecho va cada uno del plan. Primero por `inst` (el mismo hueco, también si se sustituyó solo hoy). Los que
// sobran de los dos lados, por el ejercicio que son: uno que se quitó y se volvió a añadir tiene otro `inst`, y saldría dos veces,
// como añadido y como no hecho. Al final, por el que sustituían (se quitó, se volvió a añadir y se sustituyó).
function parejas(previstos, hechos) {
  const de = new Map();
  const libres = new Set(hechos);
  const buscar = (por, coincide) => previstos.forEach((p) => {
    if (de.has(p)) return;
    const hecho = [...libres].find((ej) => coincide(p, ej));
    if (!hecho) return;
    de.set(p, { hecho, por });
    libres.delete(hecho);
  });
  buscar("id", (p, ej) => ej.inst === p.inst);
  buscar("orden", (p, ej) => ej.ejercicioId === p.ejercicioId);
  buscar("orden", (p, ej) => ej.sustituyeA === p.ejercicioId);
  return de;
}

// Con qué serie hecha va cada una prevista: por su `id`; en un ejercicio vuelto a añadir, que las tiene todas nuevas, en orden (el
// calentamiento con el calentamiento y el resto con el resto, como al precargar).
function parejasDeSeries(previstas, hechas, por) {
  if (por === "id") return previstas.map((p) => ({ prevista: p, hecha: hechas.find((sr) => sr.id === p.id) || null }));
  const colas = { true: hechas.filter(esTrabajo), false: hechas.filter((sr) => !esTrabajo(sr)) };
  return previstas.map((p) => ({ prevista: p, hecha: colas[esTrabajo(p)].shift() || null }));
}

// Lo previsto de una sesión con lo que se hizo de cada cosa, en el orden del plan:
//   [{ previsto, hecho (el ejercicio, o null), por ("id", "orden" o null), series: [{ prevista, hecha (la serie, o null) }] }]
// `por: "orden"` avisa de que las series se han unido por orden, no porque conste. Null si no hay plan (libre o no se sabe).
export function emparejarPlan(sesion) {
  if (!tienePlan(sesion)) return null;
  const { plan } = sesion;
  const de = parejas(plan.ejercicios, listaDe(sesion.ejercicios).filter((ej) => hechasDe(ej).length));
  return plan.ejercicios.map((previsto) => {
    const { hecho = null, por = null } = de.get(previsto) || {};
    return { previsto, hecho, por, series: parejasDeSeries(listaDe(previsto.series), hecho ? hechasDe(hecho) : [], por || "id") };
  });
}

// Los ids de las series hechas que estaban en el plan; las demás se añadieron en marcha. Null si no hay plan.
export function seriesDelPlan(sesion) {
  const pares = emparejarPlan(sesion);
  return pares && new Set(pares.flatMap((p) => p.series).filter((s) => s.hecha).map((s) => s.hecha.id));
}

// Las cifras del detalle de un entreno: «14 de 16» y «+4 añadidas». Null si no hay plan.
//   { previstas, hechas, anadidas, porEjercicio: { <inst>: { previstas, hechas, anadidas } }, sinHacer: [{ inst, ejercicioId, previstas }] }
// - El calentamiento no cuenta, ni previsto ni hecho, como en la cifra de series de siempre. Por eso `hechas + anadidas` es siempre
//   esa cifra: una serie de calentamiento del plan que se hizo como normal cuenta como añadida (no era una de las 16), y una normal que
//   se hizo como calentamiento, como no hecha.
// - `porEjercicio`, los ejercicios que se hicieron; `sinHacer`, los del plan de los que no se hizo ninguna serie.
export function compararConPlan(sesion) {
  const pares = emparejarPlan(sesion);
  if (!pares) return null;
  const porEjercicio = {};
  listaDe(sesion.ejercicios).forEach((ej) => { porEjercicio[ej.inst] = { previstas: 0, hechas: 0, anadidas: hechasDe(ej).filter(esTrabajo).length }; });
  const sinHacer = [];
  pares.forEach(({ previsto, hecho, series }) => {
    const deTrabajo = series.filter((s) => esTrabajo(s.prevista));
    if (!hecho) {
      sinHacer.push({ inst: previsto.inst, ejercicioId: previsto.ejercicioId, previstas: deTrabajo.length });
      return;
    }
    const cuenta = porEjercicio[hecho.inst];
    cuenta.previstas = deTrabajo.length;
    cuenta.hechas = deTrabajo.filter((s) => s.hecha && esTrabajo(s.hecha)).length;
    cuenta.anadidas -= cuenta.hechas;
  });
  const sumar = (c, lista) => lista.reduce((n, x) => n + x[c], 0);
  const hechos = Object.values(porEjercicio);
  return {
    previstas: sumar("previstas", hechos) + sumar("previstas", sinHacer), hechas: sumar("hechas", hechos), anadidas: sumar("anadidas", hechos),
    porEjercicio, sinHacer,
  };
}
