// ---------- Entreno: almacén ----------
// Módulo de lógica pura (sin JSX, sin React): cómo se reparten los entrenos en documentos guardados, sus
// versiones y migraciones, el índice, el borrador de la sesión en curso y la cola de envíos pendientes (los
// entrenos se exportan con todo lo demás en logica/exportacion.js). No lee ni escribe nada; aquí solo está lo que se
// puede probar en validacion/.
//
// Por qué se reparte así (local/ideas/gimnasio/03-diseno-modulo-entreno.md, §5):
// - Cada clave es un documento de Firestore, con un tope de 1 MiB. Un historial de entrenos que crece sin
//   parar no cabe en uno, así que las sesiones terminadas van **por meses** (≈ 2-3 KB por sesión).
// - `window.storage.list()` lee la colección entera del usuario (con su contenido): no sirve para saber qué
//   meses hay. Lo sabe el **índice**, que además guarda por ejercicio la última vez («anterior») y sus
//   récords. El índice es una caché: se puede reconstruir siempre a partir de los meses.
// - La sesión en curso es un **borrador** aparte: un entreno no se pierde nunca (principio 2).
//
// **Desde R4 (subtarea S3b, noviembre de 2026) el entreno va por el motor de sincronización entre aparatos**: lo que se
// hace es una operación (logica/entreno-operaciones.js) que espera en la cola del motor si no hay conexión, y el hook
// (ui/estado/entreno.js) ya no escribe con window.storage. Antes, el borrador se escribía a cada cambio en este
// dispositivo (localStorage) y con un pequeño retraso en la nube, y al terminar la sesión entraba en una **cola** local
// propia que solo se vaciaba cuando la nube confirmaba. De aquello quedan aquí las piezas que usa el motor (las
// migraciones, `anotarSesionMotor`, `migrarIndiceMotor`, `hayQueRehacerIndice`) y las que deciden el paso de esas copias
// viejas del aparato a la cola del motor (`decidirBorradorAlCargar`, que usa `elegirBorrador` y `anotarCierre`;
// `borradorParaSubir`; `clavesLocalesEntreno`). `encolar`, `quitarDeCola`, `actualizarIndiceConSesion` y
// `quitarSesionDeMes`, del camino de antes, ya no las usa la app (se quedan, con sus casos, hasta que se limpie el módulo).
//
// Como la despensa, estas claves tienen su propia versión y su propia migración: no pasan por migrateData.
import { fechaLocal, mejoresDeEjercicioEnSesion } from "entreno-calculo";
import { VERSIONES, exigirVersionConocida } from "versiones";

// Todas con el prefijo de siempre (ver la nota sobre el nombre en CLAUDE.md).
export const CLAVE_CATALOGO = "rueda-de-platos:entreno-catalogo-v1";
export const CLAVE_INDICE = "rueda-de-platos:entreno-indice-v1";
export const CLAVE_BORRADOR = "rueda-de-platos:entreno-borrador-v1";
export const claveMes = (mesISO) => `rueda-de-platos:entreno-${mesISO}-v1`;

// Mes («AAAA-MM») de una hora ISO. En hora local, igual que el día de un entreno (ver fechaLocal): uno
// que empieza a las 00:30 del 1 de noviembre en España es de noviembre, aunque en UTC aún sea octubre.
export const mesDe = (fecha) => fechaLocal(fecha).slice(0, 7);

// Las versiones viven en logica/versiones.js, con las de las demás claves (R12). Hasta noviembre de 2026 las cuatro
// claves compartían una sola (`VERSION = 1`); ahora cada una tiene la suya, para que cambiar la forma de una (los
// meses, por ejemplo) no obligue a subir las otras tres ni bloquee por ellas a las copias viejas de la app. Ojo: la
// forma de una sesión va a la vez en los meses y en el borrador (y en el borrador y la cola del aparato, sin versión):
// un cambio en ella sube `entrenoMes` y `entrenoBorrador` juntos (documentacion/datos.md, «Subir una versión»), salvo que sea
// un campo opcional nuevo (`zona` y `plan`): las copias viejas lo conservan, y ninguna versión sube.
const V_CATALOGO = VERSIONES.entrenoCatalogo;
const V_INDICE = VERSIONES.entrenoIndice;
const V_BORRADOR = VERSIONES.entrenoBorrador;
const V_MES = VERSIONES.entrenoMes;

