// ---------- ui/estado/datos.js ----------
// Hooks del estado principal de la app: los datos guardados del usuario (perfil, catálogo, pesadas,
// listas...), su carga inicial; el estado premium en vivo; la secuencia de carga inicial de todo lo guardado; y lo que
// dice el motor de sincronización entre aparatos. Hasta octubre de 2026 todo esto vivía dentro del componente principal
// de app.jsx (ver CLAUDE.md, "Arquitectura de módulos").
import { useState, useEffect, useRef } from "react";
import { leerIdiomaGuardado } from "i18n";
import { EVENTO_VERSION_MAYOR } from "versiones";
import { resumenParaCabecera, cargarConReintentos } from "sincro-cola";
import { congelar, iguales } from "sincro-sellos";
import { CLAVE_DATOS, datosNuevos, opDecisionesAlDia } from "datos-operaciones";
import { zonaDelAparato } from "decisiones";
import { fechaISO } from "peso";
import {
  claveMesComidas, mesDeClaveComidas, mesDeFechaComida, mesAnterior, esMesComidas, datosConComidas, juntarLegado, sellosSinConfirmar,
  hayLegadoQueMudar, mesesDelLegado,
} from "comidas-meses";
import { motorDeLaSesion, hacerConMotor } from "./motor.js";
import { registrarError } from "../comun/registrar.js";
import { useIdiomaCargado, traerIdiomaConTope } from "../comun/idioma-cargado.js";

export const STORAGE_KEY = CLAVE_DATOS;

// Lo que se ve de una cuenta que aún no tiene data-v1 en el servidor (una cuenta nueva que no ha hecho nada todavía): los
// datos de partida de siempre, ya migrados (datosNuevos, logica/datos-operaciones.js). Uno solo y congelado, como lo que
// da el motor, para que la pantalla no se vuelva a pintar sin motivo.
let nuevos = null;
const datosDePartida = () => nuevos || (nuevos = congelar(datosNuevos()));

