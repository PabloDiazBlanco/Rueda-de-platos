// ---------- Sincronización entre aparatos (R4): la cola del aparato ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase): la forma de la cola y las decisiones sobre ella, sin tocar
// `localStorage` (eso lo hace sincro-motor.js). Diseño: local/auditoria-2026-11/13-r4-diseno-sincronizacion.md, §5.4
// (la cola) y §5.5 (envío). Resumen en documentacion/sincronizacion.md.
//
// Como los mensajes de WhatsApp sin cobertura: lo que se hace espera guardado en el aparato (aunque se cierre la app) y
// sale cuando hay conexión. Hay **una cola por cuenta**, `fooddraft:pendientes:<uid>` en `localStorage` (el uid al
// final, para que «Eliminar cuenta» la borre con limpiarDispositivoDeLaCuenta), que comparten todas las pestañas del
// navegador. Su forma:
//   { version: 1, ops: [{ id, op, args, creada, claves, estado, confirmadaEn?, motivo?, error?, apartadaEn? }], tocada }
// - `claves` es solo una pista: quien envía las vuelve a calcular con su código (sincro-operaciones.js, `clavesDe`).
// - `estado`: `pendiente`; `confirmada` (ya está en el servidor, pero este aparato aún no la ha visto en una foto: se
//   sigue aplicando encima de lo que se ve hasta entonces, §5.7); o `apartada` (no se aplica ni se envía, §5.5). Las
//   confirmadas se marcan en vez de quitarse para que las demás pestañas tampoco las pierdan de vista, y las apartadas
//   viven en la misma clave para que «Eliminar cuenta» y cerrar sesión las borren con el resto.
// - `tocada`: la hora de la última escritura (la usa la cola de respaldo de los navegadores sin cerrojos, abajo).
// - Lo que no se conoce, se conserva (R12): una versión más nueva de la app puede añadir campos.
//
// **Sin `navigator.locks`** (Safari anterior a la 15.4), dos pestañas no pueden leer y escribir la misma clave sin
// pisarse, así que cada pestaña usa su propia cola, `fooddraft:pendientes:<pestaña>:<uid>`, y una pestaña adopta la de
// otra que lleve 10 minutos sin tocarse (la de una pestaña que se cerró con cosas sin enviar). Los sellos impiden que el
// orden de llegada estropee nada. Cuando el navegador pasa a tener cerrojos, la cola única adopta las que queden.

import { VERSIONES, esVersionMayor, versionGuardada } from "versiones";
import { observar } from "sincro-sellos";
import { ordenar } from "sincro-operaciones";

export const VERSION_COLA = VERSIONES.colaSincro;

export const PENDIENTE = "pendiente";
export const CONFIRMADA = "confirmada";
export const APARTADA = "apartada";
const ESTADOS = [PENDIENTE, CONFIRMADA, APARTADA];

// La cola guardada no pasa de ~1 MB (en caracteres): `localStorage` suele dar unos 5 MB por sitio y hay que dejar sitio
// al período, que solo existe en el aparato. Lo que no quepa se queda en la memoria de la pestaña (la consola avisa).
export const PRESUPUESTO_COLA = 1000000;
// Una confirmada que sigue cambiando algo en las fotos del servidor pasado este rato vuelve a `pendiente` (§5.7):
// así se recupera lo que haya borrado una copia de la app anterior al motor escribiendo a ciegas.
export const VENTANA_CONFIRMADA_MS = 3 * 60 * 1000;
// Envío (§5.5): se agrupan los toques seguidos (~1 s después del último cambio)...
export const ESPERA_AGRUPAR_MS = 1000;
// ...y, tras un fallo pasajero (sin conexión, el servidor no responde), se reintenta con espera creciente. Hace falta el
// temporizador además del evento `online`, que no salta en una wifi sin salida a internet.
export const ESPERAS_REINTENTO_MS = [2000, 5000, 15000, 30000, 60000];
// Ante un ritmo anormal sostenido (un fallo del código que no deja de crear operaciones), se para de enviar.
export const RITMO_MAXIMO_POR_MINUTO = 120;
export const MINUTOS_DE_RITMO = 3;
// Cola de respaldo: una cola de pestaña sin tocar en este rato es de una pestaña que ya no está.
export const ADOPTAR_TRAS_MS = 10 * 60 * 1000;

