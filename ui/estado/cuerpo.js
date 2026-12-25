// ---------- ui/estado/cuerpo.js ----------
// Hook del área Cuerpo (26-oct-2026): el diario del cuerpo (sueño y pasos de cada día), los favoritos de
// los informes y el período, cada uno en su clave con su versión y su migración (logica/cuerpo-diario.js y
// logica/periodo.js). Lo usan la pantalla Sueño (ui/cuerpo/sueno.jsx), los pasos de Actividad diaria
// (ui/cuerpo/pasos.jsx), Período (ui/cuerpo/periodo.jsx), su permiso en Ajustes (ui/ajustes/privacidad.jsx), los informes
// cruzados y el constructor. Como los demás hooks de ui/estado/, no importa ningún otro.
//
// **Desde R4 (subtarea S1b, noviembre de 2026) va por el motor de sincronización entre aparatos** (`window.motor`,
// documentacion/sincronizacion.md), el primero de la app. Antes leía cada clave una vez al abrir y guardaba el
// documento entero con un pequeño retardo: con dos aparatos abiertos, el último en guardar borraba lo que había apuntado
// el otro. Ahora:
// - **se escucha en vivo**: lo que se apunta en otro aparato aparece aquí solo, sin recargar (`motor.suscribir`);
// - **se guarda lo que se hace, no el estado**: cada toque es una operación con nombre (`ponerNoche`, `quitarPasos`,
//   `ponerFavorito`...) que se ve al momento, espera en la cola del aparato (aunque se cierre la app) y sale cuando hay
//   conexión. Ya no hay guardado automático ni `window.storage.set` para estas claves;
// - si dos aparatos cambian el mismo dato (el sueño de anoche), gana el cambio hecho más tarde.
// Sigue sin crearse ningún documento hasta que se apunta algo: lo crea la primera operación.
import { useState, useEffect, useRef, useCallback } from "react";
import { fechaISO } from "peso";
import {
  CLAVE_DIARIO, CLAVE_FAVORITOS, diarioVacio, favoritosVacios, ultimoSueno, ultimosDias, tieneFavorito,
  redondearCuarto, opNoche, PASOS_MAX,
} from "cuerpo-diario";
// El motor de la sesión (sin él, la carga falla como sin conexión y «Reintentar» lo vuelve a arrancar) y hacer una
// operación sin que la pantalla tenga que preocuparse de que el motor se esté cerrando; lo comparte con useDatos.
import { motorDeLaSesion, hacerConMotor } from "./motor.js";
import {
  CLAVE_PERIODO, permisoDelPeriodo, opDiaPeriodo, darPermisoPeriodo, retirarPermisoPeriodo, completarRetiradaPeriodo, atenderCopiaPeriodo,
} from "periodo";
import { leerCopiaPeriodo, quitarCopiaPeriodo } from "../cuerpo/periodo.jsx";

export { CLAVE_DIARIO, CLAVE_FAVORITOS };

// El período de la cuenta: el documento, tocar un día, dar y retirar el permiso y la copia que quede en el móvil de antes de
// que subiera (documentacion/cuerpo.md, «El período en la cuenta»). Qué se hace y en qué orden lo dice logica/periodo.js; aquí se
// le da el motor, el libro de firmas (auth-bootstrap.jsx) y la copia. **Ningún fallo de aquí se cuenta en el registro de errores**:
// solo con llegar diría que en ese aparato se lleva el período. Se queda en la consola.
// Si subir la copia del móvil tarda más que esto, se dice que sigue sin subir: con una red que ni contesta ni falla, el calendario
// vacío estaría minutos sin explicación. La subida sigue, y al terminar el aviso se quita.
const ESPERA_COPIA = 20 * 1000;

