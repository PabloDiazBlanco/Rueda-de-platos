// ---------- Historial de decisiones: qué valía cada dato del perfil, y desde cuándo ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/19-cambios-de-forma.md, §2.
//
// El problema: el perfil guarda solo lo de ahora. Al pasar de volumen a definición, la app olvidaba que hubo un volumen, con qué
// calorías y hasta cuándo, y eso no se puede recuperar después. Sin ello no se puede contestar «¿cómo me fue en la última
// definición?», y el resumen de febrero, mirado en abril, juzgaba febrero con los objetivos de abril.
//
// Lo que se guarda, en el campo `decisiones` de data-v1: por cada dato, su valor desde cada día.
//   decisiones: { objetivo: { inicio: "volumen", "2027-01-03": "definicion" }, peso: { "2026-12-01": 80 }, … }
// - una entrada por dato y día: si se cambia de idea tres veces el mismo día, queda la última;
// - `inicio`: «valía esto antes del primer cambio apuntado; no se sabe desde cuándo». Va siempre el primero;
// - antes de la primera fecha, si no hay `inicio`, **no se sabe** (nunca «lo mismo que después»);
// - un dato sin valor se guarda como `null`, que no es lo mismo que no saberlo;
// - los tramos («del 3 de marzo al 9 de junio, definición») se calculan (`tramosDe`) y no se guardan, para que no se contradigan.
//
// De dónde sale cada fecha. Desde R4 cada campo del perfil lleva su sello con la hora del último cambio
// (logica/sincro-sellos.js), y el cambio siguiente lo sustituye. Por eso todo esto mira el documento de **antes** de cambiar nada:
// 1. la foto inicial: la primera operación apunta todos los datos con la fecha de su sello; si no tiene, la del sello `perfil`
//    (el alta); si tampoco, con `inicio`;
// 2. lo que cambió una copia vieja de la app, que no sabe de este historial: si el último valor apuntado no es el que hay, se
//    apunta con la fecha de su sello;
// 3. el cambio propio, con la `fecha` de la operación (el día de quien lo hace).
//
// **La fecha nunca retrocede**: se usa la mayor entre esa y la última apuntada de ese dato. Así el último valor del historial es
// siempre el del perfil, también al volar hacia el oeste o cuando llega tarde un cambio hecho sin conexión.
// **Y nunca pasa de mañana** (el mismo tope de 24 h de los sellos): si no, un cambio hecho con el reloj en 2030 dejaría todos los
// siguientes apuntados en ese día. «Mañana» y no «hoy» porque el día de la operación es el local, y al este ya puede ser el
// siguiente al UTC. Una entrada guardada con una fecha posterior se pasa a la de la operación.
//
// Quién escribe: `conPerfil` y la operación `ponerDecisionesAlDia` (logica/datos-operaciones.js), dentro de su transacción.
// Límites conocidos, en documentacion/diccionario-datos.md: la fecha de un sello es el día UTC (puede bailar uno) y, de dos cambios
// seguidos hechos desde copias viejas, solo queda el último.
import { iguales, selloDe, selloEfectivo, TOPE_FUTURO_MS } from "sincro-sellos";

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const objetoO = (x) => (esObjeto(x) ? x : {});
const esFecha = (f) => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f);
const mayor = (a, b) => (!a || (b && b > a) ? b : a);
const menor = (a, b) => (a < b ? a : b);

// El día UTC de un instante.
export const diaUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

// Los datos del perfil que se siguen: los que explican una medida (por qué comía eso, por qué pesaba eso). El nombre, el sexo, el
// año de nacimiento, el idioma, el dibujo y los avisos no explican ninguna, y no se siguen.
export const CAMPOS_SEGUIDOS = Object.freeze([
  "objetivo", "calibracionKcal", "palBase", "entrenamientos", "diasEntreno", "horaEntreno", "entrenoComida", "presetComidas",
  "repartoComidas", "peso", "altura",
]);
// Los objetivos ya calculados también: si un día cambian las fórmulas, queda el número que la app dio entonces.
const OBJETIVOS = "objetivos";
const NUMEROS_OBJETIVOS = ["kcal", "prot", "fat", "carb"];
const ZONA = "zona";
export const RUTA_ZONA = "decisiones.zona";

// ---------- Las entradas de un dato ----------

const fechasDe = (d) => (esObjeto(d) ? Object.keys(d).filter(esFecha).sort() : []);
const tieneInicio = (d) => esObjeto(d) && Object.prototype.hasOwnProperty.call(d, "inicio");
const vacio = (d) => !fechasDe(d).length && !tieneInicio(d);
const ultimaFecha = (d) => fechasDe(d).pop() || null;
const ultimoValor = (d) => {
  const f = ultimaFecha(d);
  if (f) return d[f];
  return tieneInicio(d) ? d.inicio : undefined;
};

