// ---------- Sincronización entre aparatos (R4): operaciones con nombre ----------
// Módulo de lógica pura (sin JSX, sin React, sin Firebase). Diseño: local/auditoria-2026-11/13-r4-diseno-sincronizacion.md,
// §5.1 (operaciones), §5.5 (lo que hace cada intento de la transacción) y §5.7 (lo que se ve y cuándo sale de la cola una
// operación confirmada). Resumen en documentacion/sincronizacion.md.
//
// La idea, con la analogía de WhatsApp: cada aparato ya no manda «la foto entera del cuaderno», sino **lo que ha hecho**
// («he apuntado 7 h de sueño hoy»), como un mensaje. Cada cosa que se puede hacer es una **operación con nombre**,
// registrada aquí con una función pura `aplicar(estados, args, ctx) → { estados, resultado }` que declara las claves que
// toca. El servidor (una transacción de Firestore) aplica cada mensaje sobre lo último que tiene, así que dos aparatos
// que cambian cosas distintas nunca se pisan.
//
// Reglas de toda operación (§5.1). Este módulo no puede comprobarlas todas; son responsabilidad de quien la escribe, y
// cada una necesita sus casos en validacion/:
// 1. **Determinista**: lo aleatorio, los ids, las fechas y las horas se deciden **al crearla** y viajan en `args`.
// 2. **Idempotente**: aplicarla dos veces da lo mismo que una (el SDK de Firestore repite una transacción cuya respuesta
//    se perdió). Se escribe como «pon» y «quita», con ids, nunca como «alterna».
// 3. **Crear y editar son distintas**: editar lleva solo los campos que la persona ha cambiado, cada uno con su sello.
// 4. **Cada dato que cambia lleva el sello de la operación** (sincro-sellos.js) y solo se cambia si la operación es más
//    nueva que el sello que tiene.
// 5. **Toda operación deja marca de lo que ha hecho** (un sello, también al quitar). Es lo que permite saber, mirando una
//    foto del servidor, si ya la contiene: si aplicarla otra vez no cambia nada, ya está (§5.7). `estrenarAspecto` no deja
//    sello: su marca es el propio muñeco que pone, que nada quita (logica/apariencia-operaciones.js, con el porqué).
// 6. **Respeta las versiones**: nunca baja una `version` y conserva los campos que no conoce.
// 7. **Nunca se quita ni cambia de significado**: la cola puede tener operaciones de otra versión de la app. Si hay que
//    cambiar una, se crea otra con otro nombre.
// 8. **No cambia lo que recibe** (el motor se lo da congelado: si lo intenta, salta un error y la operación se aparta).
//
// Los tres resultados (§5.1 y R3-M4 de la revisión del diseño), que no son lo mismo:
// - **aplicada**: ha cambiado algo;
// - **hecha** (ya hecha o superada): repetirla no cambia nada (el sello es el mismo o más nuevo, el id ya existe al
//   crear, lo que se quitaba ya no está). Pasa tras una respuesta perdida y sale **en silencio**;
// - **descartada**: se quería **editar algo que de verdad ya no existe** (un plato borrado en el otro aparato). Solo esta
//   lleva el aviso de D-R4-2 («se borró en el otro aparato»). Si una respuesta perdida se contara como descartada,
//   saldría un aviso falso.
// Además, una operación que esta copia de la app no conoce, que lanza un error, que el servidor rechaza para siempre o
// que es más vieja que la poda de sellos **se aparta** (§5.5): no se aplica ni se envía, se guarda y se avisa.

import { congelar, iguales, PODA_MS, podarSellos, selloMaximo, compararSellos } from "sincro-sellos";

export const APLICADA = "aplicada";
export const HECHA = "hecha";
export const DESCARTADA = "descartada";
// Un cuarto resultado, **solo para las operaciones directas** (`motor.directa`, subtarea S3; las que leen todos los meses
// del entreno): «no he escrito nada porque me falta leer algo; repíteme con estas claves». Pasa cuando otro aparato crea un
// mes justo mientras se rehace el índice: la operación lleva sus claves decididas al crearla, y Firestore, al repetir la
// transacción, vuelve a leer esas mismas, no el mes nuevo. Una operación de la cola no puede darlo (se aparta): la cola no
// sabría con qué repetirla.
export const REPETIR = "repetir";
const RESULTADOS = [APLICADA, HECHA, DESCARTADA, REPETIR];

