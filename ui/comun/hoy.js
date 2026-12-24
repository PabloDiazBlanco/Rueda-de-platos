// ---------- ui/comun/hoy.js ----------
// El día de hoy del aparato, para las pantallas que apuntan algo «de hoy» o «de anoche» (Sueño y los pasos).
//
// Una pantalla solo se vuelve a pintar cuando cambia algo, y que llegue la medianoche no cambia nada por sí solo: con la app
// abierta, «Pasos de hoy» seguía en pantalla cuando ese día ya era ayer. Aquí se pinta de nuevo al cambiar el día y al
// volver a la app (con el móvil dormido los temporizadores no corren).
import { useState, useEffect, useRef } from "react";
import { fechaISO } from "peso";

export function useHoy() {
  const [, pintar] = useState(null);
  useEffect(() => {
    let id = null;
    const mirar = () => {
      clearTimeout(id);
      const ahora = new Date();
      pintar(fechaISO(ahora)); // el mismo día no pinta nada
      const manana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
      id = setTimeout(mirar, manana - ahora + 50);
    };
    mirar();
    document.addEventListener("visibilitychange", mirar);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, []);
  // El de este momento y no el guardado: si la pantalla se pinta por otra cosa, tampoco se queda en el día anterior.
  return fechaISO(new Date());
}

// El día que se apunta o se corrige en esas pantallas: empieza en hoy y lo cambia la persona. Devuelve [hoy, fecha, setFecha].
//
// Si estaba en hoy y llega otro día, pasa solo al nuevo: quien deja la app abierta por la noche y la mira por la mañana no ha
// elegido el día anterior. Con algo a medio cambiar (`aMedias`, un ref) se queda donde estaba: lo empezado es de ese día.
export function useDiaElegido(aMedias) {
  const hoy = useHoy();
  const [fecha, setFecha] = useState(hoy);
  const hoyAntes = useRef(hoy);
  useEffect(() => {
    const antes = hoyAntes.current;
    hoyAntes.current = hoy;
    if (antes !== hoy && fecha === antes && !aMedias.current) setFecha(hoy);
  }, [hoy, fecha, aMedias]);
  return [hoy, fecha, setFecha];
}
