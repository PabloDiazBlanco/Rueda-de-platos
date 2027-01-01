// ---------- ui/estado/entreno.js ----------
// Hook del módulo de entreno: el catálogo (ejercicios propios, personalización, rutinas, ajustes), el índice, la sesión en
// curso (borrador), los meses de entrenos y lo que aún no ha llegado a la cuenta. Toda la lógica pura está en
// logica/entreno-*.js; aquí se usan el motor y las operaciones, y se envuelven para las pantallas de ui/entreno/. Como el
// resto de hooks de ui/estado/, no importa ningún otro (salvo ./motor.js, que no es un hook): los datos (para el peso
// corporal del perfil) le llegan desde app.jsx.
//
// **Desde R4 (subtarea S3b, noviembre de 2026) va por el motor de sincronización entre aparatos** (`window.motor`,
// documentacion/sincronizacion.md; diseño en local/auditoria-2026-11/15-r4-s3-entreno.md), como Cuerpo y los datos
// principales. Antes guardaba a su manera: el entreno en curso se subía entero cada 2,5 s (con una copia en el aparato), lo
// terminado esperaba en una cola propia del aparato, y el catálogo y el índice se guardaban enteros desde la memoria; con dos
// aparatos se pisaban (una rutina cambiada en uno la borraba el otro, y el índice podía perder un mes). Ahora:
// - **lo que se hace es una operación** (logica/entreno-operaciones.js), que se ve al momento, espera en la cola del
//   aparato si no hay conexión (aunque se cierre la app) y sale sola: cada cambio de la sesión en curso (`ponerBorrador`, la
//   sesión entera, solo si ha cambiado algo), terminar (`terminarSesion`, que mete la sesión en su mes, pone al día el índice
//   y la cierra en el borrador, en la misma transacción, también en un mes que aún no se ha podido leer) y el catálogo dato a
//   dato. Qué operación manda cada pantalla, o ninguna si no cambia nada, se decide en logica/entreno-operaciones.js («Lo
//   que manda cada pantalla»);
// - **lo que cambia en otro aparato aparece aquí solo** (`motor.suscribir`): el catálogo, el índice y el borrador se
//   escuchan siempre; un mes, mientras algo lo enseña (`usarMes`, que se suelta al salir de la pantalla) o tiene cambios en la
//   cola. Lo que pinta el historial entero (la ficha, Progreso, los informes) lo **lee una vez** (`leerMeses`), sin quedarse
//   escuchando: así volver de segundo plano no vuelve a bajar decenas de meses;
// - **lo que necesita leer todos los meses** (corregir o borrar un entreno pasado, importar, deshacer una importación,
//   rehacer el índice) es una **operación directa** (`motor.directa`): una sola transacción, con conexión, que rehace el
//   índice con todo lo leído. Sin conexión falla, como antes;
// - el índice nunca lo escribe la memoria de un aparato.
// Se fueron la subida del borrador con su temporizador, las comprobaciones del arreglo S0b, `procesarCola`,
// `guardarIndice`, el guardado del catálogo con retardo y las copias en `localStorage` (que se pasan una vez a la cola del
// motor: `pasarCopiasViejas`).
import { useState, useEffect, useRef, useMemo } from "react";
import { uid } from "comun";
import { listaEjercicios, ejercicioPorId } from "entreno-ejercicios";
import { anteriorEquivalente, fechaLocal } from "entreno-calculo";
import * as S from "entreno-sesion";
import {
  claveMes, mesDe, migrarCatalogo, migrarMes, indiceVacio, mesesAReconstruir, hayQueRehacerIndice, clavesLocalesEntreno,
  migrarLocalesEntreno,
} from "entreno-almacen";
import {
  CLAVE_CATALOGO, CLAVE_INDICE, CLAVE_BORRADOR, PATRON_MES_ENTRENO, mesDeClave, defsDeSesion, opGuardarRutina, opEditarPropio,
  opPersonalizar, opAjustes, opAviso, opPonerBorrador, argsEditarSesion, opsDeLasCopiasViejas, hacerLasCopiasViejas,
  colaViejaQueQueda,
} from "entreno-operaciones";
import { iguales } from "sincro-sellos";
import { zonaDelAparato } from "decisiones";
import { motorDeLaSesion, hacerConMotor } from "./motor.js";
import { registrarError } from "../comun/registrar.js";

const CAT = CLAVE_CATALOGO;
const IND = CLAVE_INDICE;
const BOR = CLAVE_BORRADOR;