// Por qué se aparta una operación (lo guarda la cola en `motivo`).
export const MOTIVOS = Object.freeze({
  DESCONOCIDA: "desconocida", // esta copia de la app no la conoce (la dejó una más nueva y se volvió atrás)
  LANZA: "lanza", //             lanza un error al aplicarla (un fallo del código)
  RECHAZADA: "rechazada", //     el servidor la rechaza siempre (reglas, tamaño): se ha enviado sola para saberlo
  VIEJA: "vieja", //             es más vieja que la poda de sellos (400 días): aplicarla podría ganar a algo podado
  MAL_FORMADA: "malFormada", //  la entrada de la cola no tiene nombre o `creada` (no debería pasar nunca)
});

const textoError = (e) => String((e && (e.message || e.code)) || e).slice(0, 300);

// ---------- El registro ----------

// Las claves que lleva el motor y las operaciones que sabe hacer esta copia de la app.
// - `claves`: `{ "<clave>": definición }`; `patrones`: `[{ patron: RegExp, def }]` para las que se forman con una
//   plantilla (los meses del entreno, desde S3). El patrón tiene que ir anclado (`^…$`) y con el prefijo de la clave: con
//   `test` sin anclar, cualquier clave que lo contuviera sería del motor. Una definición de clave lleva:
//   - `migrar(guardado, clave)`: lo leído (ya como JSON, nunca `null`) en la forma de hoy. **Determinista** (§5.6: la
//     pantalla y la transacción tienen que dar lo mismo; un id que falte se deriva del contenido, nunca con `uid()`).
//     Si encuentra una versión mayor, lanza el error de logica/versiones.js (`exigirVersionConocida`). La clave hace falta
//     en las de plantilla (un mes del entreno lleva su mes dentro); las demás no la usan;
//   - opcionales: `podar(valor, ahora)` (por defecto, `podarSellos`) y `selloMaximo(valor, ahora)` (por defecto, el de
//     `_sellos`), para las claves que guardan sus marcas en otro sitio (los menús, desde S4: dentro de cada hueco); y
//     `siIlegible()`: lo que vale la clave si lo guardado no es JSON o no es un documento, en vez de «ilegible» (los menús:
//     una lista vacía; `leerDocumento`, abajo). El valor de una clave puede ser un objeto o una **lista** (los menús).
// - `operaciones`: `{ "<nombre>": { claves(args), aplicar(estados, args, ctx), datos?(args) } }`:
//   - `claves(args)`: las claves que toca (una o varias). Se vuelve a calcular siempre con el código de esta copia: la
//     lista que guarda la cola es solo una pista (una operación de antes de S5 podría ir a otra clave);
//   - `aplicar(estados, args, ctx)`: `estados` trae `{ clave: valor | null }` (null = el documento no existe), y `ctx`,
//     `{ id, creada, ahora }`. Devuelve `{ resultado, estados? }` con solo las claves que cambia;
//   - `datos(args)` (opcional): los datos que pone, como textos únicos («clave|ruta»). Solo para las operaciones «pon» o
//     «editar», cuyo efecto no depende de nada más que esos datos: una nueva que cubre todos los de otra pendiente la
//     sustituye en la cola (compactar, §5.4). Sin `datos`, nunca se compacta;
//   - `sinCargar: true` (opcional, subtarea S3): se puede hacer aunque alguna de sus claves **de plantilla** no se haya
//     podido cargar todavía (terminar un entreno sin conexión el día 1, con el mes nuevo sin leer). Solo para las que
//     **crean** y que, sobre un documento que no existe, siempre se aplican (nunca «hecha» ni «descartada»). Mientras esa
//     clave no tenga foto del servidor es **provisional**: en lo que se ve cuenta como «no existe», pero solo para estas
//     operaciones (sincro-motor.js, `hacer` y `recalcular`; diseño de S3, §2.2);
//   - `soloDirecta: true` (opcional, S3): solo se hace con `motor.directa`, en una transacción en el momento y con conexión,
//     nunca por la cola (las que leen todos los meses del entreno: no caben en la cola ni se pueden enseñar antes de
//     hacerlas). `hacer` las rechaza.
export function crearRegistro({ claves = {}, patrones = [], operaciones = {} } = {}) {
  const exactas = new Map(Object.entries(claves));
  for (const [clave, def] of exactas) {
    if (!def || typeof def.migrar !== "function") throw new Error(`La clave ${clave} del motor no tiene migrar()`);
  }
  for (const p of patrones) {
    if (!p || !(p.patron instanceof RegExp) || !p.def || typeof p.def.migrar !== "function") throw new Error("Patrón de clave del motor mal formado");
  }
  const ops = new Map(Object.entries(operaciones));
  for (const [nombre, def] of ops) {
    if (!def || typeof def.claves !== "function" || typeof def.aplicar !== "function") throw new Error(`La operación ${nombre} no tiene claves() y aplicar()`);
  }
  const definicionClave = (clave) => {
    if (typeof clave !== "string") return null;
    if (exactas.has(clave)) return exactas.get(clave);
    const p = patrones.find((x) => x.patron.test(clave));
    return p ? p.def : null;
  };
  const esDePatron = (clave) => typeof clave === "string" && !exactas.has(clave) && patrones.some((x) => x.patron.test(clave));
  const operacion = (nombre) => (typeof nombre === "string" && ops.has(nombre) ? ops.get(nombre) : null);
  return Object.freeze({
    clave: definicionClave,
    operacion,
    // Las claves que se escuchan desde el principio. Las de un patrón se escuchan mientras alguien las usa o la cola tiene
    // entradas suyas (sincro-motor.js, `clavesAEscuchar`).
    clavesFijas: () => [...exactas.keys()],
    esDePatron,
    // Las claves que toca una entrada de la cola según el código de esta copia, sin repetir; null si no se puede saber
    // (operación desconocida, `claves()` que lanza o que devuelve una clave que el motor no lleva).
    clavesDe(entrada) {
      const def = entrada && operacion(entrada.op);
      if (!def) return null;
      try {
        const lista = def.claves(entrada.args);
        if (!Array.isArray(lista) || !lista.length) return null;
        const unicas = [...new Set(lista)];
        return unicas.every((c) => definicionClave(c)) ? unicas : null;
      } catch (e) {
        return null;
      }
    },
    // Los datos que pone una entrada (para compactar), o null.
    datosDe(entrada) {
      const def = entrada && operacion(entrada.op);
      if (!def || typeof def.datos !== "function") return null;
      try {
        const lista = def.datos(entrada.args);
        return Array.isArray(lista) && lista.every((d) => typeof d === "string") ? lista : null;
      } catch (e) {
        return null;
      }
    },
  });
}