const esObjeto = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const esNumero = (x) => typeof x === "number" && Number.isFinite(x);

export const claveCola = (uid) => `fooddraft:pendientes:${uid}`;
export const claveColaPestana = (pestana, uid) => `fooddraft:pendientes:${pestana}:${uid}`;
// Una cola que no se ha podido leer (JSON roto) se guarda aparte, con el uid al final, en vez de tirarla o escribir
// encima.
export const claveColaIlegible = (uid) => `fooddraft:pendientes-ilegible:${uid}`;

// La pestaña de una cola de pestaña de esta cuenta, o null si `clave` no es una.
export function pestanaDeClave(clave, uid) {
  const prefijo = "fooddraft:pendientes:";
  const sufijo = `:${uid}`;
  if (typeof clave !== "string" || !clave.startsWith(prefijo) || !clave.endsWith(sufijo)) return null;
  const pestana = clave.slice(prefijo.length, clave.length - sufijo.length);
  return pestana && !pestana.includes(":") ? pestana : null;
}

export function colaVacia() {
  return { version: VERSION_COLA, ops: [] };
}

// Lee el texto guardado de una cola. Devuelve `{ cola }`, o `{ cola: colaVacia(), ilegible: true }` si no se puede leer,
// o `{ cola: null, versionMayor: { guardada, conocida } }` si es de una versión más nueva de la app (R12: entonces esta
// copia no la toca y bloquea, como con el período). Las entradas sin id se quitan (no se pueden nombrar); las que no
// tienen nombre de operación o `creada` se apartan; un estado desconocido cuenta como pendiente.
export function leerCola(texto) {
  if (texto === null || texto === undefined || texto === "") return { cola: colaVacia() };
  let valor;
  try {
    valor = JSON.parse(texto);
  } catch (e) {
    return { cola: colaVacia(), ilegible: true };
  }
  if (!esObjeto(valor)) return { cola: colaVacia(), ilegible: true };
  if (esVersionMayor(valor, VERSION_COLA)) return { cola: null, versionMayor: { guardada: versionGuardada(valor), conocida: VERSION_COLA } };
  const vistos = new Set();
  const ops = [];
  for (const e of Array.isArray(valor.ops) ? valor.ops : []) {
    if (!esObjeto(e) || typeof e.id !== "string" || !e.id || vistos.has(e.id)) continue;
    vistos.add(e.id);
    const estado = ESTADOS.includes(e.estado) ? e.estado : PENDIENTE;
    const malFormada = typeof e.op !== "string" || !esNumero(e.creada);
    ops.push(malFormada && estado !== APARTADA ? { ...e, estado: APARTADA, motivo: "malFormada" } : { ...e, estado });
  }
  return { cola: { ...valor, version: VERSION_COLA, ops: ordenar(ops) } };
}

export const textoCola = (cola) => JSON.stringify(cola);
export const cabeEnPresupuesto = (texto) => typeof texto === "string" && texto.length <= PRESUPUESTO_COLA;

// ¿La entrada `nueva` cubre todos los datos de la `vieja`, pendiente, y puede sustituirla en la cola (compactar, §5.4)?
// Solo si las dos declaran sus datos (operaciones «pon» o «editar»), la vieja es anterior y todos sus datos y sus
// claves están en la nueva. `editarPerfil {nombre}` seguido de `editarPerfil {peso}` no se compactan: se perdería el
// nombre. Es lo que evita que un entreno sin cobertura llene la cola con cientos de cambios del mismo borrador.
export function cubre(registro, nueva, vieja) {
  if (!vieja || vieja.estado !== PENDIENTE || !(vieja.creada < nueva.creada)) return false;
  const dn = registro.datosDe(nueva);
  const dv = registro.datosDe(vieja);
  if (!dn || !dv || !dv.length) return false;
  const cn = registro.clavesDe(nueva);
  const cv = registro.clavesDe(vieja);
  if (!cn || !cv) return false;
  return cv.every((c) => cn.includes(c)) && dv.every((d) => dn.includes(d));
}

