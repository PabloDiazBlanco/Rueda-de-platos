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
// siguiente al UTC. Cuando la persona cambia un dato que tiene entradas posteriores, esas entradas se **apartan** (`apartadas`), no se
// borran: con un solo reloj no se sabe cuál va mal, si el que las escribió (adelantado) o este (atrasado), y en el segundo caso son
// las buenas. Por lo mismo, **abrir la app no arregla nada**: ante una entrada o un sello «del futuro», ese dato se deja como está.
// En la primera versión no era así, y abrir la app en un aparato 120 días atrasado borraba los cambios de esos 120 días.
//
// Quién escribe: `conPerfil` y la operación `ponerDecisionesAlDia` (logica/datos-operaciones.js), dentro de su transacción.
// Límites conocidos, en documentacion/diccionario-datos.md: la fecha de un sello es el día UTC (puede bailar uno) y, de dos cambios
// seguidos hechos desde copias viejas, solo queda el último.
import { iguales, selloDe, TOPE_FUTURO_MS } from "sincro-sellos";
import { NIVELES_ACTIVIDAD_LEGACY } from "objetivos";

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
// Los datos del perfil que entran en el cálculo de los objetivos (calcularObjetivosPerfil, logica/objetivos.js): la fecha de unos
// objetivos es la del último de estos que cambió. Con cualquier otro (el idioma, el nombre) parecerían más nuevos de lo que son.
const ENTRAN_EN_LOS_OBJETIVOS = ["objetivo", "calibracionKcal", "palBase", "actividad", "entrenamientos", "peso", "altura", "sexo", "anioNacimiento"];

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

// Quita las entradas posteriores a `tope`: `{ d, quitadas }`, con las fechas quitadas.
function sinFuturo(d, tope) {
  const quitadas = fechasDe(d).filter((f) => f > tope);
  return { d: Object.fromEntries(Object.entries(d).filter(([f]) => !quitadas.includes(f))), quitadas };
}
// Apunta `valor` desde `fecha`, si no es ya el último.
const poner = (d, valor, fecha) => (!vacio(d) && iguales(ultimoValor(d), valor) ? d : { ...d, [mayor(fecha, ultimaFecha(d))]: valor });

// ---------- Todos los datos de una vez ----------

function valorDe(doc, campo) {
  if (campo === OBJETIVOS) return esObjeto(doc.objetivos) ? Object.fromEntries(NUMEROS_OBJETIVOS.map((n) => [n, doc.objetivos[n] ?? null])) : null;
  const v = doc.perfil[campo] ?? null;
  // Un perfil muy antiguo dice su día a día en `actividad`, que se pierde al guardar con el formulario de ahora: vale su equivalente.
  const antigua = campo === "palBase" && !v && NIVELES_ACTIVIDAD_LEGACY[doc.perfil.actividad];
  return antigua ? antigua.palBaseKey : v;
}
// Cuándo cambió por última vez un dato del perfil, según sus sellos: `{ propio, alta }`, la hora del suyo y la del alta (0 si no hay).
function horasDe(doc, campo) {
  const hora = (ruta) => selloDe(doc, ruta)[0];
  const rutas = campo === OBJETIVOS ? ENTRAN_EN_LOS_OBJETIVOS : [campo];
  return { propio: Math.max(...rutas.map((r) => hora(`perfil.${r}`))), alta: hora("perfil") };
}

// Pone al día las entradas de un dato con lo que hay antes de la operación (casos 1 y 2 de la cabecera).
function alDia(d, valor, { propio, alta }, { dia, limite }) {
  const hora = propio || alta;
  // La foto inicial. Con un sello del futuro no se sabe desde cuándo.
  if (vacio(d)) return { [hora && hora <= limite ? diaUTC(hora) : "inicio"]: valor };
  // El cambio de una copia vieja, con la fecha de su sello. Si no tiene, o es anterior a lo ya apuntado (no puede ser el suyo), vale el
  // día en que se ve: con una fecha que no avanza se escribiría encima del valor de antes, y se perdería.
  const sello = propio && propio <= limite ? diaUTC(propio) : null;
  return poner(d, valor, sello && sello >= (ultimaFecha(d) || sello) ? sello : dia);
}
// ¿Hay algo «del futuro» en un dato? Entonces uno de los dos relojes va mal, y no se sabe cuál.
const relojDudoso = (d, { propio, alta }, { tope, limite }) => (ultimaFecha(d) || "") > tope || propio > limite || alta > limite;

