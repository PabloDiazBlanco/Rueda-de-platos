// ---------- Sincronización entre aparatos (R4): el motor ----------
// Diseño: local/auditoria-2026-11/13-r4-diseno-sincronizacion.md (versión 3.1, aprobado por Pablo el 19-nov-2026), §5.
// Resumen para quien toque el código: documentacion/sincronizacion.md.
//
// Hasta ahora cada aparato guardaba **la foto entera del cuaderno** (`window.storage.set` del documento completo), y el
// último en guardar borraba lo que había apuntado el otro. El motor lo cambia por el modelo de WhatsApp:
// - cada cambio es una **operación con nombre** (sincro-operaciones.js) que espera en una **cola del aparato**
//   (sincro-cola.js), guardada en `localStorage`, aunque se cierre la app;
// - las operaciones salen en una **transacción por grupo de claves**: Firestore lee lo último del servidor, el motor
//   aplica encima las operaciones y escribe solo lo que ha cambiado; si otro aparato escribe a la vez, Firestore lo
//   repite sobre lo nuevo, así que no se pisa nada;
// - cada aparato **escucha en vivo** (`onSnapshot`) sus claves, y lo que se ve es lo último que ha dicho el servidor
//   con lo que aún está en la cola aplicado encima;
// - si dos aparatos cambian el mismo dato, gana el cambio **hecho** más tarde (sellos, sincro-sellos.js).
//
// Este módulo es el que tiene entrada y salida (Firestore, `localStorage`, cerrojos entre pestañas, temporizadores,
// eventos del navegador), pero no toca nada global: todo le llega en `nube` y `entorno`, así que validacion/ lo prueba
// entero con una nube falsa y dos «aparatos» en memoria (como `protegerVersiones` en logica/versiones.js).
// auth-bootstrap.jsx lo crea al entrar en la app, con la nube de verdad (`window.storage`, que ya tiene `transaccion` y
// `escuchar`) y `entornoDelNavegador` (abajo).
//
// **Qué claves lleva**: el motor se hizo en la subtarea S1a sin ninguna; desde S1b lleva el sueño, los pasos y los
// favoritos de los informes (logica/cuerpo-diario.js), el piloto en producción, y desde S2, los datos principales
// (`data-v1`, logica/datos-operaciones.js); el registro de la app, en logica/sincro-registro.js. El entreno entra en S3;
// menús y despensa, en S4 (§6 del diseño). Mientras tanto, cada clave va por uno de los dos caminos (el motor o
// `window.storage.set` de siempre), nunca por los dos.
//
// Cómo se usa (desde un hook de ui/estado/; el primero es ui/estado/cuerpo.js):
//   const motor = window.motor;
//   const diario = await motor.cargar(CLAVE);           // espera la primera foto del servidor (como el getDoc de hoy)
//   const quitar = motor.suscribir(CLAVE, setDiario);   // cada vez que cambia lo que se ve
//   const { resultado } = motor.hacer("ponerNoche", { fecha, horas, calidad });   // se ve al momento
//   motor.suscribirEstado(fn);                           // pendientes, apartadas, sin conexión... (la cabecera)
//   motor.porEnviar(), motor.sinGuardar(), motor.esperarEnvio()   // cerrar sesión y «Descargar mis datos»
// y, para las claves con plantilla (los meses del entreno, desde S3; diseño en
// local/auditoria-2026-11/15-r4-s3-entreno.md, §2):
//   const soltar = motor.usar(claveMes);                // se escucha mientras alguien la use (o tenga cambios en la cola)
//   await motor.cargar(claveMes); …; soltar();
//   const { valores, incompletas } = await motor.leer([...meses]);   // una vez, sin quedarse escuchando
//   const { resultado } = await motor.directa("recalcularIndice", { … });   // ahora, en una transacción, sin la cola
// y `alAviso` (al crearlo) recibe `{ tipo: "descartada", op, args }` cuando se descarta una operación porque lo que
// editaba ya no existe (aviso de D-R4-2), la descarte el servidor o la descarte `hacer` aquí mismo.

import { congelar, iguales, observar, siguienteCreada } from "sincro-sellos";
import {
  APLICADA, HECHA, DESCARTADA, REPETIR, MOTIVOS, aplicarOperacion, aplicarGrupo, vistaDe, confirmadasQueSalen, leerDocumento,
  maxSelloDe, ordenar, errorCuentaEliminada,
} from "sincro-operaciones";
import {
  PENDIENTE, CONFIRMADA, APARTADA, claveCola, claveColaPestana, claveColaIlegible, pestanaDeClave, colaVacia, leerCola,
  textoCola, cabeEnPresupuesto, cubre, anadir, marcar, reanudarApartadas, fusionarColas, maxCreada, grupos, debeRepender,
  esperaEntreEnvios, ritmoAnormal, esperaReintento, esErrorPermanente, desdeCuandoFoto, ESPERA_AGRUPAR_MS, ADOPTAR_TRAS_MS, VENTANA_ENVIOS_MS,
} from "sincro-cola";
import { errorVersionMayor } from "versiones";

// Si otra pestaña tiene el cerrojo de enviar, esta vuelve a mirar al cabo de este rato (por si la otra ya terminó).
const ESPERA_OTRA_PESTANA_MS = 2000;
// Agrupar toques seguidos (~1 s tras el último, ESPERA_AGRUPAR_MS) nunca retrasa un envío más de esto desde el primero.
const ESPERA_MAXIMA_AGRUPAR_MS = 5000;
// Una escucha que falla se vuelve a abrir con espera creciente (como el premium tras R10, auth-bootstrap.jsx).
const ESPERAS_ESCUCHA_MS = [5000, 15000, 30000, 60000];
// Cada cuánto se repasan las confirmadas sin foto nueva (la ventana de §5.7), y el latido de la cola de respaldo.
const REPASO_MS = 60 * 1000;
// Tras ver una cuenta que parece eliminada, cada cuánto se vuelve a preguntar a Authentication.
const ESPERA_COMPROBAR_CUENTA_MS = 60 * 1000;

const esNumero = (x) => typeof x === "number" && Number.isFinite(x);
const textoError = (e) => (e && (e.code || e.message)) || e;
const copiaJSON = (x) => (x === undefined ? null : JSON.parse(JSON.stringify(x)));

// Un error de «sin conexión» para la carga (la primera foto ha llegado de la caché): para useCargaInicial es lo mismo
// que el getDoc que falla hoy sin red, y enseña «Reintentar» (§5.7: abrir sin conexión sigue como hoy, D-R4-8).
function errorSinConexion(clave) {
  const e = new Error(`Sin conexión: no se ha podido leer ${clave} del servidor.`);
  e.code = "unavailable";
  e.sinConexion = true;
  return e;
}

// El motor ya no está (se ha cerrado la sesión). Con su marca, `cerrado`, para que el registro de errores no cuente como un
// fallo lo que la app pedía aún mientras se cerraba (una carga a medias).
function errorCerrado(texto = "El motor de sincronización está cerrado") {
  const e = new Error(texto);
  e.cerrado = true;
  return e;
}