export const AJUSTES_POR_DEFECTO = {
  unidadPeso: "kg", unidadDistancia: "km", precargar: true, mostrarEsfuerzo: false,
  descansoSeg: 120, descansoCalentamientoSeg: 60, inicioSemana: 1, sonido: true, vibracion: true,
  // G2: el gimnasio habitual, que sale ya puesto al terminar un entreno ("" = ninguno).
  gimnasio: "",
  // FitDraft (parte estética, 26-oct-2026): el mini-mapa del descanso al cerrar un ejercicio, donde el avatar
  // va a la máquina del siguiente. Encendido por defecto; los catálogos de antes lo reciben al migrarse.
  paseoDescanso: true,
};

export function catalogoVacio() {
  return {
    version: V_CATALOGO, propios: [], personalizados: {}, rutinas: [],
    ajustes: { ...AJUSTES_POR_DEFECTO },
    // `grupos` (G8): por grupo muscular, el día en que se cerró su aviso de «sin entrenar».
    aviso: { pausa: null, silenciadoHasta: null, descartadoEl: null, grupos: {} },
    // G10: las importaciones hechas ({ lote, app, fecha, sesiones }), para poder deshacer una entera.
    importaciones: [],
  };
}

// ---------- Migraciones ----------
// Todas devuelven { valor, changed } y siguen el patrón de migrateData: completar lo que falte sin pisar
// nunca lo que ya hubiera (un `precargar: false` elegido por el usuario se queda en false).
// Un documento de una versión más nueva de la app no se toca (R12, logica/versiones.js): se lanza el error en vez
// de rebajarlo a la versión de esta copia, que era lo que pasaba antes (`version !== VERSION` lo «arreglaba»). El
// hook lo trata como una lectura fallida: no escribe nada encima.

export function migrarCatalogo(guardado) {
  if (!guardado || typeof guardado !== "object") return { valor: catalogoVacio(), changed: true };
  exigirVersionConocida(guardado, V_CATALOGO, CLAVE_CATALOGO);
  const base = catalogoVacio();
  let changed = false;
  const valor = { ...guardado };
  ["propios", "rutinas", "importaciones"].forEach((k) => { if (!Array.isArray(valor[k])) { valor[k] = []; changed = true; } });
  if (!valor.personalizados || typeof valor.personalizados !== "object") { valor.personalizados = {}; changed = true; }
  const ajustes = { ...(valor.ajustes || {}) };
  Object.keys(base.ajustes).forEach((k) => { if (ajustes[k] === undefined) { ajustes[k] = base.ajustes[k]; changed = true; } });
  valor.ajustes = ajustes;
  const aviso = { ...(valor.aviso || {}) };
  Object.keys(base.aviso).forEach((k) => { if (aviso[k] === undefined) { aviso[k] = base.aviso[k]; changed = true; } });
  valor.aviso = aviso;
  // G3 (25-oct-2026): cada ejercicio de una rutina lleva su propio descanso, un número. Antes podía ser
  // null («el de siempre»), que seguía al de los ajustes: cambiar el descanso por defecto cambiaba todas
  // las rutinas a la vez. Las rutinas ya creadas conservan el descanso que tenían en ese momento: el
  // propio del ejercicio (personalización de su ficha, o el que lleve un ejercicio propio) o el de los
  // ajustes. Se lee del propio catálogo, sin importar la biblioteca (este módulo solo depende de
  // entreno-calculo).
  const descansoPropio = (id) => {
    const p = valor.personalizados[id];
    if (p && p.descansoSeg !== null && p.descansoSeg !== undefined) return p.descansoSeg;
    const propio = valor.propios.find((e) => e && e.id === id);
    if (propio && propio.descansoSeg !== null && propio.descansoSeg !== undefined) return propio.descansoSeg;
    return null;
  };
  const sinDescanso = (re) => re && (re.descansoSeg === null || re.descansoSeg === undefined);
  let rutinasTocadas = false;
  const rutinas = valor.rutinas.map((r) => {
    if (!r || !Array.isArray(r.ejercicios) || !r.ejercicios.some(sinDescanso)) return r;
    rutinasTocadas = true;
    return { ...r, ejercicios: r.ejercicios.map((re) => (sinDescanso(re) ? { ...re, descansoSeg: descansoPropio(re.ejercicioId) ?? ajustes.descansoSeg } : re)) };
  });
  if (rutinasTocadas) { valor.rutinas = rutinas; changed = true; }
  if (valor.version !== V_CATALOGO) { valor.version = V_CATALOGO; changed = true; }
  return { valor, changed };
}

const porInicio = (a, b) => new Date(a.inicio) - new Date(b.inicio);