// Las entradas de un reloj adelantado (posteriores a `tope`) pasan a `fecha`, con el último de sus valores.
function sinFuturo(d, fecha, tope) {
  const futuras = fechasDe(d).filter((f) => f > tope);
  if (!futuras.length) return d;
  const resto = { ...d };
  for (const f of futuras) delete resto[f];
  return { ...resto, [mayor(fecha, ultimaFecha(resto))]: d[futuras.pop()] };
}
// Apunta `valor` desde `fecha`, si no es ya el último.
const poner = (d, valor, fecha) => (!vacio(d) && iguales(ultimoValor(d), valor) ? d : { ...d, [mayor(fecha, ultimaFecha(d))]: valor });
// Pone al día lo que hay antes de la operación: la foto inicial (casos 1 y 2 de la cabecera). `sello`: el día de su sello, o null.
// Un cambio de una copia vieja sin sello no debería pasar; si pasa, vale el día en que se ve, para no perder el valor anterior.
function alDia(d, valor, sello, fecha) {
  if (vacio(d)) return sello ? { ...d, [sello]: valor } : { ...d, inicio: valor };
  return poner(d, valor, sello || ultimaFecha(d) || fecha);
}

// ---------- Todos los datos de una vez ----------

const valorDe = (doc, campo) => {
  if (campo !== OBJETIVOS) return doc.perfil[campo] ?? null;
  if (!esObjeto(doc.objetivos)) return null;
  return Object.fromEntries(NUMEROS_OBJETIVOS.map((n) => [n, doc.objetivos[n] ?? null]));
};
// La hora del sello de un dato del perfil (0 si no hay). La de los objetivos, la más reciente de todo el perfil: se recalculan con
// cada cambio.
function horaDelSello(doc, campo, ahora) {
  const hora = (ruta) => selloEfectivo(selloDe(doc, ruta), ahora)[0];
  if (campo !== OBJETIVOS) return hora(`perfil.${campo}`) || hora("perfil");
  const rutas = Object.keys(esObjeto(doc._sellos) ? doc._sellos : {}).filter((r) => r === "perfil" || r.startsWith("perfil."));
  return Math.max(0, ...rutas.map(hora));
}

// Las entradas de un dato del perfil tras una operación: primero al día con lo que había (casos 1 y 2) y después el cambio propio (3).
function entradasTras(guardadas, campo, antes, despues, { dia, tope, ahora }) {
  let d = sinFuturo(objetoO(guardadas), dia, tope);
  if (esObjeto(antes.perfil)) {
    const hora = horaDelSello(antes, campo, ahora);
    d = alDia(d, valorDe(antes, campo), hora ? diaUTC(hora) : null, dia);
  }
  return esObjeto(despues.perfil) ? poner(d, valorDe(despues, campo), dia) : d;
}

// Las `decisiones` que quedan tras una operación. `antes`: el documento sin tocar (de ahí salen los sellos); `despues`: como queda
// (o el mismo, si la operación no cambia el perfil); `zona`: la del aparato, si hay que apuntarla. Un documento sin perfil (quien
// se saltó el alta) no tiene nada del perfil que apuntar. Lo que no se conoce se conserva.
export function decisionesTras(antes, despues, { fecha, ahora, zona = null }) {
  const tope = diaUTC(ahora + TOPE_FUTURO_MS);
  const dia = menor(fecha, tope);
  const fuera = { ...objetoO(antes.decisiones) };
  for (const campo of [...CAMPOS_SEGUIDOS, OBJETIVOS]) {
    const d = entradasTras(fuera[campo], campo, antes, despues, { dia, tope, ahora });
    if (!vacio(d)) fuera[campo] = d;
  }
  const zonas = sinFuturo(objetoO(fuera[ZONA]), dia, tope);
  if (zona) fuera[ZONA] = poner(zonas, zona, dia);
  else if (!vacio(zonas)) fuera[ZONA] = zonas;
  return fuera;
}

// El nombre de una zona horaria («Europe/Madrid», «Etc/GMT+3», «UTC»).
export const esZona = (z) => typeof z === "string" && /^[A-Za-z][\w+\-/]{1,63}$/.test(z);
// La del aparato en este momento, o null si el navegador no la dice. La decide quien hace la operación y viaja en sus datos: las
// operaciones no la leen (tienen que dar lo mismo en la pantalla y en la transacción).
export function zonaDelAparato() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch (e) {
    return null;
  }
}
// ¿Es ya la última zona apuntada?
export const esLaZonaApuntada = (decisiones, zona) => esObjeto(decisiones) && ultimoValor(decisiones[ZONA]) === zona;

// ---------- Leer el historial ----------

const diaAntes = (fecha) => diaUTC(Date.parse(`${fecha}T00:00:00Z`) - 86400000);

// Los tramos de un dato, del más antiguo al más reciente: `{ desde, hasta, valor }`, los dos días incluidos. `desde: null`, no se
// sabe desde cuándo; `hasta: null`, sigue. Junta las entradas seguidas iguales. `leer`, para comparar por otra cosa que el valor.
export function tramosDe(d, leer = (v) => v) {
  const tramos = [];
  for (const f of [...(tieneInicio(d) ? [null] : []), ...fechasDe(d)]) {
    const valor = leer(f === null ? d.inicio : d[f]);
    const ultimo = tramos.at(-1);
    if (ultimo && iguales(ultimo.valor, valor)) continue;
    if (ultimo) ultimo.hasta = diaAntes(f);
    tramos.push({ desde: f, hasta: null, valor });
  }
  return tramos;
}

