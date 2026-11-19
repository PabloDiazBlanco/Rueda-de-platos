// ---------- Sincronización entre aparatos (R4): sellos y reloj del motor ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase y sin imports). Es la pieza más pequeña del motor de
// sincronización «como WhatsApp» (diseño en local/auditoria-2026-11/13-r4-diseno-sincronizacion.md, §5.2; resumen
// para quien toque el código en documentacion/sincronizacion.md). Lo importan las operaciones de cada área, que son
// quienes deciden qué dato tocan, y el resto del motor (sincro-operaciones.js, sincro-cola.js, sincro-motor.js).
//
// El problema que resuelve: dos aparatos cambian **el mismo dato** (el idioma, los gramos de un plato, la pesada de
// hoy). ¿Cuál se queda? «El que llega último» no vale: un portátil que vuelve tras dos días sin conexión llegaría el
// último con un cambio de hace dos días y borraría lo de hoy. La decisión de Pablo (D-R4-7) es que gane **el cambio
// hecho más tarde**. Para saberlo, cada dato guarda la hora del último cambio que lo tocó: su **sello**.
//
// Cómo es un sello:
// - Vive en el campo técnico `_sellos` del documento: `{ "<ruta del dato>": [creada, id] }`. La ruta es un nombre
//   que elige la operación (`dias.2026-11-19.sueno`, `foods.<id>.kcal`...) y no tiene por qué coincidir con dónde
//   está el dato: es solo la etiqueta del dato.
// - `creada` es la hora del motor de la operación que lo cambió (abajo), en milisegundos, e `id` el identificador de
//   esa operación. El diseño (§5.2) pide desempatar por la pareja `(creada, id)`: dos operaciones distintas hechas en
//   el mismo milisegundo en dos aparatos tienen que dar el mismo resultado lleguen en el orden que lleguen, y para eso
//   el documento tiene que saber también qué operación puso el sello. Repetir la misma operación (una respuesta perdida
//   que el SDK reintenta) da exactamente el mismo sello: no es «más nuevo» y no cambia nada (idempotencia).
// - Un dato sin sello cuenta como «hora 0»: cualquier cambio le gana. Es lo que pasa con todo lo guardado antes del
//   motor, y con lo que escriba una copia anterior al motor (que no sabe de sellos y, como mucho, los pierde: entonces
//   el siguiente choque de ese dato se decide por orden de llegada, como hoy).
// - Se aceptan también sellos de un solo número (`<ms>`, la forma que dibuja el diseño) por si alguna vez se escriben
//   así: cuentan con id vacío.
//
// El reloj del motor (§5.2 y R3-M3 de la revisión del diseño): `creada` no es la hora del aparato a secas, sino
// **la mayor entre la hora del aparato y el sello más alto que este aparato ha visto, más 1 ms** (un reloj lógico
// híbrido). Si un aparato con la hora adelantada diez minutos cambia el idioma y, un minuto después, el móvil lo vuelve
// a cambiar, el cambio del móvil tiene que ganar: lo hizo después de ver el otro. Con la hora del aparato a secas
// perdería durante nueve minutos. Precisiones:
// - «Lo visto» incluye los sellos de las fotos del servidor, los que se leen dentro de una transacción y las `creada`
//   de la cola compartida del aparato (otra pestaña puede haber creado una operación que esta aún no ha visto llegar).
// - **Tope de 24 h, en los dos sitios**: un sello que vaya más de 24 h por delante de la hora del aparato no cuenta al
//   comparar (vale «hora 0») ni se adopta en el reloj. Así un aparato con la hora disparatada (tres días por delante)
//   no arrastra a nadie, y uno adelantado menos de un día adelanta como mucho un día a quien lo ve (límite conocido).
// - El reloj del motor **solo ordena cambios**. Las horas y fechas que son datos (cuándo se generó un menú, el día de
//   una pesada) siguen siendo la hora real del aparato, porque se enseñan en pantalla.
//
// La poda: los sellos de más de 400 días se quitan al escribir el documento (si no, `_sellos` crecería sin fin). Es
// seguro porque el motor aparta toda operación más vieja que eso (sincro-operaciones.js): cualquier operación que se
// aplique es más nueva que cualquier sello podado, así que contarlo como «hora 0» no cambia el resultado.

export const TOPE_FUTURO_MS = 24 * 60 * 60 * 1000;
export const PODA_MS = 400 * 24 * 60 * 60 * 1000;
export const SELLO_CERO = Object.freeze([0, ""]);

const esNumero = (x) => typeof x === "number" && Number.isFinite(x);
const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);

// Un sello guardado, en su forma de pareja `[ms, id]`. Lo que no es un sello válido cuenta como «hora 0».
export function normalizarSello(s) {
  if (Array.isArray(s) && esNumero(s[0])) return [s[0], typeof s[1] === "string" ? s[1] : ""];
  if (esNumero(s)) return [s, ""];
  return SELLO_CERO;
}