// Los datos principales (`data-v1`). **Desde R4 (subtarea S2b) van por el motor de sincronización** (`window.motor`,
// documentacion/sincronizacion.md), como los de Cuerpo desde S1b. Antes se leían una vez al abrir y se guardaban
// **enteros** medio segundo después de cada cambio (y al abrir, si la migración había cambiado algo): con dos aparatos
// abiertos, el último en guardar borraba lo que había apuntado el otro (las comidas, las pesadas, el catálogo...). Ahora:
// - **se escucha en vivo** (`motor.suscribir`): lo que se cambia en otro aparato aparece aquí solo;
// - **se guarda lo que se hace, no el estado**: los hooks del perfil, el peso, el catálogo y los menús (perfil.js,
//   peso.js, catalogo.js, menu.js) mandan operaciones con nombre por `hacer`, que se ven al momento, esperan en la cola
//   del aparato (aunque se cierre la app o no haya conexión) y salen solas. Ya no hay `setData`, ni guardado automático, ni
//   `window.storage.set` de esta clave: cada clave va por un solo camino. La migración la hace el motor en cada foto y
//   dentro de cada transacción (determinista), así que abrir la app no escribe nada, salvo cuando hay algo que apuntar en el
//   historial de decisiones (`apuntarDecisiones`, abajo);
// - lo que se ve llega **congelado** del motor (no se puede cambiar por error en una pantalla);
// - la cabecera dice lo que dice el motor («Guardando…», «Se guardará al volver la conexión», «Sin guardar»).
//
// **Las comidas hechas, por meses (R4, S5b; diseño en local/auditoria-2026-11/17-r4-s5-comidas-por-meses.md, §5 y §7).** Desde
// que data-v1 está en la versión 2, las comidas viven en un documento por mes (`comidas-AAAA-MM-v1`, logica/comidas-meses.js);
// antes de la mudanza, en data-v1 (el «legado»). Para que las pantallas y la lógica que las leen (`data.comidasCompletadas`)
// no cambien, `data` es data-v1 con las comidas **de los dos sitios juntas por sello** (`datosConComidas`):
// - el legado que se ve, y el **legado de la visita** (`juntarLegado`): lo que se ha visto en data-v1 en esta visita, que se va
//   juntando y nunca se vacía. Sin él, en la mudanza (que escribe data-v1 sin legado y los meses en una transacción, pero cuyas
//   fotos llegan por separado) se verían un instante las comidas sin nada, y los meses leídos una vez antes de la mudanza se
//   quedarían sin lo mudado. No recoge lo que la cola aún no ha confirmado (se apartaría y seguiría «hecho» aquí). Vive en el
//   estado del hook, nunca en el módulo (al cerrar sesión la app se desmonta y se va con ella);
// - los meses: el **actual y el anterior**, sostenidos toda la visita (se recalculan al volver a la app y al hacer algo: la PWA
//   dura días abierta y cambia de mes); los que use una pantalla (`usarMesDeComidas`, el Menú y el Resumen mensual), mientras
//   los use; y los **leídos una vez** (`leerMesesDeComidas`, los informes), sin quedarse escuchando. Lo escuchado tapa lo leído.
// - `estadoMeses[mes]`: «listo» (ya hay foto del servidor, o se leyó entero), «cargando» o «error» (no se ha podido leer; el
//   Resumen mensual lo dice en vez de enseñar un 0 inventado). Un mes que falló se vuelve a pedir al volver la conexión o la app,
//   o cuando llega algo suyo, y además **solo, con una espera creciente** (2, 5, 15 y 30 s, y luego cada 30 s) mientras una
//   pantalla lo use: un mes «provisional» (con una marca hecha sin conexión, `sinCargar`) no cambia de valor al llegar su foto
//   del servidor, así que la suscripción no avisa, y el evento `online` llega antes que esa foto (revisión del código de S5b,
//   ronda 1, M1). Pasa a «listo» en cuanto tiene foto del servidor. Pedirla sin conexión no cuesta nada: el motor ya lo escucha
//   y contesta al momento que aún no la tiene. Ese reintento es **solo para el «sin conexión»** (`e.sinConexion`): si la escucha
//   del mes ha fallado de verdad (permisos, App Check, cuota…), el motor ya la reintenta a su ritmo (5, 15, 30 y 60 s) y la
//   suscripción avisa en cuanto llega el valor; pedirla antes la reabriría saltándose esa espera (ronda 2 de la misma revisión,
//   N1).
// - **la mudanza** (`pasarComidasAMeses`, una directa): se hace sola cuando data-v1 tiene legado que mudar o sigue en la 1, hay
//   conexión (según el navegador y según el motor) y el motor no está bloqueado, cerrado ni con la cuenta eliminada (§6.1; si
//   no, la directa lanzaría y gastaría un intento con su aviso en la consola). Se mira con cada foto de data-v1 desde que se
//   escucha, sin esperar a los meses sostenidos: no los necesita (lee del servidor). Con «repetir», otra vez con los meses que
//   faltaban (hasta 2 veces más; si aún pide más, cuenta como un intento fallido, para que un fallo del código no acabe en una
//   transacción por foto); si falla, se reintenta al volver la conexión o la app, como mucho 3 veces por visita. Mientras, todo
//   sigue como antes (en data-v1).
// La carga espera también a los dos meses sostenidos: si no se pueden leer, falla como lo demás («Reintentar»).
// Devuelve `{ data, idioma, idiomaFallback, cargar, hacer, actual, usarMesDeComidas, leerMesesDeComidas, estadoMeses,
// apuntarDecisiones }`:
// - `hacer(nombre, args)`: hace una operación de data-v1 (logica/datos-operaciones.js) o de comidas, y devuelve su resultado
//   (ver hacerConMotor, ui/estado/motor.js). Sin la carga hecha, «bloqueado»;
// - `actual()`: lo que se ve **ahora mismo** (lo último del motor, con las comidas juntas), para decidir la operación en el
//   momento de hacerla: una función que se llama tras esperar algo (el permiso de las notificaciones, la espera al generar un
//   menú) no tiene que decidir con el `data` del pintado en que empezó;
// - `usarMesDeComidas(mes)` → `{ soltar, cargado }`; `leerMesesDeComidas(lista)` → `{ docs, faltan }` (`faltan`: los que no se
//   han podido leer o han llegado incompletos; los incompletos no se guardan como leídos).
const INTENTOS_MUDANZA = 3;
const PAUSA_TRAS_MUDANZA_MS = 10000;
// Esperas entre los reintentos de la foto de un mes en uso que no la tiene (M1, arriba): la última se repite.
const ESPERAS_FOTO_MS = [2000, 5000, 15000, 30000];