// Las entradas de un dato tras una operación que no cambia el perfil (abrir la app): al día, o como estaban si un reloj va mal.
function entradasAlAbrir(d, campo, antes, reloj) {
  const horas = horasDe(antes, campo);
  return relojDudoso(d, horas, reloj) ? d : alDia(d, valorDe(antes, campo), horas, reloj);
}
// Y tras un cambio de la persona: `{ d, quitadas }`. Un dato que no cambia no se toca, aunque tenga entradas del futuro.
function entradasAlCambiar(d, campo, antes, despues, reloj) {
  const valor = valorDe(despues, campo);
  const previo = esObjeto(antes.perfil) ? valorDe(antes, campo) : undefined;
  const iguala = (v) => v === undefined || iguales(ultimoValor(d), v);
  if (!vacio(d) && iguala(previo) && iguala(valor)) return { d, quitadas: [] };
  const limpio = sinFuturo(d, reloj.tope);
  const conLoDeAntes = previo === undefined ? limpio.d : alDia(limpio.d, previo, horasDe(antes, campo), reloj);
  return { d: poner(conLoDeAntes, valor, reloj.dia), quitadas: limpio.quitadas };
}

// Los relojes de una operación: su día (nunca más allá de mañana), el último día que se admite y la última hora de un sello.
function relojDe(fecha, ahora) {
  const limite = ahora + TOPE_FUTURO_MS;
  const tope = diaUTC(limite);
  return { dia: menor(fecha, tope), tope, limite };
}

// Las `decisiones` que quedan tras un cambio del perfil. `antes`: el documento sin tocar (de ahí salen los sellos); `despues`: como
// queda. Lo que no se conoce se conserva.
export function decisionesTras(antes, despues, { fecha, ahora }) {
  const reloj = relojDe(fecha, ahora);
  const fuera = { ...objetoO(antes.decisiones) };
  const apartadas = [];
  const apartar = (dato, quitadas) => apartadas.push(...quitadas.map((f) => ({ dato, desde: f, valor: fuera[dato][f], apartada: reloj.dia })));
  for (const campo of [...CAMPOS_SEGUIDOS, OBJETIVOS]) {
    const { d, quitadas } = entradasAlCambiar(objetoO(fuera[campo]), campo, antes, despues, reloj);
    apartar(campo, quitadas);
    fuera[campo] = d;
  }
  // La zona no cambia aquí, pero una entrada del futuro no dejaría apuntar ninguna más (al abrir la app no se arregla).
  const zonas = sinFuturo(objetoO(fuera[ZONA]), reloj.tope);
  if (zonas.quitadas.length) {
    apartar(ZONA, zonas.quitadas);
    fuera[ZONA] = poner(zonas.d, ultimoValor(fuera[ZONA]), reloj.dia);
  }
  if (apartadas.length) fuera.apartadas = [...(Array.isArray(fuera.apartadas) ? fuera.apartadas : []), ...apartadas];
  return fuera;
}

// Las que quedan al abrir la app o volver a ella: la foto inicial, lo que cambió una copia vieja y la zona del aparato (`null`, la
// de antes). Quien se saltó el alta no tiene nada del perfil que apuntar.
export function decisionesAlAbrir(doc, { fecha, ahora, zona = null }) {
  const reloj = relojDe(fecha, ahora);
  const fuera = { ...objetoO(doc.decisiones) };
  for (const campo of esObjeto(doc.perfil) ? [...CAMPOS_SEGUIDOS, OBJETIVOS] : []) {
    const d = entradasAlAbrir(objetoO(fuera[campo]), campo, doc, reloj);
    if (!vacio(d)) fuera[campo] = d;
  }
  const zonas = objetoO(fuera[ZONA]);
  if (zona && (ultimaFecha(zonas) || "") <= reloj.tope) fuera[ZONA] = poner(zonas, zona, reloj.dia);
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

// ¿Se sabe con seguridad? `inicio` vale para calcular (es lo más parecido que hay), pero no para afirmar «ese mes estabas en
// definición»: no se sabe desde cuándo.
export const seSabeEnFecha = (decisiones, dato, fecha) => fechasDe(objetoO(decisiones)[dato]).some((f) => f <= fecha);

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

// ¿Es una etapa de verdad? Quien se saltó el perfil no ha elegido ninguna ni tiene calorías: enseñarle «Mantenimiento» sería
// inventárselo.
const conAlgoDentro = (decisiones) => (tramo) => ["objetivo", OBJETIVOS].some((dato) => deAEn(decisiones, dato, tramo).a !== null);

// Las etapas, de la actual a la más antigua: `{ etapa, desde, hasta, kcal: { de, a }, peso: { de, a }, cambios }`. Vacía si no hay
// historial.
export function etapasDe(decisiones) {
  if (!esObjeto(decisiones)) return [];
  return tramosDe(decisiones.objetivo, etapaDe).filter(conAlgoDentro(decisiones)).map((tramo) => ({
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