export function migrarMes(guardado, mes) {
  if (!guardado || typeof guardado !== "object") return { valor: { version: V_MES, mes, sesiones: [] }, changed: true };
  exigirVersionConocida(guardado, V_MES, claveMes(mes));
  let changed = false;
  const valor = { ...guardado };
  if (!Array.isArray(valor.sesiones)) { valor.sesiones = []; changed = true; }
  if (!valor.mes) { valor.mes = mes; changed = true; }
  if (valor.version !== V_MES) { valor.version = V_MES; changed = true; }
  return { valor, changed };
}

// Versión de los cálculos con que se hicieron los récords del índice. Sube cuando cambia cómo se calcula un
// récord, para que los índices guardados se reconstruyan una vez con la regla nueva. 2 (27-oct-2026): ×2 de
// las mancuernas a pares y series unilaterales.
const CALCULO_INDICE = 2;

export function indiceVacio() {
  return { version: V_INDICE, calculo: CALCULO_INDICE, meses: {}, ejercicios: {}, rutinas: {} };
}

// `reconstruir`: el índice guardado es de antes de que existiera `rutinas` (G4): no se puede completar
// sin releer los meses, así que el hook lo reconstruye entero una vez. Mientras, «anterior» cae a la
// última vez a secas, como hasta ahora.
export function migrarIndice(guardado) {
  if (!guardado || typeof guardado !== "object") return { valor: indiceVacio(), changed: true, reconstruir: false };
  exigirVersionConocida(guardado, V_INDICE, CLAVE_INDICE);
  let changed = false;
  let reconstruir = false;
  const valor = { ...guardado };
  if (!valor.meses || typeof valor.meses !== "object") { valor.meses = {}; changed = true; }
  if (!valor.ejercicios || typeof valor.ejercicios !== "object") { valor.ejercicios = {}; changed = true; }
  if (!valor.rutinas || typeof valor.rutinas !== "object") { valor.rutinas = {}; changed = true; reconstruir = true; }
  // Récords calculados con una regla anterior (ver CALCULO_INDICE): se rehacen releyendo los meses.
  if (valor.calculo !== CALCULO_INDICE) { valor.calculo = CALCULO_INDICE; changed = true; reconstruir = true; }
  if (valor.version !== V_INDICE) { valor.version = V_INDICE; changed = true; }
  return { valor, changed, reconstruir };
}

// El borrador se guarda como { version, sesion, actualizado, cerradas? } (sesion null = no hay entreno en curso;
// `cerradas`, los últimos cierres de ese aparato: ver borradorParaSubir). Lo escribe subirAhora, en
// ui/estado/entreno.js, con VERSION_BORRADOR.
export const VERSION_BORRADOR = V_BORRADOR;
export function migrarBorrador(guardado) {
  if (!guardado || typeof guardado !== "object") return { valor: { version: V_BORRADOR, sesion: null }, changed: !!guardado };
  exigirVersionConocida(guardado, V_BORRADOR, CLAVE_BORRADOR);
  let changed = false;
  const valor = { ...guardado };
  if (valor.sesion === undefined) {
    // Por si algún día se guardó la sesión suelta, sin envoltorio.
    if (valor.id && valor.inicio) return { valor: { version: V_BORRADOR, sesion: guardado }, changed: true };
    valor.sesion = null; changed = true;
  }
  if (valor.version !== V_BORRADOR) { valor.version = V_BORRADOR; changed = true; }
  return { valor, changed };
}

// ---------- Meses ----------
const actualizadoDe = (s) => Number((s && s.actualizado) || 0);

// Añade (o sustituye, si ya estaba con ese id) una sesión. Con el mismo id gana la de `actualizado`
// mayor: así una copia vieja que llegue tarde de la cola no pisa una corrección posterior.
export function anadirSesionAMes(mesDoc, sesion) {
  const sesiones = [...(mesDoc.sesiones || [])];
  const i = sesiones.findIndex((s) => s.id === sesion.id);
  if (i >= 0) {
    if (actualizadoDe(sesiones[i]) > actualizadoDe(sesion)) return mesDoc;
    sesiones[i] = sesion;
  } else sesiones.push(sesion);
  sesiones.sort(porInicio);
  return { ...mesDoc, sesiones };
}

export function quitarSesionDeMes(mesDoc, id) {
  return { ...mesDoc, sesiones: (mesDoc.sesiones || []).filter((s) => s.id !== id) };
}

// Une dos copias del mismo mes (la de la nube y la que se tenía en memoria) por id; gana la de
// `actualizado` mayor.
export function fusionarMeses(a, b) {
  let resultado = { ...(a || b), sesiones: [...((a && a.sesiones) || [])] };
  ((b && b.sesiones) || []).forEach((s) => { resultado = anadirSesionAMes(resultado, s); });
  resultado.sesiones.sort(porInicio);
  return resultado;
}