// Crea el motor de una cuenta. Hay que llamar a `iniciar()` para que empiece a escuchar y a enviar.
// - `uid`: la cuenta (va en el nombre de la cola y de los cerrojos);
// - `nube`: el almacén protegido (`transaccion`, `escuchar`, `bloquearPorVersion`), o una función que lo devuelve (la
//   app pasa `() => window.storage`, para que «Eliminar cuenta», que cambia window.storage por una copia bloqueada, lo
//   bloquee también aquí);
// - `registro`: las claves y operaciones (sincro-operaciones.js, `crearRegistro`);
// - `entorno`: `{ ahora, programar, almacenLocal, cerrojos, alCambiarAlmacen, alOcultar, alVolver, consola, idPestana,
//   aleatorio }` (entornoDelNavegador, abajo, o uno falso en validacion/);
// - `comprobarCuenta()`: promesa de "existe" | "no-existe" | "no-se-sabe" (Authentication; §5.8);
// - `alAviso(aviso)`: avisos para la app (`descartada`, `cuentaEliminada`, `cuentaNoExiste`, `parado`);
// - `alError(codigo, error, { operacion })`: lo que ha fallado, para el registro de errores (logica/registro-errores.js, que
//   decide si se manda y qué: aquí solo se dice). Va al lado de cada `avisar(…)`, que sigue siendo lo que se ve en la
//   consola. De una operación, solo el nombre, nunca lo que lleva.
export function crearMotor({ uid, nube, registro, entorno, comprobarCuenta = null, alAviso = () => {}, alError = () => {} }) {
  if (!uid || !registro || !entorno) throw new Error("crearMotor necesita uid, registro y entorno");
  const ent = entorno;
  const obtenerNube = typeof nube === "function" ? nube : () => nube;
  const consola = ent.consola || console;
  const cerrojos = ent.cerrojos || null;
  // Con cerrojos, una cola para todas las pestañas; sin ellos, una por pestaña (la de respaldo, sincro-cola.js).
  const claveC = cerrojos ? claveCola(uid) : claveColaPestana(ent.idPestana || "p", uid);
  const NOMBRE_COLA = `fooddraft:cola:${uid}`;
  const NOMBRE_ENVIO = `fooddraft:envio:${uid}`;
  const ahora = () => ent.ahora();
  const avisar = (...args) => {
    try {
      consola.warn(...args);
    } catch (e) {
      // sin consola no hay a quién avisar
    }
  };
  const apuntarError = (codigo, error, operacion) => {
    try {
      alError(codigo, error, { operacion });
    } catch (e) {
      // contar un fallo no puede ser otro fallo
    }
  };
  const avisarApp = (aviso) => {
    try {
      alAviso(aviso);
    } catch (e) {
      // quien escucha los avisos no puede romper el motor
    }
  };

  // ---- Estado ----
  let vivo = true; //            false tras cerrar(): nada de lo que llegue tarde toca nada
  let iniciado = false;
  let escuchando = false; //     false mientras «Eliminar cuenta» ha parado las escuchas
  let bloqueo = null; //         datos (o cola) de una versión más nueva: ni se envía ni se escucha (R12)
  let cuentaEliminada = false; // una clave que existía ya no existe en el servidor (§5.7)
  let vecesExiste = 0; //        las que Authentication ha dicho después que la cuenta sigue ahí (comprobarSiExiste)
  let parado = false; //         ritmo anormal sostenido (§5.5)
  let sinConexion = false;
  let avisoSinSitio = false;
  let cola = colaVacia(); //     lo último leído de la cola compartida
  let memoria = []; //           entradas que no caben en `localStorage` (solo esta pestaña las tiene)
  let locales = []; //           creadas aquí que aún esperan el cerrojo para guardarse (milisegundos)
  let visto = 0; //              el reloj del motor: lo más alto visto (sincro-sellos.js)
  const base = new Map(); //     clave → { valor } de la última foto del servidor (o { error, valor })
  const existio = new Set(); //  claves que el servidor ha dicho que existen en esta sesión (fotos, transacciones, lecturas)
  const existioEnFoto = new Set(); // las que ha enseñado existiendo una foto del servidor: las que cuentan en una foto (alFoto)
  const fotoEn = new Map(); //   clave → hora de la última foto del servidor
  const enCache = new Set(); //  claves cuya última foto ha sido de la caché (sin conexión)
  const escuchas = new Map(); // clave → { quitar }
  const reintentosEscucha = new Map(); // clave → { fallos, cancelar }
  const usos = new Map(); //     clave de plantilla → cuántos la están usando (`usar`)
  const cargas = new Map(); //   clave → [{ resolver, rechazar }]
  let valores = new Map(); //    lo que se ve
  const suscriptores = new Map();
  const suscriptoresEstado = new Set();
  let ultimoEstado = "";
  const enVuelo = new Set(); //  claves con una transacción en marcha
  const fallos = new Map(); //   clave → fallos pasajeros seguidos
  const esperaHasta = new Map(); // clave → no reintentar antes de
  const envios = new Map(); //   clave → horas de sus últimos envíos (últimos 10 minutos)
  const aislar = new Set(); //   ids que se envían de una en una para saber cuál rechaza el servidor
  const cambiando = new Set(); // ids con un cambio de estado ya pedido (para no pedirlo dos veces)
  let creaciones = [];
  let temporizadorEnvio = null;
  let temporizadorRepaso = null;
  let temporizadorCuenta = null;
  let enviando = false;
  let otraVuelta = false;
  let forzarSiguiente = false;
  const quitarEventos = [];

  // ---- Cerrojos ----
  // `navigator.locks.request(nombre, opciones, fn)`: el cerrojo dura lo que tarda la promesa de `fn`. Con `siLibre`, si
  // otra pestaña lo tiene, `fn` recibe `false` en vez de esperar. Sin cerrojos (cola de respaldo), cada pestaña tiene
  // su propia cola y no hay con quién competir.
  function conCerrojo(nombre, fn, { siLibre = false } = {}) {
    if (!cerrojos) return Promise.resolve().then(() => fn(true));
    try {
      return Promise.resolve(cerrojos.request(nombre, siLibre ? { ifAvailable: true } : {}, (lock) => fn(siLibre ? !!lock : true)));
    } catch (e) {
      return Promise.resolve().then(() => fn(true));
    }
  }

  // ---- La cola en localStorage ----
  function leerTexto(clave) {
    try {
      return ent.almacenLocal ? ent.almacenLocal.getItem(clave) : null;
    } catch (e) {
      return null;
    }
  }
  // Lee la cola guardada. Si es de una versión más nueva de la app, bloquea (R12) y devuelve null. Si no se puede leer
  // y `arreglar` (solo con el cerrojo), la guarda aparte (`claveColaIlegible`) en vez de escribir encima.
  function leerGuardada({ arreglar = false } = {}) {
    const texto = leerTexto(claveC);
    const r = leerCola(texto);
    if (r.versionMayor) {
      bloquearPorVersion({ clave: claveC, guardada: r.versionMayor.guardada, conocida: r.versionMayor.conocida });
      return null;
    }
    if (r.ilegible && arreglar) {
      avisar("La cola de cambios sin enviar de este aparato no se puede leer: se guarda aparte y se empieza otra.");
      apuntarError("motor.colaLocal");
      try {
        if (ent.almacenLocal.getItem(claveColaIlegible(uid)) === null) ent.almacenLocal.setItem(claveColaIlegible(uid), texto);
        ent.almacenLocal.removeItem(claveC);
      } catch (e) {
        // sin localStorage no hay nada que apartar
      }
    }
    return r.cola;
  }
  // Escribe la cola (una vacía se quita: no se deja nada de la cuenta en el aparato sin necesidad). Devuelve si ha ido
  // bien: `localStorage` puede estar lleno o no dejar escribir (Safari en privado).
  function guardarCola(c) {
    if (!ent.almacenLocal) return false;
    try {
      if (!c.ops.length) ent.almacenLocal.removeItem(claveC);
      else ent.almacenLocal.setItem(claveC, textoCola({ ...c, tocada: ahora() }));
      return true;
    } catch (e) {
      avisar("No se ha podido guardar la cola de cambios en este aparato (siguen en la memoria de esta pestaña):", textoError(e));
      apuntarError("motor.colaLocal", e);
      return false;
    }
  }
  // Lee, cambia y escribe la cola con el cerrojo corto (milisegundos: nunca espera a la red), para que dos pestañas no
  // se pisen. `fn(cola)` devuelve la cola nueva (o la misma, si no hay nada que cambiar).
  function modificarCola(fn) {
    return conCerrojo(NOMBRE_COLA, () => {
      if (!vivo) return;
      const actual = leerGuardada({ arreglar: true });
      if (!actual) return;
      const nueva = fn(actual);
      if (nueva && nueva !== actual) guardarCola(nueva);
      cola = nueva || actual;
    }).then(() => {
      if (vivo) recalcular();
    }, (e) => {
      avisar("No se ha podido cambiar la cola de cambios:", textoError(e));
      apuntarError("motor.colaLocal", e);
    });
  }
  // Guarda las operaciones recién creadas (y lo que esperaba en memoria por falta de sitio), en cuanto se consigue el
  // cerrojo. Antes de añadir una, su `creada` se pone por delante de todo lo que ya hay en la cola: otra pestaña puede
  // haber añadido una entre que se calculó y ahora, y esta aún no ha salido ni la ha visto nadie, así que se puede
  // mover (lo de la memoria sí puede haber salido ya: su `creada` no se toca nunca).
  function persistirLocales() {
    return conCerrojo(NOMBRE_COLA, () => {
      if (!vivo || (!locales.length && !memoria.length)) return;
      const actual = leerGuardada({ arreglar: true });
      if (!actual) return;
      const t = ahora();
      let c = actual;
      const quedan = [];
      for (const e of memoria) {
        const r = anadir(c, e, registro);
        if (cabeEnPresupuesto(textoCola(r.cola))) c = r.cola;
        else quedan.push(e);
      }
      for (const e0 of locales) {
        const max = maxCreada(c.ops, t);
        const e = max >= e0.creada ? congelar({ ...e0, creada: max + 1 }) : e0;
        visto = Math.max(visto, e.creada);
        for (let i = quedan.length - 1; i >= 0; i--) if (cubre(registro, e, quedan[i])) quedan.splice(i, 1);
        const r = anadir(c, e, registro);
        if (cabeEnPresupuesto(textoCola(r.cola))) c = r.cola;
        else quedan.push(e);
      }
      locales = [];
      memoria = quedan;
      if (c !== actual && !guardarCola(c)) {
        // `localStorage` no deja guardar: todo lo nuevo sigue en la memoria de esta pestaña, como hoy.
        const ya = new Set(actual.ops.map((e) => e.id));
        memoria = ordenar([...memoria, ...c.ops.filter((e) => !ya.has(e.id))]);
        c = actual;
      }
      cola = c;
      if (memoria.length && !avisoSinSitio) {
        avisoSinSitio = true;
        avisar(`La cola de cambios de este aparato está llena: ${memoria.length} cambio(s) esperan solo en la memoria de esta pestaña hasta que salgan.`);
        apuntarError("motor.colaLocal");
      }
      if (!memoria.length) avisoSinSitio = false;
    }).then(() => {
      if (vivo) {
        recalcular();
        emitirEstado();
      }
    }, (e) => {
      avisar("No se ha podido guardar un cambio en la cola:", textoError(e));
      apuntarError("motor.colaLocal", e);
    });
  }
  // Las colas de pestaña de esta cuenta (la de respaldo): con cerrojos se adoptan todas; sin ellos, solo las que llevan
  // 10 minutos sin tocarse (las de pestañas que ya no están). Primero se guarda la cola con lo adoptado y solo después se
  // borran las otras, para no perder nada si `localStorage` no deja escribir.
  function adoptarColas({ soloAbandonadas }) {
    let adoptado = false;
    return conCerrojo(NOMBRE_COLA, () => {
      if (!vivo || !ent.almacenLocal || typeof ent.almacenLocal.claves !== "function") return;
      const actual = leerGuardada({ arreglar: true });
      if (!actual) return;
      let nombres;
      try {
        nombres = ent.almacenLocal.claves();
      } catch (e) {
        return;
      }
      let c = actual;
      const adoptadas = [];
      for (const nombre of nombres) {
        if (nombre === claveC || !pestanaDeClave(nombre, uid)) continue;
        const leida = leerCola(leerTexto(nombre));
        if (!leida.cola) continue; // de una versión más nueva: no se toca
        if (soloAbandonadas && !(esNumero(leida.cola.tocada) && ahora() - leida.cola.tocada >= ADOPTAR_TRAS_MS)) continue;
        c = fusionarColas(c, leida.cola);
        adoptadas.push(nombre);
      }
      if (!adoptadas.length) return;
      if (c === actual || guardarCola(c)) {
        for (const nombre of adoptadas) {
          try {
            ent.almacenLocal.removeItem(nombre);
          } catch (e) {
            // se volverá a intentar
          }
        }
        cola = c;
        adoptado = c !== actual;
      }
    }).then(() => {
      if (!vivo) return;
      recalcular();
      // Lo adoptado puede llevar mucho esperando: sale en cuanto se pueda.
      if (adoptado) programarEnvio(0);
    }, (e) => {
      avisar("No se han podido adoptar las colas de otras pestañas:", textoError(e));
      apuntarError("motor.colaLocal", e);
    });
  }

  // ---- Lo que se ve ----
  const noApartada = (e) => e.estado !== APARTADA;
  function entradasVisibles() {
    return ordenar([...cola.ops.filter(noApartada), ...memoria.filter(noApartada), ...locales]);
  }
  // La base: lo último que ha dicho el servidor de cada clave. Con `provisionales`, además, esas claves como «no existe»
  // (solo para calcular lo que se ve: nunca para decidir que una confirmada sale ni para apartar nada).
  function baseValores(provisionales = null) {
    const b = {};
    for (const [clave, x] of base) if (x.valor !== undefined) b[clave] = x.valor;
    if (provisionales) for (const k of provisionales) if (!Object.prototype.hasOwnProperty.call(b, k)) b[k] = null;
    return b;
  }
  const tieneBase = (clave) => base.has(clave) && base.get(clave).valor !== undefined;
  // ¿Esta clave tiene una escucha que falló y un reintento programado?
  const escuchaEnEspera = (clave) => {
    const r = reintentosEscucha.get(clave);
    return !!(r && r.cancelar);
  };

  // ---- Claves con plantilla (S3; diseño de S3, §2.1 y §2.2) ----
  // Las claves provisionales: de plantilla, sin foto del servidor todavía, y tocadas por alguna operación `sinCargar` de la
  // cola (un entreno terminado sin conexión en un mes que no se había podido leer). En lo que se ve cuentan como «no
  // existe», pero solo para esas operaciones (vistaDe).
  function provisionalesAhora(lista = entradasVisibles()) {
    const s = new Set();
    for (const e of lista) {
      const def = registro.operacion(e && e.op);
      if (!def || !def.sinCargar) continue;
      for (const k of registro.clavesDe(e) || []) if (registro.esDePatron(k) && !tieneBase(k)) s.add(k);
    }
    return s;
  }
  // Lo que hay que escuchar: las claves fijas, las de plantilla que alguien está usando (`usar`, y `cargar` mientras espera)
  // y las de plantilla que salen en una entrada de la cola pendiente o confirmada. Sin esto último, una confirmada de un mes
  // que nadie mira no saldría nunca de la cola (sale al verse en una foto), y una pendiente no se vería sobre el mes de
  // verdad. Las apartadas no cuentan: no se aplican.
  function clavesAEscuchar() {
    const s = new Set(registro.clavesFijas());
    for (const [k, n] of usos) if (n > 0) s.add(k);
    for (const e of [...cola.ops, ...memoria, ...locales]) {
      if (!e || e.estado === APARTADA) continue;
      for (const k of registro.clavesDe(e) || []) if (registro.esDePatron(k)) s.add(k);
    }
    return s;
  }
  // Una clave de plantilla que ya no hace falta deja de escucharse y se olvida (su base y lo que se ve): volver de segundo
  // plano no vuelve a descargar los meses que se miraron una vez. Quien esperase su primera foto (no debería: `cargar` la
  // usa mientras espera) recibe un error.
  function soltarClave(k) {
    const x = escuchas.get(k);
    escuchas.delete(k);
    if (x) {
      try {
        x.quitar();
      } catch (e) {
        // ya estaba parada
      }
    }
    const r = reintentosEscucha.get(k);
    if (r && r.cancelar) r.cancelar();
    reintentosEscucha.delete(k);
    base.delete(k);
    fotoEn.delete(k);
    enCache.delete(k);
    rechazarCargas(k, new Error(`${k} se ha dejado de escuchar`));
  }
  // Pone al día lo que se escucha: abre lo que falta y suelta las de plantilla que ya no hacen falta. Lo que se ve de las
  // soltadas desaparece en el `recalcular` que llama a esto. Una escucha que ha fallado y espera su reintento (5, 15, 30 y
  // 60 s) **no se abre aquí**: esto se llama en cada foto y en cada operación, y abrirla saltándose la espera machacaría a
  // Firestore mientras el fallo dure (un rechazo al leer, App Check), justo lo que evita la espera creciente (revisión de
  // S1a, M3; I1 de la revisión de S3a). Solo la adelantan volver la conexión o la app y `volverAEscuchar`, como siempre.
  function sincronizarEscuchas() {
    if (!vivo) return;
    const quiero = clavesAEscuchar();
    if (escuchando) for (const k of quiero) if (!escuchaEnEspera(k)) escucharClave(k);
    for (const k of new Set([...escuchas.keys(), ...reintentosEscucha.keys(), ...base.keys()])) {
      if (registro.esDePatron(k) && !quiero.has(k)) soltarClave(k);
    }
  }
  function notificar(clave) {
    const fns = suscriptores.get(clave);
    if (!fns) return;
    const v = valores.get(clave);
    for (const fn of [...fns]) {
      try {
        fn(v);
      } catch (e) {
        avisar("Un suscriptor del motor ha fallado:", textoError(e));
        apuntarError("motor.suscriptor", e);
      }
    }
  }
  function ponerValores(nuevos) {
    const cambiadas = [];
    const siguiente = new Map();
    for (const clave of Object.keys(nuevos)) {
      const antes = valores.get(clave);
      const v = nuevos[clave];
      if (valores.has(clave) && (antes === v || iguales(antes, v))) siguiente.set(clave, antes);
      else {
        siguiente.set(clave, v);
        cambiadas.push(clave);
      }
    }
    for (const clave of valores.keys()) if (!siguiente.has(clave)) cambiadas.push(clave);
    valores = siguiente;
    cambiadas.forEach(notificar);
  }
  // Vuelve a calcular lo que se ve (base + confirmadas aún no vistas + pendientes) y lo que hay que hacer con la cola:
  // apartar lo que no se puede aplicar y sacar las confirmadas que ya están en la foto (§5.7). «Recibir nunca escribe»
  // en la nube: lo único que escribe es la cola del aparato.
  function recalcular() {
    if (!vivo) return;
    sincronizarEscuchas();
    const t = ahora();
    const entradasAhora = entradasVisibles();
    const provisionales = provisionalesAhora(entradasAhora);
    const { valores: nuevos, apartar } = vistaDe({ registro, base: baseValores(provisionales), entradas: entradasAhora, ahora: t, provisionales });
    ponerValores(nuevos);
    // Solo se apartan las pendientes: una confirmada que ya no se puede aplicar está en el servidor y sale de la cola
    // por su camino (revisarConfirmadas). Si se pidiera apartarla, `marcar` no la cambiaría y se volvería a pedir sin fin.
    // Y nunca las que esta copia de la app no conoce: la cola es de todas las pestañas, y una pestaña abierta desde antes
    // de actualizar la app apartaría las operaciones nuevas de las demás (revisión de S1a, I1). Simplemente no las aplica
    // ni las envía; las cuenta en el estado (`desconocidas`), y saldrán desde una pestaña que las conozca.
    const pendientes = new Set(entradasAhora.filter((e) => e.estado === PENDIENTE).map((e) => e.id));
    const porApartar = apartar.filter((a) => a.motivo !== MOTIVOS.DESCONOCIDA && pendientes.has(a.id) && !cambiando.has(a.id));
    if (porApartar.length) {
      const operaciones = new Map(entradasAhora.map((e) => [e.id, e.op]));
      porApartar.forEach((a) => {
        avisar(`Cambio apartado (${a.motivo}${a.error ? ": " + a.error : ""}): no se aplica ni se envía, y se guarda en este aparato.`);
        apuntarError("motor.apartado", a.motivo, operaciones.get(a.id));
      });
      cambiarEntradas({ apartar: porApartar });
    }
    revisarConfirmadas(t);
    emitirEstado();
  }
  // Las claves con las que se agrupa y se envía una entrada, calculadas con el código de esta copia. Una que no se puede
  // calcular (operación desconocida, o `claves()` que lanza) no entra en ningún grupo: no se envía desde aquí. La pista
  // `claves` de la cola no se usa para eso: una pestaña que no conoce la operación no tiene que enviarla.
  function clavesParaAgrupar(e) {
    return registro.clavesDe(e);
  }
  // Las confirmadas que ya no cambian nada en la foto salen; las que siguen cambiando algo pasado un rato (con una foto
  // llegada después de confirmarse) vuelven a pendiente y se reenvían (§5.7, R3-M2).
  // Y una confirmada no sale hasta que **cada clave que escribió su transacción** (`escritas`) ha traído una foto desde que
  // empezó a enviarse (diseño de S3, §2.3). Terminar un entreno escribe el borrador, el mes y el índice, y sus fotos llegan
  // por separado. Lo que hace esta regla es que la entrada se quede en la cola hasta la última de esas fotos: mientras tanto
  // se sigue aplicando encima de lo que se ve y, si una copia de la app de antes del motor pisa una de esas claves, se
  // recupera como siempre (vuelve a pendiente a los 3 minutos). Lo que se ve, en cambio, lo protege que la operación vuelva
  // a poner al día todo lo suyo aunque una parte ya esté en la foto (`terminarSesion` vuelve a anotar el índice: §14 del
  // diseño de S3; M4 de su revisión): sin eso, aplicarla sobre el mes nuevo daría «hecha» y el índice que se ve volvería a lo
  // de antes hasta su foto. Una clave escrita siempre trae foto: siempre cambia (aplicarGrupo no escribe lo que queda igual
  // tras la poda) y siempre se escucha (las fijas, y las de plantilla mientras tengan entradas). Las confirmadas de antes de
  // esto no llevan `escritas`: salen como siempre.
  function revisarConfirmadas(t = ahora()) {
    const confirmadas = ordenar([...cola.ops, ...memoria].filter((e) => e.estado === CONFIRMADA));
    if (!confirmadas.length) {
      pararRepaso();
      return;
    }
    programarRepaso();
    const porId = new Map(confirmadas.map((e) => [e.id, e]));
    const fotosAlDia = (e) => {
      const escritas = e && Array.isArray(e.escritas) ? e.escritas : [];
      const desde = desdeCuandoFoto(e);
      return escritas.every((k) => (fotoEn.get(k) || 0) >= desde);
    };
    const salen = new Set(confirmadasQueSalen({ registro, base: baseValores(), entradas: confirmadas, ahora: t }).filter((id) => fotosAlDia(porId.get(id))));
    const repender = confirmadas.filter((e) => {
      if (salen.has(e.id)) return false;
      const claves = clavesParaAgrupar(e) || [];
      const desde = desdeCuandoFoto(e);
      const fotoDespues = claves.length > 0 && claves.every((k) => (fotoEn.get(k) || 0) >= desde);
      return debeRepender(e, t, fotoDespues);
    }).map((e) => e.id);
    const quitar = [...salen].filter((id) => !cambiando.has(id));
    const volver = repender.filter((id) => !cambiando.has(id));
    if (!quitar.length && !volver.length) return;
    if (volver.length) avisar(`${volver.length} cambio(s) confirmado(s) no aparecen en el servidor pasado un rato (¿una copia anterior de la app los ha pisado?): se vuelven a enviar.`);
    cambiarEntradas({ quitar, repender: volver }).then(() => {
      if (volver.length) programarEnvio(0);
    });
  }
  function programarRepaso() {
    if (temporizadorRepaso || !vivo) return;
    temporizadorRepaso = ent.programar(() => {
      temporizadorRepaso = null;
      if (!vivo) return;
      if (!cerrojos) latido();
      recalcular();
    }, REPASO_MS);
  }
  function pararRepaso() {
    if (temporizadorRepaso && cerrojos) {
      temporizadorRepaso();
      temporizadorRepaso = null;
    }
  }
  // Cola de respaldo: la cola de esta pestaña dice que sigue viva (si no, otra la adoptaría a los 10 minutos) y se
  // adoptan las de pestañas que ya no están.
  function latido() {
    if (cola.ops.length) modificarCola((c) => (c.ops.length ? { ...c } : c));
    adoptarColas({ soloAbandonadas: true });
    programarRepaso();
  }
  // Cambia el estado de unas entradas, estén en la cola compartida o en la memoria de esta pestaña.
  function cambiarEntradas({ confirmar = [], quitar = [], apartar = [], repender = [] }, { enviadaEn, escritas = null } = {}) {
    const t = ahora();
    const ids = [...confirmar, ...quitar, ...apartar.map((a) => a.id), ...repender];
    ids.forEach((id) => cambiando.add(id));
    const cambios = { confirmar, quitar, apartar, repender, ahora: t, enviadaEn: esNumero(enviadaEn) ? enviadaEn : t, escritas };
    memoria = marcar({ ops: memoria }, cambios).ops;
    locales = marcar({ ops: locales }, { ...cambios, confirmar: [], repender: [] }).ops;
    return modificarCola((c) => marcar(c, cambios)).finally(() => {
      ids.forEach((id) => cambiando.delete(id));
      // Si la foto con lo escrito llegó antes de que se resolviera la transacción (Firestore no garantiza el orden), la
      // recién confirmada ya está en la base y no llegará otra foto que la saque: se mira ahora, no en el próximo repaso.
      if (confirmar.length && vivo) revisarConfirmadas();
    });
  }

  // ---- Estado para la app ----
  function estado() {
    const todas = [...cola.ops, ...memoria, ...locales];
    const cuenta = (est) => todas.filter((e) => e.estado === est).length;
    return {
      pendientes: cuenta(PENDIENTE),
      // Pendientes o confirmadas que esta copia de la app no conoce (de una versión más nueva): no salen desde aquí.
      desconocidas: todas.filter((e) => e.estado !== APARTADA && !registro.operacion(e.op)).length,
      confirmadas: cuenta(CONFIRMADA),
      apartadas: cuenta(APARTADA),
      soloEnMemoria: memoria.length,
      sinConexion,
      parado,
      cuentaEliminada,
      bloqueado: !!bloqueo,
      cerrado: !vivo,
    };
  }
  function emitirEstado() {
    const e = estado();
    const texto = JSON.stringify(e);
    if (texto === ultimoEstado) return;
    ultimoEstado = texto;
    for (const fn of [...suscriptoresEstado]) {
      try {
        fn(e);
      } catch (err) {
        avisar("Un suscriptor del estado del motor ha fallado:", textoError(err));
        apuntarError("motor.suscriptor", err);
      }
    }
  }
  function marcarConexion(conConexion) {
    if (sinConexion === !conConexion) return;
    sinConexion = !conConexion;
    emitirEstado();
  }

  // ---- Bloqueos ----
  function bloquearPorVersion(info) {
    if (bloqueo) return;
    bloqueo = info || {};
    try {
      const n = obtenerNube();
      if (n && typeof n.bloquearPorVersion === "function") n.bloquearPorVersion(bloqueo);
    } catch (e) {
      // el bloqueo de aquí ya está puesto
    }
    rechazarTodasLasCargas(errorVersionMayor(bloqueo));
    pararEscuchas();
    cancelarEnvio();
    emitirEstado();
  }
  function marcarCuentaEliminada(clave) {
    if (cuentaEliminada || !vivo) return;
    cuentaEliminada = true;
    avisar(`La clave ${clave} ya no existe en el servidor: la cuenta parece eliminada desde otro aparato. No se envía nada más (se volverían a crear sus datos); los cambios pendientes se quedan en este aparato hasta saberlo seguro.`);
    rechazarTodasLasCargas(errorCuentaEliminada(clave));
    cancelarEnvio();
    emitirEstado();
    avisarApp({ tipo: "cuentaEliminada", clave });
    comprobarSiExiste();
  }
  // §5.8: la cola de una cuenta eliminada en otro aparato se borra cuando Authentication lo confirma. Mientras no se
  // sepa seguro (podría ser un error), se conserva y se vuelve a preguntar de vez en cuando.
  async function comprobarSiExiste() {
    if (!comprobarCuenta || !vivo || !cuentaEliminada) return;
    let r;
    try {
      r = await comprobarCuenta();
    } catch (e) {
      r = "no-se-sabe";
    }
    if (!vivo) return;
    if (r === "no-existe") {
      cerrar({ borrarCola: true });
      avisarApp({ tipo: "cuentaNoExiste" });
      return;
    }
    // La cuenta sigue existiendo y a un documento suyo le ha pasado algo que no debería. A la primera respuesta aún no se
    // sabe: al eliminar una cuenta se borran antes sus datos que ella, así que durante un momento «existe». Se espera a la
    // segunda, un minuto después.
    if (r === "existe") {
      vecesExiste++;
      if (vecesExiste === 2) apuntarError("motor.documentoPerdido");
    }
    temporizadorCuenta = ent.programar(() => {
      temporizadorCuenta = null;
      comprobarSiExiste();
    }, ESPERA_COMPROBAR_CUENTA_MS);
  }

  // ---- Escucha (§5.7) ----
  function escucharClave(clave) {
    if (!vivo || !escuchando || bloqueo || cuentaEliminada || escuchas.has(clave)) return;
    // Una de plantilla solo si hace falta (un reintento programado cuando aún la usaba alguien no la vuelve a abrir).
    if (registro.esDePatron(clave) && !clavesAEscuchar().has(clave)) return;
    const reintento = reintentosEscucha.get(clave);
    if (reintento && reintento.cancelar) {
      reintento.cancelar();
      reintento.cancelar = null;
    }
    const esta = { quitar: () => {} };
    escuchas.set(clave, esta);
    try {
      const quitar = obtenerNube().escuchar(
        clave,
        (foto) => {
          if (escuchas.get(clave) === esta) alFoto(clave, foto);
        },
        (err) => {
          if (escuchas.get(clave) === esta) alErrorEscucha(clave, err);
        }
      );
      if (typeof quitar === "function") esta.quitar = quitar;
    } catch (e) {
      if (escuchas.get(clave) === esta) alErrorEscucha(clave, e);
    }
  }
  function pararEscuchas() {
    for (const x of escuchas.values()) {
      try {
        x.quitar();
      } catch (e) {
        // ya estaba parada
      }
    }
    escuchas.clear();
    for (const r of reintentosEscucha.values()) if (r.cancelar) r.cancelar();
    reintentosEscucha.clear();
  }
  // Una foto de una clave. **La base sale solo de fotos del servidor**: sin conexión, una escucha sin caché persistente da
  // «no existe» desde la caché aunque no sepa nada, y tomarlo por verdad traería el alta encima de una cuenta con datos
  // (D1). Una foto de la caché solo dice que no hay conexión (y, si aún no se había cargado la clave, la carga falla como
  // el getDoc de hoy sin red: «Reintentar»).
  function alFoto(clave, foto) {
    if (!vivo) return;
    const r = reintentosEscucha.get(clave);
    if (r) r.fallos = 0;
    const t = ahora();
    if (!foto || !foto.delServidor) {
      enCache.add(clave);
      marcarConexion(false);
      if (!base.has(clave)) rechazarCargas(clave, errorSinConexion(clave));
      return;
    }
    enCache.delete(clave);
    marcarConexion(true);
    const def = registro.clave(clave);
    if (!foto.existe || foto.texto === null || foto.texto === undefined) {
      // «No existe» solo cuenta si lo dice el servidor, y una clave que existía y deja de existir es una cuenta
      // eliminada (ninguna parte de la app borra claves): se para en vez de empezar de cero.
      // Aquí, «existía» es **lo que ha enseñado una foto** (`existioEnFoto`), no lo que sabe una transacción: las fotos
      // de una escucha llegan en orden, pero la primera la toma el servidor al abrir la escucha, y la escucha y las
      // transacciones van por conexiones distintas. Al abrir una pestaña con un cambio pendiente de una clave que aún no
      // existe, el envío de la apertura la crea y esa primera foto, de antes, puede llegar después diciendo «no existe»
      // (lo encontró la prueba automática de 15b-3a, la prueba 3 de S5). No es una cuenta eliminada: la base queda vacía,
      // lo confirmado se sigue viendo encima y la foto siguiente lo trae. Si la cuenta sí se ha eliminado, lo ve la
      // transacción siguiente de esa clave, que lee lo de ahora con `existio` entero (enviarGrupo), y no crea nada.
      if (existioEnFoto.has(clave)) {
        marcarCuentaEliminada(clave);
        return;
      }
      base.set(clave, { valor: null });
    } else {
      let valor;
      try {
        valor = congelar(leerDocumento(def, clave, foto.texto));
      } catch (e) {
        if (e && e.versionMayor) {
          bloquearPorVersion(e.info);
          return;
        }
        // Ilegible: es un error, nunca un documento vacío. Se sigue viendo lo de antes (si lo había) y no se envía
        // nada de esa clave (la transacción también lo verá ilegible).
        avisar(`No se puede leer ${clave} del servidor:`, textoError(e));
        apuntarError("motor.ilegible", e);
        const antes = base.get(clave);
        base.set(clave, { valor: antes ? antes.valor : undefined, error: e });
        rechazarCargas(clave, e);
        recalcular();
        return;
      }
      existio.add(clave);
      existioEnFoto.add(clave);
      base.set(clave, { valor });
      visto = observar(visto, maxSelloDe(def, valor, t), t);
    }
    fotoEn.set(clave, t);
    recalcular();
    resolverCargas(clave);
  }
  function alErrorEscucha(clave, err) {
    if (!vivo) return;
    // Se para de verdad: el error puede venir del envoltorio de versiones (logica/versiones.js), con el onSnapshot de
    // dentro aún vivo y cobrando una lectura por cambio (revisión de S1a, M3). Si ya lo cerró Firestore, no pasa nada.
    const esta = escuchas.get(clave);
    escuchas.delete(clave);
    if (esta) {
      try {
        esta.quitar();
      } catch (e) {
        // ya estaba cerrada
      }
    }
    if (err && err.versionMayor) {
      bloquearPorVersion(err.info);
      return;
    }
    const r = reintentosEscucha.get(clave) || { fallos: 0, cancelar: null };
    const espera = ESPERAS_ESCUCHA_MS[Math.min(r.fallos, ESPERAS_ESCUCHA_MS.length - 1)];
    r.fallos++;
    avisar(`No se puede escuchar ${clave} (se reintenta en ${espera / 1000} s):`, textoError(err));
    if (!cuentaEliminada) apuntarError("motor.escuchar", err);
    if (!base.has(clave) || (base.get(clave).valor === undefined)) rechazarCargas(clave, err);
    if (escuchando && !bloqueo && !cuentaEliminada) {
      if (r.cancelar) r.cancelar();
      r.cancelar = ent.programar(() => {
        r.cancelar = null;
        escucharClave(clave);
      }, espera);
    }
    reintentosEscucha.set(clave, r);
  }
  function resolverCargas(clave) {
    const lista = cargas.get(clave);
    if (!lista) return;
    cargas.delete(clave);
    lista.forEach((c) => c.resolver(valores.get(clave)));
  }
  function rechazarCargas(clave, err) {
    const lista = cargas.get(clave);
    if (!lista) return;
    cargas.delete(clave);
    lista.forEach((c) => c.rechazar(err));
  }
  function rechazarTodasLasCargas(err) {
    for (const clave of [...cargas.keys()]) rechazarCargas(clave, err);
  }

  // ---- Envío (§5.5) ----
  const puedeEnviar = () => vivo && !bloqueo && !cuentaEliminada && !parado;
  function cancelarEnvio() {
    if (temporizadorEnvio) temporizadorEnvio.cancelar();
    temporizadorEnvio = null;
  }
  // Programa un intento de envío dentro de `ms`. Se queda el más temprano de los que haya, salvo `agrupar`, que vuelve a
  // empezar a contar con cada cambio (agrupa los toques seguidos), aunque nunca más allá de 5 s desde el primero de la
  // tanda: con toques cada medio segundo (tachar la lista deprisa, un fallo que no para) se aplazaría sin fin y no
  // saldría nada mientras durasen.
  function programarEnvio(ms, { agrupar = false } = {}) {
    if (!puedeEnviar()) return;
    const t0 = ahora();
    let cuando = t0 + Math.max(0, ms);
    const actual = temporizadorEnvio;
    if (actual && !(agrupar && actual.agrupar) && actual.cuando <= cuando) return;
    const inicio = agrupar && actual && actual.agrupar ? actual.inicio : t0;
    if (agrupar) cuando = Math.min(cuando, inicio + ESPERA_MAXIMA_AGRUPAR_MS);
    if (actual) actual.cancelar();
    const t = { cuando, agrupar, inicio, cancelar: () => {} };
    t.cancelar = ent.programar(() => {
      if (temporizadorEnvio === t) temporizadorEnvio = null;
      enviar();
    }, Math.max(0, cuando - t0));
    temporizadorEnvio = t;
  }
  const ultimoEnvio = (k) => {
    const l = envios.get(k);
    return l && l.length ? l[l.length - 1] : -Infinity;
  };
  // Se guardan los de los últimos 10 minutos: el escalón de 30 s del ritmo los cuenta (esperaEntreEnvios).
  function anotarEnvio(k, t) {
    const l = (envios.get(k) || []).filter((x) => t - x < VENTANA_ENVIOS_MS);
    l.push(t);
    envios.set(k, l);
  }
  function entradasPendientes() {
    const guardada = leerGuardada();
    if (!guardada) return [];
    return ordenar([...guardada.ops, ...memoria].filter((e) => e.estado === PENDIENTE));
  }
  // Los grupos que pueden salir ya: sin ninguna clave en vuelo y, salvo que se fuerce (la app se oculta), pasada la
  // espera tras un fallo y el ritmo de cada clave. Si en un grupo hay operaciones que se están aislando (el servidor
  // rechazó el grupo entero), sale solo la primera.
  function gruposListos(forzar) {
    if (!puedeEnviar()) return [];
    const t = ahora();
    const listos = [];
    for (const g of grupos(entradasPendientes(), clavesParaAgrupar)) {
      if (g.claves.some((k) => enVuelo.has(k))) continue;
      if (!forzar && g.claves.some((k) => (esperaHasta.get(k) || 0) > t)) continue;
      if (!forzar && g.claves.some((k) => t - ultimoEnvio(k) < esperaEntreEnvios(envios.get(k), t))) continue;
      listos.push({ claves: g.claves, entradas: g.entradas.some((e) => aislar.has(e.id)) ? [g.entradas[0]] : g.entradas });
    }
    return listos;
  }
  // Cuándo podrá salir lo que queda pendiente (la espera más corta entre los grupos), con un mínimo para no dar vueltas.
  function programarSiguienteIntento() {
    if (!puedeEnviar()) return;
    const t = ahora();
    let siguiente = Infinity;
    for (const g of grupos(entradasPendientes(), clavesParaAgrupar)) {
      if (g.claves.some((k) => enVuelo.has(k))) continue;
      let listo = t;
      for (const k of g.claves) listo = Math.max(listo, esperaHasta.get(k) || 0, ultimoEnvio(k) + esperaEntreEnvios(envios.get(k), t));
      siguiente = Math.min(siguiente, listo);
    }
    if (siguiente < Infinity) programarEnvio(Math.max(200, siguiente - t));
  }
  // Envía lo que se pueda. Solo una pestaña envía a la vez (cerrojo de «quién envía»): si otra lo tiene, esta vuelve a
  // mirar al cabo de un rato. Mientras dura, cada grupo que termina deja salir a los que esperaban.
  async function enviar({ forzar = false } = {}) {
    if (!puedeEnviar()) return;
    if (forzar) forzarSiguiente = true;
    if (enviando) {
      otraVuelta = true;
      return;
    }
    enviando = true;
    try {
      do {
        otraVuelta = false;
        await conCerrojo(NOMBRE_ENVIO, async (tengo) => {
          if (!puedeEnviar()) return;
          if (!tengo) {
            programarEnvio(ESPERA_OTRA_PESTANA_MS);
            return;
          }
          await sesionDeEnvio();
        }, { siLibre: true });
      } while (otraVuelta && puedeEnviar());
    } catch (e) {
      avisar("Fallo inesperado al enviar los cambios:", textoError(e));
      apuntarError("motor.enviar", e);
    } finally {
      enviando = false;
    }
  }
  async function sesionDeEnvio() {
    const enMarcha = new Set();
    const lanzar = () => {
      const forzar = forzarSiguiente;
      forzarSiguiente = false;
      for (const g of gruposListos(forzar)) {
        const p = enviarGrupo(g).catch((e) => {
          avisar("Fallo inesperado al enviar un grupo:", textoError(e));
          apuntarError("motor.enviar", e);
        }).finally(() => enMarcha.delete(p));
        enMarcha.add(p);
      }
    };
    lanzar();
    // eslint-disable-next-line no-unmodified-loop-condition -- `vivo` lo cambia cerrar() durante el await de dentro
    while (enMarcha.size && vivo) {
      await Promise.race(enMarcha);
      if (puedeEnviar()) lanzar();
    }
    if (vivo) programarSiguienteIntento();
  }
  // Una transacción para un grupo. Cada intento (Firestore puede repetirlo) lee las claves, mira versión y pausa
  // (protegerVersiones), migra, aplica las operaciones y escribe solo lo que ha cambiado (aplicarGrupo). Después, ya
  // fuera de la transacción: las aplicadas pasan a confirmadas (siguen aplicadas encima de lo que se ve hasta que la
  // foto las traiga), las hechas y las descartadas salen (las descartadas, con el aviso de D-R4-2) y las que no se han
  // podido aplicar se apartan.
  async function enviarGrupo({ claves, entradas }) {
    const t0 = ahora();
    claves.forEach((k) => {
      enVuelo.add(k);
      anotarEnvio(k, t0);
    });
    const existian = new Set(claves.filter((k) => existio.has(k)));
    let r;
    try {
      r = await obtenerNube().transaccion(claves, (leidos) => {
        const x = aplicarGrupo({ registro, leidos, claves, entradas, ahora: ahora(), existian });
        return { escribir: x.escribir, resultados: x.resultados, apartar: x.apartar, existentes: x.existentes, vistoMax: x.vistoMax, escritas: Object.keys(x.escribir) };
      });
    } catch (e) {
      claves.forEach((k) => enVuelo.delete(k));
      if (vivo) fallarGrupo({ claves, entradas }, e);
      return;
    }
    claves.forEach((k) => enVuelo.delete(k));
    if (!vivo) return;
    claves.forEach((k) => {
      fallos.delete(k);
      esperaHasta.delete(k);
    });
    marcarConexion(true);
    const t = ahora();
    visto = observar(visto, r.vistoMax, t);
    [...(r.existentes || []), ...(r.escritas || [])].forEach((k) => existio.add(k));
    const confirmar = [];
    const quitar = [];
    const descartadas = [];
    for (const e of entradas) {
      const res = r.resultados && r.resultados[e.id];
      // «Hecha» también pasa a confirmada: tras una respuesta perdida, la foto con lo escrito puede no haber llegado aún,
      // y quitarla ya haría que la pantalla fuera un momento hacia atrás (revisión de S1a, M2). La saca de la cola la
      // misma prueba que a las demás (al momento, si la foto ya la tiene o algo más nuevo la supera).
      if (res === APLICADA || res === HECHA) confirmar.push(e.id);
      else if (res === DESCARTADA) {
        quitar.push(e.id);
        descartadas.push(e);
      }
    }
    const apartar = r.apartar || [];
    const operaciones = new Map(entradas.map((e) => [e.id, e.op]));
    apartar.forEach((a) => {
      avisar(`Cambio apartado al enviarlo (${a.motivo}${a.error ? ": " + a.error : ""}): no se aplica ni se envía, y se guarda en este aparato.`);
      apuntarError("motor.apartado", a.motivo, operaciones.get(a.id));
    });
    entradas.forEach((e) => aislar.delete(e.id));
    await cambiarEntradas({ confirmar, quitar, apartar }, { enviadaEn: t0, escritas: r.escritas || [] });
    if (vivo) descartadas.forEach((e) => avisarApp({ tipo: "descartada", id: e.id, op: e.op, args: e.args }));
  }
  function esperarTrasFallo(claves) {
    const t = ahora();
    const n = Math.max(0, ...claves.map((k) => fallos.get(k) || 0)) + 1;
    claves.forEach((k) => {
      fallos.set(k, n);
      esperaHasta.set(k, t + esperaReintento(n));
    });
  }
  function fallarGrupo({ claves, entradas }, e) {
    if (e && e.versionMayor) {
      bloquearPorVersion(e.info);
      return;
    }
    if (e && e.cuentaEliminada) {
      marcarCuentaEliminada(e.clave);
      return;
    }
    if (e && e.pausa) {
      // «Eliminar cuenta» en marcha: no es un fallo de las operaciones; se espera (si la función falla, se sigue).
      esperarTrasFallo(claves);
      return;
    }
    if (e && e.ilegible) {
      avisar(`No se envía nada de ${e.clave}: el documento del servidor no se puede leer.`);
      apuntarError("motor.ilegible", e);
      esperarTrasFallo(claves);
      return;
    }
    // Un rechazo al **leer** nunca es culpa de las operaciones (App Check sin token válido, la sesión...): las reglas
    // dejan leer las claves propias, así que es pasajero y se reintenta, aunque el código diga «para siempre». Si no,
    // un rato sin App Check apartaría todo lo pendiente (revisión de S1a, I2). auth-bootstrap.jsx marca esos errores.
    if (esErrorPermanente(e) && !(e && e.alLeer)) {
      // El servidor rechaza el grupo entero para siempre (reglas, tamaño). Para saber cuál es, se envían de una en una;
      // la que lo siga rechazando sola se aparta, y las demás salen.
      if (entradas.length > 1) {
        entradas.forEach((x) => aislar.add(x.id));
        avisar(`El servidor rechaza un grupo de ${entradas.length} cambios (${textoError(e)}): se envían de uno en uno para saber cuál es.`);
        return;
      }
      const x = entradas[0];
      aislar.delete(x.id);
      avisar(`Cambio apartado: el servidor lo rechaza (${textoError(e)}). Se guarda en este aparato.`);
      apuntarError("motor.apartado", e, x.op);
      cambiarEntradas({ apartar: [{ id: x.id, motivo: MOTIVOS.RECHAZADA, error: String(textoError(e)) }] });
      return;
    }
    // Pasajero: sin conexión, el servidor no responde... se reintenta con espera creciente.
    if (e && e.code === "unavailable") marcarConexion(false);
    esperarTrasFallo(claves);
  }

  // ---- Ritmo (§5.5) ----
  function contarCreacion(t) {
    creaciones = creaciones.filter((x) => t - x < 3 * 60000);
    creaciones.push(t);
    if (!parado && ritmoAnormal(creaciones, t)) {
      parado = true;
      cancelarEnvio();
      avisar("Ritmo anormal de cambios (más de 120 por minuto durante 3 minutos): se deja de enviar hasta recargar la app. Los cambios siguen guardados en este aparato.");
      apuntarError("motor.parado");
      emitirEstado();
      avisarApp({ tipo: "parado" });
    }
  }

  // ---- Lo que usa la app ----
  function nuevoId() {
    return typeof ent.aleatorio === "function" ? ent.aleatorio() : Math.random().toString(36).slice(2, 14);
  }
  // Hace una operación: decide su id y su `creada` (el reloj del motor), la aplica al momento sobre lo que se ve y la
  // guarda en la cola en cuanto se consigue el cerrojo corto. Devuelve `{ resultado, id }`:
  // - "aplicada": se ve ya y saldrá en cuanto toque;
  // - "hecha": no cambia nada (ya estaba así): no se guarda;
  // - "descartada": lo que se quería editar ya no existe: no se guarda, y la app avisa (D-R4-2);
  // - "bloqueado": la app está bloqueada (versión más nueva, cuenta eliminada): no se hace nada;
  // - "error": la operación lanza (o hace algo que no debe) al aplicarla aquí: no se guarda, la consola avisa y `error`
  //   dice por qué. Es un fallo del código: el hook puede tratarlo como «no se ha podido hacer».
  // Lanza si la operación no existe, si es de las que solo se hacen directas (`directa`) o si sus claves no se han cargado
  // (es un fallo del código, no del usuario). Excepción (S3): una operación `sinCargar` se acepta aunque una clave **de
  // plantilla** suya no se haya podido cargar todavía (terminar un entreno sin conexión el día 1): se guarda, empieza a
  // escucharse esa clave y, hasta su primera foto, se ve como si no existiera (provisional; diseño de S3, §2.2). Sobre una
  // clave provisional, las demás operaciones lanzan como sobre una sin cargar.
  function hacer(nombre, args) {
    if (!vivo) throw errorCerrado();
    if (bloqueo || cuentaEliminada) return { resultado: "bloqueado", id: null };
    const def = registro.operacion(nombre);
    if (!def) throw new Error(`Operación desconocida: ${nombre}`);
    if (def.soloDirecta) throw new Error(`${nombre} solo se hace directa (motor.directa), nunca por la cola`);
    const argsCopia = congelar(copiaJSON(args));
    const claves = registro.clavesDe({ op: nombre, args: argsCopia });
    if (!claves) throw new Error(`No se han podido calcular las claves de ${nombre}`);
    for (const c of claves) {
      if (tieneBase(c) && valores.has(c)) continue;
      if (def.sinCargar && registro.esDePatron(c)) continue;
      throw new Error(`${c} aún no se ha cargado`);
    }
    const t = ahora();
    // «Lo visto» incluye las `creada` de la cola compartida: otra pestaña puede haber creado una que aquí aún no ha
    // llegado (el evento `storage` tarda), y la de esta tiene que ir por delante (R3-M3).
    const guardada = leerGuardada();
    if (!guardada) return { resultado: "bloqueado", id: null }; // la cola es de una versión más nueva: ya ha bloqueado
    visto = observar(visto, maxCreada([...guardada.ops, ...memoria, ...locales], t), t);
    const creada = siguienteCreada(t, visto);
    visto = creada;
    const entrada = congelar({ id: nuevoId(), op: nombre, args: argsCopia, creada, claves, estado: PENDIENTE });
    // Una clave provisional, o que lo va a ser con esta operación, entra como lo que ya se ve de ella o como «no existe».
    const estados = {};
    claves.forEach((c) => {
      estados[c] = valores.has(c) ? valores.get(c) : null;
    });
    const r = aplicarOperacion(registro, entrada, estados, t);
    if (r.apartar) {
      avisar(`La operación ${nombre} no se puede aplicar (${r.apartar}${r.error ? ": " + r.error : ""}): no se guarda.`);
      apuntarError("motor.operacion", r.apartar, nombre);
      return { resultado: "error", id: null, error: r.error || r.apartar };
    }
    // Descartada aquí mismo (lo que se editaba ya no está en lo que se ve: lo borró otro aparato y ya ha llegado la
    // foto): el mismo aviso que cuando la descarta el servidor (D-R4-2), por el mismo camino, para que la app lo enseñe
    // siempre igual sin que cada pantalla tenga que mirarlo (subtarea S1b).
    if (r.resultado === DESCARTADA) avisarApp({ tipo: "descartada", id: null, op: nombre, args: argsCopia });
    if (r.resultado !== APLICADA) return { resultado: r.resultado, id: null };
    locales.push(entrada);
    // Si toca un mes que no se escuchaba, empieza a escucharse ya (para verlo con lo de verdad y para que salga de la cola).
    sincronizarEscuchas();
    contarCreacion(t);
    // Es la más nueva: aplicarla sobre lo que se ve da lo mismo que recalcularlo todo.
    const nuevos = {};
    for (const [c, v] of valores) nuevos[c] = v;
    claves.forEach((c) => {
      nuevos[c] = r.estados[c];
    });
    ponerValores(nuevos);
    emitirEstado();
    persistirLocales();
    programarEnvio(ESPERA_AGRUPAR_MS, { agrupar: true });
    return { resultado: APLICADA, id: entrada.id };
  }
  // Espera a la primera foto del servidor de la clave y devuelve lo que se ve. Falla como el getDoc de hoy: sin
  // conexión (la primera foto llega de la caché), si no se puede leer, si es de una versión más nueva o si la cuenta
  // parece eliminada. Así useCargaInicial sigue enseñando «Reintentar» (y nunca el alta encima de una cuenta con datos).
  // Una clave de plantilla se usa mientras se espera (si no, la siguiente vuelta la soltaría antes de su foto) y se suelta
  // al acabar: **quien quiera seguir viéndola la tiene que `usar` antes** (`const soltar = motor.usar(mes); await
  // motor.cargar(mes); motor.suscribir(mes, fn)`). Un `cargar` a secas de un mes da el documento, pero el mes se suelta en ese
  // momento (y su valor pasa a `undefined`). Es una diferencia con el diseño de S3, que decía que `cargar` contaba un uso:
  // así una carga de una vez no deja un mes escuchado para siempre si nadie lo suelta (§14 del diseño; M2 de su revisión).
  function cargar(clave) {
    if (!vivo) return Promise.reject(errorCerrado());
    if (!registro.clave(clave)) return Promise.reject(new Error(`El motor no lleva la clave ${clave}`));
    if (bloqueo) return Promise.reject(errorVersionMayor(bloqueo));
    if (cuentaEliminada) return Promise.reject(errorCuentaEliminada(clave));
    if (!registro.esDePatron(clave)) return esperarFoto(clave);
    const soltar = usar(clave);
    return esperarFoto(clave).finally(soltar);
  }
  function esperarFoto(clave) {
    const b = base.get(clave);
    if (b && b.error) return Promise.reject(b.error);
    if (b && b.valor !== undefined) return Promise.resolve(valores.get(clave));
    if (enCache.has(clave)) return Promise.reject(errorSinConexion(clave));
    if (!escuchas.has(clave)) escucharClave(clave);
    return new Promise((resolver, rechazar) => {
      if (!cargas.has(clave)) cargas.set(clave, []);
      cargas.get(clave).push({ resolver, rechazar });
    });
  }
  // Una clave de plantilla (un mes del entreno) se escucha mientras alguien la use. Devuelve la función que deja de usarla
  // (una vez; llamarla otra vez no hace nada). Las fijas se escuchan siempre: no hace falta usarlas.
  function usar(clave) {
    if (!vivo || !registro.esDePatron(clave)) return () => {};
    usos.set(clave, (usos.get(clave) || 0) + 1);
    if (escuchando && !escuchaEnEspera(clave)) escucharClave(clave);
    let suelta = false;
    return () => {
      if (suelta) return;
      suelta = true;
      const n = (usos.get(clave) || 1) - 1;
      if (n > 0) usos.set(clave, n);
      else usos.delete(clave);
      if (vivo) recalcular();
    };
  }

  // Lee unas claves una vez, sin quedarse escuchando, para lo que solo pinta (la ficha de un ejercicio o Progreso leen todos
  // los meses del entreno: escucharlos todos haría bajarlos otra vez en cada vuelta a la app). Diseño de S3, §2.1.
  // - una clave que se escucha y ya tiene foto del servidor da lo que se ve (con lo pendiente encima);
  // - una provisional (sin foto, con un `sinCargar` en la cola) da lo que se ve, y va en `incompletas`: quien pinta avisa de
  //   que a ese mes le puede faltar algo;
  // - una que se escucha sin foto todavía la espera, como `cargar`;
  // - las demás se leen del servidor en **una sola** transacción de solo lectura, con su migración. No hace falta poner lo
  //   pendiente encima: una clave con entradas en la cola siempre se escucha.
  // Devuelve `{ valores: { clave: valor | null }, incompletas: [claves] }`; falla como cualquier lectura (sin conexión,
  // ilegible, versión mayor, que bloquea, o cuenta eliminada).
  async function leer(claves) {
    if (!vivo) throw errorCerrado();
    if (bloqueo) throw errorVersionMayor(bloqueo);
    const lista = [...new Set(claves || [])];
    if (cuentaEliminada) throw errorCuentaEliminada(lista[0] || "");
    for (const c of lista) if (!registro.clave(c)) throw new Error(`El motor no lleva la clave ${c}`);
    const fuera = {};
    const incompletas = [];
    const esperas = [];
    const delServidor = [];
    const provisionales = provisionalesAhora();
    for (const c of lista) {
      const b = base.get(c);
      if (b && b.error) throw b.error;
      if (tieneBase(c)) fuera[c] = valores.has(c) ? valores.get(c) : null;
      else if (provisionales.has(c)) {
        fuera[c] = valores.has(c) ? valores.get(c) : null;
        incompletas.push(c);
      // Una que se escucha sin foto todavía la espera; una cuya escucha falló y espera su reintento se lee del servidor (con
      // `cargar` se reabriría al momento, saltándose la espera: S1 de la ronda 2 de la revisión de S3a).
      } else if ((escuchas.has(c) || reintentosEscucha.has(c)) && !escuchaEnEspera(c)) esperas.push(cargar(c).then((v) => { fuera[c] = v === undefined ? null : v; }));
      else delServidor.push(c);
    }
    async function leerDelServidor() {
      let leidos;
      try {
        ({ leidos } = await obtenerNube().transaccion(delServidor, (textos) => ({ escribir: {}, leidos: textos })));
      } catch (e) {
        if (vivo && e && e.versionMayor) bloquearPorVersion(e.info);
        else if (vivo && e && e.code === "unavailable") marcarConexion(false);
        throw e;
      }
      if (!vivo) throw errorCerrado();
      const t = ahora();
      for (const c of delServidor) {
        const texto = leidos ? leidos[c] : null;
        if (texto === null || texto === undefined) {
          fuera[c] = null;
          continue;
        }
        let valor;
        try {
          valor = congelar(leerDocumento(registro.clave(c), c, texto));
        } catch (e) {
          if (e && e.versionMayor) bloquearPorVersion(e.info);
          else {
            // Quien lee un mes antiguo solo dice que «falta»: sin esto no quedaría nada de un documento dañado.
            avisar(`No se puede leer ${c} del servidor:`, textoError(e));
            apuntarError("motor.ilegible", e);
          }
          throw e;
        }
        existio.add(c);
        visto = observar(visto, maxSelloDe(registro.clave(c), valor, t), t);
        fuera[c] = valor;
      }
      marcarConexion(true);
    }
    // Todo a la vez y recogido junto: si la lectura del servidor falla, las esperas de las claves escuchadas no se quedan
    // sin recoger (saldría un error en la consola; M3 de la revisión de S3a).
    await Promise.all([...esperas, ...(delServidor.length ? [leerDelServidor()] : [])]);
    return { valores: fuera, incompletas };
  }

  // Hace ahora, en una transacción y sin pasar por la cola, una operación `soloDirecta` (diseño de S3, §2.4): las del entreno
  // que leen todos los meses (corregir o borrar un entreno pasado, importar, deshacer una importación, rehacer el índice).
  // Necesitan conexión: no caben en la cola (una importación de dos años ocupa más que su presupuesto) y no se pueden
  // enseñar antes de hacerlas. Cada intento hace lo mismo que un envío: lee, mira versión y pausa (protegerVersiones), migra,
  // aplica, escribe solo lo que cambia y comprueba que no haya desaparecido una clave que existía. Con un id y una `creada`
  // del reloj del motor, como las de la cola (sus sellos ganan a lo que este aparato ha visto).
  // Devuelve `{ resultado, repetir?, escritas }`: «aplicada», «hecha» (no cambiaba nada; también al repetirse tras una
  // respuesta perdida), «descartada» (lo que editaba ya no existe) o «repetir» (le falta leer algo: `repetir` dice qué
  // claves; no se ha escrito nada). No avisa por su cuenta: decide la pantalla. Lanza sin conexión, con la app bloqueada,
  // con la cuenta eliminada, si el servidor lo rechaza o si la operación lanza. Lo que se ve se pone al día con las fotos.
  async function directa(nombre, args) {
    try {
      return await hacerDirecta(nombre, args);
    } catch (e) {
      // La pantalla dice «hace falta conexión» falle por lo que falle, y en la consola no queda nada: aquí es donde se cuenta.
      if (vivo) apuntarError("motor.directa", e, nombre);
      throw e;
    }
  }
  async function hacerDirecta(nombre, args) {
    if (!vivo) throw errorCerrado();
    if (bloqueo) throw errorVersionMayor(bloqueo);
    const def = registro.operacion(nombre);
    if (!def) throw new Error(`Operación desconocida: ${nombre}`);
    if (!def.soloDirecta) throw new Error(`${nombre} no es una operación directa: va por la cola (hacer)`);
    const argsCopia = congelar(copiaJSON(args));
    const claves = registro.clavesDe({ op: nombre, args: argsCopia });
    if (!claves) throw new Error(`No se han podido calcular las claves de ${nombre}`);
    if (cuentaEliminada) throw errorCuentaEliminada(claves[0]);
    const t = ahora();
    const guardada = leerGuardada();
    if (!guardada) throw errorVersionMayor(bloqueo || {});
    visto = observar(visto, maxCreada([...guardada.ops, ...memoria, ...locales], t), t);
    const creada = siguienteCreada(t, visto);
    visto = creada;
    const entrada = congelar({ id: nuevoId(), op: nombre, args: argsCopia, creada, claves, estado: PENDIENTE });
    const existian = new Set(claves.filter((k) => existio.has(k)));
    let r;
    try {
      r = await obtenerNube().transaccion(claves, (leidos) => {
        const x = aplicarGrupo({ registro, leidos, claves, entradas: [entrada], ahora: ahora(), existian, directa: true });
        return { escribir: x.escribir, resultados: x.resultados, apartar: x.apartar, existentes: x.existentes, vistoMax: x.vistoMax, repetir: x.repetir, escritas: Object.keys(x.escribir) };
      });
    } catch (e) {
      if (vivo) {
        if (e && e.versionMayor) bloquearPorVersion(e.info);
        else if (e && e.cuentaEliminada) marcarCuentaEliminada(e.clave);
        else if (e && e.code === "unavailable") marcarConexion(false);
      }
      throw e;
    }
    if (!vivo) throw errorCerrado();
    marcarConexion(true);
    visto = observar(visto, r.vistoMax, ahora());
    [...(r.existentes || []), ...(r.escritas || [])].forEach((k) => existio.add(k));
    if (r.apartar && r.apartar.length) {
      const a = r.apartar[0];
      avisar(`La operación directa ${nombre} no se ha podido hacer (${a.motivo}${a.error ? ": " + a.error : ""}).`);
      const e = new Error(`${nombre}: ${a.error || a.motivo}`);
      e.motivo = a.motivo;
      throw e;
    }
    const resultado = r.resultados ? r.resultados[entrada.id] : undefined;
    return { resultado, ...(resultado === REPETIR ? { repetir: (r.repetir && r.repetir[entrada.id]) || [] } : {}), escritas: r.escritas || [] };
  }

  function suscribir(clave, fn) {
    if (!suscriptores.has(clave)) suscriptores.set(clave, new Set());
    suscriptores.get(clave).add(fn);
    return () => {
      const s = suscriptores.get(clave);
      if (s) s.delete(fn);
    };
  }
  function suscribirEstado(fn) {
    suscriptoresEstado.add(fn);
    return () => suscriptoresEstado.delete(fn);
  }
  // Las entradas de la cola tal como están (para «Descargar mis datos», que saca las apartadas aparte, y para las
  // pruebas): copia, sin tocar nada.
  function entradas() {
    return { guardadas: copiaJSON(cola.ops), soloEnMemoria: copiaJSON([...memoria, ...locales]) };
  }
  // Cuántas operaciones pendientes puede enviar esta copia de la app (las que conoce). Las desconocidas (de una versión
  // más nueva) también están pendientes, pero no saldrán desde aquí: la diferencia con `estado().pendientes` son esas.
  function porEnviar() {
    return [...cola.ops, ...memoria, ...locales].filter((e) => e.estado === PENDIENTE && registro.operacion(e.op)).length;
  }
  // Los cambios de este aparato que no se han guardado en la cuenta y no van a salir desde esta copia: los apartados y
  // los pendientes que esta copia no conoce; y, con el envío parado por un ritmo anormal (no sale nada hasta recargar),
  // todos los pendientes. «Descargar mis datos» los saca aparte (§5.11): la descarga es un derecho y no puede depender de
  // que salgan. Copia, sin tocar nada.
  // Las que no están apartadas llevan en la copia el porqué (`motivo`): «desconocida» (de una versión más nueva) o «parado»
  // (el envío parado); la cola no cambia (revisión de S1b, ronda 2, N2).
  function sinGuardar() {
    return copiaJSON([...cola.ops, ...memoria, ...locales]
      .filter((e) => e.estado === APARTADA || (e.estado === PENDIENTE && (parado || !registro.operacion(e.op))))
      .map((e) => (e.estado === APARTADA ? e : { ...e, motivo: registro.operacion(e.op) ? "parado" : MOTIVOS.DESCONOCIDA })));
  }
  // Envía ya lo que se pueda y espera a que salga (§5.11: «Descargar mis datos» no exporta cambios sin confirmar como si
  // lo estuvieran). Resuelve cuando ya no queda nada que esta copia pueda enviar (`porEnviar` a 0; lo de `sinGuardar` no
  // cuenta, porque no saldrá desde aquí), y también con el envío parado por un ritmo anormal: entonces ya no sale nada
  // más y todo lo pendiente está en `sinGuardar`, así que la descarga puede seguir (revisión de S1b, S3; es justo cuando
  // más falta hace). Rechaza si la app está bloqueada (versión más nueva, cuenta eliminada), si el motor se cierra o si
  // al cabo de `limiteMs` aún queda algo (casi siempre, sin conexión): quien espera decide qué hacer.
  function esperarEnvio({ limiteMs = 15000 } = {}) {
    return new Promise((resolver, rechazar) => {
      let terminado = false;
      let cancelarLimite = null;
      const fin = (err) => {
        if (terminado) return;
        terminado = true;
        if (cancelarLimite) cancelarLimite();
        suscriptoresEstado.delete(mirar);
        if (err) rechazar(err);
        else resolver();
      };
      const noSale = (texto) => {
        const e = new Error(texto);
        e.code = "unavailable";
        return e;
      };
      function mirar() {
        if (!vivo) fin(noSale("El motor de sincronización está cerrado"));
        else if (bloqueo || cuentaEliminada) fin(noSale("La app está bloqueada: los cambios no pueden salir"));
        else if (parado || porEnviar() === 0) fin();
      }
      suscriptoresEstado.add(mirar);
      cancelarLimite = ent.programar(() => {
        cancelarLimite = null;
        if (!terminado && porEnviar() === 0 && vivo) fin();
        else fin(noSale("Los cambios de este aparato no han podido salir a tiempo (¿sin conexión?)"));
      }, limiteMs);
      mirar();
      if (!terminado) enviar({ forzar: true });
    });
  }

  function iniciar() {
    if (iniciado || !vivo) return;
    iniciado = true;
    const g = leerGuardada();
    if (g) cola = g;
    // Al abrir: las colas de pestaña que queden se adoptan (con cerrojos, todas; sin ellos, las abandonadas), y las
    // apartadas que quizá esta versión ya sabe hacer se vuelven a probar.
    adoptarColas({ soloAbandonadas: !cerrojos });
    modificarCola((c) => reanudarApartadas(c));
    escuchando = true;
    clavesAEscuchar().forEach(escucharClave);
    const mas = (f) => {
      if (typeof f === "function") quitarEventos.push(f);
    };
    if (typeof ent.alCambiarAlmacen === "function") {
      mas(ent.alCambiarAlmacen((clave) => {
        if (!vivo || (clave !== null && clave !== claveC)) return;
        const leida = leerGuardada();
        if (!leida) return;
        cola = leida;
        recalcular();
        if (leida.ops.some((e) => e.estado === PENDIENTE)) programarEnvio(ESPERA_AGRUPAR_MS, { agrupar: true });
      }));
    }
    // Al ocultarse la app (en iOS se congela enseguida): se envía ya, aunque sea a medias (si se queda a medias, se
    // repite: para eso son idempotentes).
    if (typeof ent.alOcultar === "function") mas(ent.alOcultar(() => enviar({ forzar: true })));
    // Al volver la conexión o la app: se olvidan las esperas, se vuelven a abrir las escuchas que fallaron y se envía.
    if (typeof ent.alVolver === "function") {
      mas(ent.alVolver(() => {
        if (!vivo) return;
        fallos.clear();
        esperaHasta.clear();
        if (escuchando) clavesAEscuchar().forEach(escucharClave);
        enviar();
      }));
    }
    if (!cerrojos) programarRepaso();
    programarEnvio(0);
    emitirEstado();
  }

  // «Eliminar cuenta» (§5.8): antes de llamar a la función se paran las escuchas (si no, este aparato vería un momento la
  // pantalla de «cuenta eliminada» antes de cerrar sesión); si la función falla, se vuelve a escuchar.
  function dejarDeEscuchar() {
    escuchando = false;
    pararEscuchas();
  }
  function volverAEscuchar() {
    if (!vivo || bloqueo || cuentaEliminada) return;
    escuchando = true;
    clavesAEscuchar().forEach(escucharClave);
    enviar();
  }

  // Cierra el motor (cerrar sesión, «Eliminar cuenta», otra cuenta): se paran escucha y envío, y lo que llegue tarde de
  // esta sesión ya no toca nada (§5.8). Con `borrarCola`, la cola de la cuenta se borra del aparato (y las colas de
  // pestaña y la ilegible): al cerrar sesión con «cerrar igualmente» (D-R4-4) y cuando se confirma que la cuenta ya no
  // existe, para no dejar datos de salud de esa cuenta en el aparato. Lo que solo estaba en la memoria se pierde (como
  // hoy, si se cierra la app).
  function cerrar({ borrarCola = false } = {}) {
    if (vivo) {
      vivo = false;
      escuchando = false;
      pararEscuchas();
      cancelarEnvio();
      if (temporizadorRepaso) temporizadorRepaso();
      temporizadorRepaso = null;
      if (temporizadorCuenta) temporizadorCuenta();
      temporizadorCuenta = null;
      quitarEventos.splice(0).forEach((f) => {
        try {
          f();
        } catch (e) {
          // ya no estaba
        }
      });
      rechazarTodasLasCargas(errorCerrado("Sesión cerrada"));
      memoria = [];
      locales = [];
    }
    if (borrarCola && ent.almacenLocal) {
      try {
        const nombres = typeof ent.almacenLocal.claves === "function" ? ent.almacenLocal.claves() : [];
        const suyas = nombres.filter((n) => n === claveCola(uid) || n === claveColaIlegible(uid) || pestanaDeClave(n, uid));
        new Set([claveC, ...suyas]).forEach((n) => ent.almacenLocal.removeItem(n));
      } catch (e) {
        avisar("No se ha podido borrar la cola de cambios del aparato:", textoError(e));
        apuntarError("motor.colaLocal", e);
      }
      cola = colaVacia();
    }
    emitirEstado();
    suscriptoresEstado.clear();
    suscriptores.clear();
  }

  return Object.freeze({
    iniciar,
    cargar,
    usar,
    leer,
    valor: (clave) => valores.get(clave),
    suscribir,
    hacer,
    directa,
    estado,
    suscribirEstado,
    entradas,
    porEnviar,
    sinGuardar,
    esperarEnvio,
    enviarYa: () => enviar({ forzar: true }),
    dejarDeEscuchar,
    volverAEscuchar,
    cerrar,
  });
}