export function useDatos() {
  const [data, setData] = useState(null);
  const [estadoMeses, setEstadoMeses] = useState({});
  const motorRef = useRef(null);
  const quitarEscucha = useRef(null);
  const quitarEstadoMotor = useRef(null);
  // Estado de la visita (nunca en el módulo): los meses que se usan, los leídos una vez, el legado de la visita, los dos meses
  // sostenidos, lo último pintado y la mudanza.
  const usados = useRef(new Map()); // mes → { n, foto, error, valor, soltarMotor, quitar, reintentando, temporizador, vueltas }
  const leidos = useRef({}); // mes → documento (o null: no existe), leído entero una vez
  const legado = useRef(null);
  const sostenidos = useRef({}); // "actual" | "anterior" → { mes, soltar }
  const ultimo = useRef(null); // { D, cc, data }
  const versionVista = useRef(null);
  const mudanza = useRef({ enCurso: false, intentos: 0, pausaHasta: 0 });

  // Idioma de la interfaz: mientras no haya perfil cargado (o si nunca se completó el onboarding),
  // se usa el que se eligió/detectó en la pantalla de bienvenida (ver logica/i18n.js); en cuanto
  // hay un perfil real con idioma propio, ese manda. `idiomaFallback` se calcula una sola vez al
  // montar, no en cada render, para no releer localStorage sin necesidad.
  const [idiomaFallback] = useState(() => leerIdiomaGuardado());
  const idioma = useIdiomaCargado((data && data.perfil && data.perfil.idioma) || idiomaFallback);

  // Lo que se ve ahora: data-v1 del motor (o los datos de partida, si aún no existe) con las comidas de los dos sitios juntas.
  // null si data-v1 aún no se ha cargado. Si no ha cambiado nada (el mismo data-v1 y las mismas comidas), devuelve el mismo
  // objeto de antes, para no volver a pintar sin motivo.
  function calcular() {
    const motor = motorRef.current;
    const v = motor ? motor.valor(CLAVE_DATOS) : undefined;
    if (v === undefined) return null;
    const D = v || datosDePartida();
    const ahora = Date.now();
    // Al pasar data-v1 de la 1 a la 2 (la mudanza, aquí o en otro aparato), lo leído una vez se olvida: puede no tener lo que se
    // acaba de mudar ni lo que cambió en el legado justo antes (una foto que Firestore se haya saltado). Se vuelve a leer cuando
    // haga falta (los informes lo hacen al cambiar `comidasDesde`).
    const version = typeof D.version === "number" ? D.version : 1;
    if (versionVista.current !== null && versionVista.current !== version) leidos.current = {};
    versionVista.current = version;
    let sinConfirmar = new Set();
    try {
      sinConfirmar = sellosSinConfirmar(motor.entradas());
    } catch (e) {
      // el motor se está cerrando: sin cola que mirar
    }
    legado.current = juntarLegado(legado.current, D, sinConfirmar, ahora);
    const porMes = { ...leidos.current };
    for (const [mes, u] of usados.current) if (u.valor !== undefined) porMes[mes] = u.valor;
    const meses = Object.keys(porMes).sort().map((m) => porMes[m]).filter(Boolean);
    const compuesto = datosConComidas(D, meses, ahora, legado.current);
    const u = ultimo.current;
    if (u && u.D === D && iguales(u.cc, compuesto.comidasCompletadas)) return u.data;
    const listo = congelar(compuesto);
    ultimo.current = { D, cc: compuesto.comidasCompletadas, data: listo };
    return listo;
  }
  function pintar() {
    const d = calcular();
    if (d) setData(d);
  }

  // ---------- Los meses de comidas ----------
  function estadoDe(mes) {
    const u = usados.current.get(mes);
    if ((u && u.foto) || Object.prototype.hasOwnProperty.call(leidos.current, mes)) return "listo";
    return u && u.error ? "error" : "cargando";
  }
  function ponerEstado(meses) {
    setEstadoMeses((e) => {
      const n = { ...e };
      for (const m of meses) n[m] = estadoDe(m);
      return n;
    });
  }
  // Espera la foto del servidor del mes (`motor.cargar`): al llegar, «listo»; si falla (sin conexión), «error».
  function esperarFoto(mes, u) {
    const motor = motorRef.current;
    const clave = claveMesComidas(mes);
    const p = motor.cargar(clave).then(
      () => {
        u.foto = true;
        u.error = false;
        u.vueltas = 0;
        u.valor = motor.valor(clave);
        ponerEstado([mes]);
        pintar();
        return u.valor ?? null;
      },
      (e) => {
        if (!u.foto) {
          u.error = true;
          ponerEstado([mes]);
          if (e && e.sinConexion) programarReintento(mes, u);
        }
        throw e;
      }
    );
    p.catch(() => {});
    return p;
  }
  // El reintento solo, con espera creciente, de un mes que sigue en uso y sin foto porque no había conexión (M1 y N1, en la
  // cabecera). Uno a la vez por mes; se cancela al soltarlo (`soltar`, `soltarTodo`).
  function programarReintento(mes, u) {
    if (u.temporizador || u.foto || usados.current.get(mes) !== u) return;
    const espera = ESPERAS_FOTO_MS[Math.min(u.vueltas || 0, ESPERAS_FOTO_MS.length - 1)];
    u.vueltas = (u.vueltas || 0) + 1;
    u.temporizador = setTimeout(() => {
      u.temporizador = null;
      if (usados.current.get(mes) === u && !u.foto) reintentarFoto(mes, u);
    }, espera);
  }
  function cancelarReintento(u) {
    if (u.temporizador) clearTimeout(u.temporizador);
    u.temporizador = null;
  }
  // Un mes que aún no tiene foto (falló sin conexión, o llegó algo suyo de la cola) la vuelve a pedir, una vez a la vez.
  function reintentarFoto(mes, u) {
    if (u.foto || u.reintentando || !motorRef.current) return;
    u.reintentando = true;
    esperarFoto(mes, u).catch(() => {}).finally(() => { u.reintentando = false; });
  }
  // Usa un mes mientras una pantalla lo enseña: se escucha (lo de otro aparato aparece solo) y se suelta con `soltar`. Varias
  // pantallas pueden usar el mismo mes a la vez. `cargado`: la promesa de su primera foto (sin conexión, falla).
  function usarMesDeComidas(mes) {
    const motor = motorRef.current;
    if (!motor || !esMesComidas(mes)) return { soltar: () => {}, cargado: Promise.resolve(null) };
    const clave = claveMesComidas(mes);
    let u = usados.current.get(mes);
    if (!u) {
      u = { n: 0, foto: false, error: false, reintentando: false, temporizador: null, vueltas: 0, valor: motor.valor(clave) };
      u.soltarMotor = motor.usar(clave);
      u.quitar = motor.suscribir(clave, (v) => {
        u.valor = v;
        reintentarFoto(mes, u);
        pintar();
      });
      usados.current.set(mes, u);
    }
    u.n++;
    const cargado = u.foto ? Promise.resolve(u.valor ?? null) : esperarFoto(mes, u);
    let suelto = false;
    const soltar = () => {
      if (suelto) return;
      suelto = true;
      u.n--;
      if (u.n > 0 || usados.current.get(mes) !== u) return;
      usados.current.delete(mes);
      cancelarReintento(u);
      try {
        u.quitar();
        u.soltarMotor();
      } catch (e) {
        // el motor ya estaba cerrado
      }
      // Lo último escuchado (con foto) es más nuevo que lo leído: si se había leído, se queda eso.
      if (u.foto && Object.prototype.hasOwnProperty.call(leidos.current, mes)) leidos.current = { ...leidos.current, [mes]: u.valor ?? null };
      ponerEstado([mes]);
      pintar();
    };
    return { soltar, cargado };
  }
  // El mes actual y el anterior, sostenidos toda la visita. Primero se usan los nuevos y después se sueltan los viejos (el
  // actual de ayer puede ser el anterior de hoy: no se deja de escuchar). Devuelve la promesa de sus fotos.
  function sostener() {
    if (!motorRef.current) return Promise.resolve();
    const hoy = mesDeFechaComida(fechaISO(new Date()));
    // Con un reloj fuera de 1970-2099 (un Android que vuelve a 1970 sin batería) no hay mes de hoy: se deja lo que se sostenía,
    // en vez de soltarlo (revisión del código de S5b, ronda 1, S6).
    if (!hoy) return Promise.resolve();
    const quiero = { actual: hoy, anterior: mesAnterior(hoy) };
    const viejos = [];
    for (const [tipo, mes] of Object.entries(quiero)) {
      const s = sostenidos.current[tipo];
      if (s && s.mes === mes) continue;
      sostenidos.current[tipo] = mes ? { mes, soltar: usarMesDeComidas(mes).soltar } : null;
      if (s) viejos.push(s);
    }
    for (const s of viejos) s.soltar();
    const esperas = Object.values(sostenidos.current).filter(Boolean).map((s) => {
      const u = usados.current.get(s.mes);
      return !u || u.foto ? Promise.resolve() : esperarFoto(s.mes, u);
    });
    return Promise.all(esperas);
  }
  function soltarTodo() {
    for (const [mes, u] of usados.current) {
      cancelarReintento(u);
      try {
        u.quitar();
        u.soltarMotor();
      } catch (e) {
        // el motor ya estaba cerrado
      }
      usados.current.delete(mes);
    }
    sostenidos.current = {};
    leidos.current = {};
    legado.current = null;
    ultimo.current = null;
    versionVista.current = null;
    mudanza.current = { enCurso: false, intentos: 0, pausaHasta: 0 };
  }
  // Lee unos meses una vez, sin quedarse escuchando (`motor.leer`: los que ya se escuchan con foto dan lo que se ve). Lo leído
  // entero se guarda y no se vacía si una lectura posterior falla; uno incompleto (provisional: con algo de la cola y sin foto
  // del servidor) no se guarda y cuenta en `faltan` (revisión del código de S5a, nota 2).
  async function leerMesesDeComidas(lista) {
    const motor = motorRef.current;
    if (!motor) throw new Error("Sin el motor de sincronización no se pueden leer los meses");
    const validos = [...new Set(lista || [])].filter(esMesComidas).sort();
    const porLeer = validos.filter((m) => {
      const u = usados.current.get(m);
      return !(u && u.foto);
    });
    let faltan = 0;
    if (porLeer.length) {
      try {
        const r = await motor.leer(porLeer.map(claveMesComidas));
        const incompletas = new Set(r.incompletas);
        const nuevos = {};
        for (const m of porLeer) {
          const k = claveMesComidas(m);
          if (incompletas.has(k)) {
            faltan++;
            continue;
          }
          nuevos[m] = r.valores[k] ?? null;
        }
        leidos.current = { ...leidos.current, ...nuevos };
        ponerEstado(Object.keys(nuevos));
        pintar();
      } catch (e) {
        faltan = porLeer.length;
      }
    }
    const docs = validos.map((m) => {
      const u = usados.current.get(m);
      return u && u.foto ? u.valor ?? null : leidos.current[m] ?? null;
    });
    return { docs, faltan };
  }

  // ---------- La mudanza (§6.1) ----------
  async function revisarMudanza() {
    const motor = motorRef.current;
    const m = mudanza.current;
    if (!motor || m.enCurso || m.intentos >= INTENTOS_MUDANZA || Date.now() < m.pausaHasta) return;
    const v = motor.valor(CLAVE_DATOS);
    if (!v || !hayLegadoQueMudar(v)) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    // Ni con el motor bloqueado («Actualiza FoodDraft»), cerrado o con la cuenta eliminada, ni cuando el propio motor sabe que no
    // hay conexión (una wifi sin salida: `navigator.onLine` dice que sí). La directa lanzaría y gastaría un intento (S1 de la
    // revisión del código de S5b, ronda 1). Se vuelve a mirar al volver la conexión o la app, y con cada cambio del estado del
    // motor (`suscribirEstado`, en `cargar`): la primera foto de una clave que llega de la caché pone `sinConexion` un instante
    // aunque haya red, y sin eso la mudanza podría esperar a la siguiente visita.
    const est = motor.estado();
    if (est.bloqueado || est.cerrado || est.cuentaEliminada || est.sinConexion) return;
    m.enCurso = true;
    try {
      let meses = mesesDelLegado(v);
      let terminada = false;
      for (let vez = 0; vez < 3 && !terminada; vez++) {
        const r = await motor.directa("pasarComidasAMeses", { meses });
        if (r.resultado !== "repetir") {
          m.pausaHasta = Date.now() + PAUSA_TRAS_MUDANZA_MS;
          terminada = true;
        } else {
          meses = [...new Set([...meses, ...(r.repetir || []).map(mesDeClaveComidas)])].filter(esMesComidas).sort();
        }
      }
      // Tres «repetir» seguidos (otro aparato marcando en un mes nuevo del legado entre cada vuelta, o un fallo del código):
      // cuenta como un intento, con su pausa, para que no se relance sin límite con cada foto de data-v1.
      if (!terminada) {
        m.intentos++;
        m.pausaHasta = Date.now() + PAUSA_TRAS_MUDANZA_MS;
      }
    } catch (e) {
      m.intentos++;
      console.warn("No se han podido pasar las comidas a sus meses (se volverá a intentar):", (e && (e.code || e.message)) || e);
      registrarError("datos.mudarComidas", e);
    } finally {
      m.enCurso = false;
    }
  }

  // ---------- El historial de decisiones (logica/decisiones.js) ----------
  // Lo pone al día si hace falta: la primera vez, lo que haya cambiado una copia vieja de la app o una zona horaria nueva. Solo al
  // abrir la app, al volver a ella y al terminar el alta (`usePerfil`), **nunca al recibir un cambio de otro aparato**: dos aparatos abiertos en zonas distintas se
  // contestarían el uno al otro sin fin. Si no hay nada que apuntar, no manda nada. Es una comodidad: si falla, se vuelve a
  // mirar la próxima vez.
  function apuntarDecisiones() {
    const motor = motorRef.current;
    const v = motor && motor.valor(CLAVE_DATOS);
    if (!v) return;
    const o = opDecisionesAlDia(v, { fecha: fechaISO(new Date()), zona: zonaDelAparato(), ahora: Date.now() });
    if (o) hacerConMotor(motor, o.nombre, o.args);
  }

  // Carga: espera la primera foto del servidor (como el getDoc de antes). Una lectura que falla NO es una cuenta nueva
  // (riesgo D1 del diagnóstico de octubre de 2026: antes se arrancaba igualmente de los datos de partida, la app enseñaba
  // el alta y completarla o saltarla escribía un documento vacío encima de todos los datos de la cuenta). Sin conexión
  // (la primera foto llega de la caché), sin motor, con un documento ilegible (`ilegible`: JSON roto, una migración que
  // falla) o de una versión más nueva (R12), `motor.cargar` lanza: useCargaInicial lo recoge y app.jsx enseña «No se han
  // podido cargar tus datos · Reintentar» (o «Actualiza FoodDraft»), y `data` se queda en null, así que no se puede
  // hacer nada. «No existe» solo cuenta si lo dice el servidor (sincronizacion.md, «Escucha y lo que se ve»).
  // Después espera a los dos meses sostenidos (S5b), con la misma regla. Lo que se pone al terminar es lo que se ve justo
  // después de suscribirse (`calcular`, con lo último del motor), no lo que devolvió `cargar`: entretanto puede haber llegado
  // otra foto o la cola de otra pestaña, y la suscripción no avisa de lo pasado (como en useCuerpo, revisión de S1b, M5).
  async function cargar() {
    const motor = await motorDeLaSesion();
    await motor.cargar(CLAVE_DATOS);
    if (motorRef.current && motorRef.current !== motor) soltarTodo();
    if (quitarEscucha.current) quitarEscucha.current();
    motorRef.current = motor;
    quitarEscucha.current = motor.suscribir(CLAVE_DATOS, () => {
      pintar();
      revisarMudanza();
    });
    if (quitarEstadoMotor.current) quitarEstadoMotor.current();
    quitarEstadoMotor.current = typeof motor.suscribirEstado === "function" ? motor.suscribirEstado(() => revisarMudanza()) : null;
    // Los textos del idioma del perfil, antes de pintar: en un aparato que estrena la cuenta puede no ser el que ya ha cargado el arranque.
    const guardado = motor.valor(CLAVE_DATOS);
    await Promise.all([sostener(), traerIdiomaConTope(guardado && guardado.perfil && guardado.perfil.idioma)]);
    pintar();
    revisarMudanza();
    apuntarDecisiones();
  }
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState !== "visible" || !motorRef.current) return;
      sostener().catch(() => {});
      for (const [mes, u] of usados.current) reintentarFoto(mes, u);
      revisarMudanza();
      apuntarDecisiones();
    };
    const alConectar = () => {
      if (!motorRef.current) return;
      for (const [mes, u] of usados.current) reintentarFoto(mes, u);
      revisarMudanza();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", alConectar);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", alConectar);
      if (quitarEscucha.current) quitarEscucha.current();
      if (quitarEstadoMotor.current) quitarEstadoMotor.current();
      soltarTodo();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez: el motor se monta al cargar y se suelta al salir
  }, []);

  function hacer(nombre, args) {
    if (!motorRef.current || motorRef.current.valor(CLAVE_DATOS) === undefined) return "bloqueado";
    // Si ha cambiado el mes con la app abierta, se pasa a sostener el nuevo (marcar el día 1 lo deja hacer igualmente:
    // `sinCargar`).
    sostener().catch(() => {});
    return hacerConMotor(motorRef.current, nombre, args);
  }
  function actual() {
    return calcular() || data;
  }

  return { data, idioma, idiomaFallback, cargar, hacer, actual, usarMesDeComidas, leerMesesDeComidas, estadoMeses, apuntarDecisiones };
}