// Añade `entrada` a la cola, en su sitio por `creada`, quitando las pendientes que cubre. La nueva lleva **siempre su
// propio id**: nunca se reutiliza el de una que puede estar saliendo, porque al confirmarse la vieja se quitaría la
// nueva. Quitar una que está saliendo no pierde nada (la nueva cubre todos sus datos y es más nueva).
export function anadir(cola, entrada, registro) {
  const quitadas = cola.ops.filter((v) => cubre(registro, entrada, v)).map((v) => v.id);
  const resto = quitadas.length ? cola.ops.filter((v) => !quitadas.includes(v.id)) : cola.ops;
  return { cola: { ...cola, ops: ordenar([...resto, entrada]) }, quitadas };
}

// Cambia el estado de las entradas nombradas (las que ya no estén, se ignoran: otra pestaña o la compactación las han
// quitado). Devuelve la misma cola si no cambia nada.
// - `confirmar`: ya están en el servidor (se marcan con la hora, para la ventana de §5.7, y con `enviadaEn`, cuándo
//   empezó la transacción: una foto llegada desde entonces cuenta como «posterior» para volver a pendiente). Vale también
//   para una que otra pestaña había apartado mientras salía: si el servidor la tiene, está confirmada. Con `escritas`
//   (las claves que escribió su transacción; S3), se guardan en la entrada: no sale de la cola hasta que cada una ha
//   traído una foto desde `enviadaEn` (sincro-motor.js, `revisarConfirmadas`; diseño de S3, §2.3);
// - `quitar`: fuera (hechas, descartadas, o confirmadas que ya se ven en la foto);
// - `apartar`: `[{ id, motivo, error }]`, solo las pendientes;
// - `repender`: confirmadas que vuelven a `pendiente` para enviarse otra vez.
export function marcar(cola, { confirmar = [], quitar = [], apartar = [], repender = [], ahora, enviadaEn = ahora, escritas = null }) {
  const conf = new Set(confirmar);
  const fuera = new Set(quitar);
  const rep = new Set(repender);
  const ap = new Map(apartar.map((a) => [a.id, a]));
  let cambia = false;
  const ops = [];
  for (const e of cola.ops) {
    if (fuera.has(e.id)) {
      cambia = true;
      continue;
    }
    if (conf.has(e.id) && e.estado !== CONFIRMADA) {
      const { motivo, error, apartadaEn, escritas: _antes, ...resto } = e;
      ops.push({ ...resto, estado: CONFIRMADA, confirmadaEn: ahora, enviadaEn, ...(Array.isArray(escritas) ? { escritas: [...escritas] } : {}) });
      cambia = true;
      continue;
    }
    if (ap.has(e.id) && e.estado === PENDIENTE) {
      const a = ap.get(e.id);
      ops.push({ ...e, estado: APARTADA, motivo: a.motivo, ...(a.error ? { error: String(a.error).slice(0, 300) } : {}), apartadaEn: ahora });
      cambia = true;
      continue;
    }
    if (rep.has(e.id) && e.estado === CONFIRMADA) {
      const { confirmadaEn, enviadaEn: _enviada, escritas: _escritas, ...resto } = e;
      ops.push({ ...resto, estado: PENDIENTE });
      cambia = true;
      continue;
    }
    ops.push(e);
  }
  return cambia ? { ...cola, ops } : cola;
}