// ---------- Errores con nombre ----------

// Una clave que existía (en una foto del servidor o en una lectura de esta sesión) y ahora el servidor dice que no
// existe: ninguna parte de la app borra claves, así que es una cuenta eliminada (en otro aparato). No es «empezar de
// cero»: se para el envío para no volver a crear documentos en una cuenta borrada (§5.7 y §5.8).
export function errorCuentaEliminada(clave) {
  const e = new Error(`La clave ${clave} ya no existe en el servidor: la cuenta parece eliminada.`);
  e.cuentaEliminada = true;
  e.clave = clave;
  return e;
}

// Un documento que no se puede leer (JSON roto, o una migración que falla): es un error, nunca un documento vacío
// (§5.7), igual que en la carga de hoy (`error.ilegible`, documentacion/datos.md).
export function errorIlegible(clave, causa) {
  const e = new Error(`No se puede leer ${clave}: ${textoError(causa)}`);
  e.ilegible = true;
  e.clave = clave;
  return e;
}

// Lo guardado en una clave (el texto del campo `value`), en la forma de hoy: lo usan la escucha y cada intento de la
// transacción, con la misma migración, para que la pantalla y el servidor partan de lo mismo. Una versión mayor se
// deja pasar tal cual (es el error de logica/versiones.js, que bloquea la app); cualquier otro fallo es «ilegible».
// Una clave con `siIlegible` en su definición (los menús, desde S4: diseño de S4, §6) no da «ilegible» si el texto no es
// JSON o no es un objeto ni una lista: se usa lo que devuelve `siIlegible()`, en la escucha, en cada intento de la
// transacción y en `leer` (los tres pasan por aquí), así que la pantalla y el servidor parten de lo mismo. Es lo que hacía
// la app con un menú dañado antes del motor: lo ignoraba (no hay nada que proteger en él) en vez de bloquear la app entera.
// Una versión mayor sigue bloqueando (la ve `migrar`), y un fallo de `migrar` sigue siendo «ilegible».
export function leerDocumento(def, clave, texto) {
  const tolera = def && typeof def.siIlegible === "function";
  let valor;
  try {
    valor = JSON.parse(texto);
  } catch (e) {
    if (tolera) return def.siIlegible();
    throw errorIlegible(clave, e);
  }
  if (valor === null || typeof valor !== "object") {
    if (tolera) return def.siIlegible();
    throw errorIlegible(clave, "no es un documento");
  }
  try {
    return def.migrar(valor, clave);
  } catch (e) {
    if (e && e.versionMayor) throw e;
    throw errorIlegible(clave, e);
  }
}

