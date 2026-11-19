// ---------- ui/estado/entreno.js ----------
// Hook del módulo de entreno: el catálogo (ejercicios propios, personalización, rutinas, ajustes), el
// índice, la sesión en curso (borrador) con su guardado seguro, los meses de entrenos bajo demanda y la
// cola de envíos pendientes. Toda la lógica pura está en logica/entreno-*.js; aquí solo se lee y escribe
// con window.storage y localStorage, y se envuelven las operaciones para las pantallas de ui/entreno/.
// Como el resto de hooks de ui/estado/, no importa ningún otro: los datos (para el peso corporal del
// perfil) le llegan desde app.jsx.
//
// Reglas de guardado (CLAUDE.md, «Entrenamiento»; diseño en local/ideas/gimnasio/03-…, §5.3):
// 1. Cada cambio del borrador va al instante a localStorage y, con 2,5 s de retraso y al ocultarse la app,
//    a la nube. Al cargar gana el de `actualizado` mayor (este dispositivo o la nube). Un «no hay entreno» solo
//    vacía la nube si allí está una sesión que se cerró aquí (R4, arreglo S0b: borradorParaSubir).
// 2. Al terminar, la sesión entra en la cola local; se escribe en su mes y, si va bien, se actualiza el
//    índice y sale de la cola. Si falla (sin conexión en el gimnasio), se reintenta al cargar y con `online`.
// 3. Editar o borrar una sesión pasada reescribe su mes y reconstruye el índice.
// 4. Nunca window.storage.list(): los meses se conocen por el índice.
import { useState, useEffect, useRef, useMemo } from "react";
import { uid } from "comun";
import { listaEjercicios, ejercicioPorId } from "entreno-ejercicios";
import { anteriorEquivalente, fechaLocal } from "entreno-calculo";
import * as S from "entreno-sesion";
import {
  CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR, claveMes, mesDe, migrarCatalogo, migrarMes, migrarIndice,
  migrarBorrador, anadirSesionAMes, quitarSesionDeMes, reconstruirIndice, actualizarIndiceConSesion,
  borradorParaSubir, anotarCierre, decidirBorradorAlCargar, encolar, quitarDeCola, mesesAReconstruir, indiceVacio,
  clavesLocalesEntreno, migrarLocalesEntreno, VERSION_BORRADOR,
} from "entreno-almacen";

// Copias de este dispositivo (comodidad y red de seguridad, ver la excepción documentada en el diseño:
// aquí localStorage guarda el borrador para que no dependa de la red, pero los datos definitivos siguen
// en la cuenta). Sus claves llevan la cuenta (clavesLocalesEntreno): ver useEntreno.
const RETRASO_NUBE_MS = 2500;

// Claves locales de la cuenta que ha iniciado sesión. La primera vez, pasa a ella las copias de antes, que
// no llevaban cuenta (migrarLocalesEntreno, logica/entreno-almacen.js).
function clavesLocalesDeLaCuenta() {
  const cuenta = window.cuentaId || "sin-cuenta";
  try {
    migrarLocalesEntreno(localStorage, cuenta);
  } catch (e) {
    // sin localStorage: no hay nada que migrar
  }
  return clavesLocalesEntreno(cuenta);
}

function leerLocal(clave, porDefecto) {
  try {
    const v = localStorage.getItem(clave);
    return v ? JSON.parse(v) : porDefecto;
  } catch (e) {
    return porDefecto;
  }
}
function escribirLocal(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch (e) {
    // sin localStorage (navegación privada muy restrictiva) solo queda la nube
  }
}

async function leerNube(clave) {
  const res = await window.storage.get(clave, false);
  return res && res.value ? JSON.parse(res.value) : null;
}
const escribirNube = (clave, valor) => window.storage.set(clave, JSON.stringify(valor), false);

// Si lo que no se ha podido leer es de una versión más nueva de la app y lo ha parado la migración (capa 2 de
// logica/versiones.js) sin que window.storage lo viera, se bloquea igual: aquí los errores de lectura se recogen sin
// llegar a useCargaInicial (el entreno sigue sin conexión), y sin esto el borrador, ya dado por leído, se volvería a
// subir encima (revisión de R12, ronda 2, R2-3). Hoy no pasa: la capa 1 corta antes.
function siVersionMayor(e) {
  if (e && e.versionMayor && window.storage && typeof window.storage.bloquearPorVersion === "function") {
    window.storage.bloquearPorVersion(e.info);
  }
}

const mesActual = () => fechaLocal(Date.now()).slice(0, 7);