// Al abrir, las apartadas porque lanzaban o porque el servidor las rechazaba vuelven a probarse: puede que la app se
// haya actualizado y ya las sepa hacer, o que el rechazo no fuera de la operación (revisión de S1a, I2). Cuesta, como
// mucho, una transacción fallida por apertura; si siguen igual, se vuelven a apartar. Las desconocidas ya no se apartan
// en la cola (la pestaña que no las conoce las deja estar), pero si quedara alguna de antes, también vuelve. Las viejas
// se quedan como están.
export function reanudarApartadas(cola, motivos = ["desconocida", "lanza", "rechazada"]) {
  let cambia = false;
  const ops = cola.ops.map((e) => {
    if (e.estado !== APARTADA || !motivos.includes(e.motivo)) return e;
    cambia = true;
    const { motivo, error, apartadaEn, ...resto } = e;
    return { ...resto, estado: PENDIENTE };
  });
  return cambia ? { ...cola, ops } : cola;
}

// Junta otra cola (una de pestaña que se adopta) con esta: las entradas que no estén ya, por id, en su sitio por
// `creada`.
export function fusionarColas(principal, otra) {
  if (!otra || !otra.ops.length) return principal;
  const ids = new Set(principal.ops.map((e) => e.id));
  const nuevas = otra.ops.filter((e) => !ids.has(e.id));
  return nuevas.length ? { ...principal, ops: ordenar([...principal.ops, ...nuevas]) } : principal;
}

// La `creada` más alta de unas entradas, como «lo visto» del reloj del motor (con el tope de 24 h).
export function maxCreada(entradas, ahora) {
  let visto = 0;
  for (const e of entradas) visto = observar(visto, e && e.creada, ahora);
  return visto;
}

// Los grupos de envío (§5.5): dos operaciones que comparten una clave van en el mismo grupo (y por tanto en la misma
// transacción, en orden); grupos distintos no comparten ninguna, así que uno atascado no frena a los demás.
// `clavesDe(entrada)` da las claves de cada una (o null: esa entrada no entra en ningún grupo).
// Devuelve `[{ claves: [...] (ordenadas), entradas: [...] (en orden) }]`.
export function grupos(entradas, clavesDe) {
  const padre = new Map();
  const raiz = (k) => {
    let r = k;
    while (padre.get(r) !== r) r = padre.get(r);
    let x = k;
    while (padre.get(x) !== r) {
      const siguiente = padre.get(x);
      padre.set(x, r);
      x = siguiente;
    }
    return r;
  };
  const claves = entradas.map((e) => {
    const c = clavesDe(e);
    return Array.isArray(c) && c.length ? c : null;
  });
  for (const c of claves) if (c) for (const k of c) if (!padre.has(k)) padre.set(k, k);
  for (const c of claves) if (c) for (const k of c.slice(1)) padre.set(raiz(k), raiz(c[0]));
  const porRaiz = new Map();
  entradas.forEach((e, i) => {
    const c = claves[i];
    if (!c) return;
    const r = raiz(c[0]);
    if (!porRaiz.has(r)) porRaiz.set(r, { claves: new Set(), entradas: [] });
    const g = porRaiz.get(r);
    c.forEach((k) => g.claves.add(k));
    g.entradas.push(e);
  });
  return [...porRaiz.values()].map((g) => ({ claves: [...g.claves].sort(), entradas: g.entradas }));
}

// ¿Vuelve a `pendiente` esta confirmada? Si han pasado más de unos minutos desde que se confirmó y, aun así, la última
// foto del servidor de sus claves (que tiene que haber llegado **después** de que empezara a enviarse: sin conexión no se
// juzga con una foto vieja) sigue sin contenerla. `fotoDespues`: si esa foto ha llegado. Cuenta desde que empezó la
// transacción y no desde que se confirmó porque Firestore puede entregar la foto antes de resolver la transacción: si
// una copia anterior al motor escribe justo en medio, esa foto sería la última (revisión de S1a, S3).
export const desdeCuandoFoto = (e) => (esNumero(e && e.enviadaEn) ? e.enviadaEn : e && e.confirmadaEn);
export function debeRepender(entrada, ahora, fotoDespues) {
  return !!entrada && entrada.estado === CONFIRMADA && esNumero(entrada.confirmadaEn) && ahora - entrada.confirmadaEn >= VENTANA_CONFIRMADA_MS && !!fotoDespues;
}