// El estado premium vive de verdad en Firestore (users/{uid}.premium, escrito solo por el
// webhook de Stripe) — aquí solo nos suscribimos a los cambios en vivo, vía el puente que
// expone auth-bootstrap.jsx. Así, si pagas mientras tienes la app abierta, se desbloquea sola
// en cuanto el webhook confirma el pago, sin recargar nada.
// `sabido`: ya ha contestado. Antes, `active: false` solo quiere decir que aún no se sabe: no se pinta ningún candado (`conCandado`) y lo premium
// dice «Cargando…» (`PremiumRequiredNotice`). `tarda`: lleva un rato sin contestar. Si la escucha falla, el puente la repite sin avisar aquí, y sin
// este límite «Cargando…» se podría quedar para siempre. Si contesta después, todo pasa a lo que toque.
const ESPERA_DEL_PREMIUM_MS = 10000;
export function usePremium() {
  const [premium, setPremium] = useState({ active: false, sabido: false, tarda: false });
  useEffect(() => {
    if (typeof window.subscribePremiumStatus !== "function") return;
    const espera = setTimeout(() => setPremium((antes) => ({ ...antes, tarda: !antes.sabido })), ESPERA_DEL_PREMIUM_MS);
    const unsub = window.subscribePremiumStatus((estado) => setPremium({ ...estado, sabido: true, tarda: false }));
    return () => {
      clearTimeout(espera);
      unsub();
    };
  }, []);
  return premium;
}