// ---------- Índice ----------
// Por ejercicio: la última vez que se hizo (sus series hechas, para la columna «anterior» y la precarga),
// sus récords (cada uno con fecha y sesión) y en cuántas sesiones sale; por mes, cuántas sesiones hay; y
// por rutina (G4), los ejercicios de su última sesión con sus series, en orden, para el «anterior»
// equivalente (ver anteriorEquivalente en entreno-calculo.js).

// Las series unilaterales (27-oct-2026) llevan además sus dos lados, para que «anterior» los enseñe.
const copiaSerie = ({ tipo, kg, reps, seg, km, rir, lados, repsIzq, repsDer }) => ({
  tipo, kg: kg ?? null, reps: reps ?? null, seg: seg ?? null, km: km ?? null, rir: rir ?? null,
  ...(lados !== undefined ? { lados, repsIzq: repsIzq ?? null, repsDer: repsDer ?? null } : {}),
});
const valorRecord = (r) => (r === null || r === undefined ? null : typeof r === "object" ? r.valor : r);

// Mete una sesión en el índice (sin tocar el recuento de meses). Los récords se actualizan solo si la
// sesión los supera estrictamente: a igualdad, se queda la fecha de la primera vez.
// **Anotar una sesión que ya cuenta no cambia nada** (R4, S3; diseño en local/auditoria-2026-11/15-r4-s3-entreno.md, §4.1):
// con el motor de sincronización, el mes y el índice llegan en fotos distintas, y lo que se ve puede aplicar un momento
// «terminar este entreno» sobre un índice que ya lo tiene. Por eso «la última vez» de cada ejercicio se calcula de una vez
// con todas sus series hechas en la sesión (juntando las veces que salga) y, si ya era de esta sesión, se sustituye en vez
// de añadirle series; los récords ya lo cumplían (solo cambian si se superan estrictamente). Rehacer el índice da lo mismo
// que antes: un ejercicio repetido en la sesión sigue juntando sus series en «la última vez» y contando una sola sesión.
// El número de sesiones por ejercicio (`sesiones`, que no enseña ninguna pantalla) sí sube si se anota otra vez una sesión
// que ya no es la última de ese ejercicio: solo es exacto tras rehacer el índice.
// Con `conRutinas: false` (la anotación del motor sobre un índice que no tiene `rutinas`), no se crea `rutinas`: su falta
// es la señal de que el índice es de antes de G4 y hay que rehacerlo (§4.3 y §4.4 del diseño de S3). Con `contar: false`
// (la sesión ya estaba en su mes: ya se contó), el número de sesiones de cada ejercicio no sube: así anotarla otra vez es
// del todo idempotente, también si ya no es la última de ese ejercicio.
function anotarSesion(indice, sesion, ejercicioDe, pesoCorporal, { conRutinas = true, contar = true } = {}) {
  const ejercicios = { ...indice.ejercicios };
  const fecha = fechaLocal(sesion.inicio);
  // Las series hechas de cada ejercicio en la sesión, en orden, juntando las veces que salga.
  const hechasDe = {};
  (sesion.ejercicios || []).forEach((ej) => {
    const hechas = (ej.series || []).filter((s) => s.hecha);
    if (hechas.length) hechasDe[ej.ejercicioId] = [...(hechasDe[ej.ejercicioId] || []), ...hechas.map(copiaSerie)];
  });
  const vistos = new Set();
  (sesion.ejercicios || []).forEach((ej) => {
    const hechas = (ej.series || []).filter((s) => s.hecha);
    if (!hechas.length) return;
    const previo = ejercicios[ej.ejercicioId] || { ultima: null, records: {}, sesiones: 0 };
    const nuevo = { ...previo, records: { ...previo.records } };
    // Si el mismo ejercicio sale dos veces en la sesión, cuenta una sola sesión; y si ya es la última de este ejercicio
    // (se anota otra vez), tampoco.
    if (!vistos.has(ej.ejercicioId)) {
      vistos.add(ej.ejercicioId);
      const yaContada = previo.ultima && previo.ultima.sesionId === sesion.id;
      if (!yaContada && contar) nuevo.sesiones = (previo.sesiones || 0) + 1;
      if (yaContada || !previo.ultima || new Date(sesion.inicio) >= new Date(previo.ultima.inicio)) {
        nuevo.ultima = { sesionId: sesion.id, fecha, inicio: sesion.inicio, series: hechasDe[ej.ejercicioId] };
      }
    }
    const e = ejercicioDe(ej.ejercicioId);
    const mejores = mejoresDeEjercicioEnSesion(ej, e || "peso_reps", pesoCorporal);
    Object.keys(mejores).forEach((clave) => {
      const m = mejores[clave];
      if (valorRecord(m) > (valorRecord(nuevo.records[clave]) ?? -Infinity)) {
        nuevo.records[clave] = typeof m === "object" ? { ...m, fecha, sesionId: sesion.id } : { valor: m, fecha, sesionId: sesion.id };
      }
    });
    ejercicios[ej.ejercicioId] = nuevo;
  });
  if (!conRutinas && !(indice.rutinas && typeof indice.rutinas === "object")) return { ...indice, ejercicios };
  let rutinas = indice.rutinas || {};
  if (sesion.rutinaId) {
    const previa = rutinas[sesion.rutinaId];
    const ejerciciosRutina = (sesion.ejercicios || [])
      .map((ej) => ({ ejercicioId: ej.ejercicioId, series: (ej.series || []).filter((s) => s.hecha).map(copiaSerie) }))
      .filter((e) => e.series.length);
    if (ejerciciosRutina.length && (!previa || new Date(sesion.inicio) >= new Date(previa.inicio))) {
      rutinas = { ...rutinas, [sesion.rutinaId]: { sesionId: sesion.id, fecha, inicio: sesion.inicio, ejercicios: ejerciciosRutina } };
    }
  }
  return { ...indice, ejercicios, rutinas };
}