// ---------- Lo que dice la cabecera ----------
// Qué cuenta la cabecera de la app sobre los cambios del motor (subtarea S1b; D-R4-3 y §5.4-§5.5 del diseño), a partir
// de `estado()` y `porEnviar()` del motor:
// - "sinGuardar" («Sin guardar»): hay cambios que **no van a salir solos**: apartados (§5.5), pendientes que esta copia
//   de la app no conoce (los dejó una versión más nueva en otra pestaña; esta no los sabe enviar), cambios que solo
//   están en la memoria de la pestaña porque la cola no cabe o `localStorage` no deja escribir (se perderían al cerrarla,
//   §5.4), o el envío parado por un ritmo anormal. Va primero: es lo único que pide que alguien haga algo;
// - "sinConexion" («Se guardará al volver la conexión», D-R4-3): hay cambios esperando y no hay conexión. Están a
//   salvo en el aparato (aunque se cierre la app) y saldrán solos;
// - "guardando" («Guardando…»): hay cambios esperando y hay conexión (saldrán en un segundo);
// - null: no hay nada pendiente (o el motor está cerrado o bloqueado, y la app enseña otra pantalla).
export function resumenParaCabecera(estado, porEnviar) {
  if (!estado || estado.cerrado || estado.bloqueado || estado.cuentaEliminada) return null;
  const esperan = esNumero(porEnviar) ? porEnviar : 0;
  const desconocidas = (estado.pendientes || 0) - esperan;
  if ((estado.apartadas || 0) > 0 || desconocidas > 0 || (estado.soloEnMemoria || 0) > 0 || estado.parado) return "sinGuardar";
  if (esperan === 0) return null;
  return estado.sinConexion ? "sinConexion" : "guardando";
}

// ---------- Ritmo ----------

// Cuánto hay que esperar desde el último envío de una clave antes del siguiente (§5.5): 1 s normalmente; 5 s si en el
// último minuto ya se ha enviado 10 veces; y 30 s si en los últimos 10 minutos se ha enviado 30 veces. Así un uso intenso
// (tachar la lista, un entreno) agrupa más cosas en cada envío sin frenarse (lo hecho se ve al momento y sale igual al
// ocultar la app), y un fallo que no deja de crear operaciones, por debajo del umbral de parada, se queda en unos 3
// envíos por minuto. La ventana larga hace falta porque con 5 s entre envíos no caben 30 en un minuto: medido solo en el
// último minuto, el escalón de 30 s no llegaría nunca (revisión de S1a, M1). `envios`: las horas de los envíos.
export const VENTANA_ENVIOS_MS = 10 * 60 * 1000;
export function esperaEntreEnvios(envios, ahora) {
  const lista = envios || [];
  if (lista.filter((t) => ahora - t < VENTANA_ENVIOS_MS).length >= 30) return 30000;
  if (lista.filter((t) => ahora - t < 60000).length >= 10) return 5000;
  return 1000;
}

// ¿Ritmo anormal sostenido? Más de 120 operaciones por minuto en cada uno de los tres últimos minutos. Ninguna persona
// apunta dos cosas por segundo durante tres minutos; un fallo que crea operaciones sin parar, sí.
export function ritmoAnormal(creaciones, ahora) {
  const cuenta = new Array(MINUTOS_DE_RITMO).fill(0);
  for (const t of creaciones || []) {
    const d = ahora - t;
    if (d >= 0 && d < MINUTOS_DE_RITMO * 60000) cuenta[Math.floor(d / 60000)]++;
  }
  return cuenta.every((n) => n > RITMO_MAXIMO_POR_MINUTO);
}