// La hora más alta de las marcas de un documento que este aparato puede adoptar en su reloj.
export function maxSelloDe(def, valor, ahora) {
  return def && typeof def.selloMaximo === "function" ? def.selloMaximo(valor, ahora) : selloMaximo(valor, ahora);
}

// El orden de las operaciones es el de su `creada` (y su id, si empatan): el reloj del motor hace que sea el orden en
// que se hicieron en este aparato, también entre pestañas. Copia ordenada, sin tocar la lista.
export function ordenar(entradas) {
  return entradas.map((e, i) => [e, i]).sort((a, b) => compararSellos([a[0].creada, a[0].id], [b[0].creada, b[0].id]) || a[1] - b[1]).map((x) => x[0]);
}

// ---------- Aplicar ----------

// Aplica una entrada de la cola (`{ id, op, args, creada }`) sobre `estados` (`{ clave: valor | null }`, congelados).
// Devuelve una de estas formas:
// - `{ estados, resultado }`: `estados` es el mismo objeto si no ha cambiado nada (y entonces el resultado nunca es
//   «aplicada»: una operación que dice «aplicada» sin cambiar nada cuenta como «hecha»);
// - `{ faltan: true }`: alguna de sus claves no está en `estados` (no se ha cargado; solo pasa al calcular lo que se ve);
// - `{ apartar: motivo, error? }`: no se puede aplicar (desconocida, vieja, lanza...).
// Con `directa` (la llama `motor.directa`, sin la cola), una operación `soloDirecta` se aplica y puede dar «repetir»
// (`{ estados, resultado: "repetir", repetir: [claves] }`); sin él, las dos cosas son un fallo del código y se aparta.
export function aplicarOperacion(registro, entrada, estados, ahora, { directa = false } = {}) {
  const def = registro.operacion(entrada && entrada.op);
  if (!def) return { apartar: MOTIVOS.DESCONOCIDA };
  if (typeof entrada.creada !== "number" || !Number.isFinite(entrada.creada) || typeof entrada.id !== "string") {
    return { apartar: MOTIVOS.MAL_FORMADA };
  }
  if (!!def.soloDirecta !== directa) return { apartar: MOTIVOS.LANZA, error: def.soloDirecta ? "solo se puede hacer directa, nunca por la cola" : "no es una operación directa" };
  if (entrada.creada < ahora - PODA_MS) return { apartar: MOTIVOS.VIEJA };
  const claves = registro.clavesDe(entrada);
  if (!claves) return { apartar: MOTIVOS.LANZA, error: "no se han podido calcular sus claves" };
  const suyas = {};
  for (const c of claves) {
    if (!Object.prototype.hasOwnProperty.call(estados, c)) return { faltan: true };
    suyas[c] = estados[c];
  }
  const ctx = Object.freeze({ id: entrada.id, creada: entrada.creada, ahora });
  let r;
  try {
    r = def.aplicar(Object.freeze(suyas), entrada.args, ctx);
  } catch (e) {
    return { apartar: MOTIVOS.LANZA, error: textoError(e) };
  }
  if (!r || !RESULTADOS.includes(r.resultado)) return { apartar: MOTIVOS.LANZA, error: "no devuelve un resultado conocido" };
  if (r.resultado === REPETIR) {
    if (!directa) return { apartar: MOTIVOS.LANZA, error: "solo una operación directa puede pedir que se repita" };
    const repetir = Array.isArray(r.repetir) ? [...new Set(r.repetir)].filter((c) => typeof c === "string") : [];
    if (!repetir.length || repetir.some((c) => !registro.clave(c))) return { apartar: MOTIVOS.LANZA, error: "pide repetir sin decir con qué claves" };
    return { estados, resultado: REPETIR, repetir };
  }
  if (r.resultado !== APLICADA) return { estados, resultado: r.resultado };
  const nuevos = r.estados && typeof r.estados === "object" ? r.estados : {};
  let fuera = null;
  for (const [c, v] of Object.entries(nuevos)) {
    if (!claves.includes(c)) return { apartar: MOTIVOS.LANZA, error: `cambia ${c}, que no está entre sus claves` };
    // Ninguna parte de la app borra una clave de la nube: una operación tampoco puede dejar un documento en null.
    if (!v || typeof v !== "object") return { apartar: MOTIVOS.LANZA, error: `deja ${c} sin documento` };
    if (v === estados[c] || iguales(v, estados[c])) continue;
    if (!fuera) fuera = { ...estados };
    fuera[c] = congelar(v);
  }
  return fuera ? { estados: fuera, resultado: APLICADA } : { estados, resultado: HECHA };
}