// Reconstruye el índice entero a partir de los documentos de mes: es lo que se hace al editar o borrar
// una sesión pasada, al importar, o si el índice no cuadra con los meses (ver el hook).
export function reconstruirIndice(mesesDocs, ejercicioDe, pesoCorporal) {
  let indice = indiceVacio();
  const todas = [];
  (mesesDocs || []).forEach((m) => {
    const n = (m.sesiones || []).length;
    if (n) indice.meses[m.mes] = n;
    todas.push(...(m.sesiones || []));
  });
  todas.sort(porInicio).forEach((s) => { indice = anotarSesion(indice, s, ejercicioDe, pesoCorporal); });
  return indice;
}

// Lo mismo que reconstruir con una sesión más, sin releer todos los meses: lo que se hace al terminar un
// entreno. (Una sesión ya presente no debe pasar por aquí: para editar, se reconstruye.)
export function actualizarIndiceConSesion(indice, sesion, ejercicioDe, pesoCorporal) {
  const mes = mesDe(sesion.inicio);
  const conMes = { ...indice, meses: { ...indice.meses, [mes]: (indice.meses[mes] || 0) + 1 } };
  return anotarSesion(conMes, sesion, ejercicioDe, pesoCorporal);
}

// La anotación del motor de sincronización al terminar un entreno (R4, S3: `terminarSesion`, logica/entreno-operaciones.js;
// diseño en local/auditoria-2026-11/15-r4-s3-entreno.md, §4.1). Es otra que `actualizarIndiceConSesion` porque tiene que
// poder aplicarse dos veces sin cambiar nada (lo que se ve la aplica un momento sobre un índice que ya la tiene) y porque
// no puede borrar la señal de «hay que rehacerlo»:
// - el mes es el que se decidió al terminar (`mes`), no `mesDe(inicio)`, que depende de la zona horaria del aparato que
//   envía;
// - `meses[mes]` pasa a ser **el mayor** entre lo que había y `cuenta` (las sesiones del mes tras añadir la nueva). En la
//   transacción el mes se ha leído y es la cuenta exacta; en pantalla, con un mes que aún no se ha podido leer, no se pierden
//   las que el índice ya contaba. Un mes solo baja o sale del índice al rehacerlo leyéndolo (`reconstruirIndice`);
// - no toca `calculo` ni crea `rutinas` si falta (`anotarSesion` con `conRutinas: false`);
// - sobre un índice que aún no existe (el primer entreno de la cuenta), parte de `indiceVacio()`, que ya trae `calculo` y
//   `rutinas`;
// - `contar: false` si la sesión ya estaba en su mes (se contó cuando entró): anotarla otra vez no cambia nada.
export function anotarSesionMotor(indice, sesion, { mes, cuenta, ejercicioDe, pesoCorporal, contar = true }) {
  const base = indice && typeof indice === "object" ? indice : indiceVacio();
  const meses = { ...(base.meses || {}) };
  meses[mes] = Math.max(Number(meses[mes]) || 0, Number(cuenta) || 0);
  return anotarSesion({ ...base, meses, ejercicios: base.ejercicios || {} }, sesion, ejercicioDe, pesoCorporal, { conRutinas: false, contar });
}

