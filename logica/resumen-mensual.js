// ---------- Resumen mensual (f3-11) ----------
// Módulo de lógica pura (sin JSX): a partir de las comidas marcadas como completadas y, en la
// versión premium, del seguimiento de peso y los objetivos del perfil, calcula el resumen de un
// mes concreto. No depende de ninguna otra parte de la app salvo el propio dato guardado.
//
// **Cada día se juzga con los objetivos y el reparto de comidas que había ese día** (logica/decisiones.js), no con los de ahora: un
// febrero clavado en definición salía mal mirado en abril, ya en volumen, y añadir la media mañana en abril dejaba febrero sin
// ningún día completo. Si de un día no se saben (de antes del historial), valen los de ahora, como siempre.
import { objetivosDelDia, comidasDelDia, etapaEnFecha, valorEnFecha, seSabeEnFecha } from "decisiones";
import { estaHecha, macrosDe } from "comida-real";

const dos = (n) => String(n).padStart(2, "0");
const diasDelMes = (mesISO) => new Date(Number(mesISO.slice(0, 4)), Number(mesISO.slice(5, 7)), 0).getDate();
const mesDe = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}`;

// Cuenta cuántas comidas se han marcado como completadas dentro de un mes concreto
// (comidasCompletadas viene como { "2026-09-15": { Comida: <registro>, Cena: <registro> }, ... }). Las marcadas con «No la hice»
// tienen registro pero no están completadas.
export function contarComidasCompletadas(comidasCompletadas, mesISO) {
  let total = 0;
  Object.keys(comidasCompletadas || {}).forEach((fecha) => {
    if (fecha.slice(0, 7) !== mesISO) return;
    total += Object.values(comidasCompletadas[fecha]).filter(estaHecha).length;
  });
  return total;
}

// Cuántas comidas "tocaban" ese mes: las del reparto de cada día, sumadas en los días transcurridos. Si el mes ya terminó, se
// cuenta contra el mes completo; si es el mes en curso, solo contra los días que ya han pasado —
// así el porcentaje tiene sentido a mitad de mes, no arranca en "0 de 120". `comidasDe(fecha)`: cuántas tocaban ese día.
export function comidasEsperadasEnMes(mesISO, comidasDe, hoy = new Date()) {
  const dias = mesDe(hoy) === mesISO ? hoy.getDate() : diasDelMes(mesISO);
  return Array.from({ length: dias }, (_, i) => comidasDe(`${mesISO}-${dos(i + 1)}`)).reduce((a, b) => a + b, 0);
}

// Los tipos de comida que tocaban un día, según el reparto de ese día. Vacía si no hay ninguno configurado (cuentan 4).
const tiposDeAhora = (data) => Object.keys((data.perfil && data.perfil.repartoComidas) || {});
export const tiposDelDia = (data, fecha) => comidasDelDia(data.decisiones, fecha, tiposDeAhora(data));

// Resumen básico (el que se ve en el plan gratis, y la base del premium). `comidasPorDia` es el de ahora y `otroReparto` dice si
// algún día del mes contó con otro número: entonces la pantalla no puede decir «basado en N comidas al día».
export function calcularResumenMensual(data, mesISO, hoy = new Date()) {
  // Antes era un número suelto (perfil.comidasPorDia) que el usuario ponía a mano; desde que el
  // reparto de comidas es real (Fase 4), se cuenta solo a partir de él, sin pedirlo aparte.
  const comidasPorDia = tiposDeAhora(data).length || 4;
  let otroReparto = false;
  const completadas = contarComidasCompletadas(data.comidasCompletadas, mesISO);
  const esperadas = comidasEsperadasEnMes(mesISO, (fecha) => {
    const n = tiposDelDia(data, fecha).length || 4;
    if (n !== comidasPorDia) otroReparto = true;
    return n;
  }, hoy);
  const porcentaje = esperadas > 0 ? Math.round((completadas / esperadas) * 100) : 0;
  return { mesISO, completadas, esperadas, porcentaje, comidasPorDia, otroReparto };
}

// La etapa y las kcal con las que acabó un mes que ya ha pasado: `{ etapa, kcal }`, o null si es el mes en curso o no se saben con
// seguridad (lo de `inicio` no se sabe desde cuándo es: la pantalla enseña entonces el objetivo de ahora, como siempre).
export function etapaAlAcabarElMes(decisiones, mesISO, hoy = new Date()) {
  if (mesISO >= mesDe(hoy)) return null;
  const fin = `${mesISO}-${dos(diasDelMes(mesISO))}`;
  if (!["objetivo", "objetivos"].every((dato) => seSabeEnFecha(decisiones, dato, fin))) return null;
  const etapa = etapaEnFecha(decisiones, fin);
  const objetivos = valorEnFecha(decisiones, "objetivos", fin);
  return objetivos && objetivos.kcal ? { etapa, kcal: objetivos.kcal } : null;
}

// La gráfica de las comidas de un mes: de cada día, qué parte de las que tocaban se hizo (`valor`, de 0 a 100). Los días que no han llegado, null:
// un hueco no es un 0. Solo cuentan los tipos que tocaban ese día; una comida de más no pasa del 100 %.
export function comidasPorDiaDelMes(data, mesISO, hoy = new Date()) {
  const hoyISO = `${mesDe(hoy)}-${dos(hoy.getDate())}`;
  return Array.from({ length: diasDelMes(mesISO) }, (_, i) => {
    const fecha = `${mesISO}-${dos(i + 1)}`;
    if (fecha > hoyISO) return { fecha, valor: null };
    const delDia = (data.comidasCompletadas || {})[fecha] || {};
    const tipos = tiposDelDia(data, fecha);
    const tocaban = tipos.length || 4;
    const hechas = (tipos.length ? tipos : Object.keys(delDia)).filter((tipo) => estaHecha(delDia[tipo])).length;
    return { fecha, valor: Math.round((Math.min(hechas, tocaban) / tocaban) * 100) };
  });
}

// Pesadas (historial de ciclos ya cerrados + el ciclo abierto actual) que caen dentro del mes
// indicado, con el cambio de peso de la primera a la última pesada de ese periodo. Devuelve null
// si no hay ninguna pesada registrada ese mes — el resumen premium debe saber mostrar que falta
// ese dato, no inventar un cambio de 0.
export function pesoEnMes(pesoTracking, mesISO) {
  const todas = [...((pesoTracking && pesoTracking.historial) || []), ...((pesoTracking && pesoTracking.entradas) || [])]
    .filter((e) => e.fecha.slice(0, 7) === mesISO)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (!todas.length) return null;
  const inicio = todas[0].peso;
  const fin = todas[todas.length - 1].peso;
  return { entradas: todas, inicio, fin, delta: Math.round((fin - inicio) * 10) / 10 };
}

// ---------- Cumplimiento de macros (B2, 25-oct-2026) ----------
// Primera versión del resumen de nutrición por macros: de los días del mes en que se marcaron **todas** las
// comidas del reparto, en cuántos se llegó al objetivo de proteína, de carbohidratos y de grasa. Usa las macros
// que guarda cada comida al marcarla desde B1+B3 (`registro.macros`: lo del menú con «Hecha», o lo comido de
// verdad con «Cambié algo»). Por qué así:
// - Un día con alguna comida sin marcar no se puede juzgar (¿no se comió o no se marcó?): no cuenta.
// - Las comidas marcadas antes de B1+B3 (y las migradas, `{ hecha: true }`) no guardan macros: esos días
//   tampoco cuentan, y se dice cuántos son, para que el porcentaje no engañe.
// - «No comí» sí se sabe (0 kcal): el día se juzga con el resto. Con «Comí otra cosa» no se sabe qué se comió, así que ese día va
//   con los que no tienen macros.
// - «Llegar» es alcanzar al menos el 90 % del objetivo del día (el mismo margen que el «dentro del objetivo»
//   del panel del menú, que marca en verde del 90 al 110 %). Pasarse cuenta como llegar: el resumen dice si
//   se llega, no si se clava. Decisión provisional, a revisar con el usuario.
// La verdura y la fruta quedan para más adelante (la verdura no tiene macros en el menú).
// `objetivos` y `comidasDelReparto` son los de ahora; con `decisiones`, cada día usa los suyos.
export const UMBRAL_LLEGAR = 0.9;

export function cumplimientoMacrosMes(comidasCompletadas, mesISO, objetivos, comidasDelReparto, decisiones = null) {
  const tiposAhora = comidasDelReparto && comidasDelReparto.length ? comidasDelReparto : ["Desayuno", "Comida", "Merienda", "Cena"];
  const r = { dias: 0, sinDetalle: 0, incompletos: 0, prot: { llega: 0, pct: null }, carb: { llega: 0, pct: null }, fat: { llega: 0, pct: null } };
  if (!objetivos) return r;
  Object.keys(comidasCompletadas || {}).sort().forEach((fecha) => {
    if (fecha.slice(0, 7) !== mesISO) return;
    const delDia = comidasCompletadas[fecha] || {};
    const tipos = comidasDelDia(decisiones, fecha, tiposAhora);
    const suyos = objetivosDelDia(decisiones, fecha, objetivos);
    if (!tipos.every((m) => delDia[m])) { if (Object.values(delDia).some(Boolean)) r.incompletos += 1; return; }
    const macros = tipos.map((m) => macrosDe(delDia[m]));
    if (!macros.every(Boolean)) { r.sinDetalle += 1; return; }
    const suma = macros.reduce((acc, m) => ({ prot: acc.prot + (m.prot || 0), carb: acc.carb + (m.carb || 0), fat: acc.fat + (m.fat || 0) }), { prot: 0, carb: 0, fat: 0 });
    r.dias += 1;
    ["prot", "carb", "fat"].forEach((k) => { if (suyos[k] && suma[k] >= UMBRAL_LLEGAR * suyos[k]) r[k].llega += 1; });
  });
  if (r.dias) ["prot", "carb", "fat"].forEach((k) => { r[k].pct = Math.round((r[k].llega / r.dias) * 100); });
  return r;
}