// Carga inicial de todo lo guardado, una sola vez al montar y a la vez (datos, menú completo y su
// historial, menú simple y su historial, despensa, entreno, cuerpo): los cargadores no dependen entre sí
// (cada uno lee sus claves), así que no hace falta esperar a uno para empezar el siguiente. Antes iban en
// serie: ~11 idas y vueltas a Firestore antes de pintar nada. Que algo no exista todavía (no hay
// menú generado, nunca se usó la despensa) no es un error: cada cargador lo resuelve solo. Un cargador
// que lanza es que **no se ha podido leer** lo que hay: los demás se cargan igual y `alTerminar(fallos)`
// recibe la lista, para que app.jsx enseñe la pantalla de reintento en vez de seguir con datos vacíos.
// Devuelve `reintentar`, que vuelve a ejecutar solo los cargadores que fallaron.
// `alTerminar(fallos, { ilegible })`: `ilegible` si alguno de los fallos no es de conexión sino un documento
// que se leyó pero no se puede usar (el cargador lo marca con `error.ilegible = true`): la pantalla de
// reintento no debe decir entonces que «suele ser la conexión».
// **Un fallo de conexión pasajero no llega a la pantalla.** Si todo lo que ha fallado es «sin conexión» y el navegador
// dice que hay red, se vuelve a pedir solo lo que falló al cabo de 1, 2 y 4 s, sin llamar a `alTerminar` (sigue
// «Cargando…»), y solo si aún falla sale «Reintentar». Es lo que pasaba al iniciar sesión: Firestore se declara un
// instante fuera de línea si falla un intento de abrir su conexión, el motor no da por buena la foto de la caché que
// llega entonces (bien hecho: podría ser un «no existe» falso), y la cuenta veía «Reintentar» aunque un segundo
// después todo estaba ya ahí. La regla y el bucle, con el porqué, en logica/sincro-cola.js (`esperaAntesDeReintentarCarga`
// y `cargarConReintentos`, probados en validacion/); aquí solo se les da el temporizador, el navegador y React.
// «Reintentar» (esta misma función) vuelve a tener sus tres reintentos solos. Cada tanda tiene su número: una espera que
// termina cuando ya ha empezado otra, o con la app desmontada (cerrar sesión), no sigue ni llama a `alTerminar`.
export function useCargaInicial(cargadores, alTerminar) {
  const actuales = useRef(cargadores);
  actuales.current = cargadores;
  const fin = useRef(alTerminar);
  fin.current = alTerminar;
  const pendientes = useRef(null);
  const tanda = useRef(0);
  const espera = useRef(null); // { temporizador, resolver } de la espera en curso

  function cancelarEspera() {
    const e = espera.current;
    espera.current = null;
    if (!e) return;
    clearTimeout(e.temporizador);
    e.resolver(false);
  }
  // Resuelve con true al cabo de `ms`, o con false si se cancela antes (otra tanda, la app desmontada).
  function esperar(ms) {
    cancelarEspera();
    return new Promise((resolver) => {
      const e = { resolver, temporizador: setTimeout(() => {
        if (espera.current === e) espera.current = null;
        resolver(true);
      }, ms) };
      espera.current = e;
    });
  }

  async function ejecutar() {
    cancelarEspera();
    const mia = ++tanda.current;
    const r = await cargarConReintentos({
      indices: pendientes.current || actuales.current.map((_, i) => i),
      cargar: (indices) => Promise.allSettled(indices.map((i) => actuales.current[i]())),
      esperar,
      enLinea: () => typeof navigator === "undefined" || navigator.onLine !== false,
      sigue: () => tanda.current === mia,
      alVuelta: ({ fallos, errores }) => {
        pendientes.current = fallos.length ? fallos : null;
        // Una migración que se niega a tocar datos de una versión más nueva (R12, capa 2 de logica/versiones.js) sin que
        // window.storage lo haya visto antes: también se bloquea todo y sale «Actualiza FoodDraft», no «Reintentar»
        // (que no lo arreglaría). Hoy no pasa (la capa 1 corta antes); es por si algo se lee por otro camino.
        for (const e of errores) {
          if (e && e.versionMayor && window.storage && typeof window.storage.bloquearPorVersion === "function") {
            window.storage.bloquearPorVersion(e.info);
          }
        }
      },
      // Informativo, no un aviso: si a la vuelta carga, no ha pasado nada que haya que arreglar.
      alReintentar: ({ fallos, total, ms }) => {
        console.info(`No se ha podido cargar ${fallos} de ${total} partes de los datos por la conexión: se vuelve a intentar sola en ${ms / 1000} s.`);
      },
    });
    if (!r) return;
    for (const e of r.errores) {
      console.warn("No se ha podido cargar una parte de los datos:", (e && (e.code || e.message)) || e);
      registrarError("datos.cargar", e);
    }
    fin.current(r.fallos, { ilegible: r.ilegible });
  }

  // Al desmontar (cerrar sesión): la tanda en marcha ya no sigue, ni espera, ni llama a `alTerminar`.
  function parar() {
    tanda.current++;
    cancelarEspera();
  }

  useEffect(() => {
    ejecutar();
    return parar;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez, al montar: ejecutar y parar leen lo de ahora de sus refs
  }, []);
  return ejecutar;
}