// La migración del índice en el motor (S3, §4.3 del diseño). La de siempre (`migrarIndice`) completa `rutinas` y pone
// `calculo` al de esta copia, y devuelve aparte si hay que rehacerlo. Con el motor la migración se aplica a cada foto y en
// cada intento de la transacción, y quien lo usa solo ve lo migrado: así se perdería la señal de «hay que rehacerlo», y cada
// entreno terminado en una copia vieja **bajaría** el `calculo` de un índice rehecho por una más nueva. Esta solo completa
// la forma (`meses` y `ejercicios`) y deja `calculo` y la falta de `rutinas` como están; con una versión mayor lanza (R12).
// Quien lo usa mira `calculo` y `rutinas` para saber si hay que rehacerlo (`hayQueRehacerIndice`).
export function migrarIndiceMotor(guardado) {
  exigirVersionConocida(guardado, V_INDICE, CLAVE_INDICE);
  const valor = { ...guardado };
  if (!valor.meses || typeof valor.meses !== "object") valor.meses = {};
  if (!valor.ejercicios || typeof valor.ejercicios !== "object") valor.ejercicios = {};
  if (valor.version !== V_INDICE) valor.version = V_INDICE;
  return valor;
}

// ¿Hay que rehacer este índice? (§4.4 del diseño de S3.) Si no tiene `calculo` o es de una regla anterior a la de esta
// copia, o si no tiene `rutinas` (es de antes de G4). Uno con `calculo` **mayor** lo hizo una versión más nueva de la app y
// no se toca: si no, dos aparatos con versiones distintas se lo rehacían el uno al otro. Un índice que no existe no hace
// falta rehacerlo (no hay entrenos).
export function hayQueRehacerIndice(indice) {
  if (!indice || typeof indice !== "object") return false;
  const calculo = Number(indice.calculo);
  if (!Number.isFinite(calculo) || calculo < CALCULO_INDICE) return true;
  return !(indice.rutinas && typeof indice.rutinas === "object");
}
export const VERSION_CALCULO_INDICE = CALCULO_INDICE;

// Meses con sesiones, del más antiguo al más reciente.
export const mesesDelIndice = (indice) => Object.keys((indice && indice.meses) || {}).filter((m) => indice.meses[m] > 0).sort();

// Meses que hay que leer para reconstruir el índice: los de todos los índices que se pasan (el de la nube y
// el que hay en memoria), más los sueltos de `extra` (el mes actual, los que acaba de escribir una
// importación), sin repetir y en orden. Los meses solo se conocen por el índice (nunca `storage.list()`), así
// que un mes que se quede fuera de aquí desaparece para siempre del historial: por eso, cuando el índice en
// memoria se construyó sobre uno vacío (la app se abrió sin conexión), hay que unirlo con el de la nube en vez
// de escribirlo tal cual (riesgo D3 del diagnóstico de octubre de 2026).
export function mesesAReconstruir(indices, extra = []) {
  const todos = new Set(extra.filter(Boolean));
  (indices || []).forEach((indice) => mesesDelIndice(indice).forEach((m) => todos.add(m)));
  return [...todos].sort();
}

// ---------- Borrador y cola ----------
// Si hay borrador en este dispositivo y en la nube, gana el que se cambió más tarde (el de otro móvil
// puede ser más nuevo; el de este, más nuevo que lo que llegó a subirse).
export function elegirBorrador(local, nube) {
  if (!local) return nube || null;
  if (!nube) return local;
  return actualizadoDe(nube) > actualizadoDe(local) ? nube : local;
}

// Hora de un envoltorio del borrador de la nube. Los de antes pueden no llevar `actualizado` fuera: entonces vale
// el de la sesión (lo mismo que hace cargarBorrador al elegir).
const actualizadoDeEnvoltorio = (e) => Number((e && (e.actualizado || (e.sesion && e.sesion.actualizado))) || 0);