// Lo que valía `dato` el día `fecha`, o `undefined` si no se sabe.
export function valorEnFecha(decisiones, dato, fecha) {
  const d = esObjeto(decisiones) ? decisiones[dato] : null;
  const f = fechasDe(d).filter((x) => x <= fecha).pop();
  if (f) return d[f];
  return tieneInicio(d) ? d.inicio : undefined;
}

// Los objetivos y las comidas del reparto de un día; si no se saben, los que se pasan (los de ahora).
export function objetivosDelDia(decisiones, fecha, actuales) {
  const o = valorEnFecha(decisiones, OBJETIVOS, fecha);
  return esObjeto(o) && o.kcal ? o : actuales;
}
export function comidasDelDia(decisiones, fecha, actuales) {
  const r = valorEnFecha(decisiones, "repartoComidas", fecha);
  return esObjeto(r) && Object.keys(r).length ? Object.keys(r) : actuales;
}

// ---------- «Tus etapas» (Perfil) ----------

// La etapa sin elegir cuenta como mantenimiento, como en el resto de la app (calcularObjetivosPerfil).
const etapaDe = (v) => v || "mantenimiento";
export const etapaEnFecha = (decisiones, fecha) => {
  const v = valorEnFecha(decisiones, "objetivo", fecha);
  return v === undefined ? undefined : etapaDe(v);
};
// Lo que se cuenta de cada etapa además de ella: el nombre de la plantilla no (lo dice el reparto), y las kcal, al final, porque
// casi siempre cambian por culpa de otro dato.
const CAMPOS_CONTADOS = [...CAMPOS_SEGUIDOS.filter((c) => c !== "objetivo" && c !== "presetComidas"), OBJETIVOS];
// Lo que se mueve solo al cambiar de etapa: el primer día no es otra decisión, es la propia etapa.
const DE_LA_ETAPA = ["calibracionKcal", OBJETIVOS];

// Los cambios de un dato dentro de un tramo: `{ fecha, dato, antes, valor }`. `antes` es `undefined` si no se sabe. Lo que ya valía
// eso al empezar no es un cambio, y el primer valor conocido el día en que empieza la etapa, tampoco.
function cambiosEn(decisiones, dato, { desde, hasta }) {
  const tramos = tramosDe(decisiones[dato], dato === OBJETIVOS ? (v) => (esObjeto(v) ? v.kcal : null) : undefined);
  return tramos.flatMap((tr, i) => {
    if (!tr.desde || (desde && tr.desde < desde) || (hasta && tr.desde > hasta)) return [];
    const antes = i ? tramos[i - 1].valor : undefined;
    if (tr.desde === desde && (antes === undefined || DE_LA_ETAPA.includes(dato))) return [];
    return [{ fecha: tr.desde, dato, antes, valor: tr.valor }];
  });
}
// El primer y el último valor conocidos de un dato en un tramo (`null` si no se sabe): «80 → 77 kg».
function deAEn(decisiones, dato, { desde, hasta }, leer = (v) => v) {
  const d = decisiones[dato];
  const dentro = fechasDe(d).filter((f) => (!desde || f > desde) && (!hasta || f <= hasta));
  const alEmpezar = desde ? valorEnFecha(decisiones, dato, desde) : tieneInicio(d) ? d.inicio : undefined;
  const valores = [alEmpezar, ...dentro.map((f) => d[f])].map((v) => (v === undefined ? null : leer(v))).filter((v) => v !== null && v !== undefined);
  return { de: valores[0] ?? null, a: valores.at(-1) ?? null };
}

// Las etapas, de la actual a la más antigua: `{ etapa, desde, hasta, kcal: { de, a }, peso: { de, a }, cambios }`. Vacía si no hay
// historial.
export function etapasDe(decisiones) {
  if (!esObjeto(decisiones)) return [];
  return tramosDe(decisiones.objetivo, etapaDe).map((tramo) => ({
    etapa: tramo.valor,
    desde: tramo.desde,
    hasta: tramo.hasta,
    kcal: deAEn(decisiones, OBJETIVOS, tramo, (v) => (esObjeto(v) ? v.kcal : null)),
    peso: deAEn(decisiones, "peso", tramo),
    cambios: CAMPOS_CONTADOS.flatMap((dato) => cambiosEn(decisiones, dato, tramo)).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)),
  })).reverse();
}

// Todas las entradas, una fila por dato y día, para la exportación: `{ dato, desde, valor }` (`desde: null`, no se sabe).
export function entradasDecisiones(decisiones) {
  if (!esObjeto(decisiones)) return [];
  return [...CAMPOS_SEGUIDOS, OBJETIVOS, ZONA].flatMap((dato) => {
    const d = decisiones[dato];
    return [...(tieneInicio(d) ? [null] : []), ...fechasDe(d)].map((f) => ({ dato, desde: f, valor: f === null ? d.inicio : d[f] }));
  });
}