// ¿Hay en la cuenta datos guardados por una versión más nueva de la app? (R12, logica/versiones.js). Lo detecta
// window.storage al leer (protegerVersiones, puesto por auth-bootstrap.jsx), que desde ese momento no deja guardar
// nada, y lo avisa con EVENTO_VERSION_MAYOR; el período, que vive en el aparato, lo avisa su pantalla. Devuelve
// lo encontrado (`{ clave, guardada, conocida }`) o null, y app.jsx cambia entonces la app entera por
// «Actualiza FoodDraft». Puede pasar al abrir (los cargadores iniciales) o a mitad de uso (el entreno lee meses
// bajo demanda). Se mira también lo que ya sabe window.storage al montar, por si se detectó antes del efecto.
// Un aviso que llegue cuando el window.storage de ahora no está bloqueado se ignora: es de otra cuenta (una lectura
// tardía de la sesión anterior, tras cerrar sesión y entrar con otra en la misma página). Todo aviso de verdad pasa
// antes por el bloqueo de window.storage (protegerVersiones, también el del período y el de useCargaInicial).
export function useVersionMayor() {
  const yaDetectado = () => (window.storage && typeof window.storage.versionMayor === "function" ? window.storage.versionMayor() : null);
  const [info, setInfo] = useState(yaDetectado);
  useEffect(() => {
    const alDetectar = (e) => {
      const protegido = window.storage && typeof window.storage.versionMayor === "function";
      if (protegido && !window.storage.versionMayor()) return;
      setInfo(yaDetectado() || (e && e.detail) || {});
    };
    window.addEventListener(EVENTO_VERSION_MAYOR, alDetectar);
    const ya = yaDetectado();
    if (ya) setInfo(ya);
    return () => window.removeEventListener(EVENTO_VERSION_MAYOR, alDetectar);
  }, []);
  return info;
}