// ---------- Que un «no hay entreno» no vacíe el entreno de otro aparato (R4, arreglo S0b) ----------
// Antes, al terminar o descartar, el borrador `null` se subía a ciegas, con la hora de la subida. Una copia que
// volvía de estar sin conexión con esa subida pendiente vaciaba la nube aunque otro aparato tuviera en curso **otro**
// entreno, y al volver a abrir la app allí el «no hay entreno», más reciente, ganaba (elegirBorrador) y el entreno
// desaparecía. Ahora cada aparato recuerda **qué sesiones ha cerrado y cuándo** (`cerradas`, `{ id: hora }`, las
// últimas MAX_CIERRES_RECORDADOS), y un «no hay entreno» solo vacía la nube si lo que hay allí es una de esas
// sesiones y su cierre es posterior a lo que hay en la nube. Son varias, no solo la última: en el gimnasio sin
// cobertura se pueden cerrar dos entrenos seguidos, y la primera subida, que se quedó en la cola de Firestore, llega
// a la nube al volver la red con el primero (revisión de S0b, ronda 1, hallazgo 1).
export const MAX_CIERRES_RECORDADOS = 10;

// Apunta que este aparato ha cerrado (terminado o descartado) la sesión `id` a la hora `hora` (ms). Se quedan los
// MAX_CIERRES_RECORDADOS más recientes.
export function anotarCierre(cerradas, id, hora) {
  const todas = { ...(cerradas || {}), [id]: Number(hora) || 0 };
  const recientes = Object.keys(todas).sort((a, b) => todas[b] - todas[a]).slice(0, MAX_CIERRES_RECORDADOS);
  return Object.fromEntries(recientes.map((k) => [k, todas[k]]));
}

// Qué hay que escribir en la nube como borrador, a la vista de lo que hay allí (o null: no hay que escribir nada).
// `propio`, el envoltorio de este aparato (`{ sesion, actualizado, cerradas? }`); `enNube`, el de la nube ya leído (o
// null si no existe).
// - Una sesión en curso se sube como siempre.
// - Un «no hay entreno» solo si en la nube hay una sesión que este aparato cerró después de su último cambio (si
//   otro aparato siguió con ella más tarde, gana lo suyo). Se escribe **con la hora del cierre de esa sesión**, no
//   con la del último cierre de este aparato: así no gana a nada que otro aparato haya hecho después de ese cierre.
// - Si en la nube no hay entreno, no hace falta escribir.
// Dos entrenos distintos a la vez en dos aparatos (una sesión que se sube encima de otra) no se resuelve aquí: es
// raro para una sola persona, y lo resuelve la sincronización completa (R4, subtarea S3).
export function borradorParaSubir(propio, enNube) {
  if (!propio) return null;
  if (propio.sesion) return propio;
  const sesionNube = enNube && enNube.sesion;
  if (!sesionNube) return null;
  const hora = Number(propio.cerradas && propio.cerradas[sesionNube.id]);
  if (!(hora > actualizadoDeEnvoltorio(enNube))) return null;
  return { ...propio, actualizado: hora };
}

// Qué se hace con el borrador al abrir la app: qué sesión se enseña, qué envoltorio pasa a ser «el de este aparato»
// y si hay que subir algo. `local`, el envoltorio guardado en el aparato (o null); `enNube`, el de la nube ya migrado
// (o null si no existe o no se pudo leer); `nubeLeida`, si se pudo leer; `enCola`, los ids de las sesiones terminadas
// en este aparato que aún no han llegado a su mes.
export function decidirBorradorAlCargar(local, enNube, { nubeLeida = true, enCola = [] } = {}) {
  // Se comparan los envoltorios: un «no hay entreno» más reciente (se terminó el entreno) gana a una sesión vieja que
  // quedó en la nube sin borrar.
  const nube = enNube ? { ...enNube, actualizado: actualizadoDeEnvoltorio(enNube) } : null;
  const elegido = elegirBorrador(local, nube);
  let sesion = (elegido && elegido.sesion) || null;
  // Un entreno que ya está terminado en este aparato (en la cola) no puede volver como borrador.
  const yaTerminado = !!sesion && enCola.includes(sesion.id);
  if (yaTerminado) sesion = null;
  let cerradas = (local && local.cerradas) || {};
  // Transición: un «no hay entreno» guardado por la versión anterior no lleva `cerradas`. Si gana a la sesión de la
  // nube y esa sesión está en la cola de terminados de este aparato, la cerró este aparato: se apunta, con la hora
  // del «no hay entreno».
  const sesionNube = nube && nube.sesion;
  if (local && !local.sesion && sesionNube && enCola.includes(sesionNube.id) && cerradas[sesionNube.id] === undefined) {
    cerradas = anotarCierre(cerradas, sesionNube.id, local.actualizado);
  }
  const conCierres = Object.keys(cerradas).length ? { cerradas } : {};
  let propio = null;
  if (sesion) propio = { sesion, actualizado: Number(elegido.actualizado) || 0, ...conCierres };
  else if (elegido) {
    // Si gana un entreno de la nube que ya estaba terminado aquí, lo propio es el «no hay entreno» del aparato.
    const hora = yaTerminado ? (local && !local.sesion ? Number(local.actualizado) || 0 : 0) : Number(elegido.actualizado) || 0;
    propio = { sesion: null, actualizado: hora, ...conCierres };
  }
  // Si gana lo del aparato y es más nuevo que la nube, había algo sin subir (se cerró la app antes de que saliera):
  // se sube ahora, por borradorParaSubir como cualquier otra subida. Sin haber leído la nube no se intenta.
  const subir = nubeLeida && !yaTerminado && !!local && elegido === local && (!nube || (Number(local.actualizado) || 0) > nube.actualizado);
  return { sesion, propio, subir };
}

