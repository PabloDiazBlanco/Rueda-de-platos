// ---------- ui/estado/datos.js ----------
// Hooks del estado principal de la app: los datos guardados del usuario (perfil, catálogo, pesadas,
// listas...), su carga inicial; el estado premium en vivo; la secuencia de carga inicial de todo lo guardado; y lo que
// dice el motor de sincronización entre aparatos. Hasta octubre de 2026 todo esto vivía dentro del componente principal
// de app.jsx (ver CLAUDE.md, "Arquitectura de módulos").
import { useState, useEffect, useRef } from "react";
import { leerIdiomaGuardado } from "i18n";
import { EVENTO_VERSION_MAYOR } from "versiones";
import { resumenParaCabecera } from "sincro-cola";
import { congelar } from "sincro-sellos";
import { CLAVE_DATOS, datosNuevos } from "datos-operaciones";
import { motorDeLaSesion, hacerConMotor } from "./motor.js";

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
//   dentro de cada transacción (determinista), así que abrir la app ya no escribe nada;
// - lo que se ve llega **congelado** del motor (no se puede cambiar por error en una pantalla);
// - la cabecera dice lo que dice el motor («Guardando…», «Se guardará al volver la conexión», «Sin guardar»).
// Devuelve `{ data, idioma, idiomaFallback, cargar, hacer, actual }`:
// - `hacer(nombre, args)`: hace una operación de data-v1 (logica/datos-operaciones.js) y devuelve su resultado (ver
//   hacerConMotor, ui/estado/motor.js). Sin la carga hecha, «bloqueado»;
// - `actual()`: lo que se ve **ahora mismo** (lo último del motor), para decidir la operación en el momento de hacerla:
//   una función que se llama tras esperar algo (el permiso de las notificaciones, la espera al generar un menú) no tiene
//   que decidir con el `data` del pintado en que empezó.
export function useDatos() {
  const [data, setData] = useState(null);
  const motorRef = useRef(null);
  const quitarEscucha = useRef(null);

  // Idioma de la interfaz: mientras no haya perfil cargado (o si nunca se completó el onboarding),
  // se usa el que se eligió/detectó en la pantalla de bienvenida (ver logica/i18n.js); en cuanto
  // hay un perfil real con idioma propio, ese manda. `idiomaFallback` se calcula una sola vez al
  // montar, no en cada render, para no releer localStorage sin necesidad.
  const [idiomaFallback] = useState(() => leerIdiomaGuardado());
  const idioma = (data && data.perfil && data.perfil.idioma) || idiomaFallback;

  // Hasta que el documento existe (una cuenta nueva), el motor da `null`: se ven los datos de partida. `undefined` sería
  // la clave aún sin cargar: no se toca nada.
  const poner = (v) => { if (v !== undefined) setData(v || datosDePartida()); };

  // Carga: espera la primera foto del servidor (como el getDoc de antes). Una lectura que falla NO es una cuenta nueva
  // (riesgo D1 del diagnóstico de octubre de 2026: antes se arrancaba igualmente de los datos de partida, la app enseñaba
  // el alta y completarla o saltarla escribía un documento vacío encima de todos los datos de la cuenta). Sin conexión
  // (la primera foto llega de la caché), sin motor, con un documento ilegible (`ilegible`: JSON roto, una migración que
  // falla) o de una versión más nueva (R12), `motor.cargar` lanza: useCargaInicial lo recoge y app.jsx enseña «No se han
  // podido cargar tus datos · Reintentar» (o «Actualiza FoodDraft»), y `data` se queda en null, así que no se puede
  // hacer nada. «No existe» solo cuenta si lo dice el servidor (sincronizacion.md, «Escucha y lo que se ve»).
  // Lo que se pone al terminar es lo que se ve justo después de suscribirse (`motor.valor`), no lo que devolvió `cargar`:
  // entretanto puede haber llegado otra foto o la cola de otra pestaña, y la suscripción no avisa de lo pasado (como en
  // useCuerpo, revisión de S1b, M5).
  async function cargar() {
    const motor = await motorDeLaSesion();
    await motor.cargar(CLAVE_DATOS);
    if (quitarEscucha.current) quitarEscucha.current();
    quitarEscucha.current = motor.suscribir(CLAVE_DATOS, poner);
    motorRef.current = motor;
    poner(motor.valor(CLAVE_DATOS));
  }
  useEffect(() => () => { if (quitarEscucha.current) quitarEscucha.current(); }, []);

  function hacer(nombre, args) {
    if (!motorRef.current || motorRef.current.valor(CLAVE_DATOS) === undefined) return "bloqueado";
    return hacerConMotor(motorRef.current, nombre, args);
  }
  function actual() {
    const motor = motorRef.current;
    const v = motor ? motor.valor(CLAVE_DATOS) : undefined;
    return v === undefined ? data : v || datosDePartida();
  }

  return { data, idioma, idiomaFallback, cargar, hacer, actual };
}

// El estado premium vive de verdad en Firestore (users/{uid}.premium, escrito solo por el
// webhook de Stripe) — aquí solo nos suscribimos a los cambios en vivo, vía el puente que
// expone auth-bootstrap.jsx. Así, si pagas mientras tienes la app abierta, se desbloquea sola
// en cuanto el webhook confirma el pago, sin recargar nada.
export function usePremium() {
  const [premium, setPremium] = useState({ active: false });
  useEffect(() => {
    if (typeof window.subscribePremiumStatus !== "function") return;
    const unsub = window.subscribePremiumStatus(setPremium);
    return unsub;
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
export function useCargaInicial(cargadores, alTerminar) {
  const actuales = useRef(cargadores);
  actuales.current = cargadores;
  const fin = useRef(alTerminar);
  fin.current = alTerminar;
  const pendientes = useRef(null);

  async function ejecutar() {
    const indices = pendientes.current || actuales.current.map((_, i) => i);
    const resultados = await Promise.allSettled(indices.map((i) => actuales.current[i]()));
    const fallos = [];
    let ilegible = false;
    resultados.forEach((r, n) => {
      if (r.status === "fulfilled") return;
      console.warn("No se ha podido cargar una parte de los datos:", (r.reason && (r.reason.code || r.reason.message)) || r.reason);
      fallos.push(indices[n]);
      if (r.reason && r.reason.ilegible) ilegible = true;
      // Una migración que se niega a tocar datos de una versión más nueva (R12, capa 2 de logica/versiones.js) sin que
      // window.storage lo haya visto antes: también se bloquea todo y sale «Actualiza FoodDraft», no «Reintentar»
      // (que no lo arreglaría). Hoy no pasa (la capa 1 corta antes); es por si algo se lee por otro camino.
      if (r.reason && r.reason.versionMayor && window.storage && typeof window.storage.bloquearPorVersion === "function") {
        window.storage.bloquearPorVersion(r.reason.info);
      }
    });
    pendientes.current = fallos.length ? fallos : null;
    fin.current(fallos, { ilegible });
  }

  useEffect(() => { ejecutar(); }, []);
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
