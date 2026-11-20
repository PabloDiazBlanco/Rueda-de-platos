// ---------- ui/estado/cuerpo.js ----------
// Hook del área Cuerpo (26-oct-2026): el diario del cuerpo (sueño y pasos de cada día) y los favoritos de
// los informes, cada uno en su clave con su versión y su migración (logica/cuerpo-diario.js). Lo usan la
// pantalla Sueño (ui/cuerpo/sueno.jsx), los pasos de Actividad diaria (ui/cuerpo/pasos.jsx), los informes
// cruzados y el constructor. Como los demás hooks de ui/estado/, no importa ningún otro.
//
// **Desde R4 (subtarea S1b, noviembre de 2026) va por el motor de sincronización entre aparatos** (`window.motor`,
// documentacion/sincronizacion.md), el primero de la app. Antes leía cada clave una vez al abrir y guardaba el
// documento entero con un pequeño retardo: con dos aparatos abiertos, el último en guardar borraba lo que había apuntado
// el otro. Ahora:
// - **se escucha en vivo**: lo que se apunta en otro aparato aparece aquí solo, sin recargar (`motor.suscribir`);
// - **se guarda lo que se hace, no el estado**: cada toque es una operación con nombre (`ponerSueno`, `quitarPasos`,
//   `ponerFavorito`...) que se ve al momento, espera en la cola del aparato (aunque se cierre la app) y sale cuando hay
//   conexión. Ya no hay guardado automático ni `window.storage.set` para estas claves;
// - si dos aparatos cambian el mismo dato (el sueño de anoche), gana el cambio hecho más tarde.
// Sigue sin crearse ningún documento hasta que se apunta algo: lo crea la primera operación.
import { useState, useEffect, useRef } from "react";
import { fechaISO } from "peso";
import {
  CLAVE_DIARIO, CLAVE_FAVORITOS, diarioVacio, favoritosVacios, ultimoSueno, ultimosDias, tieneFavorito,
  redondearCuarto, PASOS_MAX,
} from "cuerpo-diario";

export { CLAVE_DIARIO, CLAVE_FAVORITOS };

// El motor de la sesión, arrancándolo otra vez si al entrar no se pudo (auth-bootstrap.jsx, `window.arrancarMotor`). Sin
// motor no se lee ni se guarda nada de estas claves (nunca por el camino de antes): la carga falla como sin conexión y
// app.jsx enseña «Reintentar», que vuelve a intentarlo.
async function motorDeLaSesion() {
  const motor = window.motor || (typeof window.arrancarMotor === "function" ? await window.arrancarMotor() : null);
  if (!motor) {
    const e = new Error("El motor de sincronización no está disponible");
    e.code = "unavailable";
    throw e;
  }
  return motor;
}

export function useCuerpo() {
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
    await Promise.all([motor.cargar(CLAVE_DIARIO), motor.cargar(CLAVE_FAVORITOS)]);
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
    const motor = motorRef.current;
    if (!motor || !diario || !favoritos) return "bloqueado";
    try {
      return motor.hacer(nombre, args).resultado;
    } catch (e) {
      // El motor se ha cerrado (se está cerrando la sesión) o un fallo del código: no se guarda nada.
      console.warn(`No se ha podido hacer ${nombre}:`, (e && e.message) || e);
      return "error";
    }
  }

  const hoy = () => fechaISO(new Date());
  const diaDe = (fecha) => (diario && diario.dias && diario.dias[fecha]) || {};

  // Cada pantalla manda solo lo que ha cambiado (diseño, §5.1, regla 3): si lo que se pide ya es lo que hay, no se hace
  // nada. Así tocar «Apuntar» con los mismos valores, o salir del campo de pasos sin cambiarlo, no crea una operación (ni
  // gana, con una hora más nueva, a un cambio que otro aparato hizo mientras tanto sin que este lo haya visto).
  function apuntarSueno(horas, calidad, fecha = hoy()) {
    const s = diaDe(fecha).sueno;
    const h = redondearCuarto(horas);
    if (h === null) return "error";
    if (s && s.horas === h && s.calidad === calidad) return "hecha";
    return hacer("ponerSueno", { fecha, horas: h, calidad });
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
  };
}