// El estado del motor de sincronización entre aparatos (R4, `window.motor`, documentacion/sincronizacion.md), para la
// cabecera y para la app (subtarea S1b). Devuelve `{ resumen, guardado, cuentaEliminada }`:
// - `resumen`: lo que dice la cabecera de los cambios que van por el motor (`resumenParaCabecera`, logica/sincro-cola.js):
//   "sinGuardar", "sinConexion" (D-R4-3, «Se guardará al volver la conexión»), "guardando" o null;
// - `guardado`: ya ha salido algo en esta visita y no queda nada esperando (la cabecera dice «Guardado», como con los
//   datos principales);
// - `cuentaEliminada`: una clave que existía ya no existe en el servidor (la cuenta se ha eliminado en otro aparato):
//   app.jsx deja de enseñar la app (§5.7 del diseño) hasta que Authentication lo confirma y se cierra la sesión.
// Si el motor arranca tarde (otra vez, desde «Reintentar»), se engancha a él con el evento `fooddraft:motor-listo`.
export function useEstadoMotor() {
  const [estado, setEstado] = useState({ resumen: null, guardado: false, cuentaEliminada: false });
  useEffect(() => {
    let quitar = () => {};
    let huboEspera = false;
    const enganchar = () => {
      quitar();
      const motor = window.motor;
      if (!motor || typeof motor.suscribirEstado !== "function") return;
      const mirar = (e) => {
        const n = typeof motor.porEnviar === "function" ? motor.porEnviar() : 0;
        const resumen = resumenParaCabecera(e, n);
        if (resumen === "guardando" || resumen === "sinConexion") huboEspera = true;
        setEstado({ resumen, guardado: huboEspera && resumen === null, cuentaEliminada: !!(e && e.cuentaEliminada) });
      };
      quitar = motor.suscribirEstado(mirar);
      mirar(motor.estado());
    };
    enganchar();
    window.addEventListener("fooddraft:motor-listo", enganchar);
    return () => {
      quitar();
      window.removeEventListener("fooddraft:motor-listo", enganchar);
    };
  }, []);
  return estado;
}