export function encolar(cola, sesion) {
  const resto = (cola || []).filter((s) => s.id !== sesion.id);
  return [...resto, sesion];
}

export function quitarDeCola(cola, id) {
  return (cola || []).filter((s) => s.id !== id);
}

// ---------- Copias en el dispositivo, por cuenta ----------
// El borrador y la cola se copian en localStorage para que un entreno no dependa de la red. Hasta octubre de
// 2026 esas claves no llevaban la cuenta: si en el mismo móvil entraba otra persona, veía el entreno a medias
// de la anterior como suyo y la cola se subía a su cuenta (riesgo D7 del diagnóstico). Ahora llevan el
// identificador de la cuenta, como el período (`window.cuentaId`, que pone auth-bootstrap.jsx).
export const LOCAL_BORRADOR_SIN_CUENTA = "fooddraft:entreno-borrador";
export const LOCAL_COLA_SIN_CUENTA = "fooddraft:entreno-pendientes";
export const clavesLocalesEntreno = (cuenta) => ({
  borrador: `${LOCAL_BORRADOR_SIN_CUENTA}:${cuenta}`,
  cola: `${LOCAL_COLA_SIN_CUENTA}:${cuenta}`,
});
// Las copias de la cuenta tal como están en el aparato: `{ cola, borrador }`, cada una null si no está o no se puede leer
// (desde R4 · S3b solo se leen, para pasarlas a la cola del motor o contar y exportar lo que no ha pasado). `almacen` es
// localStorage (o uno falso en las pruebas); sin él, las dos null.
export function leerCopiasViejasEntreno(almacen, cuenta) {
  const claves = clavesLocalesEntreno(cuenta);
  const leer = (clave) => {
    try {
      const v = almacen.getItem(clave);
      return v ? JSON.parse(v) : null;
    } catch (e) {
      return null;
    }
  };
  return { cola: leer(claves.cola), borrador: leer(claves.borrador) };
}

// Pasa las copias de antes (sin cuenta) a la cuenta que abra primero la app en ese dispositivo y las quita
// de la clave vieja, para que ninguna otra las herede. No se sabe de quién eran: la primera cuenta que entra
// es, casi siempre, la de quien entrenó. Nunca se pierde nada: si la cuenta ya tenía copia propia (otra
// pestaña con la versión anterior de la app), las colas se juntan por `id` y del borrador gana el más
// reciente. `almacen` es localStorage (o uno falso en las pruebas); devuelve cuántas claves movió.
export function migrarLocalesEntreno(almacen, cuenta) {
  const nuevas = clavesLocalesEntreno(cuenta);
  const leer = (clave) => {
    const v = almacen.getItem(clave);
    if (v === null || v === undefined) return null;
    try { return JSON.parse(v); } catch (e) { return null; }
  };
  let movidas = 0;
  const colaVieja = leer(LOCAL_COLA_SIN_CUENTA);
  if (colaVieja) {
    const cola = (Array.isArray(colaVieja) ? colaVieja : []).reduce((c, s) => encolar(c, s), leer(nuevas.cola) || []);
    almacen.setItem(nuevas.cola, JSON.stringify(cola));
    movidas++;
  }
  const borradorViejo = leer(LOCAL_BORRADOR_SIN_CUENTA);
  if (borradorViejo) {
    almacen.setItem(nuevas.borrador, JSON.stringify(elegirBorrador(leer(nuevas.borrador), borradorViejo)));
    movidas++;
  }
  // Se quitan después de haber escrito las nuevas: si algo fallara a medias, la vieja seguiría ahí.
  if (almacen.getItem(LOCAL_COLA_SIN_CUENTA) !== null) almacen.removeItem(LOCAL_COLA_SIN_CUENTA);
  if (almacen.getItem(LOCAL_BORRADOR_SIN_CUENTA) !== null) almacen.removeItem(LOCAL_BORRADOR_SIN_CUENTA);
  return movidas;
}