function usePeriodo() {
  const [doc, setDoc] = useState(undefined); // undefined: sin leer; null: nadie ha dado permiso nunca
  const [ilegible, setIlegible] = useState(false);
  const motorRef = useRef(null);
  const quitarEscucha = useRef(null);
  const copias = useRef(Promise.resolve());
  const [copiaSinSubir, setCopiaSinSubir] = useState(false); // la copia del móvil no ha podido subir, con el permiso ya dado

  const poner = (v) => {
    if (v === undefined) return;
    setIlegible(false);
    setDoc(v);
  };
  // **Un documento dañado solo deja sin Período**, no la app entera: es una parte opcional. Sin conexión o con una versión más
  // nueva falla como las demás claves. La suscripción se queda aunque esté dañado: si se arregla en el servidor, se ve solo.
  async function cargar(motor) {
    let danado = false;
    try {
      await motor.cargar(CLAVE_PERIODO);
    } catch (e) {
      if (!e || !e.ilegible) throw e;
      danado = true;
    }
    if (quitarEscucha.current) quitarEscucha.current();
    motorRef.current = motor;
    quitarEscucha.current = motor.suscribir(CLAVE_PERIODO, poner);
    if (danado) setIlegible(true);
    else poner(motor.valor(CLAVE_PERIODO));
  }
  useEffect(() => () => { if (quitarEscucha.current) quitarEscucha.current(); }, []);

  const directa = (op, args) => motorRef.current.directa(op, args);
  const firmar = (decidir) => window.firmarPeriodo(decidir);
  const permiso = permisoDelPeriodo(doc);

  // La copia del móvil se mira al abrir la app y cada vez que cambia el permiso, que puede venir de otro aparato con esta app
  // abierta. De una en una, y siempre con el documento de ese momento.
  const cambio = doc ? `${permiso.activo}|${permiso.firma}|${permiso.desde}` : "";
  const atenderCopia = useCallback(() => {
    copias.current = copias.current
      .then(() => {
        const reloj = setTimeout(() => setCopiaSinSubir(true), ESPERA_COPIA);
        return atenderCopiaPeriodo({
          doc: motorRef.current.valor(CLAVE_PERIODO), leerCopia: leerCopiaPeriodo, quitarCopia: quitarCopiaPeriodo,
          directa: (op, args) => motorRef.current.directa(op, args),
        }).finally(() => clearTimeout(reloj));
      })
      .then(() => setCopiaSinSubir(false))
      .catch((e) => {
        console.warn("La copia de este aparato se queda donde estaba:", (e && (e.code || e.message)) || e);
        setCopiaSinSubir(true);
      });
  }, []);
  useEffect(() => {
    if (cambio) atenderCopia();
  }, [cambio, atenderCopia]);
  // Si no ha podido subir, se prueba otra vez al volver la red o la app. Mientras, las pantallas lo dicen: la del permiso acaba de
  // prometer que esos días se guardarían, y un calendario vacío parecería que se han perdido.
  useEffect(() => {
    if (!copiaSinSubir) return undefined;
    const alVolver = () => { if (document.visibilityState === "visible") atenderCopia(); };
    window.addEventListener("online", atenderCopia);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener("online", atenderCopia);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [copiaSinSubir, atenderCopia]);

  // Lo que se toca en el calendario. `null` de `opDiaPeriodo` es que no hay nada que mandar: sin permiso o un día que no ha llegado.
  function tocar(fecha, dato, hoy) {
    const op = opDiaPeriodo(doc, fecha, dato, hoy);
    return op ? hacerConMotor(motorRef.current, op.op, op.args) : "hecha";
  }

  return {
    doc, ilegible, permiso, copiaSinSubir, cargar, tocar,
    // El motor contesta con el error que ya tiene, sin leer otra vez: lo que arregla la pantalla es la escucha, que sigue viva y
    // trae el documento en cuanto está bien. Se deja porque el texto pide volver a intentarlo, y no hace daño.
    reintentar: () => cargar(motorRef.current),
    dar: () => darPermisoPeriodo({ permiso, firmar, directa }),
    // `visto`: el permiso que había al abrir la ventana de retirar, no el de ahora: si entretanto otro aparato lo ha vuelto a dar,
    // no se borra lo nuevo sin decirlo.
    async retirar(visto) {
      const hecho = await retirarPermisoPeriodo({ permiso: visto, firmar, directa });
      if (hecho) {
        const copia = leerCopiaPeriodo();
        if (copia) quitarCopiaPeriodo(copia.texto);
      }
      return hecho;
    },
    completarRetirada: () => completarRetiradaPeriodo({ permiso, firmar }),
  };
}

export function useCuerpo() {
  const { cargar: cargarPeriodo, ...periodo } = usePeriodo();
  const [diario, setDiario] = useState(null);
  const [favoritos, setFavoritos] = useState(null);
  const motorRef = useRef(null);
  const quitarEscuchas = useRef([]);

  // Hasta que la clave existe (nadie ha apuntado nada todavía), el motor da `null`: se enseña vacío. `undefined` sería una
  // clave aún sin cargar: no se toca nada.
  const ponerDiario = (v) => { if (v !== undefined) setDiario(v || diarioVacio()); };
  const ponerFavoritos = (v) => { if (v !== undefined) setFavoritos(v || favoritosVacios()); };

  // Carga: espera la primera foto del servidor de cada clave (como el getDoc de antes). Sin conexión, con un documento
  // ilegible o de una versión más nueva, lanza (useCargaInicial enseña «Reintentar» o «Actualiza FoodDraft») y no se
  // cambia nada: diario y favoritos se quedan en `null` y las pantallas no dejan apuntar (riesgo D2 del diagnóstico de
  // octubre de 2026: empezar vacío y apuntar «anoche» pisaría meses de datos; con el motor ya no podría, pero así la
  // pantalla no enseña un diario vacío que no es el de la cuenta).
  // Lo que se pone al terminar es lo que se ve **justo después de suscribirse** (`motor.valor`), no lo que devolvió cada
  // `cargar`: si una clave llega antes que la otra y entretanto cambia (una foto de otro aparato, la cola de otra
  // pestaña), el valor de su `cargar` ya sería viejo y la suscripción no avisa de lo pasado (revisión de S1b, M5).
  async function cargar() {
    const motor = await motorDeLaSesion();
    await Promise.all([motor.cargar(CLAVE_DIARIO), motor.cargar(CLAVE_FAVORITOS), cargarPeriodo(motor)]);
    quitarEscuchas.current.forEach((q) => q());
    quitarEscuchas.current = [motor.suscribir(CLAVE_DIARIO, ponerDiario), motor.suscribir(CLAVE_FAVORITOS, ponerFavoritos)];
    motorRef.current = motor;
    ponerDiario(motor.valor(CLAVE_DIARIO));
    ponerFavoritos(motor.valor(CLAVE_FAVORITOS));
  }
  useEffect(() => () => quitarEscuchas.current.forEach((q) => q()), []);

  // Hace una operación. Devuelve el resultado del motor: «aplicada» (se ve ya y saldrá sola), «hecha» (no cambiaba
  // nada), «bloqueado» (la app está bloqueada: versión más nueva o cuenta eliminada) o «error» (un fallo del código: la
  // consola lo dice). Sin carga hecha, no hace nada.
  function hacer(nombre, args) {
    if (!diario || !favoritos) return "bloqueado";
    return hacerConMotor(motorRef.current, nombre, args);
  }

  const hoy = () => fechaISO(new Date());
  const diaDe = (fecha) => (diario && diario.dias && diario.dias[fecha]) || {};

  // Cada pantalla manda solo lo que ha cambiado (diseño, §5.1, regla 3): si lo que se pide ya es lo que hay, no se hace
  // nada. Así tocar «Apuntar» con los mismos valores, o salir del campo de pasos sin cambiarlo, no crea una operación (ni
  // gana, con una hora más nueva, a un cambio que otro aparato hizo mientras tanto sin que este lo haya visto).
  // `horasTocadas`: si se ha movido el deslizador (lo que cambia con una noche de antes, en opNoche).
  function apuntarSueno(horas, calidad, fecha = hoy(), horasTocadas = true) {
    if (redondearCuarto(horas) === null) return "error";
    const op = opNoche(diario, fecha, horas, calidad, horasTocadas);
    return op ? hacer(op.op, op.args) : "hecha";
  }
  function quitarSueno(fecha) {
    if (!diaDe(fecha).sueno) return "hecha";
    return hacer("quitarSueno", { fecha });
  }
  // Pasos de un día (null o vacío lo borra: vacío = sin dato).
  function apuntarPasos(pasos, fecha = hoy()) {
    const actual = diaDe(fecha).pasos ?? null;
    const n = pasos === null || pasos === undefined || pasos === "" ? null : Math.min(PASOS_MAX, Math.max(0, Math.round(Number(pasos))));
    if (n !== null && !Number.isFinite(n)) return "error";
    if (n === actual) return "hecha";
    return n === null ? hacer("quitarPasos", { fecha }) : hacer("ponerPasos", { fecha, pasos: n });
  }
  const esFavorito = (id) => tieneFavorito(favoritos, id);
  // La estrella: poner y quitar son operaciones distintas («alternar» repetido deshace lo hecho).
  function alternarFavorito(item) {
    if (!item || !item.id) return "error";
    return esFavorito(item.id) ? hacer("quitarFavorito", { id: item.id }) : hacer("ponerFavorito", { favorito: item });
  }

  return {
    cargar,
    diario,
    favoritos,
    hoy,
    // Sueño: la noche que termina en `fecha` (por defecto, anoche = hoy).
    apuntarSueno,
    quitarSueno,
    ultimoSueno: (fecha = hoy()) => (diario ? ultimoSueno(diario, fecha) : null),
    apuntarPasos,
    ultimosDias: (n, hasta = hoy()) => ultimosDias(diario, hasta, n),
    // Favoritos de los informes y del constructor.
    esFavorito,
    alternarFavorito,
    // El período de la cuenta (usePeriodo, arriba).
    periodo,
  };
}