// Copias del aparato de antes de S3b (se pasan una vez a la cola del motor). Llevan la cuenta en el nombre: la primera vez,
// `migrarLocalesEntreno` pasa a ella las de antes de octubre, que no la llevaban.
function clavesLocalesDeLaCuenta() {
  const cuenta = window.cuentaId || "sin-cuenta";
  try {
    migrarLocalesEntreno(localStorage, cuenta);
  } catch (e) {
    // sin localStorage: no hay nada que migrar
  }
  return clavesLocalesEntreno(cuenta);
}
function leerLocal(clave) {
  try {
    const v = localStorage.getItem(clave);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
}
function quitarLocal(clave) {
  try {
    localStorage.removeItem(clave);
  } catch (e) {
    // sin localStorage no hay nada que quitar
  }
}
// Si no deja escribir, la copia vieja se queda como estaba (con lo ya pasado, que se vuelve a pasar sin hacer nada).
function escribirLocal(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch (e) {
    // sin sitio: se queda como estaba
  }
}

const mesActual = () => fechaLocal(Date.now()).slice(0, 7);
function mesAnteriorA(mes) {
  const [a, m] = mes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
// Un mes que el motor lleva (de 1970 a 2099, como las reglas): con otra fecha no hay clave que leer.
const esMesValido = (mes) => typeof mes === "string" && PATRON_MES_ENTRENO.test(claveMes(mes));
const mesVacio = (mes) => migrarMes(null, mes).valor;
const catalogoPorDefecto = () => migrarCatalogo(null).valor;
const porInicioDesc = (a, b) => new Date(b.inicio) - new Date(a.inicio);
// ¿Esta entrada de la cola del motor es del entreno? (por la pista de sus claves: solo para enseñar)
const esDelEntreno = (e) => Array.isArray(e && e.claves) && e.claves.some((k) => k === CAT || k === IND || k === BOR || PATRON_MES_ENTRENO.test(k));

function errorSinConexion(texto) {
  const e = new Error(texto);
  e.code = "unavailable";
  return e;
}

export function useEntreno(data, aspecto) {
  const motorRef = useRef(null);
  const quitarEscuchas = useRef([]);
  const [catalogo, setCatalogo] = useState(null);
  const [indice, setIndice] = useState(indiceVacio());
  const [borradorDoc, setBorradorDoc] = useState(null);
  // Meses que se escuchan (los usa alguna pantalla o el propio hook) y meses leídos una vez: `meses` los junta.
  const [escuchados, setEscuchados] = useState({});
  const [leidos, setLeidos] = useState({});
  // Entrenos terminados que aún no han llegado a la cuenta (en la cola del motor), y si hay cambios del entreno esperando sin
  // conexión o que no van a salir («Guardado en este móvil, pendiente de subir»).
  const [cola, setCola] = useState([]);
  const [nube, setNube] = useState("ok");
  const [sesionVisible, setSesionVisible] = useState(false);

  const pesoCorporal = (data && data.perfil && Number(data.perfil.peso)) || null;
  const ref = useRef({});
  ref.current.catalogo = catalogo;
  ref.current.indice = indice;
  ref.current.escuchados = escuchados;
  ref.current.pesoCorporal = pesoCorporal;
  if (!ref.current.leidos) ref.current.leidos = {};

  // Meses en uso: mes → { n, soltar, quitar }. Y los que sostiene el propio hook: el actual y el de la sesión en curso.
  const usados = useRef(new Map());
  const sostenidos = useRef({});
  // Sesiones empezadas en este aparato en esta visita (para M2: si la sesión en curso pasa a ser otra que viene de otro
  // aparato, la capa se cierra) y descansos empezados aquí (D9: el pitido solo suena en el aparato que lo empezó).
  const iniciadasAqui = useRef(new Set());
  const descansosAqui = useRef(new Set());

  const ejercicioDe = (id) => ejercicioPorId(ref.current.catalogo, id);

  const ponerCatalogo = (v) => { if (v !== undefined) setCatalogo(v || catalogoPorDefecto()); };
  const ponerIndice = (v) => { if (v !== undefined) setIndice(v || indiceVacio()); };
  const ponerBorradorDoc = (v) => { if (v !== undefined) setBorradorDoc(v || null); };
  function ponerMes(mes, v) {
    setEscuchados((m) => {
      if (v === undefined) {
        if (!(mes in m)) return m;
        const { [mes]: _fuera, ...resto } = m;
        return resto;
      }
      const doc = v || mesVacio(mes);
      return m[mes] === doc ? m : { ...m, [mes]: doc };
    });
  }

  // ---------- Carga ----------
  // Espera la primera foto del servidor del catálogo, el índice y el borrador (como las lecturas de antes): sin conexión, con
  // un documento ilegible o de una versión más nueva, lanza, y app.jsx enseña «Reintentar» (o «Actualiza FoodDraft»). Los
  // meses que sostiene el hook se piden a la vez **pero no frenan la carga**: si no se pueden leer, el historial lo dice, y
  // terminar un entreno funciona igual (el motor acepta `terminarSesion` en un mes sin cargar). Lo que se pone al terminar
  // es lo que se ve justo después de suscribirse (como en useCuerpo y useDatos: revisión de S1b, M5).
  async function cargar() {
    const motor = await motorDeLaSesion();
    await Promise.all([motor.cargar(CAT), motor.cargar(IND), motor.cargar(BOR)]);
    if (motorRef.current && motorRef.current !== motor) soltarTodosLosMeses();
    quitarEscuchas.current.forEach((q) => q());
    quitarEscuchas.current = [
      motor.suscribir(CAT, ponerCatalogo),
      motor.suscribir(IND, ponerIndice),
      motor.suscribir(BOR, ponerBorradorDoc),
      motor.suscribirEstado(() => refrescarCola()),
    ];
    motorRef.current = motor;
    ponerCatalogo(motor.valor(CAT));
    ponerIndice(motor.valor(IND));
    ponerBorradorDoc(motor.valor(BOR));
    sostener("actual", mesActual());
    sostenerMesDeLaSesion();
    refrescarCola();
  }
  useEffect(() => () => {
    quitarEscuchas.current.forEach((q) => q());
    soltarTodosLosMeses();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al desmontar
  }, []);

  // ---------- Meses ----------
  // Usa un mes mientras una pantalla lo enseña: se escucha (lo de otro aparato aparece solo) y se suelta al llamar a
  // `soltar`. Devuelve `{ soltar, cargado }`; `cargado` es la promesa de su primera foto (sin conexión, falla; la pantalla deja
  // de esperar y enseña lo que haya). Varias pantallas pueden usar el mismo mes a la vez.
  function usarMes(mes) {
    const motor = motorRef.current;
    if (!motor || !esMesValido(mes)) return { soltar: () => {}, cargado: Promise.resolve(null) };
    const clave = claveMes(mes);
    let u = usados.current.get(mes);
    if (!u) {
      // `foto`: si mientras se usa ha llegado la foto del servidor (`cargar` ha resuelto); hasta entonces, lo que se ve puede
      // ser provisional (abajo, guardarComoLeido).
      u = { n: 0, foto: false, soltar: motor.usar(clave), quitar: motor.suscribir(clave, (v) => ponerMes(mes, v)) };
      usados.current.set(mes, u);
      ponerMes(mes, motor.valor(clave));
    }
    u.n++;
    const cargado = motor.cargar(clave).then(() => {
      u.foto = true;
      ponerMes(mes, motor.valor(clave));
      return motor.valor(clave) || null;
    });
    cargado.catch(() => {});
    let suelto = false;
    const soltar = () => {
      if (suelto) return;
      suelto = true;
      u.n--;
      if (u.n > 0 || usados.current.get(mes) !== u) return;
      usados.current.delete(mes);
      const ultimo = motor.valor(clave); // antes de soltarlo: después, el motor ya no lo tiene
      u.quitar();
      u.soltar();
      if (u.foto) guardarComoLeido(mes, ultimo);
      ponerMes(mes, undefined);
    };
    return { soltar, cargado };
  }
  // Un mes que deja de escucharse y que también se había leído una vez (la ficha, Progreso) se queda con lo último que se
  // escuchó, que es más nuevo que lo leído: si no, al soltarlo volvería a verse lo de la lectura (`meses` junta los dos, y
  // lo escuchado tapa lo leído mientras se escucha).
  // Solo si mientras se escuchaba llegó la foto del servidor (revisión de S3b, ronda 2, R2-1): un mes escuchado sin ella
  // (terminar un entreno sin conexión en un mes que solo se había leído abre su detalle, que lo escucha) es provisional,
  // solo con lo pendiente, y sustituiría a lo leído entero; entonces se queda lo leído, y lo pendiente se le añade desde la
  // cola (`sesionesDeMes`), como en `leerMeses` (C5). `ultimo` es el valor del motor y no el de `escuchados`, que es lo último
  // pintado: si se suelta justo al llegar la foto, aún es el provisional de antes.
  function guardarComoLeido(mes, ultimo) {
    if (ultimo === undefined || !(mes in ref.current.leidos)) return;
    apuntarLeidos({ [mes]: ultimo || mesVacio(mes) });
  }
  function soltarTodosLosMeses() {
    for (const [mes, u] of usados.current) {
      try {
        u.quitar();
        u.soltar();
      } catch (e) {
        // el motor ya estaba cerrado
      }
      ponerMes(mes, undefined);
    }
    usados.current.clear();
    sostenidos.current = {};
  }
  // Los que sostiene el hook: el mes actual (Inicio, los avisos de actividad) y el de la sesión en curso (para no enseñar
  // como «en curso» una sesión que ya está en su mes). Se recalculan al volver a la app y al cambiar la sesión: la PWA
  // dura días abierta y cambia de mes.
  function sostener(tipo, mes) {
    if (!motorRef.current) return;
    const s = sostenidos.current[tipo];
    if (s && s.mes === mes) return;
    if (s) s.soltar();
    sostenidos.current[tipo] = mes && esMesValido(mes) ? { mes, soltar: usarMes(mes).soltar } : null;
  }
  function sesionCruda() {
    const motor = motorRef.current;
    const d = motor ? motor.valor(BOR) : null;
    return (d && d.sesion) || null;
  }
  function sostenerMesDeLaSesion() {
    const s = sesionCruda();
    sostener("sesion", s && s.inicio ? mesDe(s.inicio) : null);
  }

  function apuntarLeidos(nuevos) {
    ref.current.leidos = { ...ref.current.leidos, ...nuevos };
    setLeidos(ref.current.leidos);
  }
  // De unos meses, los que se están escuchando ahora mismo y ya tienen su foto del servidor: mes → lo que se ve. Se mira en
  // `usados` y no en `escuchados`, que es lo último pintado: al cambiar de pantalla, React suelta los meses de la que se va y
  // ejecuta los efectos de la que llega antes de volver a pintar, y un mes recién soltado parecía escuchado: ni se leía ni
  // quedaba, y el aviso de actividad decía «0 entrenos».
  function escuchadosEnteros(meses) {
    const enVivo = {};
    for (const m of meses) {
      const u = usados.current.get(m);
      const v = u && u.foto ? motorRef.current.valor(claveMes(m)) : undefined;
      if (v !== undefined) enVivo[m] = v || mesVacio(m);
    }
    return enVivo;
  }
  // Lee unos meses una vez, sin quedarse escuchando. Los que ya se escuchan enteros no se piden: lo que se ve de ellos **se
  // apunta como leído**, para que no se pierda cuando la otra pantalla los suelte (`guardarComoLeido` solo conserva los leídos).
  // Los que se escuchan sin foto todavía se piden como los demás (motor.leer la espera). Lo leído se guarda
  // y se conserva si una lectura posterior falla (sin conexión, en el gimnasio: la ficha sigue enseñando lo que tenía, con el
  // aviso). Devuelve `{ docs, faltan }` (`faltan`: los que no se han podido leer o están incompletos). Con `estricto`, lanza
  // si alguno no se puede leer: para lo que escribe a partir de ellos (buscar duplicados al importar).
  // Un mes incompleto (provisional: un entreno terminado en él sin conexión, que aún no tiene la foto del servidor) solo
  // trae lo pendiente; si ya se había leído entero antes, se conserva lo de antes (lo pendiente lo añade `sesionesDeMes`
  // desde la cola) y cuenta en `faltan`: lo leído no se vacía nunca (revisión de S3b, C5).
  async function leerMeses(lista, { estricto = false } = {}) {
    const motor = motorRef.current;
    if (!motor) throw errorSinConexion("Sin el motor de sincronización no se pueden leer los meses");
    const validos = [...new Set(lista || [])].filter(esMesValido).sort();
    const enVivo = escuchadosEnteros(validos);
    apuntarLeidos(enVivo);
    const porLeer = validos.filter((m) => !(m in enVivo));
    let faltan = 0;
    if (porLeer.length) {
      try {
        const r = await motor.leer(porLeer.map(claveMes));
        const incompletas = new Set(r.incompletas);
        const nuevos = {};
        for (const m of porLeer) {
          if (incompletas.has(claveMes(m)) && ref.current.leidos[m]) continue;
          nuevos[m] = r.valores[claveMes(m)] || mesVacio(m);
        }
        apuntarLeidos(nuevos);
        faltan = r.incompletas.length;
      } catch (e) {
        if (estricto) throw e;
        faltan = porLeer.length;
      }
    }
    const docs = validos.map((m) => ref.current.escuchados[m] || ref.current.leidos[m]).filter(Boolean);
    return { docs, faltan };
  }
  // Para enseñar (gráficas de la ficha, Progreso, informes de Cuerpo): todos los meses del índice y el actual.
  const leerMesesDisponibles = () => leerMeses(mesesAReconstruir([ref.current.indice], [mesActual()]));
  // Para lo que escribe a partir de ellos (buscar duplicados al importar): todos o lanza.
  async function cargarTodosLosMeses(extra = []) {
    return (await leerMeses(mesesAReconstruir([ref.current.indice], [mesActual(), ...extra]), { estricto: true })).docs;
  }

  // ---------- Lo que aún no ha llegado a la cuenta ----------
  // De la cola del motor: los entrenos terminados que aún no han llegado (el detalle del historial no deja corregirlos, como
  // antes, y la exportación los saca aparte) y si hay cambios del entreno esperando sin conexión o que no van a salir.
  function refrescarCola() {
    const motor = motorRef.current;
    if (!motor) return;
    let entradas;
    let enMemoria;
    let est;
    try {
      const e = motor.entradas();
      entradas = [...e.guardadas, ...e.soloEnMemoria];
      enMemoria = e.soloEnMemoria;
      est = motor.estado();
    } catch (e) {
      return;
    }
    const pendienteDelEntreno = (e) => e && e.estado !== "confirmada" && esDelEntreno(e);
    const delEntreno = entradas.filter(pendienteDelEntreno);
    const vistas = new Set();
    const sesiones = [];
    for (const e of delEntreno) {
      const s = e.op === "terminarSesion" && e.args && e.args.sesion;
      if (s && s.id && !vistas.has(s.id)) {
        vistas.add(s.id);
        sesiones.push(s);
      }
    }
    setCola((antes) => (iguales(antes, sesiones) ? antes : sesiones));
    // Solo en la memoria de la pestaña (`localStorage` lleno o que no deja escribir): solo cuentan los cambios del entreno,
    // no los de otras áreas (revisión de S3b, C3). `est.soloEnMemoria` dice si hay alguno de verdad: la lista de `entradas`
    // incluye también los recién hechos que esperan un instante a guardarse.
    const enMemoriaDelEntreno = (est.soloEnMemoria || 0) > 0 && enMemoria.some(pendienteDelEntreno);
    const noSalen = delEntreno.some((e) => e.estado === "apartada") || !!est.parado || enMemoriaDelEntreno;
    setNube(delEntreno.length && (est.sinConexion || noSalen) ? "pendiente" : "ok");
  }

  // ---------- Hacer ----------
  const hacer = (nombre, args) => hacerConMotor(motorRef.current, nombre, args);
  const hacerOp = (o) => (o ? hacer(o.nombre, o.args) : "hecha");

  // Una operación directa con la lista de meses que toca (los del índice que se ve, el actual y `extra`). Si el índice del
  // servidor tiene un mes que no se ha leído (lo acaba de crear otro aparato), se repite con él (hasta dos veces).
  async function directa(nombre, args, extra = []) {
    const motor = motorRef.current;
    if (!motor) throw errorSinConexion("Sin el motor de sincronización");
    let meses = mesesAReconstruir([ref.current.indice], [mesActual(), ...extra]).filter(esMesValido);
    for (let i = 0; i < 3; i++) {
      const r = await motor.directa(nombre, { ...args, meses, pesoCorporal: ref.current.pesoCorporal });
      if (r.resultado !== "repetir") return r;
      meses = [...new Set([...meses, ...r.repetir.map(mesDeClave)])].filter(esMesValido).sort();
    }
    throw errorSinConexion("El índice no deja de cambiar: inténtalo otra vez");
  }
  // Tras una directa que ha escrito, espera a la foto de la clave que enseña la pantalla (unos segundos como mucho), para no
  // enseñar un momento lo de antes al salir de «Guardando…».
  function esperarFoto(clave, antes, ms = 4000) {
    const motor = motorRef.current;
    return new Promise((resolver) => {
      if (!motor || motor.valor(clave) !== antes) return resolver();
      let quitar = () => {};
      const t = setTimeout(() => {
        quitar();
        resolver();
      }, ms);
      quitar = motor.suscribir(clave, (v) => {
        if (v === antes) return;
        clearTimeout(t);
        quitar();
        resolver();
      });
    });
  }
  // El aviso de D-R4-2 (ui/comun/aviso-motor.jsx) para una directa descartada: la sesión ya no existe.
  function avisarDescartada(op) {
    window.dispatchEvent(new CustomEvent("fooddraft:motor", { detail: { tipo: "descartada", id: null, op } }));
  }

  async function reconstruir() {
    const motor = motorRef.current;
    const antes = motor ? motor.valor(IND) : undefined;
    const r = await directa("recalcularIndice", {});
    if (r.resultado === "aplicada") await esperarFoto(IND, antes);
    return ref.current.indice;
  }

  // ---------- Al cargar, una vez por visita (con los datos, por el peso corporal) ----------
  // El paso de las copias viejas del aparato y las comprobaciones del índice (§4.4 del diseño de S3): rehacerlo si la
  // migración lo pide (sin `calculo` o menor, o sin `rutinas`; nunca uno mayor), o si el número de sesiones del mes actual o
  // del anterior no cuadra con el índice (la red para un mes perdido por una copia de antes del motor).
  // El índice se mira en el motor, no en el estado de React: el paso de las copias viejas, justo antes, puede haberlo
  // cambiado sin que la pantalla se haya vuelto a pintar todavía.
  const indiceQueSeVe = () => (motorRef.current && motorRef.current.valor(IND)) || indiceVacio();
  async function comprobarIndice() {
    const motor = motorRef.current;
    const actual = mesActual();
    const anterior = mesAnteriorA(actual);
    const r = await motor.leer([claveMes(actual), claveMes(anterior)]);
    if (r.incompletas.length) return;
    for (const m of [actual, anterior]) {
      const doc = r.valores[claveMes(m)];
      const n = ((doc && doc.sesiones) || []).length;
      const indice = indiceQueSeVe();
      const enIndice = Number(((indice && indice.meses) || {})[m]) || 0;
      if (n !== enIndice) {
        await reconstruir();
        return;
      }
    }
  }
  const comprobado = useRef(false);
  useEffect(() => {
    if (!catalogo || !data || comprobado.current || !motorRef.current) return;
    comprobado.current = true;
    pasarCopiasViejas();
    (async () => {
      try {
        if (hayQueRehacerIndice(indiceQueSeVe())) await reconstruir();
        else await comprobarIndice();
      } catch (e) {
        // se reintentará la próxima vez que se abra la app
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez, en cuanto hay catálogo y datos (comprobado); las funciones usan el motor de su ref
  }, [catalogo, data]);

  // El paso de las copias viejas del aparato (diseño §5.1; opsDeLasCopiasViejas y hacerLasCopiasViejas,
  // logica/entreno-operaciones.js): sus operaciones a la cola del motor, todas aunque alguna falle, y, solo cuando las que
  // han entrado ya no están solo en la memoria de la pestaña (guardadas en `localStorage`, ya salidas o compactadas por un
  // cambio posterior), se quita de las copias viejas lo que ha pasado. Lo que no ha podido pasar (una sesión con fecha
  // imposible, un motor bloqueado, un fallo del código) se queda en ellas para la siguiente carga, y cerrar sesión lo cuenta
  // entre lo que no se puede guardar (revisión de S3b, C1). Repetir el paso no hace daño: las operaciones son idempotentes.
  function pasarCopiasViejas() {
    const motor = motorRef.current;
    if (!motor) return;
    const claves = clavesLocalesDeLaCuenta();
    const colaVieja = leerLocal(claves.cola);
    const borradorViejo = leerLocal(claves.borrador);
    if (colaVieja === null && borradorViejo === null) return;
    const ops = opsDeLasCopiasViejas({ cola: colaVieja, borradorLocal: borradorViejo, borradorNube: motor.valor(BOR) || null, ejercicioDe, pesoCorporal: ref.current.pesoCorporal });
    const { ids, pasadas, borradorQueda, errores } = hacerLasCopiasViejas(motor, ops);
    errores.forEach((e) => console.warn("No se ha podido pasar una copia vieja del entreno a la cola:", e));
    // Se vuelven a leer al borrar: una pestaña de antes de S3b las puede haber escrito entretanto, y lo que haya añadido no
    // se ha pasado. El borrador viejo se quita si su operación ha salido bien (o no hacía falta ninguna) y nadie lo ha
    // cambiado desde que se leyó; si no, se queda para la siguiente carga.
    const quitarLoPasado = () => {
      const colaAhora = leerLocal(claves.cola);
      const resto = colaViejaQueQueda(colaAhora, pasadas);
      if (!resto) quitarLocal(claves.cola);
      else if (!iguales(resto, colaAhora)) escribirLocal(claves.cola, resto);
      if (!borradorQueda && iguales(leerLocal(claves.borrador), borradorViejo)) quitarLocal(claves.borrador);
    };
    if (!ids.length) {
      quitarLoPasado();
      return;
    }
    let hecho = false;
    let quitar = () => {};
    const mirar = () => {
      if (hecho) return;
      const est = motor.estado();
      if (est.cerrado) {
        hecho = true;
        quitar();
        return;
      }
      const enMemoria = new Set(motor.entradas().soloEnMemoria.map((x) => x.id));
      if (ids.some((id) => enMemoria.has(id))) return;
      hecho = true;
      quitar();
      quitarLoPasado();
    };
    quitar = motor.suscribirEstado(mirar);
    setTimeout(mirar, 0);
  }

  // Al volver a la app: el mes actual puede haber cambiado.
  useEffect(() => {
    function alVolver() {
      if (document.visibilityState === "visible" && motorRef.current) sostener("actual", mesActual());
    }
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- el escuchador se pone una vez; sostener usa el motor de su ref
  }, []);

  // ---------- El entreno en curso ----------
  // Una sesión que ya está en su mes no se enseña como «en curso», aunque el borrador la traiga (lo puede haber vuelto a
  // subir una copia de antes del motor). Solo se deja de enseñar; no se escribe nada.
  const sesionDelBorrador = (borradorDoc && borradorDoc.sesion) || null;
  const enSuMes = (s) => {
    const m = s && s.inicio ? escuchados[mesDe(s.inicio)] : null;
    return !!(m && (m.sesiones || []).some((x) => x && x.id === s.id));
  };
  const borrador = sesionDelBorrador && !enSuMes(sesionDelBorrador) ? sesionDelBorrador : null;
  const idBorrador = borrador ? borrador.id : null;
  useEffect(() => {
    sostenerMesDeLaSesion();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia la sesión en curso (su id o su inicio)
  }, [sesionDelBorrador && sesionDelBorrador.id, sesionDelBorrador && sesionDelBorrador.inicio]);
  // M2 (D2): si el entreno en curso pasa a ser **otro** por un cambio de otro aparato, la capa se cierra sola (queda la
  // pastilla con el del otro aparato). Si es la misma sesión que se pone al día, sigue abierta. También se cierra (por
  // dentro) cuando deja de haber entreno: si no, al terminarlo o descartarlo en otro aparato la capa desaparecería solo
  // porque no hay sesión, pero seguiría «abierta», y el siguiente entreno que empezara el otro aparato la abriría aquí
  // sola. La que se acaba de empezar en este aparato no la cierra (`empezar` la abre).
  const idVisto = useRef(null);
  useEffect(() => {
    const antes = idVisto.current;
    idVisto.current = idBorrador;
    if (antes !== idBorrador && !(idBorrador && iniciadasAqui.current.has(idBorrador))) setSesionVisible(false);
  }, [idBorrador]);

  // Todo cambio de la sesión en curso pasa por aquí: la operación (la sesión entera con la hora de ahora) solo si cambia
  // algo. Un descanso que empieza aquí se apunta para el pitido (D9).
  function ponerSesion(nueva, reemplaza = null) {
    const actual = sesionCruda();
    const o = opPonerBorrador(actual, nueva, Date.now(), reemplaza);
    if (!o) return "hecha";
    const d = o.args.sesion.descanso;
    if (d && (!actual || !actual.descanso || actual.descanso.inicio !== d.inicio)) descansosAqui.current.add(d.inicio);
    return hacer(o.nombre, o.args);
  }
  function cambiar(fn) {
    const actual = sesionCruda();
    if (!actual) return;
    const nueva = fn(actual);
    if (nueva && nueva !== actual) ponerSesion(nueva);
  }

  // ---------- Catálogo ----------
  const lista = useMemo(() => listaEjercicios(catalogo), [catalogo]);
  const ajustes = (catalogo && catalogo.ajustes) || catalogoPorDefecto().ajustes;
  // «Anterior» de un ejercicio. Con `contexto` ({ rutinaId, ocurrencia }), el equivalente de G4: lo que se hizo en la última
  // sesión de esa rutina; sin él, la última vez a secas.
  const anteriorDe = (id, contexto) => anteriorEquivalente(ref.current.indice, id, contexto || {});
  const descansoDe = (id) => {
    const e = ejercicioDe(id);
    return e && e.descansoSeg !== undefined && e.descansoSeg !== null ? e.descansoSeg : null;
  };
  const opcionesSesion = () => ({ ajustes: ref.current.catalogo ? ref.current.catalogo.ajustes : ajustes, anteriorDe, descansoDe });
  // Descanso con el que entra un ejercicio nuevo en una rutina o en un entreno (G3).
  const descansoInicial = (id) => S.descansoInicial(id, opcionesSesion());

  // Sesiones de un mes para pintar: las del mes (escuchado o leído, que ya llevan lo pendiente si se escucha) más las
  // terminadas que aún esperan en la cola y no están (un mes que aquí no se usa).
  const meses = useMemo(() => ({ ...leidos, ...escuchados }), [leidos, escuchados]);
  function sesionesDeMes(mes) {
    const doc = meses[mes];
    const enDoc = (doc && doc.sesiones) || [];
    const pendientes = cola.filter((s) => s.inicio && mesDe(s.inicio) === mes && !enDoc.some((d) => d.id === s.id));
    return [...enDoc, ...pendientes].sort(porInicioDesc);
  }

  // ---------- Acciones ----------
  return {
    cargar, cargado: !!catalogo, catalogo, ajustes, lista, indice, borrador, meses, cola, nube, pesoCorporal,
    ejercicioDe, anteriorDe, descansoInicial,
    // El perfil, para el mapa corporal (hombre o mujer según su sexo; ui/comun/mapa-corporal.jsx).
    perfil: (data && data.perfil) || null,
    // El muñeco que anda por el gimnasio (logica/avatar.js). Lo decide ui/estado/apariencia.js y pasa por aquí para que lo tengan los tres mapas.
    aspecto,
    recordsDe: (id) => ((indice.ejercicios || {})[id] || {}).records || {},
    usarMes, leerMeses, leerMesesDisponibles, cargarTodosLosMeses, sesionesDeMes, mesActual, reconstruir,
    // ¿Se empezó este descanso en este aparato? (D9: el pitido del final solo suena aquí)
    descansoDeAqui: (d) => !!d && descansosAqui.current.has(d.inicio),

    // Visibilidad de la capa a pantalla completa de la sesión (la pastilla la vuelve a abrir).
    sesionVisible: sesionVisible && !!borrador,
    mostrarSesion: () => setSesionVisible(true),
    ocultarSesion: () => setSesionVisible(false),

    // Sesión en curso. Empezar otra con una en curso la descarta («reemplazar» de Inicio: `reemplaza`, que la cierra).
    empezar(rutina = null) {
      const actual = sesionCruda();
      const nueva = S.nuevaSesion({ rutina, ahora: Date.now(), zona: zonaDelAparato(), ...opcionesSesion() });
      iniciadasAqui.current.add(nueva.id);
      if (ponerSesion(nueva, actual ? actual.id : null) === "aplicada") setSesionVisible(true);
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
    // «Saltar» el descanso (lo toca la persona). El final de un descanso que se acaba solo **no se guarda**: lo que lo
    // enseña lo da por acabado al pasar su hora (ui/entreno/descanso.jsx, useDescansoActivo). Si se guardara, cada aparato
    // con la sesión abierta escribiría al acabar el descanso su copia, quizá atrasada, encima de lo último que se ha hecho
    // en el que entrena (I2 de la revisión del diseño de S3).
    saltarDescanso: () => cambiar(S.saltarDescanso),
    // Descanso a mano (botón ⏱ de la barra de la sesión), sin marcar ninguna serie.
    iniciarDescanso: (segundos) => cambiar((s) => {
      const ahora = Date.now();
      return { ...s, descanso: { inicio: ahora, hasta: ahora + segundos * 1000, inst: null, avisado: false } };
    }),
    sustituirHoy: (inst, id) => cambiar((s) => S.sustituirHoy(s, inst, id)),
    reordenar: (desde, hasta) => cambiar((s) => S.reordenar(s, desde, hasta)),
    notaEjercicio: (inst, texto) => cambiar((s) => S.notaEjercicio(s, inst, texto)),
    renombrarSesion: (nombre) => cambiar((s) => ({ ...s, nombre })),
    pausar: () => cambiar((s) => S.pausar(s, Date.now())),
    reanudar: () => cambiar((s) => S.reanudar(s, Date.now())),

    // Terminar: una operación que mete la sesión en su mes, pone al día el índice y la cierra en el borrador (también sin
    // conexión, también en un mes sin cargar). `actualizarRutina`: pasar a la rutina los cambios de estructura (ejercicios,
    // orden, series) y de descanso. Si no se puede (app bloqueada, un fallo del código), la capa no se cierra como si se
    // hubiera guardado: la sesión sigue en curso y devuelve null. «Hecha» es que ya estaba terminada y cerrada.
    async terminar(opciones = {}, { actualizarRutina = false } = {}) {
      const actual = sesionCruda();
      if (!actual) return null;
      const final = S.terminarSesion(actual, Date.now(), { ...opciones, zona: zonaDelAparato() });
      const mes = mesDe(final.inicio);
      const r = hacer("terminarSesion", { sesion: final, mes, defs: defsDeSesion(final, ejercicioDe), pesoCorporal: ref.current.pesoCorporal });
      if (r !== "aplicada" && r !== "hecha") {
        console.warn("No se ha podido terminar el entreno:", r);
        // «Bloqueado» es lo previsto con una copia vieja de la app o una cuenta eliminada: su pantalla ya lo dice.
        if (r !== "bloqueado") registrarError("entreno.terminar");
        return null;
      }
      if (actualizarRutina && actual.rutinaId) {
        const rutina = (ref.current.catalogo && ref.current.catalogo.rutinas || []).find((x) => x.id === actual.rutinaId);
        if (rutina) hacerOp(opGuardarRutina(ref.current.catalogo, S.aplicarARutina(rutina, final, fechaLocal(Date.now())), rutina));
      }
      setSesionVisible(false);
      // El mes actual, otra vez: la PWA dura días abierta, y un entreno que empezó el 31 y se termina el 1 tiene que verse
      // en Inicio con el mes nuevo (el de la sesión se recalcula solo al vaciarse el borrador).
      sostener("actual", mesActual());
      return final;
    },
    descartar() {
      // Sin entreno no hay nada que descartar (como en terminar): una segunda llamada no debe tocar el borrador.
      const actual = sesionCruda();
      if (!actual) return;
      setSesionVisible(false);
      hacer("descartarBorrador", { sesionId: actual.id, hora: Date.now() });
    },

    // Historial: corregir o borrar una sesión pasada (directas, con conexión). `antes`: la sesión con que se abrió el editor.
    // Sin conexión lanzan (la pantalla dice que hace falta conexión). Una corrección de una sesión que ya no existe sale con
    // el aviso de D-R4-2. Repetida tras una respuesta perdida, puede dar «hecha» o «aplicada»: las dos son hecho.
    async guardarSesionPasada(sesion, antes) {
      const original = antes || sesion;
      const args = argsEditarSesion(original, sesion, Date.now());
      if (!args) return;
      const mes = mesDe(original.inicio);
      const motor = motorRef.current;
      const previo = motor ? motor.valor(claveMes(mes)) : undefined;
      const r = await directa("editarSesion", { ...args, mes }, [mes]);
      if (r.resultado === "descartada") avisarDescartada("editarSesion");
      else if (r.resultado === "aplicada") await esperarFoto(claveMes(mes), previo);
    },
    async borrarSesionPasada(sesion) {
      const mes = mesDe(sesion.inicio);
      const motor = motorRef.current;
      const previo = motor ? motor.valor(claveMes(mes)) : undefined;
      const r = await directa("quitarSesion", { id: sesion.id, mes }, [mes]);
      if (r.resultado === "aplicada") await esperarFoto(claveMes(mes), previo);
    },

    // Rutinas. `antes`: la rutina con que se abrió el editor (null o sin `id`: crear).
    guardarRutina(rutina, antes) {
      const conId = rutina.id ? rutina : { ...rutina, id: "rt_" + uid() };
      const final = { ...conId, actualizado: fechaLocal(Date.now()) };
      hacerOp(opGuardarRutina(ref.current.catalogo, final, rutina.id ? antes : null));
      return conId.id;
    },
    borrarRutina: (id) => hacer("quitarRutina", { id }),
    rutinaDesdeSesion(sesion, nombre) {
      const r = S.rutinaDesdeSesion(sesion, nombre, fechaLocal(Date.now()));
      hacer("crearRutina", { rutina: r });
      return r.id;
    },

    // Ejercicios propios y personalización (favorito, nota fija, descanso propio)
    crearPropio(ejercicio) {
      const id = "exp_" + uid();
      hacer("crearPropio", { ejercicio: { secundarios: [], ...ejercicio, id, creado: fechaLocal(Date.now()), archivado: false } });
      return id;
    },
    // `antes`: el ejercicio con que se abrió el editor (solo se manda lo cambiado desde entonces).
    editarPropio: (id, cambios, antes) => hacerOp(opEditarPropio(ref.current.catalogo, id, cambios, antes)),
    // Un propio no se borra: se archiva, para que las sesiones antiguas sigan sabiendo cómo se llamaba.
    archivarPropio: (id) => hacer("archivarPropio", { id }),
    personalizar: (id, cambios) => hacerOp(opPersonalizar(ref.current.catalogo, id, cambios)),

    // Importar de Hevy o Lyfta (G10): `resultado` es el de construirImportacion (logica/entreno-importar.js). Una sola
    // directa: los propios nuevos y el registro de la importación en el catálogo, las sesiones en sus meses y el índice
    // rehecho. Necesita conexión (si no, lanza y la pantalla lo dice).
    async importar(resultado, app) {
      const { lote, propios, sesiones } = resultado;
      const porMes = {};
      sesiones.forEach((s) => { (porMes[mesDe(s.inicio)] = porMes[mesDe(s.inicio)] || []).push(s); });
      const motor = motorRef.current;
      const previo = motor ? motor.valor(IND) : undefined;
      const r = await directa("importar", { lote, app, fecha: fechaLocal(Date.now()), propios, porMes }, Object.keys(porMes));
      if (r.resultado === "aplicada") await esperarFoto(IND, previo);
    },
    // Deshacer una importación entera: quita de cada mes las sesiones de ese lote, archiva los propios que creó (no se borran:
    // alguna sesión hecha después en la app podría usarlos) y rehace el índice.
    async deshacerImportacion(lote) {
      const motor = motorRef.current;
      const previo = motor ? motor.valor(IND) : undefined;
      const r = await directa("deshacerImportacion", { lote });
      if (r.resultado === "aplicada") await esperarFoto(IND, previo);
    },

    cambiarAjustes: (cambios) => hacerOp(opAjustes(ref.current.catalogo, cambios)),
    cambiarAviso: (cambios) => hacerOp(opAviso(ref.current.catalogo, cambios)),
  };
}