// La espera antes de reintentar tras `fallos` fallos seguidos (1, 2, 3...).
export function esperaReintento(fallos) {
  const i = Math.min(Math.max(1, fallos || 1), ESPERAS_REINTENTO_MS.length) - 1;
  return ESPERAS_REINTENTO_MS[i];
}

// ¿El servidor rechaza esto para siempre (reintentarlo daría lo mismo)? Las reglas (`permission-denied`), un documento
// demasiado grande (`invalid-argument`) y parecidos. Lo demás (sin conexión, el servidor no responde, la sesión que hay
// que renovar, el cupo) es pasajero y se reintenta. Los códigos son los del SDK de Firestore.
const PERMANENTES = ["permission-denied", "invalid-argument", "out-of-range", "unimplemented", "data-loss"];
export function esErrorPermanente(err) {
  return !!err && typeof err.code === "string" && PERMANENTES.includes(err.code.replace(/^firestore\//, ""));
}

// ---------- La carga inicial: reintentarla sola si ha fallado por la conexión ----------
// `motor.cargar` falla si la primera foto de una clave llega de la caché (sincro-motor.js, `errorSinConexion`): nunca se toma
// un «no existe» de la caché por una cuenta vacía (riesgo D1). Pero esa foto no siempre quiere decir «sin conexión» de verdad.
// Con el SDK de Firestore (12.17.1 y 12.19.0) y caché en memoria, una escucha nueva recibe primero la foto de la caché en dos casos:
// - **Al volver a entrar en la misma página** (cerrar sesión y entrar otra vez sin recargar), aunque haya red y el SDK no
//   esté fuera de línea: la caché en memoria aún tiene lo de la sesión anterior, y una escucha nueva da enseguida lo que
//   tenga ahí. Pasa **siempre**: la primera vuelta de la carga falla entera y la siguiente ya tiene las fotos del servidor (los
//   meses de comidas, que se piden cuando ha cargado data-v1, necesitan una vuelta más). Comprobado en un arnés con los
//   emuladores (revisión del arreglo de la carga inicial, ronda 2, M3).
// - **Si el SDK se declara fuera de línea** («Offline»), cosa que hace en cuanto falla **un solo intento** de abrir su
//   conexión de escucha mientras aún no la tiene establecida (al arrancar, o al reabrirla tras un cambio del token de la sesión
//   o de App Check), o si el servidor tarda más de 10 s en contestar. Entonces da a cada escucha que espera su primera foto una
//   de la caché, vacía, y vuelve a intentar conectar solo: el primer intento, enseguida, y si falla, al cabo de ~1, 1,5,
//   2,25 s… (cada uno con ±50 % al azar); en cuanto conecta, llegan las del servidor (`OnlineStateTracker` y
//   `ExponentialBackoff` del SDK; en el arnés, cortando la red 1,5 s al cargar).
// El 1-dic-2026, al iniciar sesión, la app enseñaba «No se han podido cargar tus datos · Reintentar» y, al pulsarlo, todo
// cargaba bien; al recargar, no volvía a pasar. Encaja con los dos casos (con el primero, si en esa ventana ya se había entrado
// antes). Es la primera impresión de una cuenta, o de quien cambia de cuenta.
//
// Por eso la carga inicial (`useCargaInicial`, ui/estado/datos.js, y la lectura de las firmas de «Antes de empezar»,
// auth-bootstrap.jsx) no enseña «Reintentar» al primer fallo de conexión: vuelve a pedir **solo lo que ha fallado** al cabo
// de 1, 2 y 4 s (unos 7 s en total, en los que caben unos cuatro intentos del SDK) y, si sigue fallando, entonces sí. Lo que
// protege la pantalla no cambia: nada se da por cargado sin la foto del servidor; solo se espera un poco más antes de rendirse.
// No se reintenta sola (devuelve null y sale «Reintentar», o la pantalla que toque, al momento):
// - si el navegador dice que no hay red (`enLinea` falso): esperar no lo arreglaría, y sin red se dice ya, como siempre;
// - si algún fallo no es de conexión: un documento ilegible, una versión más nueva (R12), la cuenta eliminada, la sesión
//   cerrada o un fallo del código no se arreglan esperando, y su pantalla tiene que salir ya;
// - después del tercer reintento (`intentos`: los que ya se han hecho en esta tanda, 0 en la primera vuelta).
// «De conexión» es el `unavailable` de Firestore: el del motor (`errorSinConexion`, con `sinConexion`), el de una escucha o una
// transacción que falla sin red, y el de `motorDeLaSesion` cuando no se ha podido arrancar el motor (ui/estado/motor.js: lo
// suele arreglar volver a pedir sus archivos).
export const ESPERAS_CARGA_MS = [1000, 2000, 4000];
export function esFalloDeConexion(err) {
  if (!err || typeof err !== "object" || err.ilegible || err.versionMayor || err.cuentaEliminada) return false;
  return err.sinConexion === true || (typeof err.code === "string" && err.code.replace(/^firestore\//, "") === "unavailable");
}
export function esperaAntesDeReintentarCarga(errores, intentos, { enLinea = true } = {}) {
  if (!enLinea || !Array.isArray(errores) || !errores.length) return null;
  if (!Number.isInteger(intentos) || intentos < 0 || intentos >= ESPERAS_CARGA_MS.length) return null;
  return errores.every(esFalloDeConexion) ? ESPERAS_CARGA_MS[intentos] : null;
}

// El bucle de una carga con sus reintentos solos (la regla de arriba), sin React ni navegador: todo le llega de fuera, como al
// motor su `entorno`, para que validacion/ lo pruebe con un reloj falso. Lo usan `useCargaInicial` y la lectura de las firmas.
// - `indices`: los cargadores de la primera vuelta; las siguientes piden solo los que han fallado en la anterior;
// - `cargar(indices)`: promesa con lo que da `Promise.allSettled` de esos cargadores, en el mismo orden;
// - `esperar(ms)`: promesa de true al cabo de `ms`, o de false si la espera se cancela;
// - `enLinea()`: lo que dice el navegador **en ese momento** (se pregunta en cada vuelta);
// - `sigue()`: false si esta tanda ya no vale (ha empezado otra, la app se ha desmontado, se ha cerrado la sesión). Se mira
//   tras cada carga y tras cada espera: entonces se para sin más, sin resultado y sin llamar a nada;
// - `alVuelta({ fallos, errores })`: tras cada vuelta que sigue valiendo (lo que ha fallado, para que «Reintentar» pida solo
//   eso, y sus errores);
// - `alReintentar({ fallos, total, ms })`: antes de cada espera (para el aviso informativo de la consola).
// Devuelve la última vuelta, `{ fallos, errores, ilegible }` (sin fallos: todo cargado), o null si se ha parado.
export async function cargarConReintentos({
  indices, cargar, esperar, enLinea = () => true, sigue = () => true, alVuelta = () => {}, alReintentar = () => {},
}) {
  let pendientes = [...indices];
  for (let intentos = 0; ; intentos++) {
    const resultados = await cargar(pendientes);
    if (!sigue()) return null;
    const fallos = [];
    const errores = [];
    pendientes.forEach((i, n) => {
      const r = resultados && resultados[n];
      if (r && r.status === "fulfilled") return;
      fallos.push(i);
      errores.push(r ? r.reason : new Error("Sin resultado del cargador"));
    });
    alVuelta({ fallos, errores });
    const ms = esperaAntesDeReintentarCarga(errores, intentos, { enLinea: enLinea() });
    if (ms === null) return { fallos, errores, ilegible: errores.some((e) => !!(e && e.ilegible)) };
    alReintentar({ fallos: fallos.length, total: pendientes.length, ms });
    if (!(await esperar(ms)) || !sigue()) return null;
    pendientes = fallos;
  }
}
