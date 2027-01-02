// ---------- Seguimiento de peso ----------
// Módulo de lógica pura (sin JSX): ciclos de pesadas, detección de cambios atípicos,
// regresión lineal sobre la tendencia y evaluación contra las bandas de referencia.
// Depende solo de i18n.js (otro módulo de lógica pura) para traducir el mensaje de evaluarTendencia
// y los meses de formatFechaCorta — nunca de app.jsx ni de nada con JSX/React.
import { t } from "i18n";

// Días de la semana sugeridos para pesarse, repartidos para no quedar pegados (evita pesarse varias
// veces seguidas justo después del fin de semana). 0=domingo...6=sábado, como Date.getDay().
export const DIAS_SEMANA_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const DIAS_SUGERIDOS_PESO = { 2: [1, 4], 3: [1, 3, 5] };
export const PESO_FRECUENCIAS = [2, 3];
export const PESO_DURACIONES = [2, 3, 4];

// Si una pesada nueva se aleja más de esto (en %) de la última pesada normal, se pregunta el motivo
// antes de guardarla, para no contaminar la tendencia del ciclo con un pico puntual sin explicación.
const UMBRAL_CAMBIO_RADICAL_PCT = 1.5;

export const MOTIVOS_CAMBIO_PESO = [
  "Enfermedad", "Viaje", "Regla / retención de líquidos", "Comida muy copiosa o salada", "Otro",
];

// Bandas de referencia (Helms et al. 2014 para déficit; literatura de "bulking" citada en Iraki et al.
// 2019 para superávit): por debajo del mínimo, el ritmo no tiene estímulo suficiente; por encima del
// máximo, es un ritmo agresivo con riesgo de perder músculo (déficit) o ganar sobre todo grasa (superávit).
const BANDAS_TENDENCIA_DEFICIT = { ineficaz: 0.25, aviso: 1.0, accion: 1.5 }; // %/semana
const BANDAS_TENDENCIA_SUPERAVIT = { ineficaz: 0.5, aviso: 1.5, accion: 2.0 }; // %/mes

export function defaultPesoTracking() {
  return {
    vecesSemana: 3,
    duracionSemanas: 3,
    cicloInicio: null,
    entradas: [],
    // Registro permanente de todas las pesadas de ciclos ya cerrados — nunca se borra. Se alimenta
    // solo al cerrar un ciclo, así lo que está abierto ahora mismo sigue oculto hasta su revisión.
    historial: [],
    recordatorioDescartadoFecha: null,
    historialCiclos: [],
    // Pausas del ciclo activo (viajes, enfermedad...): { inicio, fin, motivo }. Mientras una pausa
    // está abierta (fin === null), esos días no cuentan para el cierre del ciclo ni disparan el
    // recordatorio de pesaje — al reanudar, el ciclo sigue exactamente donde se dejó.
    pausas: [],
  };
}

// Rangos para ver la progresión a largo plazo sobre el historial permanente.
export const RANGOS_PROGRESION = [
  { key: "3m", label: "3 meses", dias: 90 },
  { key: "1a", label: "1 año", dias: 365 },
  { key: "todo", label: "Histórico completo", dias: Infinity },
];