// Orden total de dos sellos: primero la hora y, si empatan, el id (como texto). Negativo si `a` es anterior.
export function compararSellos(a, b) {
  const x = normalizarSello(a);
  const y = normalizarSello(b);
  if (x[0] !== y[0]) return x[0] < y[0] ? -1 : 1;
  if (x[1] === y[1]) return 0;
  return x[1] < y[1] ? -1 : 1;
}

// El sello tal como cuenta al comparar en este aparato: uno que vaya más de 24 h por delante de `ahora` vale «hora 0».
export function selloEfectivo(s, ahora) {
  const n = normalizarSello(s);
  return n[0] > ahora + TOPE_FUTURO_MS ? SELLO_CERO : n;
}

// El sello de `ruta` en el documento `doc` (o «hora 0» si no tiene).
export function selloDe(doc, ruta) {
  return normalizarSello(esObjeto(doc) && esObjeto(doc._sellos) ? doc._sellos[ruta] : undefined);
}

// El sello que pone una operación: `ctx` es el contexto que el motor le pasa al aplicarla (`{ id, creada, ahora }`).
export const selloDeOperacion = (ctx) => [ctx.creada, ctx.id];

// ¿La operación de `ctx` es más nueva que el último cambio de `ruta` en `doc`? Estrictamente: la misma operación
// repetida (mismo sello) no lo es, y por eso repetirla no cambia nada.
export function gana(ctx, doc, ruta) {
  return compararSellos(selloDeOperacion(ctx), selloEfectivo(selloDe(doc, ruta), ctx.ahora)) > 0;
}

// Una copia de `doc` con el sello de la operación en `ruta`. No toca nada más del documento (las operaciones son
// funciones puras: nunca cambian lo que reciben). Si `doc` no existe (`null`), devuelve un documento con solo el sello:
// la operación que crea el documento pone después el resto.
export function conSello(doc, ruta, ctx) {
  const base = esObjeto(doc) ? doc : {};
  const sellos = esObjeto(base._sellos) ? base._sellos : {};
  return { ...base, _sellos: { ...sellos, [ruta]: selloDeOperacion(ctx) } };
}

// Quita los sellos de más de 400 días (antes de escribir el documento en la nube). Devuelve el mismo documento si no
// hay nada que podar, para no reescribir por nada. Un sello mal formado también se quita: vale «hora 0» igualmente.
export function podarSellos(doc, ahora) {
  if (!esObjeto(doc) || !esObjeto(doc._sellos)) return doc;
  const limite = ahora - PODA_MS;
  let cambiado = false;
  const sellos = {};
  for (const [ruta, s] of Object.entries(doc._sellos)) {
    const n = normalizarSello(s);
    if (n === SELLO_CERO || n[0] < limite) cambiado = true;
    else sellos[ruta] = s;
  }
  return cambiado ? { ...doc, _sellos: sellos } : doc;
}

// La hora más alta de los sellos de `doc` que se puede adoptar en el reloj (las que no van más de 24 h por delante de
// `ahora`), o 0. Es lo que cada clave aporta a «lo visto» si no dice otra cosa (los menús, en S4, tendrán además `_g`
// y `_t` dentro de cada hueco).
export function selloMaximo(doc, ahora) {
  if (!esObjeto(doc) || !esObjeto(doc._sellos)) return 0;
  let max = 0;
  for (const s of Object.values(doc._sellos)) {
    const n = normalizarSello(s);
    if (n[0] > max && n[0] <= ahora + TOPE_FUTURO_MS) max = n[0];
  }
  return max;
}

// ---------- El reloj del motor ----------

// Lo visto tras ver una hora más: la mayor de las dos, salvo que la nueva vaya más de 24 h por delante de `ahora`
// (entonces no se adopta).
export function observar(visto, ms, ahora) {
  const v = esNumero(visto) ? visto : 0;
  return esNumero(ms) && ms > v && ms <= ahora + TOPE_FUTURO_MS ? ms : v;
}

// La `creada` de una operación nueva: la hora del aparato, o lo más alto visto más 1 ms si va por delante.
export function siguienteCreada(ahora, visto) {
  return Math.max(ahora, (esNumero(visto) ? visto : 0) + 1);
}

// ---------- Utilidades para comparar y proteger estados ----------

// ¿Son iguales dos valores de JSON? En los objetos no importa el orden de los campos (una operación puede devolver el
// mismo contenido con otro orden y eso no es un cambio); en las listas, sí.
export function iguales(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") {
    return typeof a === "number" && typeof b === "number" && Number.isNaN(a) && Number.isNaN(b);
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!iguales(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k) || !iguales(a[k], b[k])) return false;
  return true;
}

// Congela un valor entero (en profundidad). El motor congela todo lo que les da a las operaciones: si una cambiara lo
// que recibe en vez de devolver una copia, el error saltaría en ese momento (los módulos van en modo estricto) y la
// operación quedaría apartada, en vez de estropear sin avisar la foto del servidor que comparten todas las demás. Lo
// que ya está congelado no se recorre otra vez, así que congelar el resultado de una operación solo cuesta lo nuevo.
export function congelar(valor) {
  if (!valor || typeof valor !== "object" || Object.isFrozen(valor)) return valor;
  Object.freeze(valor);
  for (const k of Object.keys(valor)) congelar(valor[k]);
  return valor;
}