// Lo que hace cada intento de la transacción de un grupo (§5.5), sin Firebase: el motor lo llama dentro de
// `runTransaction` con lo que se acaba de leer del servidor. Firestore puede repetirlo entero (hasta 5 veces), así que no
// cambia nada fuera: todo lo que decide va en lo que devuelve.
// - `leidos`: `{ clave: texto | null }` (null = no existe), de todas las `claves` del grupo;
// - `entradas`: las operaciones del grupo, en orden;
// - `existian`: las claves que este aparato sabe que existían. Si una de ellas no existe, lanza `errorCuentaEliminada`
//   y no se escribe nada.
// Pasos: (la versión y la pausa de «Eliminar cuenta» ya las ha mirado protegerVersiones al leer, en logica/versiones.js)
// migra lo leído (un JSON roto lanza `errorIlegible`), aplica las operaciones en orden y devuelve:
// - `escribir`: `{ clave: texto }` solo de las claves que han cambiado, con los sellos viejos podados;
// - `resultados`: `{ id: "aplicada" | "hecha" | "descartada" }`;
// - `apartar`: `[{ id, motivo, error }]`, las que no se han podido aplicar (las demás siguen: una operación rota no
//   frena a las de detrás);
// - `existentes`: las claves que existían al leer; `vistoMax`: la hora más alta de sus sellos (para el reloj del motor);
// - `repetir`: `{ id: [claves] }`, solo con `directa` (una operación directa que pide repetirse con más claves; S3).
export function aplicarGrupo({ registro, leidos, claves, entradas, ahora, existian = new Set(), directa = false }) {
  const iniciales = {};
  const existentes = [];
  let vistoMax = 0;
  for (const clave of claves) {
    const def = registro.clave(clave);
    if (!def) throw new Error(`La clave ${clave} no la lleva el motor`);
    const texto = leidos[clave];
    if (texto === null || texto === undefined) {
      if (existian.has(clave)) throw errorCuentaEliminada(clave);
      iniciales[clave] = null;
      continue;
    }
    iniciales[clave] = congelar(leerDocumento(def, clave, texto));
    existentes.push(clave);
    vistoMax = Math.max(vistoMax, maxSelloDe(def, iniciales[clave], ahora));
  }
  let estados = iniciales;
  const resultados = {};
  const apartar = [];
  const repetir = {};
  for (const entrada of entradas) {
    const r = aplicarOperacion(registro, entrada, estados, ahora, { directa });
    if (r.apartar || r.faltan) {
      apartar.push({ id: entrada.id, motivo: r.apartar || MOTIVOS.LANZA, error: r.error || (r.faltan ? "toca una clave fuera de su grupo" : null) });
      continue;
    }
    resultados[entrada.id] = r.resultado;
    if (r.resultado === REPETIR) repetir[entrada.id] = r.repetir;
    estados = r.estados;
  }
  const escribir = {};
  for (const clave of claves) {
    const fin = estados[clave];
    if (fin === null || fin === iniciales[clave] || iguales(fin, iniciales[clave])) continue;
    const def = registro.clave(clave);
    const podado = typeof def.podar === "function" ? def.podar(fin, ahora) : podarSellos(fin, ahora);
    // Si lo único que cambiaba se lo lleva la poda (un sello que ya cae fuera de su ventana), no se escribe: el documento
    // quedaría igual, y una confirmada que espera la foto de lo que escribió (sincro-motor.js) podría quedarse esperando una
    // foto que no llega (S3a, M1 de su revisión).
    if (iguales(podado, iniciales[clave])) continue;
    escribir[clave] = JSON.stringify(podado);
  }
  return { escribir, resultados, apartar, existentes, vistoMax, repetir };
}