export function useEntreno(data) {
  // Se calculan una vez, antes de la primera lectura de la cola (el estado inicial de `cola`).
  const locales = useRef(null);
  if (!locales.current) locales.current = clavesLocalesDeLaCuenta();
  const LOCAL_BORRADOR = locales.current.borrador;
  const LOCAL_COLA = locales.current.cola;
  const [catalogo, setCatalogo] = useState(null);
  const [indice, setIndice] = useState(indiceVacio());
  const [borrador, setBorrador] = useState(null);
  const [meses, setMeses] = useState({});
  const [cola, setCola] = useState(() => leerLocal(LOCAL_COLA, []));
  const [sesionVisible, setSesionVisible] = useState(false);
  // "ok" | "pendiente": si algo (el borrador o un entreno terminado) aún no ha llegado a la nube. Lo
  // enseña la sesión como «Guardado en este móvil».
  const [nube, setNube] = useState("ok");

  const pesoCorporal = (data && data.perfil && Number(data.perfil.peso)) || null;
  const ref = useRef({});
  ref.current.borrador = borrador;
  ref.current.indice = indice;
  ref.current.catalogo = catalogo;
  ref.current.meses = meses;
  ref.current.pesoCorporal = pesoCorporal;
  const temporizadorNube = useRef(null);
  // Lo que este aparato quiere que haya en la nube como borrador: el mismo envoltorio que guarda en localStorage,
  // `{ sesion, actualizado, cerradas? }` (`cerradas`: las últimas sesiones terminadas o descartadas aquí, con su
  // hora). Se sube con la hora en que se decidió y no con la de la subida: antes un «no hay entreno» que salía tarde
  // parecía más reciente de lo que era (R4, arreglo S0b; ver borradorParaSubir).
  const envoltorioPropio = useRef(null);
  // Las subidas del borrador van de una en una: la de un «no hay entreno» lee la nube antes de escribir, y no
  // puede leerla mientras aún está en camino una subida anterior de este mismo aparato (vería la nube de antes y
  // decidiría mal). Como cada subida sube lo último que quiere el aparato, basta con una en espera: si ya hay una,
  // no se añade otra (sin conexión se amontonarían y, al volver, escribirían lo mismo una y otra vez).
  const subidas = useRef(Promise.resolve());
  const subidaEnEspera = useRef(false);
  // El borrador tiene algo que quizá no ha llegado a la nube (no se pudo leer al abrir, o una subida falló). Va
  // aparte de `nube`, que también lleva la cola de terminados: procesarCola lo pondría en «ok» sin haber subido el
  // borrador, y al volver la conexión ya no se intentaría (revisión de S0b, ronda 1, hallazgo 2).
  const borradorSinSubir = useRef(false);
  // Al abrir no se pudo leer la nube: lo que se enseña es la copia del aparato, sin comparar con nada. La primera
  // subida que lea la nube tiene que decidir como lo habría hecho la carga con conexión (decidirBorradorAlCargar), y
  // no subir a ciegas una sesión vieja del aparato encima de algo más nuevo (revisión de S0b, ronda 2, R2-1).
  // `envoltorioDeCarga` es lo que quedó al abrir, para saber si la persona ha tocado algo desde entonces.
  const cargaSinLeer = useRef(false);
  const envoltorioDeCarga = useRef(null);
  const ultimoCatalogo = useRef(null);
  // Si la carga de un documento falló (sin conexión al abrir), no se escribe encima hasta haberlo leído
  // bien: escribir un catálogo vacío sobre el bueno sería perder las rutinas.
  const cargaFiable = useRef({ catalogo: false, indice: false });
  const indiceIncompleto = useRef(false);
  const procesandoCola = useRef(false);

  const ejercicioDe = (id) => ejercicioPorId(ref.current.catalogo, id);

  // ---------- Carga ----------
  async function cargarCatalogo() {
    try {
      const guardado = await leerNube(CLAVE_CATALOGO);
      const { valor, changed } = migrarCatalogo(guardado);
      ultimoCatalogo.current = guardado && changed ? null : JSON.stringify(valor);
      cargaFiable.current.catalogo = true;
      setCatalogo(valor);
    } catch (e) {
      siVersionMayor(e);
      if (!ref.current.catalogo) setCatalogo(migrarCatalogo(null).valor);
    }
  }

  async function cargarIndice() {
    try {
      const { valor, reconstruir: incompleto } = migrarIndice(await leerNube(CLAVE_INDICE));
      cargaFiable.current.indice = true;
      // Un índice de antes de G4 no sabe la última sesión de cada rutina: se reconstruye una vez, cuando
      // ya hay datos (ver el efecto de «comprobado» más abajo).
      indiceIncompleto.current = incompleto;
      setIndice(valor);
      return valor;
    } catch (e) {
      siVersionMayor(e);
      return ref.current.indice;
    }
  }

  async function cargarBorrador() {
    const local = leerLocal(LOCAL_BORRADOR, null);
    let enNube = null;
    let nubeLeida = false;
    try {
      enNube = migrarBorrador(await leerNube(CLAVE_BORRADOR)).valor;
      nubeLeida = true;
    } catch (e) {
      siVersionMayor(e);
      setNube("pendiente");
    }
    // Qué sesión se enseña, qué envoltorio es el de este aparato a partir de ahora y si hay algo sin subir
    // (decidirBorradorAlCargar, logica/entreno-almacen.js: R4, arreglo S0b).
    const enCola = leerLocal(LOCAL_COLA, []).map((s) => s && s.id).filter(Boolean);
    const { sesion, propio, subir } = decidirBorradorAlCargar(local, enNube, { nubeLeida, enCola });
    setBorrador(sesion);
    envoltorioPropio.current = propio;
    // Sin haber leído la nube no se sabe si lo de este aparato ya está allí: se intenta al volver la conexión.
    cargaSinLeer.current = !nubeLeida;
    envoltorioDeCarga.current = propio;
    if (!nubeLeida) borradorSinSubir.current = true;
    if (subir) subirBorrador();
  }

  // Las cuatro lecturas no dependen entre sí y cada una se ocupa de sus errores: a la vez. Si el catálogo o
  // el índice no se han podido leer, se lanza al final: así useCargaInicial lo cuenta como fallo y
  // «Reintentar» vuelve a llamar a esta función. Antes no lanzaba nunca y, tras abrir sin conexión y
  // reintentar, FitDraft seguía enseñando un catálogo sin rutinas y un historial vacío hasta recargar la app
  // (sin perder nada, porque `cargaFiable` impide escribir, pero parecía que se había perdido). El borrador
  // no cuenta: tiene su copia en el dispositivo y, si falla la nube, `nube` ya queda «pendiente».
  async function cargar() {
    await Promise.all([cargarCatalogo(), cargarIndice(), cargarBorrador(), cargarMes(mesActual())]);
    if (!cargaFiable.current.catalogo || !cargaFiable.current.indice) {
      throw new Error("No se ha podido leer el catálogo o el índice del entreno");
    }
  }

  // Lee un mes (una sola vez: queda en memoria). Devuelve su documento.
  // Si la lectura falla, lo que se devuelve (lo que ya hubiera en memoria, o un mes vacío) **no** se guarda
  // en memoria: un mes vacío por error parecería un mes sin entrenos, y quien reconstruyera el índice o
  // exportara con él lo daría por bueno (riesgo D4). Con `estricto`, el error se lanza en vez de devolver
  // nada: lo usan reconstruir el índice, exportar, deshacer una importación y corregir sesiones pasadas, que
  // no pueden seguir con un mes que no se ha leído.
  async function cargarMes(mes, { forzar = false, estricto = false } = {}) {
    if (!forzar && ref.current.meses[mes]) return ref.current.meses[mes];
    let doc;
    try {
      doc = migrarMes(await leerNube(claveMes(mes)), mes).valor;
    } catch (e) {
      siVersionMayor(e);
      if (estricto) throw e;
      return ref.current.meses[mes] || migrarMes(null, mes).valor;
    }
    ref.current.meses = { ...ref.current.meses, [mes]: doc };
    setMeses((m) => ({ ...m, [mes]: doc }));
    return doc;
  }

  // Todos los meses que tienen entrenos (exportar, gráficas de todo el periodo, reconstruir el índice).
  // `extra`: meses que aún no están en el índice (los que acaba de escribir una importación). Si alguno no se
  // puede leer, lanza: mejor un aviso de «hace falta conexión» que un resultado al que le faltan meses.
  async function cargarTodosLosMeses(extra = []) {
    const lista = mesesAReconstruir([ref.current.indice], [mesActual(), ...extra]);
    const docs = [];
    for (const mes of lista) docs.push(await cargarMes(mes, { estricto: true }));
    return docs;
  }

  // Para enseñar (gráficas de la ficha, Progreso, informes de Cuerpo): todos los meses que se puedan leer,
  // sin cortar en el primero que falle, y cuántos faltan. Quien pinta avisa de que lo que ve puede estar
  // incompleto (`faltan > 0`) en vez de darlo por bueno en silencio. Quien escribe a partir de los meses
  // (reconstruir, exportar...) usa cargarTodosLosMeses, que sí corta.
  async function leerMesesDisponibles() {
    const lista = mesesAReconstruir([ref.current.indice], [mesActual()]);
    const docs = [];
    let faltan = 0;
    for (const mes of lista) {
      try {
        docs.push(await cargarMes(mes, { estricto: true }));
      } catch (e) {
        faltan++;
      }
    }
    return { docs, faltan };
  }

  async function guardarIndice(nuevo) {
    if (!cargaFiable.current.indice) {
      // El índice no se leyó bien al abrir (sin conexión), así que `nuevo` se calculó sobre uno vacío: solo
      // conoce los meses que se han tocado desde entonces. Escribirlo tal cual dejaría huérfanos todos los
      // meses anteriores, porque los meses solo se conocen por el índice (riesgo D3). Se lee ahora el de la
      // nube y se reconstruye a partir de la unión de sus meses y los de `nuevo`. Si tampoco se puede leer,
      // se queda en memoria sin escribir nada.
      let remoto;
      try {
        remoto = migrarIndice(await leerNube(CLAVE_INDICE)).valor;
      } catch (e) {
        siVersionMayor(e);
        ref.current.indice = nuevo;
        setIndice(nuevo);
        return;
      }
      cargaFiable.current.indice = true;
      ref.current.indice = remoto;
      setIndice(remoto);
      await reconstruir(mesesAReconstruir([nuevo]));
      return;
    }
    ref.current.indice = nuevo;
    setIndice(nuevo);
    try { await escribirNube(CLAVE_INDICE, nuevo); } catch (e) { /* se corrige solo: ver comprobarIndice */ }
  }

  async function reconstruir(extra = []) {
    const docs = await cargarTodosLosMeses(extra);
    const nuevo = reconstruirIndice(docs, ejercicioDe, ref.current.pesoCorporal);
    await guardarIndice(nuevo);
    return nuevo;
  }

  // Comprobación del índice: si el nº de sesiones del mes actual no cuadra con lo que dice el índice (otra
  // copia de la app terminó un entreno y no llegó a actualizarlo, o se perdió una escritura), se
  // reconstruye leyendo los meses.
  async function comprobarIndice() {
    const mes = mesActual();
    const doc = await cargarMes(mes, { estricto: true });
    const enIndice = (ref.current.indice.meses || {})[mes] || 0;
    if ((doc.sesiones || []).length !== enIndice) await reconstruir();
  }

  // ---------- Cola de envíos ----------
  async function procesarCola() {
    if (procesandoCola.current) return;
    procesandoCola.current = true;
    try {
      let pendientes = leerLocal(LOCAL_COLA, []);
      for (const sesion of pendientes) {
        const mes = mesDe(sesion.inicio);
        let doc;
        try {
          doc = migrarMes(await leerNube(claveMes(mes)), mes).valor;
          const yaEstaba = doc.sesiones.some((s) => s.id === sesion.id);
          doc = anadirSesionAMes(doc, sesion);
          await escribirNube(claveMes(mes), doc);
          ref.current.meses = { ...ref.current.meses, [mes]: doc };
          setMeses((m) => ({ ...m, [mes]: doc }));
          // Si ya estaba (un reintento tras escribir el mes pero sin llegar a quitarlo de la cola), sumarla
          // otra vez descuadraría el índice: se reconstruye.
          if (yaEstaba) await reconstruir();
          else await guardarIndice(actualizarIndiceConSesion(ref.current.indice, sesion, ejercicioDe, ref.current.pesoCorporal));
        } catch (e) {
          siVersionMayor(e);
          setNube("pendiente");
          return;
        }
        pendientes = quitarDeCola(leerLocal(LOCAL_COLA, []), sesion.id);
        escribirLocal(LOCAL_COLA, pendientes);
        setCola(pendientes);
      }
      if (!pendientes.length) setNube((n) => (n === "pendiente" && !temporizadorNube.current && !borradorSinSubir.current ? "ok" : n));
    } finally {
      procesandoCola.current = false;
    }
  }

  // ---------- Borrador ----------
  const marcarNubeAlDia = () => setNube(leerLocal(LOCAL_COLA, []).length ? "pendiente" : "ok");

  // Sube lo último que quiere este aparato (no lo que había al pedir la subida: si entretanto ha cambiado, sale ya
  // lo nuevo). Una sesión en curso se sube como siempre; un «no hay entreno», solo si borradorParaSubir lo permite
  // con lo que hay en la nube en ese momento. Si no hace falta escribir, no es un fallo: en la nube manda otro
  // aparato (o ya no hay entreno), y este no tiene nada pendiente.
  //
  // Excepción: si al abrir no se pudo leer la nube (`cargaSinLeer`) y la persona no ha tocado nada desde entonces, lo
  // del aparato no se ha comparado con nada. Se decide como si se abriera ahora con conexión: si en la nube hay algo
  // más nuevo (un entreno que siguió o se terminó en otro aparato), no se escribe y se enseña lo de la nube, como al
  // abrir (R2-1). Si la persona ya ha tocado la sesión, lo del aparato es más nuevo y se sube como siempre (la misma
  // sesión en dos aparatos a la vez es de la sincronización completa, S3).
  async function subirAhora() {
    const propio = envoltorioPropio.current;
    try {
      let aSubir = propio;
      const trasCargaSinLeer = cargaSinLeer.current;
      if (trasCargaSinLeer || (propio && !propio.sesion)) {
        const enNube = migrarBorrador(await leerNube(CLAVE_BORRADOR)).valor;
        cargaSinLeer.current = false;
        if (trasCargaSinLeer && propio === envoltorioDeCarga.current) {
          const enCola = leerLocal(LOCAL_COLA, []).map((s) => s && s.id).filter(Boolean);
          const decision = decidirBorradorAlCargar(propio, enNube, { enCola });
          if (!decision.subir) {
            // Gana la nube: se enseña lo suyo, salvo que la persona haya tocado algo mientras se leía (entonces lo
            // suyo es más nuevo y su propia subida, ya programada, lo llevará).
            if (envoltorioPropio.current === propio) {
              ref.current.borrador = decision.sesion;
              setBorrador(decision.sesion);
              envoltorioPropio.current = decision.propio;
            }
            aSubir = null;
          } else aSubir = borradorParaSubir(decision.propio, enNube);
        } else aSubir = borradorParaSubir(propio, enNube);
      }
      if (aSubir) await escribirNube(CLAVE_BORRADOR, { ...aSubir, version: VERSION_BORRADOR });
      borradorSinSubir.current = false;
      marcarNubeAlDia();
    } catch (e) {
      siVersionMayor(e);
      borradorSinSubir.current = true;
      setNube("pendiente");
    }
  }

  function subirBorrador() {
    clearTimeout(temporizadorNube.current);
    temporizadorNube.current = null;
    if (subidaEnEspera.current) return subidas.current;
    subidaEnEspera.current = true;
    const tarea = subidas.current.then(() => {
      subidaEnEspera.current = false;
      return subirAhora();
    });
    subidas.current = tarea.catch(() => {});
    return tarea;
  }

  // Todo cambio de la sesión en curso pasa por aquí: se sella con la hora, se guarda al instante en este
  // dispositivo y se programa la subida a la nube. `cerrada`: al terminar o descartar (sesion null), el id de la
  // sesión que se cierra, que se apunta en `cerradas` con la hora del cierre. Los cierres se conservan también
  // mientras hay otra sesión en curso: puede que la subida de una sesión ya cerrada aún no haya llegado a la nube.
  function fijarBorrador(sesion, { cerrada = null } = {}) {
    const ahora = Date.now();
    const sellada = sesion ? { ...sesion, actualizado: ahora } : null;
    ref.current.borrador = sellada;
    setBorrador(sellada);
    // Si aún no hay envoltorio en memoria (no ha terminado de cargar), los cierres salen de la copia del aparato.
    const previo = envoltorioPropio.current || leerLocal(LOCAL_BORRADOR, null);
    const anteriores = (previo && previo.cerradas) || {};
    const cerradas = cerrada ? anotarCierre(anteriores, cerrada, ahora) : anteriores;
    const conCierres = Object.keys(cerradas).length ? { cerradas } : {};
    const envoltorio = sellada
      ? { sesion: sellada, actualizado: ahora, ...conCierres }
      : { sesion: null, actualizado: ahora, ...conCierres };
    envoltorioPropio.current = envoltorio;
    escribirLocal(LOCAL_BORRADOR, envoltorio);
    // `nube` no pasa a «pendiente» aquí: los 2,5 s de espera son lo normal y avisar en cada toque sería
    // ruido. Solo cambia si la subida falla (ver subirBorrador).
    clearTimeout(temporizadorNube.current);
    temporizadorNube.current = setTimeout(subirBorrador, RETRASO_NUBE_MS);
  }

  function cambiar(fn) {
    const actual = ref.current.borrador;
    if (!actual) return;
    const nueva = fn(actual);
    if (nueva !== actual) fijarBorrador(nueva);
  }

  // Al ocultarse la app (se bloquea el móvil, se cambia de app) se sube ya lo pendiente; al volver la
  // conexión, también, y se vacía la cola.
  useEffect(() => {
    function alCambiarVisibilidad() {
      if (document.visibilityState === "hidden" && temporizadorNube.current) subirBorrador();
      // Con cobertura débil, `navigator.onLine` puede seguir en «sí» y el evento `online` no llega nunca: al volver a
      // la app, si algo quedó sin subir, se reintenta igual que al volver la conexión.
      else if (document.visibilityState === "visible" && (nube === "pendiente" || borradorSinSubir.current)) alVolverConexion();
    }
    function alVolverConexion() {
      if (!cargaFiable.current.catalogo) cargarCatalogo();
      if (temporizadorNube.current || nube === "pendiente" || borradorSinSubir.current) subirBorrador();
      procesarCola();
    }
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    window.addEventListener("online", alVolverConexion);
    return () => {
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      window.removeEventListener("online", alVolverConexion);
    };
  });

  // Cuando ya hay datos (el peso corporal hace falta para el volumen de los ejercicios de peso corporal):
  // vaciar la cola y comprobar el índice, una vez.
  const comprobado = useRef(false);
  useEffect(() => {
    if (!catalogo || !data || comprobado.current) return;
    comprobado.current = true;
    (async () => {
      await procesarCola();
      try {
        if (indiceIncompleto.current) {
          await reconstruir();
          indiceIncompleto.current = false;
        } else await comprobarIndice();
      } catch (e) { /* se reintentará la próxima vez */ }
    })();
  }, [catalogo, data]);

  // ---------- Catálogo: guardado con retraso, como la despensa ----------
  useEffect(() => {
    if (!catalogo) return undefined;
    const texto = JSON.stringify(catalogo);
    if (texto === ultimoCatalogo.current || !cargaFiable.current.catalogo) return undefined;
    const id = setTimeout(() => {
      window.storage.set(CLAVE_CATALOGO, texto, false).then(() => { ultimoCatalogo.current = texto; }).catch(() => {});
    }, 500);
    return () => clearTimeout(id);
  }, [catalogo]);

  function cambiarCatalogo(fn) {
    setCatalogo((c) => (c ? fn(c) : c));
  }

  const lista = useMemo(() => listaEjercicios(catalogo), [catalogo]);
  const ajustes = (catalogo && catalogo.ajustes) || migrarCatalogo(null).valor.ajustes;
  // «Anterior» de un ejercicio. Con `contexto` ({ rutinaId, ocurrencia }), el equivalente de G4: lo que se
  // hizo en la última sesión de esa rutina; sin él, la última vez a secas.
  const anteriorDe = (id, contexto) => anteriorEquivalente(ref.current.indice, id, contexto || {});
  const descansoDe = (id) => {
    const e = ejercicioDe(id);
    return e && e.descansoSeg !== undefined && e.descansoSeg !== null ? e.descansoSeg : null;
  };
  const opcionesSesion = () => ({ ajustes: ref.current.catalogo ? ref.current.catalogo.ajustes : ajustes, anteriorDe, descansoDe });
  // Descanso con el que entra un ejercicio nuevo en una rutina o en un entreno (G3).
  const descansoInicial = (id) => S.descansoInicial(id, opcionesSesion());

  // Sesiones de un mes para pintar: las del documento más las terminadas que aún esperan en la cola.
  function sesionesDeMes(mes) {
    const doc = meses[mes];
    const enDoc = (doc && doc.sesiones) || [];
    const pendientes = cola.filter((s) => mesDe(s.inicio) === mes && !enDoc.some((d) => d.id === s.id));
    return [...enDoc, ...pendientes].sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
  }

  // ---------- Acciones ----------
  return {
    cargar, cargado: !!catalogo, catalogo, ajustes, lista, indice, borrador, meses, cola, nube, pesoCorporal,
    ejercicioDe, anteriorDe, descansoInicial,
    // El perfil, para el mapa corporal (hombre o mujer según su sexo; ui/comun/mapa-corporal.jsx).
    perfil: (data && data.perfil) || null,
    recordsDe: (id) => ((indice.ejercicios || {})[id] || {}).records || {},
    cargarMes, cargarTodosLosMeses, leerMesesDisponibles, sesionesDeMes, mesActual, reconstruir,

    // Visibilidad de la capa a pantalla completa de la sesión (la pastilla la vuelve a abrir).
    sesionVisible: sesionVisible && !!borrador,
    mostrarSesion: () => setSesionVisible(true),
    ocultarSesion: () => setSesionVisible(false),

    // Sesión en curso
    empezar(rutina = null) {
      fijarBorrador(S.nuevaSesion({ rutina, ahora: Date.now(), ...opcionesSesion() }));
      setSesionVisible(true);
    },
    anadirEjercicios: (ids) => cambiar((s) => S.anadirEjercicios(s, ids, opcionesSesion())),
    quitarEjercicio: (inst) => cambiar((s) => S.quitarEjercicio(s, inst)),
    anadirSerie: (inst) => cambiar((s) => S.anadirSerie(s, inst)),
    quitarSerie: (inst, id) => cambiar((s) => S.quitarSerie(s, inst, id)),
    cambiarTipoSerie: (inst, id, tipo) => cambiar((s) => S.cambiarTipoSerie(s, inst, id, tipo)),
    editarSerie: (inst, id, valores) => cambiar((s) => S.editarSerie(s, inst, id, valores)),
    marcarHecha: (inst, id) => cambiar((s) => S.marcarHecha(s, inst, id, Date.now(), opcionesSesion().ajustes)),
    desmarcar: (inst, id) => cambiar((s) => S.desmarcar(s, inst, id)),
    ajustarDescanso: (seg) => cambiar((s) => S.ajustarDescanso(s, seg)),
    descansoEjercicio: (inst, seg) => cambiar((s) => S.descansoEjercicio(s, inst, seg)),
    // Superseries (G11): unir un ejercicio con el siguiente o sacarlo de su superserie.
    unirSuperserie: (inst) => cambiar((s) => ({ ...s, ejercicios: S.unirSuperserie(s.ejercicios, s.ejercicios.findIndex((e) => e.inst === inst)) })),
    // «Superserie con…» (27-oct-2026): con el ejercicio elegido, esté donde esté (se coloca tras el grupo).
    superserieCon: (inst, otro) => cambiar((s) => ({ ...s, ejercicios: S.superserieCon(s.ejercicios, s.ejercicios.findIndex((e) => e.inst === inst), s.ejercicios.findIndex((e) => e.inst === otro)) })),
    separarSuperserie: (inst) => cambiar((s) => ({ ...s, ejercicios: S.separarSuperserie(s.ejercicios, s.ejercicios.findIndex((e) => e.inst === inst)) })),
    saltarDescanso: () => cambiar(S.saltarDescanso),
    // Descanso a mano (botón ⏱ de la barra de la sesión), sin marcar ninguna serie.
    iniciarDescanso: (segundos) => cambiar((s) => {
      const ahora = Date.now();
      return { ...s, descanso: { inicio: ahora, hasta: ahora + segundos * 1000, inst: null, avisado: false } };
    }),
    descansoAvisado: () => cambiar(S.descansoAvisado),
    sustituirHoy: (inst, id) => cambiar((s) => S.sustituirHoy(s, inst, id)),
    reordenar: (desde, hasta) => cambiar((s) => S.reordenar(s, desde, hasta)),
    notaEjercicio: (inst, texto) => cambiar((s) => S.notaEjercicio(s, inst, texto)),
    renombrarSesion: (nombre) => cambiar((s) => ({ ...s, nombre })),
    pausar: () => cambiar((s) => S.pausar(s, Date.now())),
    reanudar: () => cambiar((s) => S.reanudar(s, Date.now())),

    // Terminar: la sesión pasa a la cola (ya es definitiva en este dispositivo) y se intenta subir.
    // `actualizarRutina`: pasar a la rutina los cambios de estructura (ejercicios, orden, series) y de
    // descanso.
    async terminar(opciones = {}, { actualizarRutina = false } = {}) {
      const actual = ref.current.borrador;
      if (!actual) return null;
      const final = S.terminarSesion(actual, Date.now(), opciones);
      if (actualizarRutina && actual.rutinaId) {
        const hoy = fechaLocal(Date.now());
        cambiarCatalogo((c) => ({ ...c, rutinas: c.rutinas.map((r) => (r.id === actual.rutinaId ? S.aplicarARutina(r, final, hoy) : r)) }));
      }
      const nuevaCola = encolar(leerLocal(LOCAL_COLA, []), final);
      escribirLocal(LOCAL_COLA, nuevaCola);
      setCola(nuevaCola);
      setSesionVisible(false);
      fijarBorrador(null, { cerrada: actual.id });
      subirBorrador();
      await procesarCola();
      return final;
    },
    descartar() {
      // Sin entreno no hay nada que descartar (como en terminar): una segunda llamada no debe tocar el borrador.
      const actual = ref.current.borrador;
      if (!actual) return;
      setSesionVisible(false);
      fijarBorrador(null, { cerrada: actual.id });
      subirBorrador();
    },

    // Historial: corregir o borrar una sesión pasada (reescribe su mes y reconstruye el índice).
    async guardarSesionPasada(sesion) {
      const mes = mesDe(sesion.inicio);
      const doc = anadirSesionAMes(await cargarMes(mes, { forzar: true, estricto: true }), { ...sesion, actualizado: Date.now() });
      await escribirNube(claveMes(mes), doc);
      ref.current.meses = { ...ref.current.meses, [mes]: doc };
      setMeses((m) => ({ ...m, [mes]: doc }));
      await reconstruir();
    },
    async borrarSesionPasada(sesion) {
      const mes = mesDe(sesion.inicio);
      const doc = quitarSesionDeMes(await cargarMes(mes, { forzar: true, estricto: true }), sesion.id);
      await escribirNube(claveMes(mes), doc);
      ref.current.meses = { ...ref.current.meses, [mes]: doc };
      setMeses((m) => ({ ...m, [mes]: doc }));
      await reconstruir();
    },

    // Rutinas
    guardarRutina(rutina) {
      const conId = rutina.id ? rutina : { ...rutina, id: "rt_" + uid() };
      const hoy = fechaLocal(Date.now());
      cambiarCatalogo((c) => {
        const existe = c.rutinas.some((r) => r.id === conId.id);
        const final = { ...conId, actualizado: hoy };
        return { ...c, rutinas: existe ? c.rutinas.map((r) => (r.id === conId.id ? final : r)) : [...c.rutinas, final] };
      });
      return conId.id;
    },
    borrarRutina: (id) => cambiarCatalogo((c) => ({ ...c, rutinas: c.rutinas.filter((r) => r.id !== id) })),
    rutinaDesdeSesion(sesion, nombre) {
      const r = S.rutinaDesdeSesion(sesion, nombre, fechaLocal(Date.now()));
      cambiarCatalogo((c) => ({ ...c, rutinas: [...c.rutinas, r] }));
      return r.id;
    },

    // Ejercicios propios y personalización (favorito, nota fija, descanso propio)
    crearPropio(ejercicio) {
      const id = "exp_" + uid();
      cambiarCatalogo((c) => ({ ...c, propios: [...c.propios, { secundarios: [], ...ejercicio, id, creado: fechaLocal(Date.now()), archivado: false }] }));
      return id;
    },
    editarPropio: (id, cambios) => cambiarCatalogo((c) => ({ ...c, propios: c.propios.map((e) => (e.id === id ? { ...e, ...cambios } : e)) })),
    // Un propio no se borra: se archiva, para que las sesiones antiguas sigan sabiendo cómo se llamaba.
    archivarPropio: (id) => cambiarCatalogo((c) => ({ ...c, propios: c.propios.map((e) => (e.id === id ? { ...e, archivado: true } : e)) })),
    personalizar: (id, cambios) => cambiarCatalogo((c) => ({ ...c, personalizados: { ...c.personalizados, [id]: { ...(c.personalizados[id] || {}), ...cambios } } })),

    // Importar de Hevy o Lyfta (G10): `resultado` es el de construirImportacion (logica/entreno-importar.js).
    // Primero los ejercicios propios nuevos (también en ref, porque reconstruir el índice los necesita ya),
    // después cada mes (leer → añadir → escribir, como al terminar un entreno) y al final el índice entero.
    async importar(resultado, app) {
      const { lote, propios, sesiones } = resultado;
      const actual = ref.current.catalogo;
      const nuevo = {
        ...actual,
        propios: [...actual.propios, ...propios],
        importaciones: [...(actual.importaciones || []), { lote, app, fecha: fechaLocal(Date.now()), sesiones: sesiones.length }],
      };
      ref.current.catalogo = nuevo;
      setCatalogo(nuevo);
      const porMes = {};
      sesiones.forEach((s) => { (porMes[mesDe(s.inicio)] = porMes[mesDe(s.inicio)] || []).push(s); });
      for (const [mes, lista] of Object.entries(porMes)) {
        let doc = migrarMes(await leerNube(claveMes(mes)), mes).valor;
        lista.forEach((s) => { doc = anadirSesionAMes(doc, s); });
        await escribirNube(claveMes(mes), doc);
        ref.current.meses = { ...ref.current.meses, [mes]: doc };
        setMeses((m) => ({ ...m, [mes]: doc }));
      }
      await reconstruir(Object.keys(porMes));
    },
    // Deshacer una importación entera: quita de cada mes las sesiones de ese lote, archiva los ejercicios
    // propios que creó (no se borran: alguna sesión hecha después en la app podría usarlos) y reconstruye.
    async deshacerImportacion(lote) {
      const docs = await cargarTodosLosMeses();
      for (const doc of docs) {
        const quedan = (doc.sesiones || []).filter((s) => s.lote !== lote);
        if (quedan.length === (doc.sesiones || []).length) continue;
        const limpio = { ...doc, sesiones: quedan };
        await escribirNube(claveMes(doc.mes), limpio);
        ref.current.meses = { ...ref.current.meses, [doc.mes]: limpio };
        setMeses((m) => ({ ...m, [doc.mes]: limpio }));
      }
      const actual = ref.current.catalogo;
      const nuevo = {
        ...actual,
        propios: actual.propios.map((e) => (e.lote === lote ? { ...e, archivado: true } : e)),
        importaciones: (actual.importaciones || []).filter((i) => i.lote !== lote),
      };
      ref.current.catalogo = nuevo;
      setCatalogo(nuevo);
      await reconstruir();
    },

    cambiarAjustes: (cambios) => cambiarCatalogo((c) => ({ ...c, ajustes: { ...c.ajustes, ...cambios } })),
    cambiarAviso: (cambios) => cambiarCatalogo((c) => ({ ...c, aviso: { ...c.aviso, ...cambios } })),
  };
}