export function fechaISO(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// Las abreviaturas de catalán, gallego y euskera son las de ui/entreno/comun.jsx (hasta octubre de 2026 aquí
// solo había español e inglés, y en esos tres idiomas la gráfica de peso salía con meses españoles). En
// euskera el mes va delante del día («urr. 28»), como en el resto de la app.
const MESES_CORTOS = {
  es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ca: ["gen.", "febr.", "març", "abr.", "maig", "juny", "jul.", "ag.", "set.", "oct.", "nov.", "des."],
  gl: ["xan.", "feb.", "mar.", "abr.", "mai.", "xuñ.", "xul.", "ago.", "set.", "out.", "nov.", "dec."],
  eu: ["urt.", "ots.", "mar.", "api.", "mai.", "eka.", "uzt.", "abu.", "ira.", "urr.", "aza.", "abe."],
};
export function formatFechaCorta(fechaStr, idioma = "es") {
  const [, m, d] = fechaStr.split("-").map(Number);
  const meses = MESES_CORTOS[idioma] || MESES_CORTOS.es;
  return idioma === "eu" ? `${meses[m - 1]} ${d}` : `${d} ${meses[m - 1]}`;
}

export function esDiaSugeridoPeso(vecesSemana, fecha = new Date()) {
  const dias = DIAS_SUGERIDOS_PESO[vecesSemana] || DIAS_SUGERIDOS_PESO[3];
  return dias.includes(fecha.getDay());
}

// Cómo va lo que se está pesando ahora: si ya ha empezado, los días que quedan para verlo, si toca verlo ya y la pausa abierta. `ahora`: un Date.
// Los días en pausa no cuentan: se suman al plazo, como si no hubieran pasado. Sin dos pesadas no hay nada que ver, aunque haya pasado el plazo.
const diasEntre = (desde, hasta) => Math.round((new Date(hasta + "T00:00:00") - new Date(desde + "T00:00:00")) / 86400000);
export function comoVaElCiclo(pesoTracking, ahora) {
  const hoy = fechaISO(ahora), pausas = pesoTracking.pausas || [], cuantas = (pesoTracking.entradas || []).length;
  const diasPausados = pausas.reduce((suma, p) => suma + diasEntre(p.inicio, p.fin || hoy), 0);
  const inicio = pesoTracking.cicloInicio ? new Date(pesoTracking.cicloInicio + "T00:00:00") : null;
  const pasados = inicio ? Math.floor((ahora - inicio) / 86400000) : 0;
  const plazo = pesoTracking.duracionSemanas * 7 + diasPausados;
  return {
    empezado: !!inicio,
    quedan: Math.max(0, plazo - pasados),
    listo: !!inicio && pasados >= plazo && cuantas >= 2,
    pausa: pausas.find((p) => p.fin === null) || null,
    esperadas: pesoTracking.duracionSemanas * pesoTracking.vecesSemana,
  };
}

// Los círculos de «Tus pesadas», uno por pesada esperada: `{ estado, entrada, esHoy }`, con `estado` "hecha", "rara" (la que no cuenta), "hoy" (la que toca
// ahora, sin apuntar) o "falta". Quien se pesa más de la cuenta tiene más círculos: ninguna pesada se queda sin el suyo.
export function circulosDePesadas(entradas, esperadas, hoy) {
  const hechas = entradas.map((entrada) => ({ estado: entrada.atipico ? "rara" : "hecha", entrada, esHoy: entrada.fecha === hoy }));
  const circulos = hechas.some((c) => c.esHoy) ? hechas : [...hechas, { estado: "hoy", entrada: null, esHoy: true }];
  while (circulos.length < esperadas) circulos.push({ estado: "falta", entrada: null, esHoy: false });
  return circulos;
}

// Compara contra la última pesada "normal" (no atípica) que no sea de hoy — así, si ya te habías
// pesado hoy y corriges el número, no se compara consigo misma.
export function esCambioRadical(pesoNuevo, entradas, hoyISO) {
  const previas = entradas.filter((e) => !e.atipico && e.fecha !== hoyISO);
  if (!previas.length) return false;
  const referencia = previas[previas.length - 1].peso;
  if (!referencia) return false;
  return (Math.abs(pesoNuevo - referencia) / referencia) * 100 >= UMBRAL_CAMBIO_RADICAL_PCT;
}

// Regresión lineal simple (mínimos cuadrados). x = días desde el inicio del ciclo, y = peso.
export function regresionLinealSimple(puntos) {
  const n = puntos.length;
  const sumX = puntos.reduce((s, p) => s + p.x, 0);
  const sumY = puntos.reduce((s, p) => s + p.y, 0);
  const sumXY = puntos.reduce((s, p) => s + p.x * p.y, 0);
  const sumXX = puntos.reduce((s, p) => s + p.x * p.x, 0);
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { pendiente: 0, intercepto: sumY / n };
  const pendiente = (n * sumXY - sumX * sumY) / denom;
  const intercepto = (sumY - pendiente * sumX) / n;
  return { pendiente, intercepto };
}

// Calcula la tendencia real del ciclo a partir de las pesadas no atípicas, con al menos 2 puntos.
// El día 0 es la fecha de la primera pesada del ciclo (aunque esa fuera atípica), para que el eje
// de tiempo del gráfico y de la regresión sea siempre el mismo.
export function calcularTendenciaPeso(entradas) {
  if (!entradas.length) return null;
  const inicio = new Date(entradas[0].fecha + "T00:00:00");
  const puntos = entradas
    .filter((e) => !e.atipico)
    .map((e) => ({
      x: Math.round((new Date(e.fecha + "T00:00:00") - inicio) / 86400000),
      y: e.peso,
    }));
  if (puntos.length < 2) return null;
  const { pendiente, intercepto } = regresionLinealSimple(puntos);
  const pesoMedio = puntos.reduce((s, p) => s + p.y, 0) / puntos.length;
  const pctSemana = pesoMedio ? ((pendiente * 7) / pesoMedio) * 100 : 0;
  return { pctSemana, pendiente, intercepto, pesoMedio, n: puntos.length };
}

// Traduce la tendencia real a un nivel (según las bandas de arriba) y a una sugerencia de ajuste en
// kcal, en pasos de 100-200 kcal (protocolo de Helms et al. 2014). Solo aplica a volumen/definición:
// en mantenimiento no hay una dirección "esperada" contra la que comparar.
export function evaluarTendencia(pctSemana, objetivo, idioma = "es") {
  if (objetivo !== "definicion" && objetivo !== "volumen") return null;
  const magnitudSemana = Math.abs(pctSemana);
  const magnitudMes = magnitudSemana * (30 / 7);

  if (objetivo === "definicion") {
    const b = BANDAS_TENDENCIA_DEFICIT;
    if (pctSemana > 0) {
      return { nivel: "direccion-contraria", sugerenciaKcal: -200,
        mensaje: t(idioma, "evaluacion.definicion.direccionContraria") };
    }
    if (magnitudSemana < b.ineficaz) {
      return { nivel: "ineficaz", sugerenciaKcal: -100,
        mensaje: t(idioma, "evaluacion.definicion.ineficaz", { magnitud: magnitudSemana.toFixed(2), umbral: b.ineficaz }) };
    }
    if (magnitudSemana > b.accion) {
      return { nivel: "accion", sugerenciaKcal: 200,
        mensaje: t(idioma, "evaluacion.definicion.accion", { magnitud: magnitudSemana.toFixed(2), umbral: b.accion }) };
    }
    if (magnitudSemana > b.aviso) {
      return { nivel: "aviso", sugerenciaKcal: 100,
        mensaje: t(idioma, "evaluacion.definicion.aviso", { magnitud: magnitudSemana.toFixed(2), umbralAviso: b.aviso, umbralAccion: b.accion }) };
    }
    return { nivel: "optimo", sugerenciaKcal: 0,
      mensaje: t(idioma, "evaluacion.definicion.optimo", { magnitud: magnitudSemana.toFixed(2), umbralIneficaz: b.ineficaz, umbralAccion: b.accion }) };
  }

  const b = BANDAS_TENDENCIA_SUPERAVIT;
  if (pctSemana < 0) {
    return { nivel: "direccion-contraria", sugerenciaKcal: 200,
      mensaje: t(idioma, "evaluacion.volumen.direccionContraria") };
  }
  if (magnitudMes < b.ineficaz) {
    return { nivel: "ineficaz", sugerenciaKcal: 100,
      mensaje: t(idioma, "evaluacion.volumen.ineficaz", { magnitud: magnitudMes.toFixed(2), umbral: b.ineficaz }) };
  }
  if (magnitudMes > b.accion) {
    return { nivel: "accion", sugerenciaKcal: -200,
      mensaje: t(idioma, "evaluacion.volumen.accion", { magnitud: magnitudMes.toFixed(2), umbral: b.accion }) };
  }
  if (magnitudMes > b.aviso) {
    return { nivel: "aviso", sugerenciaKcal: -100,
      mensaje: t(idioma, "evaluacion.volumen.aviso", { magnitud: magnitudMes.toFixed(2), umbralAviso: b.aviso, umbralAccion: b.accion }) };
  }
  return { nivel: "optimo", sugerenciaKcal: 0,
    mensaje: t(idioma, "evaluacion.volumen.optimo", { magnitud: magnitudMes.toFixed(2), umbralIneficaz: b.ineficaz, umbralAccion: b.accion }) };
}