// Lo que se ve (§5.7): la base (lo último que ha dicho el servidor de cada clave, ya migrado) con las operaciones de la
// cola aplicadas encima, en orden. Las que no se pueden aplicar se devuelven en `apartar` (el motor las aparta); las que
// tocan una clave aún sin cargar se saltan. Una descartada (lo que editaba ya no existe) simplemente no cambia nada: el
// aviso sale cuando el servidor lo confirme.
// `provisionales` (S3, diseño de S3 §2.2): claves de plantilla que aún no tienen foto del servidor pero sí operaciones
// `sinCargar` en la cola (un entreno terminado sin conexión en un mes que no se había podido leer). Van en `base` como
// `null` («no existe»), pero **solo para esas operaciones**: las demás que las tocan se saltan, como con una clave sin
// cargar, porque aplicarlas sobre un documento inventado daría algo que no es. Y nada se aparta por lo que pase sobre una
// provisional: sobre la de verdad podría ir bien.
export function vistaDe({ registro, base, entradas, ahora, provisionales = null }) {
  let estados = base;
  const apartar = [];
  for (const entrada of entradas) {
    let tocaProvisional = false;
    if (provisionales && provisionales.size) {
      const claves = registro.clavesDe(entrada) || [];
      tocaProvisional = claves.some((c) => provisionales.has(c));
      const def = registro.operacion(entrada && entrada.op);
      if (tocaProvisional && !(def && def.sinCargar)) continue;
    }
    const r = aplicarOperacion(registro, entrada, estados, ahora);
    if (r.faltan) continue;
    if (r.apartar) {
      if (!tocaProvisional) apartar.push({ id: entrada.id, motivo: r.apartar, error: r.error || null });
      continue;
    }
    estados = r.estados;
  }
  return { valores: estados, apartar };
}

// Las operaciones confirmadas (ya están en el servidor, pero quizá aún no en la foto que tiene este aparato) que pueden
// salir de la cola (§5.7 y R3-M2): las que, aplicadas sobre la última foto del servidor, **ya no cambian nada**. Esa sola
// prueba cubre los tres casos: la foto ya las contiene, algo más nuevo las ha superado, o lo que tocaban ya no existe.
// Funciona porque toda operación deja marca de lo que ha hecho: una que aún no está en la foto cambia algo, al menos su
// sello. Se aplican acumuladas, en orden: si dos confirmadas dependen una de otra (crear un plato y luego editarlo) y la
// foto aún no tiene ninguna, la segunda se mira sobre la primera ya aplicada; si no, saldría antes de tiempo y la
// pantalla iría un momento hacia atrás. Las que no se pueden aplicar (ya están en el servidor) también salen, salvo las
// que esta copia de la app no conoce: no puede saber si la foto ya las contiene, así que las deja para la pestaña que sí
// las conoce (revisión de S1a, I1).
export function confirmadasQueSalen({ registro, base, entradas, ahora }) {
  let estados = base;
  const salen = [];
  for (const entrada of entradas) {
    const r = aplicarOperacion(registro, entrada, estados, ahora);
    if (r.faltan || r.apartar === MOTIVOS.DESCONOCIDA) continue;
    if (r.apartar || r.estados === estados) {
      salen.push(entrada.id);
      continue;
    }
    estados = r.estados;
  }
  return salen;
}