// ---------- El entorno de verdad ----------
// Lo que el motor necesita del navegador, sacado de los objetos que le pasa auth-bootstrap.jsx (`{ window, document,
// navigator }`): así este módulo no toca nada global y las pruebas le dan uno falso.
export function entornoDelNavegador({ window: w, document: d, navigator: n }) {
  let ls = null;
  try {
    ls = w.localStorage;
  } catch (e) {
    ls = null;
  }
  const aleatorio = () => {
    const bytes = new Uint8Array(12);
    w.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
  };
  const cerrojos = n && n.locks && typeof n.locks.request === "function" ? n.locks : null;
  // La pestaña solo hace falta sin cerrojos (cola de respaldo). Se guarda en sessionStorage, que es de cada pestaña y
  // sobrevive a recargarla: así, al recargar, la pestaña sigue con su cola en vez de esperar 10 minutos a adoptarla.
  let idPestana = null;
  if (!cerrojos) {
    try {
      idPestana = w.sessionStorage.getItem("fooddraft:pestana");
      if (!idPestana) {
        idPestana = aleatorio();
        w.sessionStorage.setItem("fooddraft:pestana", idPestana);
      }
    } catch (e) {
      idPestana = idPestana || aleatorio();
    }
  }
  return {
    ahora: () => Date.now(),
    programar: (fn, ms) => {
      const id = w.setTimeout(fn, ms);
      return () => w.clearTimeout(id);
    },
    almacenLocal: ls ? {
      getItem: (k) => ls.getItem(k),
      setItem: (k, v) => ls.setItem(k, v),
      removeItem: (k) => ls.removeItem(k),
      claves: () => Object.keys(ls),
    } : null,
    cerrojos,
    alCambiarAlmacen: (fn) => {
      const h = (e) => fn(e.key);
      w.addEventListener("storage", h);
      return () => w.removeEventListener("storage", h);
    },
    alOcultar: (fn) => {
      const v = () => {
        if (d.visibilityState === "hidden") fn();
      };
      const p = () => fn();
      d.addEventListener("visibilitychange", v);
      w.addEventListener("pagehide", p);
      return () => {
        d.removeEventListener("visibilitychange", v);
        w.removeEventListener("pagehide", p);
      };
    },
    alVolver: (fn) => {
      const v = () => {
        if (d.visibilityState === "visible") fn();
      };
      const o = () => fn();
      d.addEventListener("visibilitychange", v);
      w.addEventListener("online", o);
      return () => {
        d.removeEventListener("visibilitychange", v);
        w.removeEventListener("online", o);
      };
    },
    consola: w.console,
    idPestana,
    aleatorio,
  };
}
